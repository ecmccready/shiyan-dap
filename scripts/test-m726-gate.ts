/**
 * M726 Unit Tests (gate, posterior routing, multi-job sequential monitor SPRT & outlier immunity, fail-closed assertions):
 */
import assert from "node:assert/strict";
import { normalCdf } from "../src/lib/optimization-intelligence-plane/m725-decision-core";
import {
  clipM726PairGain,
  evaluateM726MonitorCycle1,
  evaluateM726MonitorCycle2,
  evaluateM726Posterior,
} from "../src/lib/optimization-intelligence-plane/m726-decision-core";
import {
  M726_DEFAULT_MONITOR_CONFIG,
  type M726PosteriorModel,
} from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import {
  assertM726Finite,
  evaluateM726FreezeGate,
  type M726GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m726-gate";
import { isM726SeedDisallowed } from "../src/lib/optimization-intelligence-plane/m726-protocol";

// 1) Fail-closed finite assertions
assert.throws(() => assertM726Finite(Number.NaN, "x"), /M726_FAIL_CLOSED_NON_FINITE/);
assert.throws(() => assertM726Finite(Number.POSITIVE_INFINITY, "x"), /M726_FAIL_CLOSED_NON_FINITE/);
assert.throws(() => assertM726Finite(undefined, "x"), /M726_FAIL_CLOSED_NON_FINITE/);
assert.equal(assertM726Finite(12.5, "x"), 12.5);

// 2) Normal CDF sanity
assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
assert.ok(normalCdf(3.0) > 0.998);
assert.ok(normalCdf(-3.0) < 0.002);

// 3) Seed disallow checks (706xxxxx..725xxxxx + M726 train/dev disallowed; fresh 726xxxxx allowed)
assert.equal(isM726SeedDisallowed(72500991), true);
assert.equal(isM726SeedDisallowed(72541234), true);
assert.equal(isM726SeedDisallowed(72600101), true);
assert.equal(isM726SeedDisallowed(72600201), true);
assert.equal(isM726SeedDisallowed(72600991), true);
assert.equal(isM726SeedDisallowed(72600981), true);
assert.equal(isM726SeedDisallowed(72641234), false);

// 4) Monitor clipping & Cycle 1 / Cycle 2 SPRT + outlier immunity
const cfg = M726_DEFAULT_MONITOR_CONFIG;
assert.equal(clipM726PairGain(85, cfg), 30);
assert.equal(clipM726PairGain(-90, cfg), -35);

// Clear positive (+15%, +14%) -> PASS Cycle 1
assert.equal(evaluateM726MonitorCycle1([15.0, 14.0], cfg).decision, "PASS");
// Clear slower (-8%, -6%) -> ABORT Cycle 1
assert.equal(evaluateM726MonitorCycle1([-8.0, -6.0], cfg).decision, "ABORT");
// Null (0.5%, -0.5%) -> ABORT Cycle 1
assert.equal(evaluateM726MonitorCycle1([0.5, -0.5], cfg).decision, "ABORT");
// Outlier spike on slower kernel (+80% host stall on pair 0, -19% true slower on pair 1):
// MUST NOT fast-pass! (M725 arithmetic mean would have been +30.5% -> false deploy!)
const outlierC1 = evaluateM726MonitorCycle1([80.0, -19.0], cfg);
assert.notEqual(outlierC1.decision, "PASS");
// After Cycle 2 adds [-18%, -20%] -> ABORT Cycle 2!
assert.equal(evaluateM726MonitorCycle2([80.0, -19.0, -18.0, -20.0], cfg).decision, "ABORT");
// Borderline positive that escalates on Cycle 1 ([-3%, 22%]) then confirms on Cycle 2 ([-3%, 22%, 15%, 16%]) -> PASS
assert.equal(evaluateM726MonitorCycle1([-3.0, 22.0], cfg).decision, "ESCALATE");
assert.equal(evaluateM726MonitorCycle2([-3.0, 22.0, 15.0, 16.0], cfg).decision, "PASS");
// Cold-slot positive ([-1%, +22%], mean +10.5%, S2=+3.0 >= 2.5, min=-1% >= -2%) -> PASS Cycle 1
assert.equal(evaluateM726MonitorCycle1([-1.0, 22.0], cfg).decision, "PASS");
// Borderline null that escalates on Cycle 1 ([4%, 2%]) then stays flat ([4%, 2%, -1%, 1%]) -> ABORT
assert.equal(evaluateM726MonitorCycle1([4.0, 2.0], cfg).decision, "ESCALATE");
assert.equal(evaluateM726MonitorCycle2([4.0, 2.0, -1.0, 1.0], cfg).decision, "ABORT");

// 5) Posterior routing
const mockModel: M726PosteriorModel = {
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
const wIn = { family: "small_matrix_kernel" as const, workloadId: "w1", kernelFamily: "batched_gemm" as const, m: 16, n: 16, k: 16, batchCount: 1500, inputSeed: 1 };
const evIn = evaluateM726Posterior({ workload: wIn, bestFreeArm: "LIBXSMM_OR_OPENBLAS", measuredBestFreeCoreMs: 17, buildMs: 70, noiseFloorPct: 3.0, posteriorModel: mockModel, monitorConfig: cfg });
assert.equal(evIn.route, "DIRECT_DEPLOY_NO_PROBE");
const wOut = { ...wIn, m: 24 };
const evOut = evaluateM726Posterior({ workload: wOut, bestFreeArm: "LIBXSMM_OR_OPENBLAS", measuredBestFreeCoreMs: 17, buildMs: 70, noiseFloorPct: 3.0, posteriorModel: mockModel, monitorConfig: cfg });
assert.equal(evOut.route, "PROBE_PATH");

// 6) Gate evaluation tests
const mkRow = (seed: number, m726Win: boolean, m726Z: number, m722Z: number, delta: number): M726GateWorkloadRecord => ({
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
    { strategy: "M726", engine: "m722-engine", bestFreeArm: "LIBXSMM_OR_OPENBLAS", sharedFreeMs: 17, free100Ms: 1720, keptFallback: false, gateDecision: "DIRECT_DEPLOY_MONITOR_CYCLE1", fullBuildV21Z100Ms: m726Z, fullBuildV21Win100: m726Win, fullBuildV21Inconclusive: false, amortizedV21Z100Ms: m726Z + 70, amortizedV21Win100: true, pairedPerJobDeltaPct: delta, answerPassed: true },
  ],
});

const passWs = Array.from({ length: 8 }, (_, i) => mkRow(72600991 + i, i < 6, 160, 100, -14));
assert.equal(evaluateM726FreezeGate({ workloads: passWs, expectedStrategies: ["M722", "M726"], calibrationPassed: true }).freezeGatePassed, true);

const failWinsWs = Array.from({ length: 8 }, (_, i) => mkRow(72600991 + i, i < 5, 160, 100, -14));
assert.equal(evaluateM726FreezeGate({ workloads: failWinsWs, expectedStrategies: ["M722", "M726"], calibrationPassed: true }).freezeGatePassed, false);

const failRegWs = Array.from({ length: 8 }, (_, i) => mkRow(72600991 + i, true, 160, 100, i === 0 ? 5.1 : -14));
assert.equal(evaluateM726FreezeGate({ workloads: failRegWs, expectedStrategies: ["M722", "M726"], calibrationPassed: true }).freezeGatePassed, false);

const nanWs = Array.from({ length: 8 }, (_, i) => mkRow(72600991 + i, true, i === 0 ? Number.NaN : 160, 100, -14));
assert.throws(() => evaluateM726FreezeGate({ workloads: nanWs, expectedStrategies: ["M722", "M726"], calibrationPassed: true }), /M726_FAIL_CLOSED_NON_FINITE/);

console.log("PASS [M726 UNIT TESTS: all assertions passed]");
