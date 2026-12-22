/**
 * M194 - Multiscale Virtual Silicon Differentiation Workbench: Cell -> Cluster -> Global
 * (aethel.multiscale-virtual-chip/1).
 *
 * Contract, explicit modeled topology parameters, record types and sealing helpers for a
 * deterministic architectural differentiation model across three scale tiers:
 *   CELL    - local compute tile (lanes, local SRAM, cycle-model arithmetic intensity, locality)
 *   CLUSTER - multi-cell mesh fabric (cell count, shared scratchpad, inter-cell hop penalty, sync)
 *   GLOBAL  - multi-cluster fabric (cluster count, bisection factor, coordination, fault domains)
 *
 * Truth boundaries:
 *   - Every multiscale architectural metric is SIMULATION_ONLY, evidenceOnly: true and
 *     NOT_A_PHYSICAL_CHIP_BENCHMARK. Modeled relative scaling factors are SIMULATION_ONLY_MODEL
 *     values normalized to CELL = 1.0; they are never measured hardware speed, never GPU/FPGA/ASIC
 *     performance, and never achieved savings.
 *   - Every profile is paired with a real, bit-exact verified CPU_LIVE baseline reference
 *     (M180 deterministic kernels + independent M172 reference oracle).
 *   - CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE;
 *     Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED;
 *     Acquisition gate LOCKED (0 of 5); Physical board remains "needs real board".
 *
 * Strictly additive: read-only imports from M180 modules; zero edits elsewhere.
 */
import {
  BOUNDARY_STRIP as M180_BOUNDARY_STRIP,
  PROOF_FAMILY_IDS as M180_PROOF_FAMILY_IDS,
  TRUTH_BOUNDARIES as M180_TRUTH_BOUNDARIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Hex,
  type CpuFamilyId,
} from "../autonomous-optimization-proof/contract";

export { canonicalJson, deepFreeze, hashOf, round3, round6, sha256Hex };
export type { CpuFamilyId };

export const BOUNDARY_STRIP = M180_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M180_TRUTH_BOUNDARIES;
export const VALID_CPU_FAMILIES: readonly CpuFamilyId[] = M180_PROOF_FAMILY_IDS;

export const MULTISCALE_VIRTUAL_CHIP_CONTRACT = "aethel.multiscale-virtual-chip/1" as const;
export const MULTISCALE_TOPOLOGY_SCHEMA = "aethel.multiscale-virtual-chip-topology/1" as const;
export const MULTISCALE_EVALUATION_SCHEMA = "aethel.multiscale-virtual-chip-evaluation/1" as const;
export const MULTISCALE_FAMILY_PROFILE_SCHEMA = "aethel.multiscale-virtual-chip-family-profile/1" as const;
export const MULTISCALE_REPORT_SCHEMA = "aethel.multiscale-virtual-chip-report/1" as const;
export const MULTISCALE_ANNEX_SCHEMA = "aethel.multiscale-virtual-chip-proof-acceptance-annex/1" as const;
export const CPU_LIVE_BASELINE_SCHEMA = "aethel.multiscale-virtual-chip-cpu-live-baseline/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const FIXED_EVALUATION_SEED = 194194 as const;
export const BYTES_PER_ELEMENT = 4 as const;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type MultiscaleErrorCode =
  | "INVALID_TENANT"
  | "INVALID_FAMILY"
  | "INVALID_REQUEST"
  | "CPU_LIVE_BASELINE_REQUIRED"
  | "CPU_LIVE_BASELINE_NOT_VERIFIED"
  | "VIRTUAL_SILICON_ANNEX_REJECTED"
  | "MULTISCALE_REPORT_TAMPER";

