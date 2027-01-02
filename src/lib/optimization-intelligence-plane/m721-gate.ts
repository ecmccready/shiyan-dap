/**
 * M721 Freeze Gate Evaluator (Pure, Row-Direct, Unit-Tested):
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (M721 vs frozen M720 on two fresh dev pairs).
 *  - Computes every metric directly from the strategy rows; never trusts pre-aggregated summaries.
 *  - Also computes fallback counts for M721 vs M720 directly from the rows.
 */
import { M721_FREEZE_GATE } from "./m721-protocol";

export interface M721GateStrategyRow {
  readonly strategy: string;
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

export interface M721GateWorkloadRecord {
  readonly pairIndex: number;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M721GateStrategyRow[];
}

export interface M721GateChecks {
  readonly pair1Min3FullBuildWins: boolean;
  readonly pair2Min3FullBuildWins: boolean;
  readonly worstRegressionLe5Pct: boolean;
  readonly beatsM720FullBuildPairedEcon: boolean;
  readonly zeroInconclusive: boolean;
  readonly allAnswerPasses: boolean;
  readonly identicalSharedBaseline: boolean;
  readonly baselineMismatchCount: number;
  readonly calibrationPassed: boolean;
}

export interface M721GateResult {
  readonly gateChecks: M721GateChecks;
  readonly freezeGatePassed: boolean;
  readonly computedFromRows: {
    readonly pair1M721FullBuildWins: number;
    readonly pair2M721FullBuildWins: number;
    readonly pair1M721AmortizedWins: number;
    readonly pair2M721AmortizedWins: number;
    readonly pair1M720FullBuildWins: number;
    readonly pair2M720FullBuildWins: number;
    readonly m721Fallbacks: number;
    readonly m720Fallbacks: number;
    readonly worstPerJobDeltaPct: number;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isFallbackRow(r: M721GateStrategyRow): boolean {
  if (typeof r.keptFallback === "boolean") return r.keptFallback;
  return r.gateDecision === "SKIP_TO_BEST_FREE" || r.gateDecision === "PRE_PROBE_SKIP";
}

export function evaluateM721FreezeGate(input: {
  readonly workloads: readonly M721GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M721GateResult {
  const ws = input.workloads;
  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};

  for (const strat of input.expectedStrategies) {
    const sRows = ws
      .map((w) => w.rows.find((r) => r.strategy === strat))
      .filter((r): r is M721GateStrategyRow => r !== undefined);
    fullBuildPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
    amortizedPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));
  }

  const m721Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M721"))
    .filter((r): r is M721GateStrategyRow => r !== undefined);
  const m720Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M720"))
    .filter((r): r is M721GateStrategyRow => r !== undefined);

  const pair1M721FullBuildWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100),
  ).length;
  const pair2M721FullBuildWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100),
  ).length;
  const pair1M721AmortizedWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M721" && r.amortizedV21Win100),
  ).length;
  const pair2M721AmortizedWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M721" && r.amortizedV21Win100),
  ).length;
  const pair1M720FullBuildWins = ws.filter(
    (w) => w.pairIndex === 0 && w.rows.some((r) => r.strategy === "M720" && r.fullBuildV21Win100),
  ).length;
  const pair2M720FullBuildWins = ws.filter(
    (w) => w.pairIndex === 1 && w.rows.some((r) => r.strategy === "M720" && r.fullBuildV21Win100),
  ).length;

  const m721Fallbacks = m721Rows.filter(isFallbackRow).length;
  const m720Fallbacks = m720Rows.filter(isFallbackRow).length;

  const worstPerJobDeltaPct =
    m721Rows.length > 0 ? r2(Math.max(...m721Rows.map((r) => r.perJobDeltaPct))) : Number.POSITIVE_INFINITY;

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

  const econM721 = fullBuildPairedEcon100ByStrategy["M721"]!;
  const econM720 = fullBuildPairedEcon100ByStrategy["M720"]!;

  const gateChecks: M721GateChecks = {
    pair1Min3FullBuildWins: pair1M721FullBuildWins >= M721_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3FullBuildWins: pair2M721FullBuildWins >= M721_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: worstPerJobDeltaPct <= M721_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM720FullBuildPairedEcon: Number.isFinite(econM721) && Number.isFinite(econM720) && econM721 > econM720,
    zeroInconclusive: m721Rows.length === ws.length && m721Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m721Rows.length === ws.length && m721Rows.every((r) => r.answerPassed),
    identicalSharedBaseline: ws.length === M721_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0,
    baselineMismatchCount,
    calibrationPassed: input.calibrationPassed === true,
  };

  const { baselineMismatchCount: _ignore, ...boolChecks } = gateChecks;
  const freezeGatePassed = Object.values(boolChecks).every(Boolean);

  return {
    gateChecks,
    freezeGatePassed,
    computedFromRows: {
      pair1M721FullBuildWins,
      pair2M721FullBuildWins,
      pair1M721AmortizedWins,
      pair2M721AmortizedWins,
      pair1M720FullBuildWins,
      pair2M720FullBuildWins,
      m721Fallbacks,
      m720Fallbacks,
      worstPerJobDeltaPct,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
    },
  };
}
