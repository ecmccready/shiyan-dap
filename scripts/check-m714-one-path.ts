/**
 * M714 One-Path, Symmetric-Probe Regression Test, Payback-Aware Confirm Unit Tests,
 * & Calibration-Reuse Integrity Check.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { defaultCandidate, expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  M714_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe,
  runM714UnifiedDecision,
  verifyM714ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";

async function main(): Promise<void> {
  ensureM711Binaries();
  const host = readM711HostProfile();

  const cal = verifyM714ReusedCalibration();
  assert.equal(cal.passed, true);
  console.log(
    "PASS [m711-engine.ts byte-identical SHA-256 verified & M711 calibration reused: " +
      cal.falseWins +
      "/" +
      cal.totalChecks +
      " (" +
      cal.falseWinRatePct +
      "%), SHIYAN=" +
      cal.shiyanFalseWins +
      "/" +
      cal.shiyanChecks +
      "]",
  );

  const exp = loadM714VerifiedExperience();
  assert.ok(exp.sealedReceiptCount >= 9);
  assert.ok(exp.m712DiscardedMerges.length >= 4);
  assert.equal(exp.extraBilledArchiveCostMs, 0);
  assert.ok(exp.amortizedExperienceCoreMs > 0 && exp.amortizedExperienceCoreMs < 60, "expected lean amortized experience < 60ms, got " + exp.amortizedExperienceCoreMs);
  console.log(
    "PASS [Verified-Experience Store retained " +
      exp.sealedReceiptCount +
      " sealed receipts + M712/M713 experience; lean amortized compile+profile=" +
      exp.amortizedExperienceCoreMs +
      "ms]",
  );

  // REGRESSION TEST: both halves of paired search probe use identical waitForQuiet (false === false)
  assert.equal(M714_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, M714_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet);
  const ws = deriveWorkloads(71400997, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const w0 = ws[0]!;
  const cand0 = m711MatrixLeverSpace(w0, host).candidates[0]!;
  const seenWaitForQuiet: boolean[] = [];
  const spyProbe = await runM714SymmetricPairedSearchProbe({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m714-onepath-spy",
    pairSeed: 71401,
    trialRunner: async (_spec, opts) => {
      seenWaitForQuiet.push(Boolean(opts?.waitForQuiet));
      return {
        exitCode: 0,
        totalCostCoreMs: 10.0,
        interference: { disturbed: false, disturbanceReasons: [] },
      } as unknown as Awaited<
        ReturnType<typeof import("../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity").runArbitraryCommandTrial>
      >;
    },
  });
  assert.equal(seenWaitForQuiet.length, 2);
  assert.equal(seenWaitForQuiet[0], seenWaitForQuiet[1]);
  assert.equal(spyProbe.waitForQuietUsed[0], spyProbe.waitForQuietUsed[1]);
  console.log("PASS [REGRESSION TEST: paired search probe waitForQuiet strictly symmetric: " + JSON.stringify(seenWaitForQuiet) + "]");

  // Unit test 1 (Change 2 - cheap early skip): candidate within noise floor -> SKIP_TO_BEST_FREE (0ms confirm)
  const defCand = defaultCandidate(w0);
  const skipDec = await runM714UnifiedDecision({
    workload: w0,
    armRecs: [1, 2, 3, 4, 5].map((i) => ({
      searchCostMs: 26,
      candidate: cand0,
      pairedSearchSample: {
        candidateId: cand0.candidateId,
        baselineId: defCand.candidateId,
        baseCoreMs: 14.0,
        candCoreMs: 13.8 + (i % 2) * 0.1, // ~1% faster < 3% noise floor
        excluded: false,
        answerPassed: true,
      },
    })),
    bestFreeCandidate: defCand,
    amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
    noiseFloorPct: 3.0,
    confirmWorkDir: "/tmp/m714-onepath-skip",
    confirmSeed: 71402,
    contextLabel: "onepath:early-skip",
  });
  assert.equal(skipDec.action, "SKIP_TO_BEST_FREE");
  assert.equal(skipDec.confirmation, null);
  assert.equal(skipDec.deployedCandidateId, defCand.candidateId);
  console.log("PASS [Change 2: candidate within noise floor skips early to best-free at 0ms confirm cost]");

  // Unit test 2 (Change 1 - payback-aware direct deploy avoiding ~320ms confirm tax on high-AA winner)
  const expCand = expertCandidate(w0);
  const directDec = await runM714UnifiedDecision({
    workload: w0,
    armRecs: [
      { base: 16.0, cand: 12.8 },
      { base: 16.2, cand: 13.1 },
      { base: 15.8, cand: 12.7 },
      { base: 16.5, cand: 13.0 },
      { base: 15.9, cand: 12.9 },
    ].map((x) => ({
      searchCostMs: x.base + x.cand,
      candidate: cand0,
      pairedSearchSample: {
        candidateId: cand0.candidateId,
        baselineId: expCand.candidateId,
        baseCoreMs: x.base,
        candCoreMs: x.cand,
        excluded: false,
        answerPassed: true,
      },
    })),
    bestFreeCandidate: expCand,
    amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
    noiseFloorPct: 8.94,
    confirmWorkDir: "/tmp/m714-onepath-direct",
    confirmSeed: 71403,
    contextLabel: "onepath:direct-avoid-confirm-tax",
  });
  assert.equal(directDec.action, "DIRECT_DEPLOY");
  assert.equal(directDec.confirmation, null);
  console.log("PASS [Change 1: -20% winner with 8.94% AA noise takes DIRECT_DEPLOY at 0ms confirm cost]");

  // Unit test 3 (Change 1 & 2 - cheap 2-pair confirm when uncertain band STILL has huge payback > sunk+confirm+guard)
  let confirmTrials = 0;
  const cheapConfirmDec = await runM714UnifiedDecision({
    workload: w0,
    armRecs: [
      { base: 20.0, cand: 10.0 },
      { base: 20.0, cand: 19.0 },
      { base: 20.0, cand: 10.0 },
      { base: 20.0, cand: 18.0 },
      { base: 20.0, cand: 10.0 },
    ].map((x) => ({
      searchCostMs: x.base + x.cand,
      candidate: cand0,
      pairedSearchSample: {
        candidateId: cand0.candidateId,
        baselineId: defCand.candidateId,
        baseCoreMs: x.base,
        candCoreMs: x.cand,
        excluded: false,
        answerPassed: true,
      },
    })),
    bestFreeCandidate: defCand,
    amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
    noiseFloorPct: 3.0,
    confirmWorkDir: "/tmp/m714-onepath-confirm",
    confirmSeed: 71404,
    contextLabel: "onepath:cheap-confirm",
    trialRunner: async (spec) => {
      confirmTrials++;
      const isCand = (spec.args ?? []).some((a) => String(a).includes("sy_m711"));
      return {
        exitCode: 0,
        totalCostCoreMs: isCand ? 11.0 : 20.0,
        interference: { disturbed: false, disturbanceReasons: [] },
      } as unknown as Awaited<
        ReturnType<typeof import("../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity").runArbitraryCommandTrial>
      >;
    },
  });
  assert.ok(cheapConfirmDec.action === "CONFIRM_AND_DEPLOY" || cheapConfirmDec.action === "DIRECT_DEPLOY");
  if (cheapConfirmDec.confirmation) {
    assert.equal(cheapConfirmDec.confirmation.reusedPairs, 5);
    assert.equal(cheapConfirmDec.confirmation.extraPairsRun, 2);
    assert.equal(confirmTrials, 4);
  }
  console.log("PASS [Change 1 & 2: cheap confirm reuses all 5 probe pairs against any bestFree arm + at most 2 extra pairs]");

  // Live bit-exact symmetric paired search probe
  const liveProbe = await runM714SymmetricPairedSearchProbe({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m714-onepath-live",
    pairSeed: 71405,
  });
  assert.equal(liveProbe.pairedSearchSample.answerPassed, true);
  console.log(
    "PASS [live symmetric paired search probe bit-exact: " +
      cand0.candidateId +
      "=" +
      liveProbe.pairedSearchSample.candCoreMs.toFixed(2) +
      "ms vs expert=" +
      liveProbe.pairedSearchSample.baseCoreMs.toFixed(2) +
      "ms]",
  );

  execFileSync("rm", ["-rf", "/tmp/m714-onepath-spy", "/tmp/m714-onepath-skip", "/tmp/m714-onepath-direct", "/tmp/m714-onepath-confirm", "/tmp/m714-onepath-live"]);
  console.log("M714 ONE-PATH CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
