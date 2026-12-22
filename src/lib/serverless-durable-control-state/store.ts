/**
 * M204 - ServerlessDurableControlStore & InMemoryNeonTableSqlEmulator
 * Contract: aethel.serverless-durable-control-state/1
 *
 * Persists Workspace A's Predictive Control Engine priors across independent
 * HTTP requests and Vercel serverless cold starts on Neon Postgres via the M185
 * SqlQueryExecutor contract.
 *
 * Key guarantees:
 *  - Concurrency-safe, idempotent automatic schema bootstrap (ensureSchema)
 *    using an in-process single-flight promise, PostgreSQL transaction advisory
 *    lock (pg_advisory_xact_lock), CREATE TABLE/INDEX IF NOT EXISTS, and safe
 *    23505 pg_type race handling for parallel Vercel cold starts.
 *  - Primary target: aethel_m204_control_prior_state (NEON_M204_DEDICATED_TABLE).
 *  - Optional fallback target: already-applied aethel_m185_workspace_a_module_stores
 *    (NEON_EXISTING_TABLE) when explicitly configured.
 *  - Deterministic offline/CI backend: InMemoryNeonTableSqlEmulator modeling
 *    both tables, advisory locks, transactions, optimistic sequence fencing,
 *    and 1-byte tamper injection so independent runtime instances share zero
 *    in-process JS memory.
 */
import type { SqlQueryExecutor, SqlQueryResult } from "../cloud-persistence-neon";
import {
  DEFAULT_WORKSPACE_ID,
  EXISTING_NEON_FALLBACK_MODULE_KIND,
  EXISTING_NEON_FALLBACK_TABLE,
  M204_DEDICATED_TABLE,
  PRIOR_STATE_GENESIS_DIGEST,
  SERVERLESS_DURABLE_CONTROL_CONTRACT,
  SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA,
  ServerlessDurableControlError,
  canonicalSha256,
  round3,
  type PersistedControlPriorPayload,
  type PersistedControlPriorRecord,
  type SchemaBootstrapStatus,
  type StorageMode,
  type StorageTableName,
  type VercelRuntimeMetadata,
} from "./contract";

export const M204_ADVISORY_LOCK_KEY = 204001987;

