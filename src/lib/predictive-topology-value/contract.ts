/**
 * M210 - Predictive Topology Selection & Verified Customer Value Contract
 * Contract: aethel.predictive-topology-value/1
 *
 * Connects deterministic Workspace A predictive topology selection on real
 * host CPU_LIVE (using an endogenous pre-run mirror self() shadow score
 * calibrated from M202 durable SQL priors and M172 bit-exact oracle outcomes)
 * to measurable customer value (Verified useful outcomes / Total compute cost)
 * with 100% 6-component full-cost accounting and honest fail-closed baseline
 * retention whenever full-cost amortization is not met, including when a
 * median ratio above 1.0 would still raise measured customer workload cost.
 *
 * Optional multiscale Virtual Silicon topology annex (CELL -> CLUSTER -> GLOBAL)
 * is strictly SIMULATION_ONLY, evidenceOnly: true, MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM,
 * never mixed into CPU_LIVE metrics, and allowed only in Proof/Acceptance surfaces.
 *
 * Additive only; zero edits to frozen/sealed paths; zero unapproved billing
 * or outbound mutations.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { DURABLE_FEEDBACK_DECISIONS_CONTRACT } from "../durable-feedback-decisions";
import { outcomesPerComputeSecond } from "../workspace-a-predictive-control/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
} from "../commercial-launch-consolidation/contract";
import {
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTI_FAMILY_BENCHMARK_SPECS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
} from "../multi-family-repeatable-proof/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  MULTI_FAMILY_BENCHMARK_SPECS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
};

export const PREDICTIVE_TOPOLOGY_VALUE_CONTRACT =
  "aethel.predictive-topology-value/1" as const;

export const PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA =
  "aethel.predictive-topology-value-dossier/1" as const;

export const DOSSIER_GENESIS_DIGEST = "GENESIS" as const;

export type CpuLiveTopologyId =
  | "LINEAR_BASELINE_TOPOLOGY"
  | "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY";

export const CPU_LIVE_TOPOLOGY_CANDIDATES: readonly CpuLiveTopologyId[] = Object.freeze([
  "LINEAR_BASELINE_TOPOLOGY",
  "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY",
]);

export type TopologyPredictionSource =
  | "M202_CALIBRATED_MIRROR_SELF"
  | "COLD_START_STRUCTURAL_MIRROR_SELF";

export type FamilyTopologyValueVerdict =
  | "TOPOLOGY_VALUE_VERIFIED"
  | "BASELINE_RETAINED_FAIL_CLOSED"
  | "PARITY_BLOCKED_FAIL_CLOSED";

export type TheoreticalTierName = "CELL" | "CLUSTER" | "GLOBAL";

export const THEORETICAL_ANNEX_ALLOWED_SURFACES = Object.freeze([
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
] as const);

export interface TopologyFullCostBreakdown {
  readonly workloadGenerationWallMs: number;
  readonly executionWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly topologySelectionOverheadMs: number;
  readonly coordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly exactAccountingVerified: boolean;
}

export interface EndogenousMirrorPrediction {
  readonly predictedTopology: CpuLiveTopologyId;
  readonly predictedNetImprovementRatio: number;
  readonly mirrorSelfScore: number;
  readonly predictionSource: TopologyPredictionSource;
  readonly arithmeticIntensityOpsPerByte: number;
  readonly crossPartitionDependency: number;
  readonly priorObservedRatio: number | null;
}

export interface TopologyPairedTrial {
  readonly trialIndex: number;
  readonly seed: number;
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly baselineTopologyId: "LINEAR_BASELINE_TOPOLOGY";
  readonly candidateTopologyId: "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY";
  readonly baselineStrategyId: string;
  readonly candidateStrategyId: string;
  readonly baselineOutputSha256: string;
  readonly candidateOutputSha256: string;
  readonly baselineOracleVerified: boolean;
  readonly candidateOracleVerified: boolean;
  readonly outputsMatchBitExact: boolean;
  readonly bitExactParity: boolean;
  readonly baselineTotalComputeCostMs: number;
  readonly baselineNetOutcomesPerSec: number;
  readonly candidateCostBreakdown: TopologyFullCostBreakdown;
  readonly candidateNetOutcomesPerSec: number;
  readonly netImprovementRatio: number;
}

export interface FamilyTopologyValueResult {
  readonly familyId: CpuFamilyId;
  readonly label: string;
  readonly workloadSize: number;
  readonly repeatsPerTrial: number;
  readonly trialCount: number;
  readonly trialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly preRunPrediction: EndogenousMirrorPrediction;
  readonly baselineMedianOutPerSec: number;
  readonly selectedMedianOutPerSec: number;
  readonly candidateMedianOutPerSec: number;
  readonly minNetImprovementRatio: number;
  readonly medianNetImprovementRatio: number;
  readonly maxNetImprovementRatio: number;
  readonly predictedNetImprovementRatio: number;
  readonly predictionCalibrationError: number;
  readonly predictionSource: TopologyPredictionSource;
  readonly medianFullCostMs: number;
  readonly baselineMedianFullCostMs: number;
  readonly selectedMedianFullCostMs: number;
  readonly baselineTotalFullCostMs: number;
  readonly selectedTotalFullCostMs: number;
  readonly customerCostReductionMs: number;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly netRegretProtected: boolean;
  readonly trials: readonly TopologyPairedTrial[];
}

export interface VerifiedCustomerValueSummary {
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilyCount: number;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly verifiedValueFamilyCount: number;
  readonly baselineRetainedFamilyCount: number;
  readonly parityBlockedFamilyCount: number;
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly parityBlockedFamilies: readonly CpuFamilyId[];
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly customerValueGatePassed: boolean;
  readonly meanPredictionCalibrationError: number;
  readonly bestVerifiedFamilyId: CpuFamilyId | null;
  readonly bestVerifiedMedianNetRatio: number;
}

export interface EndogenousMirrorSelfModel {
  readonly projectionDepth: number;
  readonly mirrorResidual: number;
  readonly coherenceIndex: number;
  readonly endogenousOnly: true;
}

export interface Sim2AnisotropicWarpModel {
  readonly transverseScale: number;
  readonly directionalWarpFactor: number;
  readonly interconnectToLocalRatio: number;
}

export interface BoundarySurfaceMeasurementModel {
  readonly boundaryTelemetryChannels: number;
  readonly interiorStateVolume: number;
  readonly surfaceToVolumeRatio: number;
}

export interface PlanckCubePackingModel {
  readonly cellCount: number;
  readonly clusterCount: number;
  readonly globalFabricCells: number;
  readonly packingRatio: number;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export interface TheoreticalMultiscaleTierModel {
  readonly tier: TheoreticalTierName;
  readonly substrate: "SIMULATION_ONLY";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly physicalBoardStatus: "needs real board";
  readonly mirrorSelf: EndogenousMirrorSelfModel;
  readonly sim2Warp: Sim2AnisotropicWarpModel;
  readonly boundarySurface: BoundarySurfaceMeasurementModel;
  readonly planckCube: PlanckCubePackingModel;
}

export interface TheoreticalVirtualSiliconTopologyAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly allowedSurfaces: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly physicalBoardStatus: "needs real board";
  readonly tiers: readonly TheoreticalMultiscaleTierModel[];
}

export interface PredictiveTopologyDurableLoopbackSummary {
  readonly contract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly instanceId: string;
  readonly priorEpoch: number;
  readonly currentEpoch: number;
  readonly priorFeedbackCount: number;
  readonly currentFeedbackCount: number;
  readonly priorDecisionHeadDigest: string;
  readonly latestFeedbackDigest: string;
  readonly latestDecisionDigest: string;
  readonly priorInstancesObserved: readonly string[];
  readonly coldRestartHydrated: boolean;
}

export interface PredictiveTopologyValueScopeLimits {
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
  readonly physicalBoardStatus: "needs real board";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
}

export const PREDICTIVE_TOPOLOGY_VALUE_SCOPE_LIMITS: PredictiveTopologyValueScopeLimits =
  deepFreeze({
    billingMutationExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
    physicalBoardStatus: "needs real board",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
  });

export interface PredictiveTopologyValueDossierPayload {
  readonly schema: typeof PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA;
  readonly contract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly executionSubstrate: "CPU_LIVE";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly dossierSequence: number;
  readonly prevDossierDigest: string;
  readonly issuedAt: string;
  readonly customerValueSummary: VerifiedCustomerValueSummary;
  readonly familyResults: readonly FamilyTopologyValueResult[];
  readonly durableLoopback: PredictiveTopologyDurableLoopbackSummary;
  readonly theoreticalTopologyAnnex: TheoreticalVirtualSiliconTopologyAnnex | null;
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
  readonly scopeLimits: PredictiveTopologyValueScopeLimits;
  readonly boundaryStrip: string;
}

export interface PredictiveTopologyValueDossier {
  readonly schema: typeof PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA;
  readonly payload: PredictiveTopologyValueDossierPayload;
  readonly payloadDigest: string;
  readonly prevDossierDigest: string;
  readonly signature: string;
}

export interface PredictiveTopologyDossierVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly chainFieldValid: boolean;
  readonly reasons: readonly string[];
}

export interface PredictiveTopologyValueRunInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly includeTheoreticalTopologyAnnex?: boolean;
  readonly signingSecret: string;
}
