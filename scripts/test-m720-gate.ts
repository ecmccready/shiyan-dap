/**
 * M720 Unit Tests:
 *  1) evaluateM720FreezeGate (row-direct FULL-BUILD primary gate, comparator aliasing guard, baseline mismatch guard)
 *  2) evaluateM720GemmProbeGate (robust HL+MAD gate vs single-sample jitter outlier, bit-exact fail-closed)
 *  3) isM720SeedDisallowed (blocks all 697xxxxx-719xxxxx and excluded M720 seeds)
 */
import assert from "node:assert/strict";
import { evaluateM720FreezeGate, type M720GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m720-gate";
import { evaluateM720GemmProbeGate } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { isM720SeedDisallowed } from "../src/lib/optimization-intelligence-plane/m720-protocol";

function makeWorkloads(opts: {
  m720Pair1Wins: number;
  m720Pair2Wins: number;
  m720EconPerRow: number;
  m718EconPerRow: number;
  m720WorstPct?: number;
  baselineMismatch?: boolean;
}): M720GateWorkloadRecord[] {
  const ws: M720GateWorkloadRecord[] = [];
  for (let p = 0; p < 2; p++) {
    const targetWins = p === 0 ? opts.m720Pair1Wins : opts.m720Pair2Wins;
    for (let i = 0; i < 8; i++) {
      const m720Win = i < targetWins;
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
            fullBuildV21Z100Ms: -100,
            fullBuildV21Win100: false,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: -100,
            amortizedV21Win100: false,
            perJobDeltaPct: 0,
            answerPassed: true,
          },
          {
            strategy: "M718",
            bestFreeArm: opts.baselineMismatch && p === 0 && i === 0 ? "DEFAULTS" : "LIBXSMM_OR_OPENBLAS",
            sharedFreeMs: 10.0,
            free100Ms: 1000.0,
            fullBuildV21Z100Ms: opts.m718EconPerRow,
            fullBuildV21Win100: false,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: opts.m718EconPerRow + 100,
            amortizedV21Win100: true,
            perJobDeltaPct: 0,
            answerPassed: true,
          },
          {
            strategy: "M720",
            bestFreeArm: "LIBXSMM_OR_OPENBLAS",
            sharedFreeMs: 10.0,
            free100Ms: 1000.0,
            fullBuildV21Z100Ms: opts.m720EconPerRow,
            fullBuildV21Win100: m720Win,
            fullBuildV21Inconclusive: false,
            amortizedV21Z100Ms: opts.m720EconPerRow + 50,
            amortizedV21Win100: m720Win,
            perJobDeltaPct: p === 0 && i === 0 && opts.m720WorstPct !== undefined ? opts.m720WorstPct : -20,
            answerPassed: true,
          },
        ],
      });
    }
  }
  return ws;
}

const strategies = ["M706_AS_INTENDED", "M718", "M720"] as const;

// 1. Passing case
const passRes = evaluateM720FreezeGate({
  workloads: makeWorkloads({ m720Pair1Wins: 4, m720Pair2Wins: 3, m720EconPerRow: 120, m718EconPerRow: 80 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(passRes.freezeGatePassed, true, "T1: valid full-build pass");
assert.equal(passRes.computedFromRows.pair1M720FullBuildWins, 4);
assert.equal(passRes.computedFromRows.pair2M720FullBuildWins, 3);

// 2. Fails if M720 ties M718 (catches self-aliasing comparator bug!)
const tieRes = evaluateM720FreezeGate({
  workloads: makeWorkloads({ m720Pair1Wins: 4, m720Pair2Wins: 4, m720EconPerRow: 100, m718EconPerRow: 100 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(tieRes.gateChecks.beatsM718FullBuildPairedEcon, false, "T2: tie with M718 fails");
assert.equal(tieRes.freezeGatePassed, false);

// 3. Fails if pair 2 has < 3 full-build wins
const lowPair2 = evaluateM720FreezeGate({
  workloads: makeWorkloads({ m720Pair1Wins: 5, m720Pair2Wins: 2, m720EconPerRow: 120, m718EconPerRow: 80 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(lowPair2.gateChecks.pair2Min3FullBuildWins, false, "T3: pair2 < 3 wins fails");
assert.equal(lowPair2.freezeGatePassed, false);

// 4. Fails if worst regression > 5%
const regFail = evaluateM720FreezeGate({
  workloads: makeWorkloads({ m720Pair1Wins: 4, m720Pair2Wins: 4, m720EconPerRow: 120, m718EconPerRow: 80, m720WorstPct: 5.1 }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(regFail.gateChecks.worstRegressionLe5Pct, false, "T4: >5% regression fails");
assert.equal(regFail.freezeGatePassed, false);

// 5. Fails on baseline mismatch
const baseFail = evaluateM720FreezeGate({
  workloads: makeWorkloads({ m720Pair1Wins: 4, m720Pair2Wins: 4, m720EconPerRow: 120, m718EconPerRow: 80, baselineMismatch: true }),
  expectedStrategies: strategies,
  calibrationPassed: true,
});
assert.equal(baseFail.gateChecks.identicalSharedBaseline, false, "T5: baseline mismatch fails");
assert.equal(baseFail.freezeGatePassed, false);

// 6. Robust HL+MAD probe gate resists a single jitter outlier while rejecting genuine regressions
const outlierRes = evaluateM720GemmProbeGate({
  isGemm: true,
  allBitExact: true,
  diffs: [2.1, 2.3, 2.0, 2.2, -3.5], // 4 strong wins + 1 jitter outlier
  baseCoreMs: 12.0,
  noiseFloorPct: 3.0,
});
assert.equal(outlierRes.passed, true, "T6: robust HL+MAD resists single outlier");

const realLossRes = evaluateM720GemmProbeGate({
  isGemm: true,
  allBitExact: true,
  diffs: [-0.4, -0.2, 0.1, -0.3, -0.1],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.0,
});
assert.equal(realLossRes.passed, false, "T7: genuine regression rejected");

const bitExactFail = evaluateM720GemmProbeGate({
  isGemm: true,
  allBitExact: false,
  diffs: [3.0, 3.0, 3.0, 3.0, 3.0],
  baseCoreMs: 12.0,
  noiseFloorPct: 3.0,
});
assert.equal(bitExactFail.passed, false, "T8: bit-exact failure rejected");

// 7. Seed disallow list
assert.equal(isM720SeedDisallowed(71856001), true, "T9: 718xxxxx disallowed");
assert.equal(isM720SeedDisallowed(71953494), true, "T10: 719xxxxx disallowed");
assert.equal(isM720SeedDisallowed(72000997), true, "T11: dev seed disallowed");
assert.equal(isM720SeedDisallowed(72000101), true, "T12: training seed disallowed");
assert.equal(isM720SeedDisallowed(72051234), false, "T13: fresh heldout seed allowed");

console.log("RESULT: M720 GATE & PROBE UNIT TESTS 13/13 PASS");
