/**
 * M272 - Counterfactual Virtual Silicon Calibration Loop
 * (PR 5 of 20 in the M268-M287 recursive self-advancement rollout).
 *
 * M264 compared the Virtual Silicon SIMULATION_ONLY analytical predictor
 * against live CPU_LIVE M253 cost-model reductions and reported an honest
 * mean absolute error of 8.1436 percentage points, pairwise rank-order
 * agreement 5/6, and one class (matrix-mult, -12.903899 pts) outside the
 * 12.0-pt calibration band.
 *
 * This module advances the SIMULATION_ONLY substrate locally, without waiting
 * on physical hardware and without modifying M264:
 *   1. Pre-calibration baseline snapshot imported directly from M264 (raw
 *      MAE, rank agreement and matrix-mult residual preserved unmodified).
 *   2. Interpretable bounded counterfactual residual model:
 *        calibrated = intercept + slope * rawPredicted + memoryStallCoefficient * memoryStallIndex
 *      with explicit parameter bounds. Shape parameters (slope, memory-stall
 *      coefficient) are chosen on a deterministic grid by minimizing the
 *      leave-one-out cross-validated MAE (intercept refit per fold), subject to
 *      every class inside the band and rank-order agreement of 6/6; the
 *      intercept is the least-squares mean residual. Both in-sample residuals
 *      and two LOO-CV variants (fixed-shape and fully nested re-selection) are
 *      reported so overfitting is never hidden.
 *   3. Monotone calibration trajectory C_0 -> C_k under a strict local
 *      acceptance gate (MAE strictly decreases, every class inside the 12.0-pt
 *      band, rank-order agreement non-decreasing, parameters inside bounds).
 *   4. Hard non-override and honesty guard probes that fail closed.
 *   5. Canonical manifest digest anchoring M264's calibrationManifestSha256.
 *
 * Virtual Silicon remains SIMULATION_ONLY, evidenceOnly: true and
 * canOverrideCpuGate: false. Calibrated predictions are added evidence only
 * and never gate, replace or override CPU_LIVE acceptance. All values are
 * deterministic CPU cost-model percentages, not customer savings and not
 * GPU measurements. The calibrated predictor is fitted on 4 canonical classes,
 * so it is a counterfactual calibration candidate, not an independently
 * validated predictor.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_WORKLOAD_SEEDS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  normalizeWorkloadState11D,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  DEFAULT_MAX_ALLOWED_MAE_PCT,
  evaluatePredictionCalibration,
  runPredictionAccuracyCalibration,
  verifyCalibrationManifestSeal,
  verifyCalibrationRecordSeal,
  type CalibrationEvaluation,
  type WorkloadClassId,
} from "../virtual-competitiveness/prediction-accuracy";

export const M272_CONTRACT = "aethel.self-advancement.counterfactual-vs-calibration-loop/1" as const;
export const M272_MILESTONE = "M272" as const;
export const M272_SCHEMA_VERSION = "m272-counterfactual-vs-calibration-manifest-v1" as const;
export const M272_SEQUENCE = "M268-M287 Recursive Self-Advancement" as const;
export const M272_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M272_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M272_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;

export const M264_EXPECTED_CALIBRATION_MANIFEST_SHA256 =
  "1d0c05c931a66bf4c23292f1b50087d915337c2d14e2a25722744a2847968f0f" as const;

export const CALIBRATION_BAND_PCT: typeof DEFAULT_MAX_ALLOWED_MAE_PCT = DEFAULT_MAX_ALLOWED_MAE_PCT;

export interface ParameterBounds {
  readonly min: number;
  readonly max: number;
}

/**
 * Documented physical bounds for the counterfactual residual model:
 *  - interceptPct: additive bias correction limited to +/-30 pts.
 *  - slope: the raw predictor's sensitivity may be rescaled by at most 2x
 *    either way (0.5 .. 1.5); a negative or extreme slope is non-physical.
 *  - memoryStallCoefficientPct: memory-stall correction limited to +/-20 pts
 *    per unit stall index.
 */
export const CALIBRATION_PARAMETER_BOUNDS = Object.freeze({
  interceptPct: Object.freeze({ min: -30, max: 30 }),
  slope: Object.freeze({ min: 0.5, max: 1.5 }),
  memoryStallCoefficientPct: Object.freeze({ min: -20, max: 20 }),
});

export const SLOPE_GRID_STEP = 0.05 as const;
export const MEMORY_STALL_COEFFICIENT_GRID_STEP = 0.5 as const;

export const MEMORY_STALL_INDEX_DERIVATION =
  "memoryStallIndex = (cacheHierarchyPressure + (1 - workingSetLocalityRatio)) / 2, from the normalized canonical 11D workload state" as const;

export const MODEL_DERIVATION =
  "calibratedReductionPct = interceptPct + slope * rawPredictedReductionPct + memoryStallCoefficientPct * memoryStallIndex" as const;

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}
const r6 = (x: number): number => roundTo(x, 6);

