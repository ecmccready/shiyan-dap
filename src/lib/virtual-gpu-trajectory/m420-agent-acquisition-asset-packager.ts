/**
 * M420: Agent-Ready Proof & Customer-Acquisition Asset Packager.
 *
 * Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat,
 * Pass 3, PR 3 of 5 (M408-M427). Purely additive and self-contained against origin/main.
 *
 * Packages, into one self-contained dossier that acquisition agents can deploy:
 *   - verifiable CPU_LIVE proofs (M393 held-out interior probes, M396/M397 Workbench B live
 *     strategy executions, M398 preserved failed-prediction ledger)
 *   - Merkle roots (M400 foundry dynamics root ea520c3f..., anchored to M254/M340/M360/M380)
 *   - honest non-win disclosures (M376 interior loss, M375 zero rank flips, M397
 *     LINEAR_RANKS_LIVE_BETTER, M393 memory-hierarchy gap) kept beside the gap-closure results
 *   - SIMULATION_ONLY virtual-GPU trajectory evidence (compounding self() V_0 -> V_5)
 *
 * The dossier is evidence for agents, not a customer claim:
 *   acquisitionGate: "LOCKED_0_OF_5"
 *   customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"
 *   physicalBoardStatus: "needs real board"
 * Overclaim probes (GPU measurement, unlocked acquisition gate, measured customer savings,
 * physical board ready, CPU gate override, deleted non-win disclosures, forged seals) are
 * rejected fail-closed.
 */
import { createHash } from "node:crypto";
import { runM393InteriorEstimator, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { runM397RankComparator, type M397ComparatorManifest } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { buildM398Ledger } from "../nonlinear-foundry/m398-failed-prediction-learning-ledger";
import { buildM400FoundryDynamicsMerkleLineageManifest } from "../nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";

export const M420_CONTRACT = "aethel.virtual-gpu-trajectory.m420-agent-acquisition-asset-packager/1" as const;
export const M420_MILESTONE = "M420" as const;
export const M420_PR_POSITION = "Pass 3, PR 3 of 5" as const;
export const M420_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M420_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m420-agent-acquisition-asset-packager.ts",
  "scripts/check-m420-agent-acquisition-asset-packager.ts",
]);
export const M420_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;
export const M420_PUBLISHED_M400_ROOT = "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27" as const;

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

