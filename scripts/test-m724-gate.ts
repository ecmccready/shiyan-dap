/**
 * M724 Medium-GEMM Quiet Probe Unit Tests: Row-Direct 6/8 Freeze Gate & EB Probe Gate.
 */
import assert from "node:assert/strict";
import { evaluateM724EmpiricalBayesProbeGate } from "../src/lib/optimization-intelligence-plane/m724-decision-core";
import { evaluateM724FreezeGate, type M724GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m724-gate";
import type { M721ClassPrior } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import type { M724QuietProbeConfig } from "../src/lib/optimization-intelligence-plane/m724-experience-store";

const cfg: M724QuietProbeConfig = {
  warmupPairs: 1,
  baseProbePairs: 2,
  retryProbePairs: 2,
  waitForQuiet: true,
  sharedOutputFile: true,
  billAllProbePairs: true,
  minValidPairs: 2,
  minProbeSePct: 3.0,
  minPriorSdPct: 8.0,
  maxPriorWeight: 0.45,
  posteriorZ: 1.0,
  minPosteriorThresholdPct: 2.0,
  noiseFloorScale: 0.5,
  inconclusiveFloorPct: 1.5,
  negativeVetoPct: -2.0,
  maxNegativeMajorityFrac: 0.25,
};

const mgPrior: M721ClassPrior = {
  regime: "medium_gemm",
  specialistClass: "medium_gemm",
  priorMeanPct: 13.0,
  priorMedianPct: 13.0,
  priorSdPct: 8.0,
  rawSdPct: 5.0,
  trainingSamples: 8,
  priorSealedSamples: 7,
  totalSamples: 15,
  minSamplePct: 5,
  maxSamplePct: 25,
};

// 1) Positive clean 2-pair probe -> DEPLOY
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [2.4, 2.6],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "DEPLOY",
);

// 2) Slower adversarial kernel -> FALLBACK (negative veto)
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [-2.0, -2.5],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "FALLBACK",
);

// 3) Adversarial null kernel (both <= 0) -> FALLBACK (majority negative)
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [-0.1, -0.2],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "FALLBACK",
);

// 4) Not bit-exact -> fail-closed FALLBACK
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: false,
    diffs: [5.0, 5.0],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "FALLBACK",
);

// 5) Insufficient valid pairs -> INCONCLUSIVE if retry allowed, else FALLBACK
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [2.0],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: true,
  }).verdict,
  "INCONCLUSIVE",
);
assert.equal(
  evaluateM724EmpiricalBayesProbeGate({
    allBitExact: true,
    diffs: [2.0],
    baseCoreMs: 20,
    noiseFloorPct: 3.0,
    classPrior: mgPrior,
    config: cfg,
    allowRetry: false,
  }).verdict,
  "FALLBACK",
);

// 6) Freeze gate unit tests (row-direct)
function makeWorkload(seed: number, m724Win: boolean, m724Z: number, m722Z: number, pairedDelta = -12.5): M724GateWorkloadRecord {
  return {
    seed,
    workloadId: "train-gemm-" + seed + "-b",
    regime: "medium_gemm",
    sharedBestFreeArm: "EXPERT_SETUP",
    sharedFreeMs: 20.0,
    sharedFree100Ms: 2000.0,
    rows: [
      {
        strategy: "M722",
        engine: "m722-engine",
        bestFreeArm: "EXPERT_SETUP",
        sharedFreeMs: 20.0,
        free100Ms: 2000.0,
        keptFallback: false,
        gateDecision: "DIRECT_DEPLOY",
        fullBuildV21Z100Ms: m722Z,
        fullBuildV21Win100: m722Z > 60,
        fullBuildV21Inconclusive: false,
        amortizedV21Z100Ms: m722Z + 128,
        amortizedV21Win100: true,
        pairedPerJobDeltaPct: -12.0,
        answerPassed: true,
      },
      {
        strategy: "M724",
        engine: "m722-engine",
        bestFreeArm: "EXPERT_SETUP",
        sharedFreeMs: 20.0,
        free100Ms: 2000.0,
        keptFallback: false,
        gateDecision: "DIRECT_DEPLOY",
        fullBuildV21Z100Ms: m724Z,
        fullBuildV21Win100: m724Win,
        fullBuildV21Inconclusive: false,
        amortizedV21Z100Ms: m724Z + 60,
        amortizedV21Win100: true,
        pairedPerJobDeltaPct: pairedDelta,
        answerPassed: true,
      },
    ],
  };
}

// 6/8 wins + beats M722 -> PASS
const passWs = Array.from({ length: 8 }, (_, i) => makeWorkload(72400991 + i, i < 6, i < 6 ? 140 : -30, 80));
assert.equal(evaluateM724FreezeGate({ workloads: passWs, expectedStrategies: ["M722", "M724"], calibrationPassed: true }).freezeGatePassed, true);

// 5/8 wins -> FAIL
const fail5Ws = Array.from({ length: 8 }, (_, i) => makeWorkload(72400991 + i, i < 5, i < 5 ? 140 : -30, 80));
assert.equal(evaluateM724FreezeGate({ workloads: fail5Ws, expectedStrategies: ["M722", "M724"], calibrationPassed: true }).freezeGatePassed, false);

// Worst paired regression > +5% -> FAIL
const failRegWs = Array.from({ length: 8 }, (_, i) => makeWorkload(72400991 + i, i < 7, 140, 80, i === 7 ? 5.5 : -12.0));
assert.equal(evaluateM724FreezeGate({ workloads: failRegWs, expectedStrategies: ["M722", "M724"], calibrationPassed: true }).freezeGatePassed, false);

// 7) Fail-closed on NaN in Z or pairedPerJobDeltaPct
const nanWs = Array.from({ length: 8 }, (_, i) => makeWorkload(72400991 + i, true, i === 0 ? Number.NaN : 140, 80));
assert.throws(
  () => evaluateM724FreezeGate({ workloads: nanWs, expectedStrategies: ["M722", "M724"], calibrationPassed: true }),
  /M724_GATE_FAIL_CLOSED_NON_FINITE/,
);

console.log("PASS [test-m724-gate: all 9 probe & row-direct freeze gate unit tests passed]");
