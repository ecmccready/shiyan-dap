/**
 * M264 - Virtual Silicon Prediction Accuracy & Calibration Harness
 * (PR 2 of 5 in the M263-M267 Virtual Competitive Benchmarking sequence).
 *
 * Compares a deterministic Virtual Silicon SIMULATION_ONLY analytical predictor
 * against the live CPU_LIVE M253 recursive cost-reduction harness across the
 * four canonical workload classes, measuring:
 *   - per-class residual error: signedErrorPct = predicted - measured
 *   - mean / max absolute error
 *   - pairwise rank-order agreement over all 6 unordered class pairs (i < j)
 *   - fail-closed calibration status (CALIBRATED vs MISCALIBRATED_DRIFT)
 *
 * The Virtual Silicon predictor is derived strictly from each class's canonical
 * 11D workload state vector: normalized domain weights (compute, memory,
 * communication, orchestration) combined with fixed CELL -> CLUSTER -> GLOBAL
 * multiscale attenuation factors. It never reads M253 measured outcomes, so the
 * residuals reported here are genuine and are never adjusted toward 0.
 *
 * Virtual Silicon is SIMULATION_ONLY, evidenceOnly: true and
 * canOverrideCpuGate: false. Its predictions are added evidence only and never
 * gate, replace or override CPU_LIVE acceptance. All reductions are
 * deterministic CPU cost-model percentages, not customer savings and not GPU /
 * Blackwell measurements. Blackwell is a reference envelope, not an imitation.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  normalizeWorkloadState11D,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  workloadStateSignatureSha256,
  type NormalizedWorkloadState11D,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";

export type WorkloadClassId = WorkloadClass;
export const CANONICAL_WORKLOAD_STATES_11D = CANONICAL_WORKLOAD_SEEDS;

export const M264_CONTRACT = "aethel.virtual-competitiveness.prediction-accuracy/1" as const;
export const M264_MILESTONE = "M264" as const;
export const M264_SCHEMA_VERSION = "m264-vs-prediction-accuracy-manifest-v1" as const;
export const M264_RECORD_SCHEMA = "m264-vs-prediction-calibration-record-v1" as const;
export const M264_PREDICTION_SCHEMA = "m264-virtual-silicon-prediction-v1" as const;
export const M264_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M264_SEQUENCE = "M263-M267 Virtual Competitive Benchmarking" as const;

export const M264_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M264_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const REDUCTION_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_REDUCTION_PCT" as const;

export const DEFAULT_MAX_ALLOWED_MAE_PCT = 12 as const;
export const MIN_PAIRWISE_RANK_AGREEMENT_RATIO = 0.666667 as const;

export type CalibrationStatus = "CALIBRATED" | "MISCALIBRATED_DRIFT";
export type MultiscaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export const MULTISCALE_TIERS: readonly MultiscaleTier[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);
export type CostDomain = "execution" | "memory" | "communication" | "orchestration";
export const COST_DOMAINS: readonly CostDomain[] = Object.freeze([
  "execution",
  "memory",
  "communication",
  "orchestration",
]);

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

// ---------------------------------------------------------------------------
// Virtual Silicon SIMULATION_ONLY analytical predictor
// ---------------------------------------------------------------------------

/** Fixed attenuation: fraction of each domain's cost the Virtual Silicon model expects optimization to remove at each multiscale tier. */
export const MULTISCALE_ATTENUATION: Readonly<Record<MultiscaleTier, Readonly<Record<CostDomain, number>>>> =
  Object.freeze({
    CELL: Object.freeze({ execution: 0.85, memory: 0.9, communication: 0.2, orchestration: 0.05 }),
    CLUSTER: Object.freeze({ execution: 0.6, memory: 0.7, communication: 0.55, orchestration: 0.25 }),
    GLOBAL: Object.freeze({ execution: 0.4, memory: 0.45, communication: 0.8, orchestration: 0.5 }),
  });

