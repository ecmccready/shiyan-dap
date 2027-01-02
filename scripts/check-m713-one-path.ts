/**
 * M713 One-Path, Symmetric-Probe Regression Test, & Calibration-Reuse Integrity Check.
 * Verifies:
 *  1. m711-engine.ts byte-identical SHA-256 & reused M711 calibration receipt SHA-256.
 *  2. Verified-Experience Store retains M699-M707 sealed receipts + M712 archive/discarded merges at 0ms extra billed cost.
 *  3. REGRESSION TEST: runM713SymmetricPairedSearchProbe invokes BOTH trial halves with IDENTICAL waitForQuiet (false === false).
 *  4. Best-free-arm fallback deploys DEFAULTS when DEFAULTS is fastest and candidate is slower (0% regression).
 *  5. Live bit-exact paired search probe using M711 lean kernel (~73.1ms amortized).
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { defaultCandidate, expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  M713_SYMMETRIC_PROBE_OPTIONS,
  runM713SymmetricPairedSearchProbe,
  runM713UnifiedDecision,
  verifyM713ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { loadM713VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m713-experience-store";

async function main(): Promise<void> {
  ensureM711Binaries();
  const host = readM711HostProfile();

  const cal = verifyM713ReusedCalibration();
  assert.equal(cal.passed, true);
  console.log("PASS [m711-engine.ts byte-identical SHA-256 verified & M711 calibration reused: " + cal.falseWins + "/" + cal.totalChecks + " (" + cal.falseWinRatePct + "%), SHIYAN=" + cal.shiyanFalseWins + "/" + cal.shiyanChecks + "]");

  const exp = loadM713VerifiedExperience();
  assert.ok(exp.sealedReceiptCount >= 8);
  assert.ok(exp.m712DiscardedMerges.length >= 4);
  assert.equal(exp.extraBilledBuildCostMs, 0);
  console.log("PASS [Verified-Experience Store retained " + exp.sealedReceiptCount + " sealed receipts + " + exp.m712DiscardedMerges.length + " M712 discarded merges at 0ms extra billed cost]");

  // REGRESSION TEST: prove BOTH halves of the paired search probe receive identical waitForQuiet!
  assert.equal(M713_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, M713_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet);
  const ws = deriveWorkloads(71300997, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const w0 = ws[0]!;
  const cand0 = m711MatrixLeverSpace(w0, host).candidates[0]!;
  const seenWaitForQuiet: boolean[] = [];
  const spyProbe = await runM713SymmetricPairedSearchProbe({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m713-onepath-spy",
    pairSeed: 71301,
    trialRunner: (async (_spec, opts) => {
      seenWaitForQuiet.push(Boolean(opts?.waitForQuiet));
      return {
        exitCode: 0,
        totalCostCoreMs: 10.0,
        interference: { disturbed: false, disturbanceReasons: [] },
      } as unknown as Awaited<ReturnType<typeof import("../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity").runArbitraryCommandTrial>>;
    }),
  });
  assert.equal(seenWaitForQuiet.length, 2);
  assert.equal(seenWaitForQuiet[0], seenWaitForQuiet[1], "both probe halves must use identical waitForQuiet");
  assert.equal(spyProbe.waitForQuietUsed[0], spyProbe.waitForQuietUsed[1]);
  console.log("PASS [REGRESSION TEST: paired search probe waitForQuiet strictly symmetric: " + JSON.stringify(seenWaitForQuiet) + "]");

  // Best-free-arm fallback invariant
  const defCand = defaultCandidate(w0);
  const skipDec = await runM713UnifiedDecision({
    workload: w0,
    armRecs: [
      {
        searchCostMs: 25,
        candidate: cand0,
        pairedSearchSample: { candidateId: cand0.candidateId, baselineId: defCand.candidateId, baseCoreMs: 12.0, candCoreMs: 15.0, excluded: false, answerPassed: true },
      },
    ],
    bestFreeCandidate: defCand,
    amortizedExperienceCoreMs: 73.1,
    noiseFloorPct: 3.0,
    confirmWorkDir: "/tmp/m713-onepath-skip",
    confirmSeed: 71302,
    contextLabel: "onepath:skip-defaults",
  });
  assert.equal(skipDec.action, "SKIP_TO_BEST_FREE");
  assert.equal(skipDec.deployedCandidateId, defCand.candidateId);
  console.log("PASS [best-free-arm fallback deploys DEFAULTS when DEFAULTS is fastest & candidate is slower (0% regression)]");

  // Live symmetric paired search probe
  const liveProbe = await runM713SymmetricPairedSearchProbe({
    workload: w0,
    candidate: cand0,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m713-onepath-live",
    pairSeed: 71303,
  });
  assert.equal(liveProbe.pairedSearchSample.answerPassed, true);
  console.log("PASS [live symmetric paired search probe bit-exact: " + cand0.candidateId + "=" + liveProbe.pairedSearchSample.candCoreMs.toFixed(2) + "ms vs expert=" + liveProbe.pairedSearchSample.baseCoreMs.toFixed(2) + "ms]");

  execFileSync("rm", ["-rf", "/tmp/m713-onepath-spy", "/tmp/m713-onepath-skip", "/tmp/m713-onepath-live"]);
  console.log("M713 ONE-PATH CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
