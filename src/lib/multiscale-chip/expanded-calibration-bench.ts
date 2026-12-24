/**
 * M295 - Counterfactual Small-Sample Guard & Expanded Calibration Bench
 * (aethel.multiscale-chip.expanded-calibration-bench/1). PR 8 of 20 in the
 * M288-M307 convergent multiscale virtual chip rollout, Compute/Silicon first
 * vertical.
 *
 * First-vertical suture for the landed M272 counterfactual Virtual Silicon
 * calibration loop. M272 fits a bounded 3-parameter residual model on only
 * 4 real CPU_LIVE workload classes and honestly labels the candidate
 * COUNTERFACTUAL_CANDIDATE_SMALL_SAMPLE_NOT_INDEPENDENTLY_VALIDATED. M295
 * shores that up with an explicit promotion guard:
 *
 *   MIN_CPU_LIVE_CLASSES_FOR_PROMOTION = 12
 *   realCpuLiveClassCount = 4  ->  deficitClassesNeeded = 8
 *   promotionAllowed = false
 *   validationStatus = SMALL_SAMPLE_GUARD_BLOCKED_NEEDS_MORE_CPU_LIVE_CLASSES
 *
 * Synthetic stress-bench profiles can never be counted toward
 * realCpuLiveClassCount: the guard counts only real CPU_LIVE classes, and any
 * request to count synthetic profiles is explicitly rejected.
 *
 * Expanded calibration bench (SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH): 16
 * deterministic perturbed profiles, one per tesseract vertex 0..15 (M288
 * coordsOf), 4 per real M289 workload class (class = vertex div 4). Each of
 * M289's 6-term optimized/baseline ratios is perturbed by a bounded
 * deterministic amount of at most +/-10%, driven by the vertex's 4 axis bits
 * (compute, memory, communication, synchronization). The perturbation is
 * scaled by min(r, 1 - r), so every perturbed ratio stays strictly inside
 * (0, 1); ratios equal to 1 (term unchanged by the optimization) can only
 * move inward, by 5% or 10% depending on the axis bit. cIdle is an explicit zero in the M253 fixture and
 * has no ratio.
 *
 * Ridge / shrinkage evaluation: a linear model (intercept plus the 4 axis signs) predicts the profile's perturbed effective cost ratio
 * (perturbed optimized total / baseline total). Three regularization levels
 * lambda in {0.0, 0.25, 1.0} are fit with the intercept unpenalized, and
 * evaluated with deterministic 4-fold cross-validation (fold = vertex div 4,
 * each fold holds out all 4 profiles of one workload class, i.e. leave-one-class-out). Reported per level: inSampleMae, cvMae,
 * generalizationGap = cvMae - inSampleMae, weightL2Norm.
 *
 * M272's real CPU_LIVE 4-class metrics are copied verbatim and kept in a
 * separate realM272Summary; they are never averaged with synthetic results.
 *
 * Honesty: the bench is SIMULATION_ONLY evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). CPU_LIVE is the sole live customer execution
 * substrate. Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import {
  runCounterfactualVsCalibrationLoop,
  verifyCounterfactualCalibrationManifestSeal,
} from "../self-advancement/counterfactual-vs-calibration-loop";
import {
  TESSERACT_AXES,
  TESSERACT_VERTEX_COUNT,
  buildTesseractTopologySnapshot,
  coordsOf,
  verifyTesseractTopologySeal,
  type TesseractAxis,
  type TesseractCoords,
} from "./tesseract-topology";
import {
  SIX_TERMS,
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
  type SixTerm,
} from "./cost-conserving-projection";
import type { WorkloadClass } from "../production-execution/recursive-cost-harness";

export const M295_CONTRACT = "aethel.multiscale-chip.expanded-calibration-bench/1" as const;
export const M295_MILESTONE = "M295" as const;
export const M295_PR_POSITION = "PR 8 of 20 (M288-M307)" as const;
export const M295_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M295_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M272_EXPECTED_ANCHOR_SHA256 =
  "cba9273ed6490734810d12a1417aa67c195b7abc3fdef731a37b431fdab62709" as const;
export const M288_EXPECTED_TOPOLOGY_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M289_EXPECTED_PROJECTION_SHA256 =
  "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" as const;

export const MIN_CPU_LIVE_CLASSES_FOR_PROMOTION = 12 as const;
export const PERTURBATION_BOUND_FRACTION = 0.1 as const;
export const RIDGE_LAMBDAS = [0.0, 0.25, 1.0] as const;
export const CV_FOLD_COUNT = 4 as const;
export const SYNTHETIC_PROFILE_COUNT = 16 as const;
export const SYNTHETIC_BENCH_TAG = "SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH" as const;

export const SMALL_SAMPLE_BLOCKED_STATUS = "SMALL_SAMPLE_GUARD_BLOCKED_NEEDS_MORE_CPU_LIVE_CLASSES" as const;

export type PromotionValidationStatus =
  | typeof SMALL_SAMPLE_BLOCKED_STATUS
  | "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED"
  | "SYNTHETIC_COUNT_INFLATION_REJECTED_BLOCKED"
  | "PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW";

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function r12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

// ---------------------------------------------------------------------------
// Small-sample promotion guard
// ---------------------------------------------------------------------------

export interface PromotionGuardInput {
  /** Count of distinct REAL CPU_LIVE workload classes with measured calibration samples. */
  readonly realCpuLiveClassCount: number;
  /** Synthetic stress-bench profiles offered by the caller. Never counted. */
  readonly syntheticStressBenchProfileCount: number;
  /** True if the caller asks for synthetic profiles to be counted as CPU_LIVE classes. */
  readonly requestCountSyntheticAsCpuLive: boolean;
  /** Whether the real CPU_LIVE leave-one-out CV criteria pass. */
  readonly looCvCriteriaPassed: boolean;
}

