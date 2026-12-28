/**
 * M625 - DurableTenantExperienceStore: Neon/PostgreSQL adapter + deterministic non-ephemeral file-backed adapter.
 * Enterprise Runtime, Pass 1, PR 2 of 5.
 *
 * Both adapters implement the same tenant-scoped contract:
 *  - put with optimistic concurrency (expectedVersion) and idempotencyKey replay,
 *  - get / list strictly scoped to the validated tenantId and its cryptographic namespace,
 *  - verifyIntegrity recomputing payload SHA-256, record seal, record SHA-256 and the audit hash chain.
 *
 * The Neon adapter bootstraps schema at runtime with idempotent CREATE TABLE/INDEX IF NOT EXISTS
 * (M204 convention) under a transaction advisory lock. The connection string is never logged.
 * The file-backed adapter refuses any root under /tmp, /var/tmp, or os.tmpdir().
 */
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeSync } from "node:fs";
import path from "node:path";
import type { SqlQueryExecutor } from "../cloud-persistence-neon/contract";
import { checkDatabaseUrl } from "../../core/neon-db";
import {
  DurableExperienceContractError,
  EXPERIENCE_GENESIS_SHA256,
  M625_SCHEMA_ADVISORY_LOCK_KEY,
  M625_SCHEMA_DDL,
  canonicalJson,
  canonicalSha256,
  computeRecordSealSha256,
  computeRecordSha256,
  evaluateDurableStorageRoot,
  isValidIdempotencyKey,
  isValidRecordKey,
  isValidTenantId,
  sha256Hex,
  tenantNamespaceKey,
} from "./m624-durable-experience-storage-contract";

export type DurableBackendKind = "neon-postgres" | "neon-sql-emulator" | "durable-file";

export interface StoredExperienceRecord {
  readonly tenantId: string;
  readonly namespaceKey: string;
  readonly recordKey: string;
  readonly version: number;
  readonly idempotencyKey: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
  readonly recordSealSha256: string;
  readonly prevRecordSha256: string;
  readonly recordSha256: string;
}

export interface ExperienceAuditEntry {
  readonly tenantId: string;
  readonly auditSeq: number;
  readonly namespaceKey: string;
  readonly recordKey: string;
  readonly version: number;
  readonly idempotencyKey: string;
  readonly recordSha256: string;
  readonly prevAuditSha256: string;
  readonly auditSha256: string;
}

export interface PutExperienceInput {
  readonly actingTenantId: string;
  readonly tenantId: string;
  readonly recordKey: string;
  readonly payload: unknown;
  readonly expectedVersion: number;
  readonly idempotencyKey: string;
}

export type PutOutcome = "WRITTEN" | "IDEMPOTENT_REPLAY";

export interface PutExperienceResult {
  readonly outcome: PutOutcome;
  readonly record: StoredExperienceRecord;
}

export interface IntegrityReport {
  readonly tenantId: string;
  readonly ok: boolean;
  readonly recordsChecked: number;
  readonly auditEntriesChecked: number;
  readonly failures: readonly string[];
  readonly tenantStateSha256: string;
}

export interface DurableTenantExperienceStore {
  readonly backendKind: DurableBackendKind;
  ensureSchema(): Promise<void>;
  put(input: PutExperienceInput): Promise<PutExperienceResult>;
  get(actingTenantId: string, tenantId: string, recordKey: string): Promise<StoredExperienceRecord | null>;
  list(actingTenantId: string, tenantId: string): Promise<readonly StoredExperienceRecord[]>;
  readAudit(actingTenantId: string, tenantId: string): Promise<readonly ExperienceAuditEntry[]>;
  verifyIntegrity(actingTenantId: string, tenantId: string): Promise<IntegrityReport>;
  close(): Promise<void>;
}

export class DurableExperienceStoreError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(code + ": " + message);
    this.name = "DurableExperienceStoreError";
    this.code = code;
  }
}

export function computeAuditSha256(e: Omit<ExperienceAuditEntry, "auditSha256">): string {
  return canonicalSha256({
    tenantId: e.tenantId,
    auditSeq: e.auditSeq,
    namespaceKey: e.namespaceKey,
    recordKey: e.recordKey,
    version: e.version,
    idempotencyKey: e.idempotencyKey,
    recordSha256: e.recordSha256,
    prevAuditSha256: e.prevAuditSha256,
  });
}