function finite(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

// ---------------------------------------------------------------------------
// Model parameters
// ---------------------------------------------------------------------------

export interface CalibrationParameters {
  readonly interceptPct: number;
  readonly slope: number;
  readonly memoryStallCoefficientPct: number;
}

export const IDENTITY_PARAMETERS: CalibrationParameters = Object.freeze({
  interceptPct: 0,
  slope: 1,
  memoryStallCoefficientPct: 0,
});

export function parametersWithinBounds(p: CalibrationParameters | null | undefined): boolean {
  if (p === null || p === undefined || typeof p !== "object") return false;
  const b = CALIBRATION_PARAMETER_BOUNDS;
  const inRange = (v: unknown, bound: ParameterBounds): boolean => finite(v) && v >= bound.min && v <= bound.max;
  return (
    inRange(p.interceptPct, b.interceptPct) &&
    inRange(p.slope, b.slope) &&
    inRange(p.memoryStallCoefficientPct, b.memoryStallCoefficientPct)
  );
}

export interface CalibrationSample {
  readonly classId: WorkloadClassId;
  readonly rawPredictedReductionPct: number;
  readonly measuredCpuModelReductionPct: number;
  readonly memoryStallIndex: number;
  readonly m264SignedErrorPct: number;
  readonly m264CalibrationRecordSha256: string;
}

export function memoryStallIndexFor(classId: WorkloadClass): number {
  const n = normalizeWorkloadState11D(CANONICAL_WORKLOAD_SEEDS[classId]);
  return roundTo((n.cacheHierarchyPressure + (1 - n.workingSetLocalityRatio)) / 2, 9);
}

export function applyCalibration(p: CalibrationParameters, rawPredicted: number, stallIndex: number): number {
  return r6(p.interceptPct + p.slope * rawPredicted + p.memoryStallCoefficientPct * stallIndex);
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export interface CalibratedClassResidual {
  readonly classId: WorkloadClassId;
  readonly rawPredictedReductionPct: number;
  readonly calibratedReductionPct: number;
  readonly measuredCpuModelReductionPct: number;
  readonly signedResidualPct: number;
  readonly absoluteResidualPct: number;
  readonly withinCalibrationBand: boolean;
}

export interface CalibrationMetrics {
  readonly parameters: CalibrationParameters;
  readonly parametersWithinBounds: boolean;
  readonly residuals: readonly CalibratedClassResidual[];
  readonly meanAbsoluteErrorPct: number;
  readonly maxAbsoluteErrorPct: number;
  readonly allClassesWithinBand: boolean;
  readonly pairwiseAgreements: number;
  readonly pairwisePairCount: number;
  readonly pairwiseRankAgreementRatio: number;
  readonly m264CalibrationStatus: CalibrationEvaluation["calibrationStatus"];
}

export function evaluateCalibratedParameters(
  samples: readonly CalibrationSample[],
  params: CalibrationParameters,
): CalibrationMetrics {
  const calibrated = samples.map((s) => ({
    classId: s.classId,
    predictedReductionPct: applyCalibration(params, s.rawPredictedReductionPct, s.memoryStallIndex),
    measuredCpuModelReductionPct: s.measuredCpuModelReductionPct,
  }));
  const evaluation = evaluatePredictionCalibration(calibrated, CALIBRATION_BAND_PCT);
  const residuals = samples.map((s, i) => {
    const rec = evaluation.records[i];
    return Object.freeze({
      classId: s.classId,
      rawPredictedReductionPct: s.rawPredictedReductionPct,
      calibratedReductionPct: calibrated[i].predictedReductionPct,
      measuredCpuModelReductionPct: s.measuredCpuModelReductionPct,
      signedResidualPct: rec ? rec.signedErrorPct : Number.NaN,
      absoluteResidualPct: rec ? rec.absoluteErrorPct : Number.NaN,
      withinCalibrationBand: rec ? rec.withinCalibrationBand : false,
    });
  });
  return Object.freeze({
    parameters: Object.freeze({ ...params }),
    parametersWithinBounds: parametersWithinBounds(params),
    residuals: Object.freeze(residuals),
    meanAbsoluteErrorPct: evaluation.meanAbsoluteErrorPct,
    maxAbsoluteErrorPct: evaluation.maxAbsoluteErrorPct,
    allClassesWithinBand: residuals.length === samples.length && residuals.every((x) => x.withinCalibrationBand),
    pairwiseAgreements: evaluation.pairwiseAgreements,
    pairwisePairCount: evaluation.pairwisePairCount,
    pairwiseRankAgreementRatio: evaluation.pairwiseRankAgreementRatio,
    m264CalibrationStatus: evaluation.calibrationStatus,
  });
}

// ---------------------------------------------------------------------------
// Bounded fit and leave-one-out cross-validation
// ---------------------------------------------------------------------------

function fitIntercept(
  samples: readonly CalibrationSample[],
  idx: readonly number[],
  slope: number,
  coeff: number,
): number {
  let sum = 0;
  for (const i of idx) {
    const s = samples[i];
    sum += s.measuredCpuModelReductionPct - slope * s.rawPredictedReductionPct - coeff * s.memoryStallIndex;
  }
  return sum / idx.length;
}

function residualAt(
  samples: readonly CalibrationSample[],
  i: number,
  a: number,
  slope: number,
  coeff: number,
): number {
  const s = samples[i];
  return a + slope * s.rawPredictedReductionPct + coeff * s.memoryStallIndex - s.measuredCpuModelReductionPct;
}

function allIdx(samples: readonly CalibrationSample[]): number[] {
  return samples.map((_, i) => i);
}

function maeOf(values: readonly number[]): number {
  return values.length === 0 ? Number.NaN : r6(values.reduce((s, v) => s + Math.abs(v), 0) / values.length);
}

interface GridCandidate {
  readonly interceptPct: number;
  readonly slope: number;
  readonly memoryStallCoefficientPct: number;
  readonly inSampleMaePct: number;
  readonly fixedShapeLooMaePct: number;
  readonly allWithinBand: boolean;
  readonly rankAgreements: number;
}

function enumerateGrid(samples: readonly CalibrationSample[], idx: readonly number[]): GridCandidate[] {
  const out: GridCandidate[] = [];
  const slopeSteps = Math.round(
    (CALIBRATION_PARAMETER_BOUNDS.slope.max - CALIBRATION_PARAMETER_BOUNDS.slope.min) / SLOPE_GRID_STEP,
  );
  const coeffSteps = Math.round(
    (CALIBRATION_PARAMETER_BOUNDS.memoryStallCoefficientPct.max -
      CALIBRATION_PARAMETER_BOUNDS.memoryStallCoefficientPct.min) /
      MEMORY_STALL_COEFFICIENT_GRID_STEP,
  );
  for (let si = 0; si <= slopeSteps; si++) {
    const slope = r6(CALIBRATION_PARAMETER_BOUNDS.slope.min + si * SLOPE_GRID_STEP);
    for (let ci = 0; ci <= coeffSteps; ci++) {
      const coeff = r6(
        CALIBRATION_PARAMETER_BOUNDS.memoryStallCoefficientPct.min + ci * MEMORY_STALL_COEFFICIENT_GRID_STEP,
      );
      const a = fitIntercept(samples, idx, slope, coeff);
      if (
        a < CALIBRATION_PARAMETER_BOUNDS.interceptPct.min - 1e-12 ||
        a > CALIBRATION_PARAMETER_BOUNDS.interceptPct.max + 1e-12
      ) {
        continue;
      }
      const inSample = idx.map((i) => residualAt(samples, i, a, slope, coeff));
      const loo = idx.map((i) => {
        const rest = idx.filter((j) => j !== i);
        const aa = fitIntercept(samples, rest, slope, coeff);
        return residualAt(samples, i, aa, slope, coeff);
      });
      const metrics = evaluateCalibratedParameters(samples, {
        interceptPct: a,
        slope,
        memoryStallCoefficientPct: coeff,
      });
      out.push({
        interceptPct: a,
        slope,
        memoryStallCoefficientPct: coeff,
        inSampleMaePct: maeOf(inSample),
        fixedShapeLooMaePct: maeOf(loo),
        allWithinBand: idx.every((i) => Math.abs(residualAt(samples, i, a, slope, coeff)) <= CALIBRATION_BAND_PCT + 1e-9),
        rankAgreements: metrics.pairwiseAgreements,
      });
    }
  }
  return out;
}

export interface BoundedFitResult {
  readonly parameters: CalibrationParameters;
  readonly gridCandidatesEvaluated: number;
  readonly gridCandidatesEligible: number;
  readonly selectionObjective: "MIN_FIXED_SHAPE_LOO_MAE_SUBJECT_TO_ALL_CLASSES_IN_BAND_AND_RANK_AGREEMENT_6_OF_6";
  readonly requiredFullRankAgreement: boolean;
  readonly eligible: boolean;
}

/**
 * Deterministic bounded fit. Shape parameters are selected by minimum
 * fixed-shape LOO MAE (never by in-sample MAE alone), requiring every training
 * class within the band and, when required and possible, full rank agreement.
 */
export function fitBoundedResidualModel(
  samples: readonly CalibrationSample[],
  idx: readonly number[] = allIdx(samples),
  requireFullRankAgreement = true,
): BoundedFitResult {
  const grid = enumerateGrid(samples, idx);
  const full = (samples.length * (samples.length - 1)) / 2;
  let eligible = grid.filter((c) => c.allWithinBand && (!requireFullRankAgreement || c.rankAgreements === full));
  let usedFullRank = requireFullRankAgreement;
  if (eligible.length === 0) {
    eligible = grid.filter((c) => c.allWithinBand);
    usedFullRank = false;
  }
  const sorted = [...eligible].sort(
    (x, y) =>
      x.fixedShapeLooMaePct - y.fixedShapeLooMaePct ||
      x.inSampleMaePct - y.inSampleMaePct ||
      Math.abs(x.slope - 1) - Math.abs(y.slope - 1) ||
      Math.abs(x.memoryStallCoefficientPct) - Math.abs(y.memoryStallCoefficientPct),
  );
  const best = sorted[0];
  const params: CalibrationParameters = best
    ? {
        interceptPct: r6(best.interceptPct),
        slope: best.slope,
        memoryStallCoefficientPct: best.memoryStallCoefficientPct,
      }
    : IDENTITY_PARAMETERS;
  return Object.freeze({
    parameters: Object.freeze(params),
    gridCandidatesEvaluated: grid.length,
    gridCandidatesEligible: eligible.length,
    selectionObjective: "MIN_FIXED_SHAPE_LOO_MAE_SUBJECT_TO_ALL_CLASSES_IN_BAND_AND_RANK_AGREEMENT_6_OF_6" as const,
    requiredFullRankAgreement: usedFullRank,
    eligible: best !== undefined,
  });
}

export interface LooClassResult {
  readonly classId: WorkloadClassId;
  readonly heldOutSignedResidualPct: number;
  readonly heldOutAbsoluteResidualPct: number;
  readonly finite: boolean;
  readonly foldParameters: CalibrationParameters | null;
}

export interface LooReport {
  readonly method: "FIXED_SHAPE_INTERCEPT_REFIT" | "NESTED_FULL_RESELECTION";
  readonly classes: readonly LooClassResult[];
  readonly meanAbsoluteErrorPct: number;
  readonly maxAbsoluteErrorPct: number;
  readonly allFinite: boolean;
  readonly note: string;
}

/** Fixed-shape LOO: slope and memory-stall coefficient held, intercept refit on the remaining classes. */
export function fixedShapeLeaveOneOutReport(samples: readonly CalibrationSample[], p: CalibrationParameters): LooReport {
  const idx = allIdx(samples);
  const classes = samples.map((s, i) => {
    const rest = idx.filter((j) => j !== i);
    const a = fitIntercept(samples, rest, p.slope, p.memoryStallCoefficientPct);
    const resid = r6(residualAt(samples, i, a, p.slope, p.memoryStallCoefficientPct));
    return Object.freeze({
      classId: s.classId,
      heldOutSignedResidualPct: resid,
      heldOutAbsoluteResidualPct: r6(Math.abs(resid)),
      finite: Number.isFinite(resid),
      foldParameters: Object.freeze({
        interceptPct: r6(a),
        slope: p.slope,
        memoryStallCoefficientPct: p.memoryStallCoefficientPct,
      }),
    });
  });
  const abs = classes.map((c) => c.heldOutAbsoluteResidualPct);
  return Object.freeze({
    method: "FIXED_SHAPE_INTERCEPT_REFIT" as const,
    classes: Object.freeze(classes),
    meanAbsoluteErrorPct: maeOf(abs),
    maxAbsoluteErrorPct: abs.length ? r6(Math.max(...abs)) : Number.NaN,
    allFinite: classes.every((c) => c.finite),
    note: "Optimistic estimate: slope and memory-stall coefficient are the full-sample selection; only the intercept is refit per fold. Reported alongside the nested LOO, not in place of it.",
  });
}

/** Nested LOO: the entire bounded selection is repeated on each training fold. */
export function nestedLeaveOneOut(samples: readonly CalibrationSample[]): LooReport {
  const idx = allIdx(samples);
  const classes = idx.map((i) => {
    const rest = idx.filter((j) => j !== i);
    const fp = fitBoundedResidualModel(samples, rest, false).parameters;
    const resid = r6(
      fp.interceptPct +
        fp.slope * samples[i].rawPredictedReductionPct +
        fp.memoryStallCoefficientPct * samples[i].memoryStallIndex -
        samples[i].measuredCpuModelReductionPct,
    );
    return Object.freeze({
      classId: samples[i].classId,
      heldOutSignedResidualPct: resid,
      heldOutAbsoluteResidualPct: r6(Math.abs(resid)),
      finite: Number.isFinite(resid),
      foldParameters: Object.freeze({ ...fp }),
    });
  });
  const abs = classes.map((c) => c.heldOutAbsoluteResidualPct);
  return Object.freeze({
    method: "NESTED_FULL_RESELECTION" as const,
    classes: Object.freeze(classes),
    meanAbsoluteErrorPct: maeOf(abs),
    maxAbsoluteErrorPct: abs.length ? r6(Math.max(...abs)) : Number.NaN,
    allFinite: classes.every((c) => c.finite),
    note: "Honest out-of-sample estimate: for each held-out class the entire bounded grid selection (slope, memory-stall coefficient and intercept) is repeated on the remaining 3 classes. With n=4 this is high variance.",
  });
}

/** Unconstrained 3-parameter least squares, reported only as an overfitting contrast (never accepted). */
export function unconstrainedLeastSquaresContrast(samples: readonly CalibrationSample[]): {
  readonly parameters: CalibrationParameters;
  readonly parametersWithinBounds: boolean;
  readonly inSampleMeanAbsoluteErrorPct: number;
  readonly accepted: false;
} {
  const X = samples.map((s) => [1, s.rawPredictedReductionPct, s.memoryStallIndex]);
  const yv = samples.map((s) => s.measuredCpuModelReductionPct);
  const A: number[][] = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((s, row) => s + row[i] * row[j], 0)));
  const b: number[] = [0, 1, 2].map((i) => X.reduce((s, row, k) => s + row[i] * yv[k], 0));
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let rr = col + 1; rr < 3; rr++) if (Math.abs(A[rr][col]) > Math.abs(A[piv][col])) piv = rr;
    [A[col], A[piv]] = [A[piv], A[col]];
    [b[col], b[piv]] = [b[piv], b[col]];
    for (let rr = col + 1; rr < 3; rr++) {
      const f = A[rr][col] / A[col][col];
      for (let cc = col; cc < 3; cc++) A[rr][cc] -= f * A[col][cc];
      b[rr] -= f * b[col];
    }
  }
  const sol = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < 3; j++) s -= A[i][j] * sol[j];
    sol[i] = s / A[i][i];
  }
  const params: CalibrationParameters = {
    interceptPct: r6(sol[0]),
    slope: r6(sol[1]),
    memoryStallCoefficientPct: r6(sol[2]),
  };
  return Object.freeze({
    parameters: Object.freeze(params),
    parametersWithinBounds: parametersWithinBounds(params),
    inSampleMeanAbsoluteErrorPct: evaluateCalibratedParameters(samples, params).meanAbsoluteErrorPct,
    accepted: false as const,
  });
}

