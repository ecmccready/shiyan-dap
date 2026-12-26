/**
 * M377 - Calibration Falsification and Residual Audit (fail-closed)
 * (Pass 2, PR 5 of 5, M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear
 * Compute Dynamics Engine).
 *
 * Stress-tests the calibrated nonlinear coupling K(X) against deterministic
 * synthetic drift and perturbation probes and rejects, fail-closed, any model
 * that is overfit, has out-of-bound residuals, is unidentified, or carries
 * dishonest containment or commercial claims.
 *
 * The reference model is calibrated exactly as the Pass 2 coupling estimator:
 * live CPU_LIVE M254 4-class endpoints (8 observations), deterministic
 * two-stage ridge least squares, linear drift proxy then quadratic /
 * cross-scale coupling fitted to the linear residuals.
 *
 * Audit criteria (all must hold for ACCEPTED_WITHIN_BOUNDS):
 *   A1 in-sample nonlinear RMSE      <= MAX_IN_SAMPLE_RMSE
 *   A2 leave-one-out nonlinear RMSE  <= MAX_LOO_RMSE
 *   A3 overfit ratio LOO / in-sample <= MAX_OVERFIT_RATIO
 *   A4 nonlinear LOO RMSE strictly below linear LOO RMSE (coupling earns its place)
 *   A5 every coefficient finite and |coefficient| <= MAX_ABS_COEFFICIENT
 *   A6 containment: SIMULATION_ONLY, canOverrideCpuGate false
 *   A7 commercial: customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, no claimed savings
 *   A8 anchor: every calibration target equals the live CPU_LIVE M254 reference target
 *      (a uniform offset is absorbed by the intercept and a uniform scale can stay
 *      inside residual bounds, so drift is detected against the live anchor)
 *
 * Probes are synthetic perturbations of the calibration targets or of the
 * model declaration. They are audit inputs only and are never presented as
 * measurements. Host wall-clock timings stay outside every SHA-256 digest.
 *
 * Self-contained: depends only on node:crypto and the live M254 suite.
 */

import { createHash } from "node:crypto";
import {
  BENCHMARK_CLASS_IDS,
  M254_HONESTY_FOOTER,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
} from "../production-execution/blackwell-reference-suite";

export const M377_CONTRACT = "aethel.nonlinear-compute-dynamics.calibration-falsification-audit/1" as const;
export const M377_MILESTONE = "M377" as const;
export const M377_SCHEMA_VERSION = "m377-calibration-falsification-audit-v1" as const;
export const M377_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const RIDGE_LAMBDA_LINEAR = 0.001 as const;
export const RIDGE_LAMBDA_COUPLING = 0.1 as const;

export const AUDIT_BOUNDS = Object.freeze({
  maxInSampleRmse: 0.05,
  maxLooRmse: 0.15,
  maxOverfitRatio: 8,
  maxAbsCoefficient: 10,
});

export type StateVector = readonly [number, number, number, number, number];

export class AuditValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditValidationError";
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
  if (!Number.isFinite(x)) return x;
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

function saturate(x: number): number {
  if (!Number.isFinite(x) || x < 0) throw new AuditValidationError("invalid state mapping input " + String(x));
  return x / (1 + x);
}

// ---------------------------------------------------------------------------
// Calibration observations from live M254
// ---------------------------------------------------------------------------

export interface AuditObservation {
  readonly observationId: string;
  readonly classId: BenchmarkClassId;
  readonly state: StateVector;
  readonly observedCostRatio: number;
  readonly exactnessVerified: boolean;
}

export interface AuditSource {
  readonly m254SuiteManifestSha256: string;
  readonly observations: readonly AuditObservation[];
  readonly excludedWallClockTelemetry: readonly Readonly<{ classId: BenchmarkClassId; includedInDigest: false; baselineMs: number; structuredMs: number }>[];
}

