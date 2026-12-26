/**
 * M435 - Secant-Modulus Equivalent-Linear Held-Out Strategy Ranking Benchmark
 * (Pass 2, PR 3 of 5, M428-M447 Equivalent-Linear & Tangent-Modulus Virtual
 * Material Engine).
 *
 * Head-to-head 3-way ranking of real Workbench B CPU_LIVE strategy executions
 * (M396, 64/64 class executions exact by SHA-256; live objective = ascending
 * live kernel units):
 *   Secant-Modulus Equivalent-Linear  sum over the four classes of the
 *       equivalent-linear predicted cost ratio (training-only M393 calibration)
 *       times the class baseline units
 *   Pure Linear        sum of the M395 linear predicted class kernel units
 *   Global Nonlinear   sum of the M395 nonlinear predicted class kernel units
 * The M397 contention-adjusted rankings are reported as fixed secondary
 * comparators.
 *
 * Split (declared before scoring, by M395 catalog position): 0-based even
 * indices are TRAINING strategies, 0-based odd indices are strictly HELD_OUT
 * strategies (8 strategies, 28 pairs). No ranker is tuned on held-out data.
 *
 * Pre-evaluation seal: the calibration digest and every held-out predicted
 * ordering are sealed BEFORE the held-out live outcomes are scored. Held-out
 * Kendall tau-b, Spearman rho, top-1 hit and inversions are reported exactly
 * as measured. Promotion: PROMOTED only where the secant-modulus held-out
 * Kendall tau-b strictly exceeds BOTH baselines.
 *
 * CPU_LIVE is the sole live substrate; predictions are SIMULATION_ONLY and
 * canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";
import { BENCHMARK_CLASS_IDS, M254_HONESTY_FOOTER, runBlackwellReferenceSuite, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator, verifyM393EstimatorManifest, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT, STRATEGY_CATALOG, kendallTauB, runM395WorkspaceASelector, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT, runM396WorkbenchBValidator } from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT, spearmanRho } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

// ---------------------------------------------------------------------------
// Shared equivalent-linear core (duplicated verbatim in each self-contained
// M433-M437 module because every PR branches independently from origin/main).
// ---------------------------------------------------------------------------

export const EL_SEQUENCE = "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine" as const;
export const EL_PASS = "PASS_2_CPU_LIVE_CALIBRATION_THREE_WAY_BENCHMARK_PROMOTION_AUDIT" as const;
export const EL_CLASS_IDS: readonly BenchmarkClassId[] = BENCHMARK_CLASS_IDS;
export const PREDICTION_FLOOR = 1e-6;

export class EquivalentLinearValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EquivalentLinearValidationError";
  }
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function rmseOf(errors: readonly number[]): number {
  if (errors.length === 0) throw new EquivalentLinearValidationError("rmse of empty set");
  return Math.sqrt(errors.reduce((s, v) => s + v * v, 0) / errors.length);
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

export type SegmentDomain = "COST_RATIO" | "LOG_COST_RATIO";
export const SEGMENT_DOMAINS: readonly SegmentDomain[] = Object.freeze(["COST_RATIO", "LOG_COST_RATIO"] as const);

export interface Knot {
  readonly probeId: string;
  readonly split: "ENDPOINT" | "TRAIN";
  readonly control: number;
  readonly surface: number;
  readonly costRatio: number;
  readonly outputSha256: string;
}

export interface Segment {
  readonly segmentIndex: number;
  readonly fromSurface: number;
  readonly toSurface: number;
  readonly fromCostRatio: number;
  readonly toCostRatio: number;
  /** Secant effective modulus in the selected domain: (g(y1) - g(y0)) / (s1 - s0), g = identity or log. */
  readonly secantModulus: number;
  /** Secant effective modulus on the cost-ratio scale: (y1 - y0) / (s1 - s0). */
  readonly costRatioSecantSlope: number;
}

export interface ClassCalibration {
  readonly classId: BenchmarkClassId;
  readonly knots: readonly Knot[];
  readonly kneeSurfaces: readonly number[];
  readonly domainSelection: Readonly<{
    rule: "LEAVE_ONE_INTERIOR_TRAINING_KNOT_OUT_CV_TRAINING_ONLY";
    costRatioCvMse: number;
    logCostRatioCvMse: number;
    selectedDomain: SegmentDomain;
  }>;
  readonly selectedDomain: SegmentDomain;
  readonly segments: readonly Segment[];
  readonly excludedHeldOutProbeIds: readonly string[];
  readonly calibrationSha256: string;
}

