/**
 * M185 - Neon Postgres Cloud Persistence Store & Transactional SQL Executors
 * (aethel.cloud-persistence-neon/1).
 *
 * Provides:
 *   1. NeonPostgresExecutor: production node-postgres (pg) Pool executor with
 *      strict TLS URL validation via src/core/neon-db.ts, fail-closed startup,
 *      parameterized queries, and real BEGIN / COMMIT / ROLLBACK transactions.
 *   2. InMemoryTransactionalSqlExecutor: deterministic CI test harness implementing
 *      the exact SqlQueryExecutor interface with full transaction isolation,
 *      rollback on SQL failure, optimistic epoch fencing, and tamper injection.
 *   3. PostgresOrchestratorCloudStore: verifies all SHA-256 seals on hydrate,
 *      enforces optimistic epoch fencing on commit, and syncs revoked tokens
 *      and API audit entries across independent instances.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { checkDatabaseUrl } from "../../core/neon-db";
import { hashOf } from "../autonomous-optimization-proof/contract";
import {
  ATOMIC_METADATA_SCHEMA,
  ATOMIC_SNAPSHOT_SCHEMA,
  LEDGER_GENESIS,
  type AtomicLedgerEntry,
  type PersistedMetadataFile,
  type PersistedSnapshotFile,
} from "../universal-failure-protocol";
import {
  CloudPersistenceError,
  type ApiAuditEntry,
  type ApiAuditEntryRow,
  type CloudCommitResult,
  type HydratedTenantCloudState,
  type LedgerEntryRow,
  type RevokedTokenRow,
  type SqlQueryExecutor,
  type SqlQueryResult,
  type TenantMetadataRow,
  type WorkbenchSnapshotRow,
} from "./contract";

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(rec[k])).join(",") + "}";
}

function sha256Canonical(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalize(value)).digest("hex");
}

export function computeRevocationSha256(input: {
  readonly tokenId: string;
  readonly tenantId: string;
  readonly revokedBy: string;
  readonly reason: string;
  readonly revokedAt: string;
}): string {
  return sha256Canonical({
    tokenId: input.tokenId,
    tenantId: input.tenantId,
    revokedBy: input.revokedBy,
    reason: input.reason,
    revokedAt: input.revokedAt,
  });
}

class NeonPostgresTransactionExecutor implements SqlQueryExecutor {
  readonly backendKind = "neon-postgres" as const;
  private readonly client: PoolClient;

  constructor(client: PoolClient) {
    this.client = client;
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    const res = await this.client.query<Row>(sql, params ? [...params] : undefined);
    return {
      rows: res.rows,
      rowCount: res.rowCount ?? res.rows.length,
    };
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    return fn(this);
  }
}

export class NeonPostgresExecutor implements SqlQueryExecutor {
  readonly backendKind = "neon-postgres" as const;
  private readonly pool: Pool;

  constructor(databaseUrl: string | undefined, env: Record<string, string | undefined> = process.env) {
    const checked = checkDatabaseUrl(databaseUrl, env);
    if (!checked.ok) {
      throw new CloudPersistenceError(
        "DATABASE_NOT_CONFIGURED",
        "DATABASE_URL " + checked.reason + " (fail-closed; connection string omitted).",
        { reason: checked.reason }
      );
    }
    this.pool = new Pool(checked.value.config);
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    const res = await this.pool.query<Row>(sql, params ? [...params] : undefined);
    return {
      rows: res.rows,
      rowCount: res.rowCount ?? res.rows.length,
    };
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const tx = new NeonPostgresTransactionExecutor(client);
      const result = await fn(tx);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve original error if rollback also fails.
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

interface WorkspaceAModuleStoreRow extends Record<string, unknown> {
  tenant_id: string;
  workspace_id: string;
  module_kind: string;
  committed_epoch: number;
  store_sha256: string;
  store_json: unknown;
  updated_at: string;
}

interface WorkspaceAIdentityRow extends Record<string, unknown> {
  tenant_id: string;
  workspace_id: string;
  identity_kind: string;
  identity_id: string;
  source_module: string;
  canonical_key: string;
  record_sha256: string;
  record_json: unknown;
  updated_at: string;
}

interface WorkspaceAEventLedgerRow extends Record<string, unknown> {
  tenant_id: string;
  workspace_id: string;
  seq: number;
  prev_sha256: string;
  entry_sha256: string;
  entry_json: unknown;
}

interface LifecycleSnapshotMemRow extends Record<string, unknown> {
  tenant_id: string;
  lifecycle_epoch: number;
  audit_head_sha256: string;
  snapshot_sha256: string;
  snapshot_json: unknown;
  updated_at: string;
}

interface LifecycleAuditMemRow extends Record<string, unknown> {
  tenant_id: string;
  seq: number;
  epoch: number;
  prev_sha256: string;
  entry_sha256: string;
  entry_json: unknown;
}

interface InMemoryTableState {
  tenantMetadata: Map<string, TenantMetadataRow>;
  ledgerEntries: Map<string, LedgerEntryRow>;
  workbenchSnapshots: Map<string, WorkbenchSnapshotRow>;
  revokedTokens: Map<string, RevokedTokenRow>;
  apiAuditEntries: Map<string, ApiAuditEntryRow>;
  workspaceModuleStores: Map<string, WorkspaceAModuleStoreRow>;
  workspaceIdentities: Map<string, WorkspaceAIdentityRow>;
  workspaceEventLedger: Map<string, WorkspaceAEventLedgerRow>;
  lifecycleSnapshots: Map<string, LifecycleSnapshotMemRow>;
  lifecycleAudit: Map<string, LifecycleAuditMemRow>;
}

export interface InMemoryTransactionalSqlSnapshot {
  readonly tenantMetadata: readonly TenantMetadataRow[];
  readonly ledgerEntries: readonly LedgerEntryRow[];
  readonly workbenchSnapshots: readonly WorkbenchSnapshotRow[];
  readonly revokedTokens: readonly RevokedTokenRow[];
  readonly apiAuditEntries: readonly ApiAuditEntryRow[];
  readonly workspaceModuleStores: readonly WorkspaceAModuleStoreRow[];
  readonly workspaceIdentities: readonly WorkspaceAIdentityRow[];
  readonly workspaceEventLedger: readonly WorkspaceAEventLedgerRow[];
  readonly lifecycleSnapshots: readonly LifecycleSnapshotMemRow[];
  readonly lifecycleAudit: readonly LifecycleAuditMemRow[];
}

function emptyTableState(): InMemoryTableState {
  return {
    tenantMetadata: new Map(),
    ledgerEntries: new Map(),
    workbenchSnapshots: new Map(),
    revokedTokens: new Map(),
    apiAuditEntries: new Map(),
    workspaceModuleStores: new Map(),
    workspaceIdentities: new Map(),
    workspaceEventLedger: new Map(),
    lifecycleSnapshots: new Map(),
    lifecycleAudit: new Map(),
  };
}

function cloneTableState(state: InMemoryTableState): InMemoryTableState {
  return {
    tenantMetadata: new Map(
      Array.from(state.tenantMetadata.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    ledgerEntries: new Map(
      Array.from(state.ledgerEntries.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    workbenchSnapshots: new Map(
      Array.from(state.workbenchSnapshots.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    revokedTokens: new Map(
      Array.from(state.revokedTokens.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    apiAuditEntries: new Map(
      Array.from(state.apiAuditEntries.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    workspaceModuleStores: new Map(
      Array.from(state.workspaceModuleStores.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    workspaceIdentities: new Map(
      Array.from(state.workspaceIdentities.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    workspaceEventLedger: new Map(
      Array.from(state.workspaceEventLedger.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    lifecycleSnapshots: new Map(
      Array.from(state.lifecycleSnapshots.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    lifecycleAudit: new Map(
      Array.from(state.lifecycleAudit.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
  };
}

function parseJsonParam(value: unknown): unknown {
  if (typeof value === "string") {
    return JSON.parse(value) as unknown;
  }
  return structuredClone(value);
}

interface InjectedQueryFailure {
  readonly matchSubstring: string;
  readonly message: string;
}

export class InMemoryTransactionalSqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private state: InMemoryTableState = emptyTableState();
  private injectedFailure: InjectedQueryFailure | null = null;
  private committedTransactionCount = 0;
  private rolledBackTransactionCount = 0;

  getTransactionStats(): {
    readonly committedTransactions: number;
    readonly rolledBackTransactions: number;
  } {
    return {
      committedTransactions: this.committedTransactionCount,
      rolledBackTransactions: this.rolledBackTransactionCount,
    };
  }

  injectNextQueryFailure(matchSubstring: string, message: string): void {
    this.injectedFailure = { matchSubstring, message };
  }

  tamperMetadataRow(tenantId: string, mutator: (row: TenantMetadataRow) => TenantMetadataRow): void {
    const existing = this.state.tenantMetadata.get(tenantId);
    if (!existing) throw new Error("No metadata row to tamper for tenant " + tenantId);
    this.state.tenantMetadata.set(tenantId, mutator(structuredClone(existing)));
  }

  tamperLedgerRow(
    tenantId: string,
    seq: number,
    mutator: (row: LedgerEntryRow) => LedgerEntryRow
  ): void {
    const key = tenantId + ":" + String(seq);
    const existing = this.state.ledgerEntries.get(key);
    if (!existing) throw new Error("No ledger row to tamper for " + key);
    this.state.ledgerEntries.set(key, mutator(structuredClone(existing)));
  }

  tamperSnapshotRow(
    tenantId: string,
    workbenchId: string,
    epoch: number,
    mutator: (row: WorkbenchSnapshotRow) => WorkbenchSnapshotRow
  ): void {
    const key = tenantId + ":" + workbenchId + ":" + String(epoch);
    const existing = this.state.workbenchSnapshots.get(key);
    if (!existing) throw new Error("No snapshot row to tamper for " + key);
    this.state.workbenchSnapshots.set(key, mutator(structuredClone(existing)));
  }

  restoreMetadataRow(tenantId: string, row: TenantMetadataRow): void {
    this.state.tenantMetadata.set(tenantId, structuredClone(row));
  }

  restoreLedgerRow(tenantId: string, seq: number, row: LedgerEntryRow): void {
    this.state.ledgerEntries.set(tenantId + ":" + String(seq), structuredClone(row));
  }

  restoreSnapshotRow(tenantId: string, workbenchId: string, epoch: number, row: WorkbenchSnapshotRow): void {
    this.state.workbenchSnapshots.set(
      tenantId + ":" + workbenchId + ":" + String(epoch),
      structuredClone(row)
    );
  }

  peekMetadataRow(tenantId: string): TenantMetadataRow | null {
    const row = this.state.tenantMetadata.get(tenantId);
    return row ? structuredClone(row) : null;
  }

  peekLedgerRow(tenantId: string, seq: number): LedgerEntryRow | null {
    const row = this.state.ledgerEntries.get(tenantId + ":" + String(seq));
    return row ? structuredClone(row) : null;
  }

  peekSnapshotRow(tenantId: string, workbenchId: string, epoch: number): WorkbenchSnapshotRow | null {
    const row = this.state.workbenchSnapshots.get(tenantId + ":" + workbenchId + ":" + String(epoch));
    return row ? structuredClone(row) : null;
  }

  exportSnapshot(): InMemoryTransactionalSqlSnapshot {
    return {
      tenantMetadata: Array.from(this.state.tenantMetadata.values()).map((r) => structuredClone(r)),
      ledgerEntries: Array.from(this.state.ledgerEntries.values()).map((r) => structuredClone(r)),
      workbenchSnapshots: Array.from(this.state.workbenchSnapshots.values()).map((r) => structuredClone(r)),
      revokedTokens: Array.from(this.state.revokedTokens.values()).map((r) => structuredClone(r)),
      apiAuditEntries: Array.from(this.state.apiAuditEntries.values()).map((r) => structuredClone(r)),
      workspaceModuleStores: Array.from(this.state.workspaceModuleStores.values()).map((r) => structuredClone(r)),
      workspaceIdentities: Array.from(this.state.workspaceIdentities.values()).map((r) => structuredClone(r)),
      workspaceEventLedger: Array.from(this.state.workspaceEventLedger.values()).map((r) => structuredClone(r)),
      lifecycleSnapshots: Array.from(this.state.lifecycleSnapshots.values()).map((r) => structuredClone(r)),
      lifecycleAudit: Array.from(this.state.lifecycleAudit.values()).map((r) => structuredClone(r)),
    };
  }

  importSnapshot(snapshot: InMemoryTransactionalSqlSnapshot): void {
    const next = emptyTableState();
    for (const row of snapshot.tenantMetadata) next.tenantMetadata.set(row.tenant_id, structuredClone(row));
    for (const row of snapshot.ledgerEntries) {
      next.ledgerEntries.set(row.tenant_id + ":" + String(row.seq), structuredClone(row));
    }
    for (const row of snapshot.workbenchSnapshots) {
      next.workbenchSnapshots.set(
        row.tenant_id + ":" + row.workbench_id + ":" + String(row.epoch),
        structuredClone(row)
      );
    }
    for (const row of snapshot.revokedTokens) next.revokedTokens.set(row.token_id, structuredClone(row));
    for (const row of snapshot.apiAuditEntries) {
      next.apiAuditEntries.set(row.tenant_id + ":" + String(row.seq), structuredClone(row));
    }
    for (const row of snapshot.workspaceModuleStores) {
      next.workspaceModuleStores.set(
        row.tenant_id + ":" + row.workspace_id + ":" + row.module_kind,
        structuredClone(row)
      );
    }
    for (const row of snapshot.workspaceIdentities) {
      next.workspaceIdentities.set(
        row.tenant_id + ":" + row.workspace_id + ":" + row.identity_kind + ":" + row.identity_id,
        structuredClone(row)
      );
    }
    for (const row of snapshot.workspaceEventLedger) {
      next.workspaceEventLedger.set(
        row.tenant_id + ":" + row.workspace_id + ":" + String(row.seq),
        structuredClone(row)
      );
    }
    for (const row of snapshot.lifecycleSnapshots) {
      next.lifecycleSnapshots.set(row.tenant_id, structuredClone(row));
    }
    for (const row of snapshot.lifecycleAudit) {
      next.lifecycleAudit.set(row.tenant_id + ":" + String(row.seq), structuredClone(row));
    }
    this.state = next;
  }

  tamperWorkspaceModuleStore(
    tenantId: string,
    workspaceId: string,
    moduleKind: string,
    mutator: (row: WorkspaceAModuleStoreRow) => WorkspaceAModuleStoreRow
  ): void {
    const key = tenantId + ":" + workspaceId + ":" + moduleKind;
    const existing = this.state.workspaceModuleStores.get(key);
    if (!existing) throw new Error("No Workspace A module store row to tamper for " + key);
    this.state.workspaceModuleStores.set(key, mutator(structuredClone(existing)));
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = []
  ): Promise<SqlQueryResult<Row>> {
    return this.executeAgainstState<Row>(this.state, sql, params);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const working = cloneTableState(this.state);
    const txExecutor: SqlQueryExecutor = {
      backendKind: "in-memory-transactional-sql",
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params: readonly unknown[] = []
      ): Promise<SqlQueryResult<Row>> => this.executeAgainstState<Row>(working, sql, params),
      transaction: async <U>(nested: (inner: SqlQueryExecutor) => Promise<U>): Promise<U> =>
        nested(txExecutor),
    };
    try {
      const result = await fn(txExecutor);
      this.state = working;
      this.committedTransactionCount += 1;
      return result;
    } catch (err) {
      this.rolledBackTransactionCount += 1;
      throw err;
    }
  }

  private executeAgainstState<Row extends Record<string, unknown>>(
    target: InMemoryTableState,
    rawSql: string,
    params: readonly unknown[]
  ): SqlQueryResult<Row> {
    const sql = rawSql.replace(/\s+/g, " ").trim();

    if (this.injectedFailure && sql.includes(this.injectedFailure.matchSubstring)) {
      const failure = this.injectedFailure;
      this.injectedFailure = null;
      throw new CloudPersistenceError("DB_TRANSACTION_FAILED", failure.message, {
        sqlSnippet: failure.matchSubstring,
      });
    }

    // 1. SELECT from aethel_m185_tenant_metadata
    if (sql.startsWith("SELECT") && sql.includes("FROM aethel_m185_tenant_metadata WHERE tenant_id = $1")) {
      const tenantId = String(params[0]);
      const row = target.tenantMetadata.get(tenantId);
      const rows = row ? [structuredClone(row) as unknown as Row] : [];
      return { rows, rowCount: rows.length };
    }

    // 2. INSERT into aethel_m185_tenant_metadata
    if (sql.startsWith("INSERT INTO aethel_m185_tenant_metadata")) {
      const tenantId = String(params[0]);
      if (target.tenantMetadata.has(tenantId)) {
        throw new CloudPersistenceError(
          "CONCURRENCY_EPOCH_CONFLICT",
          "Duplicate initial tenant metadata insert for " + tenantId,
          { tenantId }
        );
      }
      const row: TenantMetadataRow = {
        tenant_id: tenantId,
        committed_epoch: Number(params[1]),
        ledger_head_sha256: String(params[2]),
        metadata_json: JSON.parse(String(params[3])) as PersistedMetadataFile,
        metadata_sha256: String(params[4]),
        updated_at: String(params[5]),
      };
      target.tenantMetadata.set(tenantId, row);
      return { rows: [], rowCount: 1 };
    }

    // 3. UPDATE aethel_m185_tenant_metadata with optimistic epoch fence
    if (
      sql.startsWith("UPDATE aethel_m185_tenant_metadata") &&
      sql.includes("WHERE tenant_id = $1 AND committed_epoch = $2")
    ) {
      const tenantId = String(params[0]);
      const expectedEpoch = Number(params[1]);
      const existing = target.tenantMetadata.get(tenantId);
      if (!existing || existing.committed_epoch !== expectedEpoch) {
        return { rows: [], rowCount: 0 };
      }
      const updated: TenantMetadataRow = {
        tenant_id: tenantId,
        committed_epoch: Number(params[2]),
        ledger_head_sha256: String(params[3]),
        metadata_json: JSON.parse(String(params[4])) as PersistedMetadataFile,
        metadata_sha256: String(params[5]),
        updated_at: String(params[6]),
      };
      target.tenantMetadata.set(tenantId, updated);
      return { rows: [], rowCount: 1 };
    }

    // 4. SELECT from aethel_m185_ledger_entries
    if (sql.startsWith("SELECT") && sql.includes("FROM aethel_m185_ledger_entries WHERE tenant_id = $1")) {
      const tenantId = String(params[0]);
      const matching = Array.from(target.ledgerEntries.values())
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => a.seq - b.seq)
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    // 5. INSERT into aethel_m185_ledger_entries
    if (sql.startsWith("INSERT INTO aethel_m185_ledger_entries")) {
      const tenantId = String(params[0]);
      const seq = Number(params[1]);
      const key = tenantId + ":" + String(seq);
      if (!target.ledgerEntries.has(key)) {
        const row: LedgerEntryRow = {
          tenant_id: tenantId,
          seq,
          epoch: Number(params[2]),
          prev_sha256: String(params[3]),
          entry_sha256: String(params[4]),
          entry_json: JSON.parse(String(params[5])) as AtomicLedgerEntry,
        };
        target.ledgerEntries.set(key, row);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    // 6. SELECT from aethel_m185_workbench_snapshots
    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m185_workbench_snapshots WHERE tenant_id = $1 AND epoch = $2")
    ) {
      const tenantId = String(params[0]);
      const epoch = Number(params[1]);
      const matching = Array.from(target.workbenchSnapshots.values())
        .filter((r) => r.tenant_id === tenantId && r.epoch === epoch)
        .sort((a, b) => a.workbench_id.localeCompare(b.workbench_id))
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    // 7. INSERT into aethel_m185_workbench_snapshots
    if (sql.startsWith("INSERT INTO aethel_m185_workbench_snapshots")) {
      const tenantId = String(params[0]);
      const workbenchId = String(params[1]);
      const epoch = Number(params[2]);
      const key = tenantId + ":" + workbenchId + ":" + String(epoch);
      const row: WorkbenchSnapshotRow = {
        tenant_id: tenantId,
        workbench_id: workbenchId,
        epoch,
        snapshot_sha256: String(params[3]),
        snapshot_json: JSON.parse(String(params[4])) as PersistedSnapshotFile,
      };
      target.workbenchSnapshots.set(key, row);
      return { rows: [], rowCount: 1 };
    }

    // 8. SELECT from aethel_m185_revoked_tokens
    if (sql.startsWith("SELECT") && sql.includes("FROM aethel_m185_revoked_tokens")) {
      const matching = Array.from(target.revokedTokens.values())
        .sort((a, b) => a.token_id.localeCompare(b.token_id))
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    // 9. INSERT into aethel_m185_revoked_tokens
    if (sql.startsWith("INSERT INTO aethel_m185_revoked_tokens")) {
      const tokenId = String(params[0]);
      if (!target.revokedTokens.has(tokenId)) {
        const row: RevokedTokenRow = {
          token_id: tokenId,
          tenant_id: String(params[1]),
          revoked_by: String(params[2]),
          reason: String(params[3]),
          revoked_at: String(params[4]),
          revocation_sha256: String(params[5]),
        };
        target.revokedTokens.set(tokenId, row);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    // 10. SELECT from aethel_m185_api_audit_entries
    if (sql.startsWith("SELECT") && sql.includes("FROM aethel_m185_api_audit_entries WHERE tenant_id = $1")) {
      const tenantId = String(params[0]);
      const matching = Array.from(target.apiAuditEntries.values())
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => a.seq - b.seq)
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    // 11. INSERT into aethel_m185_api_audit_entries
    if (sql.startsWith("INSERT INTO aethel_m185_api_audit_entries")) {
      const tenantId = String(params[0]);
      const seq = Number(params[1]);
      const key = tenantId + ":" + String(seq);
      if (!target.apiAuditEntries.has(key)) {
        const row: ApiAuditEntryRow = {
          tenant_id: tenantId,
          seq,
          prev_sha256: String(params[2]),
          entry_sha256: String(params[3]),
          entry_json: JSON.parse(String(params[4])) as ApiAuditEntry,
        };
        target.apiAuditEntries.set(key, row);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (sql.startsWith("CREATE TABLE IF NOT EXISTS") || sql.startsWith("CREATE INDEX IF NOT EXISTS")) {
      return { rows: [], rowCount: 0 };
    }

    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m186_lifecycle_snapshots WHERE tenant_id = $1")
    ) {
      const tenantId = String(params[0]);
      const row = target.lifecycleSnapshots.get(tenantId);
      const rows = row ? [structuredClone(row) as unknown as Row] : [];
      return { rows, rowCount: rows.length };
    }

    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m186_lifecycle_audit WHERE tenant_id = $1")
    ) {
      const tenantId = String(params[0]);
      const matching = Array.from(target.lifecycleAudit.values())
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => a.seq - b.seq)
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    if (sql.startsWith("INSERT INTO aethel_m186_lifecycle_snapshots")) {
      const tenantId = String(params[0]);
      target.lifecycleSnapshots.set(tenantId, {
        tenant_id: tenantId,
        lifecycle_epoch: Number(params[1]),
        audit_head_sha256: String(params[2]),
        snapshot_sha256: String(params[3]),
        snapshot_json: parseJsonParam(params[4]),
        updated_at: String(params[5]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (sql.startsWith("INSERT INTO aethel_m186_lifecycle_audit")) {
      const tenantId = String(params[0]);
      const seq = Number(params[1]);
      const key = tenantId + ":" + String(seq);
      if (!target.lifecycleAudit.has(key)) {
        target.lifecycleAudit.set(key, {
          tenant_id: tenantId,
          seq,
          epoch: Number(params[2]),
          prev_sha256: String(params[3]),
          entry_sha256: String(params[4]),
          entry_json: parseJsonParam(params[5]),
        });
      }
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m185_workspace_a_module_stores WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3")
    ) {
      const key = String(params[0]) + ":" + String(params[1]) + ":" + String(params[2]);
      const row = target.workspaceModuleStores.get(key);
      const rows = row ? [structuredClone(row) as unknown as Row] : [];
      return { rows, rowCount: rows.length };
    }

    if (sql.startsWith("INSERT INTO aethel_m185_workspace_a_module_stores")) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const moduleKind = String(params[2]);
      const key = tenantId + ":" + workspaceId + ":" + moduleKind;
      if (target.workspaceModuleStores.has(key)) {
        throw new CloudPersistenceError(
          "CONCURRENCY_EPOCH_CONFLICT",
          "Duplicate initial Workspace A module store insert for " + key,
          { tenantId, workspaceId, moduleKind }
        );
      }
      target.workspaceModuleStores.set(key, {
        tenant_id: tenantId,
        workspace_id: workspaceId,
        module_kind: moduleKind,
        committed_epoch: Number(params[3]),
        store_sha256: String(params[4]),
        store_json: parseJsonParam(params[5]),
        updated_at: String(params[6]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.startsWith("UPDATE aethel_m185_workspace_a_module_stores") &&
      sql.includes("WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3 AND committed_epoch = $4")
    ) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const moduleKind = String(params[2]);
      const expectedEpoch = Number(params[3]);
      const key = tenantId + ":" + workspaceId + ":" + moduleKind;
      const existing = target.workspaceModuleStores.get(key);
      if (!existing || existing.committed_epoch !== expectedEpoch) {
        return { rows: [], rowCount: 0 };
      }
      target.workspaceModuleStores.set(key, {
        tenant_id: tenantId,
        workspace_id: workspaceId,
        module_kind: moduleKind,
        committed_epoch: Number(params[4]),
        store_sha256: String(params[5]),
        store_json: parseJsonParam(params[6]),
        updated_at: String(params[7]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m185_workspace_a_identities WHERE tenant_id = $1 AND workspace_id = $2")
    ) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const matching = Array.from(target.workspaceIdentities.values())
        .filter((r) => r.tenant_id === tenantId && r.workspace_id === workspaceId)
        .sort((a, b) => a.canonical_key.localeCompare(b.canonical_key))
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    if (sql.startsWith("INSERT INTO aethel_m185_workspace_a_identities")) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const identityKind = String(params[2]);
      const identityId = String(params[3]);
      const key = tenantId + ":" + workspaceId + ":" + identityKind + ":" + identityId;
      target.workspaceIdentities.set(key, {
        tenant_id: tenantId,
        workspace_id: workspaceId,
        identity_kind: identityKind,
        identity_id: identityId,
        source_module: String(params[4]),
        canonical_key: String(params[5]),
        record_sha256: String(params[6]),
        record_json: parseJsonParam(params[7]),
        updated_at: String(params[8]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM aethel_m185_workspace_a_event_ledger WHERE tenant_id = $1 AND workspace_id = $2")
    ) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const matching = Array.from(target.workspaceEventLedger.values())
        .filter((r) => r.tenant_id === tenantId && r.workspace_id === workspaceId)
        .sort((a, b) => a.seq - b.seq)
        .map((r) => structuredClone(r) as unknown as Row);
      return { rows: matching, rowCount: matching.length };
    }

    if (sql.startsWith("INSERT INTO aethel_m185_workspace_a_event_ledger")) {
      const tenantId = String(params[0]);
      const workspaceId = String(params[1]);
      const seq = Number(params[2]);
      const key = tenantId + ":" + workspaceId + ":" + String(seq);
      if (!target.workspaceEventLedger.has(key)) {
        target.workspaceEventLedger.set(key, {
          tenant_id: tenantId,
          workspace_id: workspaceId,
          seq,
          prev_sha256: String(params[3]),
          entry_sha256: String(params[4]),
          entry_json: parseJsonParam(params[5]),
        });
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    throw new Error("Unsupported SQL query in InMemoryTransactionalSqlExecutor: " + sql);
  }
}

export class DiskBackedTransactionalSqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private readonly inner: InMemoryTransactionalSqlExecutor;
  private readonly snapshotPath: string;

  constructor(snapshotPath: string) {
    this.snapshotPath = snapshotPath;
    this.inner = new InMemoryTransactionalSqlExecutor();
    this.reloadFromDisk();
  }

  getInner(): InMemoryTransactionalSqlExecutor {
    return this.inner;
  }

  reloadFromDisk(): void {
    if (!fs.existsSync(this.snapshotPath)) return;
    const parsed = JSON.parse(fs.readFileSync(this.snapshotPath, "utf8")) as InMemoryTransactionalSqlSnapshot;
    this.inner.importSnapshot(parsed);
  }

  private flushToDisk(): void {
    fs.mkdirSync(path.dirname(this.snapshotPath), { recursive: true });
    const tmpPath = this.snapshotPath + ".tmp." + String(process.pid);
    fs.writeFileSync(tmpPath, JSON.stringify(this.inner.exportSnapshot()), "utf8");
    fs.renameSync(tmpPath, this.snapshotPath);
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    this.reloadFromDisk();
    const result = await this.inner.query<Row>(sql, params);
    this.flushToDisk();
    return result;
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    this.reloadFromDisk();
    const result = await this.inner.transaction(fn);
    this.flushToDisk();
    return result;
  }
}

export interface CommitTenantEpochInput {
  readonly tenantId: string;
  readonly expectedEpoch: number;
  readonly metadata: PersistedMetadataFile;
  readonly ledgerEntries: readonly AtomicLedgerEntry[];
  readonly snapshots: readonly PersistedSnapshotFile[];
  readonly apiAuditEntries: readonly ApiAuditEntry[];
  readonly previousLedgerLength: number;
  readonly previousApiAuditLength: number;
  readonly committedAtIso: string;
}

export class PostgresOrchestratorCloudStore {
  readonly executor: SqlQueryExecutor;

  constructor(executor: SqlQueryExecutor) {
    this.executor = executor;
  }

  async getCommittedEpoch(tenantId: string): Promise<number> {
    const res = await this.executor.query<TenantMetadataRow>(
      "SELECT tenant_id, committed_epoch, ledger_head_sha256, metadata_json, metadata_sha256, updated_at FROM aethel_m185_tenant_metadata WHERE tenant_id = $1",
      [tenantId]
    );
    if (res.rows.length === 0) return 0;
    return Number(res.rows[0].committed_epoch);
  }

  async hydrateTenant(tenantId: string): Promise<HydratedTenantCloudState> {
    const metaRes = await this.executor.query<TenantMetadataRow>(
      "SELECT tenant_id, committed_epoch, ledger_head_sha256, metadata_json, metadata_sha256, updated_at FROM aethel_m185_tenant_metadata WHERE tenant_id = $1",
      [tenantId]
    );

    if (metaRes.rows.length === 0) {
      return Object.freeze({
        tenantId,
        exists: false,
        committedEpoch: 0,
        metadata: null,
        ledgerEntries: [],
        snapshots: [],
        apiAuditEntries: [],
      });
    }

    const metaRow = metaRes.rows[0];
    const parsedMeta = metaRow.metadata_json;
    if (
      !parsedMeta ||
      parsedMeta.schema !== ATOMIC_METADATA_SCHEMA ||
      typeof parsedMeta.metadataSha256 !== "string"
    ) {
      throw new CloudPersistenceError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Cloud metadata row schema invalid for tenant " + tenantId,
        { tenantId, artifact: "aethel_m185_tenant_metadata" }
      );
    }

    const { metadataSha256, ...metaBody } = parsedMeta;
    const computedMetaSha = hashOf(metaBody);
    if (
      computedMetaSha !== metadataSha256 ||
      metaRow.metadata_sha256 !== metadataSha256 ||
      Number(metaRow.committed_epoch) !== parsedMeta.committedEpoch ||
      metaRow.ledger_head_sha256 !== parsedMeta.ledgerHeadSha256
    ) {
      throw new CloudPersistenceError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Cloud metadata SHA-256 seal or epoch mismatch for tenant " + tenantId,
        { tenantId, artifact: "aethel_m185_tenant_metadata" }
      );
    }

    const ledgerRes = await this.executor.query<LedgerEntryRow>(
      "SELECT tenant_id, seq, epoch, prev_sha256, entry_sha256, entry_json FROM aethel_m185_ledger_entries WHERE tenant_id = $1 ORDER BY seq ASC",
      [tenantId]
    );

    if (ledgerRes.rows.length !== parsedMeta.ledgerLength) {
      throw new CloudPersistenceError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Cloud ledger row count mismatch for tenant " + tenantId,
        {
          tenantId,
          artifact: "aethel_m185_ledger_entries",
          expected: parsedMeta.ledgerLength,
          actual: ledgerRes.rows.length,
        }
      );
    }

    let prevHash = LEDGER_GENESIS;
    const verifiedLedger: AtomicLedgerEntry[] = [];
    for (let i = 0; i < ledgerRes.rows.length; i += 1) {
      const row = ledgerRes.rows[i];
      const entry = row.entry_json;
      const expectedSeq = i + 1;
      if (Number(row.seq) !== expectedSeq || entry.sequence !== i) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud ledger sequence discontinuity at seq " + String(expectedSeq),
          { tenantId, artifact: "aethel_m185_ledger_entries", seq: expectedSeq }
        );
      }
      if (row.prev_sha256 !== prevHash || entry.prevSha256 !== prevHash) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud ledger hash-chain break at seq " + String(expectedSeq),
          { tenantId, artifact: "aethel_m185_ledger_entries", seq: expectedSeq }
        );
      }
      const { entrySha256, ...entryBody } = entry;
      const computedEntrySha = hashOf(entryBody);
      if (computedEntrySha !== entrySha256 || row.entry_sha256 !== entrySha256) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud ledger entry SHA-256 mismatch at seq " + String(expectedSeq),
          { tenantId, artifact: "aethel_m185_ledger_entries", seq: expectedSeq }
        );
      }
      prevHash = entrySha256;
      verifiedLedger.push(entry);
    }

    if (prevHash !== parsedMeta.ledgerHeadSha256) {
      throw new CloudPersistenceError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Cloud ledger head SHA-256 does not match committed metadata head",
        { tenantId, artifact: "aethel_m185_ledger_entries" }
      );
    }

    const snapRes = await this.executor.query<WorkbenchSnapshotRow>(
      "SELECT tenant_id, workbench_id, epoch, snapshot_sha256, snapshot_json FROM aethel_m185_workbench_snapshots WHERE tenant_id = $1 AND epoch = $2 ORDER BY workbench_id ASC",
      [tenantId, parsedMeta.committedEpoch]
    );

    const snapshotByWb = new Map<string, WorkbenchSnapshotRow>();
    for (const row of snapRes.rows) {
      snapshotByWb.set(row.workbench_id, row);
    }

    const expectedWbIds = Object.keys(parsedMeta.snapshotSeals).sort();
    const verifiedSnapshots: PersistedSnapshotFile[] = [];
    for (const wbId of expectedWbIds) {
      const expectedSeal = parsedMeta.snapshotSeals[wbId];
      const row = snapshotByWb.get(wbId);
      if (!row) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Missing cloud Workbench snapshot row for " + wbId,
          { tenantId, artifact: "aethel_m185_workbench_snapshots", workbenchId: wbId }
        );
      }
      const snapFile = row.snapshot_json;
      if (
        !snapFile ||
        snapFile.schema !== ATOMIC_SNAPSHOT_SCHEMA ||
        snapFile.workbenchId !== wbId
      ) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Invalid cloud snapshot schema for " + wbId,
          { tenantId, artifact: "aethel_m185_workbench_snapshots", workbenchId: wbId }
        );
      }
      const computedSnapSha = hashOf(snapFile.snapshot);
      if (
        computedSnapSha !== snapFile.snapshotSha256 ||
        row.snapshot_sha256 !== snapFile.snapshotSha256 ||
        expectedSeal !== snapFile.snapshotSha256
      ) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud Workbench snapshot SHA-256 seal mismatch for " + wbId,
          { tenantId, artifact: "aethel_m185_workbench_snapshots", workbenchId: wbId }
        );
      }
      verifiedSnapshots.push(snapFile);
    }

    const auditRes = await this.executor.query<ApiAuditEntryRow>(
      "SELECT tenant_id, seq, prev_sha256, entry_sha256, entry_json FROM aethel_m185_api_audit_entries WHERE tenant_id = $1 ORDER BY seq ASC",
      [tenantId]
    );

    const verifiedAudits: ApiAuditEntry[] = [];
    for (const row of auditRes.rows) {
      const entry = row.entry_json;
      const { entrySha256, ...entryBody } = entry;
      if (sha256Canonical(entryBody) !== entrySha256 || row.entry_sha256 !== entrySha256) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud API audit entry SHA-256 mismatch at seq " + String(row.seq),
          { tenantId, artifact: "aethel_m185_api_audit_entries", seq: Number(row.seq) }
        );
      }
      verifiedAudits.push(entry);
    }

    return Object.freeze({
      tenantId,
      exists: true,
      committedEpoch: parsedMeta.committedEpoch,
      metadata: parsedMeta,
      ledgerEntries: Object.freeze(verifiedLedger),
      snapshots: Object.freeze(verifiedSnapshots),
      apiAuditEntries: Object.freeze(verifiedAudits),
    });
  }

  async commitTenantEpoch(input: CommitTenantEpochInput): Promise<CloudCommitResult> {
    const newEpoch = input.metadata.committedEpoch;
    const { metadataSha256, ...metaBody } = input.metadata;
    if (hashOf(metaBody) !== metadataSha256) {
      throw new CloudPersistenceError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Refusing to commit metadata with invalid SHA-256 seal for tenant " + input.tenantId,
        { tenantId: input.tenantId }
      );
    }

    return this.executor.transaction(async (tx) => {
      const existingRes = await tx.query<TenantMetadataRow>(
        "SELECT tenant_id, committed_epoch, ledger_head_sha256, metadata_json, metadata_sha256, updated_at FROM aethel_m185_tenant_metadata WHERE tenant_id = $1 FOR UPDATE",
        [input.tenantId]
      );

      if (existingRes.rows.length === 0) {
        if (input.expectedEpoch !== 0) {
          throw new CloudPersistenceError(
            "CONCURRENCY_EPOCH_CONFLICT",
            "Expected existing epoch " + String(input.expectedEpoch) + " but tenant metadata row does not exist.",
            { tenantId: input.tenantId, expectedEpoch: input.expectedEpoch, actualEpoch: 0 }
          );
        }
        await tx.query(
          "INSERT INTO aethel_m185_tenant_metadata (tenant_id, committed_epoch, ledger_head_sha256, metadata_json, metadata_sha256, updated_at) VALUES ($1, $2, $3, $4, $5, $6)",
          [
            input.tenantId,
            newEpoch,
            input.metadata.ledgerHeadSha256,
            JSON.stringify(input.metadata),
            input.metadata.metadataSha256,
            input.committedAtIso,
          ]
        );
      } else {
        const currentEpoch = Number(existingRes.rows[0].committed_epoch);
        if (currentEpoch !== input.expectedEpoch) {
          throw new CloudPersistenceError(
            "CONCURRENCY_EPOCH_CONFLICT",
            "Optimistic epoch fence rejected stale commit for tenant " +
              input.tenantId +
              " (expected epoch " +
              String(input.expectedEpoch) +
              ", current cloud epoch " +
              String(currentEpoch) +
              ").",
            {
              tenantId: input.tenantId,
              expectedEpoch: input.expectedEpoch,
              actualEpoch: currentEpoch,
            }
          );
        }
        const updateRes = await tx.query(
          "UPDATE aethel_m185_tenant_metadata SET committed_epoch = $3, ledger_head_sha256 = $4, metadata_json = $5, metadata_sha256 = $6, updated_at = $7 WHERE tenant_id = $1 AND committed_epoch = $2",
          [
            input.tenantId,
            input.expectedEpoch,
            newEpoch,
            input.metadata.ledgerHeadSha256,
            JSON.stringify(input.metadata),
            input.metadata.metadataSha256,
            input.committedAtIso,
          ]
        );
        if (updateRes.rowCount !== 1) {
          throw new CloudPersistenceError(
            "CONCURRENCY_EPOCH_CONFLICT",
            "Optimistic epoch UPDATE affected 0 rows for tenant " + input.tenantId,
            { tenantId: input.tenantId, expectedEpoch: input.expectedEpoch }
          );
        }
      }

      let ledgerEntriesWritten = 0;
      for (const entry of input.ledgerEntries) {
        if (entry.sequence < input.previousLedgerLength) continue;
        const ins = await tx.query(
          "INSERT INTO aethel_m185_ledger_entries (tenant_id, seq, epoch, prev_sha256, entry_sha256, entry_json) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id, seq) DO NOTHING",
          [
            input.tenantId,
            entry.sequence + 1,
            newEpoch,
            entry.prevSha256,
            entry.entrySha256,
            JSON.stringify(entry),
          ]
        );
        ledgerEntriesWritten += ins.rowCount;
      }

      let snapshotsWritten = 0;
      for (const snap of input.snapshots) {
        const ins = await tx.query(
          "INSERT INTO aethel_m185_workbench_snapshots (tenant_id, workbench_id, epoch, snapshot_sha256, snapshot_json) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, workbench_id, epoch) DO UPDATE SET snapshot_sha256 = EXCLUDED.snapshot_sha256, snapshot_json = EXCLUDED.snapshot_json",
          [
            input.tenantId,
            snap.workbenchId,
            newEpoch,
            snap.snapshotSha256,
            JSON.stringify(snap),
          ]
        );
        snapshotsWritten += ins.rowCount;
      }

      let apiAuditEntriesWritten = 0;
      for (const audit of input.apiAuditEntries) {
        if (audit.sequence <= input.previousApiAuditLength) continue;
        const ins = await tx.query(
          "INSERT INTO aethel_m185_api_audit_entries (tenant_id, seq, prev_sha256, entry_sha256, entry_json) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, seq) DO NOTHING",
          [
            input.tenantId,
            audit.sequence,
            audit.prevSha256,
            audit.entrySha256,
            JSON.stringify(audit),
          ]
        );
        apiAuditEntriesWritten += ins.rowCount;
      }

      return Object.freeze({
        tenantId: input.tenantId,
        previousEpoch: input.expectedEpoch,
        committedEpoch: newEpoch,
        ledgerEntriesWritten,
        snapshotsWritten,
        apiAuditEntriesWritten,
        ledgerHeadSha256: input.metadata.ledgerHeadSha256,
        metadataSha256: input.metadata.metadataSha256,
      });
    });
  }

  async listRevokedTokens(): Promise<readonly RevokedTokenRow[]> {
    const res = await this.executor.query<RevokedTokenRow>(
      "SELECT token_id, tenant_id, revoked_by, reason, revoked_at, revocation_sha256 FROM aethel_m185_revoked_tokens ORDER BY token_id ASC"
    );
    for (const row of res.rows) {
      const expected = computeRevocationSha256({
        tokenId: row.token_id,
        tenantId: row.tenant_id,
        revokedBy: row.revoked_by,
        reason: row.reason,
        revokedAt: row.revoked_at,
      });
      if (expected !== row.revocation_sha256) {
        throw new CloudPersistenceError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Cloud revoked token row SHA-256 mismatch for token " + row.token_id,
          { tokenId: row.token_id, artifact: "aethel_m185_revoked_tokens" }
        );
      }
    }
    return Object.freeze([...res.rows]);
  }

  async persistRevokedToken(input: {
    readonly tokenId: string;
    readonly tenantId: string;
    readonly revokedBy: string;
    readonly reason: string;
    readonly revokedAtIso: string;
  }): Promise<RevokedTokenRow> {
    const revocationSha256 = computeRevocationSha256({
      tokenId: input.tokenId,
      tenantId: input.tenantId,
      revokedBy: input.revokedBy,
      reason: input.reason,
      revokedAt: input.revokedAtIso,
    });
    await this.executor.query(
      "INSERT INTO aethel_m185_revoked_tokens (token_id, tenant_id, revoked_by, reason, revoked_at, revocation_sha256) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (token_id) DO NOTHING",
      [
        input.tokenId,
        input.tenantId,
        input.revokedBy,
        input.reason,
        input.revokedAtIso,
        revocationSha256,
      ]
    );
    return Object.freeze({
      token_id: input.tokenId,
      tenant_id: input.tenantId,
      revoked_by: input.revokedBy,
      reason: input.reason,
      revoked_at: input.revokedAtIso,
      revocation_sha256: revocationSha256,
    });
  }
}
