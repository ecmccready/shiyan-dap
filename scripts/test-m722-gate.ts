/**
 * M722 Gate & Seed-Guard Unit Tests (fail-closed, zero live execution required).
 */
import assert from "node:assert/strict";
import { evaluateM722FreezeGate, type M722GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m722-gate";
import { isM722SeedDisallowed } from "../src/lib/optimization-intelligence-plane/m722-protocol";

function makeWorkload(
  pairIndex: number,
  m722Win: boolean,
  m722Z: number,
  m721Z: number,
  overrides?: {
    delta?: number;
    mismatch?: boolean;
    inconclusive?: boolean;
    answerPassed?: boolean;
    m722Fallback?: boolean;
    m721Fallback?: boolean;
  },
): M722GateWorkloadRecord {
  return {
    pairIndex,
    sharedBestFreeArm: "EXPERT_SETUP",
    sharedFreeMs: 15,
    sharedFree100Ms: 1500,
    rows: [
      {
        strategy: "M721",
        engine: "m711-engine.ts",
        bestFreeArm: "EXPERT_SETUP",
        sharedFreeMs: 15,
        free100Ms: 1500,
        keptFallback: overrides?.m721Fallback ?? false,
        fullBuildV21Z100Ms: m721Z,
        fullBuildV21Win100: m721Z > 100,
        fullBuildV21Inconclusive: false,
        amortizedV21Z100Ms: m721Z + 100,
        amortizedV21Win100: true,
        perJobDeltaPct: -25,
        answerPassed: true,
      },
      {
        strategy: "M722",
        engine: "m722-engine.ts",
        bestFreeArm: overrides?.mismatch ? "DEFAULTS" : "EXPERT_SETUP",
        sharedFreeMs: 15,
        free100Ms: 1500,
        keptFallback: overrides?.m722Fallback ?? false,
        fullBuildV21Z100Ms: m722Z,
        fullBuildV21Win100: m722Win,
        fullBuildV21Inconclusive: overrides?.inconclusive ?? false,
        amortizedV21Z100Ms: m722Z + 100,
        amortizedV21Win100: true,
        perJobDeltaPct: overrides?.delta ?? -30,
        answerPassed: overrides?.answerPassed ?? true,
      },
    ],
  };
}

function make16(pair1Wins: number, pair2Wins: number, m722Z = 200, m721Z = 150, ov?: Parameters<typeof makeWorkload>[4]): M722GateWorkloadRecord[] {
  const ws: M722GateWorkloadRecord[] = [];
  for (let i = 0; i < 8; i++) ws.push(makeWorkload(0, i < pair1Wins, m722Z, m721Z, i === 0 ? ov : undefined));
  for (let i = 0; i < 8; i++) ws.push(makeWorkload(1, i < pair2Wins, m722Z, m721Z));
  return ws;
}

// 1. Passing case
const pass = evaluateM722FreezeGate({ workloads: make16(4, 3, 200, 150), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(pass.freezeGatePassed, true, "Expected passing gate");
assert.equal(pass.computedFromRows.pair1M722FullBuildWins, 4);
assert.equal(pass.computedFromRows.pair2M722FullBuildWins, 3);

// 2. Fails if pair2 < 3
const failPair2 = evaluateM722FreezeGate({ workloads: make16(6, 2, 200, 150), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failPair2.freezeGatePassed, false);
assert.equal(failPair2.gateChecks.pair2Min3FullBuildWins, false);

// 3. Fails if does not beat M721 on paired econ
const failEcon = evaluateM722FreezeGate({ workloads: make16(4, 4, 140, 150), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failEcon.freezeGatePassed, false);
assert.equal(failEcon.gateChecks.beatsM721FullBuildPairedEcon, false);

// 4. Fails if worst regression > 5%
const failReg = evaluateM722FreezeGate({ workloads: make16(4, 4, 200, 150, { delta: 5.1 }), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failReg.freezeGatePassed, false);
assert.equal(failReg.gateChecks.worstRegressionLe5Pct, false);

// 5. Fails on baseline mismatch
const failBase = evaluateM722FreezeGate({ workloads: make16(4, 4, 200, 150, { mismatch: true }), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failBase.freezeGatePassed, false);
assert.equal(failBase.gateChecks.identicalSharedBaseline, false);

// 6. Fails if calibration failed
const failCal = evaluateM722FreezeGate({ workloads: make16(4, 4, 200, 150), expectedStrategies: ["M721", "M722"], calibrationPassed: false });
assert.equal(failCal.freezeGatePassed, false);
assert.equal(failCal.gateChecks.calibrationPassed, false);

// 7. Fails on inconclusive or failed answer check
const failInc = evaluateM722FreezeGate({ workloads: make16(4, 4, 200, 150, { inconclusive: true }), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failInc.freezeGatePassed, false);
const failAns = evaluateM722FreezeGate({ workloads: make16(4, 4, 200, 150, { answerPassed: false }), expectedStrategies: ["M721", "M722"], calibrationPassed: true });
assert.equal(failAns.freezeGatePassed, false);

// 8. Seed disallowance checks
assert.equal(isM722SeedDisallowed(72142824), true, "M721 seed must be disallowed");
assert.equal(isM722SeedDisallowed(72084960), true, "M720 seed must be disallowed");
assert.equal(isM722SeedDisallowed(72200101), true, "M722 training seed must be disallowed");
assert.equal(isM722SeedDisallowed(72200901), true, "M722 AA seed must be disallowed");
assert.equal(isM722SeedDisallowed(72200997), true, "M722 dev seed must be disallowed");
assert.equal(isM722SeedDisallowed(72251234), false, "Fresh 722xxxxx held-out seed must be allowed");

console.log("RESULT: M722 GATE & SEED-GUARD UNIT TESTS PASS (8/8)");