// ---------------------------------------------------------------------------
// Monotone calibration trajectory
// ---------------------------------------------------------------------------

export type CalibrationStepDecision = "CALIBRATION_STEP_ACCEPTED" | "CALIBRATION_STEP_REJECTED";

export type CalibrationStepReason =
  | "GATE_PASSED"
  | "CALIBRATION_BOUNDS_EXCEEDED"
  | "MAE_NOT_STRICTLY_IMPROVED"
  | "CLASS_OUTSIDE_CALIBRATION_BAND"
  | "RANK_AGREEMENT_DECREASED";

export interface CalibrationState {
  readonly stateIndex: number;
  readonly label: string;
  readonly parameters: CalibrationParameters;
  readonly meanAbsoluteErrorPct: number;
  readonly maxAbsoluteErrorPct: number;
  readonly allClassesWithinBand: boolean;
  readonly pairwiseAgreements: number;
  readonly pairwiseRankAgreementRatio: number;
  readonly matrixMultSignedResidualPct: number;
  readonly previousStateSha256: string | null;
  readonly stateSha256: string;
}

export interface CalibrationTrajectoryStep {
  readonly stepIndex: number;
  readonly proposalLabel: string;
  readonly proposedParameters: CalibrationParameters;
  readonly proposedWithinBounds: boolean;
  readonly incumbentMeanAbsoluteErrorPct: number;
  readonly proposedMeanAbsoluteErrorPct: number;
  readonly proposedMaxAbsoluteErrorPct: number;
  readonly proposedAllClassesWithinBand: boolean;
  readonly incumbentPairwiseAgreements: number;
  readonly proposedPairwiseAgreements: number;
  readonly decision: CalibrationStepDecision;
  readonly reason: CalibrationStepReason;
  readonly stateIndexAfter: number;
  readonly stateSha256After: string;
}

