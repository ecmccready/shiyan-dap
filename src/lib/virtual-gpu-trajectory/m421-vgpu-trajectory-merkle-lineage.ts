/**
 * M421: Unified SHA-256 Merkle Lineage & Inclusion-Proof Verifier for the Virtual-GPU Trajectory.
 *
 * Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat,
 * Pass 3, PR 4 of 5 (M408-M427). Purely additive and self-contained against origin/main.
 *
 * Anchors, as ordered Merkle leaves:
 *   L0  M254 Blackwell-reference suite seal (df5c4da1...)
 *   L1  M340 distributed-fabric Merkle root (6c2dd9ff...)
 *   L2  M360 agent-workload-loop lineage root (7fbb43df...)
 *   L3  M380 nonlinear-dynamics Merkle root (ea7dab4b...)
 *   L4  M400 foundry-dynamics Merkle root (ea520c3f...), recomputed live
 *   L5  gap-closure proof: regime-aware memory-hierarchy held-out RMSE and live rank order vs linear
 *   L6  compounding self() trajectory: epoch seals of V_0 .. V_5
 *
 * Builds a SHA-256 inclusion proof for every leaf and verifies each proof fail-closed. Tamper
 * probes alter leaves, proofs, sibling sides, roots and leaf counts and must all be rejected.
 *
 * Honesty: lineage is evidence bookkeeping. CPU_LIVE is the sole live substrate; virtual-GPU
 * trajectory evidence stays SIMULATION_ONLY (canOverrideCpuGate: false).
 */
import { createHash } from "node:crypto";
import { runM393InteriorEstimator, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { runM397RankComparator, type M397ComparatorManifest } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { buildM400FoundryDynamicsMerkleLineageManifest } from "../nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";

export const M421_CONTRACT = "aethel.virtual-gpu-trajectory.m421-vgpu-trajectory-merkle-lineage/1" as const;
export const M421_MILESTONE = "M421" as const;
export const M421_PR_POSITION = "Pass 3, PR 4 of 5" as const;
export const M421_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M421_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage.ts",
  "scripts/check-m421-vgpu-trajectory-merkle-lineage.ts",
]);
export const M421_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M421_PUBLISHED_ANCHORS = Object.freeze({
  M254_SUITE: "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c",
  M340_FABRIC_ROOT: "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d",
  M360_LINEAGE_ROOT: "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d",
  M380_NONLINEAR_DYNAMICS_ROOT: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e",
  M400_FOUNDRY_DYNAMICS_ROOT: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27",
});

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

export const M421_HONESTY: VgpuHonestyBoundary = Object.freeze({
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

// ---------------------------------------------------------------------------
// Merkle tree
// ---------------------------------------------------------------------------

const HEX64 = /^[0-9a-f]{64}$/;

export type VgpuLeafKind =
  | "M254_BLACKWELL_REFERENCE_SUITE"
  | "M340_FABRIC_MERKLE_ROOT"
  | "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT"
  | "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT"
  | "M400_FOUNDRY_DYNAMICS_MERKLE_ROOT"
  | "GAP_CLOSURE_PROOF"
  | "COMPOUNDING_SELF_EPOCHS_V0_TO_V5";

export interface VgpuLineageLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly kind: VgpuLeafKind;
  readonly milestone: string;
  readonly anchorSha256: string;
  readonly provenance: "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  readonly leafHashSha256: string;
}

function sealLeaf(body: Omit<VgpuLineageLeaf, "leafHashSha256">): VgpuLineageLeaf {
  return { ...body, leafHashSha256: sha256Hex("m421-leaf-body:" + canonicalJson(body)) };
}

export function merkleLeafHash(leafHashSha256: string): string {
  return sha256Hex("leaf:" + leafHashSha256);
}
export function merkleNodeHash(left: string, right: string): string {
  return sha256Hex("node:" + left + ":" + right);
}

function merkleLevels(leafHashes: readonly string[]): string[][] {
  let level = leafHashes.map((h) => merkleLeafHash(h));
  const levels: string[][] = [level];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(merkleNodeHash(level[i], level[i + 1]));
      else next.push(level[i]);
    }
    level = next;
    levels.push(level);
  }
  return levels;
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) return sha256Hex("leaf:");
  const levels = merkleLevels(leafHashes);
  return levels[levels.length - 1][0];
}

