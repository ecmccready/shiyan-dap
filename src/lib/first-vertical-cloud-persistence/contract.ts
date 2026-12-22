/**
 * M193 - Multi-Instance Cloud Persistence for M188-M191
 * Contract: aethel.first-vertical-cloud-persistence/1
 *
 * Typed contract for sealed first-vertical state snapshots, append-only
 * hash-chained cloud audit entries, optimistic epoch fencing, and the
 * Instance A -> Instance B local-file bridge for the four first-vertical
 * subsystems (M188 coordination, M189 onboarding, M190 acquisition,
 * M191 progression).
 *
 * Strictly additive: zero edits to M180-M192, db/migrations/, or sealed paths.
 */
import {
  BOUNDARY_STRIP as M191_BOUNDARY_STRIP,
  CORE_VALUE_METRIC as M191_CORE_VALUE_METRIC,
  TRUTH_BOUNDARIES as M191_TRUTH_BOUNDARIES,
} from "../commercial-progression";
import type { SqlQueryExecutor, SqlQueryResult } from "../cloud-persistence-neon";

export const FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT = "aethel.first-vertical-cloud-persistence/1" as const;
export const CLOUD_STATE_ENVELOPE_SCHEMA = "aethel.first-vertical-cloud-state/1" as const;
export const CLOUD_AUDIT_ENTRY_SCHEMA = "aethel.first-vertical-cloud-audit/1" as const;
export const CLOUD_HEALTH_SCHEMA = "aethel.first-vertical-cloud-health/1" as const;

export const BOUNDARY_STRIP = M191_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M191_TRUTH_BOUNDARIES;
export const CORE_VALUE_METRIC = M191_CORE_VALUE_METRIC;
export const ACQUISITION_GATE_NOTE = "Acquisition gate LOCKED (0 of 5)" as const;

export const M193_SQL_SCHEMA_REL_PATH =
  "src/lib/first-vertical-cloud-persistence/schema/001_m193_first_vertical_cloud_persistence.sql" as const;

export const M193_REQUIRED_TABLES = Object.freeze([
  "aethel_m193_sealed_states",
  "aethel_m193_audit_entries",
] as const);

export const FIRST_VERTICAL_SUBSYSTEMS = Object.freeze([
  "M188_COORDINATION",
  "M189_ONBOARDING",
  "M190_ACQUISITION",
  "M191_PROGRESSION",
] as const);

export type FirstVerticalSubsystem = (typeof FIRST_VERTICAL_SUBSYSTEMS)[number];

export function isFirstVerticalSubsystem(value: unknown): value is FirstVerticalSubsystem {
  return typeof value === "string" && (FIRST_VERTICAL_SUBSYSTEMS as readonly string[]).includes(value);
}

export const CLOUD_AUDIT_GENESIS_SHA256 = "0".repeat(64);

export type CloudAuditAction =
  | "CLOUD_STATE_COMMITTED"
  | "LOCAL_FILE_SYNCED_TO_CLOUD"
  | "CALLER_AUDIT";

export interface CloudAuditEntryPayload {
  readonly schema: typeof CLOUD_AUDIT_ENTRY_SCHEMA;
  readonly contract: typeof FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT;
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly seq: number;
  readonly epoch: number;
  readonly instanceId: string;
  readonly action: CloudAuditAction;
  readonly stateSha256: string;
  readonly sourceStoreSha256: string;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
  readonly detail: string;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface CloudAuditEntry extends CloudAuditEntryPayload {
  readonly entrySha256: string;
}

/** Caller-supplied audit note appended (hash-chained) in the same transaction as a commit. */
export interface CloudAuditInput {
  readonly action?: string;
  readonly detail: string;
}

/**
 * Sealed envelope stored in state_json. When produced by the local-file bridge it
 * carries the exact sealed store file of an untouched M188-M191 service.
 */
export interface CloudSealedEnvelope {
  readonly schema: typeof CLOUD_STATE_ENVELOPE_SCHEMA;
  readonly contract: typeof FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT;
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly sourceKind: "LOCAL_SEALED_STORE_FILE" | "DIRECT_STATE_PAYLOAD";
  readonly sourceFileName: string | null;
  readonly sourceStoreSchema: string | null;
  readonly sourceStoreSha256: string;
  readonly sourceEpoch: number;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
  readonly state: unknown;
}

export interface CloudCommitResult {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly previousEpoch: number;
  readonly committedEpoch: number;
  readonly stateSha256: string;
  readonly auditEntriesAppended: number;
  readonly auditHeadSha256: string;
  readonly auditEntryCount: number;
  readonly instanceId: string;
  readonly committedAt: string;
}

export interface LoadedCloudSealedState {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly exists: boolean;
  readonly epoch: number;
  readonly envelope: CloudSealedEnvelope | null;
  readonly stateSha256: string | null;
  readonly auditHeadSha256: string;
  readonly auditEntries: readonly CloudAuditEntry[];
  readonly updatedByInstance: string | null;
  readonly updatedAt: string | null;
  readonly integrityVerified: boolean;
}

export interface LocalFileSyncResult extends CloudCommitResult {
  readonly localPath: string;
  readonly sourceStoreSha256: string;
  readonly sourceEpoch: number;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
}

export interface CloudHandoffVerification {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly cloudEpoch: number;
  readonly sourceInstanceId: string | null;
  readonly targetPath: string;
  readonly stateSha256: string;
  readonly auditHeadSha256: string;
  readonly sourceStoreSha256: string;
  readonly sourceEpoch: number;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
  readonly hydratedFileSha256: string;
  readonly cloudIntegrityVerified: true;
  readonly sourceSealVerified: true;
  readonly verifiedAt: string;
}

export interface TenantSubsystemSummary {
  readonly subsystem: FirstVerticalSubsystem;
  readonly epoch: number;
  readonly stateSha256: string;
  readonly auditHeadSha256: string;
  readonly auditEntryCount: number;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
  readonly updatedByInstance: string;
  readonly updatedAt: string;
}

export interface SubsystemIntegrityResult {
  readonly subsystem: FirstVerticalSubsystem;
  readonly present: boolean;
  readonly epoch: number;
  readonly integrityVerified: boolean;
  readonly reason: string;
}

export type FirstVerticalCloudErrorCode =
  | "OPTIMISTIC_EPOCH_CONFLICT"
  | "CLOUD_PERSISTENCE_TAMPER"
  | "INVALID_SUBSYSTEM"
  | "INVALID_INPUT"
  | "LOCAL_STORE_NOT_FOUND"
  | "LOCAL_STORE_TENANT_MISMATCH"
  | "CLOUD_STATE_NOT_FOUND"
  | "DATABASE_NOT_CONFIGURED"
  | "DB_TRANSACTION_FAILED"
  | "UNSUPPORTED_SQL";

export class FirstVerticalCloudError extends Error {
  readonly code: FirstVerticalCloudErrorCode;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: FirstVerticalCloudErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(code + ": " + message);
    this.name = "FirstVerticalCloudError";
    this.code = code;
    this.detail = Object.freeze({ ...detail });
  }
}

