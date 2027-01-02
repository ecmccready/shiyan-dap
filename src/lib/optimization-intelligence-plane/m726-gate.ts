/**
 * M726 Pre-Registered Freeze Gate Evaluator (row-direct, fail-closed):
 *  - Computed strictly from dev workload rows (never hand-typed).
 *  - Throws on any NaN / Infinity / undefined numeric value in scoring paths.
 */
import type { BaselineArmId } from "./m686-protocol";
import { M726_FREEZE_GATE } from "./m726-protocol";

export function assertM726Finite(v: unknown, label: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error("M726_FAIL_CLOSED_NON_FINITE: " + label + "=" + String(v));
  }
  return v;
}

export interface M726GateStrategyRow {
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

export interface M726GateWorkloadRecord {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: "medium_gemm";
  readonly dims: { readonly batch: number; readonly m: number; readonly n: number; readonly k: number };
  readonly aaNoiseFloorPct: number;
  readonly sharedBestFreeArm: BaselineArmId;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly M726GateStrategyRow[];
}

export interface M726GateChecks {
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

export interface M726GateResult {
  readonly freezeGatePassed: boolean;
  readonly gateChecks: M726GateChecks;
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

export function evaluateM726FreezeGate(input: {
  readonly workloads: readonly M726GateWorkloadRecord[];
  readonly expectedStrategies: readonly string[];
  readonly calibrationPassed: boolean;
}): M726GateResult {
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
      if (!r) throw new Error("M726_GATE_MISSING_STRATEGY_ROW: seed=" + w.seed + " strategy=" + s);
      fbSum += assertM726Finite(r.fullBuildV21Z100Ms, s + ".fullBuildV21Z100Ms@" + w.seed);
      amSum += assertM726Finite(r.amortizedV21Z100Ms, s + ".amortizedV21Z100Ms@" + w.seed);
      assertM726Finite(r.pairedPerJobDeltaPct, s + ".pairedPerJobDeltaPct@" + w.seed);
      if (r.fullBuildV21Win100) fbWins++;
      if (r.amortizedV21Win100) amWins++;
    }
    fullBuildWinsByStrategy[s] = fbWins;
    amortizedWinsByStrategy[s] = amWins;
    fullBuildPairedEcon100ByStrategy[s] = r1(fbSum);
    amortizedPairedEcon100ByStrategy[s] = r1(amSum);
  }

  const m726Rows = medGemmWs.map((w) => w.rows.find((x) => x.strategy === "M726")!);
  const worstPairedPerJobDeltaPct =
    m726Rows.length > 0
      ? r2(Math.max(...m726Rows.map((r) => assertM726Finite(r.pairedPerJobDeltaPct, "M726.pairedPerJobDeltaPct"))))
      : Number.POSITIVE_INFINITY;

  let baselineMismatchCount = 0;
  for (const w of ws) {
    assertM726Finite(w.sharedFreeMs, "sharedFreeMs@" + w.seed);
    assertM726Finite(w.sharedFree100Ms, "sharedFree100Ms@" + w.seed);
    for (const s of input.expectedStrategies) {
      const r = w.rows.find((x) => x.strategy === s);
      if (!r) {
        baselineMismatchCount++;
        continue;
      }
      if (
        r.bestFreeArm !== w.sharedBestFreeArm ||
        Math.abs(assertM726Finite(r.sharedFreeMs, s + ".sharedFreeMs") - w.sharedFreeMs) > 0.05 ||
        Math.abs(assertM726Finite(r.free100Ms, s + ".free100Ms") - w.sharedFree100Ms) > 0.5
      ) {
        baselineMismatchCount++;
      }
    }
  }

  const m726Wins = fullBuildWinsByStrategy["M726"] ?? 0;
  const m726Econ = fullBuildPairedEcon100ByStrategy["M726"] ?? Number.NEGATIVE_INFINITY;
  const m722Econ = fullBuildPairedEcon100ByStrategy["M722"] ?? Number.NEGATIVE_INFINITY;

  const gateChecks: M726GateChecks = {
    exact8MediumGemmWorkloads:
      ws.length === M726_FREEZE_GATE.totalDevMediumGemmWorkloads &&
      medGemmWs.length === M726_FREEZE_GATE.totalDevMediumGemmWorkloads,
    min6Of8FullBuildWins: m726Wins >= M726_FREEZE_GATE.minV21N100Wins,
    worstRegressionLe5Pct: worstPairedPerJobDeltaPct <= M726_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM722FullBuildPairedEcon: m726Econ > m722Econ,
    zeroInconclusive: m726Rows.length === ws.length && m726Rows.every((r) => !r.fullBuildV21Inconclusive),
    allAnswerPasses: m726Rows.length === ws.length && m726Rows.every((r) => r.answerPassed),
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
