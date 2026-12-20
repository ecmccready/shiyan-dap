/**
 * aethel.multiscale-geometry/1 — 5-Scale Multiscale Computational Geometry
 * & Deterministic Seeded Learned Metric Controller.
 *
 * Extends M178 (aethel.warp-geometry/1) from a single-scale hand-designed shaping rule
 * to a coupled 5-scale computational geometry hierarchy:
 *   1. operation                 — micro-op fusion, operand locality, reduction-tree affinity
 *   2. processing_unit           — compute-unit lane grouping, register/scratchpad affinity
 *   3. interconnect_memory       — NoC corridor contraction, cache/bank hop reduction
 *   4. whole_chip                — global tetrahedral/tetrix cluster coupling
 *   5. physical_board_calibrated — calibration schema & fail-closed ingestion boundary
 *                                  (boardStatus: "NEEDS_REAL_BOARD", no fabricated hardware claims)
 *
 * Substrate & Truth Boundary:
 *   VIRTUAL_SILICON_SIMULATION_ONLY · liveCustomerExecutionEligible: false
 *   physicalBoardRequired: false · physicalChipStatus: NOT_ESTABLISHED
 */
import { deepFreeze, hashOf } from "../execution-protocol/contract";
import type { ComputationalMetricTensor } from "../warp-geometry/contract";

export const MULTISCALE_GEOMETRY_SCHEMA = "aethel.multiscale-geometry/1" as const;
export const MULTISCALE_ORACLE_SCHEMA = "independent-multiscale-oracle/1" as const;
export const MULTISCALE_CERTIFICATION_SCHEMA =
  "aethel.multiscale-geometry-certification/1" as const;

export const MULTISCALE_SUBSTRATE_CLASS = "VIRTUAL_SILICON_SIMULATION_ONLY" as const;
export const MULTISCALE_LIVE_CUSTOMER_ELIGIBLE = false as const;
export const MULTISCALE_PHYSICAL_BOARD_REQUIRED = false as const;
export const MULTISCALE_PHYSICAL_CHIP_STATUS = "NOT_ESTABLISHED" as const;
export const MULTISCALE_BOARD_STATUS = "NEEDS_REAL_BOARD" as const;

export const MULTISCALE_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const MULTISCALE_CORE_METRIC_NAME =
  "Verified useful outcomes / Total compute cost" as const;

export const MULTISCALE_CONTRACTION_FLOOR = 0.25 as const;
export const MULTISCALE_DILATION_CEILING = 4.0 as const;
export const MULTISCALE_VOLUME_TOLERANCE = 1e-6 as const;
export const MULTISCALE_TRAINING_SEED = 1792026 as const;

export type ActiveVirtualScaleId =
  | "operation"
  | "processing_unit"
  | "interconnect_memory"
  | "whole_chip";

export type ComputationalScaleId =
  | ActiveVirtualScaleId
  | "physical_board_calibrated";

export const ACTIVE_VIRTUAL_SCALES: readonly ActiveVirtualScaleId[] = Object.freeze([
  "operation",
  "processing_unit",
  "interconnect_memory",
  "whole_chip",
]);

export const ALL_FIVE_SCALES: readonly ComputationalScaleId[] = Object.freeze([
  "operation",
  "processing_unit",
  "interconnect_memory",
  "whole_chip",
  "physical_board_calibrated",
]);

export const SCALE_NODE_COUNTS: Readonly<Record<ActiveVirtualScaleId, number>> =
  Object.freeze({
    operation: 4,
    processing_unit: 6,
    interconnect_memory: 8,
    whole_chip: 16,
  });

export const SCALE_COST_WEIGHTS: Readonly<Record<ActiveVirtualScaleId, number>> =
  Object.freeze({
    operation: 0.2,
    processing_unit: 0.25,
    interconnect_memory: 0.3,
    whole_chip: 0.25,
  });

export type MultiscaleVertical =
  | "compute_silicon"
  | "physical_ai_robotics"
  | "telematics_governance";

export type MultiscaleStrategyId =
  | "static_fixed_geometry"
  | "m178_hand_designed_rules"
  | "learned_multiscale_controller";

export type MultiscaleErrorCode =
  | "REJECTED_METRIC_ASYMMETRY"
  | "REJECTED_METRIC_OUT_OF_BOUNDS"
  | "REJECTED_METRIC_NOT_POSITIVE_DEFINITE"
  | "REJECTED_METRIC_VOLUME_NOT_CONSERVED"
  | "REJECTED_OUTPUT_CHECKSUM_MISMATCH"
  | "REJECTED_FABRICATED_PHYSICAL_BOARD_CLAIM"
  | "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION"
  | "REJECTED_SPLIT_CONTAMINATION";

export class MultiscaleGeometryError extends Error {
  readonly code: MultiscaleErrorCode;
  readonly detail: string;
  constructor(code: MultiscaleErrorCode, detail: string) {
    super(code + ": " + detail);
    this.code = code;
    this.detail = detail;
    this.name = "MultiscaleGeometryError";
  }
}

