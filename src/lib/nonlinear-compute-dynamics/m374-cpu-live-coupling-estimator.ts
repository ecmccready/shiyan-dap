/**
 * M374 - CPU_LIVE Coupling Estimator (Pass 2, PR 2 of 5, M368-M387
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine).
 *
 * Measurement-driven parameter estimator for the nonlinear coupling term K(X)
 * in the multiscale compute dynamics
 *
 *   dX/dt = F(X, U) + K(X),    X = [C, M, B, L, P]
 *
 * K(X) is a Schwarzschild-inspired quadratic coupling: squared terms X_i^2
 * (the u^2 analogue) and bilinear cross-scale terms X_i X_j.
 *
 * Calibration data comes strictly from the live M254 Blackwell-Reference
 * 4-Class Benchmark Suite executed on CPU_LIVE (8 observations: 4 classes x
 * baseline/structured schedule). The estimator is a deterministic two-stage
 * regularized (ridge) least-squares fit:
 *
 *   1. linear model    y_lin = w0 + w . X                    (drift proxy F)
 *   2. residual        r     = y - y_lin                     (CPU_LIVE residual)
 *   3. coupling model  K(X)  = theta . [X_i^2, X_i X_j]      fitted to r
 *   4. nonlinear model y_nl  = y_lin + K(X)
 *
 * where y = deterministic schedule units / baseline units.
 *
 * Identifiability honesty: with only the two M254 schedules, the policy
 * coordinate P is binary (0 or 1), so P^2 = P and the pure P^2 coefficient is
 * not separately identifiable from the linear P term. The estimator reports
 * this explicitly; the identified nonlinear content is carried by the
 * cross-scale terms P*C, P*M, P*B, P*L and by squares of continuous pressures.
 *
 * Generalization is reported with leave-one-out cross-validation. Nothing here
 * is measured on a GPU; no GPU / Blackwell / HBM / RDMA number is produced.
 * Host wall-clock timings are kept strictly outside every SHA-256 digest.
 *
 * Self-contained: depends only on node:crypto and the live M254 suite.
 */

import { createHash } from "node:crypto";
import {
  BENCHMARK_CLASS_IDS,
  M254_HONESTY_FOOTER,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
  type BenchmarkClassResult,
} from "../production-execution/blackwell-reference-suite";

export const M374_CONTRACT = "aethel.nonlinear-compute-dynamics.cpu-live-coupling-estimator/1" as const;
export const M374_MILESTONE = "M374" as const;
export const M374_SCHEMA_VERSION = "m374-cpu-live-coupling-estimator-v1" as const;
export const M374_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const STATE_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export type StateVector = readonly [number, number, number, number, number];

export const LINEAR_FEATURE_NAMES = Object.freeze(["1", "C", "M", "B", "L", "P"] as const);
export const COUPLING_FEATURE_NAMES = Object.freeze([
  "C^2",
  "M^2",
  "B^2",
  "L^2",
  "P^2",
  "C*M",
  "C*B",
  "C*L",
  "C*P",
  "M*B",
  "M*L",
  "M*P",
  "B*L",
  "B*P",
  "L*P",
] as const);

export const RIDGE_LAMBDA_LINEAR = 0.001 as const;
export const RIDGE_LAMBDA_COUPLING = 0.1 as const;

export type ScheduleId = "baseline" | "structured";

export class EstimatorValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EstimatorValidationError";
  }
}

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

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

function saturate(x: number): number {
  if (!Number.isFinite(x) || x < 0) throw new EstimatorValidationError("invalid state mapping input " + String(x));
  return x / (1 + x);
}

// ---------------------------------------------------------------------------
// Observations (same canonical mapping as the M373 observation adapter)
// ---------------------------------------------------------------------------

export interface CalibrationObservation {
  readonly observationId: string;
  readonly classId: BenchmarkClassId;
  readonly schedule: ScheduleId;
  readonly state: StateVector;
  readonly observedCostRatio: number;
  readonly exactnessVerified: boolean;
}

export interface ObservationSet {
  readonly m254SuiteManifestSha256: string;
  readonly observations: readonly CalibrationObservation[];
  readonly excludedWallClockTelemetry: readonly Readonly<{
    classId: BenchmarkClassId;
    includedInDigest: false;
    baselineMs: number;
    structuredMs: number;
  }>[];
}

