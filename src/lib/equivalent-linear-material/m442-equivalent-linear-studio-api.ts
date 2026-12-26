/**
 * M442: Read-Only Equivalent-Linear Material Studio API payload.
 *
 * Equivalent-Linear & Tangent-Modulus Virtual Material Engine, Pass 3, PR 5 of 5 (M428-M447).
 * Purely additive and self-contained against origin/main.
 *
 * Builds the calm Studio payload for GET /api/v1/orchestrator/equivalent-linear-material:
 *   - piecewise-linear yield knees and secant effective modulus E_eff(X) per M254 class
 *   - 3-way held-out CPU_LIVE scoreboard (equivalent-linear vs pure linear vs global nonlinear)
 *   - tangent-accelerated self() T_0 -> T_5 with promotion / rollback decisions
 *   - SHA-256 Merkle root over M254, M380, M400, model, 3-way benchmark and tangent epochs
 *   - explicit honesty boundaries
 * Unknown or duplicate query parameters are rejected fail-closed. Read-only; no writes.
 */
import { buildM400FoundryDynamicsMerkleLineageManifest } from "../nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";
import { createHash } from "node:crypto";
import { runM393InteriorEstimator, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { runM397RankComparator, type M397ComparatorManifest } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

export const EL_SEQUENCE = "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine" as const;
export const EL_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export interface EquivalentLinearHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly equivalentLinearMaterialMode: "SIMULATION_ONLY";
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

export const EL_HONESTY: EquivalentLinearHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  equivalentLinearMaterialMode: "SIMULATION_ONLY" as const,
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

export const EL_CLASS_IDS = Object.freeze(["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const);
export type ElClassId = (typeof EL_CLASS_IDS)[number];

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

// ---------------------------------------------------------------------------
// Piecewise-linear (equivalent-linear) coordinate regimes
// ---------------------------------------------------------------------------

export type PiecewiseMode = "PWL_CONTROL" | "PWL_LOG_COST" | "PWL_LOG_LOG" | "PWL_LOG_CONTROL";
export const PIECEWISE_MODES: readonly PiecewiseMode[] = Object.freeze(["PWL_CONTROL", "PWL_LOG_COST", "PWL_LOG_LOG", "PWL_LOG_CONTROL"] as const);

export function modeUsesLogControl(mode: PiecewiseMode): boolean {
  return mode === "PWL_LOG_LOG" || mode === "PWL_LOG_CONTROL";
}
export function modeUsesLogCost(mode: PiecewiseMode): boolean {
  return mode === "PWL_LOG_LOG" || mode === "PWL_LOG_COST";
}

export interface CurvePoint {
  readonly x: number;
  readonly y: number;
}

/** Continuous piecewise-linear interpolation between CPU_LIVE training knots in the mode's coordinates. */
export function piecewiseInterpolate(points: readonly CurvePoint[], x: number, mode: PiecewiseMode): number {
  const lx = modeUsesLogControl(mode);
  const ly = modeUsesLogCost(mode);
  const tx = (v: number): number => (lx ? Math.log(v) : v);
  const ty = (v: number): number => (ly ? Math.log(v) : v);
  const p = points.map((q) => ({ x: tx(q.x), y: ty(q.y) })).sort((u, v) => u.x - v.x);
  if (p.length < 2) throw new Error("EL: piecewise curve needs at least two training knots");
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

export interface PiecewiseSegment {
  readonly index: number;
  readonly controlFrom: number;
  readonly controlTo: number;
  readonly costRatioFrom: number;
  readonly costRatioTo: number;
  /** Secant slope in the mode's transformed coordinates (the equivalent-linear slope of this regime). */
  readonly transformedSecantSlope: number;
  /** Secant slope dy/dx in original control units, evaluated at the segment midpoint control. */
  readonly midpointTangentModulus: number;
}

export interface YieldKnee {
  readonly status: "YIELD_KNEE_DETECTED" | "NO_DISTINCT_YIELD_KNEE";
  readonly control: number | null;
  readonly costRatio: number | null;
  readonly maxAbsSlopeChange: number;
  readonly detectionThreshold: number;
  readonly slopeChanges: readonly number[];
}

export interface SecantModulusPoint {
  readonly control: number;
  readonly liveCostRatio: number;
  /** Effective (secant) modulus from the class baseline state: E_eff(x) = (y(x) - y_b) / (x - x_b). */
  readonly secantEffectiveModulus: number;
}

export const YIELD_KNEE_THRESHOLD = 1e-3 as const;

export interface ClassEquivalentLinearModel {
  readonly classId: string;
  readonly selectedMode: PiecewiseMode;
  readonly selectionRule: "LEAVE_ONE_TRAINING_INTERIOR_PROBE_OUT";
  readonly leaveOneOutRmseByMode: Readonly<Record<PiecewiseMode, number | null>>;
  readonly trainingKnots: readonly CurvePoint[];
  readonly trainingKnotCount: number;
  readonly baselineControl: number;
  readonly baselineCostRatio: number;
  readonly baselineUnits: number;
  readonly segments: readonly PiecewiseSegment[];
  readonly yieldKnee: YieldKnee;
  readonly secantModulusByTrainingKnot: readonly SecantModulusPoint[];
  readonly secantModulusMin: number;
  readonly secantModulusMax: number;
  readonly heldOutCount: number;
  readonly heldOutRmseEquivalentLinear: number;
  readonly heldOutRmsePlainPiecewiseControl: number;
  readonly heldOutRmsePureLinearL1: number;
  readonly heldOutRmseGlobalNonlinearN1: number;
  readonly equivalentLinearBeatsPureLinear: boolean;
  readonly equivalentLinearBeatsGlobalNonlinear: boolean;
  readonly promotedOverBoth: boolean;
  readonly plainPiecewiseLosesToGlobalNonlinear: boolean;
  readonly modelSha256: string;
}

export interface EquivalentLinearModel {
  readonly classes: readonly ClassEquivalentLinearModel[];
  readonly heldOutCount: number;
  readonly heldOutRmseEquivalentLinear: number;
  readonly heldOutRmsePlainPiecewiseControl: number;
  readonly heldOutRmsePureLinearL1: number;
  readonly heldOutRmseGlobalNonlinearN1: number;
  readonly overallBeatsPureLinear: boolean;
  readonly overallBeatsGlobalNonlinear: boolean;
  readonly promotedClassCount: number;
  readonly heldOutUsedInFitting: false;
  readonly heldOutUsedInModeSelection: false;
  readonly totalBaselineUnits: number;
  readonly m393EstimatorManifestSha256: string;
  readonly predictCostRatio: (classId: string, control: number) => number;
  readonly tangentModulusAt: (classId: string, control: number) => TangentEvaluation;
  readonly modelSha256: string;
}

export interface TangentEvaluation {
  readonly classId: string;
  readonly control: number;
  readonly predictedCostRatio: number;
  /** Local tangent modulus J = dy/dx in original control units at the operating control. */
  readonly tangentModulus: number;
  readonly segmentIndex: number;
  readonly linearizationRadiusFrom: number;
  readonly linearizationRadiusTo: number;
}

function segmentIndexFor(knots: readonly CurvePoint[], x: number): number {
  const p = [...knots].sort((a, b) => a.x - b.x);
  if (x >= p[p.length - 1].x) return p.length - 2;
  if (x <= p[0].x) return 0;
  for (let k = 0; k < p.length - 1; k++) if (x >= p[k].x && x <= p[k + 1].x) return k;
  return 0;
}

/** Equivalent-linear piecewise model per M254 class, fitted and mode-selected on ENDPOINT + TRAIN probes only. */
export function buildEquivalentLinearModel(m393: M393EstimatorManifest): EquivalentLinearModel {
  const classes: ClassEquivalentLinearModel[] = [];
  const knotMap = new Map<string, { mode: PiecewiseMode; pts: CurvePoint[] }>();
  for (const classId of EL_CLASS_IDS) {
    const rows = m393.probes.filter((p) => p.classId === classId);
    const train = rows.filter((p) => p.split !== "HELD_OUT");
    const interiorTrain = train.filter((p) => p.role === "INTERIOR_PROBE");
    const heldOut = rows.filter((p) => p.split === "HELD_OUT");
    const baseline = rows.find((p) => p.role === "BASELINE");
    if (baseline === undefined) throw new Error("EL: baseline missing for " + classId);
    const loo: Record<PiecewiseMode, number | null> = { PWL_CONTROL: null, PWL_LOG_COST: null, PWL_LOG_LOG: null, PWL_LOG_CONTROL: null };
    for (const mode of PIECEWISE_MODES) {
      if (modeUsesLogControl(mode) && train.some((p) => p.control <= 0)) continue;
      if (modeUsesLogCost(mode) && train.some((p) => p.liveCostRatio <= 0)) continue;
      const errs = interiorTrain.map((h) => {
        const pts = train.filter((p) => p !== h).map((p) => ({ x: p.control, y: p.liveCostRatio }));
        return h.liveCostRatio - piecewiseInterpolate(pts, h.control, mode);
      });
      loo[mode] = round12(rmseOf(errs));
    }
    let best: PiecewiseMode = "PWL_CONTROL";
    for (const mode of PIECEWISE_MODES) {
      const v = loo[mode];
      const b = loo[best];
      if (v !== null && (b === null || v < b - 1e-12)) best = mode;
    }
    const pts: CurvePoint[] = train.map((p) => ({ x: p.control, y: p.liveCostRatio })).sort((a, b) => a.x - b.x);
    knotMap.set(classId, { mode: best, pts });
    const lx = modeUsesLogControl(best);
    const ly = modeUsesLogCost(best);
    const tx = (v: number): number => (lx ? Math.log(v) : v);
    const ty = (v: number): number => (ly ? Math.log(v) : v);
    const segments: PiecewiseSegment[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const slope = (ty(b.y) - ty(a.y)) / (tx(b.x) - tx(a.x));
      const mid = lx ? Math.sqrt(a.x * b.x) : (a.x + b.x) / 2;
      const yMid = piecewiseInterpolate(pts, mid, best);
      let tangent = slope;
      if (ly) tangent *= yMid;
      if (lx) tangent /= mid;
      segments.push({
        index: i,
        controlFrom: a.x,
        controlTo: b.x,
        costRatioFrom: round12(a.y),
        costRatioTo: round12(b.y),
        transformedSecantSlope: round12(slope),
        midpointTangentModulus: round12(tangent),
      });
    }
    const slopeChanges: number[] = [];
    for (let i = 0; i < segments.length - 1; i++) slopeChanges.push(round12(Math.abs(segments[i + 1].transformedSecantSlope - segments[i].transformedSecantSlope)));
    let kneeIdx = -1;
    for (let i = 0; i < slopeChanges.length; i++) if (kneeIdx < 0 || slopeChanges[i] > slopeChanges[kneeIdx]) kneeIdx = i;
    const maxChange = kneeIdx < 0 ? 0 : slopeChanges[kneeIdx];
    const detected = kneeIdx >= 0 && maxChange >= YIELD_KNEE_THRESHOLD;
    const yieldKnee: YieldKnee = {
      status: detected ? "YIELD_KNEE_DETECTED" : "NO_DISTINCT_YIELD_KNEE",
      control: detected ? pts[kneeIdx + 1].x : null,
      costRatio: detected ? round12(pts[kneeIdx + 1].y) : null,
      maxAbsSlopeChange: maxChange,
      detectionThreshold: YIELD_KNEE_THRESHOLD,
      slopeChanges,
    };
    const secants: SecantModulusPoint[] = pts
      .filter((p) => p.x !== baseline.control)
      .map((p) => ({ control: p.x, liveCostRatio: round12(p.y), secantEffectiveModulus: round12((p.y - baseline.liveCostRatio) / (p.x - baseline.control)) }));
    const secVals = secants.map((s) => s.secantEffectiveModulus);
    const held = (f: (p: (typeof heldOut)[number]) => number): number => round12(rmseOf(heldOut.map((p) => p.liveCostRatio - f(p))));
    const rEq = held((p) => piecewiseInterpolate(pts, p.control, best));
    const rPlain = held((p) => piecewiseInterpolate(pts, p.control, "PWL_CONTROL"));
    const rLin = held((p) => p.predictions.L1_TRAIN_SPLIT_LINEAR);
    const rN1 = held((p) => p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY);
    const body = {
      classId,
      selectedMode: best,
      selectionRule: "LEAVE_ONE_TRAINING_INTERIOR_PROBE_OUT" as const,
      leaveOneOutRmseByMode: Object.freeze({ ...loo }),
      trainingKnots: pts.map((p) => ({ x: p.x, y: round12(p.y) })),
      trainingKnotCount: pts.length,
      baselineControl: baseline.control,
      baselineCostRatio: round12(baseline.liveCostRatio),
      baselineUnits: baseline.deterministicBaselineUnits,
      segments,
      yieldKnee,
      secantModulusByTrainingKnot: secants,
      secantModulusMin: secVals.length === 0 ? 0 : Math.min(...secVals),
      secantModulusMax: secVals.length === 0 ? 0 : Math.max(...secVals),
      heldOutCount: heldOut.length,
      heldOutRmseEquivalentLinear: rEq,
      heldOutRmsePlainPiecewiseControl: rPlain,
      heldOutRmsePureLinearL1: rLin,
      heldOutRmseGlobalNonlinearN1: rN1,
      equivalentLinearBeatsPureLinear: rEq < rLin,
      equivalentLinearBeatsGlobalNonlinear: rEq < rN1,
      promotedOverBoth: rEq < rLin && rEq < rN1,
      plainPiecewiseLosesToGlobalNonlinear: rPlain >= rN1,
    };
    classes.push({ ...body, modelSha256: sha256Hex("el-class-model:" + canonicalJson(body)) });
  }
  const heldAll = m393.probes.filter((p) => p.split === "HELD_OUT");
  const predict = (classId: string, control: number): number => {
    const c = knotMap.get(classId);
    if (c === undefined) throw new Error("EL: unknown class " + classId);
    return piecewiseInterpolate(c.pts, control, c.mode);
  };
  const tangentModulusAt = (classId: string, control: number): TangentEvaluation => {
    const c = knotMap.get(classId);
    if (c === undefined) throw new Error("EL: unknown class " + classId);
    const idx = segmentIndexFor(c.pts, control);
    const a = c.pts[idx];
    const b = c.pts[idx + 1];
    const lx = modeUsesLogControl(c.mode);
    const ly = modeUsesLogCost(c.mode);
    const tx = (v: number): number => (lx ? Math.log(v) : v);
    const ty = (v: number): number => (ly ? Math.log(v) : v);
    const slope = (ty(b.y) - ty(a.y)) / (tx(b.x) - tx(a.x));
    const y0 = piecewiseInterpolate(c.pts, control, c.mode);
    let tangent = slope;
    if (ly) tangent *= y0;
    if (lx) tangent /= control;
    return {
      classId,
      control,
      predictedCostRatio: round12(y0),
      tangentModulus: round12(tangent),
      segmentIndex: idx,
      linearizationRadiusFrom: a.x,
      linearizationRadiusTo: b.x,
    };
  };
  const all = (f: (p: (typeof heldAll)[number]) => number): number => round12(rmseOf(heldAll.map((p) => p.liveCostRatio - f(p))));
  const eq = all((p) => predict(p.classId, p.control));
  const plain = all((p) => {
    const c = knotMap.get(p.classId);
    if (c === undefined) throw new Error("EL: unknown class " + p.classId);
    return piecewiseInterpolate(c.pts, p.control, "PWL_CONTROL");
  });
  const lin = all((p) => p.predictions.L1_TRAIN_SPLIT_LINEAR);
  const n1 = all((p) => p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY);
  const body = {
    classes,
    heldOutCount: heldAll.length,
    heldOutRmseEquivalentLinear: eq,
    heldOutRmsePlainPiecewiseControl: plain,
    heldOutRmsePureLinearL1: lin,
    heldOutRmseGlobalNonlinearN1: n1,
    overallBeatsPureLinear: eq < lin,
    overallBeatsGlobalNonlinear: eq < n1,
    promotedClassCount: classes.filter((c) => c.promotedOverBoth).length,
    heldOutUsedInFitting: false as const,
    heldOutUsedInModeSelection: false as const,
    totalBaselineUnits: classes.reduce((s, c) => s + c.baselineUnits, 0),
    m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
  };
  return { ...body, predictCostRatio: predict, tangentModulusAt, modelSha256: sha256Hex("el-equivalent-linear-model:" + canonicalJson(body)) };
}

// ---------------------------------------------------------------------------
// Strategy scoring and ranking
// ---------------------------------------------------------------------------

export function strategyControls(s: StrategySpec): readonly number[] {
  return [s.matrixTile, s.memoryBlockedFraction, s.interconnectChunks, s.llmSegment];
}

export function equivalentLinearStrategyValue(model: EquivalentLinearModel, s: StrategySpec): number {
  const controls = strategyControls(s);
  const cost = EL_CLASS_IDS.reduce((acc, c, i) => {
    const cls = model.classes.find((k) => k.classId === c);
    if (cls === undefined) throw new Error("EL: class missing " + c);
    return acc + cls.baselineUnits * model.predictCostRatio(c, controls[i]);
  }, 0);
  return round12(model.totalBaselineUnits / cost);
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

export interface ElInputs {
  readonly m393: M393EstimatorManifest;
  readonly m397: M397ComparatorManifest;
  readonly model: EquivalentLinearModel;
}

let cachedInputs: ElInputs | null = null;
/** CPU_LIVE evidence is deterministic; memoized so repeated manifest builds stay fast. */
export function loadElInputs(): ElInputs {
  if (cachedInputs === null) {
    const m393 = runM393InteriorEstimator();
    const m397 = runM397RankComparator();
    cachedInputs = { m393, m397, model: buildEquivalentLinearModel(m393) };
  }
  return cachedInputs;
}

export interface RankAudit {
  readonly predictor: string;
  readonly order: readonly string[];
  readonly kendallTauVsLive: number;
  readonly inversionsVsLive: number;
  readonly top3: readonly string[];
  readonly top3CpuLiveVerifiedValue: number;
}

export interface ThreeWayScoreboard {
  readonly heldOutCount: number;
  readonly overall: Readonly<{ equivalentLinear: number; plainPiecewiseControl: number; pureLinearL1: number; globalNonlinearN1: number }>;
  readonly byClass: readonly Readonly<{
    classId: string;
    selectedMode: PiecewiseMode;
    equivalentLinear: number;
    plainPiecewiseControl: number;
    pureLinearL1: number;
    globalNonlinearN1: number;
    promotedOverBoth: boolean;
    plainPiecewiseLosesToGlobalNonlinear: boolean;
  }>[];
  readonly equivalentLinearBeatsPureLinear: boolean;
  readonly equivalentLinearBeatsGlobalNonlinear: boolean;
  readonly promotedOverBoth: boolean;
  readonly relativeReductionVsPureLinear: number;
  readonly relativeReductionVsGlobalNonlinear: number;
  readonly strategyRanking: readonly RankAudit[];
  readonly equivalentLinearRanksLiveBetterThanPureLinear: boolean;
  readonly m397VerdictPreserved: string;
  readonly catalogOverlapDisclosure: string;
  readonly scoreboardSha256: string;
}

export const CATALOG_OVERLAP_DISCLOSURE =
  "Strategy controls in the M395 catalog partly coincide with M393 probe controls (training and held-out); the live ranking comparison is CPU_LIVE verified but is not a strictly held-out strategy benchmark." as const;

export function auditOrder(predictor: string, order: readonly string[], m397: M397ComparatorManifest): RankAudit {
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const liveRank = new Map(m397.rows.map((r) => [r.strategyId, r.liveRank]));
  const liveScore = new Map(m397.rows.map((r) => [r.strategyId, -r.liveRank]));
  const liveValue = new Map(m397.rows.map((r) => [r.strategyId, r.liveValue]));
  const score = new Map(order.map((id, i) => [id, -i]));
  return {
    predictor,
    order: [...order],
    kendallTauVsLive: kendallTau(ids, score, liveScore),
    inversionsVsLive: inversionsVsLive(order, liveRank),
    top3: order.slice(0, 3),
    top3CpuLiveVerifiedValue: round12(order.slice(0, 3).reduce((s, id) => s + (liveValue.get(id) ?? 0), 0) / 3),
  };
}

export function buildThreeWayScoreboard(inp: ElInputs): ThreeWayScoreboard {
  const { m397, model } = inp;
  const eqScore = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, equivalentLinearStrategyValue(model, s)]));
  const ranking = [
    auditOrder("M397_NONLINEAR_PRE_EXECUTION", m397.rankings.nonlinearPredicted, m397),
    auditOrder("M397_LINEAR_PRE_EXECUTION", m397.rankings.linearPredicted, m397),
    auditOrder("EQUIVALENT_LINEAR_SECANT_SCORED", orderByScore(eqScore), m397),
  ];
  const body = {
    heldOutCount: model.heldOutCount,
    overall: {
      equivalentLinear: model.heldOutRmseEquivalentLinear,
      plainPiecewiseControl: model.heldOutRmsePlainPiecewiseControl,
      pureLinearL1: model.heldOutRmsePureLinearL1,
      globalNonlinearN1: model.heldOutRmseGlobalNonlinearN1,
    },
    byClass: model.classes.map((c) => ({
      classId: c.classId,
      selectedMode: c.selectedMode,
      equivalentLinear: c.heldOutRmseEquivalentLinear,
      plainPiecewiseControl: c.heldOutRmsePlainPiecewiseControl,
      pureLinearL1: c.heldOutRmsePureLinearL1,
      globalNonlinearN1: c.heldOutRmseGlobalNonlinearN1,
      promotedOverBoth: c.promotedOverBoth,
      plainPiecewiseLosesToGlobalNonlinear: c.plainPiecewiseLosesToGlobalNonlinear,
    })),
    equivalentLinearBeatsPureLinear: model.overallBeatsPureLinear,
    equivalentLinearBeatsGlobalNonlinear: model.overallBeatsGlobalNonlinear,
    promotedOverBoth: model.overallBeatsPureLinear && model.overallBeatsGlobalNonlinear,
    relativeReductionVsPureLinear: round12(1 - model.heldOutRmseEquivalentLinear / model.heldOutRmsePureLinearL1),
    relativeReductionVsGlobalNonlinear: round12(1 - model.heldOutRmseEquivalentLinear / model.heldOutRmseGlobalNonlinearN1),
    strategyRanking: ranking,
    equivalentLinearRanksLiveBetterThanPureLinear: ranking[2].kendallTauVsLive > ranking[1].kendallTauVsLive,
    m397VerdictPreserved: m397.comparison.verdict,
    catalogOverlapDisclosure: CATALOG_OVERLAP_DISCLOSURE,
  };
  return { ...body, scoreboardSha256: sha256Hex("el-three-way-scoreboard:" + canonicalJson(body)) };
}

// ---------------------------------------------------------------------------
// Tangent-accelerated recursive self() T_0 -> T_5
// ---------------------------------------------------------------------------

export type TangentEpochId = "T_0" | "T_1" | "T_2" | "T_3" | "T_4" | "T_5";
export type TangentCandidate =
  | "NONLINEAR_WORKSPACE_A_INCUMBENT"
  | "PURE_LINEAR_PRE_EXECUTION_REFERENCE"
  | "EQUIVALENT_LINEAR_SECANT_SCORED"
  | "UNCONSTRAINED_TANGENT_LINEARIZATION"
  | "RADIUS_CONSTRAINED_TANGENT_WITH_SECANT_FALLBACK"
  | "TANGENT_STEP_PROPOSAL_DISTANCE_ORDER";
export type TangentEpochDecision =
  | "BASELINE_INCUMBENT"
  | "PROMOTED_VERIFIED_JOINT_GAIN"
  | "ROLLED_BACK_REGRESSION"
  | "ROLLED_BACK_NO_STRICT_JOINT_GAIN";

export interface TangentStepProposal {
  readonly anchorStrategyId: string;
  readonly anchorControls: readonly number[];
  readonly perClass: readonly Readonly<{
    classId: string;
    anchorControl: number;
    tangentModulus: number;
    linearizationRadiusFrom: number;
    linearizationRadiusTo: number;
    descentDirection: "INCREASE_CONTROL" | "DECREASE_CONTROL" | "FLAT";
    proposedControl: number;
  }>[];
  readonly nearestCatalogStrategyId: string;
  readonly proposalSha256: string;
}

export interface TangentEpochRecord {
  readonly epochId: TangentEpochId;
  readonly candidate: TangentCandidate;
  readonly description: string;
  readonly generationMethod: "INCUMBENT" | "REFERENCE" | "SECANT_EFFECTIVE_MODULUS_SCORE" | "LOCAL_TANGENT_MODULUS" | "LOCAL_TANGENT_MODULUS_RADIUS_CONSTRAINED" | "TANGENT_STEP_PROPOSAL";
  readonly anchorStrategyId: string | null;
  readonly candidateOrder: readonly string[];
  readonly candidateTopK: readonly string[];
  readonly candidateCpuLiveVerifiedValue: number;
  readonly candidateKendallTauVsLive: number;
  readonly incumbentBefore: TangentCandidate;
  readonly incumbentCpuLiveVerifiedValueBefore: number;
  readonly incumbentKendallTauVsLiveBefore: number;
  readonly incumbentAfter: TangentCandidate;
  readonly incumbentCpuLiveVerifiedValueAfter: number;
  readonly incumbentKendallTauVsLiveAfter: number;
  readonly decision: TangentEpochDecision;
  readonly cpuLiveVerified: true;
  readonly epochSha256: string;
}

export interface TangentTrajectory {
  readonly epochs: readonly TangentEpochRecord[];
  readonly tangentStepProposal: TangentStepProposal;
  readonly promotionCount: number;
  readonly rollbackCount: number;
  readonly regressionRollbackCount: number;
  readonly promotedCandidates: readonly TangentCandidate[];
  readonly rolledBackCandidates: readonly TangentCandidate[];
  readonly finalCandidate: TangentCandidate;
  readonly finalOrder: readonly string[];
  readonly finalTopK: readonly string[];
  readonly initialCpuLiveVerifiedValue: number;
  readonly finalCpuLiveVerifiedValue: number;
  readonly initialKendallTauVsLive: number;
  readonly finalKendallTauVsLive: number;
  readonly liveBestTopKCpuLiveVerifiedValue: number;
  readonly finalReachesLiveBestTopK: boolean;
  readonly strictRollbackOnNonImprovement: true;
  readonly noExternalCeilingAssumed: true;
  readonly trajectorySha256: string;
}

export const EL_TOP_K = 3 as const;
const COST_FLOOR = 1e-6;

function classBaselineUnits(model: EquivalentLinearModel, classId: string): number {
  const c = model.classes.find((k) => k.classId === classId);
  if (c === undefined) throw new Error("EL: class missing " + classId);
  return c.baselineUnits;
}

/** Unconstrained first-order tangent linearization of cost around the anchor strategy controls. */
export function unconstrainedTangentOrder(model: EquivalentLinearModel, anchor: StrategySpec): string[] {
  const a = strategyControls(anchor);
  const score = new Map<string, number>();
  for (const s of STRATEGY_CATALOG) {
    const controls = strategyControls(s);
    let cost = 0;
    EL_CLASS_IDS.forEach((c, i) => {
      const t = model.tangentModulusAt(c, a[i]);
      const yhat = Math.max(COST_FLOOR, t.predictedCostRatio + t.tangentModulus * (controls[i] - a[i]));
      cost += classBaselineUnits(model, c) * yhat;
    });
    score.set(s.strategyId, model.totalBaselineUnits / cost);
  }
  return orderByScore(score);
}

/** Tangent prediction only inside the linearization radius (anchor segment); secant equivalent-linear outside. */
export function radiusConstrainedTangentOrder(model: EquivalentLinearModel, anchor: StrategySpec): string[] {
  const a = strategyControls(anchor);
  const score = new Map<string, number>();
  for (const s of STRATEGY_CATALOG) {
    const controls = strategyControls(s);
    let cost = 0;
    EL_CLASS_IDS.forEach((c, i) => {
      const t = model.tangentModulusAt(c, a[i]);
      const inside = controls[i] >= t.linearizationRadiusFrom - 1e-12 && controls[i] <= t.linearizationRadiusTo + 1e-12;
      const yhat = inside ? Math.max(COST_FLOOR, t.predictedCostRatio + t.tangentModulus * (controls[i] - a[i])) : model.predictCostRatio(c, controls[i]);
      cost += classBaselineUnits(model, c) * yhat;
    });
    score.set(s.strategyId, model.totalBaselineUnits / cost);
  }
  return orderByScore(score);
}

export function tangentStepProposal(model: EquivalentLinearModel, anchor: StrategySpec): TangentStepProposal {
  const a = strategyControls(anchor);
  const perClass = EL_CLASS_IDS.map((c, i) => {
    const t = model.tangentModulusAt(c, a[i]);
    const dir: "INCREASE_CONTROL" | "DECREASE_CONTROL" | "FLAT" = t.tangentModulus < 0 ? "INCREASE_CONTROL" : t.tangentModulus > 0 ? "DECREASE_CONTROL" : "FLAT";
    const proposed = dir === "INCREASE_CONTROL" ? t.linearizationRadiusTo : dir === "DECREASE_CONTROL" ? t.linearizationRadiusFrom : a[i];
    return {
      classId: c as string,
      anchorControl: a[i],
      tangentModulus: t.tangentModulus,
      linearizationRadiusFrom: t.linearizationRadiusFrom,
      linearizationRadiusTo: t.linearizationRadiusTo,
      descentDirection: dir,
      proposedControl: proposed,
    };
  });
  const spans = EL_CLASS_IDS.map((c) => {
    const cls = model.classes.find((k) => k.classId === c);
    if (cls === undefined) throw new Error("EL: class missing " + c);
    const xs = cls.trainingKnots.map((k) => k.x);
    return Math.max(...xs) - Math.min(...xs);
  });
  const dist = (s: StrategySpec): number => {
    const controls = strategyControls(s);
    return EL_CLASS_IDS.reduce((acc, _c, i) => acc + ((controls[i] - perClass[i].proposedControl) / spans[i]) ** 2, 0);
  };
  const nearest = [...STRATEGY_CATALOG].sort((x, y) => {
    const d = dist(x) - dist(y);
    if (Math.abs(d) > 1e-15) return d;
    return x.strategyId < y.strategyId ? -1 : 1;
  })[0];
  const body = {
    anchorStrategyId: anchor.strategyId,
    anchorControls: [...a],
    perClass,
    nearestCatalogStrategyId: nearest.strategyId,
  };
  return { ...body, proposalSha256: sha256Hex("el-tangent-step-proposal:" + canonicalJson(body)) };
}

export function tangentStepDistanceOrder(model: EquivalentLinearModel, proposal: TangentStepProposal): string[] {
  const spans = EL_CLASS_IDS.map((c) => {
    const cls = model.classes.find((k) => k.classId === c);
    if (cls === undefined) throw new Error("EL: class missing " + c);
    const xs = cls.trainingKnots.map((k) => k.x);
    return Math.max(...xs) - Math.min(...xs);
  });
  const score = new Map<string, number>();
  for (const s of STRATEGY_CATALOG) {
    const controls = strategyControls(s);
    const d = EL_CLASS_IDS.reduce((acc, _c, i) => acc + ((controls[i] - proposal.perClass[i].proposedControl) / spans[i]) ** 2, 0);
    score.set(s.strategyId, -d);
  }
  return orderByScore(score);
}

export function runTangentTrajectory(inp: ElInputs): TangentTrajectory {
  const { m397, model } = inp;
  const liveValue = new Map(m397.rows.map((r) => [r.strategyId, r.liveValue]));
  const valueOf = (order: readonly string[]): number => round12(order.slice(0, EL_TOP_K).reduce((s, id) => s + (liveValue.get(id) ?? 0), 0) / EL_TOP_K);
  const tauOf = (order: readonly string[]): number => auditOrder("candidate", order, m397).kendallTauVsLive;
  const eqScore = new Map(STRATEGY_CATALOG.map((s) => [s.strategyId, equivalentLinearStrategyValue(model, s)]));
  const specOf = (id: string): StrategySpec => {
    const s = STRATEGY_CATALOG.find((k) => k.strategyId === id);
    if (s === undefined) throw new Error("EL: unknown strategy " + id);
    return s;
  };

  type Plan = { epochId: TangentEpochId; candidate: TangentCandidate; description: string; method: TangentEpochRecord["generationMethod"] };
  const plan: Plan[] = [
    { epochId: "T_0", candidate: "NONLINEAR_WORKSPACE_A_INCUMBENT", description: "Incumbent: Workspace A nonlinear pre-execution ranking (M395/M397)", method: "INCUMBENT" },
    { epochId: "T_1", candidate: "PURE_LINEAR_PRE_EXECUTION_REFERENCE", description: "Pure linear pre-execution ranking (M397 reference)", method: "REFERENCE" },
    { epochId: "T_2", candidate: "EQUIVALENT_LINEAR_SECANT_SCORED", description: "Rank by equivalent-linear predicted Value; each regime segment scored by its CPU_LIVE secant slope", method: "SECANT_EFFECTIVE_MODULUS_SCORE" },
    { epochId: "T_3", candidate: "UNCONSTRAINED_TANGENT_LINEARIZATION", description: "Rank by first-order local tangent modulus J(X_0) around the incumbent top strategy, extrapolated beyond the linearization radius", method: "LOCAL_TANGENT_MODULUS" },
    { epochId: "T_4", candidate: "RADIUS_CONSTRAINED_TANGENT_WITH_SECANT_FALLBACK", description: "Tangent modulus inside the linearization radius, secant equivalent-linear outside it", method: "LOCAL_TANGENT_MODULUS_RADIUS_CONSTRAINED" },
    { epochId: "T_5", candidate: "TANGENT_STEP_PROPOSAL_DISTANCE_ORDER", description: "Tangent-step control proposal to the descent-side segment boundary; rank catalog strategies by distance to the proposal", method: "TANGENT_STEP_PROPOSAL" },
  ];

  const epochs: TangentEpochRecord[] = [];
  let incCandidate: TangentCandidate = plan[0].candidate;
  let incOrder: readonly string[] = m397.rankings.nonlinearPredicted;
  let incValue = valueOf(incOrder);
  let incTau = tauOf(incOrder);
  let proposal: TangentStepProposal | null = null;
  for (const p of plan) {
    const anchor = specOf(incOrder[0]);
    let order: readonly string[];
    let anchorId: string | null = null;
    if (p.candidate === "NONLINEAR_WORKSPACE_A_INCUMBENT") order = m397.rankings.nonlinearPredicted;
    else if (p.candidate === "PURE_LINEAR_PRE_EXECUTION_REFERENCE") order = m397.rankings.linearPredicted;
    else if (p.candidate === "EQUIVALENT_LINEAR_SECANT_SCORED") order = orderByScore(eqScore);
    else if (p.candidate === "UNCONSTRAINED_TANGENT_LINEARIZATION") {
      order = unconstrainedTangentOrder(model, anchor);
      anchorId = anchor.strategyId;
    } else if (p.candidate === "RADIUS_CONSTRAINED_TANGENT_WITH_SECANT_FALLBACK") {
      order = radiusConstrainedTangentOrder(model, anchor);
      anchorId = anchor.strategyId;
    } else {
      proposal = tangentStepProposal(model, anchor);
      order = tangentStepDistanceOrder(model, proposal);
      anchorId = anchor.strategyId;
    }
    const cv = valueOf(order);
    const ct = tauOf(order);
    const before = { c: incCandidate, v: incValue, t: incTau };
    let decision: TangentEpochDecision;
    if (p.epochId === "T_0") decision = "BASELINE_INCUMBENT";
    else if (cv < incValue - 1e-12 || ct < incTau - 1e-12) decision = "ROLLED_BACK_REGRESSION";
    else if (cv > incValue + 1e-12 || ct > incTau + 1e-12) {
      decision = "PROMOTED_VERIFIED_JOINT_GAIN";
      incCandidate = p.candidate;
      incOrder = order;
      incValue = cv;
      incTau = ct;
    } else decision = "ROLLED_BACK_NO_STRICT_JOINT_GAIN";
    const body = {
      epochId: p.epochId,
      candidate: p.candidate,
      description: p.description,
      generationMethod: p.method,
      anchorStrategyId: anchorId,
      candidateOrder: [...order],
      candidateTopK: order.slice(0, EL_TOP_K),
      candidateCpuLiveVerifiedValue: cv,
      candidateKendallTauVsLive: ct,
      incumbentBefore: before.c,
      incumbentCpuLiveVerifiedValueBefore: before.v,
      incumbentKendallTauVsLiveBefore: before.t,
      incumbentAfter: incCandidate,
      incumbentCpuLiveVerifiedValueAfter: incValue,
      incumbentKendallTauVsLiveAfter: incTau,
      decision,
      cpuLiveVerified: true as const,
    };
    epochs.push({ ...body, epochSha256: sha256Hex("el-tangent-epoch:" + canonicalJson(body)) });
  }
  if (proposal === null) throw new Error("EL: tangent-step proposal missing");
  const liveOrder = m397.rankings.live;
  const liveBest = valueOf(liveOrder);
  const body = {
    epochs,
    tangentStepProposal: proposal,
    promotionCount: epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_JOINT_GAIN").length,
    rollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN").length,
    regressionRollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION").length,
    promotedCandidates: epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_JOINT_GAIN").map((e) => e.candidate),
    rolledBackCandidates: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN").map((e) => e.candidate),
    finalCandidate: incCandidate,
    finalOrder: [...incOrder],
    finalTopK: incOrder.slice(0, EL_TOP_K),
    initialCpuLiveVerifiedValue: epochs[0].candidateCpuLiveVerifiedValue,
    finalCpuLiveVerifiedValue: incValue,
    initialKendallTauVsLive: epochs[0].candidateKendallTauVsLive,
    finalKendallTauVsLive: incTau,
    liveBestTopKCpuLiveVerifiedValue: liveBest,
    finalReachesLiveBestTopK: Math.abs(incValue - liveBest) <= 1e-9,
    strictRollbackOnNonImprovement: true as const,
    noExternalCeilingAssumed: true as const,
  };
  return { ...body, trajectorySha256: sha256Hex("el-tangent-trajectory:" + canonicalJson(body)) };
}

// ---------------------------------------------------------------------------
// M442 Merkle lineage
// ---------------------------------------------------------------------------

export const M442L_CONTRACT = "aethel.equivalent-linear-material.m442-equivalent-linear-merkle-lineage/1" as const;
export const M442L_MILESTONE = "M442L" as const;
export const M442L_PR_POSITION = "Pass 3, PR 3 of 5" as const;
export const M442L_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m442-equivalent-linear-merkle-lineage.ts",
  "scripts/check-m442-equivalent-linear-merkle-lineage.ts",
]);

