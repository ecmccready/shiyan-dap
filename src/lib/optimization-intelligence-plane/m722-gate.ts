/**
 * M722 Freeze Gate Evaluator (Pure, Row-Direct, Unit-Tested):
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (M722 vs frozen M721 on two fresh dev pairs).
 *  - Frozen M721 runs under its OWN original m711-engine.ts; M722 runs under m722-engine.ts.
 *  - Computes every metric directly from the strategy rows; never trusts pre-aggregated summaries.
 */
import { M722_FREEZE_GATE } from "./m722-protocol";

export interface M722GateStrategyRow {
  readonly strategy: string;
  readonly engine: string;
  readonly bestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly free100Ms: number;
  readonly keptFallback?: boolean;
  readonly gateDecision?: string;
  readonly fullBuildV21Z100Ms: number;
  readonly fullBuildV21Win100: boolean;
  readonly fullBuildV21Inconclusive: boolean;
  readonly amortizedV21Z100Ms: number;
  readonly amortizedV21Win100: boolean;
  readonly perJobDeltaPct: number;
  readonly answerPassed: boolean;
}

export interface M722GateWorkloadRecord {
  readonly pairIndex: number;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M722GateStrategyRow[];
}

export interface M722GateChecks {
  readonly pair1Min3FullBuildWins: boolean;
  readonly pair2Min3FullBuildWins: boolean;
  readonly worstRegressionLe5Pct: boolean;
  readonly beatsM721FullBuildPairedEcon: boolean;
  readonly zeroInconclusive: boolean;
  readonly allAnswerPasses: boolean;
  readonly identicalSharedBaseline: boolean;
  readonly baselineMismatchCount: number;
  readonly calibrationPassed: boolean;
}

export interface M722GateResult {
  readonly gateChecks: M722GateChecks;
  readonly freezeGatePassed: boolean;
  readonly computedFromRows: {
    readonly pair1M722FullBuildWins: number;
    readonly pair2M722FullBuildWins: number;
    readonly pair1M722AmortizedWins: number;
    readonly pair2M722AmortizedWins: number;
    readonly pair1M721FullBuildWins: number;
    readonly pair2M721FullBuildWins: number;
    readonly m722Fallbacks: number;
    readonly m721Fallbacks: number;
    readonly worstPerJobDeltaPct: number;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isFallbackRow(r: M722GateStrategyRow): boolean {
  if (typeof r.keptFallback === "boolean") return r.keptFallback;
  return r.gateDecision === "SKIP_TO_BEST_FREE" || r.gateDecision === "PRE_PROBE_SKIP";
}

export function evaluateM722FreezeGate(input: {
  readonly workloads: readonly M722GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M722GateResult {
  const ws = input.workloads;
  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};

  for (const strat of input.expectedStrategies) {
    const sRows = ws
      .map((w) => w.rows.find((r) => r.strategy === strat))
      .filter((r): r is M722GateStrategyRow => r !== undefined);
    fullBuildPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
    amortizedPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));
  }

  const m722Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M722"))
    .filter((r): r is M722GateStrategyRow => r !== undefined);
  const m721Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M721"))
    .filter((r): r is M722GateStrategyRow => r !== undefined);

  const pair1M722FullBuildWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M722" && r.fullBuildV21Win100),
  ).length;
  const pair2M722FullBuildWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M722" && r.fullBuildV21Win100),
  ).length;
  const pair1M722AmortizedWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M722" && r.amortizedV21Win100),
  ).length;
  const pair2M722AmortizedWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M722" && r.amortizedV21Win100),
  ).length;
  const pair1M721FullBuildWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100),
  ).length;
  const pair2M721FullBuildWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100),
  ).length;

  const m722Fallbacks = m722Rows.filter(isFallbackRow).length;
  const m721Fallbacks = m721Rows.filter(isFallbackRow).length;

  const worstPerJobDeltaPct =
    m722Rows.length > 0 ? r2(Math.max(...m722Rows.map((r) => r.perJobDeltaPct))) : Number.POSITIVE_INFINITY;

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

  const econM722 = fullBuildPairedEcon100ByStrategy["M722"]!;
  const econM721 = fullBuildPairedEcon100ByStrategy["M721"]!;

  const gateChecks: M722GateChecks = {
    pair1Min3FullBuildWins: pair1M722FullBuildWins >= M722_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3FullBuildWins: pair2M722FullBuildWins >= M722_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: worstPerJobDeltaPct <= M722_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM721FullBuildPairedEcon: Number.isFinite(econM722) && Number.isFinite(econM721) && econM722 > econM721,
    zeroInconclusive: m722Rows.length === ws.length && m722Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m722Rows.length === ws.length && m722Rows.every((r) => r.answerPassed),
    identicalSharedBaseline: ws.length === M722_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0,
    baselineMismatchCount,
    calibrationPassed: input.calibrationPassed === true,
  };

  const { baselineMismatchCount: _ignore, ...boolChecks } = gateChecks;
  const freezeGatePassed = Object.values(boolChecks).every(Boolean);

  return {
    gateChecks,
    freezeGatePassed,
    computedFromRows: {
      pair1M722FullBuildWins,
      pair2M722FullBuildWins,
      pair1M722AmortizedWins,
      pair2M722AmortizedWins,
      pair1M721FullBuildWins,
      pair2M721FullBuildWins,
      m722Fallbacks,
      m721Fallbacks,
      worstPerJobDeltaPct,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
    },
  };
}
