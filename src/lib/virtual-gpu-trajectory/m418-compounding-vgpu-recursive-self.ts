/**
 * M418: Compounding Recursive self() Virtual-GPU Trajectory Improver (V_0 -> V_5).
 *
 * Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat,
 * Pass 3, PR 1 of 5 (M408-M427). Purely additive and self-contained against origin/main.
 *
 * Recomputes, from merged origin/main evidence only:
 *   - the M393 interior CPU_LIVE probe set (44 probes; ENDPOINT + TRAIN used for fitting,
 *     HELD_OUT never used for fitting or regime selection)
 *   - the M397 predicted-versus-actual live strategy ranking (LINEAR_RANKS_LIVE_BETTER:
 *     nonlinear Kendall tau-b 0.4500 vs linear 0.5667)
 *
 * Regime-aware working-set curve model: for each M254 class, one of three interpolation
 * regimes (linear in control, log-cost in control, log-log) is selected by
 * leave-one-training-interior-probe-out RMSE, then scored on the strictly held-out interior
 * probes. The memory-hierarchy working set is a linear mixture of strided and blocked
 * traversal, so its regime is linear in the blocked fraction.
 *
 * Compounding recursive self() across epochs V_0 -> V_5. Each epoch proposes a candidate
 * strategy ordering; the Workspace A top-3 portfolio is scored on two axes:
 *   CPU_LIVE verified Value  = mean Workbench B live value of the candidate top-3
 *                             (Value = Verified useful computation / cost, CPU_LIVE)
 *   virtual-GPU headroom     = mean SIMULATION_ONLY endogenous Black Energy surface
 *                             E_s = s / (1 + s) over the candidate top-3
 * A candidate is promoted only if neither axis regresses and at least one strictly improves;
 * any regression on either axis is rolled back (strict rollback on regression), and ties are
 * rolled back as no strict joint gain. No external ceiling is assumed
 * (noExternalCeilingAssumed: true): the frontier can be extended by later epochs.
 *
 * Honesty: virtual-GPU metrics are SIMULATION_ONLY model units derived from CPU_LIVE
 * deterministic model units. Nothing is measured on a GPU. canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import { runM393InteriorEstimator, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { runM397RankComparator, type M397ComparatorManifest } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

export const M418_CONTRACT = "aethel.virtual-gpu-trajectory.m418-compounding-vgpu-recursive-self/1" as const;
export const M418_MILESTONE = "M418" as const;
export const M418_PR_POSITION = "Pass 3, PR 1 of 5" as const;
export const M418_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M418_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self.ts",
  "scripts/check-m418-compounding-vgpu-recursive-self.ts",
]);
export const M418_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export interface VgpuHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualGpuMetricsMode: "SIMULATION_ONLY";
  readonly virtualGpuMetricUnits: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS";
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M418_HONESTY: VgpuHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualGpuMetricsMode: "SIMULATION_ONLY" as const,
  virtualGpuMetricUnits: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const,
  virtualMaterialModel: true as const,
  physicalSiliconRequired: false as const,
  noExternalCeilingAssumed: true as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

// ---------------------------------------------------------------------------
// Shared recomputation core (self-contained; depends only on merged origin/main modules)
// ---------------------------------------------------------------------------

export const VGT_CLASS_IDS = Object.freeze(["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const);
export type VgtClassId = (typeof VGT_CLASS_IDS)[number];

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function rmseOf(errs: readonly number[]): number {
  if (errs.length === 0) return Number.NaN;
  return Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

export type RegimeMode = "LINEAR_IN_CONTROL" | "LOG_COST_IN_CONTROL" | "LOG_LOG";
export const REGIME_MODES: readonly RegimeMode[] = Object.freeze(["LINEAR_IN_CONTROL", "LOG_COST_IN_CONTROL", "LOG_LOG"] as const);

interface CurvePoint {
  readonly x: number;
  readonly y: number;
}

/** Piecewise interpolation between training knots in the regime's coordinate system. */
export function regimeInterpolate(points: readonly CurvePoint[], x: number, mode: RegimeMode): number {
  const lx = mode === "LOG_LOG";
  const ly = mode !== "LINEAR_IN_CONTROL";
  const tx = (v: number): number => (lx ? Math.log(v) : v);
  const ty = (v: number): number => (ly ? Math.log(v) : v);
  const p = points.map((q) => ({ x: tx(q.x), y: ty(q.y) })).sort((u, v) => u.x - v.x);
  if (p.length < 2) throw new Error("VGT: regime curve needs at least two training knots");
  const xx = tx(x);
  let i = 0;
  if (xx >= p[p.length - 1].x) i = p.length - 2;
  else if (xx > p[0].x) {
    for (let k = 0; k < p.length - 1; k++) if (xx >= p[k].x && xx <= p[k + 1].x) i = k;
  }
  const t = (xx - p[i].x) / (p[i + 1].x - p[i].x);
  const y = p[i].y + (p[i + 1].y - p[i].y) * t;
  return ly ? Math.exp(y) : y;
}

