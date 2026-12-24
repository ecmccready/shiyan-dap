/**
 * M246 - Multi-Workload Drift & Calibration Sensitivity Guardrail Engine
 * (aethel.residual-drift-guardrail/1).
 *
 * Deterministic, side-effect-free guardrail over the live Recursive Residual
 * Virtual Chip stack:
 *   M233 residual-calibration.ts             (ridge residual calibration, held-out gate)
 *   M234 tetrahedral-topology-warping.ts     (workload-aware warped tetrahedral graphs)
 *   M237 independent-workload-validation.ts  (disjoint held-out family validation)
 *   M238 residual-virtual-chip-manifest.ts   (six canonical workload presets)
 *   M239 residual-cpu-live-bridge.ts         (dual-lane CPU_LIVE <-> SIMULATION_ONLY bridge)
 *   M240 residual-workbench-infusion.ts      (canonical anchor digests)
 *
 * For a canonical workload preset and a drift stress level (0 NOMINAL,
 * 1 MODERATE_OOD_SHIFT, 2 SEVERE_OOD_DRIFT) the engine builds a preset-conditioned
 * view of the disjoint M237 independent held-out suite, injects a deterministic
 * out-of-distribution perturbation (covariate shift on the 11D workload state plus
 * residual scale inflation and bias), and measures:
 *   - stressed held-out calibrated RMSE,
 *   - calibrated-band epistemic coverage (band derived from the M233 held-out split),
 *   - drift z-score (standardized residual error plus covariate shift magnitude),
 *   - sensitivity delta versus the nominal baseline of the same preset.
 * Deterministic threshold rules then emit NOMINAL_CALIBRATED, CAUTION_MONITORING or
 * FALLBACK_TO_UNWARPED_BASELINE. Severe drift fails closed to the unwarped baseline
 * simulation route with explicit reason codes.
 *
 * Pure computation: no writes, no persistence, no network. Every value is
 * SIMULATION_ONLY modeled evidence that can only appear as added evidence in Proof
 * and Acceptance; it can never override a CPU_LIVE commercial acceptance gate.
 * No measured hardware advantage is claimed.
 */
import {
  STATE_AXES,
  analyticalReferenceBaseline,
  fitResidualCalibration,
  generateSyntheticObservations,
  heldOutBenchmarkGate,
  predictCalibrated,
  runResidualCalibrationEngine,
  type CalibrationObservation,
  type CalibratedResidualModel,
  type WorkloadState,
} from "./residual-calibration";
import {
  CHIP_SCALES,
  buildWarpedTopologyGraph,
  rankWarpedTopologies,
} from "./tetrahedral-topology-warping";
import {
  checkDisjointness,
  defaultTrainingObservations,
  generateIndependentValidationSuite,
  runDefaultIndependentWorkloadValidation,
  type IndependentValidationRecord,
} from "./independent-workload-validation";
import {
  WORKLOAD_PRESET_IDS,
  resolveWorkloadPreset,
  type WorkloadPresetId,
} from "./residual-virtual-chip-manifest";
import {
  assembleDualLaneResidualEvidencePacket,
  assertNonMixingInvariant,
  buildDualLaneResidualEvidencePacket,
  cpuLiveLaneDigest,
  type CpuLiveCommercialEvidence,
  type CpuLiveCommercialEvidencePayload,
  type DualLaneResidualEvidencePacket,
} from "./residual-cpu-live-bridge";
import { canonicalAnchors } from "./residual-workbench-infusion";
import { deepFreeze, hashOf } from "./contract";

export const RESIDUAL_DRIFT_GUARDRAIL_CONTRACT = "aethel.residual-drift-guardrail/1" as const;
export const RESIDUAL_DRIFT_GUARDRAIL_MILESTONE = "M246" as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export type DriftStressLevel = 0 | 1 | 2;
export type DriftStressLabel = "NOMINAL" | "MODERATE_OOD_SHIFT" | "SEVERE_OOD_DRIFT";
export type DriftGuardrailVerdict =
  | "NOMINAL_CALIBRATED"
  | "CAUTION_MONITORING"
  | "FALLBACK_TO_UNWARPED_BASELINE";
