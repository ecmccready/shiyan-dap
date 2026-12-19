/**
 * aethel.execution/1 — canonical 9-stage execution protocol contract (M172, Generalization v1).
 *
 * Ordered stages: DECLARE -> CHARACTERIZE -> SELECT -> EXECUTE -> VERIFY -> MEASURE -> COMMIT -> GENERALIZE -> RECURSE.
 *
 * Plane A (Workspace A intelligence): DECLARE, CHARACTERIZE, SELECT, GENERALIZE, RECURSE.
 * Plane B (Workbench B execution): EXECUTE.
 * Plane C (Evidence/Protocol): VERIFY, MEASURE, COMMIT.
 *
 * Substrate boundary taxonomy:
 *   CPU_LIVE                          live customer execution substrate (CPU is the sole live substrate).
 *   VIRTUAL_RESEARCH_SIMULATION_ONLY  virtual-silicon / 4D-SCP / Sierpinski tetrix research provider,
 *                                     research and evidence only, never live customer execution.
 *
 * Pure TypeScript. Zero UI, zero DB, zero API routes. Physical board remains "needs real board".
 */
import { hashOf, sha256Typed } from "../aethel-v1/sha256";

export const EXECUTION_PROTOCOL_VERSION = "aethel.execution/1" as const;
export const WORKSPACE_A_POLICY_SCHEMA = "aethel.workspace-a-policy/1" as const;
export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const CORE_COMMERCIAL_METRIC_ID = "verifiedUsefulOutcomesPerTotalComputeCost" as const;

export const EXECUTION_STAGES = Object.freeze([
  "DECLARE",
  "CHARACTERIZE",
  "SELECT",
  "EXECUTE",
  "VERIFY",
  "MEASURE",
  "COMMIT",
  "GENERALIZE",
  "RECURSE",
] as const);
export type ExecutionStage = (typeof EXECUTION_STAGES)[number];

export type StagePlane = "A_WORKSPACE_A_INTELLIGENCE" | "B_WORKBENCH_B_EXECUTION" | "C_EVIDENCE_PROTOCOL";

export const STAGE_PLANES: Readonly<Record<ExecutionStage, StagePlane>> = Object.freeze({
  DECLARE: "A_WORKSPACE_A_INTELLIGENCE",
  CHARACTERIZE: "A_WORKSPACE_A_INTELLIGENCE",
  SELECT: "A_WORKSPACE_A_INTELLIGENCE",
  EXECUTE: "B_WORKBENCH_B_EXECUTION",
  VERIFY: "C_EVIDENCE_PROTOCOL",
  MEASURE: "C_EVIDENCE_PROTOCOL",
  COMMIT: "C_EVIDENCE_PROTOCOL",
  GENERALIZE: "A_WORKSPACE_A_INTELLIGENCE",
  RECURSE: "A_WORKSPACE_A_INTELLIGENCE",
});

export interface StageTraceEntry {
  readonly index: number;
  readonly stage: ExecutionStage;
  readonly plane: StagePlane;
  readonly envelopeSha256: string;
}

export type ProviderClass = "CPU_LIVE" | "VIRTUAL_RESEARCH_SIMULATION_ONLY";

export type CpuFamilyId = "int-matmul" | "int-gram" | "int-sort" | "modp-convolution" | "modp-poly-square";
export const CPU_FAMILY_IDS: readonly CpuFamilyId[] = Object.freeze([
  "int-matmul",
  "int-gram",
  "int-sort",
  "modp-convolution",
  "modp-poly-square",
]);

export type VirtualFamilyId = "scp4d_fsd" | "scp4d_ede" | "tetrix_vertex_bridged" | "tetrix_cavity_hubbed";
export const VIRTUAL_FAMILY_IDS: readonly VirtualFamilyId[] = Object.freeze([
  "scp4d_fsd",
  "scp4d_ede",
  "tetrix_vertex_bridged",
  "tetrix_cavity_hubbed",
]);

export type ExecutionFamilyId = CpuFamilyId | VirtualFamilyId;

export type VirtualRegime = "sparse" | "medium" | "dense" | "relational";
export const VIRTUAL_REGIMES: readonly VirtualRegime[] = Object.freeze(["sparse", "medium", "dense", "relational"]);

export type ExecutionObjective = "verified_outcomes_per_total_compute_cost" | "min_critical_path_latency";

export type DensityBucket = "sparse" | "medium" | "dense" | "relational";

export interface HardwareBoundary {
  readonly soleLiveSubstrate: "CPU";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly scp4dMode: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly physicalBoardStatus: "needs real board";
}

export const HARDWARE_BOUNDARY: HardwareBoundary = Object.freeze({
  soleLiveSubstrate: "CPU",
  gpuTpu: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  scp4dMode: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  physicalHardwareExcludedFromAcceptance: true,
  physicalBoardStatus: "needs real board",
});

export interface SubstrateDescriptor {
  readonly providerClass: ProviderClass;
  readonly liveCustomerEligible: boolean;
  readonly researchEvidenceOnly: boolean;
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly physicalBoardStatus: "needs real board";
}

export const SUBSTRATE_DESCRIPTORS: Readonly<Record<ProviderClass, SubstrateDescriptor>> = Object.freeze({
  CPU_LIVE: Object.freeze({
    providerClass: "CPU_LIVE",
    liveCustomerEligible: true,
    researchEvidenceOnly: false,
    physicalHardwareExcludedFromAcceptance: true,
    physicalBoardStatus: "needs real board",
  }),
  VIRTUAL_RESEARCH_SIMULATION_ONLY: Object.freeze({
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY",
    liveCustomerEligible: false,
    researchEvidenceOnly: true,
    physicalHardwareExcludedFromAcceptance: true,
    physicalBoardStatus: "needs real board",
  }),
});

export function providerClassOfFamily(familyId: ExecutionFamilyId): ProviderClass {
  return (CPU_FAMILY_IDS as readonly string[]).includes(familyId) ? "CPU_LIVE" : "VIRTUAL_RESEARCH_SIMULATION_ONLY";
}

export function isCpuFamilyId(x: string): x is CpuFamilyId {
  return (CPU_FAMILY_IDS as readonly string[]).includes(x);
}

export function isVirtualFamilyId(x: string): x is VirtualFamilyId {
  return (VIRTUAL_FAMILY_IDS as readonly string[]).includes(x);
}

/** Declared workload handed to DECLARE. */
export interface DeclaredWorkload {
  readonly workloadId: string;
  readonly familyId: ExecutionFamilyId;
  readonly providerClass: ProviderClass;
  readonly objective: ExecutionObjective;
  readonly problemSize: number;
  readonly determinismSeed: number;
  /** int-sort input distribution (CPU only). */
  readonly distribution?: "uniform" | "few-unique" | "nearly-sorted";
  /** Virtual regime (virtual research only). */
  readonly regime?: VirtualRegime;
  /** When true the caller claims this run is live customer execution (guarded). */
  readonly claimedAsLiveCustomerExecution?: boolean;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export { hashOf, sha256Typed };

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export function round3(x: number): number {
  return Math.round(x * 1e3) / 1e3;
}