export interface ClassRegime {
  readonly classId: string;
  readonly selectedMode: RegimeMode;
  readonly selectionRule: "LEAVE_ONE_TRAINING_INTERIOR_PROBE_OUT";
  readonly leaveOneOutRmseByMode: Readonly<Record<RegimeMode, number | null>>;
  readonly trainingKnotCount: number;
  readonly heldOutCount: number;
  readonly heldOutRmseRegimeAware: number;
  readonly heldOutRmseLinearL1: number;
  readonly heldOutRmseNonlinearN1: number;
  readonly regimeAwareBeatsLinear: boolean;
  readonly regimeAwareBeatsNonlinearN1: boolean;
  readonly regimeSha256: string;
}

export interface RegimeModel {
  readonly regimes: readonly ClassRegime[];
  readonly heldOutCount: number;
  readonly heldOutRmseRegimeAware: number;
  readonly heldOutRmseLinearL1: number;
  readonly heldOutRmseNonlinearN1: number;
  readonly baselineUnitsByClass: Readonly<Record<string, number>>;
  readonly totalBaselineUnits: number;
  readonly m393EstimatorManifestSha256: string;
  readonly predictCostRatio: (classId: string, control: number) => number;
}

/** Regime-aware working-set curve model fitted only on ENDPOINT + TRAIN probes of M393. */
export function buildRegimeModel(m393: M393EstimatorManifest): RegimeModel {
  const curves = new Map<string, { mode: RegimeMode; pts: CurvePoint[] }>();
  const regimes: ClassRegime[] = [];
  const baselineUnitsByClass: Record<string, number> = {};
  for (const classId of VGT_CLASS_IDS) {
    const rows = m393.probes.filter((p) => p.classId === classId);
    const train = rows.filter((p) => p.split !== "HELD_OUT");
    const interiorTrain = train.filter((p) => p.role === "INTERIOR_PROBE");
    const heldOut = rows.filter((p) => p.split === "HELD_OUT");
    const baseline = rows.find((p) => p.role === "BASELINE");
    if (baseline === undefined) throw new Error("VGT: baseline missing for " + classId);
    baselineUnitsByClass[classId] = baseline.deterministicBaselineUnits;
    const loo: Record<RegimeMode, number | null> = { LINEAR_IN_CONTROL: null, LOG_COST_IN_CONTROL: null, LOG_LOG: null };
    for (const mode of REGIME_MODES) {
      if (mode === "LOG_LOG" && train.some((p) => p.control <= 0)) continue;
      const errs = interiorTrain.map((h) => {
        const pts = train.filter((p) => p !== h).map((p) => ({ x: p.control, y: p.liveCostRatio }));
        return h.liveCostRatio - regimeInterpolate(pts, h.control, mode);
      });
      loo[mode] = round12(rmseOf(errs));
    }
    let best: RegimeMode = "LINEAR_IN_CONTROL";
    for (const mode of REGIME_MODES) {
      const v = loo[mode];
      const b = loo[best];
      if (v !== null && (b === null || v < b - 1e-12)) best = mode;
    }
    const pts = train.map((p) => ({ x: p.control, y: p.liveCostRatio }));
    curves.set(classId, { mode: best, pts });
    const held = (f: (p: (typeof heldOut)[number]) => number): number => round12(rmseOf(heldOut.map((p) => p.liveCostRatio - f(p))));
    const rRegime = held((p) => regimeInterpolate(pts, p.control, best));
    const rLin = held((p) => p.predictions.L1_TRAIN_SPLIT_LINEAR);
    const rN1 = held((p) => p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY);
    const body = {
      classId,
      selectedMode: best,
      selectionRule: "LEAVE_ONE_TRAINING_INTERIOR_PROBE_OUT" as const,
      leaveOneOutRmseByMode: Object.freeze({ ...loo }),
      trainingKnotCount: train.length,
      heldOutCount: heldOut.length,
      heldOutRmseRegimeAware: rRegime,
      heldOutRmseLinearL1: rLin,
      heldOutRmseNonlinearN1: rN1,
      regimeAwareBeatsLinear: rRegime < rLin,
      regimeAwareBeatsNonlinearN1: rRegime < rN1,
    };
    regimes.push({ ...body, regimeSha256: sha256Hex("vgt-class-regime:" + canonicalJson(body)) });
  }
  const heldAll = m393.probes.filter((p) => p.split === "HELD_OUT");
  const predict = (classId: string, control: number): number => {
    const c = curves.get(classId);
    if (c === undefined) throw new Error("VGT: unknown class " + classId);
    return regimeInterpolate(c.pts, control, c.mode);
  };
  const all = (f: (p: (typeof heldAll)[number]) => number): number => round12(rmseOf(heldAll.map((p) => p.liveCostRatio - f(p))));
  return {
    regimes,
    heldOutCount: heldAll.length,
    heldOutRmseRegimeAware: all((p) => predict(p.classId, p.control)),
    heldOutRmseLinearL1: all((p) => p.predictions.L1_TRAIN_SPLIT_LINEAR),
    heldOutRmseNonlinearN1: all((p) => p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY),
    baselineUnitsByClass,
    totalBaselineUnits: VGT_CLASS_IDS.reduce((s, c) => s + baselineUnitsByClass[c], 0),
    m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
    predictCostRatio: predict,
  };
}

