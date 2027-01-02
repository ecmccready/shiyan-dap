/**
 * M715 One-Path, Symmetric-Probe Regression Test, Pre-Probe Skip Prior Unit Test,
 * Fused Byte-Parity Test, & Calibration-Reuse Integrity Check.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  evaluateM715PreProbeSkipPrior,
  M715_SYMMETRIC_PROBE_OPTIONS,
  runM715SymmetricPairedSearchProbe,
  runM715UnifiedDecision,
  verifyM715ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import { ensureM715Binaries, m715MatrixLeverSpace } from "../src/lib/optimization-intelligence-plane/m715-levers";
import { M715_PRE_PROBE_SKIP } from "../src/lib/optimization-intelligence-plane/m715-protocol";

async function main(): Promise<void> {
  const bins = ensureM715Binaries();
  const host = readM711HostProfile();

  // 1) Byte-identical m711-engine.ts & calibration reuse
  const cal = verifyM715ReusedCalibration();
  assert.equal(cal.passed, true);
  console.log(
    "PASS [m711-engine.ts byte-identical SHA-256 & M711 calibration reused: " +
      cal.falseWins + "/" + cal.totalChecks + " (" + cal.falseWinRatePct + "%), SHIYAN=" +
      cal.shiyanFalseWins + "/" + cal.shiyanChecks + "]",
  );

  // 2) Experience store & discarded variants recorded
  const exp = loadM715VerifiedExperience();
  assert.ok(exp.sealedReceiptCount >= 10);
  assert.ok(exp.discardedVariants.length >= 6, "expected >=6 discarded gemm variants recorded");
  assert.equal(exp.extraBilledArchiveCostMs, 0);
  assert.ok(exp.preProbeRoutingCoreMs <= M715_PRE_PROBE_SKIP.maxSkipOverheadCoreMs);
  console.log(
    "PASS [Experience store retained " + exp.sealedReceiptCount + " sealed receipts, " +
      exp.discardedVariants.length + " discarded gemm variants, amortized=" +
      exp.amortizedExperienceCoreMs + "ms, preProbeRoute=" + exp.preProbeRoutingCoreMs + "ms]",
  );

  // 3) Fused output byte-identical parity with M711
  const f711 = "/tmp/.m715-onepath-f711.bin";
  const f715 = "/tmp/.m715-onepath-f715.bin";
  execFileSync(bins.shiyanM711, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", "7", "9", "8", "6000", "71500101", "1", f711], { stdio: "pipe" });
  execFileSync(bins.shiyanM715, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", "7", "9", "8", "6000", "71500101", "1", f715], { stdio: "pipe" });
  assert.equal(readFileSync(f711).equals(readFileSync(f715)), true, "Fused output must be byte-identical to M711");
  rmSync(f711, { force: true });
  rmSync(f715, { force: true });
  console.log("PASS [Fused path sy_m711_lean_fused_f byte-identical to M711]");

  // 4) Symmetric probe waitForQuiet regression test
  assert.equal(M715_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, M715_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet);
  const ws = deriveWorkloads(71500101, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const w0 = ws[0]!;
  const cand0 = m715MatrixLeverSpace(w0, host).candidates[0]!;
  const probe = await runM715SymmetricPairedSearchProbe({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m715-onepath-sym",
    pairSeed: 71500101,
  });
  assert.equal(probe.waitForQuietUsed[0], probe.waitForQuietUsed[1]);
  assert.equal(probe.pairedSearchSample.answerPassed, true);
  console.log("PASS [Symmetric paired probe waitForQuiet=" + JSON.stringify(probe.waitForQuietUsed) + ", bit-exact]");

  // 5) Pre-probe skip prior unit test (synthetic low-gain prior triggers PRE_PROBE_SKIP at <= 5ms, 0 compile/probe/confirm)
  const lowGainPriors = {
    ...exp.preProbeSkipPriors,
    small_gemm: {
      ...exp.preProbeSkipPriors.small_gemm,
      freeInterceptMs: 10.0,
      freeSlopeMsPerGflop: 0.0,
      shiyanInterceptMs: 9.8,
      shiyanSlopeMsPerGflop: 0.0,
    },
  };
  const skipEval = evaluateM715PreProbeSkipPrior({
    workload: w0,
    priors: lowGainPriors,
    amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    aaNoiseFloorPct: 5.0,
  });
  assert.equal(skipEval.shouldSkipPreProbe, true);
  assert.ok(skipEval.routingOverheadCoreMs <= M715_PRE_PROBE_SKIP.maxSkipOverheadCoreMs);
  const skipRes = await runM715UnifiedDecision({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    priors: lowGainPriors,
    amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    noiseFloorPct: 5.0,
    workDir: "/tmp/m715-onepath-skip",
    searchSeeds: searchSeedsFor(71500101, 0, 5),
    confirmSeed: 71500199,
    contextLabel: "onepath-skip-test",
  });
  assert.equal(skipRes.action, "PRE_PROBE_SKIP");
  assert.equal(skipRes.amortizedExperienceBilledMs, 0);
  assert.equal(skipRes.verificationCoreMs, 0);
  assert.ok(skipRes.totalOneTimeCoreMs <= M715_PRE_PROBE_SKIP.maxSkipOverheadCoreMs);
  assert.equal(skipRes.deployedCandidateId, expertCandidate(w0).candidateId);
  console.log("PASS [Pre-probe skip prior triggers PRE_PROBE_SKIP at " + skipRes.totalOneTimeCoreMs + "ms <= 5ms, 0ms compile/probe/confirm]");

  console.log("M715 ONE-PATH CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