export type CalibrationSlotState = "UNMEASURED_NEEDS_REAL_BOARD";

export interface PhysicalBoardCalibrationSlot {
  readonly slotId:
    | "thermal_envelope"
    | "power_delivery_impedance"
    | "off_chip_link_latency"
    | "clock_skew_bounds";
  readonly unit: string;
  readonly status: CalibrationSlotState;
  readonly measuredValue: null;
  readonly hardwareAttestationSha256: null;
}

export interface PhysicalBoardCalibrationBoundary {
  readonly scaleId: "physical_board_calibrated";
  readonly boardStatus: "NEEDS_REAL_BOARD";
  readonly liveBoardMeasurementsPresent: false;
  readonly physicalBoardRequired: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly ingestionMode: "SCHEMA_AND_FAIL_CLOSED_GUARD_ONLY";
  readonly calibrationSlots: readonly PhysicalBoardCalibrationSlot[];
  readonly boundarySha256: string;
}

export interface PhysicalBoardCalibrationIngestionCandidate {
  readonly boardStatus: string;
  readonly liveBoardMeasurementsPresent: boolean;
  readonly hardwareAttestationSha256: string | null;
  readonly measuredThermalC?: number | null;
  readonly measuredImpedanceMohm?: number | null;
  readonly measuredLinkLatencyNs?: number | null;
  readonly measuredClockSkewPs?: number | null;
}

export interface ScaleTrafficEdge {
  readonly source: number;
  readonly target: number;
  readonly demand: number;
  readonly priority: number;
}

export interface MultiscaleWorkloadPhase {
  readonly phaseIndex: number;
  readonly label: string;
  readonly scaleTraffic: Readonly<Record<ActiveVirtualScaleId, readonly ScaleTrafficEdge[]>>;
  readonly bottleneckNodes: Readonly<Record<ActiveVirtualScaleId, readonly number[]>>;
  readonly precursorNodes: Readonly<Record<ActiveVirtualScaleId, readonly number[]>>;
  readonly workloadSeed: number;
  readonly usefulOutcomeTarget: number;
}

export interface MultiscaleWorkloadSpec {
  readonly workloadId: string;
  readonly familyId: string;
  readonly split: "train" | "held_out";
  readonly vertical: MultiscaleVertical;
  readonly title: string;
  readonly description: string;
  readonly phases: readonly MultiscaleWorkloadPhase[];
}

export interface MultiscaleMetricBundle {
  readonly schema: typeof MULTISCALE_GEOMETRY_SCHEMA;
  readonly phaseIndex: number;
  readonly activeScales: Readonly<Record<ActiveVirtualScaleId, ComputationalMetricTensor>>;
  readonly physicalBoardBoundary: PhysicalBoardCalibrationBoundary;
  readonly crossScaleCoupling: readonly (readonly number[])[];
  readonly maxVolumeDriftAcrossScales: number;
  readonly allScalesPositiveDefinite: boolean;
  readonly bundleSha256: string;
}

export interface LearnedControllerWeights {
  readonly persistenceGain: number;
  readonly anticipationGain: number;
  readonly precursorAvoidanceGain: number;
  readonly topDownCouplingGain: number;
  readonly bottomUpCouplingGain: number;
  readonly contractionExponent: number;
}

export interface LearnedMetricControllerModel {
  readonly schema: typeof MULTISCALE_GEOMETRY_SCHEMA;
  readonly controllerId: string;
  readonly trainingSeed: number;
  readonly trainWorkloadIds: readonly string[];
  readonly trainFamilyIds: readonly string[];
  readonly trainingIterations: number;
  readonly initialTrainObjective: number;
  readonly finalTrainObjective: number;
  readonly weights: LearnedControllerWeights;
  readonly scaleCouplingMatrix: readonly (readonly number[])[];
  readonly frozenAfterTraining: true;
  readonly modelSha256: string;
}

export interface ScalePhaseTelemetry {
  readonly scaleId: ActiveVirtualScaleId;
  readonly effectiveDistance: number;
  readonly congestionDelay: number;
  readonly minCholeskyPivot: number;
  readonly volumeDrift: number;
  readonly metricSha256: string;
}

export interface MultiscalePhaseResult {
  readonly phaseIndex: number;
  readonly label: string;
  readonly scaleMetrics: readonly ScalePhaseTelemetry[];
  readonly weightedEffectiveDistance: number;
  readonly totalCongestionDelay: number;
  readonly totalComputeCost: number;
  readonly verifiedUsefulOutcomes: number;
  readonly coreMetricValue: number;
  readonly outputChecksumSha256: string;
  readonly outputPreviewInt32: readonly number[];
  readonly metricBundle: MultiscaleMetricBundle;
}