export function blackEnergySurface(s: number): number {
  return s / (1 + s);
}

/** SIMULATION_ONLY virtual-GPU headroom: mean endogenous Black Energy surface E_s = s / (1 + s). */
export function virtualGpuHeadroom(s: StrategySpec): number {
  const coords = [s.matrixTile / 32, s.memoryBlockedFraction, s.interconnectChunks / 8, s.llmSegment / 96];
  return coords.reduce((acc, c) => acc + blackEnergySurface(Math.max(0, c)), 0) / coords.length;
}

export function regimeStrategyValue(model: RegimeModel, s: StrategySpec): number {
  const controls = [s.matrixTile, s.memoryBlockedFraction, s.interconnectChunks, s.llmSegment];
  const cost = VGT_CLASS_IDS.reduce((acc, c, i) => acc + model.baselineUnitsByClass[c] * model.predictCostRatio(c, controls[i]), 0);
  return model.totalBaselineUnits / cost;
}

export function orderByScore(score: ReadonlyMap<string, number>): string[] {
  return STRATEGY_CATALOG.map((s) => s.strategyId).sort((x, y) => {
    const d = (score.get(y) ?? 0) - (score.get(x) ?? 0);
    if (d !== 0) return d;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

export function kendallTau(ids: readonly string[], a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  let conc = 0;
  let disc = 0;
  let tieA = 0;
  let tieB = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const da = Math.sign((a.get(ids[i]) ?? 0) - (a.get(ids[j]) ?? 0));
      const db = Math.sign((b.get(ids[i]) ?? 0) - (b.get(ids[j]) ?? 0));
      if (da === 0 && db === 0) continue;
      if (da === 0) tieA++;
      else if (db === 0) tieB++;
      else if (da === db) conc++;
      else disc++;
    }
  }
  const den = Math.sqrt((conc + disc + tieA) * (conc + disc + tieB));
  return den === 0 ? 0 : round12((conc - disc) / den);
}

export function inversionsVsLive(order: readonly string[], liveRank: ReadonlyMap<string, number>): number {
  let inv = 0;
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      if ((liveRank.get(order[i]) ?? 0) > (liveRank.get(order[j]) ?? 0)) inv++;
    }
  }
  return inv;
}

export interface RankOrderAudit {
  readonly predictor: string;
  readonly order: readonly string[];
  readonly kendallTauVsLive: number;
  readonly inversionsVsLive: number;
  readonly top1: string;
  readonly top1MatchesLive: boolean;
  readonly top3: readonly string[];
  readonly top3OverlapWithLive: number;
}