export interface EquivalentLinearCalibration {
  readonly m393: M393EstimatorManifest;
  readonly classes: readonly ClassCalibration[];
  readonly trainingProbeIds: readonly string[];
  readonly heldOutProbeIds: readonly string[];
  readonly calibrationDigestSha256: string;
}

function segmentIndex(knots: readonly Knot[], s: number): number {
  const n = knots.length;
  if (n < 2) throw new EquivalentLinearValidationError("need at least two knots");
  if (s <= knots[0].surface) return 0;
  if (s >= knots[n - 1].surface) return n - 2;
  for (let i = 0; i < n - 1; i++) if (s >= knots[i].surface && s <= knots[i + 1].surface) return i;
  return n - 2;
}

/** Piecewise-linear (equivalent-linear) prediction; end segments extrapolate along their secant modulus. */
export function predictWithKnots(knots: readonly Knot[], s: number, domain: SegmentDomain): number {
  if (!Number.isFinite(s) || s < 0) throw new EquivalentLinearValidationError("invalid surface coordinate " + String(s));
  const i = segmentIndex(knots, s);
  const a = knots[i];
  const b = knots[i + 1];
  const g = (y: number): number => (domain === "LOG_COST_RATIO" ? Math.log(y) : y);
  const v = g(a.costRatio) + ((g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface)) * (s - a.surface);
  return domain === "LOG_COST_RATIO" ? Math.exp(v) : v;
}

/** Local tangent modulus of the equivalent-linear model at s (right-continuous secant modulus of the containing segment). */
export function tangentModulusWithKnots(knots: readonly Knot[], s: number, domain: SegmentDomain): number {
  const i = segmentIndex(knots, s);
  const a = knots[i];
  const b = knots[i + 1];
  const g = (y: number): number => (domain === "LOG_COST_RATIO" ? Math.log(y) : y);
  return (g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface);
}

function leaveOneOutCvMse(knots: readonly Knot[], domain: SegmentDomain): number {
  let se = 0;
  let n = 0;
  for (let j = 1; j < knots.length - 1; j++) {
    const reduced = knots.filter((_, q) => q !== j);
    const p = predictWithKnots(reduced, knots[j].surface, domain);
    se += (p - knots[j].costRatio) * (p - knots[j].costRatio);
    n += 1;
  }
  if (n === 0) throw new EquivalentLinearValidationError("no interior training knots for CV");
  return se / n;
}

/**
 * Calibrates piecewise-linear regime knees and secant effective moduli strictly
 * from the M393 ENDPOINT + TRAIN CPU_LIVE probes. Held-out probes are never read
 * for knot placement, domain selection or modulus computation.
 */