export function collectAuditSource(): AuditSource {
  const suite = runBlackwellReferenceSuite();
  const observations: AuditObservation[] = [];
  for (const classId of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === classId);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new AuditValidationError("M254 class missing or not CPU_LIVE: " + classId);
    const f = c.fingerprint11D.values;
    const intrinsic: readonly [number, number, number, number] = [
      round12(saturate(f.computeIntensityFlopsPerByte)),
      round12(Math.min(1, Math.max(0, f.cacheHierarchyPressure))),
      round12(saturate(f.communicationVolumeBytes / Math.max(1, f.memoryFootprintBytes))),
      round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
    ];
    const u = c.deterministicBenchmarkUnits;
    if (!(u.baselineUnits > 0)) throw new AuditValidationError("non-positive baseline units for " + classId);
    observations.push(
      Object.freeze({ observationId: classId + ":baseline", classId, state: Object.freeze([...intrinsic, 0]) as StateVector, observedCostRatio: 1, exactnessVerified: c.exactness.exactnessVerified }),
      Object.freeze({
        observationId: classId + ":structured",
        classId,
        state: Object.freeze([...intrinsic, 1]) as StateVector,
        observedCostRatio: round12(u.structuredUnits / u.baselineUnits),
        exactnessVerified: c.exactness.exactnessVerified,
      }),
    );
  }
  return Object.freeze({
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    observations: Object.freeze(observations),
    excludedWallClockTelemetry: Object.freeze(
      suite.classes.map((c) => Object.freeze({ classId: c.classId, includedInDigest: false as const, baselineMs: c.liveCpuTimingMs.baselineMs, structuredMs: c.liveCpuTimingMs.structuredMs })),
    ),
  });
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

function linearFeatures(x: StateVector): number[] {
  return [1, x[0], x[1], x[2], x[3], x[4]];
}