export interface GapClosureAudit {
  readonly memoryHierarchy: ClassRegime;
  readonly overallHeldOutRmseRegimeAware: number;
  readonly overallHeldOutRmseLinearL1: number;
  readonly overallHeldOutRmseNonlinearN1: number;
  readonly heldOutCount: number;
  readonly classRegimes: readonly ClassRegime[];
  readonly rankAudits: readonly RankOrderAudit[];
  readonly m397Verdict: string;
  readonly regimeAwareRanksLiveBetterThanLinear: boolean;
  readonly memoryHierarchyGapClosed: boolean;
  readonly liveRankOrderGapClosed: boolean;
  readonly liveRanking: readonly string[];
  readonly strategyCount: number;
  readonly m397ComparatorManifestSha256: string;
  readonly gapClosureProofSha256: string;
}

export interface TrajectoryInputs {
  readonly m393: M393EstimatorManifest;
  readonly m397: M397ComparatorManifest;
  readonly regime: RegimeModel;
}

let cachedInputs: TrajectoryInputs | null = null;
/** Live CPU_LIVE evidence is deterministic; memoized so repeated manifest builds stay fast. */
export function loadTrajectoryInputs(): TrajectoryInputs {
  if (cachedInputs === null) {
    const m393 = runM393InteriorEstimator();
    const m397 = runM397RankComparator();
    cachedInputs = { m393, m397, regime: buildRegimeModel(m393) };
  }
  return cachedInputs;
}

export function buildGapClosureAudit(inp: TrajectoryInputs): GapClosureAudit {
  const { m397, regime } = inp;
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const liveRank = new Map(m397.rows.map((r) => [r.strategyId, r.liveRank]));
  const liveScore = new Map(m397.rows.map((r) => [r.strategyId, -r.liveRank]));
  const regimeScore = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, regimeStrategyValue(regime, s)]));
  const audit = (predictor: string, order: readonly string[]): RankOrderAudit => {
    const score = new Map(order.map((id, i) => [id, -i]));
    const liveTop3 = m397.rankings.live.slice(0, 3);
    return {
      predictor,
      order: [...order],
      kendallTauVsLive: kendallTau(ids, score, liveScore),
      inversionsVsLive: inversionsVsLive(order, liveRank),
      top1: order[0],
      top1MatchesLive: order[0] === m397.rankings.live[0],
      top3: order.slice(0, 3),
      top3OverlapWithLive: order.slice(0, 3).filter((id) => liveTop3.includes(id)).length,
    };
  };
  const rankAudits = [
    audit("M397_NONLINEAR_PRE_EXECUTION", m397.rankings.nonlinearPredicted),
    audit("M397_LINEAR_PRE_EXECUTION", m397.rankings.linearPredicted),
    audit("REGIME_AWARE_OBJECTIVE_ALIGNED", orderByScore(regimeScore)),
  ];
  const memory = regime.regimes.find((r) => r.classId === "memory-hierarchy");
  if (memory === undefined) throw new Error("VGT: memory regime missing");
  const body = {
    memoryHierarchy: memory,
    overallHeldOutRmseRegimeAware: regime.heldOutRmseRegimeAware,
    overallHeldOutRmseLinearL1: regime.heldOutRmseLinearL1,
    overallHeldOutRmseNonlinearN1: regime.heldOutRmseNonlinearN1,
    heldOutCount: regime.heldOutCount,
    classRegimes: regime.regimes,
    rankAudits,
    m397Verdict: m397.comparison.verdict,
    regimeAwareRanksLiveBetterThanLinear: rankAudits[2].kendallTauVsLive > rankAudits[1].kendallTauVsLive,
    memoryHierarchyGapClosed: memory.regimeAwareBeatsLinear,
    liveRankOrderGapClosed: rankAudits[2].kendallTauVsLive > rankAudits[1].kendallTauVsLive,
    liveRanking: [...m397.rankings.live],
    strategyCount: ids.length,
    m397ComparatorManifestSha256: m397.m397ComparatorManifestSha256,
  };
  return { ...body, gapClosureProofSha256: sha256Hex("vgt-gap-closure-proof:" + canonicalJson(body)) };
}

// ---------------------------------------------------------------------------
// Compounding recursive self() trajectory V_0 -> V_5
// ---------------------------------------------------------------------------

