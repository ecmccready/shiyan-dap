/**
 * M212 - Closed-Loop Compute-to-Foundry-to-Design-Network Flywheel Contract
 * Contract: aethel.compute-foundry-design-flywheel/1
 *
 * Connects all three Shiyan DAP reinforcing commercial pillars in one
 * cryptographically traceable, auditable Compute/Silicon pipeline:
 *   - Pillar 1 (CPU_LIVE): Compute Optimization Platform execution via M210
 *     predictive topology selection (M172 bit-exact oracle verified, 100%
 *     6-component full-cost accounting, fail-closed baseline retention).
 *   - Pillar 2 (SIMULATION_ONLY, evidenceOnly: true): Multiscale Virtual
 *     Silicon Foundry synthesis and deterministic head-to-head arena across
 *     CELL -> CLUSTER -> GLOBAL (composing M194).
 *   - Pillar 3 (Reusable Design Network): Cryptographic publication and
 *     tamper-evident fork-lineage DAG persisted across cold restarts via
 *     M202 durable SQL ledgers (SHIYAN-COMMERCIAL-ROYALTY-1.0 /
 *     SHIYAN-OPEN-EVAL-1.0).
 *
 * Additive only; zero edits to frozen/sealed paths; zero unapproved billing
 * or outbound mutations.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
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
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuLiveTopologyId,
  type FamilyTopologyValueVerdict,
} from "../predictive-topology-value/contract";
import { MULTISCALE_VIRTUAL_CHIP_CONTRACT } from "../multiscale-virtual-chip/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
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
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
};
export type { CpuFamilyId, CpuLiveTopologyId, FamilyTopologyValueVerdict };

export const COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT =
  "aethel.compute-foundry-design-flywheel/1" as const;

export const COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_RECORD_SCHEMA =
  "aethel.compute-foundry-design-flywheel-record/1" as const;

export const FLYWHEEL_FOUNDRY_ARENA_SCHEMA =
  "aethel.compute-foundry-arena/1" as const;

export const FLYWHEEL_DESIGN_ASSET_SCHEMA =
  "aethel.compute-foundry-design-asset/1" as const;

export const DESIGN_GENESIS_DIGEST = "0".repeat(64);
export const FLYWHEEL_GENESIS_DIGEST = "0".repeat(64);

export const VALID_DESIGN_LICENSES = [
  "SHIYAN-COMMERCIAL-ROYALTY-1.0",
  "SHIYAN-OPEN-EVAL-1.0",
] as const;

export type FlywheelDesignLicenseId = (typeof VALID_DESIGN_LICENSES)[number];

export const DEFAULT_DESIGN_LICENSE: FlywheelDesignLicenseId =
  "SHIYAN-COMMERCIAL-ROYALTY-1.0";

export type VirtualFoundryTopologyId =
  | "BASELINE_FLAT_MESH_VIRTUAL"
  | "MULTISCALE_LOCALITY_FABRIC_VIRTUAL";

export const VIRTUAL_FOUNDRY_TOPOLOGIES: readonly VirtualFoundryTopologyId[] =
  Object.freeze([
    "BASELINE_FLAT_MESH_VIRTUAL",
    "MULTISCALE_LOCALITY_FABRIC_VIRTUAL",
  ]);

export type FlywheelScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

export const FLYWHEEL_DESIGN_LINEAGE_MARKER = "M212_DESIGN_LINEAGE:" as const;

export interface FlywheelCpuLiveFamilySummary {
  readonly familyId: CpuFamilyId;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly baselineMedianOutPerSec: number;
  readonly selectedMedianOutPerSec: number;
  readonly medianNetImprovementRatio: number;
  readonly selectedMedianFullCostMs: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
}

export interface FlywheelPillar1CpuLiveStage {
  readonly stage: "PILLAR_1_CPU_LIVE_OPTIMIZATION";
  readonly substrate: "CPU_LIVE";
  readonly sourceContract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly cpuLiveSourceDigest: string;
  readonly dossierSignature: string;
  readonly m210Epoch: number;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilies: readonly CpuFamilyId[];
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly customerValueGatePassed: boolean;
  readonly bestVerifiedFamilyId: CpuFamilyId | null;
  readonly bestVerifiedMedianNetRatio: number;
  readonly meanPredictionCalibrationError: number;
  readonly familySummaries: readonly FlywheelCpuLiveFamilySummary[];
}

export interface FoundryTierComparison {
  readonly tier: FlywheelScaleTier;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
  readonly flatMeshParallelEfficiency: number;
  readonly flatMeshMemoryLocality: number;
  readonly flatMeshInterconnectOverhead: number;
  readonly flatMeshCompositeScore: number;
  readonly localityFabricParallelEfficiency: number;
  readonly localityFabricMemoryLocality: number;
  readonly localityFabricInterconnectOverhead: number;
  readonly localityFabricCompositeScore: number;
  readonly modeledDeltaScore: number;
}

export interface FoundryCandidateEvaluation {
  readonly topologyId: VirtualFoundryTopologyId;
  readonly label: string;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly meanParallelEfficiency: number;
  readonly meanMemoryLocality: number;
  readonly meanInterconnectOverhead: number;
  readonly arenaCompositeScore: number;
}

export interface FlywheelPillar2FoundryArenaSealFields {
  readonly schema: typeof FLYWHEEL_FOUNDRY_ARENA_SCHEMA;
  readonly stage: "PILLAR_2_VIRTUAL_SILICON_FOUNDRY_ARENA";
  readonly sourceContract: typeof MULTISCALE_VIRTUAL_CHIP_CONTRACT;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly sourceCpuLiveDossierDigest: string;
  readonly anchorFamilyId: CpuFamilyId;
  readonly m194ProfileSha256: string;
  readonly m194CpuLiveBaselineSha256: string;
  readonly candidates: readonly FoundryCandidateEvaluation[];
  readonly tierComparisons: readonly FoundryTierComparison[];
  readonly winningTopologyId: VirtualFoundryTopologyId;
  readonly winningArenaScore: number;
  readonly runnerUpArenaScore: number;
  readonly arenaMargin: number;
}

export interface FlywheelPillar2FoundryArenaStage
  extends FlywheelPillar2FoundryArenaSealFields {
  readonly foundryEvaluationDigest: string;
}

export interface FlywheelDesignAssetPayload {
  readonly schema: typeof FLYWHEEL_DESIGN_ASSET_SCHEMA;
  readonly designId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly licenseId: FlywheelDesignLicenseId;
  readonly commercialReuseAllowed: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly winningTopologyId: VirtualFoundryTopologyId;
  readonly anchorFamilyId: CpuFamilyId;
  readonly sourceCpuLiveDossierDigest: string;
  readonly sourceFoundryEvaluationDigest: string;
  readonly parentDesignDigest: string;
  readonly forkDepth: number;
  readonly lineageDigests: readonly string[];
  readonly publishedAt: string;
}

export interface FlywheelDesignAsset {
  readonly payload: FlywheelDesignAssetPayload;
  readonly designDigest: string;
}

export interface FlywheelPillar3DesignNetworkStage {
  readonly stage: "PILLAR_3_REUSABLE_DESIGN_NETWORK";
  readonly asset: FlywheelDesignAsset;
  readonly isFork: boolean;
  readonly forkDepth: number;
  readonly lineageValid: boolean;
  readonly m202PersistedEpoch: number;
  readonly m202FeedbackEntryDigest: string;
  readonly m202DecisionRecordDigest: string;
}

export interface FlywheelProvenanceChain {
  readonly cpuLiveSourceDigest: string;
  readonly foundryEvaluationDigest: string;
  readonly designDigest: string;
  readonly parentDesignDigest: string;
  readonly unbroken: boolean;
}

export interface FlywheelCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface ComputeFoundryDesignFlywheelPayload {
  readonly schema: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_RECORD_SCHEMA;
  readonly contract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly recordId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly flywheelSeq: number;
  readonly prevRecordDigest: string;
  readonly issuedAt: string;
  readonly pillar1CpuLive: FlywheelPillar1CpuLiveStage;
  readonly pillar2FoundryArena: FlywheelPillar2FoundryArenaStage;
  readonly pillar3DesignNetwork: FlywheelPillar3DesignNetworkStage;
  readonly provenanceChain: FlywheelProvenanceChain;
  readonly commercialSafety: FlywheelCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface ComputeFoundryDesignFlywheelRecord {
  readonly payload: ComputeFoundryDesignFlywheelPayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface FlywheelVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly foundryDigestMatch: boolean;
  readonly designDigestMatch: boolean;
  readonly provenanceChainValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const FLYWHEEL_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Pillar 1 executes real host CPU_LIVE workloads verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting.",
  "Pillar 2 Virtual Silicon Foundry synthesis and head-to-head arena are strictly SIMULATION_ONLY, evidenceOnly: true, and NOT_A_PHYSICAL_CHIP_BENCHMARK.",
  "Pillar 3 Reusable Design Network artifacts carry cryptographic provenance digests and fork-lineage DAG persistence in M202 SQL without claiming physical silicon readiness.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; GPU/TPU NOT_AVAILABLE; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);
