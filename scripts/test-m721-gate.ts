/**
 * M721 Unit Tests:
 *  1) evaluateM721FreezeGate (row-direct FULL-BUILD primary gate, comparator aliasing guard, baseline mismatch guard, fallback count)
 *  2) evaluateM721EmpiricalBayesProbeGate (robust HL+MAD + EB shrinkage, retry-on-inconclusive, adversarial null & negative veto, bit-exact fail-closed)
 *  3) isM721SeedDisallowed (blocks all earlier & 697xxxxx-720xxxxx & 721001xx/721009xx)
 */
import assert from "node:assert/strict";
import { evaluateM721FreezeGate, type M721GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m721-gate";
import { evaluateM721EmpiricalBayesProbeGate } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import type { M721ClassPrior, M721ProbeDecisionConfig } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { isM721SeedDisallowed } from "../src/lib/optimization-intelligence-plane/m721-protocol";

function makeWorkloads(opts: {
  m721Pair1Wins: number;
  m721Pair2Wins: number;
  m721EconPerRow: number;
  m720EconPerRow: number;
  m721WorstPct?: number;
  baselineMismatch?: boolean;
}): M721GateWorkloadRecord[] {
  const ws: M721GateWorkloadRecord[] = [];
  for (let p = 0; p < 2; p++) {
    const targetWins = p === 0 ? opts.m721Pair1Wins : opts.m721Pair2Wins;
    for (let i = 0; i < 8; i++) {
      const m721Win = i < targetWins;
      ws.push({
        pairIndex: p,
        sharedBestFreeArm: "LIBXSMM_OR_OPENBLAS",
        sharedFreeMs: 10.0,
        sharedFree100Ms: 1000.0,
        rows: [
          {
            strategy: "M706_AS_INTENDED",
            bestFreeArm: "LIBXSMM_OR_OPENBLAS",
            sharedFreeMs: 10.0,
            free100Ms: 1000.0,
            keptFallback: true,
            fullBuildV21Z100Ms: -100,
            fullBuildV21Win100: false,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: -100,
            amortizedV21Win100: false,
            perJobDeltaPct: 0,
            answerPassed: true,
          },
          {
            strategy: "M720",
            bestFreeArm: opts.baselineMismatch && p === 0 && i === 0 ? "DEFAULTS" : "LIBXSMM_OR_OPENBLAS",
            sharedFreeMs: 10.0,
            free100Ms: 1000.0,
            keptFallback: i >= 6,
            fullBuildV21Z100Ms: opts.m720EconPerRow,
            fullBuildV21Win100: i < 6,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: opts.m720EconPerRow + 100,
            amortizedV21Win100: i < 6,
            perJobDeltaPct: 0,
            answerPassed: true,
          },
          {
            strategy: "M721",
            bestFreeArm: "LIBXSMM_OR_OPENBLAS",
            sharedFreeMs: 10.0,
            free100Ms: 1000.0,
            keptFallback: !m721Win,
            fullBuildV21Z100Ms: opts.m721EconPerRow,
            fullBuildV21Win100: m721Win,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: opts.m721EconPerRow + 100,
            amortizedV21Win100: m721Win,
            perJobDeltaPct: p === 0 && i === 0 && opts.m721WorstPct !== undefined ? opts.m721WorstPct : -20,
            answerPassed: true,
          },
        ],
      });
    }
  }
  return ws;
}

const strategies = ["M706_AS_INTENDED", "M720", "M721"] as const;

// 1. Passing case
const passRes = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 7, m721EconPerRow: 180, m720EconPerRow: 120 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(passRes.freezeGatePassed, true);
assert.equal(passRes.computedFromRows.m721Fallbacks, 3);
assert.equal(passRes.computedFromRows.m720Fallbacks, 4);

// 2. Fails when M721 does not beat M720 on full-build paired econ
const loseEcon = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 6, m721EconPerRow: 100, m720EconPerRow: 120 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(loseEcon.freezeGatePassed, false);
assert.equal(loseEcon.gateChecks.beatsM720FullBuildPairedEcon, false);

// 3. Fails when M721 ties M720 (anti-self-comparison aliasing guard)
const tieEcon = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 6, m721EconPerRow: 120, m720EconPerRow: 120 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(tieEcon.freezeGatePassed, false);

// 4. Fails when pair 2 < 3 wins
const lowPair2 = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 2, m721EconPerRow: 180, m720EconPerRow: 120 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(lowPair2.freezeGatePassed, false);
assert.equal(lowPair2.gateChecks.pair2Min3FullBuildWins, false);

// 5. Fails when worst regression > +5%
const highReg = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 6, m721EconPerRow: 180, m720EconPerRow: 120, m721WorstPct: 5.1 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(highReg.freezeGatePassed, false);
assert.equal(highReg.gateChecks.worstRegressionLe5Pct, false);

// 6. Fails on baseline mismatch
const mismatch = evaluateM721FreezeGate({
  workloads: makeWorkloads({ m721Pair1Wins: 6, m721Pair2Wins: 6, m721EconPerRow: 180, m720EconPerRow: 120, baselineMismatch: true }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(mismatch.freezeGatePassed, false);
assert.equal(mismatch.gateChecks.identicalSharedBaseline, false);

// 7. EB Probe Gate unit tests
const prior: M721ClassPrior = {
  regime: "medium_gemm",
  specialistClass: "medium_gemm",
  priorMeanPct: 24.0,
  priorMedianPct: 24.0,
  priorSdPct: 8.0,
  rawSdPct: 6.0,
  trainingSamples: 8,
  priorSealedSamples: 3,
  totalSamples: 11,
  minSamplePct: 14.0,
  maxSamplePct: 33.0,
};
const cfg: M721ProbeDecisionConfig = {
  baseProbePairs: 6,
  retryProbePairs: 3,
  minValidPairs: 3,
  minProbeSePct: 3.5,
  minPriorSdPct: 8.0,
  maxPriorWeight: 0.45,
  posteriorZ: 1.0,
  minPosteriorThresholdPct: 2.0,
  noiseFloorScale: 0.5,
  inconclusiveFloorPct: 1.5,
  negativeVetoPct: -2.0,
  maxNegativeMajorityFrac: 0.25,
};

// 7a. Real specialist with single jitter outlier -> DEPLOY
const deployWithOutlier = evaluateM721EmpiricalBayesProbeGate({
  allBitExact: true,
  diffs: [3.2, 3.5, 2.9, -4.5, 3.4, 3.1],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.5,
  classPrior: prior,
  config: cfg,
  allowRetry: true,
});
assert.equal(deployWithOutlier.verdict, "DEPLOY");

// 7b. Noisy borderline probe -> INCONCLUSIVE (triggers retry)
const inconclusiveProbe = evaluateM721EmpiricalBayesProbeGate({
  allBitExact: true,
  diffs: [0.2, -0.3, 0.4, 0.1, -0.1, 0.3],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.5,
  classPrior: prior,
  config: cfg,
  allowRetry: true,
});
assert.equal(inconclusiveProbe.verdict, "INCONCLUSIVE");

// 7c. Adversarial slower (-6% regression) -> immediate FALLBACK via negative veto
const advSlower = evaluateM721EmpiricalBayesProbeGate({
  allBitExact: true,
  diffs: [-0.8, -0.7, -0.9, -0.6, -0.8, -0.7],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.5,
  classPrior: prior,
  config: cfg,
  allowRetry: true,
});
assert.equal(advSlower.verdict, "FALLBACK");
assert.equal(advSlower.negativeVeto, true);

// 7d. Bit-exact failure -> immediate FALLBACK
const badAns = evaluateM721EmpiricalBayesProbeGate({
  allBitExact: false,
  diffs: [4.0, 4.0, 4.0, 4.0, 4.0, 4.0],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.5,
  classPrior: prior,
  config: cfg,
  allowRetry: true,
});
assert.equal(badAns.verdict, "FALLBACK");

// 8. Seed disallowance guard
assert.equal(isM721SeedDisallowed(72084960), true);
assert.equal(isM721SeedDisallowed(72100101), true);
assert.equal(isM721SeedDisallowed(72100997), true);
assert.equal(isM721SeedDisallowed(72154321), false);

console.log("RESULT: M721 GATE & EB PROBE UNIT TESTS PASS (11/11)");