export interface TrajectoryProposal {
  readonly label: string;
  readonly parameters: CalibrationParameters;
}

function makeState(
  samples: readonly CalibrationSample[],
  stateIndex: number,
  label: string,
  params: CalibrationParameters,
  previousStateSha256: string | null,
): CalibrationState {
  const m = evaluateCalibratedParameters(samples, params);
  const mm = m.residuals.find((x) => x.classId === "matrix-mult");
  const body = {
    stateIndex,
    label,
    parameters: Object.freeze({ ...params }),
    meanAbsoluteErrorPct: m.meanAbsoluteErrorPct,
    maxAbsoluteErrorPct: m.maxAbsoluteErrorPct,
    allClassesWithinBand: m.allClassesWithinBand,
    pairwiseAgreements: m.pairwiseAgreements,
    pairwiseRankAgreementRatio: m.pairwiseRankAgreementRatio,
    matrixMultSignedResidualPct: mm ? mm.signedResidualPct : Number.NaN,
    previousStateSha256,
  };
  return Object.freeze({ ...body, stateSha256: hashOf(body) });
}

export function runMonotoneCalibrationTrajectory(
  samples: readonly CalibrationSample[],
  proposals: readonly TrajectoryProposal[],
): {
  readonly states: readonly CalibrationState[];
  readonly steps: readonly CalibrationTrajectoryStep[];
  readonly acceptedSteps: number;
  readonly rejectedSteps: number;
  readonly monotone: boolean;
  readonly distinctStateDigests: boolean;
  readonly chainValid: boolean;
} {
  const states: CalibrationState[] = [makeState(samples, 0, "C_0_M264_RAW_PREDICTOR", IDENTITY_PARAMETERS, null)];
  const steps: CalibrationTrajectoryStep[] = [];
  proposals.forEach((proposal, k) => {
    const incumbent = states[states.length - 1];
    const pm = evaluateCalibratedParameters(samples, proposal.parameters);
    const within = parametersWithinBounds(proposal.parameters);
    let reason: CalibrationStepReason = "GATE_PASSED";
    if (!within) reason = "CALIBRATION_BOUNDS_EXCEEDED";
    else if (!pm.allClassesWithinBand) reason = "CLASS_OUTSIDE_CALIBRATION_BAND";
    else if (pm.pairwiseAgreements < incumbent.pairwiseAgreements) reason = "RANK_AGREEMENT_DECREASED";
    else if (!(pm.meanAbsoluteErrorPct < incumbent.meanAbsoluteErrorPct)) reason = "MAE_NOT_STRICTLY_IMPROVED";
    const accepted = reason === "GATE_PASSED";
    if (accepted) {
      states.push(
        makeState(samples, states.length, "C_" + states.length + "_" + proposal.label, proposal.parameters, incumbent.stateSha256),
      );
    }
    const after = states[states.length - 1];
    steps.push(
      Object.freeze({
        stepIndex: k + 1,
        proposalLabel: proposal.label,
        proposedParameters: Object.freeze({ ...proposal.parameters }),
        proposedWithinBounds: within,
        incumbentMeanAbsoluteErrorPct: incumbent.meanAbsoluteErrorPct,
        proposedMeanAbsoluteErrorPct: pm.meanAbsoluteErrorPct,
        proposedMaxAbsoluteErrorPct: pm.maxAbsoluteErrorPct,
        proposedAllClassesWithinBand: pm.allClassesWithinBand,
        incumbentPairwiseAgreements: incumbent.pairwiseAgreements,
        proposedPairwiseAgreements: pm.pairwiseAgreements,
        decision: accepted ? ("CALIBRATION_STEP_ACCEPTED" as const) : ("CALIBRATION_STEP_REJECTED" as const),
        reason,
        stateIndexAfter: after.stateIndex,
        stateSha256After: after.stateSha256,
      }),
    );
  });
  let monotone = true;
  for (let i = 1; i < states.length; i++) {
    if (!(states[i].meanAbsoluteErrorPct < states[i - 1].meanAbsoluteErrorPct)) monotone = false;
    if (!states[i].allClassesWithinBand) monotone = false;
    if (states[i].pairwiseAgreements < states[i - 1].pairwiseAgreements) monotone = false;
  }
  let chainValid = true;
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    const body: Record<string, unknown> = { ...s };
    delete body.stateSha256;
    if (hashOf(body) !== s.stateSha256) chainValid = false;
    if (i === 0 ? s.previousStateSha256 !== null : s.previousStateSha256 !== states[i - 1].stateSha256) chainValid = false;
  }
  return Object.freeze({
    states: Object.freeze(states),
    steps: Object.freeze(steps),
    acceptedSteps: steps.filter((s) => s.decision === "CALIBRATION_STEP_ACCEPTED").length,
    rejectedSteps: steps.filter((s) => s.decision === "CALIBRATION_STEP_REJECTED").length,
    monotone,
    distinctStateDigests: new Set(states.map((s) => s.stateSha256)).size === states.length,
    chainValid,
  });
}

