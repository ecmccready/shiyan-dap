/**
 * M204 - Serverless-Durable Predictive Control State Across Independent Requests & Cold Starts
 * Contract: aethel.serverless-durable-control-state/1
 *
 * Strictly additive contract for persisting Workspace A's Predictive Control Engine
 * priors, 4D-SCP software regime descriptors (4D-SCP STUB_ONLY), and net-costed
 * CPU_LIVE selection benchmarks across independent serverless invocations and
 * Vercel cold starts using Neon Postgres with concurrency-safe auto-bootstrap.
 *
 * Zero imports from src/scp/**, hw/scp4d/**, src/acv/**, or reports/**.
 */
import crypto from "node:crypto";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { ProofAcceptanceAnnex, ScaleTier } from "../multiscale-virtual-chip/contract";

export const SERVERLESS_DURABLE_CONTROL_CONTRACT =
  "aethel.serverless-durable-control-state/1" as const;
export const SERVERLESS_DURABLE_CONTROL_CERT_SCHEMA =
  "aethel.serverless-durable-control-certificate/1" as const;
export const SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA =
  "aethel.serverless-durable-prior-state/1" as const;

export const FRONT_DOOR_VERTICAL = "COMPUTE_SILICON" as const;
export const DEFAULT_WORKSPACE_ID = "workspace-a-compute-silicon" as const;
export const EXISTING_NEON_FALLBACK_TABLE = "aethel_m185_workspace_a_module_stores" as const;
export const EXISTING_NEON_FALLBACK_MODULE_KIND = "M204_PREDICTIVE_CONTROL_STATE" as const;
export const M204_DEDICATED_TABLE = "aethel_m204_control_prior_state" as const;
export const M204_SCHEMA_REL_PATH =
  "src/lib/serverless-durable-control-state/schema/001_m204_serverless_durable_control_state.sql" as const;

export const PRIOR_STATE_GENESIS_DIGEST =
  "0000000000000000000000000000000000000000000000000000000000000204" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const DEFAULT_MIN_CONFIDENCE_THRESHOLD = 0.55;
export const DEFAULT_REPEATS = 4;
export const MIN_REPEATS = 2;
export const MAX_REPEATS = 12;

export type CommercialVerticalId =
  | "COMPUTE_SILICON"
  | "PHYSICAL_AI_ROBOTICS"
  | "TELEMATICS_GOVERNANCE"
  | "MEDICARE_INTELLIGENCE";

export const NON_COMPUTE_VERTICALS: readonly CommercialVerticalId[] = Object.freeze([
  "PHYSICAL_AI_ROBOTICS",
  "TELEMATICS_GOVERNANCE",
  "MEDICARE_INTELLIGENCE",
]);

export type StorageMode =
  | "NEON_M204_DEDICATED_TABLE"
  | "NEON_EXISTING_TABLE"
  | "MEMORY_SQL_EMULATOR";

export type StorageTableName =
  | typeof M204_DEDICATED_TABLE
  | typeof EXISTING_NEON_FALLBACK_TABLE;

export type ChosenExecutionMode = "OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export type ControlErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "UNSUPPORTED_FAMILY"
  | "DATABASE_NOT_CONFIGURED"
  | "OPTIMISTIC_SEQUENCE_CONFLICT"
  | "STATE_TAMPER_DETECTED"
  | "AUTH_NOT_CONFIGURED"
  | "EXECUTION_ERROR";

export class ServerlessDurableControlError extends Error {
  readonly code: ControlErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, unknown>>;

  constructor(
    code: ControlErrorCode,
    message: string,
    httpStatus = 400,
    detail: Readonly<Record<string, unknown>> = {}
  ) {
    super(message);
    this.name = "ServerlessDurableControlError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}

export interface DurableControlFamilySpec {
  readonly familyId: CpuFamilyId;
  readonly label: string;
  readonly size: number;
  readonly sparsityDensityScore: number;
  readonly temporalStabilityScore: number;
  readonly spatialLocalityScore: number;
}

export const DURABLE_CONTROL_FAMILY_CATALOG: readonly DurableControlFamilySpec[] = Object.freeze([
  {
    familyId: "int-matmul",
    label: "Integer Matrix Multiply (24x24, CPU_LIVE)",
    size: 24,
    sparsityDensityScore: 0.88,
    temporalStabilityScore: 0.84,
    spatialLocalityScore: 0.91,
  },
  {
    familyId: "int-gram",
    label: "Integer Gram Matrix (24x24, CPU_LIVE)",
    size: 24,
    sparsityDensityScore: 0.85,
    temporalStabilityScore: 0.87,
    spatialLocalityScore: 0.89,
  },
  {
    familyId: "int-sort",
    label: "Deterministic Integer Sort (2048, CPU_LIVE)",
    size: 2048,
    sparsityDensityScore: 0.64,
    temporalStabilityScore: 0.78,
    spatialLocalityScore: 0.69,
  },
  {
    familyId: "modp-convolution",
    label: "Modular-p Polynomial Convolution (96, CPU_LIVE)",
    size: 96,
    sparsityDensityScore: 0.82,
    temporalStabilityScore: 0.86,
    spatialLocalityScore: 0.85,
  },
  {
    familyId: "modp-poly-square",
    label: "Modular-p Polynomial Squaring (96, CPU_LIVE)",
    size: 96,
    sparsityDensityScore: 0.79,
    temporalStabilityScore: 0.88,
    spatialLocalityScore: 0.84,
  },
]);

export const VERIFIED_CPU_FAMILIES: readonly CpuFamilyId[] = Object.freeze(
  DURABLE_CONTROL_FAMILY_CATALOG.map((entry) => entry.familyId)
);

export const HONEST_BOUNDARIES = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  outboundExecuted: false as const,
  humanApprovalExecuted: false as const,
  noAchievedSavingsClaim: true as const,
  physicalBoardNotice: "Physical board remains needs real board." as const,
  summaryStrip:
    "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5)" as const,
});

