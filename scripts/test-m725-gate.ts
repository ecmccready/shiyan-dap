/**
 * M725 Unit Tests (gate, posterior routing, fail-closed NaN/undefined assertions):
 */
import assert from "node:assert/strict";
import { evaluateM725Posterior, normalCdf } from "../src/lib/optimization-intelligence-plane/m725-decision-core";
import type { M725CanaryConfig, M725PosteriorModel } from "../src/lib/optimization-intelligence-plane/m725-experience-store";
import { assertM725Finite, evaluateM725FreezeGate, type M725GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m725-gate";
import { isM725SeedDisallowed } from "../src/lib/optimization-intelligence-plane/m725-protocol";

// 1) Fail-closed finite assertions
assert.throws(() => assertM725Finite(Number.NaN, "x"), /M725_FAIL_CLOSED_NON_FINITE/);
assert.throws(() => assertM725Finite(Number.POSITIVE_INFINITY, "x"), /M725_FAIL_CLOSED_NON_FINITE/);
assert.throws(() => assertM725Finite(undefined, "x"), /M725_FAIL_CLOSED_NON_FINITE/);
assert.equal(assertM725Finite(12.5, "x"), 12.5);

// 2) Normal CDF sanity
assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
assert.ok(normalCdf(3.0) > 0.998);
assert.ok(normalCdf(-3.0) < 0.002);

// 3) Seed disallow checks
assert.equal(isM725SeedDisallowed(72400981), true);
assert.equal(isM725SeedDisallowed(72500101), true);
assert.equal(isM725SeedDisallowed(72500201), true);
assert.equal(isM725SeedDisallowed(72500991), true);
assert.equal(isM725SeedDisallowed(72500981), true);
assert.equal(isM725SeedDisallowed(72541234), false);

// 4) Posterior routing (high-posterior in-support -> DIRECT_DEPLOY_NO_PROBE; out-of-support -> PROBE_PATH)
const mockModel: M725PosteriorModel = {
  trainingCount: 16,
  standardCount: 12,
  edgeCount: 4,
  meanGainPct: 15.5,
  medianGainPct: 15.2,
  rawSdPct: 2.2,
  predictiveSdPct: 3.5,
  minGainPct: 11.0,
  maxGainPct: 19.0,
  trueLoserCount: 0,
  trueLoserRate: 0,
  freeInterceptMs: 7.0,
  freeSlopeMsPerGflop: 700,
  gainInterceptPct: 15.5,
  gainSlopeOnFreeRatio: 0,
  residualStdPct: 2.2,
  supportBounds: { minM: 13, maxM: 20, minN: 13, maxN: 20, minK: 13, maxK: 20 },
  byBestFreeArm: { LIBXSMM_OR_OPENBLAS: { count: 16, meanGainPct: 15.5, stdGainPct: 2.2, minGainPct: 11.0 } },
  losoSummary: {
    folds: 16, meanAbsErrorPct: 1.8, rmsePct: 2.3, directDeployCount: 16, probePathCount: 0,
    preProbeSkipCount: 0, falseDirectDeployCount: 0, trueWinnerDirectDeployRate: 1,
    meanExpectedFullBuildZ100Ms: 170, meanEstimatedGuard100Ms: 50, minExpectedZOverGuardRatio: 2.5,
    meanRealizedFullBuildZ100Ms: 170,
  },
};
const mockCfg: M725CanaryConfig = {
  directDeployMinProbBeatFree: 0.985,
  directDeployMinProbBeatPayback: 0.90,
  directDeployMinZOverGuard: 1.5,
  preProbeSkipMaxProb: 0.25,
  canaryFastPassGainPct: 4.0,
  canaryInstantAbortRegPct: 15.0,
  canaryConfirmMinGainPct: 2.0,
  minPredictiveSdPct: 3.5,
};
const wIn = { family: "small_matrix_kernel" as const, workloadId: "w1", kernelFamily: "batched_gemm" as const, m: 16, n: 16, k: 16, batchCount: 1500, inputSeed: 1 };
const evIn = evaluateM725Posterior({ workload: wIn, bestFreeArm: "LIBXSMM_OR_OPENBLAS", measuredBestFreeCoreMs: 17, buildMs: 75, noiseFloorPct: 3.0, posteriorModel: mockModel, canaryConfig: mockCfg });
assert.equal(evIn.route, "DIRECT_DEPLOY_NO_PROBE");
const wOut = { ...wIn, m: 24 };
const evOut = evaluateM725Posterior({ workload: wOut, bestFreeArm: "LIBXSMM_OR_OPENBLAS", measuredBestFreeCoreMs: 17, buildMs: 75, noiseFloorPct: 3.0, posteriorModel: mockModel, canaryConfig: mockCfg });
assert.equal(evOut.route, "PROBE_PATH");

// 5) Gate evaluation tests
const mkRow = (seed: number, m725Win: boolean, m725Z: number, m722Z: number, delta: number): M725GateWorkloadRecord => ({
  seed,
  workloadId: "w-" + seed,
  regime: "medium_gemm",
  dims: { batch: 1500, m: 16, n: 16, k: 16 },
  aaNoiseFloorPct: 3.0,
  sharedBestFreeArm: "LIBXSMM_OR_OPENBLAS",
  sharedFreeMs: 17.0,
  sharedFree100Ms: 1720,
  rows: [
    { strategy: "M722", engine: "m722-engine", bestFreeArm: "LIBXSMM_OR_OPENBLAS", sharedFreeMs: 17, free100Ms: 1720, keptFallback: false, gateDecision: "DIRECT_DEPLOY", fullBuildV21Z100Ms: m722Z, fullBuildV21Win100: m722Z > 60, fullBuildV21Inconclusive: false, amortizedV21Z100Ms: m722Z + 120, amortizedV21Win100: true, pairedPerJobDeltaPct: -14, answerPassed: true },
    { strategy: "M725", engine: "m722-engine", bestFreeArm: "LIBXSMM_OR_OPENBLAS", sharedFreeMs: 17, free100Ms: 1720, keptFallback: false, gateDecision: "DIRECT_DEPLOY_NO_PROBE", fullBuildV21Z100Ms: m725Z, fullBuildV21Win100: m725Win, fullBuildV21Inconclusive: false, amortizedV21Z100Ms: m725Z + 75, amortizedV21Win100: true, pairedPerJobDeltaPct: delta, answerPassed: true },
  ],
});

const passWs = Array.from({ length: 8 }, (_, i) => mkRow(72500991 + i, i < 6, 160, 100, -14));
const gPass = evaluateM725FreezeGate({ workloads: passWs, expectedStrategies: ["M722", "M725"], calibrationPassed: true });
assert.equal(gPass.freezeGatePassed, true);

const failWinsWs = Array.from({ length: 8 }, (_, i) => mkRow(72500991 + i, i < 5, 160, 100, -14));
const gFailWins = evaluateM725FreezeGate({ workloads: failWinsWs, expectedStrategies: ["M722", "M725"], calibrationPassed: true });
assert.equal(gFailWins.freezeGatePassed, false);

const failRegWs = Array.from({ length: 8 }, (_, i) => mkRow(72500991 + i, true, 160, 100, i === 0 ? 5.1 : -14));
const gFailReg = evaluateM725FreezeGate({ workloads: failRegWs, expectedStrategies: ["M722", "M725"], calibrationPassed: true });
assert.equal(gFailReg.freezeGatePassed, false);

const nanWs = Array.from({ length: 8 }, (_, i) => mkRow(72500991 + i, true, i === 0 ? Number.NaN : 160, 100, -14));
assert.throws(() => evaluateM725FreezeGate({ workloads: nanWs, expectedStrategies: ["M722", "M725"], calibrationPassed: true }), /M725_FAIL_CLOSED_NON_FINITE/);

console.log("PASS [M725 UNIT TESTS: all 10 assertions passed]");