export class OptimisticFenceConflictError extends FirstVerticalCloudError {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly expectedEpoch: number;
  readonly currentEpoch: number;

  constructor(tenantId: string, subsystem: FirstVerticalSubsystem, expectedEpoch: number, currentEpoch: number) {
    super(
      "OPTIMISTIC_EPOCH_CONFLICT",
      "Stale writer for " + tenantId + "/" + subsystem + ": expected epoch " + String(expectedEpoch) +
        " but cloud epoch is " + String(currentEpoch) + "; transaction rolled back with 0 writes.",
      { tenantId, subsystem, expectedEpoch, currentEpoch }
    );
    this.name = "OptimisticFenceConflictError";
    this.tenantId = tenantId;
    this.subsystem = subsystem;
    this.expectedEpoch = expectedEpoch;
    this.currentEpoch = currentEpoch;
  }
}

export class CloudTamperDetectedError extends FirstVerticalCloudError {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly reason: string;

  constructor(tenantId: string, subsystem: FirstVerticalSubsystem, reason: string) {
    super(
      "CLOUD_PERSISTENCE_TAMPER",
      "Cloud persistence integrity failure for " + tenantId + "/" + subsystem + ": " + reason,
      { tenantId, subsystem, reason }
    );
    this.name = "CloudTamperDetectedError";
    this.tenantId = tenantId;
    this.subsystem = subsystem;
    this.reason = reason;
  }
}

export type FirstVerticalCloudMode = "NEON_POSTGRES" | "IN_MEMORY_HARNESS" | "UNCONFIGURED_FAIL_CLOSED";

export interface FirstVerticalCloudHealthReport {
  readonly schema: typeof CLOUD_HEALTH_SCHEMA;
  readonly contract: typeof FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT;
  readonly tenantId: string;
  readonly mode: FirstVerticalCloudMode;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql" | null;
  readonly schemaRelPath: typeof M193_SQL_SCHEMA_REL_PATH;
  readonly schemaAutoApplied: false;
  readonly readable: boolean;
  readonly status: "OK" | "SCHEMA_NOT_APPLIED_OR_UNREACHABLE" | "INTEGRITY_FAILURE" | "NOT_CONFIGURED";
  readonly subsystems: readonly {
    readonly subsystem: FirstVerticalSubsystem;
    readonly present: boolean;
    readonly epoch: number;
    readonly integrityVerified: boolean;
    readonly reason: string;
    readonly stateSha256: string | null;
    readonly auditHeadSha256: string | null;
    readonly auditEntryCount: number;
    readonly updatedByInstance: string | null;
    readonly updatedAt: string | null;
  }[];
  readonly allIntegrityVerified: boolean;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly honestScopeLimits: readonly string[];
}

export const FIRST_VERTICAL_CLOUD_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU and TPU remain NOT_AVAILABLE.",
  "Virtual Silicon remains SIMULATION_ONLY (evidence only); 4D-SCP remains STUB_ONLY; physical chip remains NOT_ESTABLISHED.",
  "Acquisition gate LOCKED (0 of 5); no external communication, commitment, or billing is performed.",
  "Cloud persistence stores sealed snapshots of existing M188-M191 local store files; it does not change how those services execute.",
  "CI verification runs against a deterministic transactional in-memory SQL executor implementing the M185 SqlQueryExecutor contract; real Neon Postgres was not contacted and the M193 DDL was not applied.",
  "The additive M193 DDL awaits explicit operator application after the founder migration walkthrough.",
  "No GPU, FPGA, ASIC, or silicon performance claims and no achieved customer savings are claimed.",
]);

export type { SqlQueryExecutor, SqlQueryResult };