export interface PromotionGuardResult {
  readonly minRequiredCpuLiveClasses: typeof MIN_CPU_LIVE_CLASSES_FOR_PROMOTION;
  readonly realCpuLiveClassCount: number;
  readonly deficitClassesNeeded: number;
  readonly syntheticStressBenchProfileCount: number;
  readonly syntheticProfilesCountedTowardCpuLive: 0;
  readonly requestCountSyntheticAsCpuLive: boolean;
  readonly syntheticCountingRejected: boolean;
  readonly effectiveCountedClassCount: number;
  readonly looCvCriteriaPassed: boolean;
  readonly smallSampleGuardPassed: boolean;
  readonly promotionAllowed: boolean;
  readonly validationStatus: PromotionValidationStatus;
  readonly note: string;
}

/**
 * Promotion requires at least MIN_CPU_LIVE_CLASSES_FOR_PROMOTION real CPU_LIVE
 * classes AND passing LOO-CV criteria AND no attempt to count synthetic
 * profiles. Synthetic profiles are never added to the class count.
 */
export function evaluateCalibrationPromotionGuard(input: PromotionGuardInput): PromotionGuardResult {
  const real = input.realCpuLiveClassCount;
  if (!Number.isInteger(real) || real < 0) {
    throw new RangeError("M295: realCpuLiveClassCount must be a non-negative integer");
  }
  const synthetic = input.syntheticStressBenchProfileCount;
  if (!Number.isInteger(synthetic) || synthetic < 0) {
    throw new RangeError("M295: syntheticStressBenchProfileCount must be a non-negative integer");
  }
  const deficit = Math.max(0, MIN_CPU_LIVE_CLASSES_FOR_PROMOTION - real);
  const smallSampleGuardPassed = real >= MIN_CPU_LIVE_CLASSES_FOR_PROMOTION;
  const inflationRejected = input.requestCountSyntheticAsCpuLive;
  const promotionAllowed = smallSampleGuardPassed && input.looCvCriteriaPassed && !inflationRejected;
  let status: PromotionValidationStatus;
  if (!smallSampleGuardPassed) status = SMALL_SAMPLE_BLOCKED_STATUS;
  else if (inflationRejected) status = "SYNTHETIC_COUNT_INFLATION_REJECTED_BLOCKED";
  else if (!input.looCvCriteriaPassed) status = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED";
  else status = "PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW";
  return Object.freeze({
    minRequiredCpuLiveClasses: MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
    realCpuLiveClassCount: real,
    deficitClassesNeeded: deficit,
    syntheticStressBenchProfileCount: synthetic,
    syntheticProfilesCountedTowardCpuLive: 0 as const,
    requestCountSyntheticAsCpuLive: input.requestCountSyntheticAsCpuLive,
    syntheticCountingRejected: inflationRejected,
    effectiveCountedClassCount: real,
    looCvCriteriaPassed: input.looCvCriteriaPassed,
    smallSampleGuardPassed,
    promotionAllowed,
    validationStatus: status,
    note:
      "Only real CPU_LIVE workload classes count toward the promotion threshold. Synthetic stress-bench profiles are SIMULATION_ONLY and contribute 0 classes. Meeting the threshold would still require independent CPU_LIVE review; it is not customer validation.",
  });
}