export const M442L_PUBLISHED_ANCHORS = Object.freeze({
  M254_SUITE: "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c",
  M380_NONLINEAR_DYNAMICS_ROOT: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e",
  M400_FOUNDRY_DYNAMICS_ROOT: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27",
});

const HEX64 = /^[0-9a-f]{64}$/;

export type ElLeafKind =
  | "M254_BLACKWELL_REFERENCE_SUITE"
  | "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT"
  | "M400_FOUNDRY_DYNAMICS_MERKLE_ROOT"
  | "EQUIVALENT_LINEAR_PIECEWISE_MODEL"
  | "THREE_WAY_HELD_OUT_BENCHMARK"
  | "TANGENT_SELF_EPOCHS_T0_TO_T5";

export interface ElLineageLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly kind: ElLeafKind;
  readonly milestone: string;
  readonly anchorSha256: string;
  readonly provenance: "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  readonly leafHashSha256: string;
}

function sealLeaf(body: Omit<ElLineageLeaf, "leafHashSha256">): ElLineageLeaf {
  return { ...body, leafHashSha256: sha256Hex("m440-leaf-body:" + canonicalJson(body)) };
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

export function buildInclusionProof(leaves: readonly ElLineageLeaf[], index: number, root: string): InclusionProof {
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

export function leafBodyIntact(leaf: ElLineageLeaf): boolean {
  const { leafHashSha256, ...body } = leaf;
  return sha256Hex("m440-leaf-body:" + canonicalJson(body)) === leafHashSha256;
}

export interface M442LLineage {
  readonly leaves: readonly ElLineageLeaf[];
  readonly leafCount: number;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly allLeafBodiesIntact: boolean;
  readonly publishedAnchorMatches: Readonly<Record<"M254" | "M380" | "M400", boolean>>;
  readonly allPublishedAnchorsMatched: boolean;
  readonly epochIds: readonly string[];
  readonly epochSealSha256s: readonly string[];
  readonly threeWayScoreboardSha256: string;
  readonly tangentTrajectorySha256: string;
}

export async function buildM442LLineage(): Promise<M442LLineage> {
  const m400 = await buildM400FoundryDynamicsMerkleLineageManifest();
  const a = m400.lineage.anchors;
  const inp = loadElInputs();
  const scoreboard = buildThreeWayScoreboard(inp);
  const traj = runTangentTrajectory(inp);
  const epochSeals = traj.epochs.map((e) => e.epochSha256);
  const epochsAnchor = sha256Hex("m442-tangent-epochs:" + canonicalJson(traj.epochs.map((e) => ({ epochId: e.epochId, candidate: e.candidate, decision: e.decision, epochSha256: e.epochSha256 }))));
  const leaves: ElLineageLeaf[] = [
    sealLeaf({ index: 0, leafId: "L0_M254", kind: "M254_BLACKWELL_REFERENCE_SUITE", milestone: "M254", anchorSha256: a.m254SuiteManifestSha256, provenance: "CPU_LIVE", detail: { matchesPublished: a.m254SuiteManifestSha256 === M442L_PUBLISHED_ANCHORS.M254_SUITE } }),
    sealLeaf({ index: 1, leafId: "L1_M380", kind: "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT", milestone: "M380", anchorSha256: a.m380NonlinearDynamicsRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: a.m380NonlinearDynamicsRootSha256 === M442L_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT } }),
    sealLeaf({ index: 2, leafId: "L2_M400", kind: "M400_FOUNDRY_DYNAMICS_MERKLE_ROOT", milestone: "M400", anchorSha256: m400.lineage.merkleRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: m400.lineage.merkleRootSha256 === M442L_PUBLISHED_ANCHORS.M400_FOUNDRY_DYNAMICS_ROOT, m400ManifestSha256: m400.m400FoundryDynamicsMerkleLineageManifestSha256 } }),
    sealLeaf({
      index: 3,
      leafId: "L3_EQUIVALENT_LINEAR_MODEL",
      kind: "EQUIVALENT_LINEAR_PIECEWISE_MODEL",
      milestone: "M428-M447",
      anchorSha256: inp.model.modelSha256,
      provenance: "SIMULATION_ONLY",
      detail: {
        classCount: inp.model.classes.length,
        yieldKneesDetected: inp.model.classes.filter((c) => c.yieldKnee.status === "YIELD_KNEE_DETECTED").length,
        promotedClassCount: inp.model.promotedClassCount,
        calibratedFrom: "CPU_LIVE",
      },
    }),
    sealLeaf({
      index: 4,
      leafId: "L4_THREE_WAY_HELD_OUT",
      kind: "THREE_WAY_HELD_OUT_BENCHMARK",
      milestone: "M428-M447",
      anchorSha256: scoreboard.scoreboardSha256,
      provenance: "CPU_LIVE",
      detail: {
        heldOutCount: scoreboard.heldOutCount,
        equivalentLinearRmse: scoreboard.overall.equivalentLinear,
        pureLinearRmse: scoreboard.overall.pureLinearL1,
        globalNonlinearRmse: scoreboard.overall.globalNonlinearN1,
        promotedOverBoth: scoreboard.promotedOverBoth,
      },
    }),
    sealLeaf({
      index: 5,
      leafId: "L5_TANGENT_SELF_EPOCHS",
      kind: "TANGENT_SELF_EPOCHS_T0_TO_T5",
      milestone: "M428-M447",
      anchorSha256: epochsAnchor,
      provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
      detail: { epochCount: traj.epochs.length, promotionCount: traj.promotionCount, rollbackCount: traj.rollbackCount, trajectorySha256: traj.trajectorySha256, finalCandidate: traj.finalCandidate },
    }),
  ];
  const root = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const proofs = leaves.map((_, i) => buildInclusionProof(leaves, i, root));
  const matches = {
    M254: leaves[0].detail.matchesPublished === true,
    M380: leaves[1].detail.matchesPublished === true,
    M400: leaves[2].detail.matchesPublished === true,
  };
  return {
    leaves,
    leafCount: leaves.length,
    merkleRootSha256: root,
    inclusionProofs: proofs,
    verifiedInclusionProofCount: proofs.filter((p) => verifyInclusionProof(p, root, leaves.length).valid).length,
    allLeafBodiesIntact: leaves.every((l) => leafBodyIntact(l)),
    publishedAnchorMatches: matches,
    allPublishedAnchorsMatched: Object.values(matches).every((v) => v),
    epochIds: traj.epochs.map((e) => e.epochId),
    epochSealSha256s: epochSeals,
    threeWayScoreboardSha256: scoreboard.scoreboardSha256,
    tangentTrajectorySha256: traj.trajectorySha256,
  };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM442LTamperProbes(lineage: M442LLineage): TamperProbeResult[] {
  const root = lineage.merkleRootSha256;
  const n = lineage.leafCount;
  const p0 = lineage.inclusionProofs[0];
  const p1 = lineage.inclusionProofs[1];
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, candidate: unknown, expectedRoot: unknown = root, count: number = n): void => {
    const v = verifyInclusionProof(candidate, expectedRoot, count);
    out.push({ probeId, description, rejected: !v.valid, rejectionCodes: v.rejectionCodes });
  };
  probe("T01_PROOF_NOT_OBJECT", "proof is not an object", null);
  probe("T02_PROOF_ARRAY", "proof is an array", []);
  probe("T03_LEAF_HASH_TAMPERED", "leaf hash altered", { ...p0, leafHashSha256: "a".repeat(64) });
  probe("T04_LEAF_HASH_MALFORMED", "leaf hash not hex", { ...p0, leafHashSha256: "zz" });
  probe("T05_LEAF_INDEX_SWAPPED", "proof presented at another index", { ...p0, leafIndex: 1 });
  probe("T06_LEAF_INDEX_NEGATIVE", "negative leaf index", { ...p0, leafIndex: -1 });
  probe("T07_PROOF_ROOT_FORGED", "proof root forged", { ...p0, merkleRootSha256: "b".repeat(64) });
  probe("T08_EXPECTED_ROOT_FORGED", "expected root forged", p0, "c".repeat(64));
  probe("T09_LEAF_COUNT_WRONG", "leaf count changed", p0, root, n + 1);
  probe("T10_STEPS_TRUNCATED", "proof path truncated", { ...p0, steps: p0.steps.slice(1) });
  probe("T11_STEPS_EXTRA", "extra proof step", { ...p0, steps: [...p0.steps, { siblingSha256: "d".repeat(64), position: "right" }] });
  probe("T12_SIBLING_SIDE_FLIPPED", "sibling side flipped", { ...p0, steps: p0.steps.map((s, i) => (i === 0 ? { ...s, position: s.position === "left" ? "right" : "left" } : s)) });
  probe("T13_SIBLING_TAMPERED", "sibling hash altered", { ...p0, steps: p0.steps.map((s, i) => (i === 0 ? { ...s, siblingSha256: "e".repeat(64) } : s)) });
  probe("T14_STEPS_NOT_ARRAY", "steps not an array", { ...p0, steps: "x" });
  probe("T15_STEP_NOT_OBJECT", "step not an object", { ...p0, steps: [1, ...p0.steps.slice(1)] });
  probe("T16_PROOF_FROM_OTHER_LEAF_AT_INDEX", "another leaf's path at index 0", { ...p1, leafIndex: 0 });
  probe("T17_LEAF_INDEX_OUT_OF_RANGE", "leaf index beyond count", { ...p0, leafIndex: n });
  const tamperedLeaf: ElLineageLeaf = { ...lineage.leaves[4], anchorSha256: "f".repeat(64) };
  out.push({ probeId: "T18_LEAF_BODY_TAMPERED", description: "leaf body altered without resealing", rejected: !leafBodyIntact(tamperedLeaf), rejectionCodes: leafBodyIntact(tamperedLeaf) ? [] : ["REJECTED_LEAF_BODY_SEAL_MISMATCH"] });
  const swapped = [...lineage.leaves].reverse().map((l) => l.leafHashSha256);
  const swappedRoot = computeMerkleRoot(swapped);
  out.push({ probeId: "T19_LEAF_ORDER_SWAPPED", description: "leaf order reversed changes the root", rejected: swappedRoot !== root, rejectionCodes: swappedRoot !== root ? ["REJECTED_ROOT_ORDER_MISMATCH"] : [] });
  return out;
}


