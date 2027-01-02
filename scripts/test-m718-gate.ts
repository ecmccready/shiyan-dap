/**
 * Unit test for M718 freeze gate evaluator (regression test for the M717 comparator-binding defect).
 * Proves every gate check references its own strategy rows and identicalSharedBaseline is computed from rows.
 */
import assert from "node:assert/strict";
import {
  evaluateM718FreezeGate,
  type M718GateStrategyRow,
  type M718GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m718-gate";

const STRATEGIES = ["M706_AS_INTENDED", "M711", "M714", "M715", "M716", "M717", "M718"] as const;

function makeFixture(overrides?: {
  econByStrategy?: Partial<Record<string, number>>;
  pair1M718Wins?: number;
  pair2M718Wins?: number;
  m718WorstPct?: number;
  mismatchRow?: boolean;
  calibrationPassed?: boolean;
}): M718GateWorkloadRecord[] {
  const econ = {
    M706_AS_INTENDED: 100,
    M711: 200,
    M714: 300,
    M715: 350,
    M716: 400,
    M717: 450,
    M718: 500,
    ...(overrides?.econByStrategy ?? {}),
  };
  const p1Wins = overrides?.pair1M718Wins ?? 4;
  const p2Wins = overrides?.pair2M718Wins ?? 4;
  const worstPct = overrides?.m718WorstPct ?? 0;

  const workloads: M718GateWorkloadRecord[] = [];
  for (let i = 0; i < 16; i++) {
    const pairIndex = i < 8 ? 0 : 1;
    const localIdx = i % 8;
    const rows: M718GateStrategyRow[] = STRATEGIES.map((s) => ({
      strategy: s,
      bestFreeArm: overrides?.mismatchRow && i === 3 && s === "M716" ? "DEFAULTS" : "EXPERT_SETUP",
      sharedFreeMs: 12.0,
      free100Ms: 1210.0,
      v21Z100Ms: (econ[s] ?? 0) / 16,
      perJobDeltaPct: s === "M718" && i === 0 ? worstPct : -10,
      v21Win100: s === "M718" ? (pairIndex === 0 ? localIdx < p1Wins : localIdx < p2Wins) : false,
      v21Inconclusive: false,
      answerPassed: true,
    }));
    workloads.push({
      pairIndex,
      sharedBestFreeArm: "EXPERT_SETUP",
      sharedFreeMs: 12.0,
      sharedFree100Ms: 1210.0,
      rows,
    });
  }
  return workloads;
}

// 1. Clean pass case
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture(),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.freezeGatePassed, true, "Clean fixture must pass freeze gate");
  assert.equal(res.gateChecks.beatsM717PairedEcon, true);
  assert.equal(res.gateChecks.beatsM716PairedEcon, true);
  assert.equal(res.gateChecks.beatsM706PairedEcon, true);
  assert.equal(res.gateChecks.identicalSharedBaseline, true);
  assert.equal(res.gateChecks.baselineMismatchCount, 0);
}

// 2. Regression test for M717 bug: M718 beats M716 by +1ms (even if M718 == M718, beatsM716 MUST be true!)
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ econByStrategy: { M718: 501, M717: 490, M716: 500, M706_AS_INTENDED: 100 } }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.beatsM716PairedEcon, true, "M718 (501) > M716 (500) must be true");
  assert.equal(res.gateChecks.beatsM717PairedEcon, true, "M718 (501) > M717 (490) must be true");
  assert.equal(res.freezeGatePassed, true);
}

// 3. Perturb ONLY M717 above M718 -> ONLY beatsM717PairedEcon flips false
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ econByStrategy: { M717: 600, M718: 500, M716: 400, M706_AS_INTENDED: 100 } }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.beatsM717PairedEcon, false, "M718 (500) < M717 (600) must be false");
  assert.equal(res.gateChecks.beatsM716PairedEcon, true, "beatsM716 must remain true");
  assert.equal(res.gateChecks.beatsM706PairedEcon, true, "beatsM706 must remain true");
  assert.equal(res.freezeGatePassed, false);
}

// 4. Perturb ONLY M716 above M718 -> ONLY beatsM716PairedEcon flips false
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ econByStrategy: { M716: 600, M718: 500, M717: 450, M706_AS_INTENDED: 100 } }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.beatsM716PairedEcon, false, "M718 (500) < M716 (600) must be false");
  assert.equal(res.gateChecks.beatsM717PairedEcon, true, "beatsM717 must remain true");
  assert.equal(res.gateChecks.beatsM706PairedEcon, true, "beatsM706 must remain true");
  assert.equal(res.freezeGatePassed, false);
}

// 5. Perturb ONLY M706_AS_INTENDED above M718 -> ONLY beatsM706PairedEcon flips false
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ econByStrategy: { M706_AS_INTENDED: 600, M718: 500, M717: 450, M716: 400 } }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.beatsM706PairedEcon, false, "M718 (500) < M706 (600) must be false");
  assert.equal(res.gateChecks.beatsM717PairedEcon, true);
  assert.equal(res.gateChecks.beatsM716PairedEcon, true);
  assert.equal(res.freezeGatePassed, false);
}

// 6. Baseline mismatch computed from rows catches altered bestFreeArm
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ mismatchRow: true }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.identicalSharedBaseline, false, "Baseline mismatch must fail check");
  assert.equal(res.gateChecks.baselineMismatchCount, 1);
  assert.equal(res.freezeGatePassed, false);
}

// 7. Pair-level win counts checked independently
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ pair1M718Wins: 5, pair2M718Wins: 2 }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.pair1Min3Wins, true);
  assert.equal(res.gateChecks.pair2Min3Wins, false);
  assert.equal(res.freezeGatePassed, false);
}

// 8. Worst regression > 5% fails
{
  const res = evaluateM718FreezeGate({
    workloads: makeFixture({ m718WorstPct: 5.01 }),
    expectedStrategies: STRATEGIES,
    calibrationPassed: true,
  });
  assert.equal(res.gateChecks.worstRegressionLe5Pct, false);
  assert.equal(res.freezeGatePassed, false);
}

console.log("PASS [test-m718-gate: all 8 comparator-binding & row-baseline regression tests passed]");