export type DriftActiveRoute = "CALIBRATED_RESIDUAL_VIRTUAL_CHIP" | "UNWARPED_BASELINE_SIMULATION";
export type DriftReasonCode =
  | "RMSE_THRESHOLD_EXCEEDED"
  | "EPISTEMIC_COVERAGE_DROP"
  | "DRIFT_ZSCORE_EXCEEDED"
  | "RMSE_SENSITIVITY_ELEVATED"
  | "EPISTEMIC_COVERAGE_BELOW_NOMINAL"
  | "DRIFT_ZSCORE_ELEVATED"
  | "NOMINAL_BASELINE_NOT_CALIBRATED";

export const DRIFT_STRESS_LEVELS: readonly DriftStressLevel[] = Object.freeze([0, 1, 2] as const);
export const DRIFT_STRESS_LABELS: Readonly<Record<DriftStressLevel, DriftStressLabel>> = Object.freeze({
  0: "NOMINAL",
  1: "MODERATE_OOD_SHIFT",
  2: "SEVERE_OOD_DRIFT",
});

export interface DriftStressProfile {
  readonly stress: DriftStressLevel;
  readonly label: DriftStressLabel;
  /** Absolute per-axis covariate shift applied to the 11D workload state (clamped to [0, 1]). */
  readonly covariateShift: number;
  /** Multiplier on the declared synthetic residual (1 = unchanged law). */
  readonly residualScale: number;
  /** Additive residual bias. */
  readonly residualBias: number;
}

export const DRIFT_STRESS_PROFILES: Readonly<Record<DriftStressLevel, DriftStressProfile>> = deepFreeze({
  0: { stress: 0, label: "NOMINAL", covariateShift: 0, residualScale: 1, residualBias: 0 },
  1: { stress: 1, label: "MODERATE_OOD_SHIFT", covariateShift: 0.03, residualScale: 1.08, residualBias: 0.003 },
  2: { stress: 2, label: "SEVERE_OOD_DRIFT", covariateShift: 0.6, residualScale: 3, residualBias: 0.1 },
});

/** Deterministic OOD direction: pressure / irregularity axes up, intensity / locality axes down. */
export const COVARIATE_SHIFT_DIRECTION: Readonly<Record<(typeof STATE_AXES)[number], 1 | -1>> = Object.freeze({
  arithmeticIntensity: -1,
  parallelism: -1,
  workingSetPressure: 1,
  dependencyDensity: -1,
  memoryLocality: -1,
  communicationIntensity: 1,
  batching: -1,
  precisionPressure: -1,
  sparsity: 1,
  faultTolerance: -1,
  verificationOverhead: -1,
});

/** Weight of the preset state in the preset-conditioned held-out view. */
export const PRESET_CONDITIONING_WEIGHT = 0.15 as const;

export interface DriftGuardrailThresholds {
  readonly nominalMinCoverage: number;
  readonly cautionRmseRatio: number;
  readonly cautionZScore: number;
  readonly fallbackRmse: number;
  readonly fallbackCoverage: number;
  readonly fallbackZScore: number;
  readonly covariateShiftUnit: number;
}

export const DEFAULT_DRIFT_GUARDRAIL_THRESHOLDS: DriftGuardrailThresholds = Object.freeze({
  nominalMinCoverage: 0.85,
  cautionRmseRatio: 1.1,
  cautionZScore: 2.5,
  fallbackRmse: 0.1,
  fallbackCoverage: 0.5,
  fallbackZScore: 8,
  covariateShiftUnit: 0.05,
});

export interface ResidualDriftGuardrailOptions {
  readonly workload?: string;
  readonly driftStress?: number;
}

export class ResidualDriftGuardrailError extends Error {
  readonly code: "UNKNOWN_WORKLOAD_PRESET" | "INVALID_DRIFT_STRESS";
  constructor(code: "UNKNOWN_WORKLOAD_PRESET" | "INVALID_DRIFT_STRESS", detail: string) {
    super(code + ":" + detail);
    this.name = "ResidualDriftGuardrailError";
    this.code = code;
  }
}

export interface ResidualDriftGuardrailHonesty {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly gateNonOverrideInvariant: true;
  readonly serverWrites: false;
  readonly databaseCalls: false;
}

export const RESIDUAL_DRIFT_GUARDRAIL_HONESTY: ResidualDriftGuardrailHonesty = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerSubstrate: true,
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
  measuredHardwareAdvantageClaimed: false,
  mixedIntoCpuLiveMetrics: false,
  gateNonOverrideInvariant: true,
  serverWrites: false,
  databaseCalls: false,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function round10(v: number): number {
  return Number(v.toFixed(10));
}

