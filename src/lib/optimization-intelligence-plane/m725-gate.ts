/**
 * M725 Pre-Registered Freeze Gate Evaluator (row-direct, fail-closed):
 *  - Computed strictly from dev workload rows (never hand-typed).
 *  - Throws on any NaN / Infinity / undefined numeric value in scoring paths.
 */
import type { BaselineArmId } from "./m686-protocol";
import { M725_FREEZE_GATE } from "./m725-protocol";

export function assertM725Finite(v: unknown, label: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error("M725_FAIL_CLOSED_NON_FINITE: " + label + "=" + String(v));
  }
  return v;
}

export interface M725GateStrategyRow {
  readonly strategy: string;
  readonly engine: "m722-engine";
  readonly bestFreeArm: BaselineArmId;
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

export interface M725GateWorkloadRecord {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: "medium_gemm";
  readonly dims: { readonly batch: number; readonly m: number; readonly n: number; readonly k: number };
  readonly aaNoiseFloorPct: number;
  readonly sharedBestFreeArm: BaselineArmId;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M725GateStrategyRow[];
}

export interface M725GateChecks {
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

export interface M725GateResult {
  readonly freezeGatePassed: boolean;
  readonly gateChecks: M725GateChecks;
  readonly computedFromRows: {
    readonly totalWorkloads: number;
    readonly mediumGemmWorkloads: number;
    readonly fullBuildWinsByStrategy: Record<string, number>;
    readonly amortizedWinsByStrategy: Record<string, number>;
    readonly fullBuildPairedEcon100ByStrategy: Record<string, number>;
    readonly amortizedPairedEcon100ByStrategy: Record<string, number>;
    readonly worstPairedPerJobDeltaPct: number;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function evaluateM725FreezeGate(input: {
  readonly workloads: readonly M725GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M725GateResult {
  const ws = input.workloads;
  const medGemmWs = ws.filter((w) => w.regime === "medium_gemm");

  const fullBuildWinsByStrategy: Record<string, number> = {};
  const amortizedWinsByStrategy: Record<string, number> = {};
  const fullBuildPairedEcon100ByStrategy: Record<string, number> = {};
  const amortizedPairedEcon100ByStrategy: Record<string, number> = {};

  for (const s of input.expectedStrategies) {
    let fbWins = 0;
    let amWins = 0;
    let fbSum = 0;
    let amSum = 0;
    for (const w of medGemmWs) {
      const r = w.rows.find((x) => x.strategy === s);
      if (!r) throw new Error("M725_GATE_MISSING_STRATEGY_ROW: seed=" + w.seed + " strategy=" + s);
      fbSum += assertM725Finite(r.fullBuildV21Z100Ms, s + ".fullBuildV21Z100Ms@" + w.seed);
      amSum += assertM725Finite(r.amortizedV21Z100Ms, s + ".amortizedV21Z100Ms@" + w.seed);
      assertM725Finite(r.pairedPerJobDeltaPct, s + ".pairedPerJobDeltaPct@" + w.seed);
      if (r.fullBuildV21Win100) fbWins++;
      if (r.amortizedV21Win100) amWins++;
    }
    fullBuildWinsByStrategy[s] = fbWins;
    amortizedWinsByStrategy[s] = amWins;
    fullBuildPairedEcon100ByStrategy[s] = r1(fbSum);
    amortizedPairedEcon100ByStrategy[s] = r1(amSum);
  }

  const m725Rows = medGemmWs.map((w) => w.rows.find((x) => x.strategy === "M725")!);
  const worstPairedPerJobDeltaPct =
    m725Rows.length > 0
      ? r2(Math.max(...m725Rows.map((r) => assertM725Finite(r.pairedPerJobDeltaPct, "M725.pairedPerJobDeltaPct"))))
      : Number.POSITIVE_INFINITY;

  let baselineMismatchCount = 0;
  for (const w of ws) {
    assertM725Finite(w.sharedFreeMs, "sharedFreeMs@" + w.seed);
    assertM725Finite(w.sharedFree100Ms, "sharedFree100Ms@" + w.seed);
    for (const s of input.expectedStrategies) {
      const r = w.rows.find((x) => x.strategy === s);
      if (!r) {
        baselineMismatchCount++;
        continue;
      }
      if (
        r.bestFreeArm !== w.sharedBestFreeArm ||
        Math.abs(assertM725Finite(r.sharedFreeMs, s + ".sharedFreeMs") - w.sharedFreeMs) > 0.05 ||
        Math.abs(assertM725Finite(r.free100Ms, s + ".free100Ms") - w.sharedFree100Ms) > 0.5
      ) {
        baselineMismatchCount++;
      }
    }
  }

  const m725Wins = fullBuildWinsByStrategy["M725"] ?? 0;
  const m725Econ = fullBuildPairedEcon100ByStrategy["M725"] ?? Number.NEGATIVE_INFINITY;
  const m722Econ = fullBuildPairedEcon100ByStrategy["M722"] ?? Number.NEGATIVE_INFINITY;

  const gateChecks: M725GateChecks = {
    exact8MediumGemmWorkloads:
      ws.length === M725_FREEZE_GATE.totalDevMediumGemmWorkloads &&
      medGemmWs.length === M725_FREEZE_GATE.totalDevMediumGemmWorkloads,
    min6Of8FullBuildWins: m725Wins >= M725_FREEZE_GATE.minV21N100Wins,
    worstRegressionLe5Pct: worstPairedPerJobDeltaPct <= M725_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM722FullBuildPairedEcon: m725Econ > m722Econ,
    zeroInconclusive: m725Rows.length === ws.length && m725Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m725Rows.length === ws.length && m725Rows.every((r) => r.answerPassed),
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
      fullBuildWinsByStrategy,
      amortizedWinsByStrategy,
      fullBuildPairedEcon100ByStrategy,
      amortizedPairedEcon100ByStrategy,
      worstPairedPerJobDeltaPct,
    },
  };
}