export function calibrateEquivalentLinear(): EquivalentLinearCalibration {
  const m393 = runM393InteriorEstimator();
  if (!verifyM393EstimatorManifest(m393).ok) throw new EquivalentLinearValidationError("M393 manifest failed verification");
  const classes: ClassCalibration[] = [];
  const trainingProbeIds: string[] = [];
  const heldOutProbeIds: string[] = [];
  for (const classId of EL_CLASS_IDS) {
    const rows = m393.probes.filter((p) => p.classId === classId);
    for (const p of rows) {
      if (p.substrate !== "CPU_LIVE" || !p.exactnessVerified) throw new EquivalentLinearValidationError("probe not CPU_LIVE exact: " + p.probeId);
    }
    const knots: Knot[] = rows
      .filter((p) => p.split !== "HELD_OUT")
      .map((p) => ({
        probeId: p.probeId,
        split: p.split === "ENDPOINT" ? ("ENDPOINT" as const) : ("TRAIN" as const),
        control: p.control,
        surface: p.surfaceCoordinate,
        costRatio: p.liveCostRatio,
        outputSha256: p.outputSha256,
      }))
      .sort((a, b) => a.surface - b.surface);
    for (let i = 1; i < knots.length; i++) if (!(knots[i].surface > knots[i - 1].surface)) throw new EquivalentLinearValidationError("duplicate knot surface in " + classId);
    const held = rows.filter((p) => p.split === "HELD_OUT").map((p) => p.probeId);
    trainingProbeIds.push(...knots.map((k) => classId + ":" + k.probeId));
    heldOutProbeIds.push(...held.map((h) => classId + ":" + h));
    const cvLin = leaveOneOutCvMse(knots, "COST_RATIO");
    const cvLog = leaveOneOutCvMse(knots, "LOG_COST_RATIO");
    const selectedDomain: SegmentDomain = cvLog < cvLin ? "LOG_COST_RATIO" : "COST_RATIO";
    const g = (y: number): number => (selectedDomain === "LOG_COST_RATIO" ? Math.log(y) : y);
    const segments: Segment[] = [];
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i];
      const b = knots[i + 1];
      segments.push(Object.freeze({
        segmentIndex: i,
        fromSurface: a.surface,
        toSurface: b.surface,
        fromCostRatio: round12(a.costRatio),
        toCostRatio: round12(b.costRatio),
        secantModulus: round12((g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface)),
        costRatioSecantSlope: round12((b.costRatio - a.costRatio) / (b.surface - a.surface)),
      }));
    }
    const body = {
      classId,
      knots: knots.map((k) => ({ ...k, costRatio: round12(k.costRatio) })),
      kneeSurfaces: knots.slice(1, -1).map((k) => k.surface),
      domainSelection: {
        rule: "LEAVE_ONE_INTERIOR_TRAINING_KNOT_OUT_CV_TRAINING_ONLY" as const,
        costRatioCvMse: round12(cvLin),
        logCostRatioCvMse: round12(cvLog),
        selectedDomain,
      },
      selectedDomain,
      segments,
      excludedHeldOutProbeIds: held,
    };
    classes.push(Object.freeze({ ...body, knots: Object.freeze(body.knots.map((k) => Object.freeze(k))), calibrationSha256: sha256Json(body) }));
  }
  const overlap = trainingProbeIds.filter((id) => heldOutProbeIds.includes(id));
  if (overlap.length > 0) throw new EquivalentLinearValidationError("training/held-out overlap");
  return {
    m393,
    classes,
    trainingProbeIds,
    heldOutProbeIds,
    calibrationDigestSha256: sha256Json(classes.map((c) => c.calibrationSha256)),
  };
}

export function classCalibration(cal: EquivalentLinearCalibration, classId: BenchmarkClassId): ClassCalibration {
  const c = cal.classes.find((x) => x.classId === classId);
  if (c === undefined) throw new EquivalentLinearValidationError("missing class calibration " + classId);
  return c;
}

export function predictEquivalentLinear(cal: EquivalentLinearCalibration, classId: BenchmarkClassId, surface: number): number {
  const c = classCalibration(cal, classId);
  return predictWithKnots(c.knots, surface, c.selectedDomain);
}

export function tangentModulus(cal: EquivalentLinearCalibration, classId: BenchmarkClassId, surface: number): number {
  const c = classCalibration(cal, classId);
  return tangentModulusWithKnots(c.knots, surface, c.selectedDomain);
}

/** Surface coordinate of a strategy control per class (same mapping as M393 / M395). */
export function strategySurface(s: StrategySpec, classId: BenchmarkClassId): number {
  if (classId === "matrix-mult") return round12(s.matrixTile / 32);
  if (classId === "memory-hierarchy") return round12(s.memoryBlockedFraction);
  if (classId === "interconnect-network") return round12(s.interconnectChunks / 8);
  return round12(s.llmSegment / 96);
}

export const HONESTY_POSTURE = Object.freeze({
  virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
  commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
  hardwarePosture: Object.freeze({
    gpuAvailability: "NOT_AVAILABLE" as const,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
    interconnectExecution: "IN_PROCESS_CPU_EMULATION" as const,
    fabricatedHardwareNumbers: false as const,
    claimedParityOrSpeedupOverBlackwell: false as const,
  }),
});

