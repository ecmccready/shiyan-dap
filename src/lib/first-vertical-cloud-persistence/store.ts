/**
 * M193 - FirstVerticalCloudStore, deterministic in-memory transactional SQL
 * executor, and the local-file <-> cloud bridge for M188-M191
 * (aethel.first-vertical-cloud-persistence/1).
 *
 * The store accepts any M185 SqlQueryExecutor: NeonPostgresExecutor for
 * production Neon Postgres (TLS-validated, fail-closed) or the deterministic
 * FirstVerticalInMemorySqlExecutor below for CI/local verification.
 *
 * The local-file bridge lets the EXISTING, UNTOUCHED M188, M189, M190 and M191
 * services checkpoint their real sealed local store files to cloud persistence
 * on Instance A and hydrate them into a fresh directory on Instance B.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  canonicalJson,
  hashOf,
  verifyAuditChain,
  COORDINATION_STORE_SCHEMA,
  type CoordinationAuditEntry,
  type PersistedCoordinatorState,
} from "../inter-workbench-coordination";
import {
  ONBOARDING_STORE_SCHEMA,
  verifyOnboardingAuditChain,
  verifyStoreFileSeal as verifyOnboardingStoreFileSeal,
  type OnboardingAuditEntry,
  type OnboardingStoreFile,
} from "../external-workbench-onboarding";
import {
  ACQUISITION_STORE_SCHEMA,
  verifyAcquisitionAuditChain,
  verifyStoreFileSeal as verifyAcquisitionStoreFileSeal,
  type AcquisitionAuditEntry,
  type AcquisitionStoreFile,
} from "../acquisition-intelligence";
import {
  PROGRESSION_STORE_SCHEMA,
  verifyProgressionAuditChain,
  verifyStoreFileSeal as verifyProgressionStoreFileSeal,
  type ProgressionAuditEntry,
  type ProgressionStoreFile,
} from "../commercial-progression";
import type { SqlQueryExecutor, SqlQueryResult } from "../cloud-persistence-neon";
import {
  CLOUD_AUDIT_ENTRY_SCHEMA,
  CLOUD_AUDIT_GENESIS_SHA256,
  CLOUD_STATE_ENVELOPE_SCHEMA,
  CloudTamperDetectedError,
  FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
  FIRST_VERTICAL_SUBSYSTEMS,
  FirstVerticalCloudError,
  M193_SQL_SCHEMA_REL_PATH,
  OptimisticFenceConflictError,
  isFirstVerticalSubsystem,
  type CloudAuditAction,
  type CloudAuditEntry,
  type CloudAuditInput,
  type CloudCommitResult,
  type CloudHandoffVerification,
  type CloudSealedEnvelope,
  type FirstVerticalSubsystem,
  type LoadedCloudSealedState,
  type LocalFileSyncResult,
  type SubsystemIntegrityResult,
  type TenantSubsystemSummary,
} from "./contract";

// ---------------------------------------------------------------------------
// Canonical hashing
// ---------------------------------------------------------------------------

export function canonicalSha256(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonColumn(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : String(value ?? "");
}

const TENANT_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const INSTANCE_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function assertTenant(tenantId: string): void {
  if (typeof tenantId !== "string" || !TENANT_RE.test(tenantId)) {
    throw new FirstVerticalCloudError("INVALID_INPUT", "tenantId is missing or malformed.");
  }
}

function assertInstance(instanceId: string): void {
  if (typeof instanceId !== "string" || !INSTANCE_RE.test(instanceId)) {
    throw new FirstVerticalCloudError("INVALID_INPUT", "instanceId is missing or malformed.");
  }
}

function assertSubsystem(subsystem: unknown): asserts subsystem is FirstVerticalSubsystem {
  if (!isFirstVerticalSubsystem(subsystem)) {
    throw new FirstVerticalCloudError("INVALID_SUBSYSTEM", "Unknown first-vertical subsystem: " + String(subsystem));
  }
}

// ---------------------------------------------------------------------------
// Deterministic transactional in-memory SQL executor (CI / local harness)
// ---------------------------------------------------------------------------

interface MemStateRow {
  tenant_id: string;
  subsystem: string;
  epoch: number;
  state_json: unknown;
  state_sha256: string;
  prev_audit_sha256: string;
  audit_entry_count: number;
  source_store_sha256: string;
  source_audit_head_sha256: string;
  source_audit_entry_count: number;
  updated_by_instance: string;
  updated_at: string;
}

interface MemAuditRow {
  tenant_id: string;
  subsystem: string;
  seq: number;
  epoch: number;
  prev_sha256: string;
  entry_sha256: string;
  entry_json: unknown;
  instance_id: string;
  recorded_at: string;
}

interface MemDb {
  schemaBootstrapped: boolean;
  states: Map<string, MemStateRow>;
  audit: Map<string, MemAuditRow>;
}

function cloneDb(db: MemDb): MemDb {
  return {
    schemaBootstrapped: db.schemaBootstrapped,
    states: new Map(Array.from(db.states.entries()).map(([k, v]) => [k, structuredClone(v)])),
    audit: new Map(Array.from(db.audit.entries()).map(([k, v]) => [k, structuredClone(v)])),
  };
}

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

/**
 * Deterministic in-memory executor implementing the exact M185 SqlQueryExecutor
 * contract for the M193 tables only: parameterized queries, transactional
 * isolation with rollback on error, primary-key uniqueness, and tamper
 * injection helpers for verification.
 */
export class FirstVerticalInMemorySqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private db: MemDb = { schemaBootstrapped: false, states: new Map(), audit: new Map() };
  private committedTransactions = 0;
  private rolledBackTransactions = 0;
  private bootstrapRuns = 0;

  getTransactionStats(): { readonly committedTransactions: number; readonly rolledBackTransactions: number } {
    return { committedTransactions: this.committedTransactions, rolledBackTransactions: this.rolledBackTransactions };
  }

  getBootstrapRuns(): number {
    return this.bootstrapRuns;
  }

  /** Test-only: directly mutate a stored sealed-state row (simulates cloud-side tampering). */
  tamperStateRow(
    tenantId: string,
    subsystem: FirstVerticalSubsystem,
    mutator: (row: MemStateRow) => MemStateRow
  ): void {
    const key = tenantId + "|" + subsystem;
    const row = this.db.states.get(key);
    if (!row) throw new Error("No sealed-state row to tamper for " + key);
    this.db.states.set(key, mutator(structuredClone(row)));
  }

  /** Test-only: directly mutate a stored cloud audit row. */
  tamperAuditRow(
    tenantId: string,
    subsystem: FirstVerticalSubsystem,
    seq: number,
    mutator: (row: MemAuditRow) => MemAuditRow
  ): void {
    const key = tenantId + "|" + subsystem + "|" + String(seq);
    const row = this.db.audit.get(key);
    if (!row) throw new Error("No audit row to tamper for " + key);
    this.db.audit.set(key, mutator(structuredClone(row)));
  }

  peekStateRow(tenantId: string, subsystem: FirstVerticalSubsystem): MemStateRow | null {
    const row = this.db.states.get(tenantId + "|" + subsystem);
    return row ? structuredClone(row) : null;
  }

  peekAuditRows(tenantId: string, subsystem: FirstVerticalSubsystem): readonly MemAuditRow[] {
    return Array.from(this.db.audit.values())
      .filter((r) => r.tenant_id === tenantId && r.subsystem === subsystem)
      .sort((a, b) => a.seq - b.seq)
      .map((r) => structuredClone(r));
  }

  countRows(): { readonly states: number; readonly audit: number } {
    return { states: this.db.states.size, audit: this.db.audit.size };
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = []
  ): Promise<SqlQueryResult<Row>> {
    return this.execute<Row>(this.db, sql, params);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const working = cloneDb(this.db);
    const tx: SqlQueryExecutor = {
      backendKind: "in-memory-transactional-sql",
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params: readonly unknown[] = []
      ): Promise<SqlQueryResult<Row>> => this.execute<Row>(working, sql, params),
      transaction: async <U>(nested: (inner: SqlQueryExecutor) => Promise<U>): Promise<U> => nested(tx),
    };
    try {
      const result = await fn(tx);
      this.db = working;
      this.committedTransactions += 1;
      return result;
    } catch (err) {
      this.rolledBackTransactions += 1;
      throw err;
    }
  }

  private execute<Row extends Record<string, unknown>>(
    db: MemDb,
    rawSql: string,
    params: readonly unknown[]
  ): SqlQueryResult<Row> {
    const sql = normalizeSql(rawSql);
    const upper = sql.toUpperCase();
    const rows = (list: readonly Record<string, unknown>[]): SqlQueryResult<Row> => ({
      rows: list.map((r) => structuredClone(r) as Row),
      rowCount: list.length,
    });

    if (upper.startsWith("CREATE TABLE IF NOT EXISTS AETHEL_M193_") || upper.startsWith("CREATE INDEX IF NOT EXISTS IDX_AETHEL_M193_")) {
      db.schemaBootstrapped = true;
      if (upper.startsWith("CREATE TABLE")) this.bootstrapRuns += 1;
      return rows([]);
    }

    if (!db.schemaBootstrapped && upper.includes("AETHEL_M193_")) {
      throw new FirstVerticalCloudError("DB_TRANSACTION_FAILED", "relation aethel_m193_* does not exist (schema not bootstrapped)");
    }

    if (upper.startsWith("SELECT") && upper.includes("FROM AETHEL_M193_SEALED_STATES")) {
      const tenantId = String(params[0]);
      let list = Array.from(db.states.values()).filter((r) => r.tenant_id === tenantId);
      if (upper.includes("AND SUBSYSTEM = $2")) {
        const subsystem = String(params[1]);
        list = list.filter((r) => r.subsystem === subsystem);
      }
      list.sort((a, b) => a.subsystem.localeCompare(b.subsystem));
      return rows(list as unknown as Record<string, unknown>[]);
    }

    if (upper.startsWith("INSERT INTO AETHEL_M193_SEALED_STATES")) {
      const key = String(params[0]) + "|" + String(params[1]);
      if (db.states.has(key)) {
        throw new FirstVerticalCloudError("DB_TRANSACTION_FAILED", "duplicate key value violates unique constraint aethel_m193_sealed_states_pkey");
      }
      db.states.set(key, {
        tenant_id: String(params[0]),
        subsystem: String(params[1]),
        epoch: Number(params[2]),
        state_json: parseJsonColumn(params[3]),
        state_sha256: String(params[4]),
        prev_audit_sha256: String(params[5]),
        audit_entry_count: Number(params[6]),
        source_store_sha256: String(params[7]),
        source_audit_head_sha256: String(params[8]),
        source_audit_entry_count: Number(params[9]),
        updated_by_instance: String(params[10]),
        updated_at: String(params[11]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (upper.startsWith("UPDATE AETHEL_M193_SEALED_STATES")) {
      const key = String(params[7]) + "|" + String(params[8]);
      const existing = db.states.get(key);
      if (!existing || existing.epoch !== Number(params[9])) return { rows: [], rowCount: 0 };
      db.states.set(key, {
        ...existing,
        epoch: Number(params[0]),
        state_json: parseJsonColumn(params[1]),
        state_sha256: String(params[2]),
        prev_audit_sha256: String(params[3]),
        audit_entry_count: Number(params[4]),
        source_store_sha256: String(params[10]),
        source_audit_head_sha256: String(params[11]),
        source_audit_entry_count: Number(params[12]),
        updated_by_instance: String(params[5]),
        updated_at: String(params[6]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (upper.startsWith("SELECT") && upper.includes("FROM AETHEL_M193_AUDIT_ENTRIES")) {
      const tenantId = String(params[0]);
      const subsystem = String(params[1]);
      const list = Array.from(db.audit.values())
        .filter((r) => r.tenant_id === tenantId && r.subsystem === subsystem)
        .sort((a, b) => a.seq - b.seq);
      return rows(list as unknown as Record<string, unknown>[]);
    }

    if (upper.startsWith("INSERT INTO AETHEL_M193_AUDIT_ENTRIES")) {
      const key = String(params[0]) + "|" + String(params[1]) + "|" + String(params[2]);
      if (db.audit.has(key)) {
        throw new FirstVerticalCloudError("DB_TRANSACTION_FAILED", "duplicate key value violates unique constraint aethel_m193_audit_entries_pkey");
      }
      db.audit.set(key, {
        tenant_id: String(params[0]),
        subsystem: String(params[1]),
        seq: Number(params[2]),
        epoch: Number(params[3]),
        prev_sha256: String(params[4]),
        entry_sha256: String(params[5]),
        entry_json: parseJsonColumn(params[6]),
        instance_id: String(params[7]),
        recorded_at: String(params[8]),
      });
      return { rows: [], rowCount: 1 };
    }

    throw new FirstVerticalCloudError("UNSUPPORTED_SQL", "In-memory M193 executor does not support SQL: " + sql.slice(0, 80));
  }
}

// ---------------------------------------------------------------------------
// SQL text (valid Postgres; recognized by the in-memory executor)
// ---------------------------------------------------------------------------

const STATE_COLUMNS =
  "tenant_id, subsystem, epoch, state_json, state_sha256, prev_audit_sha256, audit_entry_count, source_store_sha256, source_audit_head_sha256, source_audit_entry_count, updated_by_instance, updated_at";

const SQL_SELECT_STATE =
  "SELECT " + STATE_COLUMNS + " FROM aethel_m193_sealed_states WHERE tenant_id = $1 AND subsystem = $2 FOR UPDATE";
const SQL_SELECT_STATE_READ =
  "SELECT " + STATE_COLUMNS + " FROM aethel_m193_sealed_states WHERE tenant_id = $1 AND subsystem = $2";
const SQL_SELECT_TENANT_STATES =
  "SELECT " + STATE_COLUMNS + " FROM aethel_m193_sealed_states WHERE tenant_id = $1 ORDER BY subsystem ASC";
const SQL_INSERT_STATE =
  "INSERT INTO aethel_m193_sealed_states (" + STATE_COLUMNS + ") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)";
const SQL_UPDATE_STATE =
  "UPDATE aethel_m193_sealed_states SET epoch = $1, state_json = $2, state_sha256 = $3, prev_audit_sha256 = $4, audit_entry_count = $5, updated_by_instance = $6, updated_at = $7, source_store_sha256 = $10, source_audit_head_sha256 = $11, source_audit_entry_count = $12 WHERE tenant_id = $8 AND subsystem = $9 AND epoch = $10";
const SQL_SELECT_AUDIT =
  "SELECT tenant_id, subsystem, seq, epoch, prev_sha256, entry_sha256, entry_json, instance_id, recorded_at FROM aethel_m193_audit_entries WHERE tenant_id = $1 AND subsystem = $2 ORDER BY seq ASC";
const SQL_INSERT_AUDIT =
  "INSERT INTO aethel_m193_audit_entries (tenant_id, subsystem, seq, epoch, prev_sha256, entry_sha256, entry_json, instance_id, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)";

interface StateRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly subsystem: string;
  readonly epoch: number | string;
  readonly state_json: unknown;
  readonly state_sha256: string;
  readonly prev_audit_sha256: string;
  readonly audit_entry_count: number | string;
  readonly source_store_sha256: string;
  readonly source_audit_head_sha256: string;
  readonly source_audit_entry_count: number | string;
  readonly updated_by_instance: string;
  readonly updated_at: unknown;
}

interface AuditRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly subsystem: string;
  readonly seq: number | string;
  readonly epoch: number | string;
  readonly prev_sha256: string;
  readonly entry_sha256: string;
  readonly entry_json: unknown;
  readonly instance_id: string;
}

export function loadM193SchemaSql(repoRoot: string = process.cwd()): { readonly sql: string; readonly sha256: string } {
  const sql = fs.readFileSync(path.join(repoRoot, M193_SQL_SCHEMA_REL_PATH), "utf8");
  return { sql, sha256: sha256Text(sql) };
}

export function splitSqlStatements(sql: string): readonly string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// ---------------------------------------------------------------------------
// Local sealed store file inspection (read-only use of untouched M188-M191 verifiers)
// ---------------------------------------------------------------------------

export const SUBSYSTEM_STORE_FILE_NAMES: Readonly<Record<FirstVerticalSubsystem, string>> = Object.freeze({
  M188_COORDINATION: "coordination-state.json",
  M189_ONBOARDING: "onboarding-store.json",
  M190_ACQUISITION: "acquisition-store.json",
  M191_PROGRESSION: "progression-store.json",
});

export interface LocalStoreInspection {
  readonly subsystem: FirstVerticalSubsystem;
  readonly filePath: string;
  readonly storeSchema: string;
  readonly storeSha256: string;
  readonly sourceEpoch: number;
  readonly auditHeadSha256: string;
  readonly auditEntryCount: number;
  readonly tenantIdsSeen: readonly string[];
  readonly parsed: Record<string, unknown>;
}

function collectTenantIds(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const v of value) collectTenantIds(v, out);
    return;
  }
  if (!isPlainObject(value)) return;
  for (const [k, v] of Object.entries(value)) {
    if (k === "tenantId" && typeof v === "string") out.add(v);
    else collectTenantIds(v, out);
  }
}

export function resolveLocalStorePath(subsystem: FirstVerticalSubsystem, localPath: string): string {
  if (fs.existsSync(localPath) && fs.statSync(localPath).isDirectory()) {
    return path.join(localPath, SUBSYSTEM_STORE_FILE_NAMES[subsystem]);
  }
  if (!fs.existsSync(localPath) && !localPath.endsWith(".json")) {
    return path.join(localPath, SUBSYSTEM_STORE_FILE_NAMES[subsystem]);
  }
  return localPath;
}

function tamperLocal(subsystem: FirstVerticalSubsystem, reason: string): FirstVerticalCloudError {
  return new FirstVerticalCloudError("CLOUD_PERSISTENCE_TAMPER", "Local " + subsystem + " store rejected: " + reason, {
    subsystem,
    reason,
  });
}

/** Reads and cryptographically verifies a sealed M188-M191 local store file. */
export function inspectLocalSealedStore(
  subsystem: FirstVerticalSubsystem,
  localPath: string,
  tenantId: string
): LocalStoreInspection {
  assertSubsystem(subsystem);
  assertTenant(tenantId);
  const filePath = resolveLocalStorePath(subsystem, localPath);
  if (!fs.existsSync(filePath)) {
    throw new FirstVerticalCloudError("LOCAL_STORE_NOT_FOUND", "Local store file not found: " + filePath, { subsystem });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    throw tamperLocal(subsystem, "store file is unreadable or not valid JSON");
  }
  if (!isPlainObject(parsed)) throw tamperLocal(subsystem, "store file is not a JSON object");

  let storeSchema = "";
  let sourceEpoch = 0;
  let auditHead = CLOUD_AUDIT_GENESIS_SHA256;
  let auditCount = 0;
  const storeSha256 = typeof parsed.storeSha256 === "string" ? parsed.storeSha256 : "";

  try {
    if (subsystem === "M188_COORDINATION") {
      if (parsed.schema !== COORDINATION_STORE_SCHEMA) throw new Error("SCHEMA_MISMATCH");
      const file = parsed as unknown as PersistedCoordinatorState;
      const { storeSha256: declared, ...unsigned } = file;
      if (hashOf(unsigned) !== declared) throw new Error("STORE_SHA256_MISMATCH");
      const chain = verifyAuditChain(file.auditEntries as readonly CoordinationAuditEntry[]);
      if (!chain.valid) throw new Error(chain.reason);
      storeSchema = COORDINATION_STORE_SCHEMA;
      sourceEpoch = Number(file.epoch);
      auditHead = chain.headSha256;
      auditCount = file.auditEntries.length;
    } else if (subsystem === "M189_ONBOARDING") {
      if (parsed.schema !== ONBOARDING_STORE_SCHEMA) throw new Error("SCHEMA_MISMATCH");
      const file = parsed as unknown as OnboardingStoreFile;
      if (!verifyOnboardingStoreFileSeal(file)) throw new Error("STORE_SHA256_MISMATCH");
      const chain = verifyOnboardingAuditChain(file.auditEntries as readonly OnboardingAuditEntry[]);
      if (!chain.ok) throw new Error(chain.reason);
      storeSchema = ONBOARDING_STORE_SCHEMA;
      sourceEpoch = Number(file.epoch);
      auditHead = chain.headSha256;
      auditCount = file.auditEntries.length;
    } else if (subsystem === "M190_ACQUISITION") {
      if (parsed.schema !== ACQUISITION_STORE_SCHEMA) throw new Error("SCHEMA_MISMATCH");
      const file = parsed as unknown as AcquisitionStoreFile;
      if (!verifyAcquisitionStoreFileSeal(file)) throw new Error("STORE_SHA256_MISMATCH");
      const chain = verifyAcquisitionAuditChain(file.auditEntries as readonly AcquisitionAuditEntry[]);
      if (!chain.ok) throw new Error(chain.reason);
      storeSchema = ACQUISITION_STORE_SCHEMA;
      sourceEpoch = Number(file.epoch);
      auditHead = chain.headSha256;
      auditCount = file.auditEntries.length;
    } else {
      if (parsed.schema !== PROGRESSION_STORE_SCHEMA) throw new Error("SCHEMA_MISMATCH");
      const file = parsed as unknown as ProgressionStoreFile;
      if (!verifyProgressionStoreFileSeal(file)) throw new Error("STORE_SHA256_MISMATCH");
      const chain = verifyProgressionAuditChain(file.auditEntries as readonly ProgressionAuditEntry[]);
      if (!chain.ok) throw new Error(chain.reason);
      storeSchema = PROGRESSION_STORE_SCHEMA;
      sourceEpoch = Number(file.epoch);
      auditHead = chain.headSha256;
      auditCount = file.auditEntries.length;
    }
  } catch (err) {
    throw tamperLocal(subsystem, err instanceof Error ? err.message : "seal verification failed");
  }

  const tenants = new Set<string>();
  collectTenantIds(parsed, tenants);
  if (tenants.size === 0 || !tenants.has(tenantId)) {
    throw new FirstVerticalCloudError(
      "LOCAL_STORE_TENANT_MISMATCH",
      "Local " + subsystem + " store holds no state for tenant " + tenantId + ".",
      { subsystem, tenantId }
    );
  }
  for (const t of tenants) {
    if (t !== tenantId) {
      throw new FirstVerticalCloudError(
        "LOCAL_STORE_TENANT_MISMATCH",
        "Local " + subsystem + " store also holds tenant " + t + "; refusing to checkpoint a multi-tenant store under " + tenantId + ".",
        { subsystem, tenantId, otherTenantId: t }
      );
    }
  }

  return {
    subsystem,
    filePath,
    storeSchema,
    storeSha256,
    sourceEpoch,
    auditHeadSha256: auditHead,
    auditEntryCount: auditCount,
    tenantIdsSeen: Object.freeze(Array.from(tenants).sort()),
    parsed,
  };
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = filePath + ".tmp." + String(process.pid) + "." + crypto.randomBytes(4).toString("hex");
  fs.writeFileSync(tmpPath, JSON.stringify(payload), "utf8");
  const fd = fs.openSync(tmpPath, "r+");
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export interface CommitSealedStateInput {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly expectedEpoch: number;
  readonly instanceId: string;
  readonly statePayload: unknown;
  readonly auditEntries?: readonly CloudAuditInput[];
  readonly committedAtIso?: string;
}

export interface SyncLocalFileInput {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  readonly expectedEpoch: number;
  readonly instanceId: string;
  readonly localPath: string;
  readonly auditEntries?: readonly CloudAuditInput[];
}

export interface HydrateLocalFileInput {
  readonly tenantId: string;
  readonly subsystem: FirstVerticalSubsystem;
  /** Target directory (file name chosen per subsystem) or explicit .json file path. */
  readonly targetPath: string;
}

interface EnvelopeMeta {
  readonly sourceStoreSha256: string;
  readonly sourceAuditHeadSha256: string;
  readonly sourceAuditEntryCount: number;
  readonly action: CloudAuditAction;
}

function verifyAuditRows(
  tenantId: string,
  subsystem: FirstVerticalSubsystem,
  rows: readonly AuditRow[]
): { readonly entries: readonly CloudAuditEntry[]; readonly head: string } {
  const entries: CloudAuditEntry[] = [];
  let prev = CLOUD_AUDIT_GENESIS_SHA256;
  let expectedSeq = 1;
  let lastEpoch = 0;
  for (const row of rows) {
    const entry = parseJsonColumn(row.entry_json);
    if (!isPlainObject(entry)) throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_ENTRY_NOT_OBJECT");
    const e = entry as unknown as CloudAuditEntry;
    if (e.schema !== CLOUD_AUDIT_ENTRY_SCHEMA) throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_SCHEMA_MISMATCH");
    if (Number(row.seq) !== expectedSeq || e.seq !== expectedSeq) {
      throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_SEQ_GAP_AT_" + String(expectedSeq));
    }
    if (row.prev_sha256 !== prev || e.prevSha256 !== prev) {
      throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_PREV_LINK_BROKEN_AT_" + String(expectedSeq));
    }
    const { entrySha256, ...unsigned } = e;
    const recomputed = canonicalSha256(unsigned);
    if (recomputed !== entrySha256 || row.entry_sha256 !== entrySha256) {
      throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_ENTRY_SHA256_MISMATCH_AT_" + String(expectedSeq));
    }
    if (e.tenantId !== tenantId || e.subsystem !== subsystem || Number(row.epoch) !== e.epoch) {
      throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_SCOPE_MISMATCH_AT_" + String(expectedSeq));
    }
    if (e.epoch < lastEpoch) throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_EPOCH_REGRESSION_AT_" + String(expectedSeq));
    lastEpoch = e.epoch;
    prev = entrySha256;
    expectedSeq += 1;
    entries.push(e);
  }
  return { entries: Object.freeze(entries), head: prev };
}

function verifyStateRow(
  tenantId: string,
  subsystem: FirstVerticalSubsystem,
  row: StateRow,
  audit: { readonly entries: readonly CloudAuditEntry[]; readonly head: string }
): CloudSealedEnvelope {
  const state = parseJsonColumn(row.state_json);
  if (!isPlainObject(state)) throw new CloudTamperDetectedError(tenantId, subsystem, "STATE_JSON_NOT_OBJECT");
  if (canonicalSha256(state) !== row.state_sha256) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "STATE_SHA256_MISMATCH");
  }
  const env = state as unknown as CloudSealedEnvelope;
  if (env.schema !== CLOUD_STATE_ENVELOPE_SCHEMA || env.contract !== FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "STATE_ENVELOPE_SCHEMA_MISMATCH");
  }
  if (env.tenantId !== tenantId || env.subsystem !== subsystem) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "STATE_SCOPE_MISMATCH");
  }
  if (row.prev_audit_sha256 !== audit.head) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_HEAD_MISMATCH");
  }
  if (Number(row.audit_entry_count) !== audit.entries.length) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_ENTRY_COUNT_MISMATCH");
  }
  const epoch = Number(row.epoch);
  const commitsAtEpoch = audit.entries.filter((e) => e.epoch === epoch && e.action !== "CALLER_AUDIT");
  if (commitsAtEpoch.length !== 1) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_EPOCH_COMMIT_MISSING");
  }
  const commit = commitsAtEpoch[0];
  if (commit.stateSha256 !== row.state_sha256) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_STATE_BINDING_MISMATCH");
  }
  if (audit.entries.some((e) => e.epoch > epoch)) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "AUDIT_EPOCH_AHEAD_OF_STATE");
  }
  if (
    row.source_store_sha256 !== env.sourceStoreSha256 ||
    row.source_audit_head_sha256 !== env.sourceAuditHeadSha256 ||
    Number(row.source_audit_entry_count) !== env.sourceAuditEntryCount ||
    commit.sourceAuditHeadSha256 !== env.sourceAuditHeadSha256
  ) {
    throw new CloudTamperDetectedError(tenantId, subsystem, "SOURCE_PROVENANCE_MISMATCH");
  }
  return env;
}

