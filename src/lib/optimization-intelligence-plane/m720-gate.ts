/**
 * M720 Row-Direct Full-Build Freeze Gate Evaluator (unit-tested against comparator aliasing).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING:
 *    - >= 3/8 v2.1 N=100 FULL-BUILD wins on EACH dev pair (pair 0 and pair 1)
 *    - worst per-job regression <= +5%
 *    - beats frozen M718 on total FULL-BUILD paired econ (econFullM720 > econFullM718)
 *    - identical shared baseline computed directly from rows
 *    - zero inconclusive, all answer passes, calibration passed.
 */
import { M720_FREEZE_GATE } from "./m720-protocol";

export interface M720GateStrategyRow {
  readonly strategy: string;
  readonly bestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly free100Ms: number;
  readonly fullBuildV21Z100Ms: number;
  readonly fullBuildV21Win100: boolean;
  readonly fullBuildV21Inconclusive: boolean;
  readonly amortizedV21Z100Ms: number;
  readonly amortizedV21Win100: boolean;
  readonly perJobDeltaPct: number;
  readonly answerPassed: boolean;
}

export interface M720GateWorkloadRecord {
  readonly pairIndex: number;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M720GateStrategyRow[];
}

export interface M720GateChecks {
  readonly pair1Min3FullBuildWins: boolean;
  readonly pair2Min3FullBuildWins: boolean;
  readonly worstRegressionLe5Pct: boolean;
  readonly beatsM718FullBuildPairedEcon: boolean;
  readonly zeroInconclusive: boolean;
  readonly allAnswerPasses: boolean;
  readonly identicalSharedBaseline: boolean;
  readonly baselineMismatchCount: number;
  readonly calibrationPassed: boolean;
}

export interface M720GateEvaluation {
  readonly gateChecks: M720GateChecks;
  readonly freezeGatePassed: boolean;
  readonly computedFromRows: {
    readonly pair1M720FullBuildWins: number;
    readonly pair2M720FullBuildWins: number;
    readonly pair1M720AmortizedWins: number;
    readonly pair2M720AmortizedWins: number;
    readonly worstPerJobDeltaPct: number;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function evaluateM720FreezeGate(input: {
  readonly workloads: readonly M720GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M720GateEvaluation {
  const ws = input.workloads;
  const rowsFor = (strategy: string): M720GateStrategyRow[] =>
    ws.flatMap((w) => w.rows).filter((r) => r.strategy === strategy);

  const fullEconFor = (strategy: string): number => {
    const rs = rowsFor(strategy);
    if (rs.length === 0) return Number.NaN;
    return r1(rs.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
  };

  const amortEconFor = (strategy: string): number => {
    const rs = rowsFor(strategy);
    if (rs.length === 0) return Number.NaN;
    return r1(rs.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));
  };

  const pairFullWins = (pairIndex: number): number =>
    ws
      .filter((w) => w.pairIndex === pairIndex)
      .flatMap((w) => w.rows)
      .filter((r) => r.strategy === "M720" && r.fullBuildV21Win100).length;

  const pairAmortWins = (pairIndex: number): number =>
    ws
      .filter((w) => w.pairIndex === pairIndex)
      .flatMap((w) => w.rows)
      .filter((r) => r.strategy === "M720" && r.amortizedV21Win100).length;

  const m720Rows = rowsFor("M720");
  const pair1M720FullBuildWins = pairFullWins(0);
  const pair2M720FullBuildWins = pairFullWins(1);
  const pair1M720AmortizedWins = pairAmortWins(0);
  const pair2M720AmortizedWins = pairAmortWins(1);
  const worstPerJobDeltaPct =
    m720Rows.length > 0 ? r2(Math.max(...m720Rows.map((r) => r.perJobDeltaPct))) : Number.POSITIVE_INFINITY;

  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};
  for (const s of input.expectedStrategies) {
    fullBuildPairedEcon100ByStrategy[s] = fullEconFor(s);
    amortizedPairedEcon100ByStrategy[s] = amortEconFor(s);
  }

  let baselineMismatchCount = 0;
  for (const w of ws) {
    if (w.rows.length !== input.expectedStrategies.length) baselineMismatchCount++;
    const seen = new Set<string>();
    for (const r of w.rows) {
      if (seen.has(r.strategy)) baselineMismatchCount++;
      seen.add(r.strategy);
      if (
        r.bestFreeArm !== w.sharedBestFreeArm ||
        r.sharedFreeMs !== w.sharedFreeMs ||
        r.free100Ms !== w.sharedFree100Ms
      ) {
        baselineMismatchCount++;
      }
    }
    for (const s of input.expectedStrategies) {
      if (!seen.has(s)) baselineMismatchCount++;
    }
  }

  const econM720 = fullBuildPairedEcon100ByStrategy["M720"]!;
  const econM718 = fullBuildPairedEcon100ByStrategy["M718"]!;

  const gateChecks: M720GateChecks = {
    pair1Min3FullBuildWins: pair1M720FullBuildWins >= M720_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3FullBuildWins: pair2M720FullBuildWins >= M720_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: worstPerJobDeltaPct <= M720_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM718FullBuildPairedEcon: Number.isFinite(econM720) && Number.isFinite(econM718) && econM720 > econM718,
    zeroInconclusive: m720Rows.length === ws.length && m720Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m720Rows.length === ws.length && m720Rows.every((r) => r.answerPassed),
    identicalSharedBaseline: ws.length === M720_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0,
    baselineMismatchCount,
    calibrationPassed: input.calibrationPassed === true,
  };

  const { baselineMismatchCount: _ignore, ...boolChecks } = gateChecks;
  const freezeGatePassed = Object.values(boolChecks).every(Boolean);

  return {
    gateChecks,
    freezeGatePassed,
    computedFromRows: {
      pair1M720FullBuildWins,
      pair2M720FullBuildWins,
      pair1M720AmortizedWins,
      pair2M720AmortizedWins,
      worstPerJobDeltaPct,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
    },
  };
}
