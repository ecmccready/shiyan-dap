/**
 * M723 Medium-GEMM Specialist Unit Tests: Row-Direct 6/8 Freeze Gate & EB Probe Gate.
 */
import assert from "node:assert/strict";
import { evaluateM723EmpiricalBayesProbeGate } from "../src/lib/optimization-intelligence-plane/m723-decision-core";
import { evaluateM723FreezeGate, type M723GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m723-gate";
import type { M721ClassPrior } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import type { M723ProbeDecisionConfig } from "../src/lib/optimization-intelligence-plane/m723-experience-store";

const cfg: M723ProbeDecisionConfig = {
  baseProbePairs: 5,
  retryProbePairs: 3,
  minValidPairs: 3,
  minProbeSePct: 3.5,
  minPriorSdPct: 8,
  maxPriorWeight: 0.45,
  posteriorZ: 1,
  minPosteriorThresholdPct: 2,
  noiseFloorScale: 0.5,
  inconclusiveFloorPct: 1.5,
  negativeVetoPct: -2,
  maxNegativeMajorityFrac: 0.25,
  initialNegativeVetoPct: -8,
  allowRetryOnInitialNegative: true,
};

const mgPrior: M721ClassPrior = {
  regime: "medium_gemm",
  specialistClass: "medium_gemm",
  priorMeanPct: 24.0,
  priorMedianPct: 25.0,
  priorSdPct: 10.0,
  rawSdPct: 10.0,
  trainingSamples: 8,
  priorSealedSamples: 7,
  totalSamples: 15,
  minSamplePct: 6,
  maxSamplePct: 40,
};

// Probe gate tests
assert.equal(
  evaluateM723EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [-1.2, -1.4, -1.3, 0.3, -1.5],
    baseCoreMs: 20,
    noiseFloorPct: 3.5,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "INCONCLUSIVE",
);
assert.equal(
  evaluateM723EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [-1.2, -1.4, -1.3, 0.3, -1.5, -1.1, -0.9, -1.0],
    baseCoreMs: 20,
    noiseFloorPct: 3.5,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: false,
  }).verdict,
  "FALLBACK",
);
assert.equal(
  evaluateM723EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [-6, -5.5, -6.2, -5.8, -6.1],
    baseCoreMs: 20,
    noiseFloorPct: 3.5,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "FALLBACK",
);
assert.equal(
  evaluateM723EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [5.0, 4.8, 5.2, 5.1, 4.9],
    baseCoreMs: 20,
    noiseFloorPct: 3.5,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "DEPLOY",
);

function mkRec(seed: number, m723Win: boolean, m722Win: boolean, m723Z: number, m722Z: number, delta = -25): M723GateWorkloadRecord {
  return {
    seed,
    workloadId: "train-gemm-" + seed + "-b",
    regime: "medium_gemm",
    sharedBestFreeArm: "EXPERT_SETUP",
    sharedFreeMs: 18,
    sharedFree100Ms: 1800,
    rows: [
      {
        strategy: "M722",
        engine: "m722-engine",
        bestFreeArm: "EXPERT_SETUP",
        sharedFreeMs: 18,
        free100Ms: 1800,
        fullBuildV21Z100Ms: m722Z,
        fullBuildV21Win100: m722Win,
        fullBuildV21Inconclusive: false,
        amortizedV21Z100Ms: m722Z + 128,
        amortizedV21Win100: true,
        perJobDeltaPct: delta,
        answerPassed: true,
      },
      {
        strategy: "M723",
        engine: "m722-engine",
        bestFreeArm: "EXPERT_SETUP",
        sharedFreeMs: 18,
        free100Ms: 1800,
        fullBuildV21Z100Ms: m723Z,
        fullBuildV21Win100: m723Win,
        fullBuildV21Inconclusive: false,
        amortizedV21Z100Ms: m723Z + 68,
        amortizedV21Win100: true,
        perJobDeltaPct: delta,
        answerPassed: true,
      },
    ],
  };
}

// 6/8 pass
const pass6 = [72300991, 72300992, 72300993, 72300994, 72300995, 72300996, 72300997, 72300998].map((s, i) =>
  mkRec(s, i < 6, i < 3, i < 6 ? 120 : 20, i < 3 ? 60 : -10),
);
const rPass = evaluateM723FreezeGate({ workloads: pass6, expectedStrategies: ["M722", "M723"], calibrationPassed: true });
assert.equal(rPass.freezeGatePassed, true);
assert.equal(rPass.computedFromRows.mediumGemmM723FullBuildWins, 6);

// 5/8 fails
const fail5 = pass6.map((w, i) => (i === 5 ? mkRec(w.seed, false, false, 10, -10) : w));
const rFail5 = evaluateM723FreezeGate({ workloads: fail5, expectedStrategies: ["M722", "M723"], calibrationPassed: true });
assert.equal(rFail5.freezeGatePassed, false);
assert.equal(rFail5.gateChecks.min6Of8FullBuildWins, false);

// Regression > 5% fails
const failReg = pass6.map((w, i) => (i === 7 ? mkRec(w.seed, false, false, -30, -10, 5.5) : w));
const rFailReg = evaluateM723FreezeGate({ workloads: failReg, expectedStrategies: ["M722", "M723"], calibrationPassed: true });
assert.equal(rFailReg.freezeGatePassed, false);
assert.equal(rFailReg.gateChecks.worstRegressionLe5Pct, false);

// Does not beat M722 econ fails
const failEcon = pass6.map((w) => mkRec(w.seed, true, true, 50, 100));
const rFailEcon = evaluateM723FreezeGate({ workloads: failEcon, expectedStrategies: ["M722", "M723"], calibrationPassed: true });
assert.equal(rFailEcon.freezeGatePassed, false);
assert.equal(rFailEcon.gateChecks.beatsM722FullBuildPairedEcon, false);

console.log("PASS [test-m723-gate.ts: all 10 medium-gemm specialist assertions passed]");