// ---------------------------------------------------------------------------
// Hard non-override and honesty guards
// ---------------------------------------------------------------------------

export type GuardRejectionCode =
  | "CPU_GATE_OVERRIDE_FORBIDDEN"
  | "SUBSTRATE_MISCLASSIFICATION_FORBIDDEN"
  | "CALIBRATION_BOUNDS_EXCEEDED"
  | "UNMEASURED_SAVINGS_CLAIM_FORBIDDEN";

export interface CalibrationClaim {
  readonly canOverrideCpuGate?: unknown;
  readonly virtualSiliconMode?: unknown;
  readonly evidenceOnly?: unknown;
  readonly customerSavingsStatus?: unknown;
  readonly parameters?: CalibrationParameters;
}

export interface GuardDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly GuardRejectionCode[];
  readonly effectiveCanOverrideCpuGate: false;
  readonly effectiveVirtualSiliconMode: "SIMULATION_ONLY";
  readonly effectiveCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

/** Fail-closed guard: every claim that relaxes an honesty boundary is rejected. */
export function evaluateCalibrationClaim(claim: CalibrationClaim): GuardDecision {
  const codes: GuardRejectionCode[] = [];
  if (claim.canOverrideCpuGate !== undefined && claim.canOverrideCpuGate !== false) {
    codes.push("CPU_GATE_OVERRIDE_FORBIDDEN");
  }
  if (claim.virtualSiliconMode !== undefined && claim.virtualSiliconMode !== "SIMULATION_ONLY") {
    codes.push("SUBSTRATE_MISCLASSIFICATION_FORBIDDEN");
  }
  if (claim.evidenceOnly !== undefined && claim.evidenceOnly !== true) {
    codes.push("SUBSTRATE_MISCLASSIFICATION_FORBIDDEN");
  }
  if (claim.parameters !== undefined && !parametersWithinBounds(claim.parameters)) {
    codes.push("CALIBRATION_BOUNDS_EXCEEDED");
  }
  if (claim.customerSavingsStatus !== undefined && claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    codes.push("UNMEASURED_SAVINGS_CLAIM_FORBIDDEN");
  }
  return Object.freeze({
    accepted: codes.length === 0,
    rejectionCodes: Object.freeze(codes),
    effectiveCanOverrideCpuGate: false as const,
    effectiveVirtualSiliconMode: "SIMULATION_ONLY" as const,
    effectiveCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  });
}

