/**
 * M723 Medium-GEMM Specialist Freeze Gate Evaluator (Pure, Row-Direct, Unit-Tested):
 *  - Pre-registered dev gate on medium_gemm workloads from 8 fresh dev seeds 72300991..72300998.
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (M723 vs frozen M722 on identical m722-engine.ts & shared baseline).
 *  - Requirements:
 *      1) >= 6/8 full-build v2.1 N=100 wins on medium_gemm
 *      2) worst per-job regression <= +5.0%
 *      3) beats frozen M722 on total medium_gemm full-build paired econ on the same 8 workloads
 *      4) zero inconclusive, all answer checks passed, identical shared baseline, calibration passed
 */
import { M723_FREEZE_GATE } from "./m723-protocol";

export interface M723GateStrategyRow {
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

export interface M723GateWorkloadRecord {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: string;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M723GateStrategyRow[];
}

export interface M723GateChecks {
  readonly exact8MediumGemmWorkloads: boolean;
  readonly min6Of8FullBuildWins: boolean;
  readonly worstRegressionLe5Pct: boolean;
  readonly beatsM722FullBuildPairedEcon: boolean;
  readonly zeroInconclusive: boolean;
  readonly allAnswerPasses: boolean;
  readonly identicalSharedBaseline: boolean;
  readonly baselineMismatchCount: number;
  readonly calibrationPassed: boolean;
}

export interface M723GateResult {
  readonly gateChecks: M723GateChecks;
  readonly freezeGatePassed: boolean;
  readonly computedFromRows: {
    readonly mediumGemmTotal: number;
    readonly mediumGemmM723FullBuildWins: number;
    readonly mediumGemmM722FullBuildWins: number;
    readonly mediumGemmM723AmortizedWins: number;
    readonly mediumGemmM722AmortizedWins: number;
    readonly m723Fallbacks: number;
    readonly m723PreCompileSkips: number;
    readonly m722Fallbacks: number;
    readonly worstPerJobDeltaPct: number;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isFallbackRow(r: M723GateStrategyRow): boolean {
  if (typeof r.keptFallback === "boolean") return r.keptFallback;
  return r.gateDecision === "SKIP_TO_BEST_FREE" || r.gateDecision === "PRE_PROBE_SKIP";
}

export function evaluateM723FreezeGate(input: {
  readonly workloads: readonly M723GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M723GateResult {
  const ws = input.workloads;
  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};

  for (const strat of input.expectedStrategies) {
    const sRows = ws
      .map((w) => w.rows.find((r) => r.strategy === strat))
      .filter((r): r is M723GateStrategyRow => r !== undefined);
    fullBuildPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
    amortizedPairedEcon100ByStrategy[strat] = r1(sRows.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));
  }

  const m723Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M723"))
    .filter((r): r is M723GateStrategyRow => r !== undefined);
  const m722Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M722"))
    .filter((r): r is M723GateStrategyRow => r !== undefined);

  const medGemmWs = ws.filter((w) => w.regime === "medium_gemm");
  const countWins = (list: readonly M723GateWorkloadRecord[], strat: string, amortized: boolean) =>
    list.filter((w) => {
      const r = w.rows.find((x) => x.strategy === strat);
      return r !== undefined && (amortized ? r.amortizedV21Win100 : r.fullBuildV21Win100);
    }).length;

  const mediumGemmM723FullBuildWins = countWins(medGemmWs, "M723", false);
  const mediumGemmM722FullBuildWins = countWins(medGemmWs, "M722", false);
  const mediumGemmM723AmortizedWins = countWins(medGemmWs, "M723", true);
  const mediumGemmM722AmortizedWins = countWins(medGemmWs, "M722", true);

  const worstPerJobDeltaPct =
    m723Rows.length > 0 ? r2(Math.max(...m723Rows.map((r) => r.perJobDeltaPct))) : Number.POSITIVE_INFINITY;

  let baselineMismatchCount = 0;
  for (const w of ws) {
    if (w.rows.length < input.expectedStrategies.length) baselineMismatchCount++;
    for (const r of w.rows) {
      if (
        r.bestFreeArm !== w.sharedBestFreeArm ||
        Math.abs(r.sharedFreeMs - w.sharedFreeMs) > 0.05 ||
        Math.abs(r.free100Ms - w.sharedFree100Ms) > 0.5
      ) {
        baselineMismatchCount++;
      }
    }
  }

  const m723Econ = fullBuildPairedEcon100ByStrategy["M723"] ?? Number.NEGATIVE_INFINITY;
  const m722Econ = fullBuildPairedEcon100ByStrategy["M722"] ?? Number.POSITIVE_INFINITY;

  const gateChecks: M723GateChecks = {
    exact8MediumGemmWorkloads:
      ws.length === M723_FREEZE_GATE.totalDevMediumGemmWorkloads &&
      medGemmWs.length === M723_FREEZE_GATE.totalDevMediumGemmWorkloads,
    min6Of8FullBuildWins: mediumGemmM723FullBuildWins >= M723_FREEZE_GATE.minV21N100Wins,
    worstRegressionLe5Pct: worstPerJobDeltaPct <= M723_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM722FullBuildPairedEcon: m723Econ > m722Econ,
    zeroInconclusive: m723Rows.length === ws.length && m723Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m723Rows.length === ws.length && m723Rows.every((r) => r.answerPassed),
    identicalSharedBaseline: baselineMismatchCount === 0,
    baselineMismatchCount,
    calibrationPassed: input.calibrationPassed,
  };

  const freezeGatePassed =
    gateChecks.exact8MediumGemmWorkloads &&
    gateChecks.min6Of8FullBuildWins &&
    gateChecks.worstRegressionLe5Pct &&
    gateChecks.beatsM722FullBuildPairedEcon &&
    gateChecks.zeroInconclusive &&
    gateChecks.allAnswerPasses &&
    gateChecks.identicalSharedBaseline &&
    gateChecks.calibrationPassed;

  return {
    gateChecks,
    freezeGatePassed,
    computedFromRows: {
      mediumGemmTotal: medGemmWs.length,
      mediumGemmM723FullBuildWins,
      mediumGemmM722FullBuildWins,
      mediumGemmM723AmortizedWins,
      mediumGemmM722AmortizedWins,
      m723Fallbacks: m723Rows.filter(isFallbackRow).length,
      m723PreCompileSkips: m723Rows.filter((r) => r.gateDecision === "PRE_PROBE_SKIP").length,
      m722Fallbacks: m722Rows.filter(isFallbackRow).length,
      worstPerJobDeltaPct,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
    },
  };
}