export type ProofPosition = "left" | "right";
export interface MerkleProofStep {
  readonly siblingSha256: string;
  readonly position: ProofPosition;
}
export interface InclusionProof {
  readonly leafId: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly leafHashSha256: string;
  readonly steps: readonly MerkleProofStep[];
  readonly merkleRootSha256: string;
}

export function buildInclusionProof(leaves: readonly VgpuLineageLeaf[], index: number, root: string): InclusionProof {
  const levels = merkleLevels(leaves.map((l) => l.leafHashSha256));
  const steps: MerkleProofStep[] = [];
  let idx = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l];
    const promoted = idx === level.length - 1 && level.length % 2 === 1;
    if (!promoted) {
      if (idx % 2 === 0) steps.push({ siblingSha256: level[idx + 1], position: "right" });
      else steps.push({ siblingSha256: level[idx - 1], position: "left" });
    }
    idx = Math.floor(idx / 2);
  }
  return { leafId: leaves[index].leafId, leafIndex: index, leafCount: leaves.length, leafHashSha256: leaves[index].leafHashSha256, steps, merkleRootSha256: root };
}

export interface ProofVerification {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyInclusionProof(proof: unknown, expectedRoot: unknown, expectedLeafCount: number): ProofVerification {
  const codes: string[] = [];
  if (typeof expectedRoot !== "string" || !HEX64.test(expectedRoot)) codes.push("REJECTED_EXPECTED_ROOT_INVALID");
  if (!isRecord(proof)) return { valid: false, rejectionCodes: [...codes, "REJECTED_PROOF_NOT_OBJECT"] };
  const { leafIndex, leafCount, steps, leafHashSha256 } = proof;
  if (typeof leafIndex !== "number" || !Number.isInteger(leafIndex) || leafIndex < 0) codes.push("REJECTED_LEAF_INDEX_INVALID");
  if (typeof leafCount !== "number" || leafCount !== expectedLeafCount) codes.push("REJECTED_LEAF_COUNT_MISMATCH");
  if (typeof leafIndex === "number" && typeof leafCount === "number" && leafIndex >= leafCount) codes.push("REJECTED_LEAF_INDEX_OUT_OF_RANGE");
  if (typeof leafHashSha256 !== "string" || !HEX64.test(leafHashSha256)) codes.push("REJECTED_LEAF_HASH_INVALID");
  if (proof.merkleRootSha256 !== expectedRoot) codes.push("REJECTED_PROOF_ROOT_MISMATCH");
  if (!Array.isArray(steps)) codes.push("REJECTED_PROOF_STEPS_NOT_ARRAY");
  if (codes.length > 0) return { valid: false, rejectionCodes: codes };

  let idx = leafIndex as number;
  let width = leafCount as number;
  const stepArr = steps as unknown[];
  let cursor = 0;
  let h = merkleLeafHash(leafHashSha256 as string);
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) {
      if (cursor >= stepArr.length) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_TRUNCATED"] };
      const s = stepArr[cursor++];
      if (!isRecord(s)) return { valid: false, rejectionCodes: ["REJECTED_PROOF_STEP_NOT_OBJECT"] };
      const sib = s.siblingSha256;
      if (typeof sib !== "string" || !HEX64.test(sib)) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_HASH_INVALID"] };
      const expectedPosition: ProofPosition = idx % 2 === 0 ? "right" : "left";
      if (s.position !== expectedPosition) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_SIDE_MISMATCH"] };
      h = s.position === "left" ? merkleNodeHash(sib, h) : merkleNodeHash(h, sib);
    }
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (cursor !== stepArr.length) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_EXTRA_STEP"] };
  if (h !== expectedRoot) return { valid: false, rejectionCodes: ["REJECTED_PROOF_ROOT_RECOMPUTE_MISMATCH"] };
  return { valid: true, rejectionCodes: [] };
}