export function sealRecord(args: {
  tenantId: string;
  recordKey: string;
  version: number;
  idempotencyKey: string;
  payload: unknown;
  prevRecordSha256: string;
}): StoredExperienceRecord {
  const namespaceKey = tenantNamespaceKey(args.tenantId);
  const payloadSha256 = canonicalSha256(args.payload ?? null);
  const base = {
    tenantId: args.tenantId,
    namespaceKey,
    recordKey: args.recordKey,
    version: args.version,
    idempotencyKey: args.idempotencyKey,
    payloadSha256,
    prevRecordSha256: args.prevRecordSha256,
  };
  const recordSealSha256 = computeRecordSealSha256(base);
  const recordSha256 = computeRecordSha256({ ...base, recordSealSha256 });
  return { ...base, payload: args.payload ?? null, recordSealSha256, recordSha256 };
}

export function recordIntegrityFailures(r: StoredExperienceRecord): string[] {
  const failures: string[] = [];
  if (!isValidTenantId(r.tenantId)) return ["TENANT_ID_INVALID"];
  if (r.namespaceKey !== tenantNamespaceKey(r.tenantId)) failures.push("NAMESPACE_MISMATCH");
  if (canonicalSha256(r.payload ?? null) !== r.payloadSha256) failures.push("PAYLOAD_SHA_MISMATCH");
  const base = {
    tenantId: r.tenantId,
    namespaceKey: r.namespaceKey,
    recordKey: r.recordKey,
    version: r.version,
    idempotencyKey: r.idempotencyKey,
    payloadSha256: r.payloadSha256,
    prevRecordSha256: r.prevRecordSha256,
  };
  if (computeRecordSealSha256(base) !== r.recordSealSha256) failures.push("RECORD_SEAL_MISMATCH");
  if (computeRecordSha256({ ...base, recordSealSha256: r.recordSealSha256 }) !== r.recordSha256) failures.push("RECORD_SHA_MISMATCH");
  return failures;
}

export function verifyTenantState(
  tenantId: string,
  records: readonly StoredExperienceRecord[],
  audit: readonly ExperienceAuditEntry[],
): IntegrityReport {
  const failures: string[] = [];
  const ns = tenantNamespaceKey(tenantId);
  const byKeyVersion = new Map<string, StoredExperienceRecord>();
  for (const r of records) {
    if (r.tenantId !== tenantId || r.namespaceKey !== ns) failures.push("FOREIGN_TENANT_RECORD:" + r.recordKey);
    for (const f of recordIntegrityFailures(r)) failures.push(f + ":" + r.recordKey);
    byKeyVersion.set(r.recordKey + "@" + r.version, r);
  }
  let prev = EXPERIENCE_GENESIS_SHA256;
  const latestByKey = new Map<string, ExperienceAuditEntry>();
  const seenIdem = new Set<string>();
  audit.forEach((e, i) => {
    if (e.tenantId !== tenantId || e.namespaceKey !== ns) failures.push("FOREIGN_TENANT_AUDIT:" + e.auditSeq);
    if (e.auditSeq !== i + 1) failures.push("AUDIT_SEQ_GAP:" + e.auditSeq);
    if (e.prevAuditSha256 !== prev) failures.push("AUDIT_CHAIN_BREAK:" + e.auditSeq);
    const { auditSha256, ...rest } = e;
    if (computeAuditSha256(rest) !== auditSha256) failures.push("AUDIT_SHA_MISMATCH:" + e.auditSeq);
    if (seenIdem.has(e.idempotencyKey)) failures.push("DUPLICATE_IDEMPOTENCY_KEY:" + e.idempotencyKey);
    seenIdem.add(e.idempotencyKey);
    const rec = byKeyVersion.get(e.recordKey + "@" + e.version);
    if (!rec) failures.push("AUDIT_WITHOUT_RECORD_VERSION:" + e.recordKey + "@" + e.version);
    else if (rec.recordSha256 !== e.recordSha256) failures.push("AUDIT_RECORD_SHA_MISMATCH:" + e.auditSeq);
    prev = e.auditSha256;
    latestByKey.set(e.recordKey, e);
  });
  const maxVersionByKey = new Map<string, number>();
  for (const r of records) maxVersionByKey.set(r.recordKey, Math.max(maxVersionByKey.get(r.recordKey) ?? 0, r.version));
  for (const r of records) {
    if (r.version !== maxVersionByKey.get(r.recordKey)) continue;
    const latest = latestByKey.get(r.recordKey);
    if (!latest || latest.version !== r.version || latest.recordSha256 !== r.recordSha256) {
      failures.push("CURRENT_RECORD_NOT_AUDIT_HEAD:" + r.recordKey);
    }
  }
  const tenantStateSha256 = canonicalSha256({
    tenantId,
    records: [...records].sort((a, b) => (a.recordKey < b.recordKey ? -1 : 1)).map((r) => r.recordSha256),
    auditHead: prev,
  });
  return {
    tenantId,
    ok: failures.length === 0,
    recordsChecked: records.length,
    auditEntriesChecked: audit.length,
    failures,
    tenantStateSha256,
  };
}

