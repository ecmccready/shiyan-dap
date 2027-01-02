/**
 * M717 One-Path, Billed Prebuilt Artifact Verification, Decide-Before-Compile Gemm Probe Gate,
 * Symmetric-Probe Regression Test, & Calibration-Reuse Integrity Check.
 */
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  M717_SYMMETRIC_PROBE_OPTIONS,
  runM717UnifiedDecision,
  verifyM717ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import { loadAndVerifyM717PrebuiltArtifact } from "../src/lib/optimization-intelligence-plane/m717-levers";
import { M717_PREBUILT_BILLING } from "../src/lib/optimization-intelligence-plane/m717-protocol";

async function main(): Promise<void> {
  ensureM711Binaries();
  const host = readM711HostProfile();

  // 1) Byte-identical m711-engine.ts & calibration reuse
  const cal = verifyM717ReusedCalibration();
  assert.equal(cal.passed, true);
  console.log(
    "PASS [m711-engine.ts byte-identical SHA-256 & M711 calibration reused: " +
      cal.falseWins + "/" + cal.totalChecks + " (" + cal.falseWinRatePct + "%), SHIYAN=" +
      cal.shiyanFalseWins + "/" + cal.shiyanChecks + "]",
  );

  // 2) Experience & prebuilt manifest integrity
  const exp = loadM717VerifiedExperience();
  assert.equal(exp.extraBilledArchiveCostMs, 0);
  assert.equal(exp.fusedByteParityVerified, true);
  assert.ok(exp.discardedVariants.length >= 8);
  assert.equal(exp.prebuiltManifest.amortizationWorkloadsPerClass, M717_PREBUILT_BILLING.amortizationWorkloadsPerClass);

  // 3) Live load + SHA-256 + host CPU profile verification of all 3 prebuilt artifacts
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const loaded = loadAndVerifyM717PrebuiltArtifact({ specialistClass: cls, manifest: exp.prebuiltManifest, host });
    assert.equal(loaded.hostProfileMatched, true);
    assert.ok(loaded.loadVerifyMs >= 0 && loaded.loadVerifyMs < 50);
    assert.ok(loaded.amortizedBuildMs > 0 && loaded.fullBuildMs > loaded.amortizedBuildMs);
    console.log(
      "PASS [prebuilt " + cls + " verified live: " + loaded.variantId +
        ", buildMs=" + loaded.fullBuildMs + "ms, amort=" + loaded.amortizedBuildMs +
        "ms, loadVerify=" + loaded.loadVerifyMs + "ms, billed=" + loaded.billedArtifactCoreMs + "ms]",
    );
  }

  // 4) Symmetric probe options check
  assert.equal(M717_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, false);
  assert.equal(M717_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet, false);

  // 5) One-path unified decision smoke test on training seed 71700101 (small_gemm + small_fused)
  const ws = deriveWorkloads(71700101, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const smallGemm = ws.find((w) => w.kernelFamily === "batched_gemm" && w.m <= 10)!;
  const fusedW = ws.find((w) => w.kernelFamily === "fused_gemm_bias_relu")!;

  const tmpDir = "/tmp/m717-one-path-check";
  rmSync(tmpDir, { recursive: true, force: true });

  const gDec = await runM717UnifiedDecision({
    workload: smallGemm,
    bestFreeArm: "EXPERT_SETUP",
    measuredBestFreeCoreMs: 12.0,
    bestFreeCandidate: expertCandidate(smallGemm),
    prebuiltManifest: exp.prebuiltManifest,
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    host,
    noiseFloorPct: 3.0,
    workDir: tmpDir + "/gemm",
    searchSeeds: searchSeedsFor(71700101, 0, 5),
    confirmSeed: 71700101 + 11,
    contextLabel: "one-path:gemm",
  });
  assert.ok(gDec.billedArtifactCoreMs < 15, "Expected low prebuilt artifact cost, got " + gDec.billedArtifactCoreMs);
  assert.equal(gDec.gemmProbeGate.applied || gDec.action === "PRE_PROBE_SKIP", true);
  console.log("PASS [one-path gemm decision: action=" + gDec.action + ", billedArtifact=" + gDec.billedArtifactCoreMs + "ms, oneTime=" + gDec.totalOneTimeCoreMs + "ms]");

  const fDec = await runM717UnifiedDecision({
    workload: fusedW,
    bestFreeArm: "EXPERT_SETUP",
    measuredBestFreeCoreMs: 14.0,
    bestFreeCandidate: expertCandidate(fusedW),
    prebuiltManifest: exp.prebuiltManifest,
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    host,
    noiseFloorPct: 3.0,
    workDir: tmpDir + "/fused",
    searchSeeds: searchSeedsFor(71700101, 2, 5),
    confirmSeed: 71700101 + 29,
    contextLabel: "one-path:fused",
  });
  assert.ok(fDec.billedArtifactCoreMs > 0 && fDec.billedArtifactCoreMs < 15);
  console.log("PASS [one-path fused decision: action=" + fDec.action + ", billedArtifact=" + fDec.billedArtifactCoreMs + "ms, oneTime=" + fDec.totalOneTimeCoreMs + "ms]");

  rmSync(tmpDir, { recursive: true, force: true });
  console.log("M717 ONE-PATH CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