export interface M421Lineage {
  readonly leaves: readonly VgpuLineageLeaf[];
  readonly leafCount: number;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly anchors: Readonly<{
    m254SuiteManifestSha256: string;
    m340FabricRootSha256: string;
    m360LineageRootSha256: string;
    m380NonlinearDynamicsRootSha256: string;
    m400FoundryDynamicsRootSha256: string;
    gapClosureProofSha256: string;
    compoundingTrajectorySha256: string;
  }>;
  readonly publishedAnchorMatches: Readonly<Record<string, boolean>>;
  readonly allPublishedAnchorsMatched: boolean;
  readonly epochIds: readonly string[];
  readonly epochSealSha256s: readonly string[];
}

export async function buildM421Lineage(): Promise<M421Lineage> {
  const m400 = await buildM400FoundryDynamicsMerkleLineageManifest();
  const a = m400.lineage.anchors;
  const inp = loadTrajectoryInputs();
  const gap = buildGapClosureAudit(inp);
  const traj = runCompoundingTrajectory(inp);
  const epochSeals = traj.epochs.map((e) => e.epochSha256);
  const epochsAnchor = sha256Hex("m421-compounding-epochs:" + canonicalJson(traj.epochs.map((e) => ({ epochId: e.epochId, candidate: e.candidate, decision: e.decision, epochSha256: e.epochSha256 }))));

  const leaves: VgpuLineageLeaf[] = [
    sealLeaf({ index: 0, leafId: "L0_M254", kind: "M254_BLACKWELL_REFERENCE_SUITE", milestone: "M254", anchorSha256: a.m254SuiteManifestSha256, provenance: "CPU_LIVE", detail: { matchesPublished: a.m254SuiteManifestSha256 === M421_PUBLISHED_ANCHORS.M254_SUITE } }),
    sealLeaf({ index: 1, leafId: "L1_M340", kind: "M340_FABRIC_MERKLE_ROOT", milestone: "M340", anchorSha256: a.m340FabricRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: a.m340FabricRootSha256 === M421_PUBLISHED_ANCHORS.M340_FABRIC_ROOT } }),
    sealLeaf({ index: 2, leafId: "L2_M360", kind: "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT", milestone: "M360", anchorSha256: a.m360LineageRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: a.m360LineageRootSha256 === M421_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT } }),
    sealLeaf({ index: 3, leafId: "L3_M380", kind: "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT", milestone: "M380", anchorSha256: a.m380NonlinearDynamicsRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: a.m380NonlinearDynamicsRootSha256 === M421_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT } }),
    sealLeaf({ index: 4, leafId: "L4_M400", kind: "M400_FOUNDRY_DYNAMICS_MERKLE_ROOT", milestone: "M400", anchorSha256: m400.lineage.merkleRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: m400.lineage.merkleRootSha256 === M421_PUBLISHED_ANCHORS.M400_FOUNDRY_DYNAMICS_ROOT, m400ManifestSha256: m400.m400FoundryDynamicsMerkleLineageManifestSha256 } }),
    sealLeaf({
      index: 5,
      leafId: "L5_GAP_CLOSURE",
      kind: "GAP_CLOSURE_PROOF",
      milestone: "M408-M427",
      anchorSha256: gap.gapClosureProofSha256,
      provenance: "CPU_LIVE",
      detail: {
        memoryHierarchyHeldOutRmseRegimeAware: gap.memoryHierarchy.heldOutRmseRegimeAware,
        memoryHierarchyHeldOutRmseLinearL1: gap.memoryHierarchy.heldOutRmseLinearL1,
        regimeAwareKendallTauVsLive: gap.rankAudits[2].kendallTauVsLive,
        linearKendallTauVsLive: gap.rankAudits[1].kendallTauVsLive,
        nonlinearKendallTauVsLive: gap.rankAudits[0].kendallTauVsLive,
        m397VerdictPreserved: gap.m397Verdict,
      },
    }),
    sealLeaf({
      index: 6,
      leafId: "L6_COMPOUNDING_EPOCHS",
      kind: "COMPOUNDING_SELF_EPOCHS_V0_TO_V5",
      milestone: "M408-M427",
      anchorSha256: epochsAnchor,
      provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
      detail: { epochCount: traj.epochs.length, promotionCount: traj.promotionCount, rollbackCount: traj.rollbackCount, trajectorySha256: traj.trajectorySha256, virtualGpuHeadroomMode: "SIMULATION_ONLY" },
    }),
  ];
  const root = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const matches: Record<string, boolean> = {
    M254: leaves[0].detail.matchesPublished === true,
    M340: leaves[1].detail.matchesPublished === true,
    M360: leaves[2].detail.matchesPublished === true,
    M380: leaves[3].detail.matchesPublished === true,
    M400: leaves[4].detail.matchesPublished === true,
  };
  return {
    leaves,
    leafCount: leaves.length,
    merkleRootSha256: root,
    inclusionProofs: leaves.map((_, i) => buildInclusionProof(leaves, i, root)),
    anchors: {
      m254SuiteManifestSha256: a.m254SuiteManifestSha256,
      m340FabricRootSha256: a.m340FabricRootSha256,
      m360LineageRootSha256: a.m360LineageRootSha256,
      m380NonlinearDynamicsRootSha256: a.m380NonlinearDynamicsRootSha256,
      m400FoundryDynamicsRootSha256: m400.lineage.merkleRootSha256,
      gapClosureProofSha256: gap.gapClosureProofSha256,
      compoundingTrajectorySha256: traj.trajectorySha256,
    },
    publishedAnchorMatches: matches,
    allPublishedAnchorsMatched: Object.values(matches).every((v) => v),
    epochIds: traj.epochs.map((e) => e.epochId),
    epochSealSha256s: epochSeals,
  };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function runM421TamperProbes(lineage: M421Lineage): TamperProbeResult[] {
  const root = lineage.merkleRootSha256;
  const n = lineage.leafCount;
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, p: unknown, expectedRoot: unknown = root, count = n): void => {
    const v = verifyInclusionProof(p, expectedRoot, count);
    out.push({ probeId, description, rejectedFailClosed: !v.valid, rejectionCodes: v.rejectionCodes });
  };
  const flip = (h: string): string => (h[0] === "0" ? "1" : "0") + h.slice(1);
  const p0 = cloneJson(lineage.inclusionProofs[0]) as unknown as Record<string, unknown>;
  const p5 = cloneJson(lineage.inclusionProofs[5]) as unknown as Record<string, unknown>;
  const p6 = cloneJson(lineage.inclusionProofs[6]) as unknown as Record<string, unknown>;
  probe("T01_LEAF_HASH_ALTERED", "leaf hash altered", { ...p0, leafHashSha256: flip(String(p0.leafHashSha256)) });
  probe("T02_GAP_CLOSURE_LEAF_ALTERED", "gap-closure leaf hash altered", { ...p5, leafHashSha256: flip(String(p5.leafHashSha256)) });
  probe("T03_EPOCH_LEAF_ALTERED", "compounding epoch leaf hash altered", { ...p6, leafHashSha256: flip(String(p6.leafHashSha256)) });
  const s0 = cloneJson(p0.steps) as Record<string, unknown>[];
  s0[0] = { ...s0[0], siblingSha256: flip(String(s0[0].siblingSha256)) };
  probe("T04_SIBLING_ALTERED", "sibling hash altered", { ...p0, steps: s0 });
  const s1 = cloneJson(p0.steps) as Record<string, unknown>[];
  s1[0] = { ...s1[0], position: s1[0].position === "left" ? "right" : "left" };
  probe("T05_SIBLING_SIDE_FLIPPED", "sibling side flipped", { ...p0, steps: s1 });
  probe("T06_PATH_TRUNCATED", "proof path truncated", { ...p0, steps: (p0.steps as unknown[]).slice(1) });
  probe("T07_PATH_EXTRA_STEP", "extra proof step", { ...p0, steps: [...(p0.steps as unknown[]), { siblingSha256: "a".repeat(64), position: "right" }] });
  probe("T08_PROOF_ROOT_FORGED", "proof root forged", { ...p0, merkleRootSha256: "b".repeat(64) });
  probe("T09_EXPECTED_ROOT_FORGED", "expected root forged", p0, "c".repeat(64));
  probe("T10_LEAF_COUNT_CHANGED", "leaf count changed", p0, root, n - 1);
  probe("T11_LEAF_INDEX_SWAPPED", "proof presented at another index", { ...p0, leafIndex: 1 });
  probe("T12_LEAF_INDEX_OUT_OF_RANGE", "leaf index out of range", { ...p0, leafIndex: n });
  probe("T13_PROOF_NOT_OBJECT", "proof replaced by string", "proof");
  probe("T14_STEPS_NOT_ARRAY", "steps replaced by string", { ...p0, steps: "steps" });
  probe("T15_LEAF_HASH_NOT_HEX", "leaf hash not hex", { ...p0, leafHashSha256: "zz" });
  const s2 = cloneJson(p6.steps) as Record<string, unknown>[];
  if (s2.length > 0) s2[s2.length - 1] = { ...s2[s2.length - 1], siblingSha256: "d".repeat(64) };
  probe("T16_EPOCH_PROOF_SIBLING_FORGED", "epoch proof sibling forged", { ...p6, steps: s2 });
  probe("T17_PROOF_MOVED_TO_GAP_INDEX", "epoch proof presented at gap-closure index", { ...p6, leafIndex: 5 });
  return out;
}

