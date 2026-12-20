/**
 * aethel.foundry-network/1 — Virtual Silicon Foundry & Reusable Design Network contract (M176).
 *
 * Pure TypeScript contract defining:
 *   - Workload declarations across separated verticals (Compute/Silicon primary,
 *     Physical AI/Robotics, Telematics/Governance) with zero physical-board prerequisite.
 *   - Virtual chip architecture genomes spanning competing flat baselines and Shiyan
 *     multiscale tetrahedral / recursive Sierpinski tetrix topologies.
 *   - Deterministic head-to-head Competing Arena & recursive evolution trajectories
 *     optimizing Verified useful outcomes / Total compute cost.
 *   - Independent reference oracle proof certificates (independent-foundry-oracle/1).
 *   - Cryptographically sealed Reusable Design Network assets, commercial licensing
 *     metadata, and fork/composition lineage DAGs.
 *
 * Strict truth & substrate boundaries:
 *   All virtual chip designs, arena evaluations, and published design assets are
 *   VIRTUAL_SILICON_SIMULATION_ONLY (liveCustomerExecutionEligible: false,
 *   physicalBoardRequired: false, physicalChipStatus: "NOT_ESTABLISHED").
 */
import {
  CORE_COMMERCIAL_METRIC,
  HARDWARE_BOUNDARY,
  deepFreeze,
  hashOf,
  round6,
  type HardwareBoundary,
} from "../execution-protocol/contract";

export const FOUNDRY_NETWORK_SCHEMA = "aethel.foundry-network/1" as const;
export const FOUNDRY_ORACLE_ID = "independent-foundry-oracle/1" as const;
export const FOUNDRY_REGISTRY_MANIFEST_SCHEMA = "aethel.foundry-registry-manifest/1" as const;
export const FOUNDRY_CORE_METRIC = CORE_COMMERCIAL_METRIC;

export const FOUNDRY_SUBSTRATE_CLASS = "VIRTUAL_SILICON_SIMULATION_ONLY" as const;
export const FOUNDRY_LIVE_CUSTOMER_ELIGIBLE = false as const;
export const FOUNDRY_PHYSICAL_BOARD_REQUIRED = false as const;
export const FOUNDRY_PHYSICAL_CHIP_STATUS = "NOT_ESTABLISHED" as const;

export const FOUNDRY_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type FoundryVertical =
  | "compute_silicon"
  | "physical_ai_robotics"
  | "telematics_governance";

export const FOUNDRY_PRIMARY_VERTICAL: FoundryVertical = "compute_silicon";

export const FOUNDRY_VERTICALS: readonly FoundryVertical[] = Object.freeze([
  "compute_silicon",
  "physical_ai_robotics",
  "telematics_governance",
]);

export type FoundryWorkloadKernel =
  | "sparse_tensor_reduction"
  | "relational_graph_message_passing"
  | "sensor_fusion_control_loop"
  | "fleet_policy_state_aggregation";

export type TopologyFamily =
  | "flat_mesh_baseline"
  | "tetrahedral_cluster"
  | "tetrix_vertex_bridged"
  | "tetrix_cavity_hubbed"
  | "hybrid_hierarchical_tetrix";

export const TOPOLOGY_FAMILIES: readonly TopologyFamily[] = Object.freeze([
  "flat_mesh_baseline",
  "tetrahedral_cluster",
  "tetrix_vertex_bridged",
  "tetrix_cavity_hubbed",
  "hybrid_hierarchical_tetrix",
]);

export type RoutingPolicy =
  | "xy_mesh_flood"
  | "tetrahedral_shortest_path"
  | "vertex_bridge_local"
  | "cavity_hub_reduction"
  | "adaptive_multiscale_hybrid";

export type InterconnectBandwidthClass = 1 | 2 | 4;
export type RedundancyDegree = 1 | 2;
export type FoundryRecursionDepth = 0 | 1 | 2 | 3;

export type LicenseTerms =
  | "SHIYAN-COMMERCIAL-ROYALTY-1.0"
  | "SHIYAN-OPEN-EVAL-1.0";

export interface WorkloadStructuralProfile {
  /** Fraction of traffic that stays within local neighbor clusters (0..1). */
  readonly communicationLocality: number;
  /** Fraction of zero/inactive elements skipped by sparse-aware architectures (0..1). */
  readonly sparsityRatio: number;
  /** Relational cross-entity coupling intensity (0..1). */
  readonly relationalCoupling: number;
  /** Deterministic working-set size in elements (bounded). */
  readonly workingSetElements: number;
  /** Whether single-node fault recovery is mandatory for acceptance. */
  readonly faultToleranceRequired: boolean;
}

export interface FoundryResourceBudget {
  readonly maxNodes: number;
  readonly maxRecursionDepth: FoundryRecursionDepth;
  readonly maxCycleBudget: number;
  readonly maxMemoryUnits: number;
}