export type VgpuEpochId = "V_0" | "V_1" | "V_2" | "V_3" | "V_4" | "V_5";
export type VgpuCandidate =
  | "NONLINEAR_WORKSPACE_A_INCUMBENT"
  | "LINEAR_PRE_EXECUTION_REFERENCE"
  | "REGIME_AWARE_OBJECTIVE_ALIGNED_RANKER"
  | "VIRTUAL_GPU_HEADROOM_GREEDY"
  | "RANK_BLEND_REGIME_NONLINEAR"
  | "REGIME_WITH_VIRTUAL_GPU_HEADROOM_BONUS";
export type VgpuEpochDecision =
  | "BASELINE_INCUMBENT"
  | "PROMOTED_VERIFIED_JOINT_GAIN"
  | "ROLLED_BACK_REGRESSION"
  | "ROLLED_BACK_NO_STRICT_JOINT_GAIN";

export const VGPU_TOP_K = 3 as const;
export const VGPU_HEADROOM_BONUS = 0.05 as const;

export interface VgpuEpochRecord {
  readonly epochId: VgpuEpochId;
  readonly candidate: VgpuCandidate;
  readonly description: string;
  readonly candidateOrder: readonly string[];
  readonly candidateTopK: readonly string[];
  readonly candidateCpuLiveVerifiedValue: number;
  readonly candidateVirtualGpuHeadroom: number;
  readonly incumbentBefore: VgpuCandidate;
  readonly incumbentCpuLiveVerifiedValueBefore: number;
  readonly incumbentVirtualGpuHeadroomBefore: number;
  readonly incumbentAfter: VgpuCandidate;
  readonly incumbentCpuLiveVerifiedValueAfter: number;
  readonly incumbentVirtualGpuHeadroomAfter: number;
  readonly decision: VgpuEpochDecision;
  readonly candidateKendallTauVsLive: number;
  readonly epochSha256: string;
}

export interface CompoundingTrajectory {
  readonly epochs: readonly VgpuEpochRecord[];
  readonly promotionCount: number;
  readonly rollbackCount: number;
  readonly regressionRollbackCount: number;
  readonly finalCandidate: VgpuCandidate;
  readonly finalOrder: readonly string[];
  readonly finalTopK: readonly string[];
  readonly finalCpuLiveVerifiedValue: number;
  readonly finalVirtualGpuHeadroom: number;
  readonly initialCpuLiveVerifiedValue: number;
  readonly initialVirtualGpuHeadroom: number;
  readonly liveBestTopKCpuLiveVerifiedValue: number;
  readonly finalReachesLiveBestTopK: boolean;
  readonly strictRollbackOnRegression: true;
  readonly noExternalCeilingAssumed: true;
  readonly trajectorySha256: string;
}

