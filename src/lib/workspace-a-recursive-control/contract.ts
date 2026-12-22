/**
 * M205 - Workspace A 8-Axis Recursive Control Engine with Recursive Scale
 * Contract: aethel.workspace-a-recursive-control-8axis/1
 *
 * Extends merged M203 (Workspace A Predictive Control Engine) from 4 axes to an
 * 8-axis recursive control architecture with bounded recursive scale (depth 1..3),
 * backed by M202's DurableFeedbackDecisionStore for cold-restart persistence and
 * full non-undercounted net-costed execution accounting:
 *   totalComputeCostMs =
 *     executedWorkloadWallMs
 *     + oracleVerificationWallMs
 *     + durableStoreIoWallMs
 *     + controlSelectionOverheadMs
 *     + recursiveCoordinationOverheadMs
 *
 * Strict truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate.
 *   - GPU/TPU NOT_AVAILABLE.
 *   - Virtual Silicon is strictly SIMULATION_ONLY (evidenceOnly: true) in
 *     PROOF_EVIDENCE and ACCEPTANCE_REVIEW only (CELL -> CLUSTER -> GLOBAL).
 *   - 4D-SCP hardware remains STUB_ONLY (zero imports from src/scp/**, hw/scp4d/**,
 *     src/acv/**, or reports/**).
 *   - Physical chip NOT_ESTABLISHED; Physical board remains "needs real board".
 *   - Acquisition gate LOCKED (0 of 5); outboundExecuted: false;
 *     humanApprovalExecuted: false.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { CommercialVertical } from "../commercial-progression/contract";
import type {
  BottleneckClassification,
  ProofAcceptanceAnnex,
  ScaleTier,
} from "../multiscale-virtual-chip/contract";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CONTROL_VALID_FAMILIES,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  clamp01,
  clampRange,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type ControlFamilyCatalogEntry,
  type CpuLiveStrategySample,
} from "../workspace-a-predictive-control/contract";

export {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CONTROL_VALID_FAMILIES,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  clamp01,
  clampRange,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type ControlFamilyCatalogEntry,
  type CpuLiveStrategySample,
};

export const RECURSIVE_CONTROL_8AXIS_CONTRACT = "aethel.workspace-a-recursive-control-8axis/1" as const;
export const RECURSIVE_CONTROL_8AXIS_SCHEMA = "aethel.workspace-a-recursive-control-8axis-certificate/1" as const;
export const WORKSPACE_A_8AXIS_ROLE = "RECURSIVE_PREDICTIVE_CONTROL_ENGINE_8AXIS" as const;
export const EIGHT_AXIS_COUNT = 8 as const;

export const MULTISCALE_HIERARCHY_ORDER: readonly ["CELL", "CLUSTER", "GLOBAL"] = Object.freeze([
  "CELL",
  "CLUSTER",
  "GLOBAL",
]);

export const MIN_RECURSION_DEPTH = 1 as const;
export const MAX_RECURSION_DEPTH = 3 as const;
export const DEFAULT_RECURSION_DEPTH = 2 as const;

export const MIN_REPEATS_PER_PASS = 2 as const;
export const MAX_REPEATS_PER_PASS = 8 as const;
export const DEFAULT_REPEATS_PER_PASS = 3 as const;

export const DEFAULT_MIN_CONFIDENCE_THRESHOLD = 0.55 as const;
export const DEFAULT_MIN_AMORTIZATION_THRESHOLD = 0.35 as const;
export const DEFAULT_MIN_REGRET_VELOCITY_SCORE = 0.35 as const;
export const DEFAULT_CONVERGENCE_THRESHOLD = 0.96 as const;

export const EIGHT_AXIS_NAMES = Object.freeze([
  "sparsityDensityScore",
  "temporalStabilityScore",
  "spatialLocalityScore",
  "multiscaleCoordinationOverhead",
  "netCostAmortizationRatio",
  "regretVelocityScore",
  "priorConfidenceCalibration",
  "recursiveScaleConvergence",
] as const);

export type EightAxisName = (typeof EIGHT_AXIS_NAMES)[number];

export interface RecursiveControl8AxisScopeLimits {
  readonly cpuLiveSoleExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconHierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly scp4dHardwareStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardNote: 'Physical board remains "needs real board".';
  readonly acquisitionGateNote: typeof ACQUISITION_GATE_NOTE;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly sealedHistoryUntouched: true;
  readonly m203FilesUntouched: true;
}

export const RECURSIVE_CONTROL_8AXIS_SCOPE_LIMITS: RecursiveControl8AxisScopeLimits = deepFreeze({
  cpuLiveSoleExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconHierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
  scp4dHardwareStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardNote: 'Physical board remains "needs real board".',
  acquisitionGateNote: ACQUISITION_GATE_NOTE,
  outboundExecuted: false,
  humanApprovalExecuted: false,
  sealedHistoryUntouched: true,
  m203FilesUntouched: true,
});

export interface MultiscaleHierarchyAdvisory {
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly substrateStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly activeAdvisoryTier: ScaleTier;
  readonly cellOverheadRatio: number;
  readonly clusterOverheadRatio: number;
  readonly globalOverheadRatio: number;
  readonly globalExceedsClusterOverhead: boolean;
  readonly bottleneckByTier: {
    readonly CELL: BottleneckClassification;
    readonly CLUSTER: BottleneckClassification;
    readonly GLOBAL: BottleneckClassification;
  };
  readonly advisoryNote: string;
}

export interface EightAxisControlVector {
  readonly axisCount: typeof EIGHT_AXIS_COUNT;
  readonly scpHardwareStatus: "STUB_ONLY";
  readonly multiscaleAdvisorySubstrate: "SIMULATION_ONLY";
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  // Axes 1-4 (inherited M203 software 4D-SCP regime axes)
  readonly sparsityDensityScore: number;
  readonly temporalStabilityScore: number;
  readonly spatialLocalityScore: number;
  readonly multiscaleCoordinationOverhead: number;
  // Axes 5-8 (recursive control & net-cost value axes)
  readonly netCostAmortizationRatio: number;
  readonly regretVelocityScore: number;
  readonly priorConfidenceCalibration: number;
  readonly recursiveScaleConvergence: number;
  // Ordered 8-tuple for deterministic downstream math and hashing
  readonly axisValues: readonly [number, number, number, number, number, number, number, number];
  readonly compositeConfidence: number;
  readonly multiscaleAdvisory: MultiscaleHierarchyAdvisory;
}

export type RecursiveControlMode = "RECURSIVE_OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export type RecursiveFallbackReason =
  | "NONE"
  | "LOW_COMPOSITE_CONFIDENCE"
  | "LOW_NET_COST_AMORTIZATION"
  | "REGRET_VELOCITY_BREACH"
  | "BIT_EXACT_PARITY_FAILURE";

export type RecursiveTerminationReason =
  | "DEPTH_CAP_REACHED"
  | "CONVERGED"
  | "FAIL_CLOSED_FALLBACK";

export interface PassNetCostedMetrics {
  readonly verifiedUsefulOutcomes: number;
  // Full non-undercounted cost components (exact sum === totalComputeCostMs)
  readonly executedWorkloadWallMs: number;
  readonly baselineWorkloadWallMs: number;
  readonly candidateWorkloadWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionOverheadMs: number;
  readonly recursiveCoordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly netCostAmortizationRatio: number;
  readonly baselineOutcomesPerSec: number;
  readonly grossSelectedOutcomesPerSec: number;
  readonly netSelectedOutcomesPerTotalComputeSecond: number;
  readonly grossSelectionRatio: number;
  readonly netSelectionRatio: number;
  readonly realizedNetRegret: number;
  readonly regretVelocityDelta: number;
  readonly overheadAmortized: boolean;
}

export interface RecursivePassDecision {
  readonly depth: number;
  readonly mode: RecursiveControlMode;
  readonly selectedStrategyId: string;
  readonly baselineStrategyId: string;
  readonly fallbackTriggered: boolean;
  readonly fallbackReason: RecursiveFallbackReason;
  readonly compositeConfidence: number;
  readonly minConfidenceThreshold: number;
  readonly minAmortizationThreshold: number;
  readonly minRegretVelocityScore: number;
  readonly advisoryScaleTier: ScaleTier;
  readonly rationale: string;
}

export interface RecursiveScalePassRecord {
  readonly passIndex: number;
  readonly depth: number;
  readonly seed: number;
  readonly workloadFamily: CpuFamilyId;
  readonly workloadSize: number;
  readonly inputSha256: string;
  readonly eightAxisVector: EightAxisControlVector;
  readonly decision: RecursivePassDecision;
  readonly baselineSample: CpuLiveStrategySample;
  readonly candidateSample: CpuLiveStrategySample;
  readonly executedSample: CpuLiveStrategySample;
  readonly netCostedMetrics: PassNetCostedMetrics;
  readonly parityVerified: boolean;
  readonly convergedOnPass: boolean;
  readonly prevPassDigest: string;
  readonly passDigest: string;
}

export interface DurableLearningProvenanceRecord {
  readonly durableStoreContract: "aethel.durable-feedback-decisions/1";
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly instanceId: string;
  readonly tenantId: string;
  readonly priorEpoch: number;
  readonly persistedEpoch: number;
  readonly requestSequence: number;
  readonly priorsApplied: boolean;
  readonly loadedFeedbackHeadDigest: string;
  readonly loadedDecisionHeadDigest: string;
  readonly persistedFeedbackDigest: string;
  readonly persistedDecisionDigest: string;
  readonly informedByPriorInstances: readonly string[];
  readonly durableStoreReloadWallMs: number;
  readonly durableStorePersistWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly isolationPolicy: "STRICT_TENANT_KEYED_M202_DURABLE_LEDGER";
  readonly updatedFamilyIds: readonly CpuFamilyId[];
}

export interface RecursiveControl8AxisSummary {
  readonly totalPassesExecuted: number;
  readonly maxDepthConfigured: number;
  readonly maxDepthReached: number;
  readonly terminationReason: RecursiveTerminationReason;
  readonly optimizedPasses: number;
  readonly fallbackPasses: number;
  readonly allParityVerified: boolean;
  readonly finalEightAxisVector: EightAxisControlVector;
  readonly totalVerifiedUsefulOutcomes: number;
  readonly totalBaselineComputeMs: number;
  // Exact additive breakdown across all passes (zero undercounting)
  readonly totalExecutedWorkloadWallMs: number;
  readonly totalOracleVerificationWallMs: number;
  readonly totalDurableStoreIoWallMs: number;
  readonly totalControlSelectionOverheadMs: number;
  readonly totalRecursiveCoordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly aggregateBaselineOutcomesPerSec: number;
  readonly aggregateGrossSelectedOutcomesPerSec: number;
  readonly aggregateNetSelectedOutcomesPerTotalComputeSecond: number;
  readonly aggregateGrossSelectionRatio: number;
  readonly aggregateNetSelectionRatio: number;
  readonly aggregateAmortizationRatio: number;
  readonly cumulativeRealizedNetRegret: number;
  readonly averageOverheadShareOfTotalCost: number;
  readonly honestVerdict: string;
}

export interface RecursiveControlVirtualSiliconAnnex {
  readonly attached: true;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly substrateStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly allowedStages: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesCpuLiveControlExecution: false;
  readonly multiscaleAnnex: ProofAcceptanceAnnex;
  readonly note: string;
}

export interface RecursiveControl8AxisRunInput {
  readonly tenantId: string;
  readonly instanceId?: string;
  readonly vertical?: unknown;
  readonly workloadFamilies?: readonly unknown[];
  readonly maxRecursionDepth?: number;
  readonly repeatsPerPass?: number;
  readonly seedBase?: number;
  readonly minConfidenceThreshold?: number;
  readonly minAmortizationThreshold?: number;
  readonly minRegretVelocityScore?: number;
  readonly convergenceThreshold?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface ValidatedRecursiveControl8AxisInput {
  readonly tenantId: string;
  readonly instanceId: string;
  readonly vertical: CommercialVertical;
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly maxRecursionDepth: number;
  readonly repeatsPerPass: number;
  readonly seedBase: number;
  readonly minConfidenceThreshold: number;
  readonly minAmortizationThreshold: number;
  readonly minRegretVelocityScore: number;
  readonly convergenceThreshold: number;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly signingSecret: string;
}

export interface RecursiveControl8AxisCertificatePayload {
  readonly contract: typeof RECURSIVE_CONTROL_8AXIS_CONTRACT;
  readonly schema: typeof RECURSIVE_CONTROL_8AXIS_SCHEMA;
  readonly certificateId: string;
  readonly issuedAtIso: string;
  readonly tenantId: string;
  readonly vertical: CommercialVertical;
  readonly workspaceARole: typeof WORKSPACE_A_8AXIS_ROLE;
  readonly axisCount: typeof EIGHT_AXIS_COUNT;
  readonly axisNames: readonly EightAxisName[];
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly executionSubstrate: "CPU_LIVE";
  readonly scpHardwareStatus: "STUB_ONLY";
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly config: {
    readonly workloadFamilies: readonly CpuFamilyId[];
    readonly maxRecursionDepth: number;
    readonly repeatsPerPass: number;
    readonly seedBase: number;
    readonly minConfidenceThreshold: number;
    readonly minAmortizationThreshold: number;
    readonly minRegretVelocityScore: number;
    readonly convergenceThreshold: number;
    readonly includeVirtualSiliconAnnex: boolean;
  };
  readonly durableLearning: DurableLearningProvenanceRecord;
  readonly passes: readonly RecursiveScalePassRecord[];
  readonly passChainHeadDigest: string;
  readonly summary: RecursiveControl8AxisSummary;
  readonly virtualSiliconAnnex: RecursiveControlVirtualSiliconAnnex | null;
  readonly workbenchNetworkScope: typeof WORKBENCH_NETWORK_SCOPE_MANIFEST;
  readonly acquisitionGate: typeof PREDICTIVE_CONTROL_ACQUISITION_GATE;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly scopeLimits: RecursiveControl8AxisScopeLimits;
}

export interface RecursiveControl8AxisCertificate extends RecursiveControl8AxisCertificatePayload {
  readonly payloadSha256: string;
  readonly signatureHmacSha256: string;
}

export interface RecursiveControl8AxisVerificationResult {
  readonly valid: boolean;
  readonly payloadSha256Valid: boolean;
  readonly signatureValid: boolean;
  readonly passChainValid: boolean;
  readonly axisCountValid: boolean;
  readonly hierarchyValid: boolean;
  readonly costAccountingValid: boolean;
  readonly reasons: readonly string[];
}
