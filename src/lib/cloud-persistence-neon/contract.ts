/**
 * M185 - Cloud Persistence with Neon Postgres Contract
 * (aethel.cloud-persistence-neon/1).
 *
 * Bridges M183 atomic epoch state (metadata, hash-chained ledger, sealed
 * Workbench snapshots) and M184 agent API state (revoked tokens, API audit
 * entries) into transactional Postgres tables for multi-instance coherence.
 *
 * Strictly additive: zero edits to M180-M184, db/migrations/, or sealed paths.
 */
import type {
  ApiAuditEntry,
  ApiEvidenceBundle,
  CpuFamilyId,
} from "../agent-orchestrator-api";
import {
  BOUNDARY_STRIP as M184_BOUNDARY_STRIP,
  HONEST_STATUS_TAGS as M184_HONEST_STATUS_TAGS,
  NO_ACHIEVED_SAVINGS_CLAIM as M184_NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES as M184_TRUTH_BOUNDARIES,
} from "../agent-orchestrator-api";
import type {
  AtomicLedgerEntry,
  PersistedMetadataFile,
  PersistedSnapshotFile,
  PortfolioMetricSummary,
} from "../universal-failure-protocol";

export const CLOUD_PERSISTENCE_CONTRACT = "aethel.cloud-persistence-neon/1" as const;
export const CLOUD_EVIDENCE_SCHEMA = "aethel.cloud-persistence-evidence/1" as const;

export const BOUNDARY_STRIP = M184_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M184_TRUTH_BOUNDARIES;
export const NO_ACHIEVED_SAVINGS_CLAIM = M184_NO_ACHIEVED_SAVINGS_CLAIM;
export const HONEST_STATUS_TAGS = M184_HONEST_STATUS_TAGS;

export const M185_SQL_MIGRATION_REL_PATH =
  "src/lib/cloud-persistence-neon/schema/001_m185_orchestrator_cloud_persistence.sql" as const;

export const M185_REQUIRED_TABLES = Object.freeze([
  "aethel_m185_tenant_metadata",
  "aethel_m185_ledger_entries",
  "aethel_m185_workbench_snapshots",
  "aethel_m185_revoked_tokens",
  "aethel_m185_api_audit_entries",
] as const);

export type CloudPersistenceErrorCode =
  | "DATABASE_NOT_CONFIGURED"
  | "CONCURRENCY_EPOCH_CONFLICT"
  | "PERSISTENCE_COMMITTED_TAMPER"
  | "DB_TRANSACTION_FAILED";

export class CloudPersistenceError extends Error {
  readonly code: CloudPersistenceErrorCode;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: CloudPersistenceErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "CloudPersistenceError";
    this.code = code;
    this.detail = Object.freeze({ ...detail });
  }
}

export interface SqlQueryResult<Row extends Record<string, unknown> = Record<string, unknown>> {
  readonly rows: readonly Row[];
  readonly rowCount: number;
}

export interface SqlQueryExecutor {
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[]
  ): Promise<SqlQueryResult<Row>>;
  transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}

export interface TenantMetadataRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly committed_epoch: number;
  readonly ledger_head_sha256: string;
  readonly metadata_json: PersistedMetadataFile;
  readonly metadata_sha256: string;
  readonly updated_at: string;
}

export interface LedgerEntryRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly seq: number;
  readonly epoch: number;
  readonly prev_sha256: string;
  readonly entry_sha256: string;
  readonly entry_json: AtomicLedgerEntry;
}

export interface WorkbenchSnapshotRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly workbench_id: string;
  readonly epoch: number;
  readonly snapshot_sha256: string;
  readonly snapshot_json: PersistedSnapshotFile;
}

export interface RevokedTokenRow extends Record<string, unknown> {
  readonly token_id: string;
  readonly tenant_id: string;
  readonly revoked_by: string;
  readonly reason: string;
  readonly revoked_at: string;
  readonly revocation_sha256: string;
}

export interface ApiAuditEntryRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly seq: number;
  readonly prev_sha256: string;
  readonly entry_sha256: string;
  readonly entry_json: ApiAuditEntry;
}

export interface HydratedTenantCloudState {
  readonly tenantId: string;
  readonly exists: boolean;
  readonly committedEpoch: number;
  readonly metadata: PersistedMetadataFile | null;
  readonly ledgerEntries: readonly AtomicLedgerEntry[];
  readonly snapshots: readonly PersistedSnapshotFile[];
  readonly apiAuditEntries: readonly ApiAuditEntry[];
}

export interface CloudCommitResult {
  readonly tenantId: string;
  readonly previousEpoch: number;
  readonly committedEpoch: number;
  readonly ledgerEntriesWritten: number;
  readonly snapshotsWritten: number;
  readonly apiAuditEntriesWritten: number;
  readonly ledgerHeadSha256: string;
  readonly metadataSha256: string;
}

export interface MultiInstanceHandoffRow {
  readonly familyId: CpuFamilyId;
  readonly instanceAId: string;
  readonly instanceBId: string;
  readonly run1CpuMs: number;
  readonly run2CpuMs: number;
  readonly speedupX: number;
  readonly run1OracleExact: boolean;
  readonly run2OracleExact: boolean;
}

export interface CloudPersistenceEvidencePayload {
  readonly schema: typeof CLOUD_EVIDENCE_SCHEMA;
  readonly contract: typeof CLOUD_PERSISTENCE_CONTRACT;
  readonly tenantId: string;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly substrate: "CPU_LIVE";
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly noAchievedSavingsClaim: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly honestStatusTags: typeof HONEST_STATUS_TAGS;
  readonly migrationRelPath: typeof M185_SQL_MIGRATION_REL_PATH;
  readonly migrationSha256: string;
  readonly committedEpoch: number;
  readonly ledgerEntryCount: number;
  readonly snapshotCount: number;
  readonly revokedTokenCount: number;
  readonly apiAuditCount: number;
  readonly instanceIds: readonly string[];
  readonly handoffRows: readonly MultiInstanceHandoffRow[];
  readonly portfolioMetrics: PortfolioMetricSummary;
  readonly apiEvidenceBundleSha256: string;
  readonly apiEvidenceVerified: boolean;
  readonly honestScopeLimits: readonly string[];
}

export interface CloudPersistenceEvidenceBundle extends CloudPersistenceEvidencePayload {
  readonly bundleSha256: string;
}

export const CLOUD_PERSISTENCE_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Execution substrate is real host CPU only (CPU_LIVE); GPU and TPU remain NOT_AVAILABLE.",
  "Workloads are controlled, deterministic M180/M172 benchmark families executed across distinct in-process multi-instance runtimes, not external customer production traffic.",
  "Instance B Run 2 cost reductions come from hydrating persisted verified strategy selections from the cloud store and skipping cold candidate search, not from beating an externally hand-tuned baseline.",
  "CI verification (P1-P8) runs deterministically against InMemoryTransactionalSqlExecutor implementing the exact SqlQueryExecutor contract, parameterized queries, transaction rollback, and optimistic epoch fencing; NeonPostgresExecutor is wired for real Neon DATABASE_URL via node-postgres (pg) with TLS verification and fail-closed startup.",
  "The additive SQL migration (src/lib/cloud-persistence-neon/schema/001_m185_orchestrator_cloud_persistence.sql) is placed outside sealed db/migrations/ so M177 V7 stays at zero sealed touches, and is intentionally NOT auto-applied to production Neon.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the commercial acquisition gate remains LOCKED (0 of 5).",
  "No achieved, projected, or guaranteed customer savings are claimed.",
]);

export type { ApiAuditEntry, ApiEvidenceBundle, CpuFamilyId };
