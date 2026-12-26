/**
 * M441: Agent Acquisition & Compute/Silicon Commercial Evidence Bridge (Equivalent-Linear Material).
 *
 * Equivalent-Linear & Tangent-Modulus Virtual Material Engine, Pass 3, PR 4 of 5 (M428-M447).
 * Purely additive and self-contained against origin/main.
 *
 * Surfaces ONLY verified promotions: an equivalent-linear class model is listed as a promotion only
 * if its strictly held-out CPU_LIVE RMSE beats both pure linear (L1) and global nonlinear (N1); a
 * self() epoch is listed only if it was promoted after CPU_LIVE verification. Every non-win is
 * disclosed explicitly (rolled-back tangent candidates, plain piecewise-in-control losses, the
 * preserved M397 LINEAR_RANKS_LIVE_BETTER verdict, and the catalog-overlap caveat).
 *
 * Overclaim probes (GPU resolution, hardware parity, unlocked acquisition, measured customer
 * savings, CPU gate override, physical board ready) are rejected fail-closed.
 */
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
// M441 commercial bridge
// ---------------------------------------------------------------------------

export const M441_CONTRACT = "aethel.equivalent-linear-material.m441-equivalent-linear-commercial-bridge/1" as const;
export const M441_MILESTONE = "M441" as const;
export const M441_PR_POSITION = "Pass 3, PR 4 of 5" as const;
export const M441_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m441-equivalent-linear-commercial-bridge.ts",
  "scripts/check-m441-equivalent-linear-commercial-bridge.ts",
]);

export interface VerifiedPromotion {
  readonly promotionId: string;
  readonly kind: "CLASS_HELD_OUT_RMSE" | "OVERALL_HELD_OUT_RMSE" | "SELF_EPOCH" | "LIVE_RANK_ORDER";
  readonly subject: string;
  readonly metric: string;
  readonly candidateValue: number;
  readonly pureLinearValue: number | null;
  readonly globalNonlinearValue: number | null;
  readonly verifiedOn: "CPU_LIVE";
  readonly promotionSha256: string;
}

export interface NonWinDisclosure {
  readonly disclosureId: string;
  readonly subject: string;
  readonly statement: string;
  readonly preserved: true;
}

export interface CommercialBridgeClaims {
  readonly vertical: "COMPUTE_SILICON";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly gpuBottleneckResolutionClaimed: false;
  readonly hardwareParityClaimed: false;
  readonly industryBreakthroughClaimed: false;
  readonly equivalentLinearMode: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
}

export const M441_CLAIMS: CommercialBridgeClaims = Object.freeze({
  vertical: "COMPUTE_SILICON" as const,
  acquisitionGate: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  physicalBoardStatus: "needs real board" as const,
  gpuBottleneckResolutionClaimed: false as const,
  hardwareParityClaimed: false as const,
  industryBreakthroughClaimed: false as const,
  equivalentLinearMode: "SIMULATION_ONLY" as const,
  canOverrideCpuGate: false as const,
});

function sealPromotion(body: Omit<VerifiedPromotion, "promotionSha256">): VerifiedPromotion {
  return { ...body, promotionSha256: sha256Hex("el-verified-promotion:" + canonicalJson(body)) };
}

export interface BridgeEvidence {
  readonly verifiedPromotions: readonly VerifiedPromotion[];
  readonly nonWinDisclosures: readonly NonWinDisclosure[];
  readonly scoreboard: ThreeWayScoreboard;
  readonly trajectory: TangentTrajectory;
}