export interface DeclaredFoundryWorkload {
  readonly workloadId: string;
  readonly title: string;
  readonly vertical: FoundryVertical;
  readonly kernel: FoundryWorkloadKernel;
  readonly structuralProfile: WorkloadStructuralProfile;
  readonly seed: number;
  readonly resourceBudget: FoundryResourceBudget;
}

export interface VirtualChipArchitectureSpec {
  readonly specId: string;
  readonly topologyFamily: TopologyFamily;
  readonly recursionDepth: FoundryRecursionDepth;
  readonly nodeCount: number;
  readonly hubCount: number;
  readonly routingPolicy: RoutingPolicy;
  readonly cachePartitionRatio: number;
  readonly interconnectBandwidthClass: InterconnectBandwidthClass;
  readonly redundancyDegree: RedundancyDegree;
  readonly parentAssetId: string | null;
  readonly generation: number;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly physicalChipStatus: typeof FOUNDRY_PHYSICAL_CHIP_STATUS;
  readonly specSha256: string;
}

export interface TopologyGraphMetrics {
  readonly computeNodeCount: number;
  readonly hubNodeCount: number;
  readonly totalNodeCount: number;
  readonly edgeCount: number;
  readonly diameterHops: number;
  readonly avgShortestPathHops: number;
  readonly connected: boolean;
  readonly singleFaultConnected: boolean;
  readonly faultedNodeId: number;
}

export interface ArenaCandidateEvaluation {
  readonly candidateId: string;
  readonly generation: number;
  readonly architectureSpec: VirtualChipArchitectureSpec;
  readonly graphMetrics: TopologyGraphMetrics;
  readonly outputSha256: string;
  readonly outputChecksumInt32: number;
  readonly verifiedUsefulOutcomes: number;
  readonly computeCycles: number;
  readonly interconnectCycles: number;
  readonly cachePenaltyCycles: number;
  readonly faultRecoveryCycles: number;
  readonly totalComputeCost: number;
  readonly latencyCycles: number;
  readonly memoryUnitsUsed: number;
  readonly faultRecoveryRate: number;
  readonly efficiencyScore: number;
  readonly withinResourceBudget: boolean;
}

export interface ArenaGenerationRecord {
  readonly generation: number;
  readonly candidateCount: number;
  readonly championCandidateId: string;
  readonly championTopologyFamily: TopologyFamily;
  readonly championEfficiencyScore: number;
  readonly championTotalComputeCost: number;
  readonly baselineEfficiencyScore: number;
  readonly improvementRatioVsBaseline: number;
}

export interface RecursiveEvolutionTrajectory {
  readonly workloadId: string;
  readonly vertical: FoundryVertical;
  readonly kernel: FoundryWorkloadKernel;
  readonly parentAssetId: string | null;
  readonly generations: readonly ArenaGenerationRecord[];
  readonly baselineEvaluation: ArenaCandidateEvaluation;
  readonly championEvaluation: ArenaCandidateEvaluation;
  readonly efficiencyRatioVsBaseline: number;
  readonly costReductionRatioVsBaseline: number;
  readonly monotonicNonRegressing: boolean;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly trajectorySha256: string;
}

export interface IndependentDesignProofCertificate {
  readonly oracleId: typeof FOUNDRY_ORACLE_ID;
  readonly workloadId: string;
  readonly specId: string;
  readonly specSha256: string;
  readonly certified: boolean;
  readonly bitExactMatch: boolean;
  readonly referenceOutputSha256: string;
  readonly candidateOutputSha256: string;
  readonly referenceChecksumInt32: number;
  readonly candidateChecksumInt32: number;
  readonly topologyConnected: boolean;
  readonly singleFaultRecoveryVerified: boolean;
  readonly resourceBudgetCompliant: boolean;
  readonly substrateBoundaryCompliant: boolean;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly rejectionReasons: readonly string[];
  readonly certificateSha256: string;
}

export interface DesignLineage {
  readonly parentAssetId: string | null;
  readonly forkDepth: number;
  readonly ancestryChain: readonly string[];
}

export interface PublishedDesignAsset {
  readonly assetId: string;
  readonly version: string;
  readonly authorHandle: string;
  readonly vertical: FoundryVertical;
  readonly workloadId: string;
  readonly workloadKernel: FoundryWorkloadKernel;
  readonly licenseTerms: LicenseTerms;
  readonly commercialReuseAllowed: boolean;
  readonly architectureSpec: VirtualChipArchitectureSpec;
  readonly proofCertificate: IndependentDesignProofCertificate;
  readonly championEfficiencyScore: number;
  readonly baselineEfficiencyScore: number;
  readonly efficiencyRatioVsBaseline: number;
  readonly lineage: DesignLineage;
  readonly publishedAtSeq: number;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly physicalChipStatus: typeof FOUNDRY_PHYSICAL_CHIP_STATUS;
  readonly assetSha256: string;
}