export interface SchemaBootstrapStatus {
  readonly autoApplied: boolean;
  readonly idempotent: boolean;
  readonly ddlTable: StorageTableName;
  readonly bootstrapLatencyMs: number;
  readonly concurrentSafe: boolean;
}

export interface VercelRuntimeMetadata {
  readonly instanceId: string;
  readonly vercelRegion: string;
  readonly vercelDeploymentId: string;
  readonly vercelEnv: string;
}

export interface ColdStartHandoffRecord {
  readonly instanceId: string;
  readonly vercelRegion: string;
  readonly vercelDeploymentId: string;
  readonly vercelEnv: string;
  readonly previousInstanceId: string | null;
  readonly previousVercelRegion: string | null;
  readonly crossInstanceVerified: boolean;
  readonly persistedPriorSequence: number;
  readonly updatedSequence: number;
  readonly loadedPriorDigest: string;
  readonly updatedPriorDigest: string;
  readonly survivedColdStart: boolean;
  readonly storageMode: StorageMode;
  readonly storageTableName: StorageTableName;
  readonly schemaBootstrap: SchemaBootstrapStatus;
}

export interface MultiscaleOverheadProfile {
  readonly recommendedTier: ScaleTier;
  readonly cellOverheadFactor: number;
  readonly clusterOverheadFactor: number;
  readonly globalOverheadFactor: number;
  readonly status: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly note: string;
}

export interface Software4DSCPRegimeVector {
  readonly scp4dStatus: "STUB_ONLY";
  readonly sparsityDensityScore: number;
  readonly temporalStabilityScore: number;
  readonly spatialLocalityScore: number;
  readonly multiscaleCoordinationOverhead: MultiscaleOverheadProfile;
  readonly compositeRegimeConfidence: number;
}

export interface FamilyPriorState {
  readonly familyId: CpuFamilyId;
  readonly observationCount: number;
  readonly emaGrossRatio: number;
  readonly emaNetSelectionRatio: number;
  readonly parityPassCount: number;
  readonly lastChosenMode: ChosenExecutionMode;
}

export interface ChainHistoryLink {
  readonly sequenceNumber: number;
  readonly prevStateDigest: string;
  readonly stateDigest: string;
  readonly instanceId: string;
  readonly vercelRegion: string;
  readonly recordedAt: string;
}

export interface PersistedControlPriorPayload {
  readonly schema: typeof SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA;
  readonly contract: typeof SERVERLESS_DURABLE_CONTROL_CONTRACT;
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly sequenceNumber: number;
  readonly prevStateDigest: string;
  readonly emaNetSelectionRatio: number;
  readonly emaRealizedNetRegret: number;
  readonly confidenceCalibrationBias: number;
  readonly totalVerifiedOutcomes: number;
  readonly familyPriors: readonly FamilyPriorState[];
  readonly lastInstanceId: string;
  readonly lastVercelRegion: string;
  readonly lastVercelDeploymentId: string;
  readonly lastVercelEnv: string;
  readonly recordedAt: string;
  readonly chainHistory: readonly ChainHistoryLink[];
}

export interface PersistedControlPriorRecord {
  readonly payload: PersistedControlPriorPayload;
  readonly stateDigest: string;
}

export interface FamilyNetCostedMeasurement {
  readonly familyId: CpuFamilyId;
  readonly baselineStrategyId: string;
  readonly candidateStrategyId: string;
  readonly chosenExecutionMode: ChosenExecutionMode;
  readonly repeats: number;
  readonly verifiedUsefulOutcomes: number;
  readonly bitExactParity: boolean;
  readonly baselineWallMs: number;
  readonly executionWallMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly grossSelectedOutcomesPerSec: number;
  readonly grossSelectionRatio: number;
}