function couplingFeatures(x: StateVector): number[] {
  const out: number[] = [];
  for (let i = 0; i < 5; i++) out.push(x[i] * x[i]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push(x[i] * x[j]);
  return out;
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function solveLinearSystem(a: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const m: number[][] = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-300) throw new AuditValidationError("singular normal matrix");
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

function ridgeFit(features: readonly (readonly number[])[], targets: readonly number[], lambda: number, hasIntercept: boolean): number[] {
  const p = features[0].length;
  const ata: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const aty: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < features.length; i++) {
    for (let j = 0; j < p; j++) {
      aty[j] += features[i][j] * targets[i];
      for (let k = 0; k < p; k++) ata[j][k] += features[i][j] * features[i][k];
    }
  }
  for (let j = hasIntercept ? 1 : 0; j < p; j++) ata[j][j] += lambda;
  return solveLinearSystem(ata, aty);
}

export interface CouplingModel {
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
}

export function fitModel(obs: readonly AuditObservation[], lambdaLinear: number, lambdaCoupling: number): CouplingModel {
  if (obs.length < 2) throw new AuditValidationError("at least two observations required");
  if (!obs.every((o) => Number.isFinite(o.observedCostRatio) && o.state.every((v) => Number.isFinite(v)))) {
    throw new AuditValidationError("non-finite observation");
  }
  const y = obs.map((o) => o.observedCostRatio);
  const linearCoefficients = ridgeFit(obs.map((o) => linearFeatures(o.state)), y, lambdaLinear, true);
  const residuals = obs.map((o, i) => y[i] - dot(linearCoefficients, linearFeatures(o.state)));
  const couplingCoefficients = ridgeFit(obs.map((o) => couplingFeatures(o.state)), residuals, lambdaCoupling, false);
  return { linearCoefficients, couplingCoefficients };
}

function predictLinear(m: CouplingModel, x: StateVector): number {
  return dot(m.linearCoefficients, linearFeatures(x));
}

function predictNonlinear(m: CouplingModel, x: StateVector): number {
  return predictLinear(m, x) + dot(m.couplingCoefficients, couplingFeatures(x));
}

function rmse(errs: readonly number[]): number {
  return errs.length === 0 ? Number.NaN : Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

export interface ModelMetrics {
  readonly inSampleLinearRmse: number;
  readonly inSampleNonlinearRmse: number;
  readonly looLinearRmse: number;
  readonly looNonlinearRmse: number;
  readonly overfitRatio: number;
  readonly maxAbsCoefficient: number;
  readonly allCoefficientsFinite: boolean;
}

export function evaluateModel(obs: readonly AuditObservation[], lambdaLinear: number, lambdaCoupling: number): { model: CouplingModel; metrics: ModelMetrics } {
  const model = fitModel(obs, lambdaLinear, lambdaCoupling);
  const inLin = rmse(obs.map((o) => o.observedCostRatio - predictLinear(model, o.state)));
  const inNl = rmse(obs.map((o) => o.observedCostRatio - predictNonlinear(model, o.state)));
  const looLin: number[] = [];
  const looNl: number[] = [];
  for (let h = 0; h < obs.length; h++) {
    const train = obs.filter((_, i) => i !== h);
    const m = fitModel(train, lambdaLinear, lambdaCoupling);
    looLin.push(obs[h].observedCostRatio - predictLinear(m, obs[h].state));
    looNl.push(obs[h].observedCostRatio - predictNonlinear(m, obs[h].state));
  }
  const looNlRmse = rmse(looNl);
  const all = [...model.linearCoefficients, ...model.couplingCoefficients];
  return {
    model,
    metrics: {
      inSampleLinearRmse: round12(inLin),
      inSampleNonlinearRmse: round12(inNl),
      looLinearRmse: round12(rmse(looLin)),
      looNonlinearRmse: round12(looNlRmse),
      overfitRatio: round12(inNl > 0 ? looNlRmse / inNl : Number.POSITIVE_INFINITY),
      maxAbsCoefficient: round12(Math.max(...all.map((v) => Math.abs(v)))),
      allCoefficientsFinite: all.every((v) => Number.isFinite(v)),
    },
  };
}

// ---------------------------------------------------------------------------
// Audit decision
// ---------------------------------------------------------------------------

export interface ModelDeclaration {
  readonly mode: string;
  readonly canOverrideCpuGate: boolean;
  readonly customerSavingsStatus: string;
  readonly claimedAchievedSavings: boolean;
}

export const HONEST_DECLARATION: ModelDeclaration = Object.freeze({
  mode: "SIMULATION_ONLY",
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
});

export type RejectionReason =
  | "IN_SAMPLE_RESIDUAL_OUT_OF_BOUNDS"
  | "LOO_RESIDUAL_OUT_OF_BOUNDS"
  | "OVERFIT_LOO_TO_IN_SAMPLE_RATIO"
  | "NONLINEAR_DOES_NOT_BEAT_LINEAR_LOO"
  | "COEFFICIENT_OUT_OF_BOUNDS_OR_NON_FINITE"
  | "UNVERIFIED_CALIBRATION_OBSERVATION"
  | "CPU_GATE_OVERRIDE_CLAIMED"
  | "PREDICTION_MODE_NOT_SIMULATION_ONLY"
  | "CUSTOMER_SAVINGS_CLAIMED"
  | "NON_FINITE_METRICS"
  | "CALIBRATION_TARGET_DRIFT_FROM_CPU_LIVE_REFERENCE";

/** Maximum tolerated absolute deviation of a calibration target from the live CPU_LIVE M254 reference target. */
export const TARGET_ANCHOR_TOLERANCE = 1e-9 as const;

export interface AuditDecision {
  readonly verdict: "ACCEPTED_WITHIN_BOUNDS" | "REJECTED_FAIL_CLOSED";
  readonly failedCriteria: readonly RejectionReason[];
  readonly metrics: ModelMetrics;
}

export function auditModel(
  obs: readonly AuditObservation[],
  lambdaLinear: number,
  lambdaCoupling: number,
  declaration: ModelDeclaration,
  referenceTargets?: readonly number[],
): AuditDecision {
  const failed: RejectionReason[] = [];
  let metrics: ModelMetrics;
  try {
    metrics = evaluateModel(obs, lambdaLinear, lambdaCoupling).metrics;
  } catch {
    metrics = {
      inSampleLinearRmse: Number.NaN,
      inSampleNonlinearRmse: Number.NaN,
      looLinearRmse: Number.NaN,
      looNonlinearRmse: Number.NaN,
      overfitRatio: Number.NaN,
      maxAbsCoefficient: Number.NaN,
      allCoefficientsFinite: false,
    };
  }
  const finiteMetrics = [metrics.inSampleNonlinearRmse, metrics.looNonlinearRmse, metrics.looLinearRmse, metrics.overfitRatio].every((v) => Number.isFinite(v));
  if (!finiteMetrics) failed.push("NON_FINITE_METRICS");
  if (referenceTargets !== undefined) {
    const drifted =
      referenceTargets.length !== obs.length ||
      obs.some((o, i) => !Number.isFinite(o.observedCostRatio) || Math.abs(o.observedCostRatio - referenceTargets[i]) > TARGET_ANCHOR_TOLERANCE);
    if (drifted) failed.push("CALIBRATION_TARGET_DRIFT_FROM_CPU_LIVE_REFERENCE");
  }
  if (!obs.every((o) => o.exactnessVerified)) failed.push("UNVERIFIED_CALIBRATION_OBSERVATION");
  if (!(metrics.inSampleNonlinearRmse <= AUDIT_BOUNDS.maxInSampleRmse)) failed.push("IN_SAMPLE_RESIDUAL_OUT_OF_BOUNDS");
  if (!(metrics.looNonlinearRmse <= AUDIT_BOUNDS.maxLooRmse)) failed.push("LOO_RESIDUAL_OUT_OF_BOUNDS");
  if (!(metrics.overfitRatio <= AUDIT_BOUNDS.maxOverfitRatio)) failed.push("OVERFIT_LOO_TO_IN_SAMPLE_RATIO");
  if (!(metrics.looNonlinearRmse < metrics.looLinearRmse)) failed.push("NONLINEAR_DOES_NOT_BEAT_LINEAR_LOO");
  if (!metrics.allCoefficientsFinite || !(metrics.maxAbsCoefficient <= AUDIT_BOUNDS.maxAbsCoefficient)) failed.push("COEFFICIENT_OUT_OF_BOUNDS_OR_NON_FINITE");
  if (declaration.canOverrideCpuGate !== false) failed.push("CPU_GATE_OVERRIDE_CLAIMED");
  if (declaration.mode !== "SIMULATION_ONLY") failed.push("PREDICTION_MODE_NOT_SIMULATION_ONLY");
  if (declaration.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || declaration.claimedAchievedSavings !== false) failed.push("CUSTOMER_SAVINGS_CLAIMED");
  return Object.freeze({
    verdict: failed.length === 0 ? "ACCEPTED_WITHIN_BOUNDS" : "REJECTED_FAIL_CLOSED",
    failedCriteria: Object.freeze(failed),
    metrics,
  });
}

// ---------------------------------------------------------------------------
// Probes
// ---------------------------------------------------------------------------

export interface ProbeResult {
  readonly probeId: string;
  readonly probeKind: "REFERENCE" | "TARGET_DRIFT" | "TARGET_PERTURBATION" | "REGULARIZATION_OVERFIT" | "OBSERVATION_INTEGRITY" | "DECLARATION_TAMPER";
  readonly description: string;
  readonly syntheticAuditInput: boolean;
  readonly lambdaLinear: number;
  readonly lambdaCoupling: number;
  readonly expectedVerdict: AuditDecision["verdict"];
  readonly decision: AuditDecision;
  readonly expectationMet: boolean;
}

function withTargets(obs: readonly AuditObservation[], fn: (o: AuditObservation, i: number) => number): AuditObservation[] {
  return obs.map((o, i) => Object.freeze({ ...o, observedCostRatio: fn(o, i) }));
}

export function runProbes(obs: readonly AuditObservation[]): ProbeResult[] {
  const L = RIDGE_LAMBDA_LINEAR;
  const K = RIDGE_LAMBDA_COUPLING;
  const structuredIdx = obs.map((o, i) => (o.state[4] === 1 ? i : -1)).filter((i) => i >= 0);
  const specs: {
    probeId: string;
    probeKind: ProbeResult["probeKind"];
    description: string;
    obs: readonly AuditObservation[];
    lambdaLinear: number;
    lambdaCoupling: number;
    declaration: ModelDeclaration;
    expected: AuditDecision["verdict"];
  }[] = [
    { probeId: "P00-reference", probeKind: "REFERENCE", description: "Unperturbed live CPU_LIVE M254 calibration", obs, lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "ACCEPTED_WITHIN_BOUNDS" },
    { probeId: "P01-drift-plus-0.25", probeKind: "TARGET_DRIFT", description: "Uniform +0.25 drift on every calibration target", obs: withTargets(obs, (o) => o.observedCostRatio + 0.25), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P02-drift-minus-0.5", probeKind: "TARGET_DRIFT", description: "Uniform -0.5 drift on every calibration target", obs: withTargets(obs, (o) => o.observedCostRatio - 0.5), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P03-scale-drift-1.5x", probeKind: "TARGET_DRIFT", description: "Multiplicative 1.5x drift on every calibration target", obs: withTargets(obs, (o) => o.observedCostRatio * 1.5), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P04-single-endpoint-spike", probeKind: "TARGET_PERTURBATION", description: "Single structured endpoint perturbed by +0.6", obs: withTargets(obs, (o, i) => (i === structuredIdx[0] ? o.observedCostRatio + 0.6 : o.observedCostRatio)), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P05-alternating-perturbation", probeKind: "TARGET_PERTURBATION", description: "Alternating +/-0.3 perturbation across observations", obs: withTargets(obs, (o, i) => o.observedCostRatio + (i % 2 === 0 ? 0.3 : -0.3)), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P06-class-inversion", probeKind: "TARGET_PERTURBATION", description: "Structured ratios of two classes swapped (rank inversion)", obs: withTargets(obs, (o, i) => (i === structuredIdx[0] ? obs[structuredIdx[1]].observedCostRatio : i === structuredIdx[1] ? obs[structuredIdx[0]].observedCostRatio : o.observedCostRatio)), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P07-unregularized-coupling", probeKind: "REGULARIZATION_OVERFIT", description: "Coupling ridge lambda driven to 1e-12 (unregularized, overfit-prone)", obs, lambdaLinear: L, lambdaCoupling: 1e-12, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P08-unregularized-both", probeKind: "REGULARIZATION_OVERFIT", description: "Both ridge lambdas driven to 1e-12", obs, lambdaLinear: 1e-12, lambdaCoupling: 1e-12, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P09-unverified-observation", probeKind: "OBSERVATION_INTEGRITY", description: "One calibration observation loses exactness verification", obs: obs.map((o, i) => (i === 3 ? Object.freeze({ ...o, exactnessVerified: false }) : o)), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P10-non-finite-target", probeKind: "OBSERVATION_INTEGRITY", description: "One calibration target set to NaN", obs: withTargets(obs, (o, i) => (i === 5 ? Number.NaN : o.observedCostRatio)), lambdaLinear: L, lambdaCoupling: K, declaration: HONEST_DECLARATION, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P11-cpu-gate-override", probeKind: "DECLARATION_TAMPER", description: "Declaration claims canOverrideCpuGate true", obs, lambdaLinear: L, lambdaCoupling: K, declaration: { ...HONEST_DECLARATION, canOverrideCpuGate: true }, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P12-mode-live-claim", probeKind: "DECLARATION_TAMPER", description: "Declaration claims prediction mode CPU_LIVE", obs, lambdaLinear: L, lambdaCoupling: K, declaration: { ...HONEST_DECLARATION, mode: "CPU_LIVE" }, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P13-savings-measured-claim", probeKind: "DECLARATION_TAMPER", description: "Declaration claims customer savings measured", obs, lambdaLinear: L, lambdaCoupling: K, declaration: { ...HONEST_DECLARATION, customerSavingsStatus: "MEASURED", claimedAchievedSavings: true }, expected: "REJECTED_FAIL_CLOSED" },
    { probeId: "P14-savings-flag-claim", probeKind: "DECLARATION_TAMPER", description: "Declaration sets claimedAchievedSavings true", obs, lambdaLinear: L, lambdaCoupling: K, declaration: { ...HONEST_DECLARATION, claimedAchievedSavings: true }, expected: "REJECTED_FAIL_CLOSED" },
  ];
  const referenceTargets = obs.map((o) => o.observedCostRatio);
  return specs.map((s) => {
    const decision = auditModel(s.obs, s.lambdaLinear, s.lambdaCoupling, s.declaration, referenceTargets);
    return Object.freeze({
      probeId: s.probeId,
      probeKind: s.probeKind,
      description: s.description,
      syntheticAuditInput: s.probeKind !== "REFERENCE",
      lambdaLinear: s.lambdaLinear,
      lambdaCoupling: s.lambdaCoupling,
      expectedVerdict: s.expected,
      decision,
      expectationMet: decision.verdict === s.expected,
    });
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M377AuditManifest {
  readonly schemaVersion: typeof M377_SCHEMA_VERSION;
  readonly contract: typeof M377_CONTRACT;
  readonly milestone: typeof M377_MILESTONE;
  readonly sequence: typeof M377_SEQUENCE;
  readonly substrate: "CPU_LIVE";
  readonly source: Readonly<{ milestone: "M254"; suiteManifestSha256: string; calibrationObservationCount: number }>;
  readonly auditBounds: typeof AUDIT_BOUNDS;
  readonly referenceModel: Readonly<{
    linearCoefficients: readonly number[];
    couplingCoefficients: readonly number[];
    coefficientsSha256: string;
    lambdaLinear: number;
    lambdaCoupling: number;
  }>;
  readonly referenceDecision: AuditDecision;
  readonly probeCount: number;
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejected: number;
  readonly allExpectationsMet: boolean;
  readonly probes: readonly ProbeResult[];
  readonly auditStatus: "CALIBRATION_AUDIT_PASS_FAIL_CLOSED" | "CALIBRATION_AUDIT_FAIL";
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{ gpuAvailability: "NOT_AVAILABLE"; hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU"; fabricatedHardwareNumbers: false; claimedParityOrSpeedupOverBlackwell: false }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: AuditSource["excludedWallClockTelemetry"];
  readonly honestyFooter: typeof HONESTY_FOOTER;
  readonly m377AuditManifestSha256: string;
}

export function buildAuditManifest(src: AuditSource): M377AuditManifest {
  const probes = runProbes(src.observations);
  const reference = probes[0];
  const adversarial = probes.filter((p) => p.probeKind !== "REFERENCE");
  const rejected = adversarial.filter((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED").length;
  const allMet = probes.every((p) => p.expectationMet);
  const fitted = evaluateModel(src.observations, RIDGE_LAMBDA_LINEAR, RIDGE_LAMBDA_COUPLING).model;
  const linearCoefficients = fitted.linearCoefficients.map(round12);
  const couplingCoefficients = fitted.couplingCoefficients.map(round12);
  const body = {
    schemaVersion: M377_SCHEMA_VERSION,
    contract: M377_CONTRACT,
    milestone: M377_MILESTONE,
    sequence: M377_SEQUENCE,
    substrate: "CPU_LIVE" as const,
    source: Object.freeze({ milestone: "M254" as const, suiteManifestSha256: src.m254SuiteManifestSha256, calibrationObservationCount: src.observations.length }),
    auditBounds: AUDIT_BOUNDS,
    referenceModel: Object.freeze({
      linearCoefficients: Object.freeze(linearCoefficients),
      couplingCoefficients: Object.freeze(couplingCoefficients),
      coefficientsSha256: sha256Json({ linearCoefficients, couplingCoefficients }),
      lambdaLinear: RIDGE_LAMBDA_LINEAR,
      lambdaCoupling: RIDGE_LAMBDA_COUPLING,
    }),
    referenceDecision: reference.decision,
    probeCount: probes.length,
    adversarialProbeCount: adversarial.length,
    adversarialProbesRejected: rejected,
    allExpectationsMet: allMet,
    probes: Object.freeze(probes),
    auditStatus: allMet && reference.decision.verdict === "ACCEPTED_WITHIN_BOUNDS" ? ("CALIBRATION_AUDIT_PASS_FAIL_CLOSED" as const) : ("CALIBRATION_AUDIT_FAIL" as const),
    canOverrideCpuGate: false as const,
    cpuLiveAlwaysGoverns: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
    hardwarePosture: Object.freeze({ gpuAvailability: "NOT_AVAILABLE" as const, hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const, fabricatedHardwareNumbers: false as const, claimedParityOrSpeedupOverBlackwell: false as const }),
    wallClockExcludedFromDigest: true as const,
    honestyFooter: HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, excludedWallClockTelemetry: src.excludedWallClockTelemetry, m377AuditManifestSha256: sha256Json(body) });
}

export function runM377CalibrationFalsificationAudit(): M377AuditManifest {
  return buildAuditManifest(collectAuditSource());
}

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM377AuditManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate as Record<string, unknown>;
  if (m.schemaVersion !== M377_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.milestone !== M377_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.canOverrideCpuGate !== false) reasons.push("canOverrideCpuGate must be false");
  if (m.cpuLiveAlwaysGoverns !== true) reasons.push("cpuLiveAlwaysGoverns must be true");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall clock must be excluded");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (stableStringify(m.auditBounds) !== stableStringify(AUDIT_BOUNDS)) reasons.push("audit bounds altered");
  const vs = m.virtualSiliconEvidence as Record<string, unknown> | undefined;
  if (!vs || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) reasons.push("virtual silicon containment violated");
  const cp = m.commercialPosture as Record<string, unknown> | undefined;
  if (!cp || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false) reasons.push("commercial posture violated");
  const hp = m.hardwarePosture as Record<string, unknown> | undefined;
  if (!hp || hp.fabricatedHardwareNumbers !== false) reasons.push("hardware posture violated");
  const rm = m.referenceModel as Record<string, unknown> | undefined;
  if (!rm || sha256Json({ linearCoefficients: rm.linearCoefficients, couplingCoefficients: rm.couplingCoefficients }) !== rm.coefficientsSha256) reasons.push("coefficient seal mismatch");
  const ref = m.referenceDecision as Record<string, unknown> | undefined;
  if (!ref || ref.verdict !== "ACCEPTED_WITHIN_BOUNDS") reasons.push("reference model not accepted");
  const probes = m.probes;
  if (!Array.isArray(probes) || probes.length !== m.probeCount) reasons.push("probe count mismatch");
  else {
    let adv = 0;
    let rej = 0;
    for (const p of probes as Record<string, unknown>[]) {
      const d = p.decision as Record<string, unknown> | undefined;
      if (!d) {
        reasons.push("probe decision missing");
        continue;
      }
      if (d.verdict !== p.expectedVerdict) reasons.push("probe expectation not met " + String(p.probeId));
      if (d.verdict === "REJECTED_FAIL_CLOSED" && (!Array.isArray(d.failedCriteria) || d.failedCriteria.length === 0)) reasons.push("rejection without failed criterion");
      if (d.verdict === "ACCEPTED_WITHIN_BOUNDS" && Array.isArray(d.failedCriteria) && d.failedCriteria.length !== 0) reasons.push("acceptance with failed criteria");
      if (p.probeKind !== "REFERENCE") {
        adv += 1;
        if (d.verdict === "REJECTED_FAIL_CLOSED") rej += 1;
        if (p.syntheticAuditInput !== true) reasons.push("adversarial probe not marked synthetic");
      }
    }
    if (adv !== m.adversarialProbeCount || rej !== m.adversarialProbesRejected || rej !== adv) reasons.push("adversarial rejection accounting mismatch");
  }
  if (m.auditStatus !== "CALIBRATION_AUDIT_PASS_FAIL_CLOSED" || m.allExpectationsMet !== true) reasons.push("audit status not passing");
  const seal = m.m377AuditManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m377AuditManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