function rmse(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return Math.sqrt(values.reduce((acc, v) => acc + v * v, 0) / values.length);
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function referenceOf(o: CalibrationObservation): number {
  return analyticalReferenceBaseline(o.state, o.scale, o.topology, o.m194FamilyIndex ?? 0).yReference;
}

export function resolveDriftWorkload(value: unknown): WorkloadPresetId {
  if (value === undefined) return "default";
  if (typeof value !== "string" || resolveWorkloadPreset(value) === null) {
    throw new ResidualDriftGuardrailError("UNKNOWN_WORKLOAD_PRESET", String(value));
  }
  return value as WorkloadPresetId;
}

export function resolveDriftStress(value: unknown): DriftStressLevel {
  if (value === undefined) return 0;
  if (value === 0 || value === 1 || value === 2) return value;
  throw new ResidualDriftGuardrailError("INVALID_DRIFT_STRESS", String(value));
}

// ---------------------------------------------------------------------------
// Report shapes
// ---------------------------------------------------------------------------

export interface DriftStressEvaluation {
  readonly workloadId: WorkloadPresetId;
  readonly stress: DriftStressLevel;
  readonly stressLabel: DriftStressLabel;
  readonly profile: DriftStressProfile;
  readonly heldOutRecordCount: number;
  readonly stressedHeldOutRmseCalibrated: number;
  readonly stressedHeldOutRmseReference: number;
  readonly nominalHeldOutRmseCalibrated: number;
  readonly sensitivityDeltaRmse: number;
  readonly rmseRatioVsNominal: number;
  readonly epistemicBandCoverage: number;
  readonly nominalEpistemicBandCoverage: number;
  readonly coverageDropVsNominal: number;
  readonly modelIntervalCoverage95: number;
  readonly epistemicIntervalWidth: number;
  readonly nominalEpistemicIntervalWidth: number;
  readonly epistemicIntervalWidening: number;
  readonly residualDriftZScore: number;
  readonly meanCovariateShift: number;
  readonly driftZScore: number;
  readonly verdict: DriftGuardrailVerdict;
  readonly fallbackTriggered: boolean;
  readonly activeRoute: DriftActiveRoute;
  readonly reasonCodes: readonly DriftReasonCode[];
  readonly finite: boolean;
}

export interface PresetDriftCurve {
  readonly workloadId: WorkloadPresetId;
  readonly evaluations: readonly DriftStressEvaluation[];
  readonly rmseMonotonic: boolean;
  readonly zScoreMonotonic: boolean;
  readonly coverageNonIncreasing: boolean;
  readonly severeFallbackTriggered: boolean;
}

export interface LiveBaselineEvidence {
  readonly m233: {
    readonly heldOutGateVerdict: "PASS" | "FAIL";
    readonly heldOutCount: number;
    readonly disjoint: boolean;
    readonly heldOutRmseReference: number;
    readonly heldOutRmseCalibrated: number;
    readonly coverage95: number;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly modelSha256: string;
    readonly reportSha256: string;
  };
  readonly m234: {
    readonly workloadId: WorkloadPresetId;
    readonly candidateCount: number;
    readonly selectedScale: string;
    readonly selectedTopology: number;
    readonly bestConnectedScale: string;
    readonly bestConnectedTopology: number;
    readonly bestConnectedWarpExpansionRatio: number;
    readonly graphsConnected: number;
    readonly graphsChecked: number;
    readonly allGraphsConnected: boolean;
    readonly reportSha256: string;
  };
  readonly m237: {
    readonly verdict: "PASS" | "FAIL";
    readonly familyCount: number;
    readonly heldOutRecordCount: number;
    readonly disjoint: boolean;
    readonly rmseCalibrated: number;
    readonly coverage95: number;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly reportSha256: string;
  };
  readonly calibrationBand: {
    readonly source: "M233_HELD_OUT_SPLIT_ABS_CALIBRATED_ERROR_Q95_X1_5";
    readonly halfWidth: number;
    readonly trainRmseCalibrated: number;
  };
  readonly heldOutView: {
    readonly source: "M237_INDEPENDENT_SUITE_PRESET_CONDITIONED";
    readonly presetConditioningWeight: number;
    readonly recordCount: number;
    readonly disjointFromTraining: boolean;
  };
}

export interface DualLaneGuardrailEvidence {
  readonly lane1SubstrateMode: string;
  readonly lane1CpuLiveGate: string;
  readonly lane2SubstrateMode: "SIMULATION_ONLY";
  readonly lane2EvidenceOnly: true;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly gateNonOverrideInvariant: true;
  readonly nonMixingGuardPassed: boolean;
  readonly negativeProof: {
    readonly failingLane1Gate: string;
    readonly combinedVerdict: string;
    readonly failingGateRemainsFail: boolean;
    readonly tamperedOverrideRejected: boolean;
  };
  readonly driftResultsRole: "ADDED_EVIDENCE_ONLY_IN_PROOF_AND_ACCEPTANCE";
  readonly ok: boolean;
}

export interface AnchorPinning {
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveMatchesPinned: boolean;
  readonly portableModelMatchesPinned: boolean;
  readonly anchorsPreserved: boolean;
  readonly ok: boolean;
}

export interface ResidualDriftGuardrailReport {
  readonly contract: typeof RESIDUAL_DRIFT_GUARDRAIL_CONTRACT;
  readonly milestone: typeof RESIDUAL_DRIFT_GUARDRAIL_MILESTONE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly workload: WorkloadPresetId;
  readonly driftStress: DriftStressLevel;
  readonly stressLabel: DriftStressLabel;
  readonly allowedWorkloads: readonly WorkloadPresetId[];
  readonly allowedDriftStress: readonly DriftStressLevel[];
  readonly verdict: DriftGuardrailVerdict;
  readonly fallbackTriggered: boolean;
  readonly activeRoute: DriftActiveRoute;
  readonly reasonCodes: readonly DriftReasonCode[];
  readonly selected: DriftStressEvaluation;
  readonly stressCurve: readonly DriftStressEvaluation[];
  readonly multiWorkloadCurves: readonly PresetDriftCurve[];
  readonly monotonicity: {
    readonly allPresetsRmseMonotonic: boolean;
    readonly allPresetsZScoreMonotonic: boolean;
    readonly allPresetsSevereFallback: boolean;
    readonly allPresetsNominalCalibrated: boolean;
  };
  readonly thresholds: DriftGuardrailThresholds;
  readonly liveBaseline: LiveBaselineEvidence;
  readonly dualLane: DualLaneGuardrailEvidence;
  readonly anchors: AnchorPinning;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly gateNonOverrideInvariant: true;
  readonly honesty: ResidualDriftGuardrailHonesty;
  readonly driftGuardrailSha256: string;
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

interface Context {
  readonly train: readonly CalibrationObservation[];
  readonly model: CalibratedResidualModel;
  readonly suite: readonly IndependentValidationRecord[];
  readonly bandHalfWidth: number;
  readonly trainRmse: number;
}

function buildContext(): Context {
  const train = defaultTrainingObservations();
  const model = fitResidualCalibration(train);
  const suite = generateIndependentValidationSuite();
  const m233Held = generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout" });
  const absErr = m233Held
    .map((o) => Math.abs(o.yMeasured - predictCalibrated(model, o).yHat))
    .sort((a, b) => a - b);
  const q95 = absErr[Math.max(0, Math.ceil(0.95 * absErr.length) - 1)] ?? 0;
  const trainRes = train.map((o) => o.yMeasured - predictCalibrated(model, o).yHat);
  return { train, model, suite, bandHalfWidth: q95 * 1.5, trainRmse: rmse(trainRes) };
}

interface RawMetrics {
  readonly rmseCal: number;
  readonly rmseRef: number;
  readonly bandCoverage: number;
  readonly modelCoverage: number;
  readonly intervalWidth: number;
  readonly meanCovariateShift: number;
  readonly finite: boolean;
}

function conditionedState(record: IndependentValidationRecord, preset: WorkloadState): WorkloadState {
  const rec = {} as Record<(typeof STATE_AXES)[number], number>;
  for (const axis of STATE_AXES) {
    rec[axis] = (1 - PRESET_CONDITIONING_WEIGHT) * record.state[axis] + PRESET_CONDITIONING_WEIGHT * preset[axis];
  }
  return rec;
}

function evaluateRaw(ctx: Context, preset: WorkloadState, profile: DriftStressProfile): RawMetrics {
  const errs: number[] = [];
  const refErrs: number[] = [];
  let bandCovered = 0;
  let modelCovered = 0;
  let widthSum = 0;
  let shiftSum = 0;
  let finite = true;
  const z95 = 1.959963984540054;
  for (const r of ctx.suite) {
    const base = conditionedState(r, preset);
    const shifted = {} as Record<(typeof STATE_AXES)[number], number>;
    for (const axis of STATE_AXES) {
      shifted[axis] = clamp01(base[axis] + COVARIATE_SHIFT_DIRECTION[axis] * profile.covariateShift);
      shiftSum += Math.abs(shifted[axis] - base[axis]);
    }
    const o: IndependentValidationRecord = { ...r, state: shifted };
    const ref = referenceOf(o);
    const pred = predictCalibrated(ctx.model, o);
    const yStressed = ref + profile.residualScale * (r.yMeasured - referenceOf(r)) + profile.residualBias;
    const eCal = yStressed - pred.yHat;
    const eRef = yStressed - pred.yReference;
    errs.push(eCal);
    refErrs.push(eRef);
    if (Math.abs(eCal) <= ctx.bandHalfWidth) bandCovered += 1;
    if (Math.abs(eCal) <= z95 * pred.sigma) modelCovered += 1;
    widthSum += 2 * z95 * pred.sigma;
    for (const v of [ref, pred.yHat, pred.sigma, yStressed, eCal]) if (!Number.isFinite(v)) finite = false;
  }
  const n = Math.max(1, ctx.suite.length);
  return {
    rmseCal: rmse(errs),
    rmseRef: rmse(refErrs),
    bandCoverage: bandCovered / n,
    modelCoverage: modelCovered / n,
    intervalWidth: widthSum / n,
    meanCovariateShift: shiftSum / (n * STATE_AXES.length),
    finite,
  };
}

function decideVerdict(
  stress: DriftStressLevel,
  raw: RawMetrics,
  nominal: RawMetrics,
  z: number,
  baselineCalibrated: boolean,
  t: DriftGuardrailThresholds,
): { verdict: DriftGuardrailVerdict; reasons: DriftReasonCode[] } {
  const reasons: DriftReasonCode[] = [];
  if (raw.rmseCal > t.fallbackRmse) reasons.push("RMSE_THRESHOLD_EXCEEDED");
  if (raw.bandCoverage < t.fallbackCoverage) reasons.push("EPISTEMIC_COVERAGE_DROP");
  if (z > t.fallbackZScore) reasons.push("DRIFT_ZSCORE_EXCEEDED");
  // Severe drift fails closed even if no individual threshold fired.
  if (stress === 2) return { verdict: "FALLBACK_TO_UNWARPED_BASELINE", reasons };
  if (reasons.length > 0) return { verdict: "FALLBACK_TO_UNWARPED_BASELINE", reasons };

  if (stress === 0) {
    if (baselineCalibrated && raw.bandCoverage >= t.nominalMinCoverage && raw.finite) {
      return { verdict: "NOMINAL_CALIBRATED", reasons };
    }
    return { verdict: "FALLBACK_TO_UNWARPED_BASELINE", reasons: ["NOMINAL_BASELINE_NOT_CALIBRATED"] };
  }

  if (raw.rmseCal > nominal.rmseCal * t.cautionRmseRatio) reasons.push("RMSE_SENSITIVITY_ELEVATED");
  if (raw.bandCoverage < t.nominalMinCoverage) reasons.push("EPISTEMIC_COVERAGE_BELOW_NOMINAL");
  if (z > t.cautionZScore) reasons.push("DRIFT_ZSCORE_ELEVATED");
  if (reasons.length > 0) return { verdict: "CAUTION_MONITORING", reasons };
  return { verdict: "NOMINAL_CALIBRATED", reasons };
}

function evaluateCurve(
  ctx: Context,
  workloadId: WorkloadPresetId,
  baselineCalibrated: boolean,
  t: DriftGuardrailThresholds,
): PresetDriftCurve {
  const preset = resolveWorkloadPreset(workloadId);
  if (!preset) throw new ResidualDriftGuardrailError("UNKNOWN_WORKLOAD_PRESET", workloadId);
  const raws = DRIFT_STRESS_LEVELS.map((s) => evaluateRaw(ctx, preset.state, DRIFT_STRESS_PROFILES[s]));
  const nominal = raws[0];
  const evaluations = DRIFT_STRESS_LEVELS.map((s, i): DriftStressEvaluation => {
    const raw = raws[i];
    const residualZ = ctx.trainRmse > 0 ? raw.rmseCal / ctx.trainRmse : 0;
    const z = residualZ + raw.meanCovariateShift / t.covariateShiftUnit;
    const decision = decideVerdict(s, raw, nominal, z, baselineCalibrated, t);
    const fallback = decision.verdict === "FALLBACK_TO_UNWARPED_BASELINE";
    return {
      workloadId,
      stress: s,
      stressLabel: DRIFT_STRESS_LABELS[s],
      profile: DRIFT_STRESS_PROFILES[s],
      heldOutRecordCount: ctx.suite.length,
      stressedHeldOutRmseCalibrated: round10(raw.rmseCal),
      stressedHeldOutRmseReference: round10(raw.rmseRef),
      nominalHeldOutRmseCalibrated: round10(nominal.rmseCal),
      sensitivityDeltaRmse: round10(raw.rmseCal - nominal.rmseCal),
      rmseRatioVsNominal: round10(nominal.rmseCal > 0 ? raw.rmseCal / nominal.rmseCal : 0),
      epistemicBandCoverage: round10(raw.bandCoverage),
      nominalEpistemicBandCoverage: round10(nominal.bandCoverage),
      coverageDropVsNominal: round10(nominal.bandCoverage - raw.bandCoverage),
      modelIntervalCoverage95: round10(raw.modelCoverage),
      epistemicIntervalWidth: round10(raw.intervalWidth),
      nominalEpistemicIntervalWidth: round10(nominal.intervalWidth),
      epistemicIntervalWidening: round10(raw.intervalWidth - nominal.intervalWidth),
      residualDriftZScore: round10(residualZ),
      meanCovariateShift: round10(raw.meanCovariateShift),
      driftZScore: round10(z),
      verdict: decision.verdict,
      fallbackTriggered: fallback,
      activeRoute: fallback ? "UNWARPED_BASELINE_SIMULATION" : "CALIBRATED_RESIDUAL_VIRTUAL_CHIP",
      reasonCodes: decision.reasons,
      finite: raw.finite,
    };
  });
  const e = evaluations;
  return {
    workloadId,
    evaluations,
    rmseMonotonic:
      e[0].stressedHeldOutRmseCalibrated <= e[1].stressedHeldOutRmseCalibrated &&
      e[1].stressedHeldOutRmseCalibrated <= e[2].stressedHeldOutRmseCalibrated,
    zScoreMonotonic: e[0].driftZScore <= e[1].driftZScore && e[1].driftZScore <= e[2].driftZScore,
    coverageNonIncreasing:
      e[0].epistemicBandCoverage >= e[1].epistemicBandCoverage &&
      e[1].epistemicBandCoverage >= e[2].epistemicBandCoverage,
    severeFallbackTriggered: e[2].fallbackTriggered,
  };
}

// ---------------------------------------------------------------------------
// Live baseline, dual-lane and anchors
// ---------------------------------------------------------------------------

function liveBaseline(ctx: Context, workloadId: WorkloadPresetId): LiveBaselineEvidence {
  const engine = runResidualCalibrationEngine();
  const preset = resolveWorkloadPreset(workloadId);
  if (!preset) throw new ResidualDriftGuardrailError("UNKNOWN_WORKLOAD_PRESET", workloadId);
  const topo = rankWarpedTopologies(preset.state);
  let connected = 0;
  let checked = 0;
  for (const scale of CHIP_SCALES) {
    for (const entry of topo.ranking.filter((x) => x.scale === scale)) {
      const g = buildWarpedTopologyGraph(preset.state, entry.scale, entry.topology);
      checked += 1;
      if (g.invariants.connected) connected += 1;
    }
  }
  const validation = runDefaultIndependentWorkloadValidation();
  const disjoint = checkDisjointness(ctx.train, ctx.suite, ctx.model);
  const g = engine.heldOutGate;
  // Cross-check: the M233 held-out gate evaluated on the same model used by the guardrail.
  const crossGate = heldOutBenchmarkGate(
    ctx.model,
    ctx.train,
    generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout" }),
  );
  return {
    m233: {
      heldOutGateVerdict: g.verdict === "PASS" && crossGate.verdict === "PASS" ? "PASS" : "FAIL",
      heldOutCount: g.heldOutCount,
      disjoint: g.disjoint && crossGate.disjoint,
      heldOutRmseReference: g.heldOutRmseReference,
      heldOutRmseCalibrated: g.heldOutRmseCalibrated,
      coverage95: g.coverage95,
      riskAdjustedRelativeAdvantageA: g.riskAdjustedRelativeAdvantageA,
      modelSha256: engine.model.modelSha256,
      reportSha256: engine.reportSha256,
    },
    m234: {
      workloadId,
      candidateCount: topo.candidateCount,
      selectedScale: topo.selected.scale,
      selectedTopology: topo.selected.topology,
      bestConnectedScale: topo.bestConnected.scale,
      bestConnectedTopology: topo.bestConnected.topology,
      bestConnectedWarpExpansionRatio: topo.bestConnected.warpExpansionRatio,
      graphsConnected: connected,
      graphsChecked: checked,
      allGraphsConnected: checked > 0 && connected === checked,
      reportSha256: topo.reportSha256,
    },
    m237: {
      verdict: validation.report.verdict,
      familyCount: validation.report.familyCount,
      heldOutRecordCount: validation.report.heldOutRecordCount,
      disjoint: validation.report.disjointness.disjoint,
      rmseCalibrated: validation.report.aggregate.rmseCalibrated,
      coverage95: validation.report.aggregate.coverage95,
      riskAdjustedRelativeAdvantageA: validation.report.aggregate.riskAdjustedRelativeAdvantageA,
      reportSha256: validation.report.reportSha256,
    },
    calibrationBand: {
      source: "M233_HELD_OUT_SPLIT_ABS_CALIBRATED_ERROR_Q95_X1_5",
      halfWidth: round10(ctx.bandHalfWidth),
      trainRmseCalibrated: round10(ctx.trainRmse),
    },
    heldOutView: {
      source: "M237_INDEPENDENT_SUITE_PRESET_CONDITIONED",
      presetConditioningWeight: PRESET_CONDITIONING_WEIGHT,
      recordCount: ctx.suite.length,
      disjointFromTraining: disjoint.disjoint,
    },
  };
}

function rejectsNonMixing(fn: () => void): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

function dualLaneEvidence(): DualLaneGuardrailEvidence {
  const packet = buildDualLaneResidualEvidencePacket();
  let guard = true;
  try {
    assertNonMixingInvariant(packet);
  } catch {
    guard = false;
  }
  const lane1 = packet.cpuLiveCommercialEvidence;
  const lane2 = packet.simulationOnlyResidualAnnex;
  const { digest: _d, ...lanePayload } = lane1;
  void _d;
  const failingUseful = Math.max(0, lane1.verifiedUsefulOutcomes - 1);
  const failingPayload: CpuLiveCommercialEvidencePayload = {
    ...lanePayload,
    verifiedUsefulOutcomes: failingUseful,
    usefulOutcomesPerComputeCost:
      lane1.totalComputeCostUnits > 0 ? Math.round((failingUseful / lane1.totalComputeCostUnits) * 1e6) / 1e6 : 0,
    cpuLiveGate: "FAIL",
    cpuLiveGateReasons: ["UNVERIFIED_OUTCOME_PRESENT"],
  };
  const failingLane: CpuLiveCommercialEvidence = { ...failingPayload, digest: cpuLiveLaneDigest(failingPayload) };
  const failingPacket = assembleDualLaneResidualEvidencePacket(failingLane, lane2);
  const failingGateRemainsFail =
    failingPacket.cpuLiveCommercialEvidence.cpuLiveGate === "FAIL" &&
    failingPacket.commercialReadinessVerdict === "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION" &&
    failingPacket.gateNonOverride.simulationCanFlipCpuLiveFailToPass === false;
  const tampered: DualLaneResidualEvidencePacket = {
    ...failingPacket,
    commercialReadinessVerdict: "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED",
  };
  const tamperedOverrideRejected = rejectsNonMixing(() => assertNonMixingInvariant(tampered));
  const lane2Mode: string = lane2.substrateMode;
  const ok =
    guard &&
    lane1.substrateMode === "CPU_LIVE" &&
    lane2Mode === "SIMULATION_ONLY" &&
    packet.laneSeparation.mixedIntoCpuLiveMetrics === false &&
    packet.gateNonOverride.gateNonOverrideInvariant === true &&
    failingGateRemainsFail &&
    tamperedOverrideRejected;
  return {
    lane1SubstrateMode: lane1.substrateMode,
    lane1CpuLiveGate: lane1.cpuLiveGate,
    lane2SubstrateMode: "SIMULATION_ONLY",
    lane2EvidenceOnly: true,
    mixedIntoCpuLiveMetrics: false,
    gateNonOverrideInvariant: true,
    nonMixingGuardPassed: guard,
    negativeProof: {
      failingLane1Gate: failingPacket.cpuLiveCommercialEvidence.cpuLiveGate,
      combinedVerdict: failingPacket.commercialReadinessVerdict,
      failingGateRemainsFail,
      tamperedOverrideRejected,
    },
    driftResultsRole: "ADDED_EVIDENCE_ONLY_IN_PROOF_AND_ACCEPTANCE",
    ok,
  };
}

function anchorPinning(): AnchorPinning {
  const a = canonicalAnchors();
  const archiveRootDigest = a.memoryArchive.archiveRootDigest;
  const portableModelRefDigest = a.portableModel.portableModelRefDigest;
  const archiveMatchesPinned = archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST;
  const portableModelMatchesPinned = portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  return {
    archiveRootDigest,
    portableModelRefDigest,
    archiveMatchesPinned,
    portableModelMatchesPinned,
    anchorsPreserved: a.anchorsPreserved,
    ok: archiveMatchesPinned && portableModelMatchesPinned && a.anchorsPreserved,
  };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Deterministic drift & calibration sensitivity guardrail.
 * Throws ResidualDriftGuardrailError (fail closed) on an unknown workload preset or
 * a drift stress value outside {0, 1, 2}.
 */
export function evaluateResidualDriftGuardrail(
  options: ResidualDriftGuardrailOptions = {},
): ResidualDriftGuardrailReport {
  const workload = resolveDriftWorkload(options.workload);
  const driftStress = resolveDriftStress(options.driftStress);
  const t = DEFAULT_DRIFT_GUARDRAIL_THRESHOLDS;
  const ctx = buildContext();
  const baseline = liveBaseline(ctx, workload);
  const baselineCalibrated =
    baseline.m233.heldOutGateVerdict === "PASS" &&
    baseline.m237.verdict === "PASS" &&
    baseline.m234.allGraphsConnected &&
    baseline.heldOutView.disjointFromTraining;

  const curves = WORKLOAD_PRESET_IDS.map((id) => evaluateCurve(ctx, id, baselineCalibrated, t));
  const selectedCurve = curves.find((c) => c.workloadId === workload);
  if (!selectedCurve) throw new ResidualDriftGuardrailError("UNKNOWN_WORKLOAD_PRESET", workload);
  const selected = selectedCurve.evaluations[driftStress];
  const dualLane = dualLaneEvidence();
  const anchors = anchorPinning();

  const monotonicity = {
    allPresetsRmseMonotonic: curves.every((c) => c.rmseMonotonic),
    allPresetsZScoreMonotonic: curves.every((c) => c.zScoreMonotonic),
    allPresetsSevereFallback: curves.every((c) => c.severeFallbackTriggered),
    allPresetsNominalCalibrated: curves.every((c) => c.evaluations[0].verdict === "NOMINAL_CALIBRATED"),
  };

  const payload = {
    contract: RESIDUAL_DRIFT_GUARDRAIL_CONTRACT,
    milestone: RESIDUAL_DRIFT_GUARDRAIL_MILESTONE,
    firstVertical: "COMPUTE_SILICON" as const,
    workload,
    driftStress,
    stressLabel: DRIFT_STRESS_LABELS[driftStress],
    allowedWorkloads: WORKLOAD_PRESET_IDS,
    allowedDriftStress: DRIFT_STRESS_LEVELS,
    verdict: selected.verdict,
    fallbackTriggered: selected.fallbackTriggered,
    activeRoute: selected.activeRoute,
    reasonCodes: selected.reasonCodes,
    selected,
    stressCurve: selectedCurve.evaluations,
    multiWorkloadCurves: curves,
    monotonicity,
    thresholds: t,
    liveBaseline: baseline,
    dualLane,
    anchors,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    mixedIntoCpuLiveMetrics: false as const,
    gateNonOverrideInvariant: true as const,
    honesty: RESIDUAL_DRIFT_GUARDRAIL_HONESTY,
  };
  return deepFreeze({ ...payload, driftGuardrailSha256: hashOf(payload) });
}