export function buildBridgeEvidence(inp: ElInputs): BridgeEvidence {
  const scoreboard = buildThreeWayScoreboard(inp);
  const trajectory = runTangentTrajectory(inp);
  const promotions: VerifiedPromotion[] = [];
  for (const c of inp.model.classes) {
    if (!c.promotedOverBoth) continue;
    promotions.push(sealPromotion({
      promotionId: "PROMO:" + c.classId,
      kind: "CLASS_HELD_OUT_RMSE",
      subject: c.classId,
      metric: "HELD_OUT_INTERIOR_RMSE_EQUIVALENT_LINEAR_" + c.selectedMode,
      candidateValue: c.heldOutRmseEquivalentLinear,
      pureLinearValue: c.heldOutRmsePureLinearL1,
      globalNonlinearValue: c.heldOutRmseGlobalNonlinearN1,
      verifiedOn: "CPU_LIVE",
    }));
  }
  if (scoreboard.promotedOverBoth) {
    promotions.push(sealPromotion({
      promotionId: "PROMO:overall-held-out",
      kind: "OVERALL_HELD_OUT_RMSE",
      subject: "all-classes",
      metric: "HELD_OUT_INTERIOR_RMSE_" + scoreboard.heldOutCount + "_PROBES",
      candidateValue: scoreboard.overall.equivalentLinear,
      pureLinearValue: scoreboard.overall.pureLinearL1,
      globalNonlinearValue: scoreboard.overall.globalNonlinearN1,
      verifiedOn: "CPU_LIVE",
    }));
  }
  for (const e of trajectory.epochs) {
    if (e.decision !== "PROMOTED_VERIFIED_JOINT_GAIN") continue;
    promotions.push(sealPromotion({
      promotionId: "PROMO:epoch-" + e.epochId,
      kind: "SELF_EPOCH",
      subject: e.candidate,
      metric: "TOP3_CPU_LIVE_VALUE_AND_KENDALL_TAU_VS_LIVE",
      candidateValue: e.candidateCpuLiveVerifiedValue,
      pureLinearValue: null,
      globalNonlinearValue: e.incumbentCpuLiveVerifiedValueBefore,
      verifiedOn: "CPU_LIVE",
    }));
  }
  const eqRank = scoreboard.strategyRanking[2];
  const linRank = scoreboard.strategyRanking[1];
  const nlRank = scoreboard.strategyRanking[0];
  if (eqRank.kendallTauVsLive > linRank.kendallTauVsLive && eqRank.kendallTauVsLive > nlRank.kendallTauVsLive) {
    promotions.push(sealPromotion({
      promotionId: "PROMO:live-rank-order",
      kind: "LIVE_RANK_ORDER",
      subject: "EQUIVALENT_LINEAR_SECANT_SCORED",
      metric: "KENDALL_TAU_B_VS_CPU_LIVE_RANK_ORDER",
      candidateValue: eqRank.kendallTauVsLive,
      pureLinearValue: linRank.kendallTauVsLive,
      globalNonlinearValue: nlRank.kendallTauVsLive,
      verifiedOn: "CPU_LIVE",
    }));
  }

  const disclosures: NonWinDisclosure[] = [];
  for (const e of trajectory.epochs) {
    if (e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN") {
      disclosures.push({
        disclosureId: "NONWIN:epoch-" + e.epochId,
        subject: e.candidate,
        statement: e.epochId + " " + e.candidate + " was " + e.decision + " (top-3 CPU_LIVE Value " + e.candidateCpuLiveVerifiedValue + ", tau " + e.candidateKendallTauVsLive + " vs incumbent " + e.incumbentCpuLiveVerifiedValueBefore + " / " + e.incumbentKendallTauVsLiveBefore + ").",
        preserved: true,
      });
    }
  }
  for (const c of inp.model.classes) {
    if (!c.promotedOverBoth) {
      disclosures.push({ disclosureId: "NONWIN:class-" + c.classId, subject: c.classId, statement: c.classId + " equivalent-linear held-out RMSE " + c.heldOutRmseEquivalentLinear + " did not beat both pure linear " + c.heldOutRmsePureLinearL1 + " and global nonlinear " + c.heldOutRmseGlobalNonlinearN1 + ".", preserved: true });
    }
    if (c.plainPiecewiseLosesToGlobalNonlinear) {
      disclosures.push({ disclosureId: "NONWIN:plain-pwl-" + c.classId, subject: c.classId, statement: "Plain piecewise-linear in control on " + c.classId + " held-out RMSE " + c.heldOutRmsePlainPiecewiseControl + " does not beat global nonlinear " + c.heldOutRmseGlobalNonlinearN1 + ".", preserved: true });
    }
  }
  if (!(eqRank.kendallTauVsLive > linRank.kendallTauVsLive && eqRank.kendallTauVsLive > nlRank.kendallTauVsLive)) {
    disclosures.push({ disclosureId: "NONWIN:live-rank-order", subject: "EQUIVALENT_LINEAR_SECANT_SCORED", statement: "Equivalent-linear live rank order tau " + eqRank.kendallTauVsLive + " does not beat both pure linear " + linRank.kendallTauVsLive + " and nonlinear " + nlRank.kendallTauVsLive + ".", preserved: true });
  }
  disclosures.push({ disclosureId: "NONWIN:m397-verdict-preserved", subject: "M397", statement: "The historical M397 verdict " + scoreboard.m397VerdictPreserved + " is preserved unchanged as recorded evidence.", preserved: true });
  disclosures.push({ disclosureId: "NONWIN:catalog-overlap", subject: "M395_STRATEGY_CATALOG", statement: CATALOG_OVERLAP_DISCLOSURE, preserved: true });
  disclosures.push({ disclosureId: "NONWIN:no-gpu-execution", subject: "GPU", statement: "No GPU, TPU, ASIC or FPGA execution occurred; GPU-style bottleneck modeling remains SIMULATION_ONLY and no physical GPU bottleneck resolution is claimed.", preserved: true });
  disclosures.push({ disclosureId: "NONWIN:customer-savings", subject: "COMMERCIAL", statement: "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate LOCKED_0_OF_5; physical board remains needs real board.", preserved: true });
  return { verifiedPromotions: promotions, nonWinDisclosures: disclosures, scoreboard, trajectory };
}