function intrinsic(result: BenchmarkClassResult): readonly [number, number, number, number] {
  const f = result.fingerprint11D.values;
  return [
    round12(saturate(f.computeIntensityFlopsPerByte)),
    round12(Math.min(1, Math.max(0, f.cacheHierarchyPressure))),
    round12(saturate(f.communicationVolumeBytes / Math.max(1, f.memoryFootprintBytes))),
    round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
  ];
}

/** Run live M254 on CPU_LIVE and build the 8 canonical calibration observations. */
export function collectCpuLiveObservations(): ObservationSet {
  const suite = runBlackwellReferenceSuite();
  const observations: CalibrationObservation[] = [];
  for (const classId of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === classId);
    if (c === undefined || c.substrate !== "CPU_LIVE") {
      throw new EstimatorValidationError("M254 class missing or not CPU_LIVE: " + classId);
    }
    const [C, M, B, L] = intrinsic(c);
    const u = c.deterministicBenchmarkUnits;
    if (!(u.baselineUnits > 0)) throw new EstimatorValidationError("non-positive baseline units for " + classId);
    observations.push(
      Object.freeze({
        observationId: classId + ":baseline",
        classId,
        schedule: "baseline" as const,
        state: Object.freeze([C, M, B, L, 0]) as StateVector,
        observedCostRatio: 1,
        exactnessVerified: c.exactness.exactnessVerified,
      }),
      Object.freeze({
        observationId: classId + ":structured",
        classId,
        schedule: "structured" as const,
        state: Object.freeze([C, M, B, L, 1]) as StateVector,
        observedCostRatio: round12(u.structuredUnits / u.baselineUnits),
        exactnessVerified: c.exactness.exactnessVerified,
      }),
    );
  }
  return Object.freeze({
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    observations: Object.freeze(observations),
    excludedWallClockTelemetry: Object.freeze(
      suite.classes.map((c) =>
        Object.freeze({
          classId: c.classId,
          includedInDigest: false as const,
          baselineMs: c.liveCpuTimingMs.baselineMs,
          structuredMs: c.liveCpuTimingMs.structuredMs,
        }),
      ),
    ),
  });
}

// ---------------------------------------------------------------------------
// Features and ridge regression
// ---------------------------------------------------------------------------

export function linearFeatures(x: StateVector): number[] {
  return [1, x[0], x[1], x[2], x[3], x[4]];
}

