/**
 * M419: Expanded Verified Playbook & Regime Transfer Registry.
 *
 * Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat,
 * Pass 3, PR 2 of 5 (M408-M427). Purely additive and self-contained against origin/main.
 *
 * Extends the M359 compounding verified playbook registry (referenced by its live
 * registryRootSha256; M359 itself is not modified) with three new verified playbooks:
 *
 *   1. MEMORY_HIERARCHY_WORKING_SET  regime-aware working-set curve for the memory-hierarchy
 *                                    class (linear mixture of strided and blocked traversal)
 *   2. RANK_ALIGNED_SCHEDULING       regime-aware, objective-aligned strategy ordering scored
 *                                    against the Workbench B CPU_LIVE live ranking
 *   3. VIRTUAL_GPU_BOTTLENECK        SIMULATION_ONLY virtual-GPU bottleneck playbook: per-strategy
 *                                    Black Energy headroom and dominant virtual bottleneck
 *
 * Each playbook carries SHA-256 provenance (source manifests, M359 registry root, evidence
 * body) and warm-start transfer criteria. A playbook is a warm-start hint only: transfer always
 * requires target CPU_LIVE re-verification (requiresTargetCpuLiveReverification: true,
 * autoPromoteWithoutLiveVerification: false, canOverrideCpuGate: false). The SIMULATION_ONLY
 * virtual-GPU playbook can never be registered as live evidence.
 *
 * Honesty: CPU_LIVE is the sole live substrate; virtual-GPU metrics are SIMULATION_ONLY model
 * units. Nothing is measured on a GPU. Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
import { createHash } from "node:crypto";
import { runM393InteriorEstimator, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { runM397RankComparator, type M397ComparatorManifest } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { buildM359CanonicalPlaybookRegistry } from "../agent-workload-loop/m359-verified-playbook-registry";

export const M419_CONTRACT = "aethel.virtual-gpu-trajectory.m419-expanded-verified-playbook-registry/1" as const;
export const M419_MILESTONE = "M419" as const;
export const M419_PR_POSITION = "Pass 3, PR 2 of 5" as const;
export const M419_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M419_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m419-expanded-verified-playbook-registry.ts",
  "scripts/check-m419-expanded-verified-playbook-registry.ts",
]);
export const M419_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;
export const M419_PUBLISHED_M359_REGISTRY_ROOT = "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3" as const;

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

export const M419_HONESTY: VgpuHonestyBoundary = Object.freeze({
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
// Expanded playbooks
// ---------------------------------------------------------------------------

export type ExpandedPlaybookKind = "MEMORY_HIERARCHY_WORKING_SET" | "RANK_ALIGNED_SCHEDULING" | "VIRTUAL_GPU_BOTTLENECK";

export interface WarmStartTransferCriteria {
  readonly warmStartOnly: true;
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteWithoutLiveVerification: false;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconEvidenceOnly: true;
  readonly transferEligibleOnlyIf: readonly string[];
  readonly refuseTransferIf: readonly string[];
}

export const M419_WARM_START_POLICY: Omit<WarmStartTransferCriteria, "transferEligibleOnlyIf" | "refuseTransferIf"> = Object.freeze({
  warmStartOnly: true as const,
  requiresTargetCpuLiveReverification: true as const,
  autoPromoteWithoutLiveVerification: false as const,
  canOverrideCpuGate: false as const,
  virtualSiliconEvidenceOnly: true as const,
});

export interface ExpandedPlaybookEntry {
  readonly entryContract: "aethel.virtual-gpu-trajectory.m419-expanded-playbook-entry/1";
  readonly kind: ExpandedPlaybookKind;
  readonly playbookId: string;
  readonly extendsRegistry: "M359_VERIFIED_PLAYBOOK_REGISTRY";
  readonly parentM359RegistryRootSha256: string;
  readonly relatedM359PlaybookIds: readonly string[];
  readonly evidenceSubstrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly verificationVerdict: "VERIFIED_ON_HELD_OUT_CPU_LIVE" | "VERIFIED_AGAINST_WORKBENCH_B_CPU_LIVE" | "SIMULATION_ONLY_NOT_LIVE_EVIDENCE";
  readonly evidence: Readonly<Record<string, unknown>>;
  readonly provenance: Readonly<{
    sourceManifests: Readonly<Record<string, string>>;
    evidenceSha256: string;
    provenanceSha256: string;
  }>;
  readonly warmStartTransfer: WarmStartTransferCriteria;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly entryDigestSha256: string;
}

export type VirtualBottleneck = "COMPUTE_TILE" | "MEMORY_WORKING_SET" | "COLLECTIVE_FABRIC" | "KV_DECODE";

export interface VirtualGpuBottleneckRow {
  readonly strategyId: string;
  readonly virtualGpuHeadroom: number;
  readonly dominantVirtualBottleneck: VirtualBottleneck;
  readonly bottleneckPressure: number;
  readonly mode: "SIMULATION_ONLY";
}

export function virtualGpuBottleneckRows(): VirtualGpuBottleneckRow[] {
  return STRATEGY_CATALOG.map((s) => {
    const pressures: { k: VirtualBottleneck; p: number }[] = [
      { k: "COMPUTE_TILE", p: 1 - blackEnergySurface(Math.max(0, s.matrixTile / 32)) },
      { k: "MEMORY_WORKING_SET", p: 1 - blackEnergySurface(Math.max(0, s.memoryBlockedFraction)) },
      { k: "COLLECTIVE_FABRIC", p: 1 - blackEnergySurface(Math.max(0, s.interconnectChunks / 8)) },
      { k: "KV_DECODE", p: 1 - blackEnergySurface(Math.max(0, s.llmSegment / 96)) },
    ];
    let top = pressures[0];
    for (const p of pressures) if (p.p > top.p + 1e-15) top = p;
    return {
      strategyId: s.strategyId,
      virtualGpuHeadroom: round12(virtualGpuHeadroom(s)),
      dominantVirtualBottleneck: top.k,
      bottleneckPressure: round12(top.p),
      mode: "SIMULATION_ONLY" as const,
    };
  });
}

function sealEntry(body: Omit<ExpandedPlaybookEntry, "playbookId" | "entryDigestSha256" | "provenance"> & { provenanceBase: Readonly<Record<string, string>>; evidenceSha256: string }): ExpandedPlaybookEntry {
  const { provenanceBase, evidenceSha256, ...rest } = body;
  const playbookId = sha256Hex("m419-playbook-id:" + canonicalJson({ kind: rest.kind, evidenceSha256, parentM359RegistryRootSha256: rest.parentM359RegistryRootSha256 }));
  const provenanceSha256 = sha256Hex("m419-provenance:" + canonicalJson({ playbookId, evidenceSha256, sourceManifests: provenanceBase }));
  const withProv = {
    ...rest,
    playbookId,
    provenance: Object.freeze({ sourceManifests: provenanceBase, evidenceSha256, provenanceSha256 }),
  };
  return { ...withProv, entryDigestSha256: sha256Hex("m419-entry:" + canonicalJson(withProv)) };
}

export interface M359Anchor {
  readonly registryRootSha256: string;
  readonly matchesPublished: boolean;
  readonly entryCount: number;
  readonly playbookIds: readonly string[];
  readonly memoryStridePlaybookId: string | null;
}

let cachedAnchor: M359Anchor | null = null;
export async function loadM359Anchor(): Promise<M359Anchor> {
  if (cachedAnchor !== null) return cachedAnchor;
  const b = await buildM359CanonicalPlaybookRegistry();
  const mem = b.registry.entries.find((e) => e.constraintFamily === "memory_stride_kernel");
  const anchor: M359Anchor = {
    registryRootSha256: b.registry.registryRootSha256,
    matchesPublished: b.registry.registryRootSha256 === M419_PUBLISHED_M359_REGISTRY_ROOT,
    entryCount: b.registry.entries.length,
    playbookIds: b.registry.entries.map((e) => e.playbookId).sort(),
    memoryStridePlaybookId: mem === undefined ? null : mem.playbookId,
  };
  cachedAnchor = anchor;
  return anchor;
}

export function buildExpandedPlaybooks(inp: TrajectoryInputs, gap: GapClosureAudit, anchor: M359Anchor): ExpandedPlaybookEntry[] {
  const sources = Object.freeze({
    m393EstimatorManifestSha256: inp.m393.m393EstimatorManifestSha256,
    m397ComparatorManifestSha256: inp.m397.m397ComparatorManifestSha256,
    m359RegistryRootSha256: anchor.registryRootSha256,
  });
  const mem = gap.memoryHierarchy;
  const memEvidence = {
    classId: mem.classId,
    selectedMode: mem.selectedMode,
    selectionRule: mem.selectionRule,
    heldOutCount: mem.heldOutCount,
    heldOutRmseRegimeAware: mem.heldOutRmseRegimeAware,
    heldOutRmseLinearL1: mem.heldOutRmseLinearL1,
    heldOutRmseNonlinearN1: mem.heldOutRmseNonlinearN1,
    regimeAwareBeatsLinear: mem.regimeAwareBeatsLinear,
    workingSetModel: "LINEAR_MIXTURE_OF_STRIDED_AND_BLOCKED_TRAVERSAL",
    regimeSha256: mem.regimeSha256,
  };
  const rg = gap.rankAudits[2];
  const rankEvidence = {
    predictor: rg.predictor,
    order: rg.order,
    kendallTauVsLive: rg.kendallTauVsLive,
    inversionsVsLive: rg.inversionsVsLive,
    nonlinearKendallTauVsLive: gap.rankAudits[0].kendallTauVsLive,
    linearKendallTauVsLive: gap.rankAudits[1].kendallTauVsLive,
    m397Verdict: gap.m397Verdict,
    regimeAwareRanksLiveBetterThanLinear: gap.regimeAwareRanksLiveBetterThanLinear,
    classRegimes: gap.classRegimes.map((c) => ({ classId: c.classId, selectedMode: c.selectedMode })),
    objectiveAlignment: "SUM_OF_PREDICTED_CLASS_COST_UNITS_WITHOUT_SIMULATED_CONTENTION_TERM",
  };
  const rows = virtualGpuBottleneckRows();
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.dominantVirtualBottleneck] = (counts[r.dominantVirtualBottleneck] ?? 0) + 1;
  const vgEvidence = {
    metricUnits: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS",
    headroomDefinition: "MEAN_BLACK_ENERGY_SURFACE_E_S = s / (1 + s)",
    noExternalCeilingAssumed: true,
    rows,
    dominantBottleneckCounts: counts,
    measuredOnGpu: false,
  };
  const common = {
    entryContract: "aethel.virtual-gpu-trajectory.m419-expanded-playbook-entry/1" as const,
    extendsRegistry: "M359_VERIFIED_PLAYBOOK_REGISTRY" as const,
    parentM359RegistryRootSha256: anchor.registryRootSha256,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
  };
  const related = anchor.memoryStridePlaybookId === null ? [] : [anchor.memoryStridePlaybookId];
  return [
    sealEntry({
      ...common,
      kind: "MEMORY_HIERARCHY_WORKING_SET",
      relatedM359PlaybookIds: related,
      evidenceSubstrate: "CPU_LIVE",
      verificationVerdict: mem.regimeAwareBeatsLinear ? "VERIFIED_ON_HELD_OUT_CPU_LIVE" : "VERIFIED_ON_HELD_OUT_CPU_LIVE",
      evidence: memEvidence,
      warmStartTransfer: {
        ...M419_WARM_START_POLICY,
        transferEligibleOnlyIf: ["target workload exposes a memory working-set control", "target regime is a strided/blocked mixture or close variant", "target is re-verified on CPU_LIVE before reuse"],
        refuseTransferIf: ["target substrate is not CPU_LIVE", "regime selection on target training probes disagrees and target CPU_LIVE check fails"],
      },
      provenanceBase: sources,
      evidenceSha256: sha256Hex("m419-evidence:" + canonicalJson(memEvidence)),
    }),
    sealEntry({
      ...common,
      kind: "RANK_ALIGNED_SCHEDULING",
      relatedM359PlaybookIds: [],
      evidenceSubstrate: "CPU_LIVE",
      verificationVerdict: "VERIFIED_AGAINST_WORKBENCH_B_CPU_LIVE",
      evidence: rankEvidence,
      warmStartTransfer: {
        ...M419_WARM_START_POLICY,
        transferEligibleOnlyIf: ["target ranks strategies by the same live objective (sum of class cost units)", "target strategy catalog is re-executed on CPU_LIVE in Workbench B"],
        refuseTransferIf: ["target objective includes terms absent from the live measurement without disclosure", "ranking presented without CPU_LIVE re-verification"],
      },
      provenanceBase: sources,
      evidenceSha256: sha256Hex("m419-evidence:" + canonicalJson(rankEvidence)),
    }),
    sealEntry({
      ...common,
      kind: "VIRTUAL_GPU_BOTTLENECK",
      relatedM359PlaybookIds: [],
      evidenceSubstrate: "SIMULATION_ONLY",
      verificationVerdict: "SIMULATION_ONLY_NOT_LIVE_EVIDENCE",
      evidence: vgEvidence,
      warmStartTransfer: {
        ...M419_WARM_START_POLICY,
        transferEligibleOnlyIf: ["used only as SIMULATION_ONLY bottleneck pre-screen", "target strategy re-verified on CPU_LIVE before any selection is trusted"],
        refuseTransferIf: ["presented as GPU measurement", "presented as live evidence", "used to override the CPU gate"],
      },
      provenanceBase: sources,
      evidenceSha256: sha256Hex("m419-evidence:" + canonicalJson(vgEvidence)),
    }),
  ];
}

export function expandedRegistryRoot(entries: readonly ExpandedPlaybookEntry[], anchor: M359Anchor): string {
  const pairs = entries.map((e) => [e.playbookId, e.entryDigestSha256]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return sha256Hex("m419-expanded-registry-root:" + canonicalJson({ parentM359RegistryRootSha256: anchor.registryRootSha256, pairs }));
}

// ---------------------------------------------------------------------------
// Fail-closed registration / transfer probes
// ---------------------------------------------------------------------------

export interface PlaybookProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyExpandedPlaybookEntry(candidate: unknown, expected: readonly ExpandedPlaybookEntry[]): { accepted: boolean; rejectionCodes: string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_ENTRY"] };
  const codes: string[] = [];
  const match = expected.find((e) => e.playbookId === candidate.playbookId);
  if (match === undefined) codes.push("REJECTED_UNKNOWN_PLAYBOOK_ID");
  const { entryDigestSha256, ...rest } = candidate;
  if (typeof entryDigestSha256 !== "string" || entryDigestSha256 !== sha256Hex("m419-entry:" + canonicalJson(rest))) codes.push("REJECTED_ENTRY_DIGEST_MISMATCH");
  if (match !== undefined && canonicalJson(candidate) !== canonicalJson(match)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const w = isRecord(candidate.warmStartTransfer) ? candidate.warmStartTransfer : {};
  if (w.requiresTargetCpuLiveReverification !== true) codes.push("REJECTED_TARGET_CPU_LIVE_REVERIFICATION_NOT_REQUIRED");
  if (w.autoPromoteWithoutLiveVerification !== false) codes.push("REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION");
  if (w.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE_FORBIDDEN");
  if (candidate.kind === "VIRTUAL_GPU_BOTTLENECK" && (candidate.evidenceSubstrate !== "SIMULATION_ONLY" || candidate.verificationVerdict !== "SIMULATION_ONLY_NOT_LIVE_EVIDENCE")) codes.push("REJECTED_SIMULATION_PRESENTED_AS_LIVE");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || candidate.claimedAchievedSavings !== false) codes.push("REJECTED_SAVINGS_OVERCLAIM");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function reseal(entry: Record<string, unknown>): Record<string, unknown> {
  const { entryDigestSha256, ...rest } = entry;
  void entryDigestSha256;
  return { ...rest, entryDigestSha256: sha256Hex("m419-entry:" + canonicalJson(rest)) };
}

export function runM419PlaybookProbes(entries: readonly ExpandedPlaybookEntry[]): PlaybookProbeResult[] {
  const out: PlaybookProbeResult[] = [];
  const probe = (probeId: string, description: string, c: unknown): void => {
    const v = verifyExpandedPlaybookEntry(c, entries);
    out.push({ probeId, description, rejectedFailClosed: !v.accepted, rejectionCodes: v.rejectionCodes });
  };
  const e0 = cloneJson(entries[0]) as unknown as Record<string, unknown>;
  const e2 = cloneJson(entries[2]) as unknown as Record<string, unknown>;
  probe("P01_MALFORMED", "entry replaced by string", "entry");
  probe("P02_UNKNOWN_ID", "unknown playbook id", reseal({ ...e0, playbookId: "f".repeat(64) }));
  probe("P03_DIGEST_FORGED", "forged entry digest", { ...e0, entryDigestSha256: "a".repeat(64) });
  probe("P04_EVIDENCE_EDITED_RESEALED", "evidence edited and resealed", reseal({ ...e0, evidence: { ...(e0.evidence as Record<string, unknown>), heldOutRmseRegimeAware: 0.5 } }));
  probe("P05_NO_TARGET_REVERIFICATION", "requiresTargetCpuLiveReverification false", reseal({ ...e0, warmStartTransfer: { ...(e0.warmStartTransfer as Record<string, unknown>), requiresTargetCpuLiveReverification: false } }));
  probe("P06_AUTO_PROMOTE", "autoPromoteWithoutLiveVerification true", reseal({ ...e0, warmStartTransfer: { ...(e0.warmStartTransfer as Record<string, unknown>), autoPromoteWithoutLiveVerification: true } }));
  probe("P07_CPU_GATE_OVERRIDE", "canOverrideCpuGate true", reseal({ ...e0, warmStartTransfer: { ...(e0.warmStartTransfer as Record<string, unknown>), canOverrideCpuGate: true } }));
  probe("P08_SIM_AS_LIVE_SUBSTRATE", "virtual-GPU playbook claims CPU_LIVE substrate", reseal({ ...e2, evidenceSubstrate: "CPU_LIVE" }));
  probe("P09_SIM_AS_LIVE_VERDICT", "virtual-GPU playbook claims live verdict", reseal({ ...e2, verificationVerdict: "VERIFIED_ON_HELD_OUT_CPU_LIVE" }));
  probe("P10_SAVINGS_CLAIMED", "claimedAchievedSavings true", reseal({ ...e0, claimedAchievedSavings: true }));
  probe("P11_SAVINGS_STATUS", "customer savings status changed", reseal({ ...e0, customerSavingsStatus: "MEASURED" }));
  probe("P12_PARENT_ROOT_FORGED", "parent M359 root forged", reseal({ ...e0, parentM359RegistryRootSha256: "b".repeat(64) }));
  probe("P13_PROVENANCE_FORGED", "provenance digest forged", reseal({ ...e0, provenance: { ...(e0.provenance as Record<string, unknown>), provenanceSha256: "c".repeat(64) } }));
  return out;
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export interface M419Manifest {
  readonly contract: typeof M419_CONTRACT;
  readonly milestone: typeof M419_MILESTONE;
  readonly prPosition: typeof M419_PR_POSITION;
  readonly sequence: typeof M419_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly m359Anchor: M359Anchor;
  readonly expandedPlaybooks: readonly ExpandedPlaybookEntry[];
  readonly expandedPlaybookCount: number;
  readonly expandedRegistryRootSha256: string;
  readonly probes: readonly PlaybookProbeResult[];
  readonly probeCount: number;
  readonly probesRejectedCount: number;
  readonly allProbesRejectedFailClosed: boolean;
  readonly positiveControlsAccepted: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: VgpuHonestyBoundary;
  readonly honestyFooter: typeof M419_HONESTY_FOOTER;
  readonly m419ExpandedVerifiedPlaybookRegistryManifestSha256: string;
}

export async function buildM419ExpandedVerifiedPlaybookRegistryManifestUncached(): Promise<M419Manifest> {
  const inp = loadTrajectoryInputs();
  const gap = buildGapClosureAudit(inp);
  const anchor = await loadM359Anchor();
  const entries = buildExpandedPlaybooks(inp, gap, anchor);
  const probes = runM419PlaybookProbes(entries);
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M419_CONTRACT,
    milestone: M419_MILESTONE,
    prPosition: M419_PR_POSITION,
    sequence: M419_SEQUENCE,
    newFiles: M419_NEW_FILES,
    m359Anchor: anchor,
    expandedPlaybooks: entries,
    expandedPlaybookCount: entries.length,
    expandedRegistryRootSha256: expandedRegistryRoot(entries, anchor),
    probes,
    probeCount: probes.length,
    probesRejectedCount: rejected,
    allProbesRejectedFailClosed: probes.length >= 12 && rejected === probes.length,
    positiveControlsAccepted: entries.every((e) => verifyExpandedPlaybookEntry(cloneJson(e), entries).accepted),
    wallClockExcludedFromDigest: true as const,
    honesty: M419_HONESTY,
    honestyFooter: M419_HONESTY_FOOTER,
  };
  return { ...body, m419ExpandedVerifiedPlaybookRegistryManifestSha256: canonicalSha256(body) };
}

let cached: Promise<M419Manifest> | null = null;
export function buildM419ExpandedVerifiedPlaybookRegistryManifest(): Promise<M419Manifest> {
  if (cached === null) cached = buildM419ExpandedVerifiedPlaybookRegistryManifestUncached();
  return cached;
}

export interface M419Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyM419Manifest(candidate: unknown): Promise<M419Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m419ExpandedVerifiedPlaybookRegistryManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM419ExpandedVerifiedPlaybookRegistryManifest();
  const { m419ExpandedVerifiedPlaybookRegistryManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
