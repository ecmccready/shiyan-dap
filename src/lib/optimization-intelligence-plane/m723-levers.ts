/**
 * M723 Cheaper Medium-GEMM Prebuilt Specialist Builder & Verifier (CPU_LIVE):
 *  - Compiles standalone shiyan_m723_medium_gemm.c with lean compile profiles.
 *  - Reuses M720 small_gemm and fused prebuilt binaries unchanged (verified by SHA-256).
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
import type { M723CompileProfileId } from "./m723-experience-store";
import {
  M723_REUSED_M722_AA_CALIBRATION_REL_PATH,
  M723_REUSED_M722_ENGINE_SHA256,
} from "./m723-protocol";

export const M723_MEDIUM_GEMM_SRC_PATH = path.join(HW_DIR, "shiyan_m723_medium_gemm.c");
export const M723_MEDIUM_GEMM_SRC_REL_PATH = "hw/m686-intelligence-plane/shiyan_m723_medium_gemm.c";
export const M723_PREBUILT_DIR = path.join(HW_CACHE, "m723-prebuilt");
export const M723_PREBUILT_REL_DIR = "hw/m686-intelligence-plane/.cache/m723-prebuilt";

export const M723_COMPILE_PROFILES: Record<M723CompileProfileId, readonly string[]> = {
  OG_LEAN: ["-Og", "-fstrict-aliasing", "-fpeephole2", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O1_FAST: ["-O1", "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O1_PLUS: ["-O1", "-fstrict-aliasing", "-fexpensive-optimizations", "-fno-ivopts", "-fno-tree-vrp", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O1_IV: ["-O1", "-fstrict-aliasing", "-fschedule-insns2", "-fno-tree-vrp", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_TRIM: ["-O2", "-fno-tree-vectorize", "-fno-tree-slp-vectorize", "-fno-ipa-cp", "-fno-ipa-sra", "-fno-tree-pre", "-fno-gcse", "-fno-tree-vrp", "-fno-ivopts", "-fno-tree-dominator-opts", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_KEEP_IV: ["-O2", "-fno-tree-vectorize", "-fno-tree-slp-vectorize", "-fno-ipa-cp", "-fno-ipa-sra", "-fno-ipa-pure-const", "-fno-ipa-reference", "-fno-tree-vrp", "-fno-tree-dominator-opts", "-fno-tree-tail-merge", "-fno-crossjumping", "-fno-reorder-blocks", "-fno-caller-saves", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
  O2_LEAN: ["-O2", "-fno-asynchronous-unwind-tables", "-fno-stack-protector"],
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function m723MediumGemmSourceSha(): string {
  return sha256Text(readFileSync(M723_MEDIUM_GEMM_SRC_PATH, "utf8"));
}

export function verifyM723ReusedM722Calibration(rootDir = process.cwd()): {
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
    M723_REUSED_M722_ENGINE_SHA256,
    "m722-engine.ts SHA-256 mismatch — cannot reuse M722 A/A calibration",
  );
  const aaPath = path.join(rootDir, M723_REUSED_M722_AA_CALIBRATION_REL_PATH);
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

export function compileM723MediumGemmBinary(input: {
  readonly variantMacro: string;
  readonly compileProfile: M723CompileProfileId;
  readonly outBinPath: string;
  readonly srcPath?: string;
  readonly host?: M711HostProfile;
}): { readonly binaryPath: string; readonly compileAndLinkMs: number; readonly compileFlags: readonly string[] } {
  const harnessObj = ensureM716SharedHarnessObj();
  mkdirSync(path.dirname(input.outBinPath), { recursive: true });
  const host = input.host ?? readM711HostProfile();
  const srcPath = input.srcPath ?? M723_MEDIUM_GEMM_SRC_PATH;
  const isaFlags = host.isa.avx512f ? ["-mavx512f", "-mfma"] : ["-march=native"];
  const profFlags = M723_COMPILE_PROFILES[input.compileProfile];
  const args = [
    ...profFlags,
    "-pipe", "-std=c11", "-ffp-contract=fast",
    ...isaFlags,
    "-DHAVE_SHIYAN_STRUCT",
    "-D" + input.variantMacro,
    harnessObj,
    srcPath,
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

export function buildM723ManifestWithMediumGemm(input: {
  readonly baseM720Manifest: M720PrebuiltArtifactManifest;
  readonly variantId: string;
  readonly variantMacro: string;
  readonly compileProfile: M723CompileProfileId;
  readonly host?: M711HostProfile;
}): { readonly mediumGemmEntry: M720PrebuiltArtifactEntry; readonly manifest: M720PrebuiltArtifactManifest } {
  const host = input.host ?? readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  mkdirSync(M723_PREBUILT_DIR, { recursive: true });
  const binName = "matrix_trial_m723_prebuilt_medium_gemm_" + input.variantId + "_" + input.compileProfile.toLowerCase();
  const outBinPath = path.join(M723_PREBUILT_DIR, binName);
  const compiled = compileM723MediumGemmBinary({
    variantMacro: input.variantMacro,
    compileProfile: input.compileProfile,
    outBinPath,
    host,
  });
  const { sha256, bytes } = sha256FileBytes(compiled.binaryPath);
  const amort = M720_BILLING.amortizationWorkloadsPerClass;
  const mediumGemmEntry: M720PrebuiltArtifactEntry = {
    specialistClass: "medium_gemm",
    variantId: input.variantId,
    variantMacro: input.variantMacro,
    compileProfile: input.compileProfile as unknown as M720CompileProfileId,
    compileFlags: compiled.compileFlags,
    binaryRelPath: path.posix.join(M723_PREBUILT_REL_DIR, binName),
    binarySha256: sha256,
    binaryBytes: bytes,
    sourceRelPath: M723_MEDIUM_GEMM_SRC_REL_PATH,
    sourceSha256: m723MediumGemmSourceSha(),
    buildMs: compiled.compileAndLinkMs,
    amortizedBuildMs: r3(compiled.compileAndLinkMs / amort),
    amortizationWorkloadsPerClass: amort,
  };
  const byClass: M720PrebuiltArtifactManifest["byClass"] = {
    small_gemm: input.baseM720Manifest.byClass.small_gemm,
    medium_gemm: mediumGemmEntry,
    fused: input.baseM720Manifest.byClass.fused,
  };
  const totalBuildMs = r3(byClass.small_gemm.buildMs + byClass.medium_gemm.buildMs + byClass.fused.buildMs);
  const refTotal = input.baseM720Manifest.m718ReferenceTotalBuildMs;
  const manifestBody = {
    hostCpuProfile,
    amortizationWorkloadsPerClass: amort,
    byClass,
    totalBuildMs,
    m718ReferenceTotalBuildMs: refTotal,
    buildReductionVsM718Ms: r3(refTotal - totalBuildMs),
    buildReductionVsM718Pct: r2(((refTotal - totalBuildMs) / Math.max(0.001, refTotal)) * 100),
  };
  const manifest: M720PrebuiltArtifactManifest = {
    ...manifestBody,
    manifestSha256: sha256Canonical(manifestBody),
  };
  return { mediumGemmEntry, manifest };
}
