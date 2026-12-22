/**
 * M196 - Proof/Acceptance Multiscale Virtual Silicon Evidence Surface & Unified
 * M188-M195 Regression Gate (aethel.first-vertical-ci-and-ui/1).
 *
 * Contract, honest boundaries, route gating and sealing helpers for the read-only
 * Multiscale Virtual Silicon Differentiation evidence card shown on Proof and
 * Acceptance.
 *
 * Truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE.
 *   - Multiscale CELL -> CLUSTER -> GLOBAL metrics are Virtual Silicon
 *     SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK.
 *   - 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED; Acquisition gate LOCKED (0 of 5);
 *     Physical board remains "needs real board".
 *
 * Browser-safe: zero node: imports, zero network calls, zero runtime side effects.
 */
import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";

export const FIRST_VERTICAL_CI_AND_UI_CONTRACT = "aethel.first-vertical-ci-and-ui/1" as const;
export const MULTISCALE_EVIDENCE_SNAPSHOT_SCHEMA = "aethel.first-vertical-ci-and-ui-snapshot/1" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const BOUNDARY_STRIP =
  "CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 Physical board remains \"needs real board\"." as const;

export const ALLOWED_MULTISCALE_EVIDENCE_ROUTES = ["/workbench/proof", "/workbench/acceptance"] as const;
export type MultiscaleEvidenceRoute = (typeof ALLOWED_MULTISCALE_EVIDENCE_ROUTES)[number];

export function isMultiscaleEvidenceRoute(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && (ALLOWED_MULTISCALE_EVIDENCE_ROUTES as readonly string[]).includes(pathname);
}

export type WorkloadFamilyId = "int-matmul" | "int-gram" | "int-sort" | "modp-convolution" | "modp-poly-square";
export type Bottleneck = "COMPUTE_BOUND" | "MEMORY_LOCALITY_BOUND" | "INTERCONNECT_BOUND";
export type ScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

export interface HonestSubstrateStatus {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
}

export const HONEST_SUBSTRATE_STATUS: HonestSubstrateStatus = Object.freeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
});

export interface MultiscaleDifferentiationRow {
  readonly workloadFamily: WorkloadFamilyId;
  readonly workloadStructure: "COMPUTE_DENSE" | "COMPARISON_MEMORY" | "MODULAR_POLYNOMIAL";
  readonly cpuLiveBaselineBitExact: true;
  readonly cellModeledFactor: number;
  readonly clusterModeledFactor: number;
  readonly globalModeledFactor: number;
  readonly globalOverClusterModeledFactor: number;
  readonly bottleneckByTier: Readonly<Record<ScaleTier, Bottleneck>>;
  readonly globalBelowClusterAtDefaultSize: boolean;
}

export interface MultiscaleDifferentiationSection {
  readonly milestone: "M194";
  readonly contract: "aethel.multiscale-virtual-chip/1";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly scaleTiers: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly normalization: "Modeled relative scaling factors normalized to CELL = 1.0";
  readonly profileCount: number;
  readonly rows: readonly MultiscaleDifferentiationRow[];
  readonly globalBelowClusterFamilies: number;
  readonly overheadNote: string;
  /** SHA-256 of the canonical deterministic SIMULATION_ONLY model projection (excludes host CPU_LIVE timing). */
  readonly deterministicModelProjectionSha256: string;
  readonly deterministicAcrossRuns: true;
  readonly cpuLiveBaseline: {
    readonly substrate: "CPU_LIVE";
    readonly familiesEvaluated: number;
    readonly verifiedBitExactFamilies: number;
    readonly verifiedOutcomes: number;
    readonly totalComputeCostCpuMs: number;
    readonly outcomesPerComputeSecond: number;
    readonly unverifiedAdmissions: 0;
    readonly note: string;
  };
}

export interface HardwarePathwayItem {
  readonly requirementId: string;
  readonly requirement: string;
  readonly status: "NOT_ESTABLISHED";
}

export interface HardwarePathwaySection {
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly physicalBoard: "needs real board";
  readonly items: readonly HardwarePathwayItem[];
}

export type CloudSubsystemId = "M188_COORDINATION" | "M189_ONBOARDING" | "M190_ACQUISITION" | "M191_PROGRESSION";

export interface CloudHandoffRow {
  readonly subsystem: CloudSubsystemId;
  readonly milestone: "M188" | "M189" | "M190" | "M191";
  readonly instanceAToInstanceBHandoff: "VERIFIED";
  readonly sealPreserved: true;
  readonly auditChainContinued: true;
  readonly optimisticEpochFencing: "ENFORCED";
  readonly oneByteTamperDetection: "REJECTED";
}

export interface CloudReadinessSection {
  readonly milestone: "M193";
  readonly contract: "aethel.first-vertical-cloud-persistence/1";
  readonly verificationBackend: "DETERMINISTIC_IN_MEMORY_TRANSACTIONAL_SQL";
  readonly liveNeonPostgres: "AWAITING_FOUNDER_NEON_WALKTHROUGH";
  readonly ddlAutoApplied: false;
  readonly schemaLocation: "src/lib/first-vertical-cloud-persistence/schema/";
  readonly dbMigrationsEdited: false;
  readonly rows: readonly CloudHandoffRow[];
  readonly note: string;
}

export interface MultiscaleEvidenceSnapshotPayload {
  readonly schema: typeof MULTISCALE_EVIDENCE_SNAPSHOT_SCHEMA;
  readonly contract: typeof FIRST_VERTICAL_CI_AND_UI_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly substrateStatus: HonestSubstrateStatus;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly multiscaleDifferentiation: MultiscaleDifferentiationSection;
  readonly cloudReadiness: CloudReadinessSection;
  readonly hardwarePathway: HardwarePathwaySection;
  readonly regressionScope: {
    readonly liveMilestones: readonly string[];
    readonly m195Dossier: "PENDING_PR_204_MERGE" | "LIVE";
    readonly note: string;
  };
  readonly externalActionsExecuted: 0;
}

export interface MultiscaleEvidenceSnapshot extends MultiscaleEvidenceSnapshotPayload {
  readonly snapshotSha256: string;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonical(v === undefined ? null : v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonical(obj[k])).join(",") + "}";
}

export function canonicalJson(value: unknown): string {
  return canonical(value);
}

export function sha256Hex(message: string): string {
  return isomorphicSha256Hex(message);
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function verifyMultiscaleEvidenceSnapshot(snapshot: MultiscaleEvidenceSnapshot): boolean {
  const { snapshotSha256, ...payload } = snapshot;
  return digestOf(payload) === snapshotSha256;
}
