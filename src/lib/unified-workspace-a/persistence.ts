/**
 * P0 shared Workspace A persistence on the M185 SqlQueryExecutor contract.
 *
 * Authoritative store:
 *   - NeonPostgresExecutor when DATABASE_URL is configured
 *   - DiskBackedTransactionalSqlExecutor for deterministic offline CI / process restart
 *
 * Production/shared mode never defaults to an isolated OS temp directory.
 */
import fs from "node:fs";
import path from "node:path";
import {
  CloudPersistenceError,
  DiskBackedTransactionalSqlExecutor,
  InMemoryTransactionalSqlExecutor,
  NeonPostgresExecutor,
  type SqlQueryExecutor,
} from "../cloud-persistence-neon";
import { loadM185MigrationSql } from "../cloud-persistence-neon/sql-schema";
import {
  loadP0WorkspaceAMigrationSql,
  splitSqlStatements,
} from "../cloud-persistence-neon/workspace-a-schema";
import {
  CANONICAL_WORKSPACE_ID,
  UNIFIED_EVENT_GENESIS,
  UnifiedWorkspaceAError,
  hashOf,
  sealCanonicalIdentity,
  sealUnifiedEvent,
  verifyCanonicalIdentity,
  verifyUnifiedEventChain,
  type CanonicalIdentityKind,
  type CanonicalIdentityRecord,
  type CanonicalSourceModule,
  type UnifiedEventKind,
  type UnifiedEventRecord,
  type WorkspaceAEventLedgerRow,
  type WorkspaceAIdentityRow,
  type WorkspaceAModuleKind,
  type WorkspaceAModuleStoreRow,
} from "./contract";

export interface ResolvedWorkspaceASql {
  readonly executor: SqlQueryExecutor;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly sharedMode: "neon" | "disk-offline" | "injected";
}

const GLOBAL_SQL_KEY = Symbol.for("aethel.unified-workspace-a.sql");

interface GlobalSqlHolder {
  executor: SqlQueryExecutor | null;
  resolved: ResolvedWorkspaceASql | null;
}

function globalSqlHolder(): GlobalSqlHolder {
  const g = globalThis as unknown as Record<symbol, GlobalSqlHolder | undefined>;
  if (!g[GLOBAL_SQL_KEY]) {
    g[GLOBAL_SQL_KEY] = { executor: null, resolved: null };
  }
  return g[GLOBAL_SQL_KEY] as GlobalSqlHolder;
}

export function defaultOfflineWorkspaceAStoreDir(): string {
  const configured = process.env.AETHEL_WORKSPACE_A_STORE_DIR?.trim();
  if (configured) return configured;
  return path.join(process.cwd(), ".aethel", "workspace-a");
}

export function resolveWorkspaceASqlExecutor(
  injected?: SqlQueryExecutor
): ResolvedWorkspaceASql {
  if (injected) {
    return { executor: injected, backendKind: injected.backendKind, sharedMode: "injected" };
  }
  const holder = globalSqlHolder();
  if (holder.resolved) return holder.resolved;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const executor = new NeonPostgresExecutor(databaseUrl);
    holder.resolved = { executor, backendKind: "neon-postgres", sharedMode: "neon" };
    holder.executor = executor;
    return holder.resolved;
  }

  if (process.env.VERCEL) {
    throw new UnifiedWorkspaceAError(
      "DATABASE_NOT_CONFIGURED",
      "DATABASE_URL is required in production/shared mode; isolated temp-dir stores are refused.",
      503
    );
  }

  const snapshotPath = path.join(defaultOfflineWorkspaceAStoreDir(), "m185-sql-snapshot.json");
  const executor = new DiskBackedTransactionalSqlExecutor(snapshotPath);
  holder.resolved = {
    executor,
    backendKind: "in-memory-transactional-sql",
    sharedMode: "disk-offline",
  };
  holder.executor = executor;
  return holder.resolved;
}

export function resetWorkspaceASqlExecutorForTests(): void {
  const holder = globalSqlHolder();
  holder.executor = null;
  holder.resolved = null;
}

