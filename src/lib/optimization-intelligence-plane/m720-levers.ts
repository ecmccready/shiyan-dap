/**
 * M720 Ultra-Lean Prebuilt Specialist Artifact Builder & Runtime Verifier (CPU_LIVE):
 *  - Compiles single-class specialist binaries with training-selected lean compiler profiles
 *    (OG_LEAN, O1_FAST, O1_LEAN, O2_LEAN).
 *  - Measures live load + SHA-256 verification time at runtime.
 *  - Reports BOTH full unamortized build cost (PRIMARY in M720) and amortized build cost (/100).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Canonical, sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { m711SizeBucket, readM711HostProfile, type M711HostProfile } from "./m711-levers";
import { ensureM716SharedHarnessObj } from "./m716-levers";
import { readM717HostCpuProfile, sha256FileBytes } from "./m717-levers";
import type {
  M720CompileProfileId,
  M720PrebuiltArtifactEntry,
  M720PrebuiltArtifactManifest,
  M720SpecialistClass,
} from "./m720-experience-store";
import { M720_BILLING } from "./m720-protocol";

export const M720_FUSED_SRC_PATH = path.join(HW_DIR, "shiyan_m720_fused.c");
export const M720_GEMM_VARIANTS_SRC_PATH = path.join(HW_DIR, "shiyan_m720_gemm_variants.c");
export const M720_PREBUILT_DIR = path.join(HW_CACHE, "m720-prebuilt");
export const M720_PREBUILT_REL_DIR = "hw/m686-intelligence-plane/.cache/m720-prebuilt";

export const M720_COMPILE_PROFILES: Record<M720CompileProfileId, readonly string[]> = {
  OG_LEAN: ["-Og", "-fstrict-aliasing", "-fpeephole2", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O1_FAST: ["-O1", "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O1_LEAN: ["-O1", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_TRIM: ["-O2", "-fno-tree-vectorize", "-fno-tree-slp-vectorize", "-fno-ipa-cp", "-fno-ipa-sra", "-fno-tree-pre", "-fno-gcse", "-fno-tree-vrp", "-fno-ivopts", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_LEAN: ["-O2", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function m720FusedSourceSha(): string {
  return sha256Text(readFileSync(M720_FUSED_SRC_PATH, "utf8"));
}

export function m720GemmVariantsSourceSha(): string {
  return sha256Text(readFileSync(M720_GEMM_VARIANTS_SRC_PATH, "utf8"));
}

export function m720SpecialistClassFor(w: MatrixWorkload): M720SpecialistClass {
  if (w.kernelFamily === "fused_gemm_bias_relu") return "fused";
  return m711SizeBucket(w) === "small" ? "small_gemm" : "medium_gemm";
}

export function compileM720SingleSpecialistBinary(input: {
  readonly specialistClass: M720SpecialistClass;
  readonly variantMacro?: string;
  readonly compileProfile: M720CompileProfileId;
  readonly outBinPath: string;
  readonly host?: M711HostProfile;
}): { readonly binaryPath: string; readonly compileAndLinkMs: number; readonly compileFlags: readonly string[] } {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();

  const isFused = input.specialistClass === "fused";
  const srcPath = isFused ? M720_FUSED_SRC_PATH : M720_GEMM_VARIANTS_SRC_PATH;
  const macro = input.variantMacro;

  const isaFlags = host.isa.avx512f ? ["-mavx512f", "-mfma"] : ["-march=native"];
  const profFlags = M720_COMPILE_PROFILES[input.compileProfile];
  const args = [
    ...profFlags,
    "-pipe", "-std=c11", "-ffp-contract=fast",
    ...isaFlags,
    "-DHAVE_SHIYAN_STRUCT",
    ...(macro ? ["-D" + macro] : []),
    harnessObj,
    srcPath,
    "-lm",
    "-o", input.outBinPath,
  ];

  const t0 = performance.now();
  execFileSync("cc", args, { stdio: "pipe" });
  const compileAndLinkMs = r3(performance.now() - t0);
  return { binaryPath: input.outBinPath, compileAndLinkMs, compileFlags: [...profFlags, ...isaFlags] };
}

export function buildM720PrebuiltArtifacts(input: {
  readonly admittedSpecialists: Record<
    M720SpecialistClass,
    { readonly variantId: string; readonly variantMacro?: string; readonly compileProfile: M720CompileProfileId }
  >;
  readonly m718ReferenceTotalBuildMs: number;
  readonly host?: M711HostProfile;
}): M720PrebuiltArtifactManifest {
  const host = input.host ?? readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  mkdirSync(M720_PREBUILT_DIR, { recursive: true });

  const fusedSrcSha = m720FusedSourceSha();
  const gemmSrcSha = m720GemmVariantsSourceSha();
  const denom = M720_BILLING.amortizationWorkloadsPerClass;
  const classes: readonly M720SpecialistClass[] = ["small_gemm", "medium_gemm", "fused"];

  const byClass = {} as Record<M720SpecialistClass, M720PrebuiltArtifactEntry>;
  let totalBuildMs = 0;

  for (const cls of classes) {
    const spec = input.admittedSpecialists[cls];
    const isFused = cls === "fused";
    const binName = "matrix_trial_m720_prebuilt_" + cls + "_" + spec.variantId + "_" + spec.compileProfile.toLowerCase();
    const outBinPath = path.join(M720_PREBUILT_DIR, binName);
    const compiled = compileM720SingleSpecialistBinary({
      specialistClass: cls,
      variantMacro: spec.variantMacro,
      compileProfile: spec.compileProfile,
      outBinPath,
      host,
    });
    const { sha256, bytes } = sha256FileBytes(outBinPath);
    const amortizedBuildMs = r3(compiled.compileAndLinkMs / denom);
    totalBuildMs += compiled.compileAndLinkMs;
    byClass[cls] = {
      specialistClass: cls,
      variantId: spec.variantId,
      ...(spec.variantMacro ? { variantMacro: spec.variantMacro } : {}),
      compileProfile: spec.compileProfile,
      compileFlags: compiled.compileFlags,
      binaryRelPath: M720_PREBUILT_REL_DIR + "/" + binName,
      binarySha256: sha256,
      binaryBytes: bytes,
      sourceRelPath: isFused
        ? "hw/m686-intelligence-plane/shiyan_m720_fused.c"
        : "hw/m686-intelligence-plane/shiyan_m720_gemm_variants.c",
      sourceSha256: isFused ? fusedSrcSha : gemmSrcSha,
      buildMs: compiled.compileAndLinkMs,
      amortizedBuildMs,
      amortizationWorkloadsPerClass: denom,
    };
  }

  const totalRounded = r3(totalBuildMs);
  const reductionMs = r3(input.m718ReferenceTotalBuildMs - totalRounded);
  const reductionPct =
    input.m718ReferenceTotalBuildMs > 0
      ? Math.round((reductionMs / input.m718ReferenceTotalBuildMs) * 10000) / 100
      : 0;

  const body = {
    hostCpuProfile,
    amortizationWorkloadsPerClass: denom,
    byClass,
    totalBuildMs: totalRounded,
    m718ReferenceTotalBuildMs: r3(input.m718ReferenceTotalBuildMs),
    buildReductionVsM718Ms: reductionMs,
    buildReductionVsM718Pct: reductionPct,
  };
  return {
    ...body,
    manifestSha256: sha256Canonical(body),
  };
}

export interface M720LoadedPrebuiltArtifact {
  readonly specialistClass: M720SpecialistClass;
  readonly variantId: string;
  readonly compileProfile: M720CompileProfileId;
  readonly binaryPath: string;
  readonly binarySha256: string;
  readonly binaryBytes: number;
  readonly fullBuildMs: number;
  readonly amortizedBuildMs: number;
  readonly loadVerifyMs: number;
  readonly billedFullBuildArtifactCoreMs: number;
  readonly billedAmortizedArtifactCoreMs: number;
}

export function loadAndVerifyM720PrebuiltArtifact(input: {
  readonly specialistClass: M720SpecialistClass;
  readonly manifest: M720PrebuiltArtifactManifest;
  readonly host?: M711HostProfile;
  readonly rootDir?: string;
}): M720LoadedPrebuiltArtifact {
  const t0 = performance.now();
  const rootDir = input.rootDir ?? process.cwd();
  const host = input.host ?? readM711HostProfile();
  const currentCpu = readM717HostCpuProfile(host);
  const expectedCpu = input.manifest.hostCpuProfile;
  if (
    currentCpu.arch !== expectedCpu.arch ||
    currentCpu.platform !== expectedCpu.platform ||
    currentCpu.avx512f !== expectedCpu.avx512f ||
    currentCpu.avx2 !== expectedCpu.avx2 ||
    currentCpu.fma !== expectedCpu.fma
  ) {
    throw new Error("M720_PREBUILT_CPU_PROFILE_MISMATCH");
  }
  const entry = input.manifest.byClass[input.specialistClass];
  const binaryPath = path.join(rootDir, entry.binaryRelPath);
  if (!existsSync(binaryPath)) {
    throw new Error("M720_PREBUILT_BINARY_MISSING: " + entry.binaryRelPath);
  }
  const { sha256, bytes } = sha256FileBytes(binaryPath);
  if (sha256 !== entry.binarySha256 || bytes !== entry.binaryBytes) {
    throw new Error("M720_PREBUILT_SHA256_MISMATCH for " + entry.binaryRelPath);
  }
  const loadVerifyMs = r3(Math.max(0.05, performance.now() - t0));
  return {
    specialistClass: input.specialistClass,
    variantId: entry.variantId,
    compileProfile: entry.compileProfile,
    binaryPath,
    binarySha256: sha256,
    binaryBytes: bytes,
    fullBuildMs: entry.buildMs,
    amortizedBuildMs: entry.amortizedBuildMs,
    loadVerifyMs,
    billedFullBuildArtifactCoreMs: r3(entry.buildMs + loadVerifyMs),
    billedAmortizedArtifactCoreMs: r3(entry.amortizedBuildMs + loadVerifyMs),
  };
}

export function m720CandidateSpec(variantId: string, binaryPath: string): CandidateSpec {
  return {
    candidateId: variantId,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: variantId, binaryPath, leanBinaryNoOpenBlas: true },
    simulationOnly: false,
  };
}