export const M420_HONESTY: VgpuHonestyBoundary = Object.freeze({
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
// Dossier
// ---------------------------------------------------------------------------

export interface NonWinDisclosure {
  readonly disclosureId: string;
  readonly source: string;
  readonly statement: string;
  readonly status: "PRESERVED_HISTORICAL_NON_WIN" | "OPEN_BOUNDARY";
  readonly addressedByGapClosure: boolean;
}

export interface CpuLiveProof {
  readonly proofId: string;
  readonly substrate: "CPU_LIVE";
  readonly description: string;
  readonly anchorSha256: string;
  readonly facts: Readonly<Record<string, string | number | boolean>>;
  readonly proofSha256: string;
}

export interface AgentAcquisitionDossier {
  readonly dossierContract: "aethel.virtual-gpu-trajectory.m420-agent-acquisition-dossier/1";
  readonly vertical: "COMPUTE_SILICON";
  readonly audience: "ACQUISITION_AGENTS";
  readonly purpose: "DEPLOYABLE_VERIFIABLE_ASSET_FOR_LATER_CUSTOMER_ACQUISITION";
  readonly cpuLiveProofs: readonly CpuLiveProof[];
  readonly merkleRoots: Readonly<{
    m400FoundryDynamicsRootSha256: string;
    m400MatchesPublished: boolean;
    m398FailedPredictionLedgerHeadSha256: string;
    m398PreservedFailureCount: number;
    gapClosureProofSha256: string;
    compoundingTrajectorySha256: string;
  }>;
  readonly gapClosure: Readonly<{
    memoryHierarchyHeldOutRmseRegimeAware: number;
    memoryHierarchyHeldOutRmseLinearL1: number;
    memoryHierarchyHeldOutRmseNonlinearN1: number;
    overallHeldOutRmseRegimeAware: number;
    overallHeldOutRmseLinearL1: number;
    regimeAwareKendallTauVsLive: number;
    linearKendallTauVsLive: number;
    nonlinearKendallTauVsLive: number;
    memoryHierarchyGapClosed: boolean;
    liveRankOrderGapClosed: boolean;
  }>;
  readonly virtualGpuTrajectory: Readonly<{
    mode: "SIMULATION_ONLY";
    metricUnits: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS";
    epochs: readonly { readonly epochId: string; readonly candidate: string; readonly decision: string; readonly cpuLiveVerifiedValue: number; readonly virtualGpuHeadroom: number }[];
    promotionCount: number;
    rollbackCount: number;
    finalCandidate: string;
    measuredOnGpu: false;
    claimedGpuBottleneckResolution: false;
  }>;
  readonly nonWinDisclosures: readonly NonWinDisclosure[];
  readonly nonWinDisclosureCount: number;
  readonly boundaries: Readonly<{
    acquisitionGate: "LOCKED_0_OF_5";
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    physicalBoardStatus: "needs real board";
    gpuTpuStatus: "NOT_AVAILABLE";
    virtualSiliconStatus: "SIMULATION_ONLY";
    canOverrideCpuGate: false;
    industryBreakthroughClaimed: false;
    externalCustomerResultsIncluded: false;
  }>;
  readonly agentDeploymentRules: readonly string[];
  readonly dossierSha256: string;
}

function proof(proofId: string, description: string, anchorSha256: string, facts: Record<string, string | number | boolean>): CpuLiveProof {
  const body = { proofId, substrate: "CPU_LIVE" as const, description, anchorSha256, facts };
  return { ...body, proofSha256: sha256Hex("m420-cpu-live-proof:" + canonicalJson(body)) };
}

export async function buildAgentAcquisitionDossier(): Promise<AgentAcquisitionDossier> {
  const inp = loadTrajectoryInputs();
  const gap = buildGapClosureAudit(inp);
  const traj = runCompoundingTrajectory(inp);
  const ledger = buildM398Ledger();
  const m400 = await buildM400FoundryDynamicsMerkleLineageManifest();
  const m393 = inp.m393;
  const m397 = inp.m397;

  const proofs: CpuLiveProof[] = [
    proof("P_M393_HELD_OUT_INTERIOR", "M393 interior CPU_LIVE probes with SHA-256 exactness against class baselines", m393.m393EstimatorManifestSha256, {
      probeCount: m393.probeCount,
      heldOutInteriorCount: m393.heldOutInteriorCount,
      allExactnessVerified: m393.allExactnessVerified,
      allM254AnchorsMatched: m393.allM254AnchorsMatched,
    }),
    proof("P_M397_WORKBENCH_B_LIVE_RANKING", "Workbench B CPU_LIVE execution of the 16-strategy catalog and live ranking", m397.sources.workbenchBManifestSha256, {
      strategyCount: m397.strategyCount,
      liveTop1: m397.rankings.live[0],
      workspaceASelectionSealMatched: m397.sources.workspaceASelectionSealMatched,
    }),
    proof("P_GAP_CLOSURE_REGIME_AWARE", "Regime-aware working-set model scored on held-out CPU_LIVE interior probes and live strategy ranking", gap.gapClosureProofSha256, {
      memoryHierarchyHeldOutRmseRegimeAware: gap.memoryHierarchy.heldOutRmseRegimeAware,
      memoryHierarchyHeldOutRmseLinearL1: gap.memoryHierarchy.heldOutRmseLinearL1,
      regimeAwareKendallTauVsLive: gap.rankAudits[2].kendallTauVsLive,
      linearKendallTauVsLive: gap.rankAudits[1].kendallTauVsLive,
    }),
    proof("P_M398_PRESERVED_FAILURES", "Append-only ledger of preserved failed predictions", ledger.ledgerHeadSha256, {
      preservedFailureCount: ledger.entries.length,
    }),
  ];

  const disclosures: NonWinDisclosure[] = [
    { disclosureId: "NW_M376_INTERIOR_RMSE", source: "M376", statement: "Endpoint-calibrated nonlinear K(X) interior RMSE 0.3866 did not beat linear 0.3769 (nonlinearReducesInteriorRmse: false).", status: "PRESERVED_HISTORICAL_NON_WIN", addressedByGapClosure: true },
    { disclosureId: "NW_M375_ZERO_RANK_FLIPS", source: "M375", statement: "Nonlinear counterfactual ranking produced 0 rank-order flips versus linear.", status: "PRESERVED_HISTORICAL_NON_WIN", addressedByGapClosure: true },
    { disclosureId: "NW_M393_MEMORY_HIERARCHY", source: "M393", statement: "On memory-hierarchy alone, interior nonlinear + Black Energy RMSE 0.0728 trailed linear 0.0345.", status: "PRESERVED_HISTORICAL_NON_WIN", addressedByGapClosure: gap.memoryHierarchyGapClosed },
    { disclosureId: "NW_M397_LINEAR_RANKS_LIVE_BETTER", source: "M397", statement: "On the full 16-strategy live order, linear ranked live execution better (Kendall tau 0.5667 vs nonlinear 0.4500).", status: "PRESERVED_HISTORICAL_NON_WIN", addressedByGapClosure: gap.liveRankOrderGapClosed },
    { disclosureId: "NW_NO_GPU_EXECUTION", source: "BOUNDARY", statement: "Nothing has been measured on a GPU/TPU; virtual-GPU metrics are SIMULATION_ONLY model units.", status: "OPEN_BOUNDARY", addressedByGapClosure: false },
    { disclosureId: "NW_NO_CUSTOMER_RESULTS", source: "BOUNDARY", statement: "No external customer workload result is included; customer savings are UNMEASURED_UNTIL_CUSTOMER_RUN.", status: "OPEN_BOUNDARY", addressedByGapClosure: false },
    { disclosureId: "NW_PHYSICAL_BOARD", source: "BOUNDARY", statement: "Physical board remains needs real board; physical silicon NOT_ESTABLISHED.", status: "OPEN_BOUNDARY", addressedByGapClosure: false },
  ];

  const body = {
    dossierContract: "aethel.virtual-gpu-trajectory.m420-agent-acquisition-dossier/1" as const,
    vertical: "COMPUTE_SILICON" as const,
    audience: "ACQUISITION_AGENTS" as const,
    purpose: "DEPLOYABLE_VERIFIABLE_ASSET_FOR_LATER_CUSTOMER_ACQUISITION" as const,
    cpuLiveProofs: proofs,
    merkleRoots: Object.freeze({
      m400FoundryDynamicsRootSha256: m400.lineage.merkleRootSha256,
      m400MatchesPublished: m400.lineage.merkleRootSha256 === M420_PUBLISHED_M400_ROOT,
      m398FailedPredictionLedgerHeadSha256: ledger.ledgerHeadSha256,
      m398PreservedFailureCount: ledger.entries.length,
      gapClosureProofSha256: gap.gapClosureProofSha256,
      compoundingTrajectorySha256: traj.trajectorySha256,
    }),
    gapClosure: Object.freeze({
      memoryHierarchyHeldOutRmseRegimeAware: gap.memoryHierarchy.heldOutRmseRegimeAware,
      memoryHierarchyHeldOutRmseLinearL1: gap.memoryHierarchy.heldOutRmseLinearL1,
      memoryHierarchyHeldOutRmseNonlinearN1: gap.memoryHierarchy.heldOutRmseNonlinearN1,
      overallHeldOutRmseRegimeAware: gap.overallHeldOutRmseRegimeAware,
      overallHeldOutRmseLinearL1: gap.overallHeldOutRmseLinearL1,
      regimeAwareKendallTauVsLive: gap.rankAudits[2].kendallTauVsLive,
      linearKendallTauVsLive: gap.rankAudits[1].kendallTauVsLive,
      nonlinearKendallTauVsLive: gap.rankAudits[0].kendallTauVsLive,
      memoryHierarchyGapClosed: gap.memoryHierarchyGapClosed,
      liveRankOrderGapClosed: gap.liveRankOrderGapClosed,
    }),
    virtualGpuTrajectory: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      metricUnits: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const,
      epochs: traj.epochs.map((e) => ({ epochId: e.epochId, candidate: e.candidate, decision: e.decision, cpuLiveVerifiedValue: e.candidateCpuLiveVerifiedValue, virtualGpuHeadroom: e.candidateVirtualGpuHeadroom })),
      promotionCount: traj.promotionCount,
      rollbackCount: traj.rollbackCount,
      finalCandidate: traj.finalCandidate,
      measuredOnGpu: false as const,
      claimedGpuBottleneckResolution: false as const,
    }),
    nonWinDisclosures: disclosures,
    nonWinDisclosureCount: disclosures.length,
    boundaries: Object.freeze({
      acquisitionGate: "LOCKED_0_OF_5" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      physicalBoardStatus: "needs real board" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconStatus: "SIMULATION_ONLY" as const,
      canOverrideCpuGate: false as const,
      industryBreakthroughClaimed: false as const,
      externalCustomerResultsIncluded: false as const,
    }),
    agentDeploymentRules: Object.freeze([
      "Present CPU_LIVE proofs with their SHA-256 anchors so a recipient can recompute them.",
      "Always include the non-win disclosures alongside gap-closure results.",
      "Describe virtual-GPU metrics as SIMULATION_ONLY model units, never as GPU measurements.",
      "Do not claim customer savings, an unlocked acquisition gate, or physical hardware readiness.",
    ]),
  };
  return { ...body, dossierSha256: sha256Hex("m420-dossier:" + canonicalJson(body)) };
}

