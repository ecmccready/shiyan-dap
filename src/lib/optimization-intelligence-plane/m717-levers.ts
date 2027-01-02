/**
 * M717 Billed Prebuilt Specialist Artifacts (CPU_LIVE):
 *  - Built ONCE per specialist class ("small_gemm", "medium_gemm", "fused") for this host's CPU profile
 *    strictly during training (scripts/build-m717-experience.ts, seeds 717001xx).
 *  - Runtime loads and verifies the prebuilt binary live (host CPU profile check + ELF SHA-256 verification),
 *    timing loadVerifyMs live and billing amortizedBuildMs + loadVerifyMs honestly.
 *  - Zero runtime compilation on dev or held-out workloads.
 *  - Uses cand.payload.binaryPath so m711-engine.ts remains 100% byte-identical.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { HW_CACHE } from "./m687-runtime";
import { readM711HostProfile, type M711HostProfile } from "./m711-levers";
import {
  compileM716SingleSpecialistBinary,
  m716FusedSourceSha,
  m716GemmVariantsSourceSha,
  m716SpecialistClassFor,
} from "./m716-levers";
import type {
  M717HostCpuProfile,
  M717PrebuiltArtifactEntry,
  M717PrebuiltArtifactManifest,
  M717SpecialistClass,
} from "./m717-experience-store";
import { M717_PREBUILT_BILLING } from "./m717-protocol";

export const M717_PREBUILT_DIR = path.join(HW_CACHE, "m717-prebuilt");
export const M717_PREBUILT_REL_DIR = "hw/m686-intelligence-plane/.cache/m717-prebuilt";

export { m716SpecialistClassFor as m717SpecialistClassFor };

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function readM717HostCpuProfile(host: M711HostProfile = readM711HostProfile()): M717HostCpuProfile {
  return {
    arch: process.arch,
    platform: process.platform,
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    avx512f: host.isa.avx512f,
    avx2: host.isa.avx2,
    fma: host.isa.fma,
  };
}

export function sha256FileBytes(filePath: string): { readonly sha256: string; readonly bytes: number } {
  const buf = readFileSync(filePath);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return { sha256, bytes: buf.byteLength };
}

export function buildM717PrebuiltArtifacts(input: {
  readonly admittedSpecialists: {
    readonly small_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly medium_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly small_fused: { readonly variantId: string };
    readonly medium_fused: { readonly variantId: string };
  };
  readonly host?: M711HostProfile;
}): M717PrebuiltArtifactManifest {
  const host = input.host ?? readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  mkdirSync(M717_PREBUILT_DIR, { recursive: true });

  const fusedSrcSha = m716FusedSourceSha();
  const gemmSrcSha = m716GemmVariantsSourceSha();
  const denom = M717_PREBUILT_BILLING.amortizationWorkloadsPerClass;

  const specs: readonly {
    readonly specialistClass: M717SpecialistClass;
    readonly variantId: string;
    readonly variantMacro?: string;
    readonly sourceRelPath: string;
    readonly sourceSha256: string;
  }[] = [
    {
      specialistClass: "small_gemm",
      variantId: input.admittedSpecialists.small_gemm.variantId,
      variantMacro: input.admittedSpecialists.small_gemm.variantMacro,
      sourceRelPath: "hw/m686-intelligence-plane/shiyan_m716_gemm_variants.c",
      sourceSha256: gemmSrcSha,
    },
    {
      specialistClass: "medium_gemm",
      variantId: input.admittedSpecialists.medium_gemm.variantId,
      variantMacro: input.admittedSpecialists.medium_gemm.variantMacro,
      sourceRelPath: "hw/m686-intelligence-plane/shiyan_m716_gemm_variants.c",
      sourceSha256: gemmSrcSha,
    },
    {
      specialistClass: "fused",
      variantId: input.admittedSpecialists.small_fused.variantId,
      sourceRelPath: "hw/m686-intelligence-plane/shiyan_m716_fused.c",
      sourceSha256: fusedSrcSha,
    },
  ];

  const byClass = {} as Record<M717SpecialistClass, M717PrebuiltArtifactEntry>;
  let totalBuildMs = 0;

  for (const spec of specs) {
    const binName = "matrix_trial_m717_prebuilt_" + spec.specialistClass + "_" + spec.variantId;
    const outBinPath = path.join(M717_PREBUILT_DIR, binName);
    const compiled = compileM716SingleSpecialistBinary({
      specialistClass: spec.specialistClass,
      variantMacro: spec.variantMacro,
      outBinPath,
      host,
    });
    const { sha256, bytes } = sha256FileBytes(compiled.binaryPath);
    const amortizedBuildMs = r3(compiled.compileAndLinkMs / denom);
    totalBuildMs = r3(totalBuildMs + compiled.compileAndLinkMs);
    byClass[spec.specialistClass] = {
      specialistClass: spec.specialistClass,
      variantId: spec.variantId,
      ...(spec.variantMacro ? { variantMacro: spec.variantMacro } : {}),
      binaryRelPath: M717_PREBUILT_REL_DIR + "/" + binName,
      binarySha256: sha256,
      binaryBytes: bytes,
      sourceRelPath: spec.sourceRelPath,
      sourceSha256: spec.sourceSha256,
      buildMs: compiled.compileAndLinkMs,
      amortizedBuildMs,
      amortizationWorkloadsPerClass: denom,
      hostCpuProfile,
    };
  }

  return {
    builtAtUtc: new Date().toISOString(),
    hostCpuProfile,
    amortizationWorkloadsPerClass: denom,
    totalBuildMs,
    billingJustification: M717_PREBUILT_BILLING.justification,
    byClass,
  };
}

export interface M717LoadedPrebuiltArtifact {
  readonly specialistClass: M717SpecialistClass;
  readonly variantId: string;
  readonly binaryPath: string;
  readonly binarySha256: string;
  readonly loadVerifyMs: number;
  readonly amortizedBuildMs: number;
  readonly fullBuildMs: number;
  readonly billedArtifactCoreMs: number;
  readonly hostProfileMatched: boolean;
}

export function loadAndVerifyM717PrebuiltArtifact(input: {
  readonly specialistClass: M717SpecialistClass;
  readonly manifest: M717PrebuiltArtifactManifest;
  readonly host?: M711HostProfile;
  readonly rootDir?: string;
}): M717LoadedPrebuiltArtifact {
  const t0 = performance.now();
  const rootDir = input.rootDir ?? process.cwd();
  const entry = input.manifest.byClass[input.specialistClass];
  if (!entry) {
    throw new Error("M717_PREBUILT_MISSING_CLASS: " + input.specialistClass);
  }
  const liveHost = readM717HostCpuProfile(input.host ?? readM711HostProfile());
  const expected = entry.hostCpuProfile;
  const hostProfileMatched =
    liveHost.arch === expected.arch &&
    liveHost.platform === expected.platform &&
    liveHost.avx512f === expected.avx512f &&
    liveHost.avx2 === expected.avx2 &&
    liveHost.fma === expected.fma;
  if (!hostProfileMatched) {
    throw new Error(
      "M717_HOST_PROFILE_MISMATCH: expected " +
        JSON.stringify(expected) +
        " got " +
        JSON.stringify(liveHost),
    );
  }
  const binaryPath = path.join(rootDir, entry.binaryRelPath);
  if (!existsSync(binaryPath)) {
    throw new Error("M717_PREBUILT_BINARY_MISSING: " + binaryPath);
  }
  const st = statSync(binaryPath);
  if (!st.isFile() || st.size !== entry.binaryBytes) {
    throw new Error("M717_PREBUILT_SIZE_MISMATCH: expected " + entry.binaryBytes + " got " + st.size);
  }
  const { sha256 } = sha256FileBytes(binaryPath);
  if (sha256 !== entry.binarySha256) {
    throw new Error("M717_PREBUILT_SHA_MISMATCH: expected " + entry.binarySha256 + " got " + sha256);
  }
  const loadVerifyMs = r3(performance.now() - t0);
  const billedArtifactCoreMs = r3(entry.amortizedBuildMs + loadVerifyMs);
  return {
    specialistClass: input.specialistClass,
    variantId: entry.variantId,
    binaryPath,
    binarySha256: sha256,
    loadVerifyMs,
    amortizedBuildMs: entry.amortizedBuildMs,
    fullBuildMs: entry.buildMs,
    billedArtifactCoreMs,
    hostProfileMatched,
  };
}

export function m717CandidateSpec(variantId: string, binaryPath: string): CandidateSpec {
  return {
    candidateId: variantId,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: variantId, binaryPath, leanBinaryNoOpenBlas: true },
    simulationOnly: false,
  };
}

export function m717FullBuildCostForClass(
  manifest: M717PrebuiltArtifactManifest,
  w: MatrixWorkload,
): number {
  const cls = m716SpecialistClassFor(w);
  return manifest.byClass[cls].buildMs;
}