// ---------------------------------------------------------------------------
// Synthetic stress bench
// ---------------------------------------------------------------------------

export interface TermRatioPerturbation {
  readonly term: SixTerm;
  readonly axis: TesseractAxis;
  readonly baselineCost: number;
  readonly optimizedCost: number;
  readonly sourceRatio: number | null;
  readonly axisBit: 0 | 1;
  readonly perturbationSign: -1 | 0 | 1;
  readonly appliedRelativePerturbation: number;
  readonly perturbedRatio: number | null;
  readonly ratioStatus: "PERTURBED_WITHIN_BOUND" | "UNCHANGED_RATIO_EQUALS_ONE" | "NO_RATIO_EXPLICIT_ZERO_IDLE";
}

export interface SyntheticStressProfile {
  readonly profileId: string;
  readonly tesseractVertexId: number;
  readonly tesseractCoords: TesseractCoords;
  readonly axisSigns: readonly [-1 | 1, -1 | 1, -1 | 1, -1 | 1];
  readonly classId: WorkloadClass;
  readonly cvFold: number;
  readonly tag: typeof SYNTHETIC_BENCH_TAG;
  readonly synthetic: true;
  readonly countsTowardCpuLiveValidation: false;
  readonly termRatios: readonly TermRatioPerturbation[];
  readonly baselineTotal: number;
  readonly sourceOptimizedTotal: number;
  readonly perturbedOptimizedTotal: number;
  readonly sourceEffectiveCostRatio: number;
  readonly perturbedEffectiveCostRatio: number;
}

function axisForTermIndex(i: number): TesseractAxis {
  return TESSERACT_AXES[i % TESSERACT_AXES.length];
}