export class FirstVerticalCloudStore {
  readonly executor: SqlQueryExecutor;
  private readonly repoRoot: string;
  private readonly now: () => number;

  constructor(executor: SqlQueryExecutor, options: { readonly repoRoot?: string; readonly now?: () => number } = {}) {
    this.executor = executor;
    this.repoRoot = options.repoRoot ?? process.cwd();
    this.now = options.now ?? (() => Date.now());
  }

  get backendKind(): "neon-postgres" | "in-memory-transactional-sql" {
    return this.executor.backendKind;
  }

  /** Executes the idempotent M193 DDL. Never called automatically by the HTTP route. */
  async bootstrapSchema(): Promise<{ readonly statementsExecuted: number; readonly schemaSha256: string }> {
    const { sql, sha256 } = loadM193SchemaSql(this.repoRoot);
    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      await this.executor.query(stmt);
    }
    return { statementsExecuted: statements.length, schemaSha256: sha256 };
  }

  private async readAudit(
    tx: SqlQueryExecutor,
    tenantId: string,
    subsystem: FirstVerticalSubsystem
  ): Promise<{ readonly entries: readonly CloudAuditEntry[]; readonly head: string }> {
    const res = await tx.query<AuditRow>(SQL_SELECT_AUDIT, [tenantId, subsystem]);
    return verifyAuditRows(tenantId, subsystem, res.rows);
  }

  async commitSealedState(input: CommitSealedStateInput): Promise<CloudCommitResult> {
    assertTenant(input.tenantId);
    assertSubsystem(input.subsystem);
    assertInstance(input.instanceId);
    if (!Number.isInteger(input.expectedEpoch) || input.expectedEpoch < 0) {
      throw new FirstVerticalCloudError("INVALID_INPUT", "expectedEpoch must be a non-negative integer.");
    }
    const payload = input.statePayload;
    const isEnvelope =
      isPlainObject(payload) &&
      payload.schema === CLOUD_STATE_ENVELOPE_SCHEMA &&
      payload.contract === FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT;
    let envelope: CloudSealedEnvelope;
    let meta: EnvelopeMeta;
    if (isEnvelope) {
      envelope = payload as unknown as CloudSealedEnvelope;
      if (envelope.tenantId !== input.tenantId || envelope.subsystem !== input.subsystem) {
        throw new FirstVerticalCloudError("INVALID_INPUT", "Envelope tenant/subsystem does not match commit scope.");
      }
      meta = {
        sourceStoreSha256: envelope.sourceStoreSha256,
        sourceAuditHeadSha256: envelope.sourceAuditHeadSha256,
        sourceAuditEntryCount: envelope.sourceAuditEntryCount,
        action: envelope.sourceKind === "LOCAL_SEALED_STORE_FILE" ? "LOCAL_FILE_SYNCED_TO_CLOUD" : "CLOUD_STATE_COMMITTED",
      };
    } else {
      const directSha = canonicalSha256(payload ?? null);
      envelope = {
        schema: CLOUD_STATE_ENVELOPE_SCHEMA,
        contract: FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
        tenantId: input.tenantId,
        subsystem: input.subsystem,
        sourceKind: "DIRECT_STATE_PAYLOAD",
        sourceFileName: null,
        sourceStoreSchema: null,
        sourceStoreSha256: directSha,
        sourceEpoch: 0,
        sourceAuditHeadSha256: CLOUD_AUDIT_GENESIS_SHA256,
        sourceAuditEntryCount: 0,
        state: payload ?? null,
      };
      meta = {
        sourceStoreSha256: directSha,
        sourceAuditHeadSha256: CLOUD_AUDIT_GENESIS_SHA256,
        sourceAuditEntryCount: 0,
        action: "CLOUD_STATE_COMMITTED",
      };
    }
    // Round-trip through JSON so the stored value is exactly what JSONB will hold.
    const storedEnvelope = JSON.parse(JSON.stringify(envelope)) as CloudSealedEnvelope;
    const stateSha256 = canonicalSha256(storedEnvelope);
    const committedAt = input.committedAtIso ?? new Date(this.now()).toISOString();

    return this.executor.transaction(async (tx) => {
      const existing = await tx.query<StateRow>(SQL_SELECT_STATE, [input.tenantId, input.subsystem]);
      const audit = await this.readAudit(tx, input.tenantId, input.subsystem);
      let currentEpoch = 0;
      if (existing.rows.length > 0) {
        // Refuse to build on tampered cloud state.
        verifyStateRow(input.tenantId, input.subsystem, existing.rows[0], audit);
        currentEpoch = Number(existing.rows[0].epoch);
      } else if (audit.entries.length > 0) {
        throw new CloudTamperDetectedError(input.tenantId, input.subsystem, "STATE_ROW_MISSING_WITH_AUDIT_PRESENT");
      }
      if (input.expectedEpoch !== currentEpoch) {
        throw new OptimisticFenceConflictError(input.tenantId, input.subsystem, input.expectedEpoch, currentEpoch);
      }
      const newEpoch = currentEpoch + 1;

      let prev = audit.head;
      let seq = audit.entries.length;
      const appended: CloudAuditEntry[] = [];
      const push = (action: CloudAuditAction, detail: string): void => {
        seq += 1;
        const unsigned = {
          schema: CLOUD_AUDIT_ENTRY_SCHEMA,
          contract: FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
          tenantId: input.tenantId,
          subsystem: input.subsystem,
          seq,
          epoch: newEpoch,
          instanceId: input.instanceId,
          action,
          stateSha256,
          sourceStoreSha256: meta.sourceStoreSha256,
          sourceAuditHeadSha256: meta.sourceAuditHeadSha256,
          sourceAuditEntryCount: meta.sourceAuditEntryCount,
          detail,
          recordedAt: committedAt,
          prevSha256: prev,
        };
        const entry: CloudAuditEntry = { ...unsigned, entrySha256: canonicalSha256(unsigned) };
        appended.push(entry);
        prev = entry.entrySha256;
      };
      push(meta.action, "Sealed state committed at cloud epoch " + String(newEpoch) + " by " + input.instanceId + ".");
      for (const note of input.auditEntries ?? []) {
        push("CALLER_AUDIT", (note.action ? note.action + ": " : "") + note.detail);
      }
      for (const entry of appended) {
        await tx.query(SQL_INSERT_AUDIT, [
          input.tenantId,
          input.subsystem,
          entry.seq,
          entry.epoch,
          entry.prevSha256,
          entry.entrySha256,
          JSON.stringify(entry),
          entry.instanceId,
          entry.recordedAt,
        ]);
      }
      const totalAudit = audit.entries.length + appended.length;
      if (existing.rows.length === 0) {
        await tx.query(SQL_INSERT_STATE, [
          input.tenantId,
          input.subsystem,
          newEpoch,
          JSON.stringify(storedEnvelope),
          stateSha256,
          prev,
          totalAudit,
          meta.sourceStoreSha256,
          meta.sourceAuditHeadSha256,
          meta.sourceAuditEntryCount,
          input.instanceId,
          committedAt,
        ]);
      } else {
        const upd = await tx.query(SQL_UPDATE_STATE, [
          newEpoch,
          JSON.stringify(storedEnvelope),
          stateSha256,
          prev,
          totalAudit,
          input.instanceId,
          committedAt,
          input.tenantId,
          input.subsystem,
          currentEpoch,
          meta.sourceStoreSha256,
          meta.sourceAuditHeadSha256,
          meta.sourceAuditEntryCount,
        ]);
        if (upd.rowCount !== 1) {
          throw new OptimisticFenceConflictError(input.tenantId, input.subsystem, input.expectedEpoch, currentEpoch);
        }
      }
      return Object.freeze({
        tenantId: input.tenantId,
        subsystem: input.subsystem,
        previousEpoch: currentEpoch,
        committedEpoch: newEpoch,
        stateSha256,
        auditEntriesAppended: appended.length,
        auditHeadSha256: prev,
        auditEntryCount: totalAudit,
        instanceId: input.instanceId,
        committedAt,
      });
    });
  }

  async loadSealedState(input: {
    readonly tenantId: string;
    readonly subsystem: FirstVerticalSubsystem;
  }): Promise<LoadedCloudSealedState> {
    assertTenant(input.tenantId);
    assertSubsystem(input.subsystem);
    return this.executor.transaction(async (tx) => {
      const stateRes = await tx.query<StateRow>(SQL_SELECT_STATE_READ, [input.tenantId, input.subsystem]);
      const audit = await this.readAudit(tx, input.tenantId, input.subsystem);
      if (stateRes.rows.length === 0) {
        if (audit.entries.length > 0) {
          throw new CloudTamperDetectedError(input.tenantId, input.subsystem, "STATE_ROW_MISSING_WITH_AUDIT_PRESENT");
        }
        return Object.freeze({
          tenantId: input.tenantId,
          subsystem: input.subsystem,
          exists: false,
          epoch: 0,
          envelope: null,
          stateSha256: null,
          auditHeadSha256: CLOUD_AUDIT_GENESIS_SHA256,
          auditEntries: Object.freeze([]),
          updatedByInstance: null,
          updatedAt: null,
          integrityVerified: true,
        });
      }
      const row = stateRes.rows[0];
      const envelope = verifyStateRow(input.tenantId, input.subsystem, row, audit);
      return Object.freeze({
        tenantId: input.tenantId,
        subsystem: input.subsystem,
        exists: true,
        epoch: Number(row.epoch),
        envelope,
        stateSha256: row.state_sha256,
        auditHeadSha256: audit.head,
        auditEntries: audit.entries,
        updatedByInstance: row.updated_by_instance,
        updatedAt: toIso(row.updated_at),
        integrityVerified: true,
      });
    });
  }

  /** Returns the current cloud epoch (0 when absent) after full integrity verification. */
  async getCloudEpoch(tenantId: string, subsystem: FirstVerticalSubsystem): Promise<number> {
    return (await this.loadSealedState({ tenantId, subsystem })).epoch;
  }

  /** Instance A: checkpoint an existing untouched M188-M191 sealed local store file to cloud persistence. */
  async syncFromLocalFileToCloud(input: SyncLocalFileInput): Promise<LocalFileSyncResult> {
    assertSubsystem(input.subsystem);
    const local = inspectLocalSealedStore(input.subsystem, input.localPath, input.tenantId);
    const envelope: CloudSealedEnvelope = {
      schema: CLOUD_STATE_ENVELOPE_SCHEMA,
      contract: FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
      tenantId: input.tenantId,
      subsystem: input.subsystem,
      sourceKind: "LOCAL_SEALED_STORE_FILE",
      sourceFileName: path.basename(local.filePath),
      sourceStoreSchema: local.storeSchema,
      sourceStoreSha256: local.storeSha256,
      sourceEpoch: local.sourceEpoch,
      sourceAuditHeadSha256: local.auditHeadSha256,
      sourceAuditEntryCount: local.auditEntryCount,
      state: local.parsed,
    };
    const commit = await this.commitSealedState({
      tenantId: input.tenantId,
      subsystem: input.subsystem,
      expectedEpoch: input.expectedEpoch,
      instanceId: input.instanceId,
      statePayload: envelope,
      auditEntries: input.auditEntries,
    });
    return Object.freeze({
      ...commit,
      localPath: local.filePath,
      sourceStoreSha256: local.storeSha256,
      sourceEpoch: local.sourceEpoch,
      sourceAuditHeadSha256: local.auditHeadSha256,
      sourceAuditEntryCount: local.auditEntryCount,
    });
  }

  /** Instance B: hydrate the cloud-sealed store file into a fresh local path with full verification. */
  async hydrateLocalFileFromCloud(input: HydrateLocalFileInput): Promise<CloudHandoffVerification> {
    assertSubsystem(input.subsystem);
    const loaded = await this.loadSealedState({ tenantId: input.tenantId, subsystem: input.subsystem });
    if (!loaded.exists || !loaded.envelope) {
      throw new FirstVerticalCloudError("CLOUD_STATE_NOT_FOUND", "No cloud state for " + input.tenantId + "/" + input.subsystem, {
        tenantId: input.tenantId,
        subsystem: input.subsystem,
      });
    }
    const env = loaded.envelope;
    if (env.sourceKind !== "LOCAL_SEALED_STORE_FILE") {
      throw new FirstVerticalCloudError("INVALID_INPUT", "Cloud state was not produced from a local sealed store file.", {
        subsystem: input.subsystem,
      });
    }
    const targetPath = resolveLocalStorePath(input.subsystem, input.targetPath);
    atomicWriteJson(targetPath, env.state);
    let after: LocalStoreInspection;
    try {
      after = inspectLocalSealedStore(input.subsystem, targetPath, input.tenantId);
    } catch (err) {
      fs.rmSync(targetPath, { force: true });
      throw err;
    }
    if (
      after.storeSha256 !== env.sourceStoreSha256 ||
      after.auditHeadSha256 !== env.sourceAuditHeadSha256 ||
      after.auditEntryCount !== env.sourceAuditEntryCount ||
      after.sourceEpoch !== env.sourceEpoch
    ) {
      fs.rmSync(targetPath, { force: true });
      throw new CloudTamperDetectedError(input.tenantId, input.subsystem, "HYDRATED_FILE_PROVENANCE_MISMATCH");
    }
    return Object.freeze({
      tenantId: input.tenantId,
      subsystem: input.subsystem,
      cloudEpoch: loaded.epoch,
      sourceInstanceId: loaded.updatedByInstance,
      targetPath,
      stateSha256: loaded.stateSha256 ?? "",
      auditHeadSha256: loaded.auditHeadSha256,
      sourceStoreSha256: after.storeSha256,
      sourceEpoch: after.sourceEpoch,
      sourceAuditHeadSha256: after.auditHeadSha256,
      sourceAuditEntryCount: after.auditEntryCount,
      hydratedFileSha256: sha256Text(fs.readFileSync(targetPath, "utf8")),
      cloudIntegrityVerified: true,
      sourceSealVerified: true,
      verifiedAt: new Date(this.now()).toISOString(),
    });
  }

  async listTenantSubsystems(tenantId: string): Promise<readonly TenantSubsystemSummary[]> {
    assertTenant(tenantId);
    const res = await this.executor.query<StateRow>(SQL_SELECT_TENANT_STATES, [tenantId]);
    const out: TenantSubsystemSummary[] = [];
    for (const row of res.rows) {
      if (!isFirstVerticalSubsystem(row.subsystem)) continue;
      out.push(
        Object.freeze({
          subsystem: row.subsystem,
          epoch: Number(row.epoch),
          stateSha256: row.state_sha256,
          auditHeadSha256: row.prev_audit_sha256,
          auditEntryCount: Number(row.audit_entry_count),
          sourceAuditHeadSha256: row.source_audit_head_sha256,
          sourceAuditEntryCount: Number(row.source_audit_entry_count),
          updatedByInstance: row.updated_by_instance,
          updatedAt: toIso(row.updated_at),
        })
      );
    }
    return Object.freeze(out);
  }

  async verifyAllIntegrity(tenantId: string): Promise<readonly SubsystemIntegrityResult[]> {
    assertTenant(tenantId);
    const out: SubsystemIntegrityResult[] = [];
    for (const subsystem of FIRST_VERTICAL_SUBSYSTEMS) {
      try {
        const loaded = await this.loadSealedState({ tenantId, subsystem });
        out.push(
          Object.freeze({
            subsystem,
            present: loaded.exists,
            epoch: loaded.epoch,
            integrityVerified: true,
            reason: loaded.exists ? "OK" : "ABSENT",
          })
        );
      } catch (err) {
        if (err instanceof CloudTamperDetectedError) {
          out.push(Object.freeze({ subsystem, present: true, epoch: -1, integrityVerified: false, reason: err.reason }));
        } else {
          throw err;
        }
      }
    }
    return Object.freeze(out);
  }
}