export class MultiscaleError extends Error {
  readonly code: MultiscaleErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: MultiscaleErrorCode,
    message: string,
    httpStatus: number,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "MultiscaleError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

// ---------------------------------------------------------------------------
// Scale tiers & topology
// ---------------------------------------------------------------------------

export type ScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

export const SCALE_TIERS: readonly ScaleTier[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);

export interface CellTopologySpec {
  readonly schema: typeof MULTISCALE_TOPOLOGY_SCHEMA;
  readonly scaleTier: "CELL";
  readonly description: "Local compute tile";
  readonly laneCount: number;
  readonly localSramBytes: number;
  readonly cycleModelArithmeticIntensityOpsPerByte: number;
  readonly localityFactor: number;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export interface ClusterTopologySpec {
  readonly schema: typeof MULTISCALE_TOPOLOGY_SCHEMA;
  readonly scaleTier: "CLUSTER";
  readonly description: "Multi-cell mesh fabric";
  readonly cellCount: number;
  readonly meshSide: number;
  readonly sharedScratchpadBytes: number;
  readonly interCellHopPenalty: number;
  readonly synchronizationOverhead: number;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export interface GlobalTopologySpec {
  readonly schema: typeof MULTISCALE_TOPOLOGY_SCHEMA;
  readonly scaleTier: "GLOBAL";
  readonly description: "Multi-cluster fabric";
  readonly clusterCount: number;
  readonly fabricBisectionFactor: number;
  readonly globalCoordinationOverhead: number;
  readonly faultContainmentDomainCount: number;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export type MultiscaleTopologySpec = CellTopologySpec | ClusterTopologySpec | GlobalTopologySpec;

export interface MultiscaleTopologySet {
  readonly CELL: CellTopologySpec;
  readonly CLUSTER: ClusterTopologySpec;
  readonly GLOBAL: GlobalTopologySpec;
}

/** Explicit modeled architectural parameters. Declared model constants, not measured hardware. */
export const MULTISCALE_TOPOLOGY: MultiscaleTopologySet = deepFreeze({
  CELL: {
    schema: MULTISCALE_TOPOLOGY_SCHEMA,
    scaleTier: "CELL",
    description: "Local compute tile",
    laneCount: 8,
    localSramBytes: 65536,
    cycleModelArithmeticIntensityOpsPerByte: 4,
    localityFactor: 0.9,
    modelLabel: "SIMULATION_ONLY_MODEL",
  },
  CLUSTER: {
    schema: MULTISCALE_TOPOLOGY_SCHEMA,
    scaleTier: "CLUSTER",
    description: "Multi-cell mesh fabric",
    cellCount: 16,
    meshSide: 4,
    sharedScratchpadBytes: 1048576,
    interCellHopPenalty: 0.02,
    synchronizationOverhead: 0.05,
    modelLabel: "SIMULATION_ONLY_MODEL",
  },
  GLOBAL: {
    schema: MULTISCALE_TOPOLOGY_SCHEMA,
    scaleTier: "GLOBAL",
    description: "Multi-cluster fabric",
    clusterCount: 16,
    fabricBisectionFactor: 0.25,
    globalCoordinationOverhead: 0.1,
    faultContainmentDomainCount: 16,
    modelLabel: "SIMULATION_ONLY_MODEL",
  },
});

/** Nominal modeled parallel capacity relative to one CELL (CELL = 1). */
export function nominalParallelCapacity(tier: ScaleTier, topology: MultiscaleTopologySet = MULTISCALE_TOPOLOGY): number {
  if (tier === "CELL") return 1;
  if (tier === "CLUSTER") return topology.CLUSTER.cellCount;
  return topology.CLUSTER.cellCount * topology.GLOBAL.clusterCount;
}

// ---------------------------------------------------------------------------
// Workload structure (deterministic operation / memory-footprint formulas)
// ---------------------------------------------------------------------------

export type WorkloadStructureClass = "COMPUTE_DENSE" | "COMPARISON_MEMORY" | "MODULAR_POLYNOMIAL";

export type CommunicationPattern =
  | "TILED_2D_HALO_EXCHANGE"
  | "GRAM_SYMMETRIC_REDUCTION"
  | "DISTRIBUTED_SORT_ALL_TO_ALL"
  | "POLYNOMIAL_COEFFICIENT_EXCHANGE";

export interface WorkloadStructureProfile {
  readonly workloadFamily: CpuFamilyId;
  readonly size: number;
  readonly structureClass: WorkloadStructureClass;
  readonly communicationPattern: CommunicationPattern;
  readonly operationFormula: string;
  readonly modeledOperationCount: number;
  readonly memoryFootprintFormula: string;
  readonly memoryFootprintBytes: number;
  readonly arithmeticIntensityOpsPerByte: number;
  /** Declared fraction of work that must cross a partition boundary when the workload is split. */
  readonly crossPartitionDependency: number;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

// ---------------------------------------------------------------------------
// CPU_LIVE baseline reference (real, measured, bit-exact verified)
// ---------------------------------------------------------------------------

export interface CpuLiveBaselineReference {
  readonly schema: typeof CPU_LIVE_BASELINE_SCHEMA;
  readonly substrate: "CPU_LIVE";
  readonly workloadFamily: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly strategyId: string;
  readonly repeats: number;
  readonly verifier: "m172-independent-reference-oracle";
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly verifiedOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly medianCpuMs: number;
  readonly outcomesPerSec: number;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  /** Deterministic seal over correctness fields only (excludes host timing), so it is bit-reproducible. */
  readonly cpuLiveBaselineSha256: string;
}

// ---------------------------------------------------------------------------
// Scale evaluation record
// ---------------------------------------------------------------------------

export type BottleneckClassification = "COMPUTE_BOUND" | "MEMORY_LOCALITY_BOUND" | "INTERCONNECT_BOUND";

export interface HardwarePathwayRequirement {
  readonly requirementId: string;
  readonly requirement: string;
  readonly status: "NOT_ESTABLISHED";
}

export const HARDWARE_PATHWAY_REQUIREMENTS: readonly HardwarePathwayRequirement[] = deepFreeze([
  { requirementId: "HW-1", requirement: "RTL synthesis of the modeled CELL / CLUSTER / GLOBAL fabric on a target implementation fabric", status: "NOT_ESTABLISHED" },
  { requirementId: "HW-2", requirement: "Place-and-route with timing closure at the target clock", status: "NOT_ESTABLISHED" },
  { requirementId: "HW-3", requirement: "Static timing, power and area sign-off against the synthesized netlist", status: "NOT_ESTABLISHED" },
  { requirementId: "HW-4", requirement: "Tape-out or FPGA mapping followed by physical board bring-up: needs real board", status: "NOT_ESTABLISHED" },
  { requirementId: "HW-5", requirement: "Independent physical measurement on the real board, compared bit-exactly with the CPU_LIVE baseline", status: "NOT_ESTABLISHED" },
]);

export interface ModeledCostBreakdown {
  readonly nominalParallelCapacity: number;
  readonly modeledComputeShare: number;
  readonly modeledLocalMemoryShare: number;
  readonly modeledInterconnectShare: number;
  readonly modeledSynchronizationShare: number;
  readonly modeledTotalNormalizedCost: number;
}

export interface ScaleEvaluationRecord {
  readonly schema: typeof MULTISCALE_EVALUATION_SCHEMA;
  readonly workloadFamily: CpuFamilyId;
  readonly scaleTier: ScaleTier;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
  readonly topology: MultiscaleTopologySpec;
  /** SIMULATION_ONLY_MODEL throughput relative to the same workload on one CELL (= 1.0). */
  readonly modeledRelativeScalingFactor: number;
  readonly modeledParallelEfficiency: number;
  readonly modeledScalingVsCellNominalCapacityRatio: number;
  readonly modeledMemoryLocalityRatio: number;
  readonly modeledInterconnectOverheadRatio: number;
  readonly modeledCostBreakdown: ModeledCostBreakdown;
  readonly bottleneckClassification: BottleneckClassification;
  readonly hardwarePathwayRequirements: readonly HardwarePathwayRequirement[];
  readonly pairedCpuLiveBaselineSha256: string;
  readonly pairedCpuLiveOutcomesPerSec: number;
  readonly pairingNote: string;
  readonly evaluationSha256: string;
}

// ---------------------------------------------------------------------------
// Family profile & report
// ---------------------------------------------------------------------------

export interface CpuLivePortfolioBaseline {
  readonly substrate: "CPU_LIVE";
  readonly familiesEvaluated: number;
  readonly verifiedFamilies: number;
  readonly verifiedOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly unverifiedAdmissions: 0;
  readonly note: string;
}

export interface MultiscaleFamilyProfile {
  readonly schema: typeof MULTISCALE_FAMILY_PROFILE_SCHEMA;
  readonly tenantId: string;
  readonly workloadFamily: CpuFamilyId;
  readonly workloadStructure: WorkloadStructureProfile;
  readonly cpuLiveBaseline: CpuLiveBaselineReference;
  readonly scales: readonly ScaleEvaluationRecord[];
  readonly differentiation: {
    readonly clusterOverCellModeledFactor: number;
    readonly globalOverClusterModeledFactor: number;
    readonly globalOverCellModeledFactor: number;
    readonly clusterSubLinear: boolean;
    readonly globalSubLinear: boolean;
    readonly bottleneckByTier: Readonly<Record<ScaleTier, BottleneckClassification>>;
  };
  readonly profileSha256: string;
}

export interface HonestBoundaries {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly physicalBoard: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly multiscaleMetrics: "SIMULATION_ONLY_MODEL";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export const HONEST_BOUNDARIES: HonestBoundaries = deepFreeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  physicalBoard: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
  multiscaleMetrics: "SIMULATION_ONLY_MODEL",
  benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
  boundaryStrip: BOUNDARY_STRIP,
});

export interface MultiscaleDifferentiationReportPayload {
  readonly schema: typeof MULTISCALE_REPORT_SCHEMA;
  readonly contract: typeof MULTISCALE_VIRTUAL_CHIP_CONTRACT;
  readonly reportId: string;
  readonly tenantId: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly topology: MultiscaleTopologySet;
  readonly families: readonly MultiscaleFamilyProfile[];
  readonly multiscaleProfileCount: number;
  readonly cpuLivePortfolioBaseline: CpuLivePortfolioBaseline;
  readonly simulationModelSeparation: {
    readonly cpuLiveOutcomesCountedInSimulation: 0;
    readonly simulationOutcomesCountedInCpuLive: 0;
    readonly note: string;
  };
  readonly hardwarePathwayRequirements: readonly HardwarePathwayRequirement[];
  readonly honestBoundaries: HonestBoundaries;
  readonly externalActionsExecuted: 0;
}

export interface MultiscaleDifferentiationReport extends MultiscaleDifferentiationReportPayload {
  readonly reportSha256: string;
}

// ---------------------------------------------------------------------------
// M191-compatible Proof / Acceptance annex
// ---------------------------------------------------------------------------

export interface ProofAcceptanceAnnexPayload {
  readonly schema: typeof MULTISCALE_ANNEX_SCHEMA;
  readonly contract: typeof MULTISCALE_VIRTUAL_CHIP_CONTRACT;
  readonly annexId: string;
  readonly tenantId: string;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly sourceRef: string;
  readonly advisoryNote: string;
  readonly boundCpuLiveProofSha256: string;
  readonly boundCpuLiveBaselineSha256s: readonly string[];
  readonly multiscaleReportSha256: string;
  readonly substitutesForCpuLiveProof: false;
  readonly substitutesForCustomerAcceptance: false;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly honestBoundaries: HonestBoundaries;
}

export interface ProofAcceptanceAnnex extends ProofAcceptanceAnnexPayload {
  readonly annexSha256: string;
}

export interface AnnexBindingInput {
  /** SHA-256 of the verified CPU_LIVE proof (e.g. an M191 WorkbenchExecutionProof.proofSha256). */
  readonly cpuLiveProofSha256?: unknown;
  readonly cpuLiveProofVerified?: unknown;
  readonly cpuLiveProofSubstrate?: unknown;
  readonly substrate?: unknown;
  readonly evidenceOnly?: unknown;
}

// ---------------------------------------------------------------------------
// Sealing helpers
// ---------------------------------------------------------------------------

export function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (VALID_CPU_FAMILIES as readonly string[]).includes(value);
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function sealScaleEvaluation(payload: Omit<ScaleEvaluationRecord, "evaluationSha256">): ScaleEvaluationRecord {
  return deepFreeze({ ...payload, evaluationSha256: hashOf(payload) });
}

export function sealFamilyProfile(payload: Omit<MultiscaleFamilyProfile, "profileSha256">): MultiscaleFamilyProfile {
  return deepFreeze({ ...payload, profileSha256: hashOf(payload) });
}

export function sealReport(payload: MultiscaleDifferentiationReportPayload): MultiscaleDifferentiationReport {
  return deepFreeze({ ...payload, reportSha256: hashOf(payload) });
}

export function sealAnnex(payload: ProofAcceptanceAnnexPayload): ProofAcceptanceAnnex {
  return deepFreeze({ ...payload, annexSha256: hashOf(payload) });
}