export interface M421Manifest {
  readonly contract: typeof M421_CONTRACT;
  readonly milestone: typeof M421_MILESTONE;
  readonly prPosition: typeof M421_PR_POSITION;
  readonly sequence: typeof M421_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly lineage: M421Lineage;
  readonly inclusionProofsVerifiedCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly leafBodiesIntact: boolean;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: VgpuHonestyBoundary;
  readonly honestyFooter: typeof M421_HONESTY_FOOTER;
  readonly m421VgpuTrajectoryMerkleLineageManifestSha256: string;
}

export async function buildM421VgpuTrajectoryMerkleLineageManifestUncached(): Promise<M421Manifest> {
  const lineage = await buildM421Lineage();
  const verified = lineage.inclusionProofs.filter((p) => verifyInclusionProof(p, lineage.merkleRootSha256, lineage.leafCount).valid).length;
  const intact = lineage.leaves.every((l) => {
    const { leafHashSha256, ...body } = l;
    return sha256Hex("m421-leaf-body:" + canonicalJson(body)) === leafHashSha256;
  });
  const probes = runM421TamperProbes(lineage);
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M421_CONTRACT,
    milestone: M421_MILESTONE,
    prPosition: M421_PR_POSITION,
    sequence: M421_SEQUENCE,
    newFiles: M421_NEW_FILES,
    lineage,
    inclusionProofsVerifiedCount: verified,
    allInclusionProofsVerified: verified === lineage.leafCount,
    leafBodiesIntact: intact,
    tamperProbes: probes,
    tamperProbeCount: probes.length,
    tamperProbesRejectedCount: rejected,
    allTamperProbesRejectedFailClosed: probes.length >= 16 && rejected === probes.length,
    wallClockExcludedFromDigest: true as const,
    honesty: M421_HONESTY,
    honestyFooter: M421_HONESTY_FOOTER,
  };
  return { ...body, m421VgpuTrajectoryMerkleLineageManifestSha256: canonicalSha256(body) };
}

let cached: Promise<M421Manifest> | null = null;
export function buildM421VgpuTrajectoryMerkleLineageManifest(): Promise<M421Manifest> {
  if (cached === null) cached = buildM421VgpuTrajectoryMerkleLineageManifestUncached();
  return cached;
}

export interface M421Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyM421Manifest(candidate: unknown): Promise<M421Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m421VgpuTrajectoryMerkleLineageManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM421VgpuTrajectoryMerkleLineageManifest();
  const { m421VgpuTrajectoryMerkleLineageManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