export const MULTISCALE_TIER_WEIGHTS: Readonly<Record<MultiscaleTier, number>> = Object.freeze({
  CELL: 0.45,
  CLUSTER: 0.35,
  GLOBAL: 0.2,
});

export interface MultiscaleTierPrediction {
  readonly tier: MultiscaleTier;
  readonly tierWeight: number;
  readonly attenuation: Readonly<Record<CostDomain, number>>;
  readonly tierPredictedReductionPct: number;
}

export interface VirtualSiliconPrediction {
  readonly schemaVersion: typeof M264_PREDICTION_SCHEMA;
  readonly milestone: "M264";
  readonly classId: WorkloadClassId;
  readonly predictorSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly stateSignatureSha256: string;
  readonly normalizedState11D: NormalizedWorkloadState11D;
  readonly domainWeights: Readonly<Record<CostDomain, number>>;
  readonly multiscale: readonly MultiscaleTierPrediction[];
  readonly predictedReductionPct: number;
  readonly reductionUnitLabel: typeof REDUCTION_UNIT_LABEL;
  readonly derivation: "predictedReductionPct = 100 * sum_tier tierWeight * sum_domain domainWeight * attenuation[tier][domain] / sum_domain domainWeight";
  readonly predictionSha256: string;
}

export class PredictionClassValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PredictionClassValidationError";
  }
}

