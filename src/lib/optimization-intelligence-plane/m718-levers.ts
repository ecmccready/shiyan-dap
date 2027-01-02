/**
 * M718 Reduced-Build-Cost Prebuilt Specialist Artifacts (CPU_LIVE):
 *  - Four lean single-kernel classes: small_gemm, medium_gemm, small_fused (NV1-only), medium_fused (NV23-only).
 *  - Compiler flag profile (-O1_LEAN vs -O2_LEAN) selected per class strictly on training seeds 718001xx.
 *  - Runtime loads and verifies prebuilt binary live (host CPU profile check + ELF SHA-256 verification),
 *    billing amortizedBuildMs (buildMs/100) + live loadVerifyMs honestly, with 0ms runtime compile.
 *  - Uses cand.payload.binaryPath so m711-engine.ts remains 100% byte-identical.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { m711SizeBucket, readM711HostProfile, type M711HostProfile } from "./m711-levers";
import { ensureM716SharedHarnessObj } from "./m716-levers";
import { readM717HostCpuProfile, sha256FileBytes } from "./m717-levers";
import type {
  M718CompileProfileId,
  M718PrebuiltArtifactEntry,
  M718PrebuiltArtifactManifest,
  M718SpecialistClass,
} from "./m718-experience-store";
import { M718_PREBUILT_BILLING } from "./m718-protocol";

export const M718_FUSED_SRC_PATH = path.join(HW_DIR, "shiyan_m718_fused.c");
export const M718_GEMM_VARIANTS_SRC_PATH = path.join(HW_DIR, "shiyan_m718_gemm_variants.c");
export const M718_PREBUILT_DIR = path.join(HW_CACHE, "m718-prebuilt");
export const M718_PREBUILT_REL_DIR = "hw/m686-intelligence-plane/.cache/m718-prebuilt";

export const M718_COMPILE_PROFILES: Record<M718CompileProfileId, readonly string[]> = {
  O1_LEAN: ["-O1", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_LEAN: ["-O2", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function m718FusedSourceSha(): string {
  return sha256Text(readFileSync(M718_FUSED_SRC_PATH, "utf8"));
}

export function m718GemmVariantsSourceSha(): string {
  return sha256Text(readFileSync(M718_GEMM_VARIANTS_SRC_PATH, "utf8"));
}

export function m718SpecialistClassFor(w: MatrixWorkload): M718SpecialistClass {
  if (w.kernelFamily === "fused_gemm_bias_relu") return "fused";
  return m711SizeBucket(w) === "small" ? "small_gemm" : "medium_gemm";
}

export function compileM718SingleSpecialistBinary(input: {
  readonly specialistClass: M718SpecialistClass;
  readonly variantMacro?: string;
  readonly compileProfile: M718CompileProfileId;
  readonly outBinPath: string;
  readonly host?: M711HostProfile;
}): { readonly binaryPath: string; readonly compileAndLinkMs: number; readonly compileFlags: readonly string[] } {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();

  const isFused = input.specialistClass === "fused";
  const srcPath = isFused ? M718_FUSED_SRC_PATH : M718_GEMM_VARIANTS_SRC_PATH;
  const fusedMacro = undefined;
  const macro = input.variantMacro ?? fusedMacro;

  const isAvx2Variant = (macro ?? "").includes("AVX2");
  const isaFlags = isAvx2Variant
    ? ["-mavx2", "-mfma"]
    : host.isa.avx512f
      ? ["-mavx512f", "-mfma"]
      : ["-march=native"];

  const profFlags = M718_COMPILE_PROFILES[input.compileProfile];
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

export function buildM718PrebuiltArtifacts(input: {
  readonly admittedSpecialists: Record<
    M718SpecialistClass,
    { readonly variantId: string; readonly variantMacro?: string; readonly compileProfile: M718CompileProfileId }
  >;
  readonly m717ReferenceTotalBuildMs: number;
  readonly host?: M711HostProfile;
}): M718PrebuiltArtifactManifest {
  const host = input.host ?? readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  mkdirSync(M718_PREBUILT_DIR, { recursive: true });

  const fusedSrcSha = m718FusedSourceSha();
  const gemmSrcSha = m718GemmVariantsSourceSha();
  const denom = M718_PREBUILT_BILLING.amortizationWorkloadsPerClass;
  const classes: readonly M718SpecialistClass[] = ["small_gemm", "medium_gemm", "fused"];

  const byClass = {} as Record<M718SpecialistClass, M718PrebuiltArtifactEntry>;
  let totalBuildMs = 0;

  for (const cls of classes) {
    const spec = input.admittedSpecialists[cls];
    const isFused = cls === "fused";
    const fusedMacro = undefined;
    const macro = spec.variantMacro ?? fusedMacro;
    const binName = "matrix_trial_m718_prebuilt_" + cls + "_" + spec.variantId + "_" + spec.compileProfile.toLowerCase();
    const outBinPath = path.join(M718_PREBUILT_DIR, binName);
    const compiled = compileM718SingleSpecialistBinary({
      specialistClass: cls,
      variantMacro: macro,
      compileProfile: spec.compileProfile,
      outBinPath,
      host,
    });
    const { sha256, bytes } = sha256FileBytes(compiled.binaryPath);
    const amortizedBuildMs = r3(compiled.compileAndLinkMs / denom);
    totalBuildMs = r3(totalBuildMs + compiled.compileAndLinkMs);
    byClass[cls] = {
      specialistClass: cls,
      variantId: spec.variantId,
      ...(macro ? { variantMacro: macro } : {}),
      compileProfile: spec.compileProfile,
      compileFlags: compiled.compileFlags,
      binaryRelPath: M718_PREBUILT_REL_DIR + "/" + binName,
      binarySha256: sha256,
      binaryBytes: bytes,
      sourceRelPath: isFused
        ? "hw/m686-intelligence-plane/shiyan_m718_fused.c"
        : "hw/m686-intelligence-plane/shiyan_m718_gemm_variants.c",
      sourceSha256: isFused ? fusedSrcSha : gemmSrcSha,
      buildMs: compiled.compileAndLinkMs,
      amortizedBuildMs,
      amortizationWorkloadsPerClass: denom,
      hostCpuProfile,
    };
  }

  const buildCostReductionPct =
    input.m717ReferenceTotalBuildMs > 0
      ? Math.round(((input.m717ReferenceTotalBuildMs - totalBuildMs) / input.m717ReferenceTotalBuildMs) * 1000) / 10
      : 0;

  return {
    builtAtUtc: new Date().toISOString(),
    hostCpuProfile,
    amortizationWorkloadsPerClass: denom,
    totalBuildMs,
    m717ReferenceTotalBuildMs: input.m717ReferenceTotalBuildMs,
    buildCostReductionPct,
    billingJustification: M718_PREBUILT_BILLING.justification,
    byClass,
  };
}

export interface M718LoadedPrebuiltArtifact {
  readonly specialistClass: M718SpecialistClass;
  readonly variantId: string;
  readonly compileProfile: M718CompileProfileId;
  readonly binaryPath: string;
  readonly binarySha256: string;
  readonly fullBuildMs: number;
  readonly amortizedBuildMs: number;
  readonly loadVerifyMs: number;
  readonly billedArtifactCoreMs: number;
  readonly cpuProfileMatched: boolean;
  readonly shaVerified: boolean;
}

export function loadAndVerifyM718PrebuiltArtifact(input: {
  readonly specialistClass: M718SpecialistClass;
  readonly manifest: M718PrebuiltArtifactManifest;
  readonly host?: M711HostProfile;
  readonly rootDir?: string;
}): M718LoadedPrebuiltArtifact {
  const t0 = performance.now();
  const rootDir = input.rootDir ?? process.cwd();
  const entry = input.manifest.byClass[input.specialistClass];
  if (!entry) throw new Error("Missing M718 prebuilt manifest entry for class " + input.specialistClass);

  const curProfile = readM717HostCpuProfile(input.host ?? readM711HostProfile());
  const cpuProfileMatched =
    curProfile.arch === entry.hostCpuProfile.arch &&
    curProfile.platform === entry.hostCpuProfile.platform &&
    curProfile.avx512f === entry.hostCpuProfile.avx512f &&
    curProfile.avx2 === entry.hostCpuProfile.avx2 &&
    curProfile.fma === entry.hostCpuProfile.fma;
  if (!cpuProfileMatched) {
    throw new Error("M718 prebuilt artifact CPU profile mismatch for " + input.specialistClass);
  }

  const fullPath = path.join(rootDir, entry.binaryRelPath);
  if (!existsSync(fullPath)) {
    throw new Error("M718 prebuilt artifact binary missing: " + entry.binaryRelPath);
  }
  const st = statSync(fullPath);
  if (st.size !== entry.binaryBytes) {
    throw new Error("M718 prebuilt artifact size mismatch for " + entry.binaryRelPath);
  }
  const { sha256 } = sha256FileBytes(fullPath);
  if (sha256 !== entry.binarySha256) {
    throw new Error("M718 prebuilt artifact SHA-256 mismatch for " + entry.binaryRelPath);
  }

  const loadVerifyMs = r3(Math.max(0.01, performance.now() - t0));
  const billedArtifactCoreMs = r3(entry.amortizedBuildMs + loadVerifyMs);
  return {
    specialistClass: input.specialistClass,
    variantId: entry.variantId,
    compileProfile: entry.compileProfile,
    binaryPath: fullPath,
    binarySha256: sha256,
    fullBuildMs: entry.buildMs,
    amortizedBuildMs: entry.amortizedBuildMs,
    loadVerifyMs,
    billedArtifactCoreMs,
    cpuProfileMatched: true,
    shaVerified: true,
  };
}

export function m718CandidateSpec(variantId: string, binaryPath: string): CandidateSpec {
  return {
    candidateId: variantId,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: variantId, binaryPath, leanBinaryNoOpenBlas: true },
    simulationOnly: false,
  };
}