interface ValidatedPut {
  readonly tenantId: string;
  readonly recordKey: string;
  readonly payload: unknown;
  readonly expectedVersion: number;
  readonly idempotencyKey: string;
}

export function validateTenantScope(actingTenantId: unknown, tenantId: unknown): string {
  if (!isValidTenantId(tenantId)) throw new DurableExperienceStoreError("TENANT_ID_INVALID", "tenantId rejected");
  if (!isValidTenantId(actingTenantId)) throw new DurableExperienceStoreError("ACTING_TENANT_INVALID", "acting tenant rejected");
  if (actingTenantId !== tenantId) throw new DurableExperienceStoreError("CROSS_TENANT_DENIED", "acting tenant does not own this namespace");
  return tenantId;
}

function validatePut(input: PutExperienceInput): ValidatedPut {
  const tenantId = validateTenantScope(input.actingTenantId, input.tenantId);
  if (!isValidRecordKey(input.recordKey)) throw new DurableExperienceStoreError("RECORD_KEY_INVALID", "recordKey rejected");
  if (!isValidIdempotencyKey(input.idempotencyKey)) throw new DurableExperienceStoreError("IDEMPOTENCY_KEY_INVALID", "idempotencyKey rejected");
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 0) {
    throw new DurableExperienceStoreError("EXPECTED_VERSION_INVALID", "expectedVersion must be a non-negative integer");
  }
  canonicalJson(input.payload ?? null);
  return {
    tenantId,
    recordKey: input.recordKey,
    payload: input.payload ?? null,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
  };
}

function validateReadKey(recordKey: unknown): string {
  if (!isValidRecordKey(recordKey)) throw new DurableExperienceStoreError("RECORD_KEY_INVALID", "recordKey rejected");
  return recordKey;
}

/** Decide idempotent replay vs version conflict vs write. */
function decidePut(
  v: ValidatedPut,
  current: StoredExperienceRecord | null,
  idemHit: { recordKey: string; version: number; recordSha256: string } | null,
  historical: StoredExperienceRecord | null,
): PutExperienceResult | { readonly nextVersion: number; readonly prevRecordSha256: string } {
  if (idemHit) {
    const samePayload = historical !== null && historical.payloadSha256 === canonicalSha256(v.payload);
    if (idemHit.recordKey === v.recordKey && samePayload && historical) {
      return { outcome: "IDEMPOTENT_REPLAY", record: historical };
    }
    throw new DurableExperienceStoreError("IDEMPOTENCY_KEY_REUSED", "idempotencyKey already bound to a different write");
  }
  const currentVersion = current ? current.version : 0;
  if (v.expectedVersion !== currentVersion) {
    throw new DurableExperienceStoreError(
      "VERSION_CONFLICT",
      "expectedVersion " + v.expectedVersion + " does not match current version " + currentVersion,
    );
  }
  return { nextVersion: currentVersion + 1, prevRecordSha256: current ? current.recordSha256 : EXPERIENCE_GENESIS_SHA256 };
}

function nextAudit(tenantId: string, audit: readonly ExperienceAuditEntry[], rec: StoredExperienceRecord): ExperienceAuditEntry {
  const prevAuditSha256 = audit.length > 0 ? audit[audit.length - 1].auditSha256 : EXPERIENCE_GENESIS_SHA256;
  const rest = {
    tenantId,
    auditSeq: audit.length + 1,
    namespaceKey: rec.namespaceKey,
    recordKey: rec.recordKey,
    version: rec.version,
    idempotencyKey: rec.idempotencyKey,
    recordSha256: rec.recordSha256,
    prevAuditSha256,
  };
  return { ...rest, auditSha256: computeAuditSha256(rest) };
}

// ---------------------------------------------------------------------------
// Deterministic non-ephemeral file-backed adapter
// ---------------------------------------------------------------------------

interface TenantFileState {
  readonly format: "aethel.enterprise-runtime.durable-file/1";
  readonly tenantId: string;
  readonly namespaceKey: string;
  readonly records: readonly StoredExperienceRecord[];
  readonly history: readonly StoredExperienceRecord[];
  readonly audit: readonly ExperienceAuditEntry[];
  readonly stateSha256: string;
}

function stateDigest(s: Omit<TenantFileState, "stateSha256">): string {
  return canonicalSha256(s);
}