export const M435_CONTRACT = "aethel.equivalent-linear-material.secant-modulus-rank-benchmark/1" as const;
export const M435_MILESTONE = "M435" as const;
export const M435_SCHEMA_VERSION = "m435-secant-modulus-rank-benchmark-v1" as const;
export const M435_HONESTY_FOOTER = M254_HONESTY_FOOTER;
export const M435_SPLIT_RULE =
  "By M395 catalog position, declared before scoring: 0-based even indices are TRAINING strategies, 0-based odd indices are strictly HELD_OUT strategies; no ranker is tuned on held-out strategies." as const;

export type RankerId =
  | "SECANT_MODULUS_EQUIVALENT_LINEAR"
  | "PURE_LINEAR_KERNEL_UNITS"
  | "GLOBAL_NONLINEAR_KERNEL_UNITS"
  | "PURE_LINEAR_CONTENTION_ADJUSTED_M397"
  | "GLOBAL_NONLINEAR_CONTENTION_ADJUSTED_M397";
export const RANKER_IDS: readonly RankerId[] = Object.freeze([
  "SECANT_MODULUS_EQUIVALENT_LINEAR",
  "PURE_LINEAR_KERNEL_UNITS",
  "GLOBAL_NONLINEAR_KERNEL_UNITS",
  "PURE_LINEAR_CONTENTION_ADJUSTED_M397",
  "GLOBAL_NONLINEAR_CONTENTION_ADJUSTED_M397",
] as const);

export type PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export interface RankInversion {
  readonly strategyA: string;
  readonly strategyB: string;
  readonly predictedOrder: string;
  readonly liveOrder: string;
}

export interface RankerEvaluation {
  readonly rankerId: RankerId;
  readonly family: "EQUIVALENT_LINEAR" | "LINEAR" | "NONLINEAR";
  readonly primary: boolean;
  readonly heldOutRanking: readonly string[];
  readonly heldOutKendallTauVsLive: number;
  readonly heldOutSpearmanRhoVsLive: number;
  readonly heldOutTop1Hit: boolean;
  readonly heldOutPredictedTop1: string;
  readonly heldOutInversionCount: number;
  readonly heldOutPairCount: number;
  readonly heldOutInversions: readonly RankInversion[];
  readonly fullCatalogKendallTauVsLive: number;
}

export interface M435StrategyRow {
  readonly strategyId: string;
  readonly catalogIndex: number;
  readonly split: "TRAIN" | "HELD_OUT";
  readonly substrate: "CPU_LIVE";
  readonly equivalentLinearPredictedClassUnits: Readonly<Record<string, number>>;
  readonly equivalentLinearPredictedKernelUnits: number;
  readonly linearPredictedKernelUnits: number;
  readonly nonlinearPredictedKernelUnits: number;
  readonly liveKernelUnits: number;
  readonly allClassesExactnessVerified: boolean;
  readonly recordSha256: string;
}

export interface M435RankManifest {
  readonly schemaVersion: typeof M435_SCHEMA_VERSION;
  readonly contract: typeof M435_CONTRACT;
  readonly milestone: typeof M435_MILESTONE;
  readonly sequence: typeof EL_SEQUENCE;
  readonly pass: typeof EL_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    m395SelectorManifestSha256: string;
    m395Contract: typeof M395_CONTRACT;
    m396ValidatorManifestSha256: string;
    m396Contract: typeof M396_CONTRACT;
    m397Contract: typeof M397_CONTRACT;
  }>;
  readonly splitRule: typeof M435_SPLIT_RULE;
  readonly trainingStrategyIds: readonly string[];
  readonly heldOutStrategyIds: readonly string[];
  readonly calibrationDigestSha256: string;
  readonly preEvaluationSeal: Readonly<{
    preEvaluationSealSha256: string;
    sealedBeforeHeldOutScoring: true;
    sealedPayload: "calibration digest + split + held-out predicted orderings";
  }>;
  readonly heldOutLiveRanking: readonly string[];
  readonly liveTopStrategyId: string;
  readonly rows: readonly M435StrategyRow[];
  readonly rankers: readonly RankerEvaluation[];
  readonly comparison: Readonly<{
    secantKendallTau: number;
    pureLinearKendallTau: number;
    globalNonlinearKendallTau: number;
    secantBeatsPureLinear: boolean;
    secantBeatsGlobalNonlinear: boolean;
    promotion: PromotionStatus;
    verdict: string;
  }>;
  readonly preservedNonWins: readonly string[];
  readonly allExactnessVerified: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: typeof HONESTY_POSTURE.virtualSiliconEvidence;
  readonly commercialPosture: typeof HONESTY_POSTURE.commercialPosture;
  readonly hardwarePosture: typeof HONESTY_POSTURE.hardwarePosture;
  readonly honestyFooter: string;
  readonly m435RankManifestSha256: string;
}

