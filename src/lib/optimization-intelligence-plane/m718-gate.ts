/**
 * M718 Row-Direct Freeze Gate Evaluator (regression-tested against the M717 comparator-binding defect).
 *  - Every strategy comparison and the identical-shared-baseline check are computed directly from the
 *    per-workload strategy rows, never from pre-bound variables that could alias M718 with itself.
 */
import { M718_FREEZE_GATE } from "./m718-protocol";

export interface M718GateStrategyRow {
  readonly strategy: string;
  readonly bestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly free100Ms: number;
  readonly v21Z100Ms: number;
  readonly perJobDeltaPct: number;
  readonly v21Win100: boolean;
  readonly v21Inconclusive: boolean;
  readonly answerPassed: boolean;
}

export interface M718GateWorkloadRecord {
  readonly pairIndex: number;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M718GateStrategyRow[];
}

export interface M718GateChecks {
  readonly pair1Min3Wins: boolean;
  readonly pair2Min3Wins: boolean;
  readonly worstRegressionLe5Pct: boolean;
  readonly beatsM717PairedEcon: boolean;
  readonly beatsM716PairedEcon: boolean;
  readonly beatsM706PairedEcon: boolean;
  readonly zeroInconclusive: boolean;
  readonly allAnswerPasses: boolean;
  readonly identicalSharedBaseline: boolean;
  readonly baselineMismatchCount: number;
  readonly calibrationPassed: boolean;
}

export interface M718GateEvaluation {
  readonly gateChecks: M718GateChecks;
  readonly freezeGatePassed: boolean;
  readonly computedFromRows: {
    readonly pair1M718Wins: number;
    readonly pair2M718Wins: number;
    readonly worstPerJobDeltaPct: number;
    readonly pairedEcon100ByStrategy: Record<string, number>;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function evaluateM718FreezeGate(input: {
  readonly workloads: readonly M718GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M718GateEvaluation {
  const ws = input.workloads;
  const rowsFor = (strategy: string): M718GateStrategyRow[] =>
    ws.flatMap((w) => w.rows).filter((r) => r.strategy === strategy);

  const econFor = (strategy: string): number => {
    const rs = rowsFor(strategy);
    if (rs.length === 0) return Number.NaN;
    return r1(rs.reduce((a, r) => a + r.v21Z100Ms, 0));
  };

  const pairWins = (pairIndex: number): number =>
    ws
      .filter((w) => w.pairIndex === pairIndex)
      .flatMap((w) => w.rows)
      .filter((r) => r.strategy === "M718" && r.v21Win100).length;

  const m718Rows = rowsFor("M718");
  const pair1M718Wins = pairWins(0);
  const pair2M718Wins = pairWins(1);
  const worstPerJobDeltaPct =
    m718Rows.length > 0 ? r2(Math.max(...m718Rows.map((r) => r.perJobDeltaPct))) : Number.POSITIVE_INFINITY;

  const pairedEcon100ByStrategy: Record<string, number> = {};
  for (const s of input.expectedStrategies) {
    pairedEcon100ByStrategy[s] = econFor(s);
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

  const econM718 = pairedEcon100ByStrategy["M718"]!;
  const econM717 = pairedEcon100ByStrategy["M717"]!;
  const econM716 = pairedEcon100ByStrategy["M716"]!;
  const econM706 = pairedEcon100ByStrategy["M706_AS_INTENDED"]!;

  const gateChecks: M718GateChecks = {
    pair1Min3Wins: pair1M718Wins >= M718_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3Wins: pair2M718Wins >= M718_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: worstPerJobDeltaPct <= M718_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM717PairedEcon: Number.isFinite(econM718) && Number.isFinite(econM717) && econM718 > econM717,
    beatsM716PairedEcon: Number.isFinite(econM718) && Number.isFinite(econM716) && econM718 > econM716,
    beatsM706PairedEcon: Number.isFinite(econM718) && Number.isFinite(econM706) && econM718 > econM706,
    zeroInconclusive: m718Rows.length === ws.length && m718Rows.every((r) => !r.v21Inconclusive),
    allAnswerPasses: m718Rows.length === ws.length && m718Rows.every((r) => r.answerPassed),
    identicalSharedBaseline: ws.length === M718_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0,
    baselineMismatchCount,
    calibrationPassed: input.calibrationPassed === true,
  };

  const { baselineMismatchCount: _ignore, ...boolChecks } = gateChecks;
  const freezeGatePassed = Object.values(boolChecks).every(Boolean);

  return {
    gateChecks,
    freezeGatePassed,
    computedFromRows: {
      pair1M718Wins,
      pair2M718Wins,
      worstPerJobDeltaPct,
      pairedEcon100ByStrategy,
    },
  };
}