export function isWorkloadClassId(value: unknown): value is WorkloadClassId {
  return typeof value === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

/** Domain weights derived only from the normalized 11D workload state. */
export function deriveDomainWeights(n: NormalizedWorkloadState11D): Readonly<Record<CostDomain, number>> {
  return Object.freeze({
    execution: roundTo(0.1 + n.computeIntensityFlopsPerByte * (0.5 + 0.5 * n.matrixDimScale), 9),
    memory: roundTo(0.1 + (n.memoryFootprintBytes + n.cacheHierarchyPressure + (1 - n.workingSetLocalityRatio)) / 3, 9),
    communication: roundTo(0.05 + (n.communicationVolumeBytes + n.collectiveTopologyFanout) / 2, 9),
    orchestration: roundTo(0.05 + (n.orchestrationFanout + n.verificationOverheadRatio) / 2, 9),
  });
}

/**
 * Deterministic Virtual Silicon SIMULATION_ONLY prediction of the cost-model
 * reduction for a canonical workload class. Fail closed on unknown class ids.
 */
export function predictVirtualSiliconReductionPct(classId: unknown): VirtualSiliconPrediction {
  if (!isWorkloadClassId(classId)) {
    throw new PredictionClassValidationError("unknown workload class id");
  }
  const state = CANONICAL_WORKLOAD_STATES_11D[classId];
  const normalized = normalizeWorkloadState11D(state);
  const weights = deriveDomainWeights(normalized);
  const weightSum = COST_DOMAINS.reduce((acc, d) => acc + weights[d], 0);
  let predicted = 0;
  const multiscale = MULTISCALE_TIERS.map((tier) => {
    const att = MULTISCALE_ATTENUATION[tier];
    const tierReduction = COST_DOMAINS.reduce((acc, d) => acc + weights[d] * att[d], 0) / weightSum;
    predicted += MULTISCALE_TIER_WEIGHTS[tier] * tierReduction;
    return Object.freeze({
      tier,
      tierWeight: MULTISCALE_TIER_WEIGHTS[tier],
      attenuation: att,
      tierPredictedReductionPct: roundTo(tierReduction * 100, 6),
    });
  });
  const payload = {
    schemaVersion: M264_PREDICTION_SCHEMA,
    milestone: M264_MILESTONE,
    classId,
    predictorSubstrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    stateSignatureSha256: workloadStateSignatureSha256(state),
    normalizedState11D: normalized,
    domainWeights: weights,
    multiscale: Object.freeze(multiscale),
    predictedReductionPct: roundTo(predicted * 100, 6),
    reductionUnitLabel: REDUCTION_UNIT_LABEL,
    derivation:
      "predictedReductionPct = 100 * sum_tier tierWeight * sum_domain domainWeight * attenuation[tier][domain] / sum_domain domainWeight" as const,
  };
  return Object.freeze({ ...payload, predictionSha256: hashOf(payload) });
}

// ---------------------------------------------------------------------------
// Calibration & rank-order evaluation
// ---------------------------------------------------------------------------

export interface CalibrationInputRecord {
  readonly classId: WorkloadClassId;
  readonly predictedReductionPct: number;
  readonly measuredCpuModelReductionPct: number;
  readonly measuredExactnessVerified?: boolean;
  readonly m253ArtifactDigestSha256?: string | null;
}

export interface CalibrationRecord {
  readonly schemaVersion: typeof M264_RECORD_SCHEMA;
  readonly milestone: "M264";
  readonly classId: WorkloadClassId;
  readonly predictorSubstrate: "SIMULATION_ONLY";
  readonly measuredSubstrate: "CPU_LIVE";
  readonly reductionUnitLabel: typeof REDUCTION_UNIT_LABEL;
  readonly predictedReductionPct: number;
  readonly measuredCpuModelReductionPct: number;
  readonly signedErrorPct: number;
  readonly absoluteErrorPct: number;
  readonly withinCalibrationBand: boolean;
  readonly measuredExactnessVerified: boolean;
  readonly m253ArtifactDigestSha256: string | null;
  readonly calibrationRecordSha256: string;
}

export interface PairwiseRankComparison {
  readonly classI: WorkloadClassId;
  readonly classJ: WorkloadClassId;
  readonly predictedSign: -1 | 0 | 1;
  readonly measuredSign: -1 | 0 | 1;
  readonly agrees: boolean;
}

export interface CalibrationEvaluation {
  readonly records: readonly CalibrationRecord[];
  readonly pairwise: readonly PairwiseRankComparison[];
  readonly pairwisePairCount: number;
  readonly pairwiseAgreements: number;
  readonly pairwiseRankAgreementRatio: number;
  readonly meanAbsoluteErrorPct: number;
  readonly maxAbsoluteErrorPct: number;
  readonly meanSignedErrorPct: number;
  readonly maxAllowedMaePct: number;
  readonly minPairwiseRankAgreementRatio: typeof MIN_PAIRWISE_RANK_AGREEMENT_RATIO;
  readonly maeWithinLimit: boolean;
  readonly rankAgreementWithinLimit: boolean;
  readonly inputsValid: boolean;
  readonly calibrationStatus: CalibrationStatus;
  readonly canOverrideCpuGate: false;
}

function signOf(x: number): -1 | 0 | 1 {
  if (x > 0) return 1;
  if (x < 0) return -1;
  return 0;
}

function finiteNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

/**
 * Pure deterministic calibration evaluator. Fail closed: invalid or empty
 * inputs, MAE above the allowed limit, or rank agreement below
 * MIN_PAIRWISE_RANK_AGREEMENT_RATIO all yield MISCALIBRATED_DRIFT.
 */
export function evaluatePredictionCalibration(
  records: readonly CalibrationInputRecord[],
  maxAllowedMaePct: number = DEFAULT_MAX_ALLOWED_MAE_PCT,
): CalibrationEvaluation {
  const limitValid = finiteNumber(maxAllowedMaePct) && maxAllowedMaePct >= 0;
  const inputsValid =
    limitValid &&
    Array.isArray(records) &&
    records.length >= 2 &&
    records.every(
      (r) =>
        r !== null &&
        typeof r === "object" &&
        isWorkloadClassId(r.classId) &&
        finiteNumber(r.predictedReductionPct) &&
        finiteNumber(r.measuredCpuModelReductionPct),
    ) &&
    new Set(records.map((r) => r.classId)).size === records.length;

  const safeRecords = inputsValid ? records : [];
  const outRecords = safeRecords.map((r) => {
    const signed = roundTo(r.predictedReductionPct - r.measuredCpuModelReductionPct, 6);
    const absolute = roundTo(Math.abs(signed), 6);
    const payload = {
      schemaVersion: M264_RECORD_SCHEMA,
      milestone: M264_MILESTONE,
      classId: r.classId,
      predictorSubstrate: "SIMULATION_ONLY" as const,
      measuredSubstrate: "CPU_LIVE" as const,
      reductionUnitLabel: REDUCTION_UNIT_LABEL,
      predictedReductionPct: r.predictedReductionPct,
      measuredCpuModelReductionPct: r.measuredCpuModelReductionPct,
      signedErrorPct: signed,
      absoluteErrorPct: absolute,
      withinCalibrationBand: limitValid && absolute <= maxAllowedMaePct,
      measuredExactnessVerified: r.measuredExactnessVerified === true,
      m253ArtifactDigestSha256: r.m253ArtifactDigestSha256 ?? null,
    };
    return Object.freeze({ ...payload, calibrationRecordSha256: hashOf(payload) });
  });

  const pairwise: PairwiseRankComparison[] = [];
  for (let i = 0; i < outRecords.length; i++) {
    for (let j = i + 1; j < outRecords.length; j++) {
      const a = outRecords[i];
      const b = outRecords[j];
      const ps = signOf(a.predictedReductionPct - b.predictedReductionPct);
      const ms = signOf(a.measuredCpuModelReductionPct - b.measuredCpuModelReductionPct);
      pairwise.push(
        Object.freeze({ classI: a.classId, classJ: b.classId, predictedSign: ps, measuredSign: ms, agrees: ps === ms }),
      );
    }
  }
  const agreements = pairwise.filter((p) => p.agrees).length;
  const ratio = pairwise.length > 0 ? roundTo(agreements / pairwise.length, 6) : 0;
  const abs = outRecords.map((r) => r.absoluteErrorPct);
  const mae = abs.length > 0 ? roundTo(abs.reduce((s, v) => s + v, 0) / abs.length, 6) : 0;
  const maxAbs = abs.length > 0 ? roundTo(Math.max(...abs), 6) : 0;
  const meanSigned =
    outRecords.length > 0 ? roundTo(outRecords.reduce((s, r) => s + r.signedErrorPct, 0) / outRecords.length, 6) : 0;
  const maeOk = inputsValid && mae <= maxAllowedMaePct;
  const rankOk = inputsValid && ratio >= MIN_PAIRWISE_RANK_AGREEMENT_RATIO;
  return Object.freeze({
    records: Object.freeze(outRecords),
    pairwise: Object.freeze(pairwise),
    pairwisePairCount: pairwise.length,
    pairwiseAgreements: agreements,
    pairwiseRankAgreementRatio: ratio,
    meanAbsoluteErrorPct: mae,
    maxAbsoluteErrorPct: maxAbs,
    meanSignedErrorPct: meanSigned,
    maxAllowedMaePct: limitValid ? maxAllowedMaePct : -1,
    minPairwiseRankAgreementRatio: MIN_PAIRWISE_RANK_AGREEMENT_RATIO,
    maeWithinLimit: maeOk,
    rankAgreementWithinLimit: rankOk,
    inputsValid,
    calibrationStatus: maeOk && rankOk ? "CALIBRATED" : "MISCALIBRATED_DRIFT",
    canOverrideCpuGate: false as const,
  });
}

export function verifyCalibrationRecordSeal(record: CalibrationRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.calibrationRecordSha256;
  return hashOf(rest) === record.calibrationRecordSha256;
}

// ---------------------------------------------------------------------------
// Canonical calibration run
// ---------------------------------------------------------------------------

export interface MiscalibrationFaultProbeCase {
  readonly label: "INVERTED_PREDICTIONS" | "UNIFORM_POSITIVE_DRIFT" | "SINGLE_CLASS_DRIFT" | "EMPTY_INPUT";
  readonly evaluation: CalibrationEvaluation;
  readonly failClosed: boolean;
  readonly canOverrideCpuGate: false;
}

export interface MiscalibrationFaultProbe {
  readonly cases: readonly MiscalibrationFaultProbeCase[];
  readonly allFailClosed: boolean;
}

export interface LiveCpuSummaryMs {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly substrate: "CPU_LIVE";
  readonly m253LiveMs: number;
  readonly m254LiveMs: number;
  readonly m253Evaluations: number;
  readonly totalMs: number;
  readonly note: string;
}

export interface PredictionAccuracyManifest {
  readonly schemaVersion: typeof M264_SCHEMA_VERSION;
  readonly contract: typeof M264_CONTRACT;
  readonly milestone: "M264";
  readonly sequence: typeof M264_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly reductionUnitLabel: typeof REDUCTION_UNIT_LABEL;
  readonly costModelUnitsOnly: true;
  readonly predictor: {
    readonly predictorSubstrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly inputSource: "CANONICAL_11D_WORKLOAD_STATE_ONLY";
    readonly readsMeasuredCpuOutcomes: false;
    readonly multiscaleTiers: readonly MultiscaleTier[];
    readonly multiscaleAttenuation: typeof MULTISCALE_ATTENUATION;
    readonly multiscaleTierWeights: typeof MULTISCALE_TIER_WEIGHTS;
    readonly predictions: readonly VirtualSiliconPrediction[];
  };
  readonly classCount: number;
  readonly calibration: CalibrationEvaluation;
  readonly calibrationStatus: CalibrationStatus;
  readonly miscalibrationFaultProbe: MiscalibrationFaultProbe;
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
    readonly multiscaleTiers: readonly MultiscaleTier[];
  };
  readonly commercialPosture: {
    readonly coreMetric: typeof M264_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly blackwellPosture: {
    readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
    readonly role: "REFERENCE_ENVELOPE_NOT_IMITATION";
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly fabricatedHardwareNumbers: false;
    readonly measuredBlackwellMetrics: null;
  };
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly calibrationManifestSha256: string;
  readonly liveCpuSummaryMs: LiveCpuSummaryMs;
}

function runFaultProbe(
  canonical: readonly CalibrationInputRecord[],
  maxAllowedMaePct: number,
): MiscalibrationFaultProbe {
  const reversed = canonical.map((r) => r.predictedReductionPct).reverse();
  const cases: MiscalibrationFaultProbeCase[] = [];
  const push = (label: MiscalibrationFaultProbeCase["label"], evaluation: CalibrationEvaluation) => {
    cases.push(
      Object.freeze({
        label,
        evaluation,
        failClosed: evaluation.calibrationStatus === "MISCALIBRATED_DRIFT" && evaluation.canOverrideCpuGate === false,
        canOverrideCpuGate: false as const,
      }),
    );
  };
  push(
    "INVERTED_PREDICTIONS",
    evaluatePredictionCalibration(
      canonical.map((r, i) => ({ ...r, predictedReductionPct: reversed[i] })),
      maxAllowedMaePct,
    ),
  );
  push(
    "UNIFORM_POSITIVE_DRIFT",
    evaluatePredictionCalibration(
      canonical.map((r) => ({ ...r, predictedReductionPct: roundTo(r.predictedReductionPct + 25, 6) })),
      maxAllowedMaePct,
    ),
  );
  push(
    "SINGLE_CLASS_DRIFT",
    evaluatePredictionCalibration(
      canonical.map((r, i) => (i === 0 ? { ...r, predictedReductionPct: roundTo(r.predictedReductionPct - 60, 6) } : r)),
      maxAllowedMaePct,
    ),
  );
  push("EMPTY_INPUT", evaluatePredictionCalibration([], maxAllowedMaePct));
  return Object.freeze({ cases: Object.freeze(cases), allFailClosed: cases.every((c) => c.failClosed) });
}

/**
 * Runs live CPU_LIVE M253 across all 4 canonical workload classes, compares
 * against the Virtual Silicon SIMULATION_ONLY predictor, and emits a
 * SHA-256-sealed manifest. Live wall-clock timings are excluded from the seal.
 */
export function runPredictionAccuracyCalibration(
  maxAllowedMaePct: number = DEFAULT_MAX_ALLOWED_MAE_PCT,
): PredictionAccuracyManifest {
  const predictions = WORKLOAD_CLASSES.map((cls) => predictVirtualSiliconReductionPct(cls));
  const inputs: CalibrationInputRecord[] = [];
  let m253LiveMs = 0;
  let m253Evaluations = 0;
  for (const cls of WORKLOAD_CLASSES) {
    const artifact = runRecursiveCostReduction(CANONICAL_WORKLOAD_STATES_11D[cls], {
      iterations: DEFAULT_RECURSIVE_ITERATIONS,
    });
    m253LiveMs += artifact.liveCpuRunSummary.totalLiveMs;
    m253Evaluations += artifact.liveCpuRunSummary.evaluations;
    const verified =
      artifact.exactnessVerified === true &&
      artifact.monotoneInvariantHeld === true &&
      artifact.stepTrace.every((s) => s.exactnessVerified === true && s.monotoneHeld === true);
    const measured =
      verified && artifact.baselineJ > 0
        ? roundTo(((artifact.baselineJ - artifact.finalJ) / artifact.baselineJ) * 100, 6)
        : 0;
    const prediction = predictions.find((p) => p.classId === cls);
    inputs.push({
      classId: cls,
      predictedReductionPct: prediction ? prediction.predictedReductionPct : Number.NaN,
      measuredCpuModelReductionPct: measured,
      measuredExactnessVerified: verified,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
    });
  }
  const calibration = evaluatePredictionCalibration(inputs, maxAllowedMaePct);

  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const m254LiveMs = suite.classes.reduce(
    (s, c) => s + c.liveCpuTimingMs.baselineMs + c.liveCpuTimingMs.structuredMs + c.liveCpuTimingMs.verificationMs,
    0,
  );

  const body = {
    schemaVersion: M264_SCHEMA_VERSION,
    contract: M264_CONTRACT,
    milestone: M264_MILESTONE,
    sequence: M264_SEQUENCE,
    firstVertical: M264_FIRST_VERTICAL,
    substrate: "CPU_LIVE" as const,
    reductionUnitLabel: REDUCTION_UNIT_LABEL,
    costModelUnitsOnly: true as const,
    predictor: Object.freeze({
      predictorSubstrate: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      inputSource: "CANONICAL_11D_WORKLOAD_STATE_ONLY" as const,
      readsMeasuredCpuOutcomes: false as const,
      multiscaleTiers: MULTISCALE_TIERS,
      multiscaleAttenuation: MULTISCALE_ATTENUATION,
      multiscaleTierWeights: MULTISCALE_TIER_WEIGHTS,
      predictions: Object.freeze(predictions),
    }),
    classCount: calibration.records.length,
    calibration,
    calibrationStatus: calibration.calibrationStatus,
    miscalibrationFaultProbe: runFaultProbe(inputs, maxAllowedMaePct),
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
      multiscaleTiers: MULTISCALE_TIERS,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M264_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    blackwellPosture: Object.freeze({
      referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
      role: "REFERENCE_ENVELOPE_NOT_IMITATION" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M264_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    calibrationManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      m253LiveMs: roundTo(m253LiveMs, 3),
      m254LiveMs: roundTo(m254LiveMs, 3),
      m253Evaluations,
      totalMs: roundTo(m253LiveMs + m254LiveMs, 3),
      note: "Live host CPU wall-clock telemetry; excluded from calibrationManifestSha256.",
    }),
  });
}

export function verifyCalibrationManifestSeal(manifest: PredictionAccuracyManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.calibrationManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.calibrationManifestSha256;
}