export function promotionOfTau(secant: number, lin: number, nl: number): PromotionStatus {
  return secant > lin && secant > nl ? "PROMOTED" : "NOT_PROMOTED";
}

export function sealM435(body: Record<string, unknown>): string {
  const b: Record<string, unknown> = { ...body };
  delete b.m435RankManifestSha256;
  delete b.excludedWallClockTelemetry;
  return sha256Json(b);
}

function orderByCost(ids: readonly string[], cost: Map<string, number>): string[] {
  return [...ids].sort((a, b) => {
    const ca = cost.get(a) ?? Number.POSITIVE_INFINITY;
    const cb = cost.get(b) ?? Number.POSITIVE_INFINITY;
    return ca !== cb ? ca - cb : a < b ? -1 : a > b ? 1 : 0;
  });
}

function ordinal(order: readonly string[]): Map<string, number> {
  return new Map(order.map((id, i) => [id, i + 1]));
}

export function rankInversions(ids: readonly string[], predicted: Map<string, number>, live: Map<string, number>): RankInversion[] {
  const out: RankInversion[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const dp = Math.sign((predicted.get(a) ?? 0) - (predicted.get(b) ?? 0));
      const dl = Math.sign((live.get(a) ?? 0) - (live.get(b) ?? 0));
      if (dp !== 0 && dl !== 0 && dp !== dl) {
        out.push(Object.freeze({
          strategyA: a,
          strategyB: b,
          predictedOrder: dp < 0 ? a + " before " + b : b + " before " + a,
          liveOrder: dl < 0 ? a + " before " + b : b + " before " + a,
        }));
      }
    }
  }
  return out;
}