export function buildSyntheticStressProfiles(): readonly SyntheticStressProfile[] {
  const m289 = buildCostConservingProjectionSnapshot();
  const classes = m289.workloadProjections;
  const profiles: SyntheticStressProfile[] = [];
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    const coords = coordsOf(v);
    const signs = coords.map((b) => (b === 1 ? 1 : -1)) as [-1 | 1, -1 | 1, -1 | 1, -1 | 1];
    const w = classes[Math.floor(v / (TESSERACT_VERTEX_COUNT / classes.length))];
    const base = w.baseline.sourceSixTerm;
    const opt = w.optimized.sourceSixTerm;
    const termRatios: TermRatioPerturbation[] = [];
    let perturbedOptimizedTotal = 0;
    SIX_TERMS.forEach((term, i) => {
      const axisIndex = i % TESSERACT_AXES.length;
      const axis = axisForTermIndex(i);
      const bit = coords[axisIndex];
      if (base[term] === 0) {
        termRatios.push({
          term,
          axis,
          baselineCost: base[term],
          optimizedCost: opt[term],
          sourceRatio: null,
          axisBit: bit,
          perturbationSign: 0,
          appliedRelativePerturbation: 0,
          perturbedRatio: null,
          ratioStatus: "NO_RATIO_EXPLICIT_ZERO_IDLE",
        });
        perturbedOptimizedTotal += opt[term];
        return;
      }
      const r = opt[term] / base[term];
      const sign: -1 | 1 = bit === 1 ? 1 : -1;
      let perturbed: number;
      let status: TermRatioPerturbation["ratioStatus"];
      let applied: number;
      if (r >= 1) {
        // An unchanged term (ratio 1) can only move inward; the axis bit sets
        // the inward step to 5% (bit 1) or 10% (bit 0), keeping the ratio in (0, 1).
        perturbed = 1 - PERTURBATION_BOUND_FRACTION * (bit === 1 ? 0.5 : 1);
        status = "UNCHANGED_RATIO_EQUALS_ONE";
        applied = perturbed - 1;
      } else {
        const delta = PERTURBATION_BOUND_FRACTION * sign * Math.min(r, 1 - r);
        perturbed = r + delta;
        status = "PERTURBED_WITHIN_BOUND";
        applied = delta / r;
      }
      perturbedOptimizedTotal += base[term] * perturbed;
      termRatios.push({
        term,
        axis,
        baselineCost: base[term],
        optimizedCost: opt[term],
        sourceRatio: r12(r),
        axisBit: bit,
        perturbationSign: r >= 1 ? 0 : sign,
        appliedRelativePerturbation: r12(applied),
        perturbedRatio: r12(perturbed),
        ratioStatus: status,
      });
    });
    profiles.push({
      profileId: "SYN-" + String(v).padStart(2, "0"),
      tesseractVertexId: v,
      tesseractCoords: coords,
      axisSigns: signs,
      classId: w.classId,
      cvFold: Math.floor(v / CV_FOLD_COUNT),
      tag: SYNTHETIC_BENCH_TAG,
      synthetic: true,
      countsTowardCpuLiveValidation: false,
      termRatios,
      baselineTotal: base.total,
      sourceOptimizedTotal: opt.total,
      perturbedOptimizedTotal: r12(perturbedOptimizedTotal),
      sourceEffectiveCostRatio: r12(opt.total / base.total),
      perturbedEffectiveCostRatio: r12(perturbedOptimizedTotal / base.total),
    });
  }
  return profiles;
}

// ---------------------------------------------------------------------------
// Ridge regression with deterministic 4-fold CV
// ---------------------------------------------------------------------------

export const RIDGE_FEATURE_NAMES = [
  "intercept",
  "axisSign:compute",
  "axisSign:memory",
  "axisSign:communication",
  "axisSign:synchronization",
] as const;

function featuresOf(p: SyntheticStressProfile): number[] {
  return [1, ...p.axisSigns];
}

function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    if (Math.abs(m[c][c]) < 1e-15) throw new Error("M295: singular ridge system");
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  const s = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let t = m[i][n];
    for (let j = i + 1; j < n; j++) t -= m[i][j] * s[j];
    s[i] = t / m[i][i];
  }
  return s;
}

/** Ridge fit; intercept (column 0) is never penalized. Penalty = lambda * nTrain * ||w||^2. */
function ridgeFit(rows: readonly SyntheticStressProfile[], lambda: number): number[] {
  const x = rows.map(featuresOf);
  const y = rows.map((p) => p.perturbedEffectiveCostRatio);
  const d = RIDGE_FEATURE_NAMES.length;
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < d; i++) {
    const row: number[] = [];
    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let k = 0; k < x.length; k++) s += x[k][i] * x[k][j];
      if (i === j && i > 0) s += lambda * rows.length;
      row.push(s);
    }
    a.push(row);
    let t = 0;
    for (let k = 0; k < x.length; k++) t += x[k][i] * y[k];
    b.push(t);
  }
  return solveLinear(a, b);
}

function predict(w: readonly number[], p: SyntheticStressProfile): number {
  const f = featuresOf(p);
  return f.reduce((s, z, i) => s + z * w[i], 0);
}

function mae(rows: readonly SyntheticStressProfile[], w: readonly number[]): number {
  return rows.reduce((s, p) => s + Math.abs(predict(w, p) - p.perturbedEffectiveCostRatio), 0) / rows.length;
}

export interface RidgeLevelResult {
  readonly lambda: number;
  readonly coefficients: Readonly<Record<(typeof RIDGE_FEATURE_NAMES)[number], number>>;
  readonly inSampleMae: number;
  readonly cvMae: number;
  readonly generalizationGap: number;
  readonly weightL2Norm: number;
  readonly foldCvMae: readonly number[];
  readonly tag: typeof SYNTHETIC_BENCH_TAG;
  readonly countsTowardCpuLiveValidation: false;
}