// ---------------------------------------------------------------------------
// M442 Studio payload
// ---------------------------------------------------------------------------

export const M442_CONTRACT = "aethel.equivalent-linear-material.m442-equivalent-linear-studio-api/1" as const;
export const M442_MILESTONE = "M442" as const;
export const M442_PR_POSITION = "Pass 3, PR 5 of 5" as const;
export const M442_ROUTE = "/api/v1/orchestrator/equivalent-linear-material" as const;
export const M442_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m442-equivalent-linear-studio-api.ts",
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
  "scripts/check-m442-equivalent-linear-studio-api.ts",
]);

export type StudioQueryRejectionCode = "REJECTED_UNKNOWN_QUERY_PARAM" | "REJECTED_DUPLICATE_QUERY_PARAM";
export type StudioQueryResult =
  | { readonly ok: true; readonly query: Readonly<Record<string, never>> }
  | { readonly ok: false; readonly errorCode: "EQUIVALENT_LINEAR_MATERIAL_QUERY_REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly StudioQueryRejectionCode[]; readonly rejectedParams: readonly string[] };

/** No query parameters are supported; any unknown or duplicate parameter fails closed. */
export function parseEquivalentLinearStudioQuery(params: URLSearchParams): StudioQueryResult {
  const codes: StudioQueryRejectionCode[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const key of params.keys()) {
    const label = key.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    if (seen.has(key)) {
      if (!codes.includes("REJECTED_DUPLICATE_QUERY_PARAM")) codes.push("REJECTED_DUPLICATE_QUERY_PARAM");
    } else if (!codes.includes("REJECTED_UNKNOWN_QUERY_PARAM")) {
      codes.push("REJECTED_UNKNOWN_QUERY_PARAM");
    }
    seen.add(key);
    if (!rejected.includes(label)) rejected.push(label);
  }
  if (codes.length > 0) return { ok: false, errorCode: "EQUIVALENT_LINEAR_MATERIAL_QUERY_REJECTED_FAIL_CLOSED", rejectionCodes: codes, rejectedParams: rejected };
  return { ok: true, query: {} };
}

export interface EquivalentLinearStudioPayload {
  readonly ok: true;
  readonly contract: typeof M442_CONTRACT;
  readonly milestone: typeof M442_MILESTONE;
  readonly prPosition: typeof M442_PR_POSITION;
  readonly sequence: typeof EL_SEQUENCE;
  readonly route: typeof M442_ROUTE;
  readonly readOnly: true;
  readonly cacheControl: "no-store";
  readonly piecewiseLinearRegimes: readonly Readonly<{
    classId: string;
    selectedMode: PiecewiseMode;
    yieldKnee: YieldKnee;
    secantModulusMin: number;
    secantModulusMax: number;
    secantModulusByTrainingKnot: ClassEquivalentLinearModel["secantModulusByTrainingKnot"];
    segments: ClassEquivalentLinearModel["segments"];
  }>[];
  readonly threeWayHeldOutScoreboard: ThreeWayScoreboard;
  readonly tangentAcceleratedSelf: TangentTrajectory;
  readonly merkleLineage: Readonly<{
    merkleRootSha256: string;
    leafCount: number;
    leaves: readonly Readonly<{ leafId: string; kind: string; anchorSha256: string }>[];
    verifiedInclusionProofCount: number;
    allPublishedAnchorsMatched: boolean;
  }>;
  readonly disclosures: readonly string[];
  readonly honesty: EquivalentLinearHonestyBoundary;
  readonly honestyFooter: typeof EL_HONESTY_FOOTER;
  readonly payloadSha256: string;
}

let cachedPayload: Promise<EquivalentLinearStudioPayload> | null = null;

async function buildPayloadUncached(): Promise<EquivalentLinearStudioPayload> {
  const inp = loadElInputs();
  const scoreboard = buildThreeWayScoreboard(inp);
  const trajectory = runTangentTrajectory(inp);
  const lineage = await buildM442LLineage();
  const body = {
    ok: true as const,
    contract: M442_CONTRACT,
    milestone: M442_MILESTONE,
    prPosition: M442_PR_POSITION,
    sequence: EL_SEQUENCE,
    route: M442_ROUTE,
    readOnly: true as const,
    cacheControl: "no-store" as const,
    piecewiseLinearRegimes: inp.model.classes.map((c) => ({
      classId: c.classId,
      selectedMode: c.selectedMode,
      yieldKnee: c.yieldKnee,
      secantModulusMin: c.secantModulusMin,
      secantModulusMax: c.secantModulusMax,
      secantModulusByTrainingKnot: c.secantModulusByTrainingKnot,
      segments: c.segments,
    })),
    threeWayHeldOutScoreboard: scoreboard,
    tangentAcceleratedSelf: trajectory,
    merkleLineage: {
      merkleRootSha256: lineage.merkleRootSha256,
      leafCount: lineage.leafCount,
      leaves: lineage.leaves.map((l) => ({ leafId: l.leafId, kind: l.kind as string, anchorSha256: l.anchorSha256 })),
      verifiedInclusionProofCount: lineage.verifiedInclusionProofCount,
      allPublishedAnchorsMatched: lineage.allPublishedAnchorsMatched,
    },
    disclosures: Object.freeze([
      CATALOG_OVERLAP_DISCLOSURE,
      "Equivalent-linear, secant and tangent-modulus quantities are SIMULATION_ONLY model quantities calibrated from CPU_LIVE deterministic units.",
      "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; the acquisition gate remains LOCKED_0_OF_5.",
    ]),
    honesty: EL_HONESTY,
    honestyFooter: EL_HONESTY_FOOTER,
  };
  return { ...body, payloadSha256: canonicalSha256(body) };
}

export function buildEquivalentLinearStudioPayload(): Promise<EquivalentLinearStudioPayload> {
  if (cachedPayload === null) cachedPayload = buildPayloadUncached();
  return cachedPayload;
}

export function buildEquivalentLinearStudioPayloadUncached(): Promise<EquivalentLinearStudioPayload> {
  return buildPayloadUncached();
}