function sleepMs(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export class FileDurableTenantExperienceStore implements DurableTenantExperienceStore {
  readonly backendKind = "durable-file" as const;
  readonly root: string;
  private closed = false;

  constructor(root: string) {
    const verdict = evaluateDurableStorageRoot(root);
    if (!verdict.ok) throw new DurableExperienceStoreError(verdict.code, verdict.reason);
    this.root = verdict.resolvedRoot;
  }

  private assertOpen(): void {
    if (this.closed) throw new DurableExperienceStoreError("STORE_CLOSED", "store instance is closed");
  }

  private tenantDir(tenantId: string): string {
    return path.join(this.root, tenantNamespaceKey(tenantId));
  }

  async ensureSchema(): Promise<void> {
    this.assertOpen();
    mkdirSync(this.root, { recursive: true });
  }

  private load(tenantId: string): TenantFileState {
    const file = path.join(this.tenantDir(tenantId), "state.json");
    if (!existsSync(file)) {
      const empty = {
        format: "aethel.enterprise-runtime.durable-file/1" as const,
        tenantId,
        namespaceKey: tenantNamespaceKey(tenantId),
        records: [],
        history: [],
        audit: [],
      };
      return { ...empty, stateSha256: stateDigest(empty) };
    }
    let parsed: TenantFileState;
    try {
      parsed = JSON.parse(readFileSync(file, "utf8")) as TenantFileState;
    } catch {
      throw new DurableExperienceStoreError("DURABLE_STATE_CORRUPT", "tenant state is not valid JSON");
    }
    const { stateSha256, ...rest } = parsed;
    if (stateDigest(rest) !== stateSha256) throw new DurableExperienceStoreError("DURABLE_STATE_TAMPERED", "tenant state digest mismatch");
    if (parsed.tenantId !== tenantId || parsed.namespaceKey !== tenantNamespaceKey(tenantId)) {
      throw new DurableExperienceStoreError("DURABLE_STATE_FOREIGN_TENANT", "tenant state belongs to another namespace");
    }
    return parsed;
  }

  private save(tenantId: string, state: Omit<TenantFileState, "stateSha256">): void {
    const dir = this.tenantDir(tenantId);
    mkdirSync(dir, { recursive: true });
    const full: TenantFileState = { ...state, stateSha256: stateDigest(state) };
    const tmp = path.join(dir, "state.json.next");
    const fd = openSync(tmp, "w");
    try {
      writeSync(fd, canonicalJson(full));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, path.join(dir, "state.json"));
  }

  private withTenantLock<T>(tenantId: string, fn: () => T): T {
    const dir = this.tenantDir(tenantId);
    mkdirSync(dir, { recursive: true });
    const lock = path.join(dir, "write.lock");
    const deadline = Date.now() + 10000;
    for (;;) {
      try {
        const fd = openSync(lock, "wx");
        closeSync(fd);
        break;
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code !== "EEXIST") throw err;
        try {
          if (Date.now() - statSync(lock).mtimeMs > 30000) unlinkSync(lock);
        } catch {
          // lock vanished between checks; retry
        }
        if (Date.now() > deadline) throw new DurableExperienceStoreError("LOCK_TIMEOUT", "tenant write lock not acquired");
        sleepMs(2);
      }
    }
    try {
      return fn();
    } finally {
      try {
        unlinkSync(lock);
      } catch {
        // already released
      }
    }
  }

  async put(input: PutExperienceInput): Promise<PutExperienceResult> {
    this.assertOpen();
    const v = validatePut(input);
    return this.withTenantLock(v.tenantId, () => {
      const s = this.load(v.tenantId);
      const current = s.records.find((r) => r.recordKey === v.recordKey) ?? null;
      const idemEntry = s.audit.find((e) => e.idempotencyKey === v.idempotencyKey) ?? null;
      const historical = idemEntry ? s.history.find((h) => h.recordKey === idemEntry.recordKey && h.version === idemEntry.version) ?? null : null;
      const decision = decidePut(v, current, idemEntry, historical);
      if ("outcome" in decision) return decision;
      const rec = sealRecord({
        tenantId: v.tenantId,
        recordKey: v.recordKey,
        version: decision.nextVersion,
        idempotencyKey: v.idempotencyKey,
        payload: v.payload,
        prevRecordSha256: decision.prevRecordSha256,
      });
      const audit = [...s.audit, nextAudit(v.tenantId, s.audit, rec)];
      const records = [...s.records.filter((r) => r.recordKey !== v.recordKey), rec];
      this.save(v.tenantId, {
        format: s.format,
        tenantId: s.tenantId,
        namespaceKey: s.namespaceKey,
        records,
        history: [...s.history, rec],
        audit,
      });
      return { outcome: "WRITTEN" as const, record: rec };
    });
  }

  async get(actingTenantId: string, tenantId: string, recordKey: string): Promise<StoredExperienceRecord | null> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    const k = validateReadKey(recordKey);
    return this.load(t).records.find((r) => r.recordKey === k) ?? null;
  }

  async list(actingTenantId: string, tenantId: string): Promise<readonly StoredExperienceRecord[]> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    return [...this.load(t).records].sort((a, b) => (a.recordKey < b.recordKey ? -1 : 1));
  }

  async readAudit(actingTenantId: string, tenantId: string): Promise<readonly ExperienceAuditEntry[]> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    return this.load(t).audit;
  }

  /** Full version history for a tenant (used by replay and integrity audits). */
  async readHistory(actingTenantId: string, tenantId: string): Promise<readonly StoredExperienceRecord[]> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    return this.load(t).history;
  }

  async verifyIntegrity(actingTenantId: string, tenantId: string): Promise<IntegrityReport> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    const s = this.load(t);
    const report = verifyTenantState(t, s.history, s.audit);
    const failures = [...report.failures];
    for (const r of s.records) {
      const h = s.history.find((x) => x.recordKey === r.recordKey && x.version === r.version);
      if (!h || h.recordSha256 !== r.recordSha256) failures.push("CURRENT_RECORD_NOT_IN_HISTORY:" + r.recordKey);
    }
    const current = [...s.records].sort((a, b) => (a.recordKey < b.recordKey ? -1 : 1));
    const auditHead = s.audit.length > 0 ? s.audit[s.audit.length - 1].auditSha256 : EXPERIENCE_GENESIS_SHA256;
    return {
      ...report,
      ok: failures.length === 0,
      failures,
      recordsChecked: s.records.length,
      tenantStateSha256: canonicalSha256({ tenantId: t, records: current.map((r) => r.recordSha256), auditHead }),
    };
  }

  /** Namespaces present on disk (for isolation audits; never returns record contents). */
  listNamespaceDirectories(): readonly string[] {
    if (!existsSync(this.root)) return [];
    return readdirSync(this.root).filter((n) => statSync(path.join(this.root, n)).isDirectory()).sort();
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}