export function couplingFeatures(x: StateVector): number[] {
  const out: number[] = [];
  for (let i = 0; i < 5; i++) out.push(x[i] * x[i]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push(x[i] * x[j]);
  return out;
}

export function dot(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new EstimatorValidationError("dot product length mismatch");
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Solve A x = b by Gaussian elimination with partial pivoting (deterministic). */
function solveLinearSystem(a: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const m: number[][] = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-15) throw new EstimatorValidationError("singular normal matrix");
    const tmp = m[col];
    m[col] = m[pivot];
    m[pivot] = tmp;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r][col] / m[col][col];
      for (let k = col; k <= n; k++) m[r][k] -= factor * m[col][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Ridge regression; the intercept column (index 0) is not penalized when hasIntercept. */
export function ridgeFit(
  features: readonly (readonly number[])[],
  targets: readonly number[],
  lambda: number,
  hasIntercept: boolean,
): number[] {
  if (features.length === 0 || features.length !== targets.length) {
    throw new EstimatorValidationError("ridge fit requires matching non-empty features and targets");
  }
  if (!Number.isFinite(lambda) || lambda < 0) throw new EstimatorValidationError("ridge lambda must be finite and >= 0");
  const p = features[0].length;
  const ata: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const aty: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < features.length; i++) {
    const row = features[i];
    if (row.length !== p || !row.every((v) => Number.isFinite(v)) || !Number.isFinite(targets[i])) {
      throw new EstimatorValidationError("non-finite or ragged design row");
    }
    for (let j = 0; j < p; j++) {
      aty[j] += row[j] * targets[i];
      for (let k = 0; k < p; k++) ata[j][k] += row[j] * row[k];
    }
  }
  for (let j = hasIntercept ? 1 : 0; j < p; j++) ata[j][j] += lambda;
  return solveLinearSystem(ata, aty);
}

export interface FittedCouplingModel {
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
  readonly ridgeLambdaLinear: number;
  readonly ridgeLambdaCoupling: number;
}

export function fitCouplingModel(
  observations: readonly CalibrationObservation[],
  lambdaLinear: number = RIDGE_LAMBDA_LINEAR,
  lambdaCoupling: number = RIDGE_LAMBDA_COUPLING,
): FittedCouplingModel {
  const y = observations.map((o) => o.observedCostRatio);
  const linearCoefficients = ridgeFit(observations.map((o) => linearFeatures(o.state)), y, lambdaLinear, true);
  const residuals = observations.map((o, i) => y[i] - dot(linearCoefficients, linearFeatures(o.state)));
  const couplingCoefficients = ridgeFit(observations.map((o) => couplingFeatures(o.state)), residuals, lambdaCoupling, false);
  return Object.freeze({
    linearCoefficients: Object.freeze(linearCoefficients),
    couplingCoefficients: Object.freeze(couplingCoefficients),
    ridgeLambdaLinear: lambdaLinear,
    ridgeLambdaCoupling: lambdaCoupling,
  });
}

export function predictLinear(model: FittedCouplingModel, x: StateVector): number {
  return dot(model.linearCoefficients, linearFeatures(x));
}

export function evaluateCoupling(model: FittedCouplingModel, x: StateVector): number {
  return dot(model.couplingCoefficients, couplingFeatures(x));
}

export function predictNonlinear(model: FittedCouplingModel, x: StateVector): number {
  return predictLinear(model, x) + evaluateCoupling(model, x);
}

function rmse(errors: readonly number[]): number {
  if (errors.length === 0) return Number.NaN;
  return Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length);
}

export interface LooResult {
  readonly linearLooRmse: number;
  readonly nonlinearLooRmse: number;
  readonly folds: readonly Readonly<{ observationId: string; linearPrediction: number; nonlinearPrediction: number; observed: number }>[];
}

export function leaveOneOut(
  observations: readonly CalibrationObservation[],
  lambdaLinear: number = RIDGE_LAMBDA_LINEAR,
  lambdaCoupling: number = RIDGE_LAMBDA_COUPLING,
): LooResult {
  const linErr: number[] = [];
  const nlErr: number[] = [];
  const folds: { observationId: string; linearPrediction: number; nonlinearPrediction: number; observed: number }[] = [];
  for (let h = 0; h < observations.length; h++) {
    const train = observations.filter((_, i) => i !== h);
    const model = fitCouplingModel(train, lambdaLinear, lambdaCoupling);
    const held = observations[h];
    const pl = predictLinear(model, held.state);
    const pn = predictNonlinear(model, held.state);
    linErr.push(pl - held.observedCostRatio);
    nlErr.push(pn - held.observedCostRatio);
    folds.push({
      observationId: held.observationId,
      linearPrediction: round12(pl),
      nonlinearPrediction: round12(pn),
      observed: held.observedCostRatio,
    });
  }
  return Object.freeze({ linearLooRmse: round12(rmse(linErr)), nonlinearLooRmse: round12(rmse(nlErr)), folds: Object.freeze(folds) });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface ResidualRow {
  readonly observationId: string;
  readonly state: StateVector;
  readonly observedCostRatio: number;
  readonly linearPrediction: number;
  readonly cpuLiveResidual: number;
  readonly couplingEstimate: number;
  readonly nonlinearPrediction: number;
  readonly nonlinearResidual: number;
}

export interface M374CouplingManifest {
  readonly schemaVersion: typeof M374_SCHEMA_VERSION;
  readonly contract: typeof M374_CONTRACT;
  readonly milestone: typeof M374_MILESTONE;
  readonly sequence: typeof M374_SEQUENCE;
  readonly substrate: "CPU_LIVE";
  readonly dynamicsForm: "dX/dt = F(X, U) + K(X)";
  readonly couplingForm: "K(X) = sum_i theta_ii X_i^2 + sum_{i<j} theta_ij X_i X_j (Schwarzschild-inspired quadratic coupling)";
  readonly estimator: "DETERMINISTIC_TWO_STAGE_RIDGE_LEAST_SQUARES";
  readonly calibrationSource: Readonly<{
    milestone: "M254";
    suiteManifestSha256: string;
    observationCount: number;
    calibrationDataOrigin: "LIVE_CPU_LIVE_M254_4_CLASS_BENCHMARK_RESIDUALS_ONLY";
    syntheticObservationsUsed: false;
  }>;
  readonly linearFeatureNames: typeof LINEAR_FEATURE_NAMES;
  readonly couplingFeatureNames: typeof COUPLING_FEATURE_NAMES;
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
  readonly ridgeLambdaLinear: number;
  readonly ridgeLambdaCoupling: number;
  readonly residuals: readonly ResidualRow[];
  readonly fit: Readonly<{
    linearRmse: number;
    nonlinearRmse: number;
    nonlinearImprovesInSampleFit: boolean;
    linearLooRmse: number;
    nonlinearLooRmse: number;
    nonlinearImprovesLeaveOneOut: boolean;
  }>;
  readonly identifiability: Readonly<{
    policyCoordinateBinaryInCalibration: boolean;
    pSquaredSeparatelyIdentifiable: boolean;
    note: string;
  }>;
  readonly coefficientsSha256: string;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: ObservationSet["excludedWallClockTelemetry"];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    acquisitionGate: "LOCKED (0 of 5)";
  }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: typeof HONESTY_FOOTER;
  readonly m374CouplingManifestSha256: string;
}

