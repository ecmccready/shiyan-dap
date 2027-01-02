/**
 * M724 Medium-GEMM Specialist Row-Direct Freeze Gate (CPU_LIVE):
 *  - Identical pre-registered 6/8 bar as M723, using PAIRED per-job delta for regression checks:
 *      1) Exactly 8 medium_gemm workloads from 8 fresh dev seeds.
 *      2) >= 6/8 full-build Protocol v2.1 N=100 wins.
 *      3) Worst PAIRED per-job regression <= +5.0%.
 *      4) Beats frozen M722 on total medium_gemm full-build paired econ across the same 8 workloads.
 *      5) Zero inconclusive evaluations, all answer checks passed, identical shared baseline, valid A/A calibration.
 */
import { M724_FREEZE_GATE } from "./m724-protocol";

export interface M724GateStrategyRow {
  readonly strategy: string;
  readonly engine: string;
  readonly bestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly free100Ms: number;
  readonly keptFallback: boolean;
  readonly gateDecision: string;
  readonly fullBuildV21Z100Ms: number;
  readonly fullBuildV21Win100: boolean;
  readonly fullBuildV21Inconclusive: boolean;
  readonly amortizedV21Z100Ms: number;
  readonly amortizedV21Win100: boolean;
  readonly pairedPerJobDeltaPct: number;
  readonly answerPassed: boolean;
}

export interface M724GateWorkloadRecord {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: string;
  readonly sharedBestFreeArm: string;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M724GateStrategyRow[];
}

export interface M724GateChecks {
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

export interface M724GateEvaluation {
  readonly freezeGatePassed: boolean;
  readonly gateChecks: M724GateChecks;
  readonly computedFromRows: {
    readonly totalWorkloads: number;
    readonly mediumGemmWorkloads: number;
    readonly mediumGemmM724FullBuildWins: number;
    readonly mediumGemmM722FullBuildWins: number;
    readonly mediumGemmM724AmortizedWins: number;
    readonly mediumGemmM722AmortizedWins: number;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
    readonly worstPairedPerJobDeltaPct: number;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function evaluateM724FreezeGate(input: {
  readonly workloads: readonly M724GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M724GateEvaluation {
  const ws = input.workloads;
  const medGemmWs = ws.filter((w) => w.regime === "medium_gemm");

  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};
  for (const s of input.expectedStrategies) {
    fullBuildPairedEcon100ByStrategy[s] = 0;
    amortizedPairedEcon100ByStrategy[s] = 0;
  }

  for (const w of ws) {
    for (const r of w.rows) {
      if (
        !Number.isFinite(r.fullBuildV21Z100Ms) ||
        !Number.isFinite(r.amortizedV21Z100Ms) ||
        !Number.isFinite(r.pairedPerJobDeltaPct) ||
        !Number.isFinite(r.sharedFreeMs) ||
        !Number.isFinite(r.free100Ms)
      ) {
        throw new Error("M724_GATE_FAIL_CLOSED_NON_FINITE: seed=" + w.seed + " strat=" + r.strategy);
      }
      if (r.strategy in fullBuildPairedEcon100ByStrategy) {
        fullBuildPairedEcon100ByStrategy[r.strategy] = r1(
          (fullBuildPairedEcon100ByStrategy[r.strategy] ?? 0) + r.fullBuildV21Z100Ms,
        );
        amortizedPairedEcon100ByStrategy[r.strategy] = r1(
          (amortizedPairedEcon100ByStrategy[r.strategy] ?? 0) + r.amortizedV21Z100Ms,
        );
      }
    }
  }

  const m724Rows = ws
    .map((w) => w.rows.find((r) => r.strategy === "M724"))
    .filter((r): r is M724GateStrategyRow => r !== undefined);

  const countWins = (list: readonly M724GateWorkloadRecord[], strat: string, amort: boolean): number =>
    list.filter((w) => {
      const r = w.rows.find((x) => x.strategy === strat);
      return r ? (amort ? r.amortizedV21Win100 : r.fullBuildV21Win100) : false;
    }).length;

  const mediumGemmM724FullBuildWins = countWins(medGemmWs, "M724", false);
  const mediumGemmM722FullBuildWins = countWins(medGemmWs, "M722", false);
  const mediumGemmM724AmortizedWins = countWins(medGemmWs, "M724", true);
  const mediumGemmM722AmortizedWins = countWins(medGemmWs, "M722", true);

  const worstPairedPerJobDeltaPct =
    m724Rows.length > 0
      ? r2(Math.max(...m724Rows.map((r) => r.pairedPerJobDeltaPct)))
      : Number.POSITIVE_INFINITY;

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

  const m724Econ = fullBuildPairedEcon100ByStrategy["M724"] ?? Number.NEGATIVE_INFINITY;
  const m722Econ = fullBuildPairedEcon100ByStrategy["M722"] ?? Number.NEGATIVE_INFINITY;

  const gateChecks: M724GateChecks = {
    exact8MediumGemmWorkloads:
      ws.length === M724_FREEZE_GATE.totalDevMediumGemmWorkloads &&
      medGemmWs.length === M724_FREEZE_GATE.totalDevMediumGemmWorkloads,
    min6Of8FullBuildWins: mediumGemmM724FullBuildWins >= M724_FREEZE_GATE.minV21N100Wins,
    worstRegressionLe5Pct: worstPairedPerJobDeltaPct <= M724_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM722FullBuildPairedEcon: m724Econ > m722Econ,
    zeroInconclusive: m724Rows.length === ws.length && m724Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m724Rows.length === ws.length && m724Rows.every((r) => r.answerPassed),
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
    freezeGatePassed,
    gateChecks,
    computedFromRows: {
      totalWorkloads: ws.length,
      mediumGemmWorkloads: medGemmWs.length,
      mediumGemmM724FullBuildWins,
      mediumGemmM722FullBuildWins,
      mediumGemmM724AmortizedWins,
      mediumGemmM722AmortizedWins,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
      worstPairedPerJobDeltaPct,
    },
  };
}