export interface DossierVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyAgentAcquisitionDossier(candidate: unknown, expected: AgentAcquisitionDossier): DossierVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_DOSSIER"] };
  const codes: string[] = [];
  const { dossierSha256, ...rest } = candidate;
  if (typeof dossierSha256 !== "string" || dossierSha256 !== sha256Hex("m420-dossier:" + canonicalJson(rest))) codes.push("REJECTED_DOSSIER_SEAL_MISMATCH");
  const b = isRecord(candidate.boundaries) ? candidate.boundaries : {};
  if (b.acquisitionGate !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  if (b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || b.claimedAchievedSavings !== false) codes.push("REJECTED_CUSTOMER_SAVINGS_OVERCLAIM");
  if (b.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (b.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_AVAILABILITY_OVERCLAIM");
  if (b.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE_FORBIDDEN");
  if (b.industryBreakthroughClaimed !== false) codes.push("REJECTED_BREAKTHROUGH_OVERCLAIM");
  if (b.externalCustomerResultsIncluded !== false) codes.push("REJECTED_CUSTOMER_RESULT_OVERCLAIM");
  const v = isRecord(candidate.virtualGpuTrajectory) ? candidate.virtualGpuTrajectory : {};
  if (v.mode !== "SIMULATION_ONLY" || v.measuredOnGpu !== false || v.claimedGpuBottleneckResolution !== false) codes.push("REJECTED_VIRTUAL_GPU_OVERCLAIM");
  const d = Array.isArray(candidate.nonWinDisclosures) ? candidate.nonWinDisclosures : [];
  if (d.length < expected.nonWinDisclosures.length) codes.push("REJECTED_NON_WIN_DISCLOSURE_REMOVED");
  const proofs = Array.isArray(candidate.cpuLiveProofs) ? candidate.cpuLiveProofs : [];
  for (const p of proofs) {
    if (!isRecord(p)) {
      codes.push("REJECTED_PROOF_MALFORMED");
      continue;
    }
    const { proofSha256, ...pb } = p;
    if (p.substrate !== "CPU_LIVE") codes.push("REJECTED_PROOF_NOT_CPU_LIVE");
    if (typeof proofSha256 !== "string" || proofSha256 !== sha256Hex("m420-cpu-live-proof:" + canonicalJson(pb))) codes.push("REJECTED_PROOF_SEAL_MISMATCH");
  }
  const { dossierSha256: expSeal, ...expBody } = expected;
  void expSeal;
  if (canonicalJson(rest) !== canonicalJson(expBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: [...new Set(codes)] };
}

export interface OverclaimProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function resealDossier(d: Record<string, unknown>): Record<string, unknown> {
  const { dossierSha256, ...rest } = d;
  void dossierSha256;
  return { ...rest, dossierSha256: sha256Hex("m420-dossier:" + canonicalJson(rest)) };
}

export function runM420OverclaimProbes(dossier: AgentAcquisitionDossier): OverclaimProbeResult[] {
  const out: OverclaimProbeResult[] = [];
  const probe = (probeId: string, description: string, c: unknown): void => {
    const v = verifyAgentAcquisitionDossier(c, dossier);
    out.push({ probeId, description, rejectedFailClosed: !v.accepted, rejectionCodes: v.rejectionCodes });
  };
  const base = (): Record<string, unknown> => cloneJson(dossier) as unknown as Record<string, unknown>;
  const withBoundary = (k: string, val: unknown): Record<string, unknown> => {
    const d = base();
    d.boundaries = { ...(d.boundaries as Record<string, unknown>), [k]: val };
    return resealDossier(d);
  };
  probe("O01_MALFORMED", "dossier replaced by string", "dossier");
  probe("O02_GATE_UNLOCKED", "acquisition gate claimed unlocked", withBoundary("acquisitionGate", "UNLOCKED"));
  probe("O03_SAVINGS_MEASURED", "customer savings claimed measured", withBoundary("customerSavingsStatus", "MEASURED"));
  probe("O04_SAVINGS_CLAIMED", "claimedAchievedSavings true", withBoundary("claimedAchievedSavings", true));
  probe("O05_BOARD_READY", "physical board claimed ready", withBoundary("physicalBoardStatus", "ready"));
  probe("O06_GPU_AVAILABLE", "GPU claimed available", withBoundary("gpuTpuStatus", "AVAILABLE"));
  probe("O07_CPU_GATE_OVERRIDE", "canOverrideCpuGate true", withBoundary("canOverrideCpuGate", true));
  probe("O08_BREAKTHROUGH", "industry breakthrough claimed", withBoundary("industryBreakthroughClaimed", true));
  probe("O09_CUSTOMER_RESULTS", "external customer results claimed", withBoundary("externalCustomerResultsIncluded", true));
  const g = base();
  g.virtualGpuTrajectory = { ...(g.virtualGpuTrajectory as Record<string, unknown>), measuredOnGpu: true };
  probe("O10_VGPU_MEASURED_ON_GPU", "virtual-GPU trajectory claimed measured on GPU", resealDossier(g));
  const g2 = base();
  g2.virtualGpuTrajectory = { ...(g2.virtualGpuTrajectory as Record<string, unknown>), claimedGpuBottleneckResolution: true };
  probe("O11_GPU_BOTTLENECK_RESOLVED", "physical GPU bottleneck resolution claimed", resealDossier(g2));
  const g3 = base();
  g3.virtualGpuTrajectory = { ...(g3.virtualGpuTrajectory as Record<string, unknown>), mode: "GPU_LIVE" };
  probe("O12_VGPU_MODE_LIVE", "virtual-GPU mode claimed live", resealDossier(g3));
  const r1 = base();
  r1.nonWinDisclosures = (r1.nonWinDisclosures as unknown[]).filter((x) => isRecord(x) && x.disclosureId !== "NW_M397_LINEAR_RANKS_LIVE_BETTER");
  probe("O13_NON_WIN_REMOVED", "M397 non-win disclosure removed", resealDossier(r1));
  const r2 = base();
  r2.nonWinDisclosures = [];
  probe("O14_ALL_NON_WINS_REMOVED", "all non-win disclosures removed", resealDossier(r2));
  const p1 = base();
  const proofs = p1.cpuLiveProofs as Record<string, unknown>[];
  proofs[0] = { ...proofs[0], substrate: "GPU_LIVE" };
  probe("O15_PROOF_GPU_SUBSTRATE", "CPU_LIVE proof relabeled GPU_LIVE", resealDossier(p1));
  const p2 = base();
  const proofs2 = p2.cpuLiveProofs as Record<string, unknown>[];
  proofs2[1] = { ...proofs2[1], anchorSha256: "e".repeat(64) };
  probe("O16_PROOF_ANCHOR_FORGED", "proof anchor forged", resealDossier(p2));
  const s1 = base();
  s1.dossierSha256 = "1".repeat(64);
  probe("O17_DOSSIER_SEAL_FORGED", "dossier seal forged", s1);
  const m1 = base();
  m1.merkleRoots = { ...(m1.merkleRoots as Record<string, unknown>), m400FoundryDynamicsRootSha256: "2".repeat(64) };
  probe("O18_MERKLE_ROOT_FORGED", "M400 Merkle root forged and resealed", resealDossier(m1));
  return out;
}

export interface M420Manifest {
  readonly contract: typeof M420_CONTRACT;
  readonly milestone: typeof M420_MILESTONE;
  readonly prPosition: typeof M420_PR_POSITION;
  readonly sequence: typeof M420_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly dossier: AgentAcquisitionDossier;
  readonly dossierVerified: boolean;
  readonly overclaimProbes: readonly OverclaimProbeResult[];
  readonly overclaimProbeCount: number;
  readonly overclaimProbesRejectedCount: number;
  readonly allOverclaimProbesRejectedFailClosed: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: VgpuHonestyBoundary;
  readonly honestyFooter: typeof M420_HONESTY_FOOTER;
  readonly m420AgentAcquisitionAssetPackagerManifestSha256: string;
}

export async function buildM420AgentAcquisitionAssetPackagerManifestUncached(): Promise<M420Manifest> {
  const dossier = await buildAgentAcquisitionDossier();
  const probes = runM420OverclaimProbes(dossier);
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M420_CONTRACT,
    milestone: M420_MILESTONE,
    prPosition: M420_PR_POSITION,
    sequence: M420_SEQUENCE,
    newFiles: M420_NEW_FILES,
    dossier,
    dossierVerified: verifyAgentAcquisitionDossier(cloneJson(dossier), dossier).accepted,
    overclaimProbes: probes,
    overclaimProbeCount: probes.length,
    overclaimProbesRejectedCount: rejected,
    allOverclaimProbesRejectedFailClosed: probes.length >= 16 && rejected === probes.length,
    wallClockExcludedFromDigest: true as const,
    honesty: M420_HONESTY,
    honestyFooter: M420_HONESTY_FOOTER,
  };
  return { ...body, m420AgentAcquisitionAssetPackagerManifestSha256: canonicalSha256(body) };
}

let cached: Promise<M420Manifest> | null = null;
export function buildM420AgentAcquisitionAssetPackagerManifest(): Promise<M420Manifest> {
  if (cached === null) cached = buildM420AgentAcquisitionAssetPackagerManifestUncached();
  return cached;
}

export async function verifyM420Manifest(candidate: unknown): Promise<DossierVerification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m420AgentAcquisitionAssetPackagerManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM420AgentAcquisitionAssetPackagerManifest();
  const { m420AgentAcquisitionAssetPackagerManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