export interface NetCostedSelectionBenchmark {
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly substrate: "CPU_LIVE";
  readonly totalVerifiedOutcomes: number;
  readonly baselineTotalWallMs: number;
  readonly executionWallMs: number;
  /** Host wall time spent generating the CPU_LIVE workloads (makeWorkload). */
  readonly workloadGenerationWallMs: number;
  /** Baseline execution wall time when the candidate was also executed for hindsight/parity comparison. */
  readonly alternateExecutionWallMs: number;
  /** Independent M172 oracle verification wall time. */
  readonly oracleVerificationWallMs: number;
  readonly predictorSelectionOverheadMs: number;
  readonly coordinationOverheadMs: number;
  readonly stateReloadOverheadMs: number;
  /** Wall time of the SQL persist of the updated hash-chained priors. */
  readonly statePersistOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly grossSelectedOutcomesPerSec: number;
  readonly netSelectedOutcomesPerTotalComputeSecond: number;
  readonly grossSelectionRatio: number;
  readonly netSelectionRatio: number;
  readonly realizedNetRegret: number;
  readonly allBitExactParity: boolean;
  readonly familyMeasurements: readonly FamilyNetCostedMeasurement[];
}

export interface DurableVirtualSiliconAnnex {
  readonly included: boolean;
  readonly status: "SIMULATION_ONLY";
  readonly substrateStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly allowedStages: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly annex: ProofAcceptanceAnnex | null;
  readonly note: string;
}

export interface ServerlessDurableControlPayload {
  readonly schema: typeof SERVERLESS_DURABLE_CONTROL_CERT_SCHEMA;
  readonly contract: typeof SERVERLESS_DURABLE_CONTROL_CONTRACT;
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly workspaceARole: "PREDICTIVE_CONTROL_ENGINE";
  readonly chosenExecutionMode: ChosenExecutionMode;
  readonly forecastConfidence: number;
  readonly minConfidenceThreshold: number;
  readonly fallbackTriggered: boolean;
  readonly fallbackReasons: readonly string[];
  readonly priorsAppliedFromColdStart: boolean;
  readonly regimeVector: Software4DSCPRegimeVector;
  readonly benchmark: NetCostedSelectionBenchmark;
  readonly coldStartHandoff: ColdStartHandoffRecord;
  readonly persistedPriorState: PersistedControlPriorRecord;
  readonly virtualSiliconAnnex: DurableVirtualSiliconAnnex;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly recordedAt: string;
}

export interface ServerlessDurableControlCertificate {
  readonly payload: ServerlessDurableControlPayload;
  readonly certificateSha256: string;
  readonly signatureHmacSha256: string;
}

export interface CertificateVerificationResult {
  readonly valid: boolean;
  readonly digestMatches: boolean;
  readonly signatureMatches: boolean;
  readonly priorStateDigestMatches: boolean;
  readonly reasons: readonly string[];
}

export interface RunServerlessControlInput {
  readonly tenantId: string;
  readonly workspaceId?: string;
  readonly verticalId?: string;
  readonly families?: readonly string[];
  readonly repeats?: number;
  readonly minConfidenceThreshold?: number;
  readonly expectedSequence?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly runtime?: Partial<VercelRuntimeMetadata>;
  readonly recordedAt?: string;
  readonly signingSecret: string;
}

export const SERVERLESS_DURABLE_CONTROL_MANIFEST = Object.freeze({
  contract: SERVERLESS_DURABLE_CONTROL_CONTRACT,
  schema: SERVERLESS_DURABLE_CONTROL_CERT_SCHEMA,
  frontDoorVertical: FRONT_DOOR_VERTICAL,
  workspaceARole: "PREDICTIVE_CONTROL_ENGINE" as const,
  coreValueMetric: CORE_VALUE_METRIC,
  primaryNeonTable: M204_DEDICATED_TABLE,
  fallbackExistingNeonTable: EXISTING_NEON_FALLBACK_TABLE,
  canonicalSchemaRelPath: M204_SCHEMA_REL_PATH,
  schemaBootstrapDefault: {
    autoApplied: true,
    idempotent: true,
    ddlTable: M204_DEDICATED_TABLE,
    concurrentSafe: true,
  },
  verifiedCpuFamilies: VERIFIED_CPU_FAMILIES,
  honestBoundaries: HONEST_BOUNDARIES,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function canonicalSha256(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function hmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

export function outcomesPerComputeSecond(outcomes: number, costMs: number): number {
  const safeMs = Math.max(costMs, 0.001);
  return round3((outcomes * 1000) / safeMs);
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}