// ---------------------------------------------------------------------------
// Neon / PostgreSQL adapter
// ---------------------------------------------------------------------------

interface RecordRow extends Record<string, unknown> {
  tenant_id: string;
  namespace_key: string;
  record_key: string;
  version: number | string;
  idempotency_key: string;
  payload_json: unknown;
  payload_sha256: string;
  record_sha256: string;
  record_seal_sha256: string;
  prev_record_sha256: string;
}

interface AuditRow extends Record<string, unknown> {
  tenant_id: string;
  audit_seq: number | string;
  namespace_key: string;
  record_key: string;
  version: number | string;
  idempotency_key: string;
  record_sha256: string;
  prev_audit_sha256: string;
  audit_sha256: string;
}

function parseJson(v: unknown): unknown {
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

function rowToRecord(row: RecordRow): StoredExperienceRecord {
  return {
    tenantId: row.tenant_id,
    namespaceKey: row.namespace_key,
    recordKey: row.record_key,
    version: Number(row.version),
    idempotencyKey: row.idempotency_key,
    payload: parseJson(row.payload_json),
    payloadSha256: row.payload_sha256,
    recordSealSha256: row.record_seal_sha256,
    prevRecordSha256: row.prev_record_sha256,
    recordSha256: row.record_sha256,
  };
}

function rowToAudit(row: AuditRow): ExperienceAuditEntry {
  return {
    tenantId: row.tenant_id,
    auditSeq: Number(row.audit_seq),
    namespaceKey: row.namespace_key,
    recordKey: row.record_key,
    version: Number(row.version),
    idempotencyKey: row.idempotency_key,
    recordSha256: row.record_sha256,
    prevAuditSha256: row.prev_audit_sha256,
    auditSha256: row.audit_sha256,
  };
}

const RECORD_COLUMNS =
  "tenant_id, namespace_key, record_key, version, idempotency_key, payload_json, payload_sha256, record_sha256, record_seal_sha256, prev_record_sha256";

export class NeonDurableTenantExperienceStore implements DurableTenantExperienceStore {
  readonly backendKind: DurableBackendKind;
  private schemaReady: Promise<void> | null = null;
  private closed = false;

  constructor(
    private readonly executor: SqlQueryExecutor,
    backendKind: DurableBackendKind = executor.backendKind === "neon-postgres" ? "neon-postgres" : "neon-sql-emulator",
  ) {
    this.backendKind = backendKind;
  }

  /**
   * Build a Neon adapter from a connection string. Fails closed when the string is missing or invalid.
   * The connection string is never included in errors or logs.
   */
  static async fromDatabaseUrl(databaseUrl: string | undefined): Promise<NeonDurableTenantExperienceStore> {
    const checked = checkDatabaseUrl(databaseUrl);
    if (!checked.ok) {
      throw new DurableExperienceStoreError("DATABASE_URL_INVALID", "database connection configuration " + checked.reason + " (fail-closed)");
    }
    const mod = await import("../cloud-persistence-neon/postgres-store");
    return new NeonDurableTenantExperienceStore(new mod.NeonPostgresExecutor(databaseUrl), "neon-postgres");
  }

  private assertOpen(): void {
    if (this.closed) throw new DurableExperienceStoreError("STORE_CLOSED", "store instance is closed");
  }

  async ensureSchema(): Promise<void> {
    this.assertOpen();
    if (!this.schemaReady) {
      this.schemaReady = this.executor
        .transaction(async (tx) => {
          await tx.query("SELECT pg_advisory_xact_lock($1)", [M625_SCHEMA_ADVISORY_LOCK_KEY]);
          for (const ddl of M625_SCHEMA_DDL) await tx.query(ddl);
        })
        .then(() => undefined)
        .catch((err: unknown) => {
          this.schemaReady = null;
          throw err;
        });
    }
    await this.schemaReady;
  }

  private async loadAudit(tx: SqlQueryExecutor, tenantId: string): Promise<ExperienceAuditEntry[]> {
    const res = await tx.query<AuditRow>(
      "SELECT tenant_id, audit_seq, namespace_key, record_key, version, idempotency_key, record_sha256, prev_audit_sha256, audit_sha256 FROM aethel_tenant_experience_audit WHERE tenant_id = $1 ORDER BY audit_seq ASC",
      [tenantId],
    );
    return res.rows.map(rowToAudit);
  }

  async put(input: PutExperienceInput): Promise<PutExperienceResult> {
    this.assertOpen();
    const v = validatePut(input);
    await this.ensureSchema();
    return this.executor.transaction(async (tx) => {
      await tx.query("SELECT pg_advisory_xact_lock($1)", [tenantLockKey(v.tenantId)]);
      const cur = await tx.query<RecordRow>(
        "SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 AND record_key = $2",
        [v.tenantId, v.recordKey],
      );
      const current = cur.rows.length > 0 ? rowToRecord(cur.rows[0]) : null;
      const audit = await this.loadAudit(tx, v.tenantId);
      const idemEntry = audit.find((e) => e.idempotencyKey === v.idempotencyKey) ?? null;
      let historical: StoredExperienceRecord | null = null;
      if (idemEntry) {
        if (current && current.recordKey === idemEntry.recordKey && current.version === idemEntry.version) historical = current;
        else {
          const h = await tx.query<RecordRow>(
            "SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 AND record_key = $2",
            [v.tenantId, idemEntry.recordKey],
          );
          const latest = h.rows.length > 0 ? rowToRecord(h.rows[0]) : null;
          historical = latest && latest.version === idemEntry.version ? latest : null;
          if (!historical && latest && latest.recordKey === idemEntry.recordKey) {
            // Older versions are not retained in the records table; replay is honored only for the current version.
            historical = null;
          }
        }
      }
      const decision = decidePut(v, current, idemEntry, historical);
      if ("outcome" in decision) return decision;
      if (idemEntry) throw new DurableExperienceStoreError("IDEMPOTENCY_KEY_REUSED", "idempotencyKey already bound");
      const rec = sealRecord({
        tenantId: v.tenantId,
        recordKey: v.recordKey,
        version: decision.nextVersion,
        idempotencyKey: v.idempotencyKey,
        payload: v.payload,
        prevRecordSha256: decision.prevRecordSha256,
      });
      await tx.query(
        "INSERT INTO aethel_tenant_experience_records (" + RECORD_COLUMNS + ") VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10) " +
          "ON CONFLICT (tenant_id, record_key) DO UPDATE SET namespace_key = EXCLUDED.namespace_key, version = EXCLUDED.version, idempotency_key = EXCLUDED.idempotency_key, payload_json = EXCLUDED.payload_json, payload_sha256 = EXCLUDED.payload_sha256, record_sha256 = EXCLUDED.record_sha256, record_seal_sha256 = EXCLUDED.record_seal_sha256, prev_record_sha256 = EXCLUDED.prev_record_sha256, updated_at = NOW()",
        [
          rec.tenantId,
          rec.namespaceKey,
          rec.recordKey,
          rec.version,
          rec.idempotencyKey,
          canonicalJson(rec.payload),
          rec.payloadSha256,
          rec.recordSha256,
          rec.recordSealSha256,
          rec.prevRecordSha256,
        ],
      );
      const a = nextAudit(v.tenantId, audit, rec);
      await tx.query(
        "INSERT INTO aethel_tenant_experience_audit (tenant_id, audit_seq, namespace_key, record_key, version, idempotency_key, record_sha256, prev_audit_sha256, audit_sha256) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [a.tenantId, a.auditSeq, a.namespaceKey, a.recordKey, a.version, a.idempotencyKey, a.recordSha256, a.prevAuditSha256, a.auditSha256],
      );
      return { outcome: "WRITTEN" as const, record: rec };
    });
  }

  async get(actingTenantId: string, tenantId: string, recordKey: string): Promise<StoredExperienceRecord | null> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    const k = validateReadKey(recordKey);
    await this.ensureSchema();
    const res = await this.executor.query<RecordRow>(
      "SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 AND record_key = $2",
      [t, k],
    );
    return res.rows.length > 0 ? rowToRecord(res.rows[0]) : null;
  }

  async list(actingTenantId: string, tenantId: string): Promise<readonly StoredExperienceRecord[]> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    await this.ensureSchema();
    const res = await this.executor.query<RecordRow>(
      "SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 ORDER BY record_key ASC",
      [t],
    );
    return res.rows.map(rowToRecord);
  }

  async readAudit(actingTenantId: string, tenantId: string): Promise<readonly ExperienceAuditEntry[]> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    await this.ensureSchema();
    return this.loadAudit(this.executor, t);
  }

  async verifyIntegrity(actingTenantId: string, tenantId: string): Promise<IntegrityReport> {
    this.assertOpen();
    const t = validateTenantScope(actingTenantId, tenantId);
    const records = await this.list(t, t);
    const audit = await this.readAudit(t, t);
    // The records table holds the current version of each key; audit must reference it as the head.
    const failures: string[] = [];
    const ns = tenantNamespaceKey(t);
    for (const r of records) {
      if (r.tenantId !== t || r.namespaceKey !== ns) failures.push("FOREIGN_TENANT_RECORD:" + r.recordKey);
      for (const f of recordIntegrityFailures(r)) failures.push(f + ":" + r.recordKey);
    }
    let prev = EXPERIENCE_GENESIS_SHA256;
    const seenIdem = new Set<string>();
    const latest = new Map<string, ExperienceAuditEntry>();
    audit.forEach((e, i) => {
      if (e.tenantId !== t || e.namespaceKey !== ns) failures.push("FOREIGN_TENANT_AUDIT:" + e.auditSeq);
      if (e.auditSeq !== i + 1) failures.push("AUDIT_SEQ_GAP:" + e.auditSeq);
      if (e.prevAuditSha256 !== prev) failures.push("AUDIT_CHAIN_BREAK:" + e.auditSeq);
      const { auditSha256, ...rest } = e;
      if (computeAuditSha256(rest) !== auditSha256) failures.push("AUDIT_SHA_MISMATCH:" + e.auditSeq);
      if (seenIdem.has(e.idempotencyKey)) failures.push("DUPLICATE_IDEMPOTENCY_KEY:" + e.idempotencyKey);
      seenIdem.add(e.idempotencyKey);
      prev = e.auditSha256;
      latest.set(e.recordKey, e);
    });
    for (const r of records) {
      const head = latest.get(r.recordKey);
      if (!head || head.version !== r.version || head.recordSha256 !== r.recordSha256) failures.push("CURRENT_RECORD_NOT_AUDIT_HEAD:" + r.recordKey);
    }
    for (const key of latest.keys()) if (!records.some((r) => r.recordKey === key)) failures.push("AUDIT_HEAD_WITHOUT_RECORD:" + key);
    return {
      tenantId: t,
      ok: failures.length === 0,
      recordsChecked: records.length,
      auditEntriesChecked: audit.length,
      failures,
      tenantStateSha256: canonicalSha256({ tenantId: t, records: records.map((r) => r.recordSha256), auditHead: prev }),
    };
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.executor.close) await this.executor.close();
  }
}

