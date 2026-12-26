/**
 * M433 - CPU_LIVE Equivalent-Linear Calibrator
 * (Pass 2, PR 1 of 5, M428-M447 Equivalent-Linear & Tangent-Modulus Virtual
 * Material Engine).
 *
 * Calibrates piecewise-linear regime knees and the secant effective modulus
 * E_eff(X) of the equivalent-linear virtual material strictly from real
 * CPU_LIVE training splits of the M393 interior estimator across the four M254
 * Blackwell-Reference classes (matrix-mult, memory-hierarchy,
 * interconnect-network, llm-inference-runtime).
 *
 * Training rows: M254 baseline / structured ENDPOINT probes plus M393 TRAIN
 * interior probes. The 20 strictly held-out M393 interior probes are never
 * read for knot placement, segment-domain selection or modulus computation;
 * they are listed only as excluded ids.
 *
 * Equivalent-linear model ("making a nonlinear material behave like a linear
 * equation"): within each regime between consecutive training knots the cost
 * ratio is represented by its secant effective modulus, either on the
 * cost-ratio scale (COST_RATIO) or on the log cost-ratio scale
 * (LOG_COST_RATIO, a power-law secant). The domain is selected per class by
 * leave-one-interior-training-knot-out cross-validation on training rows only.
 *
 * Every training probe is exact by SHA-256 against its class baseline output
 * (M393 exactnessVerified). Host wall-clock timings are excluded telemetry,
 * outside every SHA-256 digest.
 *
 * Honesty: the equivalent-linear model is a SIMULATION_ONLY virtual-material
 * model calibrated from CPU_LIVE surface measurements; it is not a physical
 * material and nothing is measured on a GPU. canOverrideCpuGate is false.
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

export const M433_CONTRACT = "aethel.equivalent-linear-material.cpu-live-equivalent-linear-calibrator/1" as const;
export const M433_MILESTONE = "M433" as const;
export const M433_SCHEMA_VERSION = "m433-cpu-live-equivalent-linear-calibrator-v1" as const;
export const M433_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export interface M433CalibratorManifest {
  readonly schemaVersion: typeof M433_SCHEMA_VERSION;
  readonly contract: typeof M433_CONTRACT;
  readonly milestone: typeof M433_MILESTONE;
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
  readonly calibrationRule: string;
  readonly trainingProbeCount: number;
  readonly heldOutProbeCount: number;
  readonly trainingProbeIds: readonly string[];
  readonly excludedHeldOutProbeIds: readonly string[];
  readonly heldOutUsedInCalibration: false;
  readonly heldOutUsedInDomainSelection: false;
  readonly classes: readonly ClassCalibration[];
  readonly calibrationDigestSha256: string;
  readonly trainingExactness: Readonly<{ allTrainingProbesExactBySha256: boolean; trainingProbeCount: number }>;
  readonly virtualMaterialModel: Readonly<{
    equivalentLinear: true;
    virtualMaterialModel: true;
    physicalMaterialClaimed: false;
    physicalSiliconRequired: false;
    noExternalCeilingAssumed: true;
    secantEffectiveModulus: "E_eff = (g(y1) - g(y0)) / (s1 - s0), g = identity or log";
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: typeof HONESTY_POSTURE.virtualSiliconEvidence;
  readonly commercialPosture: typeof HONESTY_POSTURE.commercialPosture;
  readonly hardwarePosture: typeof HONESTY_POSTURE.hardwarePosture;
  readonly honestyFooter: string;
  readonly m433CalibratorManifestSha256: string;
}

export const M433_CALIBRATION_RULE =
  "Knots are the M393 ENDPOINT and TRAIN CPU_LIVE probes per class, ordered by surface coordinate; consecutive knots bound piecewise-linear regimes whose secant effective modulus is recorded; the segment domain (COST_RATIO or LOG_COST_RATIO) is selected per class by leave-one-interior-training-knot-out CV on training rows only; the 20 held-out M393 interior probes are excluded." as const;

export function sealM433(body: Record<string, unknown>): string {
  const b: Record<string, unknown> = { ...body };
  delete b.m433CalibratorManifestSha256;
  delete b.excludedWallClockTelemetry;
  return sha256Json(b);
}

export function runM433EquivalentLinearCalibrator(): M433CalibratorManifest {
  const t0 = Date.now();
  const suite = runBlackwellReferenceSuite();
  const cal = calibrateEquivalentLinear();
  const trainingRows = cal.m393.probes.filter((p) => p.split !== "HELD_OUT");
  const body = {
    schemaVersion: M433_SCHEMA_VERSION,
    contract: M433_CONTRACT,
    milestone: M433_MILESTONE,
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
    calibrationRule: M433_CALIBRATION_RULE,
    trainingProbeCount: cal.trainingProbeIds.length,
    heldOutProbeCount: cal.heldOutProbeIds.length,
    trainingProbeIds: Object.freeze([...cal.trainingProbeIds]),
    excludedHeldOutProbeIds: Object.freeze([...cal.heldOutProbeIds]),
    heldOutUsedInCalibration: false as const,
    heldOutUsedInDomainSelection: false as const,
    classes: cal.classes,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    trainingExactness: {
      allTrainingProbesExactBySha256: trainingRows.every((p) => p.exactnessVerified && p.outputSha256 === p.baselineOutputSha256),
      trainingProbeCount: trainingRows.length,
    },
    virtualMaterialModel: {
      equivalentLinear: true as const,
      virtualMaterialModel: true as const,
      physicalMaterialClaimed: false as const,
      physicalSiliconRequired: false as const,
      noExternalCeilingAssumed: true as const,
      secantEffectiveModulus: "E_eff = (g(y1) - g(y0)) / (s1 - s0), g = identity or log" as const,
    },
    wallClockExcludedFromDigest: true as const,
    excludedWallClockTelemetry: [
      ...cal.m393.excludedWallClockTelemetry.map((t) => ({ source: "M393:" + t.classId + ":" + t.probeId, includedInDigest: false as const, executionMs: t.executionMs })),
      { source: "M433:total", includedInDigest: false as const, executionMs: Date.now() - t0 },
    ],
    ...HONESTY_POSTURE,
    honestyFooter: M433_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, m433CalibratorManifestSha256: sealM433(body) });
}

export interface M433Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM433CalibratorManifest(candidate: unknown): M433Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M433_CONTRACT || m.milestone !== M433_MILESTONE || m.schemaVersion !== M433_SCHEMA_VERSION) reasons.push("contract/milestone/schema mismatch");
  if (m.substrate !== "CPU_LIVE" || m.predictionMode !== "SIMULATION_ONLY") reasons.push("substrate or prediction mode mismatch");
  if (m.heldOutUsedInCalibration !== false || m.heldOutUsedInDomainSelection !== false) reasons.push("held-out leakage flag");
  const held = Array.isArray(m.excludedHeldOutProbeIds) ? m.excludedHeldOutProbeIds.map(String) : [];
  const train = Array.isArray(m.trainingProbeIds) ? m.trainingProbeIds.map(String) : [];
  if (held.length !== 20) reasons.push("expected 20 excluded held-out probes");
  if (train.some((t) => held.includes(t))) reasons.push("held-out probe present in training ids");
  if (!Array.isArray(m.classes) || m.classes.length !== 4) reasons.push("expected 4 class calibrations");
  else {
    for (const c of m.classes) {
      if (!isRecord(c) || !Array.isArray(c.knots) || !Array.isArray(c.segments)) { reasons.push("class calibration malformed"); continue; }
      const knots = c.knots as unknown[];
      for (const k of knots) {
        if (!isRecord(k) || (k.split !== "ENDPOINT" && k.split !== "TRAIN")) reasons.push("non-training knot in " + String(c.classId));
        if (isRecord(k) && held.includes(String(c.classId) + ":" + String(k.probeId))) reasons.push("held-out knot in " + String(c.classId));
      }
      const ds = c.domainSelection;
      if (!isRecord(ds)) reasons.push("domain selection missing");
      else {
        const expected = Number(ds.logCostRatioCvMse) < Number(ds.costRatioCvMse) ? "LOG_COST_RATIO" : "COST_RATIO";
        if (ds.selectedDomain !== expected || c.selectedDomain !== expected) reasons.push("domain selection inconsistent in " + String(c.classId));
      }
      for (const s of c.segments as unknown[]) {
        if (!isRecord(s)) { reasons.push("segment malformed"); continue; }
        const ds0 = Number(s.toSurface) - Number(s.fromSurface);
        const slope = (Number(s.toCostRatio) - Number(s.fromCostRatio)) / ds0;
        if (Math.abs(slope - Number(s.costRatioSecantSlope)) > 1e-9) reasons.push("secant slope inconsistent in " + String(c.classId));
      }
      const cb: Record<string, unknown> = { ...c };
      delete cb.calibrationSha256;
      if (sha256Json(cb) !== c.calibrationSha256) reasons.push("class calibration seal mismatch " + String(c.classId));
    }
    const digest = sha256Json((m.classes as unknown[]).map((c) => (isRecord(c) ? c.calibrationSha256 : null)));
    if (digest !== m.calibrationDigestSha256) reasons.push("calibration digest mismatch");
  }
  const te = m.trainingExactness;
  if (!isRecord(te) || te.allTrainingProbesExactBySha256 !== true) reasons.push("training exactness not verified");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false || vs.mode !== "SIMULATION_ONLY") reasons.push("virtual silicon posture violated");
  const vm = m.virtualMaterialModel;
  if (!isRecord(vm) || vm.physicalMaterialClaimed !== false || vm.physicalSiliconRequired !== false) reasons.push("virtual material posture violated");
  const seal = m.m433CalibratorManifestSha256;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sealM433(m) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