export interface RegistryManifestEntry {
  readonly assetId: string;
  readonly assetSha256: string;
  readonly publishedAtSeq: number;
  readonly vertical: FoundryVertical;
  readonly parentAssetId: string | null;
}

export interface DesignNetworkRegistrySnapshot {
  readonly schema: typeof FOUNDRY_REGISTRY_MANIFEST_SCHEMA;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly assetCount: number;
  readonly entries: readonly RegistryManifestEntry[];
  readonly manifestSha256: string;
}

export type FoundryGateId = "F1" | "F2" | "F3" | "F4" | "F5" | "F6" | "F7" | "F8";

export interface FoundryGateResult {
  readonly id: FoundryGateId;
  readonly title: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface FoundryVerticalSummary {
  readonly vertical: FoundryVertical;
  readonly primary: boolean;
  readonly workloadCount: number;
  readonly publishedAssetIds: readonly string[];
  readonly minEfficiencyRatioVsBaseline: number;
  readonly maxEfficiencyRatioVsBaseline: number;
}

export interface FoundryForkLineageAudit {
  readonly parentAssetId: string;
  readonly childAssetId: string;
  readonly forkDepth: number;
  readonly ancestryChain: readonly string[];
  readonly lineageVerified: boolean;
  readonly childEfficiencyRatioVsBaseline: number;
  readonly childBeatsBaseline: boolean;
}

export interface FoundryPersistenceAudit {
  readonly publishedAssetCount: number;
  readonly preRestartManifestSha256: string;
  readonly postRestartManifestSha256: string;
  readonly coldRestartExactMatch: boolean;
  readonly tamperTestsRun: number;
  readonly tamperTestsRejected: number;
  readonly allTamperRejected: boolean;
}

export interface FoundryGuardAudit {
  readonly oversizedWorkloadRejections: number;
  readonly oracleNegativeRejections: number;
  readonly cpuLiveLedgerCount: number;
  readonly cpuLiveContaminationCount: number;
  readonly allAssetsVirtualSimulationOnly: boolean;
  readonly zeroPhysicalBoardDependency: boolean;
}

export interface FoundryDeterministicPayload {
  readonly schema: typeof FOUNDRY_NETWORK_SCHEMA;
  readonly metric: typeof FOUNDRY_CORE_METRIC;
  readonly boundaryStrip: typeof FOUNDRY_BOUNDARY_STRIP;
  readonly hardwareBoundary: HardwareBoundary;
  readonly substrateClass: typeof FOUNDRY_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof FOUNDRY_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof FOUNDRY_PHYSICAL_BOARD_REQUIRED;
  readonly certified: boolean;
  readonly gates: readonly FoundryGateResult[];
  readonly verticalSummaries: readonly FoundryVerticalSummary[];
  readonly trajectories: readonly RecursiveEvolutionTrajectory[];
  readonly publishedAssets: readonly PublishedDesignAsset[];
  readonly registrySnapshot: DesignNetworkRegistrySnapshot;
  readonly forkLineageAudit: FoundryForkLineageAudit;
  readonly persistenceAudit: FoundryPersistenceAudit;
  readonly guardAudit: FoundryGuardAudit;
}

export interface FoundryNetworkCertification {
  readonly deterministicPayload: FoundryDeterministicPayload;
  readonly bundleSha256: string;
}

export type FoundryGuardErrorCode =
  | "REJECTED_WORKLOAD_INVALID"
  | "REJECTED_WORKLOAD_EXCEEDS_BOUNDS"
  | "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION"
  | "REJECTED_UNCERTIFIED_ASSET"
  | "REJECTED_ASSET_SEAL_MISMATCH"
  | "REJECTED_LINEAGE_BROKEN"
  | "REJECTED_STORAGE_TAMPER_DETECTED";

export class FoundryError extends Error {
  readonly code: FoundryGuardErrorCode;
  readonly detail: string;
  constructor(code: FoundryGuardErrorCode, detail: string) {
    super(code + ": " + detail);
    this.code = code;
    this.detail = detail;
    this.name = "FoundryError";
  }
}

export function sealArchitectureSpec(
  unsigned: Omit<VirtualChipArchitectureSpec, "specSha256">,
): VirtualChipArchitectureSpec {
  const specSha256 = hashOf(unsigned);
  return deepFreeze({
    ...unsigned,
    specSha256,
  });
}

export function verifyArchitectureSpecSeal(spec: VirtualChipArchitectureSpec): boolean {
  const { specSha256, ...unsigned } = spec;
  return hashOf(unsigned) === specSha256;
}

export { HARDWARE_BOUNDARY, deepFreeze, hashOf, round6 };
