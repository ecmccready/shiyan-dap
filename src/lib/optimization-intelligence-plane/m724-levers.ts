/**
 * M724 Minimal-TU & Shared-Object Medium-GEMM Builder & Verifier (CPU_LIVE):
 *  - Compiles standalone shiyan_m724_medium_gemm.c with ultra-lean profiles and targeted pragmas.
 *  - Also supports benchmarking libshiyan_m724_ukernel.so + shiyan_m724_wrap.c with honest full-build disclosure.
 *  - Reuses M720 small_gemm and fused prebuilt binaries unchanged.
 *  - Verifies m722-engine.ts SHA-256 against M722's 0/48 A/A calibration receipt.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical, sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { readM711HostProfile, type M711HostProfile } from "./m711-levers";
import { ensureM716SharedHarnessObj } from "./m716-levers";
import { readM717HostCpuProfile, sha256FileBytes } from "./m717-levers";
import type {
  M720CompileProfileId,
  M720PrebuiltArtifactEntry,
  M720PrebuiltArtifactManifest,
} from "./m720-experience-store";
import { M720_BILLING } from "./m720-protocol";
import type { M724BuildProfileId } from "./m724-experience-store";
import {
  M724_REUSED_M722_AA_CALIBRATION_REL_PATH,
  M724_REUSED_M722_ENGINE_SHA256,
} from "./m724-protocol";

export const M724_MEDIUM_GEMM_SRC_PATH = path.join(HW_DIR, "shiyan_m724_medium_gemm.c");
export const M724_MEDIUM_GEMM_SRC_REL_PATH = "hw/m686-intelligence-plane/shiyan_m724_medium_gemm.c";
export const M724_UKERNEL_SRC_PATH = path.join(HW_DIR, "shiyan_m724_ukernel.c");
export const M724_WRAP_SRC_PATH = path.join(HW_DIR, "shiyan_m724_wrap.c");
export const M724_PREBUILT_DIR = path.join(HW_CACHE, "m724-prebuilt");
export const M724_PREBUILT_REL_DIR = "hw/m686-intelligence-plane/.cache/m724-prebuilt";

export const M724_BUILD_PROFILES: Record<Exclude<M724BuildProfileId, "SO_WRAP_O0">, readonly string[]> = {
  MIN_O1_PLUS: [
    "-O1", "-fstrict-aliasing", "-fexpensive-optimizations",
    "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts",
    "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
  ],
  MIN_O1_ULTRA: [
    "-O1", "-fstrict-aliasing",
    "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts",
    "-fno-tree-fre", "-fno-tree-ccp", "-fno-tree-dce", "-fno-tree-dse", "-fno-tree-copy-prop",
    "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
  ],
  MIN_O1_PRAGMA: [
    "-O0", "-DM724_PRAGMA_O1",
    "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
  ],
  MIN_OG_FAST: [
    "-Og", "-fstrict-aliasing",
    "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
  ],
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function m724MediumGemmSourceSha(): string {
  return sha256Text(readFileSync(M724_MEDIUM_GEMM_SRC_PATH, "utf8"));
}

export function verifyM724ReusedM722Calibration(rootDir = process.cwd()): {
  readonly passed: boolean;
  readonly m722EngineSha256: string;
  readonly aaCalibrationReceiptSha256: string;
  readonly totalChecks: number;
  readonly falseWins: number;
} {
  const enginePath = path.join(rootDir, "src/lib/optimization-intelligence-plane/m722-engine.ts");
  const engineSha = createHash("sha256").update(readFileSync(enginePath)).digest("hex");
  assert.equal(
    engineSha,
    M724_REUSED_M722_ENGINE_SHA256,
    "m722-engine.ts SHA-256 mismatch — cannot reuse M722 A/A calibration",
  );
  const aaPath = path.join(rootDir, M724_REUSED_M722_AA_CALIBRATION_REL_PATH);
  assert.ok(existsSync(aaPath), "Missing M722 A/A calibration receipt");
  const aaRaw = JSON.parse(readFileSync(aaPath, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = aaRaw;
  assert.equal(sha256Canonical(body), receiptSha256, "M722 A/A calibration receipt SHA-256 mismatch");
  assert.equal(aaRaw.m722EngineSha256, engineSha, "M722 A/A calibration engine SHA mismatch");
  assert.equal(aaRaw.passed, true, "M722 A/A calibration did not pass");
  return {
    passed: true,
    m722EngineSha256: engineSha,
    aaCalibrationReceiptSha256: String(receiptSha256),
    totalChecks: Number(aaRaw.totalChecks ?? 0),
    falseWins: Number(aaRaw.falseWins ?? 0),
  };
}

export function compileM724MediumGemmBinary(input: {
  readonly buildProfile: Exclude<M724BuildProfileId, "SO_WRAP_O0">;
  readonly outBinPath: string;
  readonly host?: M711HostProfile;
}): { readonly binaryPath: string; readonly compileAndLinkMs: number; readonly compileFlags: readonly string[] } {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();
  const isaFlags = host.isa.avx512f ? ["-mavx512f", "-mfma"] : ["-march=native"];
  const profFlags = M724_BUILD_PROFILES[input.buildProfile];
  const args = [
    ...profFlags,
    "-pipe", "-std=c11", "-ffp-contract=fast",
    ...isaFlags,
    "-DHAVE_SHIYAN_STRUCT",
    harnessObj,
    M724_MEDIUM_GEMM_SRC_PATH,
    "-lm",
    "-o", input.outBinPath,
  ];
  const t0 = performance.now();
  execFileSync("cc", args, { stdio: "pipe" });
  const compileAndLinkMs = r3(performance.now() - t0);
  return {
    binaryPath: input.outBinPath,
    compileAndLinkMs,
    compileFlags: [...profFlags, ...isaFlags],
  };
}

export function compileM724SoWrapBinary(input: {
  readonly outDir: string;
  readonly outBinPath: string;
  readonly host?: M711HostProfile;
}): {
  readonly binaryPath: string;
  readonly soPath: string;
  readonly ukernelSoBuildMs: number;
  readonly wrapperBuildMs: number;
  readonly totalBuildMs: number;
} {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(input.outDir, { recursive: true });
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();
  const isaFlags = host.isa.avx512f ? ["-mavx512f", "-mfma"] : ["-march=native"];
  const soPath = path.join(input.outDir, "libshiyan_m724_ukernel.so");

  const tSo = performance.now();
  execFileSync(
    "cc",
    [
      "-shared", "-fPIC", "-O1", "-fstrict-aliasing", "-fexpensive-optimizations",
      "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts",
      "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
      "-pipe", "-std=c11", "-ffp-contract=fast", ...isaFlags,
      M724_UKERNEL_SRC_PATH, "-o", soPath,
    ],
    { stdio: "pipe" },
  );
  const ukernelSoBuildMs = r3(performance.now() - tSo);

  const tWrap = performance.now();
  execFileSync(
    "cc",
    [
      "-O0", "-fno-asynchronous-unwind-tables", "-fno-stack-protector",
      "-pipe", "-std=c11", harnessObj, M724_WRAP_SRC_PATH,
      "-L" + input.outDir, "-Wl,-rpath," + input.outDir, "-lshiyan_m724_ukernel",
      "-lm", "-o", input.outBinPath,
    ],
    { stdio: "pipe" },
  );
  const wrapperBuildMs = r3(performance.now() - tWrap);

  return {
    binaryPath: input.outBinPath,
    soPath,
    ukernelSoBuildMs,
    wrapperBuildMs,
    totalBuildMs: r3(ukernelSoBuildMs + wrapperBuildMs),
  };
}

export function buildM724ManifestWithMediumGemm(input: {
  readonly baseM720Manifest: M720PrebuiltArtifactManifest;
  readonly variantId: string;
  readonly buildProfile: Exclude<M724BuildProfileId, "SO_WRAP_O0">;
  readonly host?: M711HostProfile;
}): { readonly mediumGemmEntry: M720PrebuiltArtifactEntry; readonly manifest: M720PrebuiltArtifactManifest } {
  const host = input.host ?? readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  mkdirSync(M724_PREBUILT_DIR, { recursive: true });
  const binName = "matrix_trial_m724_prebuilt_medium_gemm_" + input.variantId + "_" + input.buildProfile.toLowerCase();
  const outBinPath = path.join(M724_PREBUILT_DIR, binName);
  const compiled = compileM724MediumGemmBinary({
    buildProfile: input.buildProfile,
    outBinPath,
    host,
  });
  const { sha256, bytes } = sha256FileBytes(compiled.binaryPath);
  const amort = M720_BILLING.amortizationWorkloadsPerClass;
  const mediumGemmEntry: M720PrebuiltArtifactEntry = {
    specialistClass: "medium_gemm",
    variantId: input.variantId,
    variantMacro: "M724_MIN_MR4_KU1_" + input.buildProfile,
    compileProfile: input.buildProfile as unknown as M720CompileProfileId,
    compileFlags: compiled.compileFlags,
    binaryRelPath: M724_PREBUILT_REL_DIR + "/" + binName,
    binarySha256: sha256,
    binaryBytes: bytes,
    sourceRelPath: M724_MEDIUM_GEMM_SRC_REL_PATH,
    sourceSha256: m724MediumGemmSourceSha(),
    buildMs: r3(compiled.compileAndLinkMs),
    amortizedBuildMs: r2(compiled.compileAndLinkMs / amort),
    amortizationWorkloadsPerClass: amort,
  };
  const byClass = {
    ...input.baseM720Manifest.byClass,
    medium_gemm: mediumGemmEntry,
  };
  const totalBuildMs = r3(
    byClass.small_gemm.buildMs + byClass.medium_gemm.buildMs + byClass.fused.buildMs,
  );
  const body = {
    manifestVersion: "m724-v1" as unknown as "m720-v1",
    createdAtUtc: new Date().toISOString(),
    hostCpuProfile,
    amortizationWorkloadsPerClass: amort,
    byClass,
    totalBuildMs,
    m718ReferenceTotalBuildMs: input.baseM720Manifest.m718ReferenceTotalBuildMs,
    buildReductionVsM718Ms: r3(input.baseM720Manifest.m718ReferenceTotalBuildMs - totalBuildMs),
    buildReductionVsM718Pct: r2(((input.baseM720Manifest.m718ReferenceTotalBuildMs - totalBuildMs) / Math.max(0.1, input.baseM720Manifest.m718ReferenceTotalBuildMs)) * 100),
  };
  const manifest: M720PrebuiltArtifactManifest = {
    ...body,
    manifestSha256: sha256Canonical(body),
  };
  return { mediumGemmEntry, manifest };
}