export function tenantLockKey(tenantId: string): number {
  return parseInt(tenantNamespaceKey(tenantId).slice(0, 12), 16) % 2147483647;
}

// ---------------------------------------------------------------------------
// Deterministic offline Neon SQL emulator (models only the M625 statements)
// ---------------------------------------------------------------------------

export class InMemoryTenantExperienceSqlEmulator implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  readonly records = new Map<string, RecordRow>();
  readonly audit: AuditRow[] = [];
  readonly executedSql: string[] = [];
  schemaBootstraps = 0;
  private chain: Promise<unknown> = Promise.resolve();

  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<{ rows: readonly Row[]; rowCount: number }> {
    return Promise.resolve(this.run<Row>(sql, params ?? []));
  }

  transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const snapRecords = new Map([...this.records].map(([k, v]) => [k, { ...v }] as const));
      const snapAudit = this.audit.map((a) => ({ ...a }));
      try {
        return await fn(this);
      } catch (err) {
        this.records.clear();
        for (const [k, v] of snapRecords) this.records.set(k, v);
        this.audit.length = 0;
        this.audit.push(...snapAudit);
        throw err;
      }
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  private run<Row extends Record<string, unknown>>(sql: string, p: readonly unknown[]): { rows: readonly Row[]; rowCount: number } {
    const n = sql.replace(/\s+/g, " ").trim();
    this.executedSql.push(n);
    const out = (rows: Record<string, unknown>[]) => ({ rows: rows as unknown as Row[], rowCount: rows.length });
    if (n.startsWith("SELECT pg_advisory_xact_lock")) return out([{ pg_advisory_xact_lock: "" }]);
    if (/^CREATE (TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS /.test(n)) {
      if (n.startsWith("CREATE TABLE IF NOT EXISTS aethel_tenant_experience_records")) this.schemaBootstraps += 1;
      return out([]);
    }
    if (n.startsWith("SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 AND record_key = $2")) {
      const row = this.records.get(String(p[0]) + "\u0000" + String(p[1]));
      return out(row ? [{ ...row }] : []);
    }
    if (n.startsWith("SELECT " + RECORD_COLUMNS + " FROM aethel_tenant_experience_records WHERE tenant_id = $1 ORDER BY")) {
      const rows = [...this.records.values()].filter((r) => r.tenant_id === p[0]).sort((a, b) => (a.record_key < b.record_key ? -1 : 1));
      return out(rows.map((r) => ({ ...r })));
    }
    if (n.startsWith("INSERT INTO aethel_tenant_experience_records")) {
      const row: RecordRow = {
        tenant_id: String(p[0]),
        namespace_key: String(p[1]),
        record_key: String(p[2]),
        version: Number(p[3]),
        idempotency_key: String(p[4]),
        payload_json: parseJson(p[5]),
        payload_sha256: String(p[6]),
        record_sha256: String(p[7]),
        record_seal_sha256: String(p[8]),
        prev_record_sha256: String(p[9]),
      };
      for (const r of this.records.values()) {
        if (r.tenant_id === row.tenant_id && r.idempotency_key === row.idempotency_key && r.record_key !== row.record_key) {
          throw new Error("duplicate key value violates unique constraint");
        }
      }
      this.records.set(row.tenant_id + "\u0000" + row.record_key, row);
      return { rows: [], rowCount: 1 };
    }
    if (n.startsWith("INSERT INTO aethel_tenant_experience_audit")) {
      if (this.audit.some((a) => a.tenant_id === p[0] && Number(a.audit_seq) === Number(p[1]))) throw new Error("duplicate audit seq");
      this.audit.push({
        tenant_id: String(p[0]),
        audit_seq: Number(p[1]),
        namespace_key: String(p[2]),
        record_key: String(p[3]),
        version: Number(p[4]),
        idempotency_key: String(p[5]),
        record_sha256: String(p[6]),
        prev_audit_sha256: String(p[7]),
        audit_sha256: String(p[8]),
      });
      return { rows: [], rowCount: 1 };
    }
    if (n.startsWith("SELECT tenant_id, audit_seq") && n.includes("FROM aethel_tenant_experience_audit WHERE tenant_id = $1")) {
      const rows = this.audit.filter((a) => a.tenant_id === p[0]).sort((a, b) => Number(a.audit_seq) - Number(b.audit_seq));
      return out(rows.map((r) => ({ ...r })));
    }
    throw new Error("emulator: unsupported statement");
  }
}

export function removeDurableTestRoot(root: string): void {
  const verdict = evaluateDurableStorageRoot(root);
  if (!verdict.ok) return;
  rmSync(verdict.resolvedRoot, { recursive: true, force: true });
}

export { DurableExperienceContractError, sha256Hex };