export function runCompoundingTrajectory(inp: TrajectoryInputs): CompoundingTrajectory {
  const { m397, regime } = inp;
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const liveValue = new Map(m397.rows.map((r) => [r.strategyId, r.liveValue]));
  const liveScore = new Map(m397.rows.map((r) => [r.strategyId, -r.liveRank]));
  const headroom = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, virtualGpuHeadroom(s)]));
  const regimeScore = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, regimeStrategyValue(regime, s)]));
  const regimeOrder = orderByScore(regimeScore);
  const nlRank = new Map(m397.rows.map((r) => [r.strategyId, r.nonlinearPredictedRank]));
  const blend = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, -(0.5 * (regimeOrder.indexOf(s.strategyId) + 1) + 0.5 * (nlRank.get(s.strategyId) ?? 0))]));
  const bonus = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, (regimeScore.get(s.strategyId) ?? 0) * (1 + VGPU_HEADROOM_BONUS * (headroom.get(s.strategyId) ?? 0))]));
  const mean = (xs: readonly number[]): number => round12(xs.reduce((s, v) => s + v, 0) / xs.length);
  const valueOf = (order: readonly string[]): number => mean(order.slice(0, VGPU_TOP_K).map((id) => liveValue.get(id) ?? 0));
  const headOf = (order: readonly string[]): number => mean(order.slice(0, VGPU_TOP_K).map((id) => headroom.get(id) ?? 0));

  const plan: { epochId: VgpuEpochId; candidate: VgpuCandidate; description: string; order: readonly string[] }[] = [
    { epochId: "V_0", candidate: "NONLINEAR_WORKSPACE_A_INCUMBENT", description: "Incumbent: Workspace A nonlinear pre-execution ranking (M395/M397)", order: m397.rankings.nonlinearPredicted },
    { epochId: "V_1", candidate: "LINEAR_PRE_EXECUTION_REFERENCE", description: "Linear pre-execution ranking, the reference that ranked live execution better in M397", order: m397.rankings.linearPredicted },
    { epochId: "V_2", candidate: "REGIME_AWARE_OBJECTIVE_ALIGNED_RANKER", description: "Regime-aware working-set curves (leave-one-training-probe-out regime selection) summed over the live objective without the simulated contention term", order: regimeOrder },
    { epochId: "V_3", candidate: "VIRTUAL_GPU_HEADROOM_GREEDY", description: "Rank by SIMULATION_ONLY virtual-GPU Black Energy headroom alone", order: orderByScore(headroom) },
    { epochId: "V_4", candidate: "RANK_BLEND_REGIME_NONLINEAR", description: "Rank-position blend of the regime-aware order and the nonlinear incumbent order", order: orderByScore(blend) },
    { epochId: "V_5", candidate: "REGIME_WITH_VIRTUAL_GPU_HEADROOM_BONUS", description: "Regime-aware value with a small virtual-GPU headroom bonus (weight 0.05)", order: orderByScore(bonus) },
  ];

  const epochs: VgpuEpochRecord[] = [];
  let inc = plan[0];
  let incValue = valueOf(inc.order);
  let incHead = headOf(inc.order);
  for (const p of plan) {
    const cv = valueOf(p.order);
    const ch = headOf(p.order);
    const before = { c: inc.candidate, v: incValue, h: incHead };
    let decision: VgpuEpochDecision;
    if (p.epochId === "V_0") decision = "BASELINE_INCUMBENT";
    else if (cv < incValue || ch < incHead) decision = "ROLLED_BACK_REGRESSION";
    else if (cv > incValue || ch > incHead) {
      decision = "PROMOTED_VERIFIED_JOINT_GAIN";
      inc = p;
      incValue = cv;
      incHead = ch;
    } else decision = "ROLLED_BACK_NO_STRICT_JOINT_GAIN";
    const score = new Map(p.order.map((id, i) => [id, -i]));
    const body = {
      epochId: p.epochId,
      candidate: p.candidate,
      description: p.description,
      candidateOrder: [...p.order],
      candidateTopK: p.order.slice(0, VGPU_TOP_K),
      candidateCpuLiveVerifiedValue: cv,
      candidateVirtualGpuHeadroom: ch,
      incumbentBefore: before.c,
      incumbentCpuLiveVerifiedValueBefore: before.v,
      incumbentVirtualGpuHeadroomBefore: before.h,
      incumbentAfter: inc.candidate,
      incumbentCpuLiveVerifiedValueAfter: incValue,
      incumbentVirtualGpuHeadroomAfter: incHead,
      decision,
      candidateKendallTauVsLive: kendallTau(ids, score, liveScore),
    };
    epochs.push({ ...body, epochSha256: sha256Hex("vgt-epoch:" + canonicalJson(body)) });
  }
  const liveBest = valueOf(m397.rankings.live);
  const body = {
    epochs,
    promotionCount: epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_JOINT_GAIN").length,
    rollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN").length,
    regressionRollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION").length,
    finalCandidate: inc.candidate,
    finalOrder: [...inc.order],
    finalTopK: inc.order.slice(0, VGPU_TOP_K),
    finalCpuLiveVerifiedValue: incValue,
    finalVirtualGpuHeadroom: incHead,
    initialCpuLiveVerifiedValue: epochs[0].candidateCpuLiveVerifiedValue,
    initialVirtualGpuHeadroom: epochs[0].candidateVirtualGpuHeadroom,
    liveBestTopKCpuLiveVerifiedValue: liveBest,
    finalReachesLiveBestTopK: Math.abs(incValue - liveBest) <= 1e-9,
    strictRollbackOnRegression: true as const,
    noExternalCeilingAssumed: true as const,
  };
  return { ...body, trajectorySha256: sha256Hex("vgt-compounding-trajectory:" + canonicalJson(body)) };
}