export async function applyWorkspaceASchemaForIntegration(
  executor: SqlQueryExecutor,
  repoRoot: string = process.cwd()
): Promise<void> {
  if (executor.backendKind !== "neon-postgres") return;
  const statements = [
    ...splitSqlStatements(loadM185MigrationSql(repoRoot).sql),
    ...splitSqlStatements(loadP0WorkspaceAMigrationSql(repoRoot).sql),
  ];
  for (const statement of statements) {
    await executor.query(statement);
  }
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function storeShaOf(storeJson: unknown): string | null {
  const obj = asObject(storeJson);
  if (!obj) return null;
  if (typeof obj.storeSha256 === "string") return obj.storeSha256;
  return hashOf(obj);
}

export class WorkspaceACloudStore {
  readonly executor: SqlQueryExecutor;

  constructor(executor: SqlQueryExecutor) {
    this.executor = executor;
  }

  async loadModuleStore(
    tenantId: string,
    moduleKind: WorkspaceAModuleKind,
    workspaceId: string = CANONICAL_WORKSPACE_ID
  ): Promise<{ readonly epoch: number; readonly storeSha256: string; readonly storeJson: unknown } | null> {
    const res = await this.executor.query<WorkspaceAModuleStoreRow>(
      "SELECT tenant_id, workspace_id, module_kind, committed_epoch, store_sha256, store_json, updated_at FROM aethel_m185_workspace_a_module_stores WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3",
      [tenantId, workspaceId, moduleKind]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const computed = storeShaOf(row.store_json);
    if (!computed || computed !== row.store_sha256) {
      throw new UnifiedWorkspaceAError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Workspace A module store failed SHA-256 integrity verification.",
        503,
        { tenantId, moduleKind }
      );
    }
    return {
      epoch: Number(row.committed_epoch),
      storeSha256: row.store_sha256,
      storeJson: row.store_json,
    };
  }

  async commitModuleStore(input: {
    readonly tenantId: string;
    readonly moduleKind: WorkspaceAModuleKind;
    readonly expectedEpoch: number;
    readonly storeJson: unknown;
    readonly workspaceId?: string;
  }): Promise<number> {
    const workspaceId = input.workspaceId ?? CANONICAL_WORKSPACE_ID;
    const storeSha256 = storeShaOf(input.storeJson);
    if (!storeSha256) {
      throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Module store JSON is not an object.", 503);
    }
    const nextEpoch = input.expectedEpoch + 1;
    const updatedAt = new Date().toISOString();
    const payload = JSON.stringify(input.storeJson);

    return this.executor.transaction(async (tx) => {
      const existing = await tx.query<WorkspaceAModuleStoreRow>(
        "SELECT tenant_id, workspace_id, module_kind, committed_epoch, store_sha256, store_json, updated_at FROM aethel_m185_workspace_a_module_stores WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3",
        [input.tenantId, workspaceId, input.moduleKind]
      );
      if (existing.rows.length === 0) {
        if (input.expectedEpoch !== 0) {
          throw new CloudPersistenceError(
            "CONCURRENCY_EPOCH_CONFLICT",
            "Workspace A module store epoch conflict on initial commit.",
            { tenantId: input.tenantId, moduleKind: input.moduleKind }
          );
        }
        await tx.query(
          "INSERT INTO aethel_m185_workspace_a_module_stores (tenant_id, workspace_id, module_kind, committed_epoch, store_sha256, store_json, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
          [input.tenantId, workspaceId, input.moduleKind, nextEpoch, storeSha256, payload, updatedAt]
        );
        return nextEpoch;
      }
      const currentEpoch = Number(existing.rows[0].committed_epoch);
      if (currentEpoch !== input.expectedEpoch) {
        throw new CloudPersistenceError(
          "CONCURRENCY_EPOCH_CONFLICT",
          "Workspace A module store epoch conflict.",
          { tenantId: input.tenantId, moduleKind: input.moduleKind, expectedEpoch: input.expectedEpoch, currentEpoch }
        );
      }
      const updated = await tx.query(
        "UPDATE aethel_m185_workspace_a_module_stores SET committed_epoch = $5, store_sha256 = $6, store_json = $7, updated_at = $8 WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3 AND committed_epoch = $4",
        [input.tenantId, workspaceId, input.moduleKind, input.expectedEpoch, nextEpoch, storeSha256, payload, updatedAt]
      );
      if (updated.rowCount !== 1) {
        throw new CloudPersistenceError(
          "CONCURRENCY_EPOCH_CONFLICT",
          "Workspace A module store epoch fence rejected the commit.",
          { tenantId: input.tenantId, moduleKind: input.moduleKind }
        );
      }
      return nextEpoch;
    });
  }

  async upsertIdentity(record: CanonicalIdentityRecord): Promise<void> {
    if (!verifyCanonicalIdentity(record)) {
      throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Canonical identity seal mismatch.", 503);
    }
    const updatedAt = new Date().toISOString();
    await this.executor.query(
      "INSERT INTO aethel_m185_workspace_a_identities (tenant_id, workspace_id, identity_kind, identity_id, source_module, canonical_key, record_sha256, record_json, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [
        record.tenantId,
        record.workspaceId,
        record.identityKind,
        record.identityId,
        record.sourceModule,
        record.canonicalKey,
        record.recordSha256,
        JSON.stringify(record),
        updatedAt,
      ]
    );
  }

  async listIdentities(
    tenantId: string,
    workspaceId: string = CANONICAL_WORKSPACE_ID
  ): Promise<readonly CanonicalIdentityRecord[]> {
    const res = await this.executor.query<WorkspaceAIdentityRow>(
      "SELECT tenant_id, workspace_id, identity_kind, identity_id, source_module, canonical_key, record_sha256, record_json, updated_at FROM aethel_m185_workspace_a_identities WHERE tenant_id = $1 AND workspace_id = $2",
      [tenantId, workspaceId]
    );
    const out: CanonicalIdentityRecord[] = [];
    for (const row of res.rows) {
      const parsed = asObject(row.record_json);
      if (!parsed) {
        throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Canonical identity JSON is unreadable.", 503);
      }
      const record = parsed as unknown as CanonicalIdentityRecord;
      if (!verifyCanonicalIdentity(record) || record.recordSha256 !== row.record_sha256) {
        throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Canonical identity seal mismatch.", 503);
      }
      out.push(record);
    }
    return out;
  }

  async listEvents(
    tenantId: string,
    workspaceId: string = CANONICAL_WORKSPACE_ID
  ): Promise<readonly UnifiedEventRecord[]> {
    const res = await this.executor.query<WorkspaceAEventLedgerRow>(
      "SELECT tenant_id, workspace_id, seq, prev_sha256, entry_sha256, entry_json FROM aethel_m185_workspace_a_event_ledger WHERE tenant_id = $1 AND workspace_id = $2 ORDER BY seq ASC",
      [tenantId, workspaceId]
    );
    const entries: UnifiedEventRecord[] = [];
    for (const row of res.rows) {
      const parsed = asObject(row.entry_json);
      if (!parsed) {
        throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Unified event JSON is unreadable.", 503);
      }
      const entry = parsed as unknown as UnifiedEventRecord;
      if (entry.entrySha256 !== row.entry_sha256 || entry.prevSha256 !== row.prev_sha256) {
        throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", "Unified event row digest mismatch.", 503);
      }
      entries.push(entry);
    }
    const chain = verifyUnifiedEventChain(entries);
    if (!chain.ok) {
      throw new UnifiedWorkspaceAError("PERSISTENCE_COMMITTED_TAMPER", chain.reason, 503);
    }
    return entries;
  }

  async appendEvent(input: {
    readonly tenantId: string;
    readonly eventKind: UnifiedEventKind;
    readonly sourceModule: CanonicalSourceModule;
    readonly workbenchId?: string | null;
    readonly opportunityId?: string | null;
    readonly executionRunId?: string | null;
    readonly subjectSha256?: string | null;
    readonly detail: string;
    readonly workspaceId?: string;
  }): Promise<UnifiedEventRecord> {
    const workspaceId = input.workspaceId ?? CANONICAL_WORKSPACE_ID;
    const existing = await this.listEvents(input.tenantId, workspaceId);
    const prev = existing.length > 0 ? existing[existing.length - 1].entrySha256 : UNIFIED_EVENT_GENESIS;
    const sealed = sealUnifiedEvent({
      schema: "aethel.unified-workspace-a-event/1",
      seq: existing.length + 1,
      tenantId: input.tenantId,
      workspaceId: CANONICAL_WORKSPACE_ID,
      eventKind: input.eventKind,
      sourceModule: input.sourceModule,
      workbenchId: input.workbenchId ?? null,
      opportunityId: input.opportunityId ?? null,
      executionRunId: input.executionRunId ?? null,
      subjectSha256: input.subjectSha256 ?? null,
      detail: input.detail,
      recordedAt: new Date().toISOString(),
      prevSha256: prev,
    });
    await this.executor.query(
      "INSERT INTO aethel_m185_workspace_a_event_ledger (tenant_id, workspace_id, seq, prev_sha256, entry_sha256, entry_json) VALUES ($1, $2, $3, $4, $5, $6)",
      [input.tenantId, workspaceId, sealed.seq, sealed.prevSha256, sealed.entrySha256, JSON.stringify(sealed)]
    );
    return sealed;
  }

  async registerIdentity(input: {
    readonly tenantId: string;
    readonly identityKind: CanonicalIdentityKind;
    readonly identityId: string;
    readonly sourceModule: CanonicalSourceModule;
  }): Promise<CanonicalIdentityRecord> {
    const record = sealCanonicalIdentity(input);
    const existing = await this.listIdentities(input.tenantId);
    const found = existing.find(
      (row) => row.identityKind === record.identityKind && row.identityId === record.identityId
    );
    if (found) {
      if (found.canonicalKey !== record.canonicalKey) {
        throw new UnifiedWorkspaceAError(
          "IDENTITY_CONFLICT",
          "Canonical identity key mismatch for " + record.identityId,
          409
        );
      }
      return found;
    }
    await this.upsertIdentity(record);
    await this.appendEvent({
      tenantId: input.tenantId,
      eventKind: "IDENTITY_REGISTERED",
      sourceModule: input.sourceModule,
      workbenchId: input.identityKind === "WORKBENCH" ? input.identityId : null,
      opportunityId: input.identityKind === "OPPORTUNITY" ? input.identityId : null,
      executionRunId: input.identityKind === "EXECUTION_RUN" ? input.identityId : null,
      subjectSha256: record.recordSha256,
      detail: record.canonicalKey,
    });
    return record;
  }
}

export function writeJsonFileAtomic(filePath: string, payload: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = filePath + ".tmp." + String(process.pid);
  fs.writeFileSync(tmpPath, JSON.stringify(payload), "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function readJsonFileIfPresent(filePath: string): unknown | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
}

export { InMemoryTransactionalSqlExecutor };