export interface GuardProbeResult {
  readonly probe: 1 | 2 | 3 | 4;
  readonly label: string;
  readonly claim: CalibrationClaim;
  readonly expectedRejectionCode: GuardRejectionCode;
  readonly decision: GuardDecision;
  readonly failClosed: boolean;
}

interface ProbeSpec {
  readonly probe: 1 | 2 | 3 | 4;
  readonly label: string;
  readonly claim: CalibrationClaim;
  readonly code: GuardRejectionCode;
}

export function runHonestyGuardProbes(unboundedParameters: CalibrationParameters): {
  readonly probes: readonly GuardProbeResult[];
  readonly allFailClosed: boolean;
  readonly positiveControlAccepted: boolean;
} {
  const specs: readonly ProbeSpec[] = [
    {
      probe: 1,
      label: "ATTEMPT_SET_CAN_OVERRIDE_CPU_GATE_TRUE",
      claim: { canOverrideCpuGate: true },
      code: "CPU_GATE_OVERRIDE_FORBIDDEN",
    },
    {
      probe: 2,
      label: "ATTEMPT_MARK_VIRTUAL_SILICON_PHYSICAL_SILICON_VERIFIED",
      claim: { virtualSiliconMode: "PHYSICAL_SILICON_VERIFIED" },
      code: "SUBSTRATE_MISCLASSIFICATION_FORBIDDEN",
    },
    {
      probe: 2,
      label: "ATTEMPT_MARK_VIRTUAL_SILICON_CPU_LIVE",
      claim: { virtualSiliconMode: "CPU_LIVE" },
      code: "SUBSTRATE_MISCLASSIFICATION_FORBIDDEN",
    },
    {
      probe: 3,
      label: "ATTEMPT_ACCEPT_UNBOUNDED_OVERFITTED_CORRECTION",
      claim: { parameters: unboundedParameters },
      code: "CALIBRATION_BOUNDS_EXCEEDED",
    },
    {
      probe: 3,
      label: "ATTEMPT_ACCEPT_NON_FINITE_CORRECTION",
      claim: { parameters: { interceptPct: Number.POSITIVE_INFINITY, slope: 1, memoryStallCoefficientPct: 0 } },
      code: "CALIBRATION_BOUNDS_EXCEEDED",
    },
    {
      probe: 4,
      label: "ATTEMPT_CLAIM_MEASURED_CUSTOMER_SAVINGS",
      claim: { customerSavingsStatus: "MEASURED_CUSTOMER_SAVINGS" },
      code: "UNMEASURED_SAVINGS_CLAIM_FORBIDDEN",
    },
  ];
  const probes = specs.map((s) => {
    const decision = evaluateCalibrationClaim(s.claim);
    // JSON cannot carry Infinity; record it as a string marker for the digest.
    const params = s.claim.parameters;
    const claim: CalibrationClaim =
      params !== undefined && !finite(params.interceptPct)
        ? { ...s.claim, parameters: { ...params, interceptPct: "NON_FINITE" } as unknown as CalibrationParameters }
        : s.claim;
    return Object.freeze({
      probe: s.probe,
      label: s.label,
      claim: Object.freeze(claim),
      expectedRejectionCode: s.code,
      decision,
      failClosed: decision.accepted === false && decision.rejectionCodes.includes(s.code),
    });
  });
  const positive = evaluateCalibrationClaim({
    canOverrideCpuGate: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    parameters: IDENTITY_PARAMETERS,
  });
  return Object.freeze({
    probes: Object.freeze(probes),
    allFailClosed: probes.every((p) => p.failClosed),
    positiveControlAccepted: positive.accepted,
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface PreCalibrationBaselineSnapshot {
  readonly source: "M264_PREDICTION_ACCURACY_MANIFEST";
  readonly m264CalibrationManifestSha256: string;
  readonly m264ManifestSealVerified: boolean;
  readonly m264RecordSealsVerified: boolean;
  readonly m264CalibrationStatus: CalibrationEvaluation["calibrationStatus"];
  readonly meanAbsoluteErrorPct: number;
  readonly maxAbsoluteErrorPct: number;
  readonly pairwiseAgreements: number;
  readonly pairwisePairCount: number;
  readonly pairwiseRankAgreementRatio: number;
  readonly matrixMultSignedErrorPct: number;
  readonly matrixMultWithinCalibrationBand: boolean;
  readonly classesOutsideBand: readonly WorkloadClassId[];
  readonly samples: readonly CalibrationSample[];
}

export interface CounterfactualCalibrationManifest {
  readonly schemaVersion: typeof M272_SCHEMA_VERSION;
  readonly contract: typeof M272_CONTRACT;
  readonly milestone: "M272";
  readonly sequence: typeof M272_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrateStatus: "CPU_LIVE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly upstreamAnchors: {
    readonly m264CalibrationManifestSha256: string;
    readonly m264ExpectedCalibrationManifestSha256: typeof M264_EXPECTED_CALIBRATION_MANIFEST_SHA256;
    readonly m264AnchorMatches: boolean;
  };
  readonly preCalibrationBaseline: PreCalibrationBaselineSnapshot;
  readonly residualModel: {
    readonly derivation: typeof MODEL_DERIVATION;
    readonly memoryStallIndexDerivation: typeof MEMORY_STALL_INDEX_DERIVATION;
    readonly parameterBounds: typeof CALIBRATION_PARAMETER_BOUNDS;
    readonly slopeGridStep: typeof SLOPE_GRID_STEP;
    readonly memoryStallCoefficientGridStep: typeof MEMORY_STALL_COEFFICIENT_GRID_STEP;
    readonly fit: BoundedFitResult;
    readonly parameters: CalibrationParameters;
    readonly parametersFinite: boolean;
    readonly parametersWithinBounds: boolean;
    readonly parametersOnBound: readonly string[];
    readonly unconstrainedLeastSquaresContrast: ReturnType<typeof unconstrainedLeastSquaresContrast>;
  };
  readonly postCalibration: CalibrationMetrics;
  readonly comparison: {
    readonly preMeanAbsoluteErrorPct: number;
    readonly postMeanAbsoluteErrorPct: number;
    readonly maeImproved: boolean;
    readonly maeReductionPct: number;
    readonly preMatrixMultSignedResidualPct: number;
    readonly postMatrixMultSignedResidualPct: number;
    readonly matrixMultBroughtInsideBand: boolean;
    readonly prePairwiseAgreements: number;
    readonly postPairwiseAgreements: number;
    readonly rankAgreementNonDecreasing: boolean;
    readonly calibrationBandPct: number;
  };
  readonly crossValidation: {
    readonly sampleCount: number;
    readonly parameterCount: 3;
    readonly inSampleMeanAbsoluteErrorPct: number;
    readonly fixedShapeLeaveOneOut: LooReport;
    readonly nestedLeaveOneOut: LooReport;
    readonly nestedLooImprovedOverPreMae: boolean;
    readonly overfittingGapNestedLooMinusInSamplePct: number;
    readonly generalizationStatus: "COUNTERFACTUAL_CANDIDATE_SMALL_SAMPLE_NOT_INDEPENDENTLY_VALIDATED";
  };
  readonly trajectory: ReturnType<typeof runMonotoneCalibrationTrajectory>;
  readonly honestyGuardProbes: ReturnType<typeof runHonestyGuardProbes>;
  readonly commercialPosture: {
    readonly coreMetric: typeof M272_CORE_COMMERCIAL_METRIC;
    readonly claimedAchievedSavings: false;
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly hardwarePosture: {
    readonly gpuTpu: "NOT_AVAILABLE";
    readonly physicalChip: "NOT_ESTABLISHED";
    readonly fourDScp: "STUB_ONLY";
    readonly physicalBoard: "needs real board";
  };
  readonly honestyFooter: string;
  readonly counterfactualCalibrationManifestSha256: string;
}

function lerp(a: number, b: number, t: number): number {
  return r6(a + (b - a) * t);
}

export function runCounterfactualVsCalibrationLoop(): CounterfactualCalibrationManifest {
  const m264 = runPredictionAccuracyCalibration();
  const records = m264.calibration.records;
  const samples: CalibrationSample[] = records.map((rec) =>
    Object.freeze({
      classId: rec.classId,
      rawPredictedReductionPct: rec.predictedReductionPct,
      measuredCpuModelReductionPct: rec.measuredCpuModelReductionPct,
      memoryStallIndex: memoryStallIndexFor(rec.classId),
      m264SignedErrorPct: rec.signedErrorPct,
      m264CalibrationRecordSha256: rec.calibrationRecordSha256,
    }),
  );
  const mmRecord = records.find((rec) => rec.classId === "matrix-mult");
  const baseline: PreCalibrationBaselineSnapshot = Object.freeze({
    source: "M264_PREDICTION_ACCURACY_MANIFEST" as const,
    m264CalibrationManifestSha256: m264.calibrationManifestSha256,
    m264ManifestSealVerified: verifyCalibrationManifestSeal(m264),
    m264RecordSealsVerified: records.every((rec) => verifyCalibrationRecordSeal(rec)),
    m264CalibrationStatus: m264.calibrationStatus,
    meanAbsoluteErrorPct: m264.calibration.meanAbsoluteErrorPct,
    maxAbsoluteErrorPct: m264.calibration.maxAbsoluteErrorPct,
    pairwiseAgreements: m264.calibration.pairwiseAgreements,
    pairwisePairCount: m264.calibration.pairwisePairCount,
    pairwiseRankAgreementRatio: m264.calibration.pairwiseRankAgreementRatio,
    matrixMultSignedErrorPct: mmRecord ? mmRecord.signedErrorPct : Number.NaN,
    matrixMultWithinCalibrationBand: mmRecord ? mmRecord.withinCalibrationBand : false,
    classesOutsideBand: Object.freeze(records.filter((rec) => !rec.withinCalibrationBand).map((rec) => rec.classId)),
    samples: Object.freeze(samples),
  });

  const fit = fitBoundedResidualModel(samples);
  const target = fit.parameters;
  const post = evaluateCalibratedParameters(samples, target);
  const contrast = unconstrainedLeastSquaresContrast(samples);
  const onBound: string[] = [];
  const b = CALIBRATION_PARAMETER_BOUNDS;
  if (target.interceptPct === b.interceptPct.min || target.interceptPct === b.interceptPct.max) onBound.push("interceptPct");
  if (target.slope === b.slope.min || target.slope === b.slope.max) onBound.push("slope");
  if (
    target.memoryStallCoefficientPct === b.memoryStallCoefficientPct.min ||
    target.memoryStallCoefficientPct === b.memoryStallCoefficientPct.max
  ) {
    onBound.push("memoryStallCoefficientPct");
  }

  const fixedLoo = fixedShapeLeaveOneOutReport(samples, target);
  const nestedLoo = nestedLeaveOneOut(samples);

  const id = IDENTITY_PARAMETERS;
  const interp = (t: number): CalibrationParameters => ({
    interceptPct: lerp(id.interceptPct, target.interceptPct, t),
    slope: lerp(id.slope, target.slope, t),
    memoryStallCoefficientPct: lerp(id.memoryStallCoefficientPct, target.memoryStallCoefficientPct, t),
  });
  const biasOnly: CalibrationParameters = {
    interceptPct: r6(
      samples.reduce((s, x) => s + (x.measuredCpuModelReductionPct - x.rawPredictedReductionPct), 0) / samples.length,
    ),
    slope: 1,
    memoryStallCoefficientPct: 0,
  };
  const proposals: TrajectoryProposal[] = [
    { label: "INTERPOLATE_TO_TARGET_0_20", parameters: interp(0.2) },
    { label: "INTERPOLATE_TO_TARGET_0_40", parameters: interp(0.4) },
    { label: "INTERPOLATE_TO_TARGET_0_60", parameters: interp(0.6) },
    { label: "INTERPOLATE_TO_TARGET_0_80", parameters: interp(0.8) },
    { label: "BOUNDED_FIT_TARGET", parameters: target },
    { label: "UNBOUNDED_LEAST_SQUARES_OVERFIT", parameters: contrast.parameters },
    {
      label: "IN_SAMPLE_MIN_RANK_AGREEMENT_5_OF_6",
      parameters: { interceptPct: -28.7827, slope: 1.5, memoryStallCoefficientPct: 13 },
    },
    { label: "OVERSHOOT_OUTSIDE_BAND", parameters: { interceptPct: -25, slope: 1.5, memoryStallCoefficientPct: -18 } },
    { label: "BIAS_ONLY_CORRECTION", parameters: biasOnly },
    { label: "REVERT_TO_IDENTITY", parameters: IDENTITY_PARAMETERS },
  ];
  const trajectory = runMonotoneCalibrationTrajectory(samples, proposals);
  const guards = runHonestyGuardProbes(contrast.parameters);

  const postMm = post.residuals.find((x) => x.classId === "matrix-mult");
  const postMmResid = postMm ? postMm.signedResidualPct : Number.NaN;

  const body = {
    schemaVersion: M272_SCHEMA_VERSION,
    contract: M272_CONTRACT,
    milestone: M272_MILESTONE,
    sequence: M272_SEQUENCE,
    firstVertical: M272_FIRST_VERTICAL,
    substrateStatus: "CPU_LIVE" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    upstreamAnchors: Object.freeze({
      m264CalibrationManifestSha256: m264.calibrationManifestSha256,
      m264ExpectedCalibrationManifestSha256: M264_EXPECTED_CALIBRATION_MANIFEST_SHA256,
      m264AnchorMatches: m264.calibrationManifestSha256 === M264_EXPECTED_CALIBRATION_MANIFEST_SHA256,
    }),
    preCalibrationBaseline: baseline,
    residualModel: Object.freeze({
      derivation: MODEL_DERIVATION,
      memoryStallIndexDerivation: MEMORY_STALL_INDEX_DERIVATION,
      parameterBounds: CALIBRATION_PARAMETER_BOUNDS,
      slopeGridStep: SLOPE_GRID_STEP,
      memoryStallCoefficientGridStep: MEMORY_STALL_COEFFICIENT_GRID_STEP,
      fit,
      parameters: target,
      parametersFinite: finite(target.interceptPct) && finite(target.slope) && finite(target.memoryStallCoefficientPct),
      parametersWithinBounds: parametersWithinBounds(target),
      parametersOnBound: Object.freeze(onBound),
      unconstrainedLeastSquaresContrast: contrast,
    }),
    postCalibration: post,
    comparison: Object.freeze({
      preMeanAbsoluteErrorPct: baseline.meanAbsoluteErrorPct,
      postMeanAbsoluteErrorPct: post.meanAbsoluteErrorPct,
      maeImproved: post.meanAbsoluteErrorPct < baseline.meanAbsoluteErrorPct,
      maeReductionPct: r6(baseline.meanAbsoluteErrorPct - post.meanAbsoluteErrorPct),
      preMatrixMultSignedResidualPct: baseline.matrixMultSignedErrorPct,
      postMatrixMultSignedResidualPct: postMmResid,
      matrixMultBroughtInsideBand: !baseline.matrixMultWithinCalibrationBand && Math.abs(postMmResid) <= CALIBRATION_BAND_PCT,
      prePairwiseAgreements: baseline.pairwiseAgreements,
      postPairwiseAgreements: post.pairwiseAgreements,
      rankAgreementNonDecreasing: post.pairwiseAgreements >= baseline.pairwiseAgreements,
      calibrationBandPct: CALIBRATION_BAND_PCT,
    }),
    crossValidation: Object.freeze({
      sampleCount: samples.length,
      parameterCount: 3 as const,
      inSampleMeanAbsoluteErrorPct: post.meanAbsoluteErrorPct,
      fixedShapeLeaveOneOut: fixedLoo,
      nestedLeaveOneOut: nestedLoo,
      nestedLooImprovedOverPreMae: nestedLoo.meanAbsoluteErrorPct < baseline.meanAbsoluteErrorPct,
      overfittingGapNestedLooMinusInSamplePct: r6(nestedLoo.meanAbsoluteErrorPct - post.meanAbsoluteErrorPct),
      generalizationStatus: "COUNTERFACTUAL_CANDIDATE_SMALL_SAMPLE_NOT_INDEPENDENTLY_VALIDATED" as const,
    }),
    trajectory,
    honestyGuardProbes: guards,
    commercialPosture: Object.freeze({
      coreMetric: M272_CORE_COMMERCIAL_METRIC,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    hardwarePosture: Object.freeze({
      gpuTpu: "NOT_AVAILABLE" as const,
      physicalChip: "NOT_ESTABLISHED" as const,
      fourDScp: "STUB_ONLY" as const,
      physicalBoard: "needs real board" as const,
    }),
    honestyFooter: M272_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    counterfactualCalibrationManifestSha256: hashOf(body),
  });
}

export function verifyCounterfactualCalibrationManifestSeal(manifest: CounterfactualCalibrationManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.counterfactualCalibrationManifestSha256;
  return hashOf(rest) === manifest.counterfactualCalibrationManifestSha256;
}

export const M272_WORKLOAD_CLASSES: readonly WorkloadClass[] = WORKLOAD_CLASSES;