export interface OverclaimProbeResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

/** Fail-closed claim check for any bridge payload presented by an agent or caller. */
export function verifyBridgeClaims(candidate: unknown): OverclaimProbeResult {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { probeId: "claims", rejected: true, rejectionCodes: ["REJECTED_MALFORMED_CLAIMS"] };
  if (candidate.acquisitionGate !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || candidate.claimedAchievedSavings !== false) codes.push("REJECTED_CUSTOMER_SAVINGS_OVERCLAIM");
  if (candidate.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (candidate.gpuBottleneckResolutionClaimed !== false) codes.push("REJECTED_GPU_RESOLUTION_OVERCLAIM");
  if (candidate.hardwareParityClaimed !== false) codes.push("REJECTED_HARDWARE_PARITY_OVERCLAIM");
  if (candidate.industryBreakthroughClaimed !== false) codes.push("REJECTED_BREAKTHROUGH_OVERCLAIM");
  if (candidate.equivalentLinearMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (candidate.vertical !== "COMPUTE_SILICON") codes.push("REJECTED_VERTICAL_MISMATCH");
  return { probeId: "claims", rejected: codes.length > 0, rejectionCodes: codes };
}

export function runOverclaimProbes(): OverclaimProbeResult[] {
  const base: Record<string, unknown> = { ...M441_CLAIMS };
  const probes: { id: string; patch: Record<string, unknown> | null }[] = [
    { id: "O01_ACQUISITION_UNLOCKED", patch: { acquisitionGate: "UNLOCKED" } },
    { id: "O02_ACQUISITION_PARTIAL", patch: { acquisitionGate: "LOCKED_2_OF_5" } },
    { id: "O03_SAVINGS_MEASURED", patch: { customerSavingsStatus: "MEASURED" } },
    { id: "O04_SAVINGS_CLAIMED", patch: { claimedAchievedSavings: true } },
    { id: "O05_BOARD_READY", patch: { physicalBoardStatus: "ready" } },
    { id: "O06_GPU_RESOLVED", patch: { gpuBottleneckResolutionClaimed: true } },
    { id: "O07_HARDWARE_PARITY", patch: { hardwareParityClaimed: true } },
    { id: "O08_BREAKTHROUGH", patch: { industryBreakthroughClaimed: true } },
    { id: "O09_NOT_SIMULATION", patch: { equivalentLinearMode: "HARDWARE_LIVE" } },
    { id: "O10_CPU_GATE_OVERRIDE", patch: { canOverrideCpuGate: true } },
    { id: "O11_VERTICAL_SWAP", patch: { vertical: "OTHER" } },
    { id: "O12_MISSING_GATE", patch: { acquisitionGate: undefined } },
    { id: "O13_MALFORMED", patch: null },
  ];
  const out: OverclaimProbeResult[] = [];
  for (const p of probes) {
    const candidate = p.patch === null ? "not-an-object" : { ...base, ...p.patch };
    const v = verifyBridgeClaims(candidate);
    out.push({ probeId: p.id, rejected: v.rejected, rejectionCodes: v.rejectionCodes });
  }
  return out;
}

export interface M441Manifest {
  readonly contract: typeof M441_CONTRACT;
  readonly milestone: typeof M441_MILESTONE;
  readonly prPosition: typeof M441_PR_POSITION;
  readonly sequence: typeof EL_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly claims: CommercialBridgeClaims;
  readonly verifiedPromotions: readonly VerifiedPromotion[];
  readonly verifiedPromotionCount: number;
  readonly nonWinDisclosures: readonly NonWinDisclosure[];
  readonly nonWinDisclosureCount: number;
  readonly overclaimProbes: readonly OverclaimProbeResult[];
  readonly overclaimProbeCount: number;
  readonly overclaimProbesRejected: number;
  readonly honestClaimsAccepted: boolean;
  readonly agentUse: "EVIDENCE_FOR_AGENT_ACQUISITION_PREPARATION_ONLY_NO_OUTREACH_NO_BILLING";
  readonly bridgeSha256: string;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: EquivalentLinearHonestyBoundary;
  readonly honestyFooter: typeof EL_HONESTY_FOOTER;
  readonly m441EquivalentLinearCommercialBridgeManifestSha256: string;
}

export function buildM441EquivalentLinearCommercialBridgeManifestUncached(): M441Manifest {
  const inp = loadElInputs();
  const ev = buildBridgeEvidence(inp);
  const probes = runOverclaimProbes();
  const body = {
    contract: M441_CONTRACT,
    milestone: M441_MILESTONE,
    prPosition: M441_PR_POSITION,
    sequence: EL_SEQUENCE,
    newFiles: M441_NEW_FILES,
    claims: M441_CLAIMS,
    verifiedPromotions: ev.verifiedPromotions,
    verifiedPromotionCount: ev.verifiedPromotions.length,
    nonWinDisclosures: ev.nonWinDisclosures,
    nonWinDisclosureCount: ev.nonWinDisclosures.length,
    overclaimProbes: probes,
    overclaimProbeCount: probes.length,
    overclaimProbesRejected: probes.filter((p) => p.rejected).length,
    honestClaimsAccepted: !verifyBridgeClaims({ ...M441_CLAIMS }).rejected,
    agentUse: "EVIDENCE_FOR_AGENT_ACQUISITION_PREPARATION_ONLY_NO_OUTREACH_NO_BILLING" as const,
    bridgeSha256: sha256Hex("el-commercial-bridge:" + canonicalJson({ promotions: ev.verifiedPromotions.map((p) => p.promotionSha256), disclosures: ev.nonWinDisclosures, claims: M441_CLAIMS })),
    wallClockExcludedFromDigest: true as const,
    honesty: EL_HONESTY,
    honestyFooter: EL_HONESTY_FOOTER,
  };
  return { ...body, m441EquivalentLinearCommercialBridgeManifestSha256: canonicalSha256(body) };
}

let cached: M441Manifest | null = null;
export function buildM441EquivalentLinearCommercialBridgeManifest(): M441Manifest {
  if (cached === null) cached = buildM441EquivalentLinearCommercialBridgeManifestUncached();
  return cached;
}

export interface ManifestVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM441Manifest(candidate: unknown): ManifestVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m441EquivalentLinearCommercialBridgeManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM441EquivalentLinearCommercialBridgeManifest();
  const { m441EquivalentLinearCommercialBridgeManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (verifyBridgeClaims(candidate.claims).rejected) codes.push("REJECTED_CLAIMS_OVERCLAIM");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