export interface M418Manifest {
  readonly contract: typeof M418_CONTRACT;
  readonly milestone: typeof M418_MILESTONE;
  readonly prPosition: typeof M418_PR_POSITION;
  readonly sequence: typeof M418_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly sources: Readonly<{
    m393EstimatorManifestSha256: string;
    m397ComparatorManifestSha256: string;
  }>;
  readonly gapClosure: GapClosureAudit;
  readonly trajectory: CompoundingTrajectory;
  readonly objective: Readonly<{
    topK: typeof VGPU_TOP_K;
    cpuLiveVerifiedValue: "MEAN_WORKBENCH_B_LIVE_VALUE_OF_CANDIDATE_TOP_3";
    virtualGpuHeadroom: "MEAN_BLACK_ENERGY_SURFACE_E_S_OF_CANDIDATE_TOP_3_SIMULATION_ONLY";
    promotionRule: "PROMOTE_ONLY_IF_NO_AXIS_REGRESSES_AND_AT_LEAST_ONE_STRICTLY_IMPROVES";
    strictRollbackOnRegression: true;
  }>;
  readonly disclosures: readonly string[];
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: VgpuHonestyBoundary;
  readonly honestyFooter: typeof M418_HONESTY_FOOTER;
  readonly m418CompoundingVgpuRecursiveSelfManifestSha256: string;
}

export function buildM418CompoundingVgpuRecursiveSelfManifestUncached(): M418Manifest {
  const inp = loadTrajectoryInputs();
  const gapClosure = buildGapClosureAudit(inp);
  const trajectory = runCompoundingTrajectory(inp);
  const body = {
    contract: M418_CONTRACT,
    milestone: M418_MILESTONE,
    prPosition: M418_PR_POSITION,
    sequence: M418_SEQUENCE,
    newFiles: M418_NEW_FILES,
    sources: Object.freeze({
      m393EstimatorManifestSha256: inp.m393.m393EstimatorManifestSha256,
      m397ComparatorManifestSha256: inp.m397.m397ComparatorManifestSha256,
    }),
    gapClosure,
    trajectory,
    objective: Object.freeze({
      topK: VGPU_TOP_K,
      cpuLiveVerifiedValue: "MEAN_WORKBENCH_B_LIVE_VALUE_OF_CANDIDATE_TOP_3" as const,
      virtualGpuHeadroom: "MEAN_BLACK_ENERGY_SURFACE_E_S_OF_CANDIDATE_TOP_3_SIMULATION_ONLY" as const,
      promotionRule: "PROMOTE_ONLY_IF_NO_AXIS_REGRESSES_AND_AT_LEAST_ONE_STRICTLY_IMPROVES" as const,
      strictRollbackOnRegression: true as const,
    }),
    disclosures: Object.freeze([
      "Regime selection uses only ENDPOINT and TRAIN probes; held-out interior probes are scored, never fitted.",
      "The regime-aware ranker sums predicted class cost units over the live objective, which carries no simulated contention term; part of the M397 rank gap came from that objective mismatch.",
      "Strategy controls overlap the M393 probe control grid, but predictions interpolate training knots only and never read held-out or Workbench B strategy outcomes.",
      "Virtual-GPU headroom is a SIMULATION_ONLY model-unit quantity; nothing is measured on a GPU.",
      "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; the acquisition gate remains LOCKED_0_OF_5.",
    ]),
    wallClockExcludedFromDigest: true as const,
    honesty: M418_HONESTY,
    honestyFooter: M418_HONESTY_FOOTER,
  };
  return { ...body, m418CompoundingVgpuRecursiveSelfManifestSha256: canonicalSha256(body) };
}

let cached: M418Manifest | null = null;
export function buildM418CompoundingVgpuRecursiveSelfManifest(): M418Manifest {
  if (cached === null) cached = buildM418CompoundingVgpuRecursiveSelfManifestUncached();
  return cached;
}

export interface M418Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM418Manifest(candidate: unknown): M418Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m418CompoundingVgpuRecursiveSelfManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM418CompoundingVgpuRecursiveSelfManifest();
  const { m418CompoundingVgpuRecursiveSelfManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.noExternalCeilingAssumed !== true) codes.push("REJECTED_BOUNDARY_DISHONEST");
  if (h.virtualGpuMetricsMode !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_GPU_NOT_SIMULATION_ONLY");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