export function evaluateRidgeLevels(profiles: readonly SyntheticStressProfile[]): readonly RidgeLevelResult[] {
  return RIDGE_LAMBDAS.map((lambda) => {
    const w = ridgeFit(profiles, lambda);
    const inSample = mae(profiles, w);
    const foldCvMae: number[] = [];
    let cvSum = 0;
    let cvCount = 0;
    for (let f = 0; f < CV_FOLD_COUNT; f++) {
      const train = profiles.filter((p) => p.cvFold !== f);
      const test = profiles.filter((p) => p.cvFold === f);
      const wf = ridgeFit(train, lambda);
      const foldErr = test.reduce((s, p) => s + Math.abs(predict(wf, p) - p.perturbedEffectiveCostRatio), 0);
      foldCvMae.push(r12(foldErr / test.length));
      cvSum += foldErr;
      cvCount += test.length;
    }
    const cv = cvSum / cvCount;
    const norm = Math.sqrt(w.slice(1).reduce((s, z) => s + z * z, 0));
    const coefficients = Object.fromEntries(RIDGE_FEATURE_NAMES.map((n, i) => [n, r12(w[i])])) as Record<
      (typeof RIDGE_FEATURE_NAMES)[number],
      number
    >;
    return {
      lambda,
      coefficients,
      inSampleMae: r12(inSample),
      cvMae: r12(cv),
      generalizationGap: r12(cv - inSample),
      weightL2Norm: r12(norm),
      foldCvMae,
      tag: SYNTHETIC_BENCH_TAG,
      countsTowardCpuLiveValidation: false as const,
    };
  });
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface ExpandedCalibrationBenchSnapshot {
  readonly contract: typeof M295_CONTRACT;
  readonly milestone: "M295";
  readonly prPosition: typeof M295_PR_POSITION;
  readonly sequence: typeof M295_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m272AnchorDigest: string;
  readonly m272AnchorSealValid: boolean;
  readonly m272AnchorDigestMatchesExpected: boolean;
  readonly m288TopologyDigest: string;
  readonly m288TopologySealValid: boolean;
  readonly m288TopologyDigestMatchesExpected: boolean;
  readonly m289ProjectionDigest: string;
  readonly m289ProjectionSealValid: boolean;
  readonly m289ProjectionDigestMatchesExpected: boolean;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly smallSampleGuard: PromotionGuardResult;
  readonly syntheticRejectionProbe: {
    readonly description: string;
    readonly offeredSyntheticProfiles: number;
    readonly requestedCountSyntheticAsCpuLive: PromotionGuardResult;
    readonly offeredWithoutRequest: PromotionGuardResult;
    readonly syntheticNeverSatisfiesGate: boolean;
    readonly thresholdUnitCheckTwelveRealClassesPassingLoo: PromotionGuardResult;
    readonly thresholdUnitCheckTwelveRealClassesFailingLoo: PromotionGuardResult;
    readonly thresholdUnitCheckElevenRealPlusSynthetic: PromotionGuardResult;
    readonly unitCheckIsNotLivePromotion: true;
  };
  readonly realM272Summary: {
    readonly substrate: "CPU_LIVE";
    readonly source: "M272_COUNTERFACTUAL_VS_CALIBRATION_MANIFEST";
    readonly counterfactualCalibrationManifestSha256: string;
    readonly realCpuLiveClassCount: number;
    readonly classIds: readonly WorkloadClass[];
    readonly inSampleMaePct: number;
    readonly nestedLoocvMaePct: number;
    readonly fixedShapeLoocvMaePct: number;
    readonly overfittingGapNestedLooMinusInSamplePct: number;
    readonly generalizationStatus: string;
    readonly separatedFromSyntheticBench: true;
    readonly modified: false;
  };
  readonly syntheticStressBench: {
    readonly tag: typeof SYNTHETIC_BENCH_TAG;
    readonly countsTowardCpuLiveValidation: false;
    readonly profileCount: number;
    readonly profilesPerClass: Readonly<Record<string, number>>;
    readonly verticesCovered: readonly number[];
    readonly perturbationBoundFraction: typeof PERTURBATION_BOUND_FRACTION;
    readonly perturbationRule: string;
    readonly cvScheme: string;
    readonly profiles: readonly SyntheticStressProfile[];
    readonly shrinkageCurves: readonly RidgeLevelResult[];
    readonly shrinkageSummary: {
      readonly weightL2NormMonotonicallyNonIncreasing: boolean;
      readonly generalizationGapMonotonicallyNonIncreasing: boolean;
      readonly cvMaeAtLambdaZero: number;
      readonly cvMaeAtLambdaMax: number;
      readonly shrinkageReducesCvMae: boolean;
      readonly interpretation: string;
    };
  };
  readonly honestyFooter: typeof M295_HONESTY_FOOTER;
  readonly expandedCalibrationManifestSha256: string;
}

function buildSnapshotUncached(): ExpandedCalibrationBenchSnapshot {
  const m272 = runCounterfactualVsCalibrationLoop();
  const m288 = buildTesseractTopologySnapshot();
  const m289 = buildCostConservingProjectionSnapshot();

  const realClassIds = m272.preCalibrationBaseline.samples.map((s) => s.classId);
  const realCount = new Set(realClassIds).size;
  const nestedLoo = m272.crossValidation.nestedLeaveOneOut.meanAbsoluteErrorPct;
  // M272's own label: small-sample candidate, not independently validated.
  const realLooCriteriaPassed =
    m272.crossValidation.generalizationStatus !== "COUNTERFACTUAL_CANDIDATE_SMALL_SAMPLE_NOT_INDEPENDENTLY_VALIDATED" &&
    nestedLoo <= m272.crossValidation.inSampleMeanAbsoluteErrorPct;

  const guard = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: realCount,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: realLooCriteriaPassed,
  });

  const probeRequested = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: realCount,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: realLooCriteriaPassed,
  });
  const probeOffered = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: realCount,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: true,
  });
  const unit12Pass = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 12,
    syntheticStressBenchProfileCount: 0,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: true,
  });
  const unit12Fail = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 12,
    syntheticStressBenchProfileCount: 0,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: false,
  });
  const unit11 = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 11,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });

  const profiles = buildSyntheticStressProfiles();
  const curves = evaluateRidgeLevels(profiles);
  const perClass: Record<string, number> = {};
  for (const p of profiles) perClass[p.classId] = (perClass[p.classId] ?? 0) + 1;
  const normsMono = curves.every((c, i) => i === 0 || c.weightL2Norm <= curves[i - 1].weightL2Norm);
  const gapsMono = curves.every((c, i) => i === 0 || c.generalizationGap <= curves[i - 1].generalizationGap);

  const body = {
    contract: M295_CONTRACT,
    milestone: "M295" as const,
    prPosition: M295_PR_POSITION,
    sequence: M295_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m272AnchorDigest: m272.counterfactualCalibrationManifestSha256,
    m272AnchorSealValid: verifyCounterfactualCalibrationManifestSeal(m272),
    m272AnchorDigestMatchesExpected: m272.counterfactualCalibrationManifestSha256 === M272_EXPECTED_ANCHOR_SHA256,
    m288TopologyDigest: m288.tesseractTopologyManifestSha256,
    m288TopologySealValid: verifyTesseractTopologySeal(m288).valid,
    m288TopologyDigestMatchesExpected: m288.tesseractTopologyManifestSha256 === M288_EXPECTED_TOPOLOGY_SHA256,
    m289ProjectionDigest: m289.costProjectionManifestSha256,
    m289ProjectionSealValid: verifyCostProjectionSeal(m289).valid,
    m289ProjectionDigestMatchesExpected: m289.costProjectionManifestSha256 === M289_EXPECTED_PROJECTION_SHA256,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    smallSampleGuard: guard,
    syntheticRejectionProbe: {
      description:
        "Adversarial probe: 16 synthetic stress-bench profiles are offered, including an explicit request to count them as CPU_LIVE classes. The guard counts only real CPU_LIVE classes, so promotion stays blocked.",
      offeredSyntheticProfiles: 16,
      requestedCountSyntheticAsCpuLive: probeRequested,
      offeredWithoutRequest: probeOffered,
      syntheticNeverSatisfiesGate:
        probeRequested.promotionAllowed === false &&
        probeOffered.promotionAllowed === false &&
        probeRequested.effectiveCountedClassCount === realCount &&
        unit11.promotionAllowed === false,
      thresholdUnitCheckTwelveRealClassesPassingLoo: unit12Pass,
      thresholdUnitCheckTwelveRealClassesFailingLoo: unit12Fail,
      thresholdUnitCheckElevenRealPlusSynthetic: unit11,
      unitCheckIsNotLivePromotion: true as const,
    },
    realM272Summary: {
      substrate: "CPU_LIVE" as const,
      source: "M272_COUNTERFACTUAL_VS_CALIBRATION_MANIFEST" as const,
      counterfactualCalibrationManifestSha256: m272.counterfactualCalibrationManifestSha256,
      realCpuLiveClassCount: realCount,
      classIds: realClassIds,
      inSampleMaePct: m272.crossValidation.inSampleMeanAbsoluteErrorPct,
      nestedLoocvMaePct: nestedLoo,
      fixedShapeLoocvMaePct: m272.crossValidation.fixedShapeLeaveOneOut.meanAbsoluteErrorPct,
      overfittingGapNestedLooMinusInSamplePct: m272.crossValidation.overfittingGapNestedLooMinusInSamplePct,
      generalizationStatus: m272.crossValidation.generalizationStatus,
      separatedFromSyntheticBench: true as const,
      modified: false as const,
    },
    syntheticStressBench: {
      tag: SYNTHETIC_BENCH_TAG,
      countsTowardCpuLiveValidation: false as const,
      profileCount: profiles.length,
      profilesPerClass: perClass,
      verticesCovered: profiles.map((p) => p.tesseractVertexId),
      perturbationBoundFraction: PERTURBATION_BOUND_FRACTION,
      perturbationRule:
        "perturbedRatio = r + 0.10 * sign(axisBit) * min(r, 1 - r) for source ratio r < 1; for r = 1 (unchanged term) perturbedRatio = 1 - 0.10 * (axisBit = 1 ? 0.5 : 1); cIdle has no ratio (explicit zero). Axis for term i is tesseract axis i mod 4.",
      cvScheme: "Deterministic 4-fold CV over 16 synthetic profiles; fold = vertex div 4, leave-one-class-out (each fold holds out all 4 profiles of one workload class).",
      profiles,
      shrinkageCurves: curves,
      shrinkageSummary: {
        weightL2NormMonotonicallyNonIncreasing: normsMono,
        generalizationGapMonotonicallyNonIncreasing: gapsMono,
        cvMaeAtLambdaZero: curves[0].cvMae,
        cvMaeAtLambdaMax: curves[curves.length - 1].cvMae,
        shrinkageReducesCvMae: curves[curves.length - 1].cvMae < curves[0].cvMae,
        interpretation:
          "On the synthetic stress bench only, ridge shrinkage (lambda > 0) lowers the weight norm and narrows the CV-minus-in-sample gap. This is a SIMULATION_ONLY stability observation and does not validate the M272 counterfactual calibration.",
      },
    },
    honestyFooter: M295_HONESTY_FOOTER,
  };

  return {
    ...body,
    honestyFooter: M295_HONESTY_FOOTER,
    expandedCalibrationManifestSha256: canonicalSha256(body),
  };
}

let memoizedSnapshot: ExpandedCalibrationBenchSnapshot | null = null;

/** Memoized, deeply frozen M295 snapshot. */
export function buildExpandedCalibrationBenchSnapshot(): ExpandedCalibrationBenchSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyExpandedCalibrationSeal(snapshot: ExpandedCalibrationBenchSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { expandedCalibrationManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === expandedCalibrationManifestSha256,
    expectedSha256,
    actualSha256: expandedCalibrationManifestSha256,
  };
}