export interface MultiscaleStrategyRun {
  readonly workloadId: string;
  readonly familyId: string;
  readonly vertical: MultiscaleVertical;
  readonly strategyId: MultiscaleStrategyId;
  readonly phases: readonly MultiscalePhaseResult[];
  readonly aggregateWeightedDistance: number;
  readonly aggregateCongestionDelay: number;
  readonly aggregateComputeCost: number;
  readonly aggregateUsefulOutcomes: number;
  readonly aggregateCoreMetric: number;
  readonly postBottleneckDelay: number;
  readonly combinedOutputSha256: string;
  readonly runSha256: string;
}

export interface MultiscaleWorkloadComparison {
  readonly workloadId: string;
  readonly familyId: string;
  readonly vertical: MultiscaleVertical;
  readonly staticRun: MultiscaleStrategyRun;
  readonly m178RuleRun: MultiscaleStrategyRun;
  readonly learnedRun: MultiscaleStrategyRun;
  readonly learnedGainVsStatic: number;
  readonly learnedGainVsM178Rules: number;
  readonly distanceReductionVsStatic: number;
  readonly distanceReductionVsM178Rules: number;
  readonly bottleneckDelayReductionVsStatic: number;
  readonly bottleneckDelayReductionVsM178Rules: number;
  readonly exactOutputMatchAcrossAllThree: boolean;
}

export interface MultiscaleTamperTestOutcome {
  readonly caseId:
    | "negative_non_spd_metric"
    | "volume_conservation_cheat"
    | "corrupted_output_checksum"
    | "fabricated_physical_board_claim";
  readonly rejectedFailClosed: boolean;
  readonly errorCode: string;
}

export interface MultiscaleOracleWorkloadVerdict {
  readonly workloadId: string;
  readonly passed: boolean;
  readonly exactInt32MatchAllStrategies: boolean;
  readonly allScalesSpdAndConserved: boolean;
  readonly physicalBoardHonestyVerified: boolean;
  readonly maxObservedVolumeDrift: number;
  readonly oracleOutputSha256: string;
  readonly detail: string;
}

export interface MultiscaleOracleReport {
  readonly schema: typeof MULTISCALE_ORACLE_SCHEMA;
  readonly workloadVerdicts: readonly MultiscaleOracleWorkloadVerdict[];
  readonly tamperTests: readonly MultiscaleTamperTestOutcome[];
  readonly allWorkloadsPassed: boolean;
  readonly allTamperTestsRejected: boolean;
  readonly reportSha256: string;
}

export interface MultiscaleGateResult {
  readonly gateId: "M1" | "M2" | "M3" | "M4" | "M5" | "M6" | "M7" | "M8";
  readonly title: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface MultiscaleCertificationPayload {
  readonly schema: typeof MULTISCALE_CERTIFICATION_SCHEMA;
  readonly geometrySchema: typeof MULTISCALE_GEOMETRY_SCHEMA;
  readonly oracleSchema: typeof MULTISCALE_ORACLE_SCHEMA;
  readonly substrateClass: typeof MULTISCALE_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof MULTISCALE_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof MULTISCALE_PHYSICAL_BOARD_REQUIRED;
  readonly physicalChipStatus: typeof MULTISCALE_PHYSICAL_CHIP_STATUS;
  readonly boardStatus: typeof MULTISCALE_BOARD_STATUS;
  readonly boundaryStrip: typeof MULTISCALE_BOUNDARY_STRIP;
  readonly coreMetricName: typeof MULTISCALE_CORE_METRIC_NAME;
  readonly certified: boolean;
  readonly activeScaleIds: readonly ActiveVirtualScaleId[];
  readonly allScaleIds: readonly ComputationalScaleId[];
  readonly physicalBoardBoundary: PhysicalBoardCalibrationBoundary;
  readonly learnedModel: LearnedMetricControllerModel;
  readonly modelSha256BeforeHeldOut: string;
  readonly modelSha256AfterHeldOut: string;
  readonly trainWorkloadIds: readonly string[];
  readonly heldOutWorkloadIds: readonly string[];
  readonly comparisons: readonly MultiscaleWorkloadComparison[];
  readonly oracleReport: MultiscaleOracleReport;
  readonly summary: {
    readonly totalScaleCount: number;
    readonly activeVirtualScaleCount: number;
    readonly heldOutWorkloadCount: number;
    readonly meanLearnedGainVsStatic: number;
    readonly meanLearnedGainVsM178Rules: number;
    readonly meanDistanceReductionVsStatic: number;
    readonly meanDistanceReductionVsM178Rules: number;
    readonly meanBottleneckDelayReductionVsStatic: number;
    readonly meanBottleneckDelayReductionVsM178Rules: number;
    readonly maxObservedVolumeDrift: number;
    readonly oracleWorkloadsPassed: number;
    readonly oracleTamperTestsRejected: number;
  };
  readonly gates: readonly MultiscaleGateResult[];
}

export interface MultiscaleCertificationBundle {
  readonly deterministicPayload: MultiscaleCertificationPayload;
  readonly bundleSha256: string;
}

export function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function sealMultiscaleObject<T>(value: T): {
  readonly sealed: Readonly<T>;
  readonly sha256: string;
} {
  const sealed = deepFreeze(value);
  return {
    sealed,
    sha256: hashOf(sealed),
  };
}
