/**
 * M716 Lazy Per-Class Specialist Compiler & Within-Run Cache (CPU_LIVE):
 *  - Compiles ONLY the selected specialist class ("small_gemm", "medium_gemm", or "fused") on cold miss.
 *  - Within-run cache ONLY: fresh per run directory, ZERO persistent cross-run cache.
 *  - Every cold-miss compile+link is timed live and billed honestly on the job's path.
 *  - Uses cand.payload.binaryPath so m711-engine.ts stays 100% byte-identical.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { ensureM711Binaries, m711SizeBucket, readM711HostProfile, type M711HostProfile } from "./m711-levers";
import type { M716ExperienceReceipt, M716SpecialistClass } from "./m716-experience-store";

export const M716_FUSED_SRC_PATH = path.join(HW_DIR, "shiyan_m716_fused.c");
export const M716_GEMM_VARIANTS_SRC_PATH = path.join(HW_DIR, "shiyan_m716_gemm_variants.c");
export const M716_HARNESS_OBJ_PATH = path.join(HW_CACHE, "matrix_trial_m716_o3.o");

export function m716FusedSourceSha(): string {
  return sha256Text(readFileSync(M716_FUSED_SRC_PATH, "utf8"));
}

export function m716GemmVariantsSourceSha(): string {
  return sha256Text(readFileSync(M716_GEMM_VARIANTS_SRC_PATH, "utf8"));
}

export function ensureM716SharedHarnessObj(): string {
  mkdirSync(HW_CACHE, { recursive: true });
  ensureM711Binaries();
  if (!existsSync(M716_HARNESS_OBJ_PATH)) {
    execFileSync(
      "cc",
      [
        "-O3", "-pipe", "-std=c11", "-ffp-contract=fast", "-march=native",
        "-DHAVE_SHIYAN_STRUCT", "-c", path.join(HW_DIR, "matrix_trial.c"),
        "-o", M716_HARNESS_OBJ_PATH,
      ],
      { stdio: "pipe" },
    );
  }
  return M716_HARNESS_OBJ_PATH;
}

export function m716SpecialistClassFor(w: MatrixWorkload): M716SpecialistClass {
  if (w.kernelFamily === "fused_gemm_bias_relu") return "fused";
  return m711SizeBucket(w) === "small" ? "small_gemm" : "medium_gemm";
}

export function compileM716SingleSpecialistBinary(input: {
  readonly specialistClass: M716SpecialistClass;
  readonly variantMacro?: string;
  readonly outBinPath: string;
  readonly host?: M711HostProfile;
}): { readonly binaryPath: string; readonly compileAndLinkMs: number } {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();

  const srcPath = input.specialistClass === "fused" ? M716_FUSED_SRC_PATH : M716_GEMM_VARIANTS_SRC_PATH;
  const isAvx2Variant = (input.variantMacro ?? "").includes("AVX2");
  const isaFlags = isAvx2Variant
    ? ["-mavx2", "-mfma"]
    : host.isa.avx512f
      ? ["-mavx512f", "-mfma"]
      : ["-march=native"];

  const args = [
    "-O2", "-pipe", "-std=c11", "-ffp-contract=fast",
    ...isaFlags,
    "-DHAVE_SHIYAN_STRUCT",
    ...(input.variantMacro ? ["-D" + input.variantMacro] : []),
    harnessObj,
    srcPath,
    "-lm",
    "-o", input.outBinPath,
  ];

  const t0 = performance.now();
  execFileSync("cc", args, { stdio: "pipe" });
  const compileAndLinkMs = Math.round((performance.now() - t0) * 1000) / 1000;
  return { binaryPath: input.outBinPath, compileAndLinkMs };
}

export interface M716CompileLookupResult {
  readonly specialistClass: M716SpecialistClass;
  readonly variantId: string;
  readonly binaryPath: string;
  readonly cacheHit: boolean;
  readonly billedCompileMs: number;
  readonly coldMissCompileMs: number;
}

export class M716WithinRunCompileCache {
  private readonly cacheDir: string;
  private readonly entries = new Map<M716SpecialistClass, { variantId: string; binaryPath: string; coldMissCompileMs: number }>();
  private totalColdMisses = 0;
  private totalCacheHits = 0;
  private totalCompileMs = 0;

  constructor(runDir: string) {
    this.cacheDir = path.join(runDir, "m716-within-run-bin");
    mkdirSync(this.cacheDir, { recursive: true });
  }

  has(cls: M716SpecialistClass): boolean {
    return this.entries.has(cls);
  }

  ensureCompiled(
    cls: M716SpecialistClass,
    admitted: M716ExperienceReceipt["admittedSpecialists"],
    host: M711HostProfile = readM711HostProfile(),
  ): M716CompileLookupResult {
    const existing = this.entries.get(cls);
    if (existing) {
      this.totalCacheHits++;
      return {
        specialistClass: cls,
        variantId: existing.variantId,
        binaryPath: existing.binaryPath,
        cacheHit: true,
        billedCompileMs: 0,
        coldMissCompileMs: existing.coldMissCompileMs,
      };
    }

    const variantId =
      cls === "fused"
        ? admitted.small_fused.variantId
        : cls === "small_gemm"
          ? admitted.small_gemm.variantId
          : admitted.medium_gemm.variantId;
    const variantMacro =
      cls === "fused"
        ? undefined
        : cls === "small_gemm"
          ? admitted.small_gemm.variantMacro
          : admitted.medium_gemm.variantMacro;
    const outBinPath = path.join(this.cacheDir, "matrix_trial_m716_" + cls + "_" + variantId);
    const compiled = compileM716SingleSpecialistBinary({
      specialistClass: cls,
      variantMacro,
      outBinPath,
      host,
    });
    this.entries.set(cls, {
      variantId,
      binaryPath: compiled.binaryPath,
      coldMissCompileMs: compiled.compileAndLinkMs,
    });
    this.totalColdMisses++;
    this.totalCompileMs = Math.round((this.totalCompileMs + compiled.compileAndLinkMs) * 1000) / 1000;
    return {
      specialistClass: cls,
      variantId,
      binaryPath: compiled.binaryPath,
      cacheHit: false,
      billedCompileMs: compiled.compileAndLinkMs,
      coldMissCompileMs: compiled.compileAndLinkMs,
    };
  }

  stats(): { readonly coldMisses: number; readonly cacheHits: number; readonly totalCompileMs: number } {
    return {
      coldMisses: this.totalColdMisses,
      cacheHits: this.totalCacheHits,
      totalCompileMs: this.totalCompileMs,
    };
  }
}

export function m716CandidateSpec(variantId: string, binaryPath: string): CandidateSpec {
  return {
    candidateId: variantId,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: variantId, binaryPath, leanBinaryNoOpenBlas: true },
    simulationOnly: false,
  };
}