export function runM435SecantModulusRankBenchmark(): M435RankManifest {
  const t0 = Date.now();
  const suite = runBlackwellReferenceSuite();
  const cal = calibrateEquivalentLinear();
  const selector = runM395WorkspaceASelector();
  const workbench = runM396WorkbenchBValidator();
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const train = ids.filter((_, i) => i % 2 === 0);
  const held = ids.filter((_, i) => i % 2 === 1);
  const base: Record<string, number> = {};
  for (const c of workbench.results[0].classes) base[c.classId] = c.deterministicBaselineUnits;
  const live = new Map(workbench.results.map((r) => [r.strategyId, r.allClassesExactnessVerified ? r.liveKernelUnits : Number.POSITIVE_INFINITY]));
  const S = new Map(selector.strategies.map((s) => [s.strategyId, s]));

  const elClass: Record<string, Record<string, number>> = {};
  const elCost = new Map<string, number>();
  for (const s of STRATEGY_CATALOG) {
    const per: Record<string, number> = {};
    let total = 0;
    for (const classId of EL_CLASS_IDS) {
      const ratio = Math.max(PREDICTION_FLOOR, predictEquivalentLinear(cal, classId, strategySurface(s, classId)));
      per[classId] = round12(ratio * base[classId]);
      total += ratio * base[classId];
    }
    elClass[s.strategyId] = per;
    elCost.set(s.strategyId, total);
  }
  const sumUnits = (id: string, key: "linearPredictedClassUnits" | "nonlinearPredictedClassUnits"): number => {
    const s = S.get(id);
    if (s === undefined) throw new EquivalentLinearValidationError("missing strategy " + id);
    return EL_CLASS_IDS.reduce((acc, c) => acc + s[key][c], 0);
  };
  const scores: Record<RankerId, Map<string, number>> = {
    SECANT_MODULUS_EQUIVALENT_LINEAR: elCost,
    PURE_LINEAR_KERNEL_UNITS: new Map(ids.map((id) => [id, sumUnits(id, "linearPredictedClassUnits")])),
    GLOBAL_NONLINEAR_KERNEL_UNITS: new Map(ids.map((id) => [id, sumUnits(id, "nonlinearPredictedClassUnits")])),
    PURE_LINEAR_CONTENTION_ADJUSTED_M397: new Map(ids.map((id) => [id, S.get(id)?.linearPredictedCostUnits ?? Number.POSITIVE_INFINITY])),
    GLOBAL_NONLINEAR_CONTENTION_ADJUSTED_M397: new Map(ids.map((id) => [id, S.get(id)?.nonlinearPredictedCostUnits ?? Number.POSITIVE_INFINITY])),
  };
  const family: Record<RankerId, RankerEvaluation["family"]> = {
    SECANT_MODULUS_EQUIVALENT_LINEAR: "EQUIVALENT_LINEAR",
    PURE_LINEAR_KERNEL_UNITS: "LINEAR",
    GLOBAL_NONLINEAR_KERNEL_UNITS: "NONLINEAR",
    PURE_LINEAR_CONTENTION_ADJUSTED_M397: "LINEAR",
    GLOBAL_NONLINEAR_CONTENTION_ADJUSTED_M397: "NONLINEAR",
  };

  // Pre-evaluation seal: held-out predicted orderings sealed before held-out live scoring.
  const heldOrders: Record<string, readonly string[]> = {};
  for (const id of RANKER_IDS) heldOrders[id] = Object.freeze(orderByCost(held, scores[id]));
  const preEvaluationSealSha256 = sha256Json({
    contract: M435_CONTRACT,
    splitRule: M435_SPLIT_RULE,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    trainingStrategyIds: train,
    heldOutStrategyIds: held,
    heldOutPredictedOrderings: heldOrders,
  });

  // Held-out scoring against real Workbench B CPU_LIVE executions.
  const heldLiveOrder = orderByCost(held, live);
  const heldLiveRank = ordinal(heldLiveOrder);
  const fullLiveRank = ordinal(orderByCost(ids, live));
  const rankers: RankerEvaluation[] = RANKER_IDS.map((id) => {
    const predictedRank = ordinal(heldOrders[id]);
    const inv = rankInversions(held, predictedRank, heldLiveRank);
    const fullRank = ordinal(orderByCost(ids, scores[id]));
    return Object.freeze({
      rankerId: id,
      family: family[id],
      primary: id === "SECANT_MODULUS_EQUIVALENT_LINEAR" || id === "PURE_LINEAR_KERNEL_UNITS" || id === "GLOBAL_NONLINEAR_KERNEL_UNITS",
      heldOutRanking: heldOrders[id],
      heldOutKendallTauVsLive: kendallTauB(held.map((s) => -(predictedRank.get(s) ?? 0)), held.map((s) => -(heldLiveRank.get(s) ?? 0))),
      heldOutSpearmanRhoVsLive: spearmanRho(held.map((s) => predictedRank.get(s) ?? 0), held.map((s) => heldLiveRank.get(s) ?? 0)),
      heldOutTop1Hit: heldOrders[id][0] === heldLiveOrder[0],
      heldOutPredictedTop1: heldOrders[id][0],
      heldOutInversionCount: inv.length,
      heldOutPairCount: (held.length * (held.length - 1)) / 2,
      heldOutInversions: Object.freeze(inv),
      fullCatalogKendallTauVsLive: kendallTauB(ids.map((s) => -(fullRank.get(s) ?? 0)), ids.map((s) => -(fullLiveRank.get(s) ?? 0))),
    });
  });
  const ev = (id: RankerId): RankerEvaluation => {
    const r = rankers.find((x) => x.rankerId === id);
    if (r === undefined) throw new EquivalentLinearValidationError("missing ranker " + id);
    return r;
  };
  const sec = ev("SECANT_MODULUS_EQUIVALENT_LINEAR").heldOutKendallTauVsLive;
  const lin = ev("PURE_LINEAR_KERNEL_UNITS").heldOutKendallTauVsLive;
  const nl = ev("GLOBAL_NONLINEAR_KERNEL_UNITS").heldOutKendallTauVsLive;
  const promotion = promotionOfTau(sec, lin, nl);

  const rows: M435StrategyRow[] = ids.map((id, idx) => {
    const l = workbench.results.find((x) => x.strategyId === id);
    if (l === undefined) throw new EquivalentLinearValidationError("missing live result " + id);
    const body = {
      strategyId: id,
      catalogIndex: idx,
      split: train.includes(id) ? ("TRAIN" as const) : ("HELD_OUT" as const),
      substrate: "CPU_LIVE" as const,
      equivalentLinearPredictedClassUnits: Object.freeze(elClass[id]),
      equivalentLinearPredictedKernelUnits: round12(elCost.get(id) ?? 0),
      linearPredictedKernelUnits: round12(sumUnits(id, "linearPredictedClassUnits")),
      nonlinearPredictedKernelUnits: round12(sumUnits(id, "nonlinearPredictedClassUnits")),
      liveKernelUnits: l.liveKernelUnits,
      allClassesExactnessVerified: l.allClassesExactnessVerified,
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const preserved: string[] = [];
  if (promotion !== "PROMOTED") preserved.push("held-out Kendall tau-b: secant " + String(sec) + " vs pure linear " + String(lin) + " vs global nonlinear " + String(nl));
  for (const r of rankers) for (const inv of r.heldOutInversions) preserved.push(r.rankerId + ": " + inv.strategyA + " vs " + inv.strategyB + " predicted " + inv.predictedOrder + ", live " + inv.liveOrder);

  const body = {
    schemaVersion: M435_SCHEMA_VERSION,
    contract: M435_CONTRACT,
    milestone: M435_MILESTONE,
    sequence: EL_SEQUENCE,
    pass: EL_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: {
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: cal.m393.m393EstimatorManifestSha256,
      m395SelectorManifestSha256: selector.m395SelectorManifestSha256,
      m395Contract: M395_CONTRACT,
      m396ValidatorManifestSha256: workbench.m396ValidatorManifestSha256,
      m396Contract: M396_CONTRACT,
      m397Contract: M397_CONTRACT,
    },
    splitRule: M435_SPLIT_RULE,
    trainingStrategyIds: Object.freeze(train),
    heldOutStrategyIds: Object.freeze(held),
    calibrationDigestSha256: cal.calibrationDigestSha256,
    preEvaluationSeal: {
      preEvaluationSealSha256,
      sealedBeforeHeldOutScoring: true as const,
      sealedPayload: "calibration digest + split + held-out predicted orderings" as const,
    },
    heldOutLiveRanking: Object.freeze(heldLiveOrder),
    liveTopStrategyId: workbench.validation.liveTopStrategyId,
    rows: Object.freeze(rows),
    rankers: Object.freeze(rankers),
    comparison: {
      secantKendallTau: sec,
      pureLinearKendallTau: lin,
      globalNonlinearKendallTau: nl,
      secantBeatsPureLinear: sec > lin,
      secantBeatsGlobalNonlinear: sec > nl,
      promotion,
      verdict: promotion === "PROMOTED"
        ? "SECANT_MODULUS_RANKS_HELD_OUT_LIVE_BETTER_THAN_BOTH_BASELINES"
        : sec === lin || sec === nl
          ? "SECANT_MODULUS_TIES_A_BASELINE_ON_HELD_OUT_KENDALL"
          : "SECANT_MODULUS_DOES_NOT_BEAT_BOTH_BASELINES_ON_HELD_OUT_KENDALL",
    },
    preservedNonWins: Object.freeze(preserved),
    allExactnessVerified: workbench.validation.allStrategiesExactnessVerified,
    wallClockExcludedFromDigest: true as const,
    excludedWallClockTelemetry: [
      ...workbench.excludedWallClockTelemetry.map((t) => ({ source: "M396:" + t.strategyId + ":" + t.classId, includedInDigest: false as const, executionMs: t.executionMs })),
      { source: "M435:total", includedInDigest: false as const, executionMs: Date.now() - t0 },
    ],
    ...HONESTY_POSTURE,
    honestyFooter: M435_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, m435RankManifestSha256: sealM435(body) });
}

export interface M435Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM435RankManifest(candidate: unknown): M435Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M435_CONTRACT || m.milestone !== M435_MILESTONE || m.schemaVersion !== M435_SCHEMA_VERSION) reasons.push("contract/milestone/schema mismatch");
  if (m.substrate !== "CPU_LIVE" || m.predictionMode !== "SIMULATION_ONLY") reasons.push("substrate or prediction mode mismatch");
  const held = Array.isArray(m.heldOutStrategyIds) ? m.heldOutStrategyIds.map(String) : [];
  const liveOrder = Array.isArray(m.heldOutLiveRanking) ? m.heldOutLiveRanking.map(String) : [];
  if (held.length !== 8 || liveOrder.length !== 8) reasons.push("expected 8 held-out strategies");
  const liveRank = ordinal(liveOrder);
  const taus = new Map<string, number>();
  if (!Array.isArray(m.rankers) || m.rankers.length !== RANKER_IDS.length) reasons.push("ranker count mismatch");
  else {
    for (const r of m.rankers) {
      if (!isRecord(r) || !Array.isArray(r.heldOutRanking)) { reasons.push("ranker malformed"); continue; }
      const order = r.heldOutRanking.map(String);
      if (stableStringify([...order].sort()) !== stableStringify([...held].sort())) reasons.push("ranker ordering is not a permutation of held-out ids " + String(r.rankerId));
      const pr = ordinal(order);
      const tau = kendallTauB(held.map((s) => -(pr.get(s) ?? 0)), held.map((s) => -(liveRank.get(s) ?? 0)));
      if (Math.abs(tau - Number(r.heldOutKendallTauVsLive)) > 1e-9) reasons.push("kendall tau inconsistent " + String(r.rankerId));
      const rho = spearmanRho(held.map((s) => pr.get(s) ?? 0), held.map((s) => liveRank.get(s) ?? 0));
      if (Math.abs(rho - Number(r.heldOutSpearmanRhoVsLive)) > 1e-9) reasons.push("spearman rho inconsistent " + String(r.rankerId));
      const inv = rankInversions(held, pr, liveRank);
      if (inv.length !== r.heldOutInversionCount) reasons.push("inversion count inconsistent " + String(r.rankerId));
      if (r.heldOutTop1Hit !== (order[0] === liveOrder[0])) reasons.push("top1 flag inconsistent " + String(r.rankerId));
      taus.set(String(r.rankerId), Number(r.heldOutKendallTauVsLive));
    }
  }
  const seal = m.preEvaluationSeal;
  if (!isRecord(seal) || seal.sealedBeforeHeldOutScoring !== true || typeof seal.preEvaluationSealSha256 !== "string" || !SHA256_RE.test(seal.preEvaluationSealSha256)) reasons.push("pre-evaluation seal missing");
  else if (Array.isArray(m.rankers)) {
    const orders: Record<string, unknown> = {};
    for (const r of m.rankers) if (isRecord(r)) orders[String(r.rankerId)] = r.heldOutRanking;
    const re = sha256Json({
      contract: M435_CONTRACT,
      splitRule: M435_SPLIT_RULE,
      calibrationDigestSha256: m.calibrationDigestSha256,
      trainingStrategyIds: m.trainingStrategyIds,
      heldOutStrategyIds: m.heldOutStrategyIds,
      heldOutPredictedOrderings: orders,
    });
    if (re !== seal.preEvaluationSealSha256) reasons.push("pre-evaluation seal mismatch");
  }
  const cmp = m.comparison;
  if (!isRecord(cmp)) reasons.push("comparison missing");
  else {
    const sec = taus.get("SECANT_MODULUS_EQUIVALENT_LINEAR");
    const lin = taus.get("PURE_LINEAR_KERNEL_UNITS");
    const nl = taus.get("GLOBAL_NONLINEAR_KERNEL_UNITS");
    if (sec === undefined || lin === undefined || nl === undefined) reasons.push("primary rankers missing");
    else {
      if (cmp.secantKendallTau !== sec || cmp.pureLinearKendallTau !== lin || cmp.globalNonlinearKendallTau !== nl) reasons.push("comparison taus inconsistent");
      if (cmp.promotion !== promotionOfTau(sec, lin, nl)) reasons.push("promotion inconsistent with measured Kendall tau-b");
    }
  }
  if (m.allExactnessVerified !== true) reasons.push("live exactness not verified");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false || vs.mode !== "SIMULATION_ONLY") reasons.push("virtual silicon posture violated");
  const ms = m.m435RankManifestSha256;
  if (typeof ms !== "string" || !SHA256_RE.test(ms) || sealM435(m) !== ms) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