export function buildCouplingManifest(set: ObservationSet): M374CouplingManifest {
  const obs = set.observations;
  if (obs.length < LINEAR_FEATURE_NAMES.length + 1) throw new EstimatorValidationError("too few calibration observations");
  if (!obs.every((o) => o.exactnessVerified)) throw new EstimatorValidationError("unverified observation cannot calibrate K(X)");
  const model = fitCouplingModel(obs);
  const rows: ResidualRow[] = obs.map((o) => {
    const lin = predictLinear(model, o.state);
    const k = evaluateCoupling(model, o.state);
    return Object.freeze({
      observationId: o.observationId,
      state: o.state,
      observedCostRatio: o.observedCostRatio,
      linearPrediction: round12(lin),
      cpuLiveResidual: round12(o.observedCostRatio - lin),
      couplingEstimate: round12(k),
      nonlinearPrediction: round12(lin + k),
      nonlinearResidual: round12(o.observedCostRatio - lin - k),
    });
  });
  const linearRmse = round12(rmse(rows.map((r) => r.cpuLiveResidual)));
  const nonlinearRmse = round12(rmse(rows.map((r) => r.nonlinearResidual)));
  const loo = leaveOneOut(obs);
  const policyValues = new Set(obs.map((o) => o.state[4]));
  const binary = [...policyValues].every((p) => p === 0 || p === 1);
  const linearCoefficients = Object.freeze(model.linearCoefficients.map(round12));
  const couplingCoefficients = Object.freeze(model.couplingCoefficients.map(round12));
  const body = {
    schemaVersion: M374_SCHEMA_VERSION,
    contract: M374_CONTRACT,
    milestone: M374_MILESTONE,
    sequence: M374_SEQUENCE,
    substrate: "CPU_LIVE" as const,
    dynamicsForm: "dX/dt = F(X, U) + K(X)" as const,
    couplingForm:
      "K(X) = sum_i theta_ii X_i^2 + sum_{i<j} theta_ij X_i X_j (Schwarzschild-inspired quadratic coupling)" as const,
    estimator: "DETERMINISTIC_TWO_STAGE_RIDGE_LEAST_SQUARES" as const,
    calibrationSource: Object.freeze({
      milestone: "M254" as const,
      suiteManifestSha256: set.m254SuiteManifestSha256,
      observationCount: obs.length,
      calibrationDataOrigin: "LIVE_CPU_LIVE_M254_4_CLASS_BENCHMARK_RESIDUALS_ONLY" as const,
      syntheticObservationsUsed: false as const,
    }),
    linearFeatureNames: LINEAR_FEATURE_NAMES,
    couplingFeatureNames: COUPLING_FEATURE_NAMES,
    linearCoefficients,
    couplingCoefficients,
    ridgeLambdaLinear: model.ridgeLambdaLinear,
    ridgeLambdaCoupling: model.ridgeLambdaCoupling,
    residuals: Object.freeze(rows),
    fit: Object.freeze({
      linearRmse,
      nonlinearRmse,
      nonlinearImprovesInSampleFit: nonlinearRmse < linearRmse,
      linearLooRmse: loo.linearLooRmse,
      nonlinearLooRmse: loo.nonlinearLooRmse,
      nonlinearImprovesLeaveOneOut: loo.nonlinearLooRmse < loo.linearLooRmse,
    }),
    identifiability: Object.freeze({
      policyCoordinateBinaryInCalibration: binary,
      pSquaredSeparatelyIdentifiable: !binary,
      note: binary
        ? "P is binary (0/1) across the two M254 schedules, so P^2 = P; the pure P^2 coefficient is not separately identifiable and the identified nonlinear content is carried by cross-scale terms."
        : "P takes non-binary values; P^2 is separately identifiable.",
    }),
    coefficientsSha256: sha256Json({ linearCoefficients, couplingCoefficients }),
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    commercialPosture: Object.freeze({
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: set.excludedWallClockTelemetry,
    m374CouplingManifestSha256: sha256Json(body),
  });
}

export function runM374CouplingEstimator(): M374CouplingManifest {
  return buildCouplingManifest(collectCpuLiveObservations());
}

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

/** Fail-closed verifier: recomputes coefficient and manifest seals and checks honesty invariants. */
export function verifyM374CouplingManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { ok: false, reasons: ["manifest is not an object"] };
  }
  const m = candidate as Record<string, unknown>;
  if (m.schemaVersion !== M374_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.milestone !== M374_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall clock must be excluded");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const lin = m.linearCoefficients;
  const cpl = m.couplingCoefficients;
  if (!Array.isArray(lin) || lin.length !== LINEAR_FEATURE_NAMES.length || !lin.every((v: unknown) => typeof v === "number" && Number.isFinite(v))) {
    reasons.push("linear coefficients invalid");
  }
  if (!Array.isArray(cpl) || cpl.length !== COUPLING_FEATURE_NAMES.length || !cpl.every((v: unknown) => typeof v === "number" && Number.isFinite(v))) {
    reasons.push("coupling coefficients invalid");
  }
  if (Array.isArray(lin) && Array.isArray(cpl)) {
    if (sha256Json({ linearCoefficients: lin, couplingCoefficients: cpl }) !== m.coefficientsSha256) {
      reasons.push("coefficient seal mismatch");
    }
  }
  const src = m.calibrationSource as Record<string, unknown> | undefined;
  if (!src || src.calibrationDataOrigin !== "LIVE_CPU_LIVE_M254_4_CLASS_BENCHMARK_RESIDUALS_ONLY" || src.syntheticObservationsUsed !== false) {
    reasons.push("calibration source invalid");
  }
  const vs = m.virtualSiliconEvidence as Record<string, unknown> | undefined;
  if (!vs || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
    reasons.push("virtual silicon containment violated");
  }
  const cp = m.commercialPosture as Record<string, unknown> | undefined;
  if (!cp || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false) {
    reasons.push("commercial posture violated");
  }
  const hp = m.hardwarePosture as Record<string, unknown> | undefined;
  if (!hp || hp.fabricatedHardwareNumbers !== false || hp.gpuAvailability !== "NOT_AVAILABLE") {
    reasons.push("hardware posture violated");
  }
  const rows = m.residuals;
  if (!Array.isArray(rows) || rows.length !== 8) reasons.push("residual row count mismatch");
  else {
    for (const r of rows as Record<string, unknown>[]) {
      const nums = [r.observedCostRatio, r.linearPrediction, r.cpuLiveResidual, r.couplingEstimate, r.nonlinearPrediction, r.nonlinearResidual];
      if (!nums.every((v) => typeof v === "number" && Number.isFinite(v))) reasons.push("non-finite residual row");
      if ("baselineMs" in r || "structuredMs" in r) reasons.push("wall-clock telemetry inside residual row");
    }
  }
  const seal = m.m374CouplingManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m374CouplingManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