export const M204_CREATE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS aethel_m204_control_prior_state (
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL DEFAULT 'workspace-a-compute-silicon',
  sequence_number BIGINT NOT NULL CHECK (sequence_number >= 0),
  prev_state_digest TEXT NOT NULL,
  state_digest TEXT NOT NULL,
  instance_id TEXT NOT NULL,
  vercel_region TEXT NOT NULL,
  vercel_deployment_id TEXT NOT NULL,
  vercel_env TEXT NOT NULL,
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, workspace_id)
)`;

export const M204_CREATE_INDEX_SQL = `CREATE INDEX IF NOT EXISTS idx_aethel_m204_control_prior_state_tenant_seq
  ON aethel_m204_control_prior_state (tenant_id, sequence_number DESC)`;

export interface LoadedTenantControlState {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly exists: boolean;
  readonly sequenceNumber: number;
  readonly stateDigest: string;
  readonly previousInstanceId: string | null;
  readonly previousVercelRegion: string | null;
  readonly record: PersistedControlPriorRecord | null;
  readonly storageMode: StorageMode;
  readonly storageTableName: StorageTableName;
  readonly schemaBootstrap: SchemaBootstrapStatus;
  readonly reloadOverheadMs: number;
}

export interface PersistControlStateInput {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly expectedSequence: number;
  readonly record: PersistedControlPriorRecord;
  readonly runtime: VercelRuntimeMetadata;
}

export interface PersistControlStateResult {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly sequenceNumber: number;
  readonly stateDigest: string;
  readonly storageMode: StorageMode;
  readonly storageTableName: StorageTableName;
  readonly schemaBootstrap: SchemaBootstrapStatus;
}

interface DedicatedTableRow extends Record<string, unknown> {
  tenant_id: string;
  workspace_id: string;
  sequence_number: number | string;
  prev_state_digest: string;
  state_digest: string;
  instance_id: string;
  vercel_region: string;
  vercel_deployment_id: string;
  vercel_env: string;
  state_json: unknown;
  updated_at: string | Date;
}

interface ExistingModuleStoreRow extends Record<string, unknown> {
  tenant_id: string;
  workspace_id: string;
  module_kind: string;
  committed_epoch: number | string;
  store_sha256: string;
  store_json: unknown;
  updated_at: string | Date;
}

function parseJsonColumn(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw new ServerlessDurableControlError(
        "STATE_TAMPER_DETECTED",
        "Persisted control state JSON column could not be parsed.",
        409
      );
    }
  }
  return value;
}

function toSafeNonNegInt(value: number | string, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted integer column is invalid for " + label,
      409
    );
  }
  return n;
}

function isPgTypeDuplicateRace(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const rec = err as { code?: unknown; constraint?: unknown; message?: unknown };
  if (rec.code === "23505") {
    const constraint = typeof rec.constraint === "string" ? rec.constraint : "";
    const message = typeof rec.message === "string" ? rec.message : "";
    if (
      constraint.includes("pg_type_typname_nsp_index") ||
      message.includes("pg_type_typname_nsp_index") ||
      message.includes("aethel_m204_control_prior_state")
    ) {
      return true;
    }
  }
  return false;
}

function verifyLoadedPayloadIntegrity(
  rawJson: unknown,
  columnDigest: string,
  columnSequence: number,
  expectedTenantId: string,
  expectedWorkspaceId: string
): PersistedControlPriorRecord {
  const parsed = parseJsonColumn(rawJson);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted control state payload is not an object.",
      409
    );
  }
  const payload = parsed as PersistedControlPriorPayload;
  if (
    payload.schema !== SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA ||
    payload.contract !== SERVERLESS_DURABLE_CONTROL_CONTRACT ||
    payload.tenantId !== expectedTenantId ||
    payload.workspaceId !== expectedWorkspaceId
  ) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted control state metadata does not match tenant/workspace scope.",
      409,
      { expectedTenantId, expectedWorkspaceId }
    );
  }
  if (payload.sequenceNumber !== columnSequence) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted sequence number column disagrees with JSON payload.",
      409,
      { columnSequence, payloadSequence: payload.sequenceNumber }
    );
  }
  const recomputedDigest = canonicalSha256(payload);
  if (recomputedDigest !== columnDigest) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted control state digest mismatch (1-byte tamper detected fail-closed).",
      409,
      { expectedDigest: columnDigest, recomputedDigest }
    );
  }
  if (!Array.isArray(payload.chainHistory) || payload.chainHistory.length !== payload.sequenceNumber - 1) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted control state chain history length disagrees with sequenceNumber.",
      409
    );
  }
  let expectedPrev = PRIOR_STATE_GENESIS_DIGEST as string;
  for (let i = 0; i < payload.chainHistory.length; i += 1) {
    const link = payload.chainHistory[i];
    if (link.sequenceNumber !== i + 1 || link.prevStateDigest !== expectedPrev) {
      throw new ServerlessDurableControlError(
        "STATE_TAMPER_DETECTED",
        "Persisted control state hash chain continuity check failed at seq " + String(i + 1),
        409
      );
    }
    expectedPrev = link.stateDigest;
  }
  if (payload.prevStateDigest !== expectedPrev) {
    throw new ServerlessDurableControlError(
      "STATE_TAMPER_DETECTED",
      "Persisted control state prevStateDigest disagrees with chain history head.",
      409
    );
  }
  return { payload, stateDigest: recomputedDigest };
}

export interface ServerlessDurableControlStoreOptions {
  readonly targetMode?: StorageMode;
}

export class ServerlessDurableControlStore {
  readonly executor: SqlQueryExecutor;
  readonly storageMode: StorageMode;
  readonly storageTableName: StorageTableName;
  private schemaBootstrapPromise: Promise<SchemaBootstrapStatus> | null = null;
  private cachedBootstrapStatus: SchemaBootstrapStatus | null = null;

  constructor(
    executor: SqlQueryExecutor,
    options: ServerlessDurableControlStoreOptions = {}
  ) {
    this.executor = executor;
    if (options.targetMode) {
      this.storageMode = options.targetMode;
    } else if (executor.backendKind === "neon-postgres") {
      this.storageMode = "NEON_M204_DEDICATED_TABLE";
    } else {
      this.storageMode = "MEMORY_SQL_EMULATOR";
    }
    this.storageTableName =
      this.storageMode === "NEON_EXISTING_TABLE"
        ? EXISTING_NEON_FALLBACK_TABLE
        : M204_DEDICATED_TABLE;
  }

  /**
   * Idempotent, concurrency-safe automatic schema bootstrap.
   * Uses an in-process single-flight promise plus a PostgreSQL transaction
   * advisory lock (pg_advisory_xact_lock) and CREATE TABLE/INDEX IF NOT EXISTS
   * so parallel Vercel cold starts never collide on DDL creation.
   */
  async ensureSchema(): Promise<SchemaBootstrapStatus> {
    if (this.cachedBootstrapStatus) {
      return this.cachedBootstrapStatus;
    }
    if (this.schemaBootstrapPromise) {
      return this.schemaBootstrapPromise;
    }
    this.schemaBootstrapPromise = this.runBootstrapOnce();
    try {
      const status = await this.schemaBootstrapPromise;
      this.cachedBootstrapStatus = status;
      return status;
    } catch (err) {
      this.schemaBootstrapPromise = null;
      throw err;
    }
  }

  private async runBootstrapOnce(): Promise<SchemaBootstrapStatus> {
    const startMs = performance.now();
    if (this.storageMode === "NEON_EXISTING_TABLE") {
      const latencyMs = round3(Math.max(performance.now() - startMs, 0.001));
      return {
        autoApplied: false,
        idempotent: true,
        ddlTable: EXISTING_NEON_FALLBACK_TABLE,
        bootstrapLatencyMs: latencyMs,
        concurrentSafe: true,
      };
    }

    const executeDdl = async (): Promise<void> => {
      await this.executor.transaction(async (tx) => {
        await tx.query("SELECT pg_advisory_xact_lock($1)", [M204_ADVISORY_LOCK_KEY]);
        await tx.query(M204_CREATE_TABLE_SQL);
        await tx.query(M204_CREATE_INDEX_SQL);
      });
    };

    try {
      await executeDdl();
    } catch (err) {
      if (isPgTypeDuplicateRace(err)) {
        // Concurrent cold-start DDL race: retry once idempotently
        await executeDdl();
      } else {
        throw err;
      }
    }

    const latencyMs = round3(Math.max(performance.now() - startMs, 0.001));
    return {
      autoApplied: true,
      idempotent: true,
      ddlTable: M204_DEDICATED_TABLE,
      bootstrapLatencyMs: latencyMs,
      concurrentSafe: true,
    };
  }

  async loadTenantState(
    tenantId: string,
    workspaceId: string = DEFAULT_WORKSPACE_ID
  ): Promise<LoadedTenantControlState> {
    const reloadStartMs = performance.now();
    const schemaBootstrap = await this.ensureSchema();

    if (this.storageMode === "NEON_EXISTING_TABLE") {
      const res = await this.executor.query<ExistingModuleStoreRow>(
        `SELECT tenant_id, workspace_id, module_kind, committed_epoch, store_sha256, store_json, updated_at
           FROM aethel_m185_workspace_a_module_stores
          WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3`,
        [tenantId, workspaceId, EXISTING_NEON_FALLBACK_MODULE_KIND]
      );
      const reloadOverheadMs = round3(Math.max(performance.now() - reloadStartMs, 0.001));
      if (res.rows.length === 0) {
        return {
          tenantId,
          workspaceId,
          exists: false,
          sequenceNumber: 0,
          stateDigest: PRIOR_STATE_GENESIS_DIGEST,
          previousInstanceId: null,
          previousVercelRegion: null,
          record: null,
          storageMode: this.storageMode,
          storageTableName: this.storageTableName,
          schemaBootstrap,
          reloadOverheadMs,
        };
      }
      const row = res.rows[0];
      const seq = toSafeNonNegInt(row.committed_epoch, "committed_epoch");
      const record = verifyLoadedPayloadIntegrity(
        row.store_json,
        String(row.store_sha256),
        seq,
        tenantId,
        workspaceId
      );
      return {
        tenantId,
        workspaceId,
        exists: true,
        sequenceNumber: seq,
        stateDigest: record.stateDigest,
        previousInstanceId: record.payload.lastInstanceId,
        previousVercelRegion: record.payload.lastVercelRegion,
        record,
        storageMode: this.storageMode,
        storageTableName: this.storageTableName,
        schemaBootstrap,
        reloadOverheadMs,
      };
    }

    const res = await this.executor.query<DedicatedTableRow>(
      `SELECT tenant_id, workspace_id, sequence_number, prev_state_digest, state_digest,
              instance_id, vercel_region, vercel_deployment_id, vercel_env, state_json, updated_at
         FROM aethel_m204_control_prior_state
        WHERE tenant_id = $1 AND workspace_id = $2`,
      [tenantId, workspaceId]
    );
    const reloadOverheadMs = round3(Math.max(performance.now() - reloadStartMs, 0.001));
    if (res.rows.length === 0) {
      return {
        tenantId,
        workspaceId,
        exists: false,
        sequenceNumber: 0,
        stateDigest: PRIOR_STATE_GENESIS_DIGEST,
        previousInstanceId: null,
        previousVercelRegion: null,
        record: null,
        storageMode: this.storageMode,
        storageTableName: this.storageTableName,
        schemaBootstrap,
        reloadOverheadMs,
      };
    }
    const row = res.rows[0];
    const seq = toSafeNonNegInt(row.sequence_number, "sequence_number");
    const record = verifyLoadedPayloadIntegrity(
      row.state_json,
      String(row.state_digest),
      seq,
      tenantId,
      workspaceId
    );
    return {
      tenantId,
      workspaceId,
      exists: true,
      sequenceNumber: seq,
      stateDigest: record.stateDigest,
      previousInstanceId: String(row.instance_id),
      previousVercelRegion: String(row.vercel_region),
      record,
      storageMode: this.storageMode,
      storageTableName: this.storageTableName,
      schemaBootstrap,
      reloadOverheadMs,
    };
  }

  async persistControlState(
    input: PersistControlStateInput
  ): Promise<PersistControlStateResult> {
    const schemaBootstrap = await this.ensureSchema();
    const { tenantId, workspaceId, expectedSequence, record, runtime } = input;
    const nextSequence = record.payload.sequenceNumber;
    const serializedJson = JSON.stringify(record.payload);

    await this.executor.transaction(async (tx) => {
      if (this.storageMode === "NEON_EXISTING_TABLE") {
        const current = await tx.query<{ committed_epoch: number | string }>(
          `SELECT committed_epoch
             FROM aethel_m185_workspace_a_module_stores
            WHERE tenant_id = $1 AND workspace_id = $2 AND module_kind = $3
            FOR UPDATE`,
          [tenantId, workspaceId, EXISTING_NEON_FALLBACK_MODULE_KIND]
        );
        const currentSeq =
          current.rows.length > 0
            ? toSafeNonNegInt(current.rows[0].committed_epoch, "committed_epoch")
            : 0;
        if (currentSeq !== expectedSequence) {
          throw new ServerlessDurableControlError(
            "OPTIMISTIC_SEQUENCE_CONFLICT",
            "Concurrent serverless write detected: expected sequence " +
              String(expectedSequence) +
              " but persisted sequence is " +
              String(currentSeq) +
              ".",
            409,
            { tenantId, workspaceId, expectedSequence, persistedSequence: currentSeq }
          );
        }
        await tx.query(
          `INSERT INTO aethel_m185_workspace_a_module_stores
             (tenant_id, workspace_id, module_kind, committed_epoch, store_sha256, store_json, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
           ON CONFLICT (tenant_id, workspace_id, module_kind)
           DO UPDATE SET
             committed_epoch = EXCLUDED.committed_epoch,
             store_sha256 = EXCLUDED.store_sha256,
             store_json = EXCLUDED.store_json,
             updated_at = NOW()`,
          [
            tenantId,
            workspaceId,
            EXISTING_NEON_FALLBACK_MODULE_KIND,
            nextSequence,
            record.stateDigest,
            serializedJson,
          ]
        );
        return;
      }

      const current = await tx.query<{ sequence_number: number | string }>(
        `SELECT sequence_number
           FROM aethel_m204_control_prior_state
          WHERE tenant_id = $1 AND workspace_id = $2
          FOR UPDATE`,
        [tenantId, workspaceId]
      );
      const currentSeq =
        current.rows.length > 0
          ? toSafeNonNegInt(current.rows[0].sequence_number, "sequence_number")
          : 0;
      if (currentSeq !== expectedSequence) {
        throw new ServerlessDurableControlError(
          "OPTIMISTIC_SEQUENCE_CONFLICT",
          "Concurrent serverless write detected: expected sequence " +
            String(expectedSequence) +
            " but persisted sequence is " +
            String(currentSeq) +
            ".",
          409,
          { tenantId, workspaceId, expectedSequence, persistedSequence: currentSeq }
        );
      }
      await tx.query(
        `INSERT INTO aethel_m204_control_prior_state
           (tenant_id, workspace_id, sequence_number, prev_state_digest, state_digest,
            instance_id, vercel_region, vercel_deployment_id, vercel_env, state_json, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, NOW())
         ON CONFLICT (tenant_id, workspace_id)
         DO UPDATE SET
           sequence_number = EXCLUDED.sequence_number,
           prev_state_digest = EXCLUDED.prev_state_digest,
           state_digest = EXCLUDED.state_digest,
           instance_id = EXCLUDED.instance_id,
           vercel_region = EXCLUDED.vercel_region,
           vercel_deployment_id = EXCLUDED.vercel_deployment_id,
           vercel_env = EXCLUDED.vercel_env,
           state_json = EXCLUDED.state_json,
           updated_at = NOW()`,
        [
          tenantId,
          workspaceId,
          nextSequence,
          record.payload.prevStateDigest,
          record.stateDigest,
          runtime.instanceId,
          runtime.vercelRegion,
          runtime.vercelDeploymentId,
          runtime.vercelEnv,
          serializedJson,
        ]
      );
    });

    return {
      tenantId,
      workspaceId,
      sequenceNumber: nextSequence,
      stateDigest: record.stateDigest,
      storageMode: this.storageMode,
      storageTableName: this.storageTableName,
      schemaBootstrap,
    };
  }
}

/**
 * Deterministic SQL emulator implementing the exact M185 SqlQueryExecutor
 * interface for offline CI verification across independent serverless instances
 * sharing zero JS memory outside the SQL backend.
 */
export class InMemoryNeonTableSqlEmulator implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private dedicatedTableCreated = false;
  private dedicatedIndexCreated = false;
  private advisoryLockAcquisitions = 0;
  private dedicatedRows = new Map<string, DedicatedTableRow>();
  private existingModuleRows = new Map<string, ExistingModuleStoreRow>();

  isDedicatedTableBootstrapped(): boolean {
    return this.dedicatedTableCreated && this.dedicatedIndexCreated;
  }

  getAdvisoryLockAcquisitions(): number {
    return this.advisoryLockAcquisitions;
  }

  tamperDedicatedRowJson(tenantId: string, workspaceId: string = DEFAULT_WORKSPACE_ID): boolean {
    const key = tenantId + "::" + workspaceId;
    const row = this.dedicatedRows.get(key);
    if (!row) return false;
    const serialized =
      typeof row.state_json === "string" ? row.state_json : JSON.stringify(row.state_json);
    const mutated = serialized.replace(
      '"verticalId":"COMPUTE_SILICON"',
      '"verticalId":"COMPUTE_SILICOM"'
    );
    this.dedicatedRows.set(key, {
      ...row,
      state_json: mutated === serialized ? serialized + " " : mutated,
    });
    return true;
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = []
  ): Promise<SqlQueryResult<Row>> {
    const normalized = sql.replace(/\s+/g, " ").trim();

    if (normalized.startsWith("SELECT pg_advisory_xact_lock")) {
      this.advisoryLockAcquisitions += 1;
      return { rows: [{ pg_advisory_xact_lock: "" } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("CREATE TABLE IF NOT EXISTS aethel_m204_control_prior_state")) {
      this.dedicatedTableCreated = true;
      return { rows: [], rowCount: 0 };
    }

    if (normalized.startsWith("CREATE INDEX IF NOT EXISTS idx_aethel_m204_control_prior_state")) {
      this.dedicatedIndexCreated = true;
      return { rows: [], rowCount: 0 };
    }

    if (normalized.includes("FROM aethel_m204_control_prior_state")) {
      if (!this.dedicatedTableCreated) {
        throw new Error('relation "aethel_m204_control_prior_state" does not exist');
      }
      const tenantId = String(params[0] ?? "");
      const workspaceId = String(params[1] ?? "");
      const row = this.dedicatedRows.get(tenantId + "::" + workspaceId);
      if (!row) return { rows: [], rowCount: 0 };
      return { rows: [{ ...row } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO aethel_m204_control_prior_state")) {
      if (!this.dedicatedTableCreated) {
        throw new Error('relation "aethel_m204_control_prior_state" does not exist');
      }
      const tenantId = String(params[0] ?? "");
      const workspaceId = String(params[1] ?? "");
      const row: DedicatedTableRow = {
        tenant_id: tenantId,
        workspace_id: workspaceId,
        sequence_number: Number(params[2] ?? 0),
        prev_state_digest: String(params[3] ?? ""),
        state_digest: String(params[4] ?? ""),
        instance_id: String(params[5] ?? ""),
        vercel_region: String(params[6] ?? ""),
        vercel_deployment_id: String(params[7] ?? ""),
        vercel_env: String(params[8] ?? ""),
        state_json: String(params[9] ?? "{}"),
        updated_at: new Date().toISOString(),
      };
      this.dedicatedRows.set(tenantId + "::" + workspaceId, row);
      return { rows: [], rowCount: 1 };
    }

    if (normalized.includes("FROM aethel_m185_workspace_a_module_stores")) {
      const tenantId = String(params[0] ?? "");
      const workspaceId = String(params[1] ?? "");
      const moduleKind = String(params[2] ?? "");
      const row = this.existingModuleRows.get(tenantId + "::" + workspaceId + "::" + moduleKind);
      if (!row) return { rows: [], rowCount: 0 };
      return { rows: [{ ...row } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO aethel_m185_workspace_a_module_stores")) {
      const tenantId = String(params[0] ?? "");
      const workspaceId = String(params[1] ?? "");
      const moduleKind = String(params[2] ?? "");
      const row: ExistingModuleStoreRow = {
        tenant_id: tenantId,
        workspace_id: workspaceId,
        module_kind: moduleKind,
        committed_epoch: Number(params[3] ?? 0),
        store_sha256: String(params[4] ?? ""),
        store_json: String(params[5] ?? "{}"),
        updated_at: new Date().toISOString(),
      };
      this.existingModuleRows.set(tenantId + "::" + workspaceId + "::" + moduleKind, row);
      return { rows: [], rowCount: 1 };
    }

    throw new Error("Unsupported SQL query in InMemoryNeonTableSqlEmulator: " + normalized);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const dedicatedSnapshot = new Map(this.dedicatedRows);
    const existingSnapshot = new Map(this.existingModuleRows);
    const tableSnap = this.dedicatedTableCreated;
    const indexSnap = this.dedicatedIndexCreated;
    try {
      return await fn(this);
    } catch (err) {
      this.dedicatedRows = dedicatedSnapshot;
      this.existingModuleRows = existingSnapshot;
      this.dedicatedTableCreated = tableSnap;
      this.dedicatedIndexCreated = indexSnap;
      throw err;
    }
  }
}
