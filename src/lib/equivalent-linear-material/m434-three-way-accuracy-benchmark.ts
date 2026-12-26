/**
 * M434 - Three-Way Held-Out CPU_LIVE Cost-Accuracy Benchmark
 * (Pass 2, PR 2 of 5, M428-M447 Equivalent-Linear & Tangent-Modulus Virtual
 * Material Engine).
 *
 * Head-to-head comparison on the 20 strictly held-out M393 interior CPU_LIVE
 * probes, per class and overall:
 *   Equivalent-Linear  piecewise-linear secant-modulus virtual material,
 *                      calibrated on M393 ENDPOINT + TRAIN rows only
 *   Pure Linear        M393 L1_TRAIN_SPLIT_LINEAR (same training data)
 *   Global Nonlinear   M393 N1_INTERIOR_NONLINEAR_BLACK_ENERGY (same training data)
 *
 * Strict promotion rule: PROMOTED only where equivalent-linear held-out RMSE
 * is strictly lower than BOTH baselines; otherwise NOT_PROMOTED, recorded
 * exactly as measured.
 *
 * Self-contained against origin/main: live-imports M254, M393, M395, M396 and
 * M397 and recomputes the M433-style training-only calibration internally.
 * CPU_LIVE is the sole live substrate; predictions are SIMULATION_ONLY and
 * canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";
import { BENCHMARK_CLASS_IDS, M254_HONESTY_FOOTER, runBlackwellReferenceSuite, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator, verifyM393EstimatorManifest, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT } from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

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

export const M434_CONTRACT = "aethel.equivalent-linear-material.three-way-accuracy-benchmark/1" as const;
export const M434_MILESTONE = "M434" as const;
export const M434_SCHEMA_VERSION = "m434-three-way-accuracy-benchmark-v1" as const;
export const M434_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export type PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export interface HeldOutPredictionRow {
  readonly classId: BenchmarkClassId;
  readonly probeId: string;
  readonly split: "HELD_OUT";
  readonly substrate: "CPU_LIVE";
  readonly control: number;
  readonly surfaceCoordinate: number;
  readonly liveCostRatio: number;
  readonly equivalentLinearPredicted: number;
  readonly pureLinearPredicted: number;
  readonly globalNonlinearPredicted: number;
  readonly equivalentLinearAbsError: number;
  readonly pureLinearAbsError: number;
  readonly globalNonlinearAbsError: number;
  readonly exactnessVerified: boolean;
  readonly recordSha256: string;
}

export interface ScopeAccuracy {
  readonly scope: string;
  readonly heldOutCount: number;
  readonly equivalentLinearRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly equivalentLinearBeatsPureLinear: boolean;
  readonly equivalentLinearBeatsGlobalNonlinear: boolean;
  readonly promotion: PromotionStatus;
  readonly promotionReason: string;
}

export interface M434BenchmarkManifest {
  readonly schemaVersion: typeof M434_SCHEMA_VERSION;
  readonly contract: typeof M434_CONTRACT;
  readonly milestone: typeof M434_MILESTONE;
  readonly sequence: typeof EL_SEQUENCE;
  readonly pass: typeof EL_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    m395Contract: typeof M395_CONTRACT;
    m396Contract: typeof M396_CONTRACT;
    m397Contract: typeof M397_CONTRACT;
  }>;
  readonly comparators: Readonly<{
    equivalentLinear: "PIECEWISE_LINEAR_SECANT_MODULUS_TRAINING_ONLY";
    pureLinear: "L1_TRAIN_SPLIT_LINEAR";
    globalNonlinear: "N1_INTERIOR_NONLINEAR_BLACK_ENERGY";
    sameTrainingData: true;
  }>;
  readonly promotionRule: string;
  readonly calibrationDigestSha256: string;
  readonly selectedDomainByClass: Readonly<Record<string, SegmentDomain>>;
  readonly heldOutProbeCount: number;
  readonly heldOutUsedInCalibration: false;
  readonly rows: readonly HeldOutPredictionRow[];
  readonly perClass: readonly ScopeAccuracy[];
  readonly overall: ScopeAccuracy;
  readonly promotedScopes: readonly string[];
  readonly notPromotedScopes: readonly string[];
  readonly allExactnessVerified: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: typeof HONESTY_POSTURE.virtualSiliconEvidence;
  readonly commercialPosture: typeof HONESTY_POSTURE.commercialPosture;
  readonly hardwarePosture: typeof HONESTY_POSTURE.hardwarePosture;
  readonly honestyFooter: string;
  readonly m434BenchmarkManifestSha256: string;
}

export const M434_PROMOTION_RULE =
  "PROMOTED only where the equivalent-linear held-out CPU_LIVE RMSE is strictly lower than BOTH the pure linear (M393 L1) and the global nonlinear (M393 N1) held-out RMSE on the same scope; otherwise NOT_PROMOTED, recorded as measured." as const;

export function promotionOf(el: number, lin: number, nl: number): PromotionStatus {
  return el < lin && el < nl ? "PROMOTED" : "NOT_PROMOTED";
}

export function sealM434(body: Record<string, unknown>): string {
  const b: Record<string, unknown> = { ...body };
  delete b.m434BenchmarkManifestSha256;
  delete b.excludedWallClockTelemetry;
  return sha256Json(b);
}

function scopeAccuracy(scope: string, rows: readonly HeldOutPredictionRow[]): ScopeAccuracy {
  const el = round12(rmseOf(rows.map((r) => r.equivalentLinearPredicted - r.liveCostRatio)));
  const lin = round12(rmseOf(rows.map((r) => r.pureLinearPredicted - r.liveCostRatio)));
  const nl = round12(rmseOf(rows.map((r) => r.globalNonlinearPredicted - r.liveCostRatio)));
  const promotion = promotionOf(el, lin, nl);
  return Object.freeze({
    scope,
    heldOutCount: rows.length,
    equivalentLinearRmse: el,
    pureLinearRmse: lin,
    globalNonlinearRmse: nl,
    equivalentLinearBeatsPureLinear: el < lin,
    equivalentLinearBeatsGlobalNonlinear: el < nl,
    promotion,
    promotionReason: promotion === "PROMOTED"
      ? "equivalent-linear held-out RMSE strictly below both pure linear and global nonlinear"
      : el >= lin && el >= nl
        ? "equivalent-linear held-out RMSE not below either baseline"
        : el >= lin
          ? "equivalent-linear held-out RMSE not below pure linear"
          : "equivalent-linear held-out RMSE not below global nonlinear",
  });
}

export function runM434ThreeWayAccuracyBenchmark(): M434BenchmarkManifest {
  const t0 = Date.now();
  const suite = runBlackwellReferenceSuite();
  const cal = calibrateEquivalentLinear();
  const held = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  const rows: HeldOutPredictionRow[] = held.map((p) => {
    const el = predictEquivalentLinear(cal, p.classId, p.surfaceCoordinate);
    const lin = p.predictions.L1_TRAIN_SPLIT_LINEAR;
    const nl = p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY;
    const body = {
      classId: p.classId,
      probeId: p.probeId,
      split: "HELD_OUT" as const,
      substrate: "CPU_LIVE" as const,
      control: p.control,
      surfaceCoordinate: p.surfaceCoordinate,
      liveCostRatio: p.liveCostRatio,
      equivalentLinearPredicted: round12(el),
      pureLinearPredicted: lin,
      globalNonlinearPredicted: nl,
      equivalentLinearAbsError: round12(Math.abs(el - p.liveCostRatio)),
      pureLinearAbsError: round12(Math.abs(lin - p.liveCostRatio)),
      globalNonlinearAbsError: round12(Math.abs(nl - p.liveCostRatio)),
      exactnessVerified: p.exactnessVerified,
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });
  const perClass = EL_CLASS_IDS.map((c) => scopeAccuracy(c, rows.filter((r) => r.classId === c)));
  const overall = scopeAccuracy("OVERALL", rows);
  const scopes = [...perClass, overall];
  const domains: Record<string, SegmentDomain> = {};
  for (const c of cal.classes) domains[c.classId] = c.selectedDomain;
  const body = {
    schemaVersion: M434_SCHEMA_VERSION,
    contract: M434_CONTRACT,
    milestone: M434_MILESTONE,
    sequence: EL_SEQUENCE,
    pass: EL_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: {
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: cal.m393.m393EstimatorManifestSha256,
      m395Contract: M395_CONTRACT,
      m396Contract: M396_CONTRACT,
      m397Contract: M397_CONTRACT,
    },
    comparators: {
      equivalentLinear: "PIECEWISE_LINEAR_SECANT_MODULUS_TRAINING_ONLY" as const,
      pureLinear: "L1_TRAIN_SPLIT_LINEAR" as const,
      globalNonlinear: "N1_INTERIOR_NONLINEAR_BLACK_ENERGY" as const,
      sameTrainingData: true as const,
    },
    promotionRule: M434_PROMOTION_RULE,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    selectedDomainByClass: Object.freeze(domains),
    heldOutProbeCount: rows.length,
    heldOutUsedInCalibration: false as const,
    rows: Object.freeze(rows),
    perClass: Object.freeze(perClass),
    overall,
    promotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "PROMOTED").map((s) => s.scope)),
    notPromotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "NOT_PROMOTED").map((s) => s.scope)),
    allExactnessVerified: rows.every((r) => r.exactnessVerified),
    wallClockExcludedFromDigest: true as const,
    excludedWallClockTelemetry: [
      ...cal.m393.excludedWallClockTelemetry.map((t) => ({ source: "M393:" + t.classId + ":" + t.probeId, includedInDigest: false as const, executionMs: t.executionMs })),
      { source: "M434:total", includedInDigest: false as const, executionMs: Date.now() - t0 },
    ],
    ...HONESTY_POSTURE,
    honestyFooter: M434_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, m434BenchmarkManifestSha256: sealM434(body) });
}

export interface M434Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function verifyScope(s: unknown, rows: readonly Record<string, unknown>[], label: string, reasons: string[]): void {
  if (!isRecord(s)) { reasons.push(label + " missing"); return; }
  if (rows.length === 0) { reasons.push(label + " has no rows"); return; }
  const el = rmseOf(rows.map((r) => Number(r.equivalentLinearPredicted) - Number(r.liveCostRatio)));
  const lin = rmseOf(rows.map((r) => Number(r.pureLinearPredicted) - Number(r.liveCostRatio)));
  const nl = rmseOf(rows.map((r) => Number(r.globalNonlinearPredicted) - Number(r.liveCostRatio)));
  if (Math.abs(el - Number(s.equivalentLinearRmse)) > 1e-9) reasons.push(label + " equivalent-linear RMSE inconsistent");
  if (Math.abs(lin - Number(s.pureLinearRmse)) > 1e-9) reasons.push(label + " pure linear RMSE inconsistent");
  if (Math.abs(nl - Number(s.globalNonlinearRmse)) > 1e-9) reasons.push(label + " global nonlinear RMSE inconsistent");
  const expected = promotionOf(Number(s.equivalentLinearRmse), Number(s.pureLinearRmse), Number(s.globalNonlinearRmse));
  if (s.promotion !== expected) reasons.push(label + " promotion inconsistent with measured RMSE");
  if (s.heldOutCount !== rows.length) reasons.push(label + " held-out count inconsistent");
}

export function verifyM434BenchmarkManifest(candidate: unknown): M434Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M434_CONTRACT || m.milestone !== M434_MILESTONE || m.schemaVersion !== M434_SCHEMA_VERSION) reasons.push("contract/milestone/schema mismatch");
  if (m.substrate !== "CPU_LIVE" || m.predictionMode !== "SIMULATION_ONLY") reasons.push("substrate or prediction mode mismatch");
  if (m.heldOutUsedInCalibration !== false) reasons.push("held-out leakage flag");
  if (!Array.isArray(m.rows) || m.rows.length !== 20) reasons.push("expected 20 held-out rows");
  else {
    const rows = (m.rows as unknown[]).filter(isRecord);
    if (rows.length !== m.rows.length) reasons.push("row malformed");
    for (const r of rows) {
      if (r.split !== "HELD_OUT" || r.substrate !== "CPU_LIVE") reasons.push("row split/substrate mismatch");
      const rb: Record<string, unknown> = { ...r };
      delete rb.recordSha256;
      if (sha256Json(rb) !== r.recordSha256) reasons.push("row seal mismatch " + String(r.probeId));
    }
    if (Array.isArray(m.perClass) && m.perClass.length === 4) {
      for (const s of m.perClass) {
        if (!isRecord(s)) { reasons.push("class scope malformed"); continue; }
        verifyScope(s, rows.filter((r) => r.classId === s.scope), String(s.scope), reasons);
      }
    } else reasons.push("expected 4 per-class scopes");
    verifyScope(m.overall, rows, "OVERALL", reasons);
    const scopes = [...(Array.isArray(m.perClass) ? m.perClass : []), m.overall].filter(isRecord);
    const promoted = scopes.filter((s) => s.promotion === "PROMOTED").map((s) => String(s.scope));
    const notPromoted = scopes.filter((s) => s.promotion === "NOT_PROMOTED").map((s) => String(s.scope));
    if (stableStringify(promoted) !== stableStringify(m.promotedScopes)) reasons.push("promoted scope list inconsistent");
    if (stableStringify(notPromoted) !== stableStringify(m.notPromotedScopes)) reasons.push("not-promoted scope list inconsistent");
  }
  if (m.allExactnessVerified !== true) reasons.push("held-out exactness not verified");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false || vs.mode !== "SIMULATION_ONLY") reasons.push("virtual silicon posture violated");
  const seal = m.m434BenchmarkManifestSha256;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sealM434(m) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
