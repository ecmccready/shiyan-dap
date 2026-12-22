/**
 * M197 - PilotDossierArchiveStore & deterministic M197InMemorySqlExecutor
 * Contract: aethel.commercial-launch-preflight/1
 *
 * Accepts any M185 SqlQueryExecutor: NeonPostgresExecutor for production Neon
 * Postgres (TLS-validated, fail-closed) or M197InMemorySqlExecutor for
 * deterministic offline/CI multi-instance verification.
 *
 * Never auto-applies DDL. Never logs or returns credentials or connection strings.
 */
import type { SqlQueryExecutor, SqlQueryResult } from "../cloud-persistence-neon";
import {
  COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
  CORE_NEON_TABLES,
  LaunchPreflightError,
  M197_ARCHIVE_SCHEMA_REL_PATH,
  M197_ARCHIVE_TABLES,
  PILOT_ARCHIVE_AUDIT_SCHEMA,
  PILOT_AUDIT_GENESIS_SHA256,
  canonicalSha256,
  verifyDigestHmac,
  type ArchivedPilotSummary,
  type PilotArchiveAuditAction,
  type PilotArchiveAuditEntry,
  type PilotArchiveAuditPayload,
  type PilotDossierArchivePayload,
  type SchemaReadinessSummary,
  type SealedPilotDossierArchiveRecord,
  type TablePresenceRow,
} from "./contract";

interface PilotDossierRow extends Record<string, unknown> {
  tenant_id: string;
  pilot_id: string;
  customer_label: string;
  epoch: number | string;
  record_json: unknown;
  record_sha256: string;
  dossier_sha256: string;
  archive_signature: string;
  prev_audit_sha256: string;
  audit_entry_count: number | string;
  updated_by_instance: string;
  updated_at: string | Date;
}

interface PilotAuditRow extends Record<string, unknown> {
  tenant_id: string;
  pilot_id: string;
  seq: number | string;
  epoch: number | string;
  prev_sha256: string;
  entry_sha256: string;
  entry_json: unknown;
  instance_id: string;
  recorded_at: string | Date;
}

interface TableNameRow extends Record<string, unknown> {
  table_name: string;
}

function parseJsonColumn(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  return value;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toInt(value: number | string): number {
  const n = typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isFinite(n) ? n : 0;
}

function extractArchivePayload(record: SealedPilotDossierArchiveRecord): PilotDossierArchivePayload {
  const payload: PilotDossierArchivePayload = {
    schema: record.schema,
    contract: record.contract,
    tenantId: record.tenantId,
    pilotId: record.pilotId,
    customerLabel: record.customerLabel,
    workloadKind: record.workloadKind,
    vertical: record.vertical,
    coreValueMetric: record.coreValueMetric,
    includeVirtualSiliconAnnex: record.includeVirtualSiliconAnnex,
    notes: record.notes,
    epoch: record.epoch,
    archivedByInstance: record.archivedByInstance,
    archivedAt: record.archivedAt,
    pipelineStages: record.pipelineStages,
    dossierSha256: record.dossierSha256,
    dossierSignature: record.dossierSignature,
    dossier: record.dossier,
    honestBoundaries: record.honestBoundaries,
    boundaryStrip: record.boundaryStrip,
  };
  return payload;
}

export function verifyPilotAuditChain(
  entries: readonly PilotArchiveAuditEntry[],
  expectedTenantId: string,
  expectedPilotId: string
): { readonly valid: boolean; readonly headSha256: string; readonly reason: string } {
  let prev = PILOT_AUDIT_GENESIS_SHA256;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.tenantId !== expectedTenantId || entry.pilotId !== expectedPilotId) {
      return { valid: false, headSha256: prev, reason: "AUDIT_SCOPE_MISMATCH" };
    }
    if (entry.seq !== i + 1) {
      return { valid: false, headSha256: prev, reason: "AUDIT_SEQ_GAP" };
    }
    if (entry.prevSha256 !== prev) {
      return { valid: false, headSha256: prev, reason: "AUDIT_PREV_HASH_MISMATCH" };
    }
    const { entrySha256, ...payload } = entry;
    const recomputed = canonicalSha256(payload);
    if (recomputed !== entrySha256) {
      return { valid: false, headSha256: prev, reason: "AUDIT_ENTRY_HASH_MISMATCH" };
    }
    prev = entrySha256;
  }
  return { valid: true, headSha256: prev, reason: "OK" };
}

export interface ArchiveCommitInput {
  readonly record: SealedPilotDossierArchiveRecord;
  readonly expectedEpoch: number;
  readonly instanceId: string;
  readonly auditAction: PilotArchiveAuditAction;
  readonly auditDetail: string;
  readonly recordedAt: string;
}

export interface ArchiveCommitResult {
  readonly tenantId: string;
  readonly pilotId: string;
  readonly epoch: number;
  readonly recordSha256: string;
  readonly dossierSha256: string;
  readonly auditSeq: number;
  readonly auditHeadSha256: string;
}

export interface LoadedPilotArchive {
  readonly record: SealedPilotDossierArchiveRecord;
  readonly epoch: number;
  readonly auditEntries: readonly PilotArchiveAuditEntry[];
  readonly auditHeadSha256: string;
  readonly updatedByInstance: string;
  readonly updatedAt: string;
}

export class PilotDossierArchiveStore {
  private readonly sql: SqlQueryExecutor;
  readonly backendKind: SqlQueryExecutor["backendKind"];

  constructor(sql: SqlQueryExecutor) {
    this.sql = sql;
    this.backendKind = sql.backendKind;
  }

  /**
   * Read-only inspection of the 12 core Neon tables + 2 additive M197 archive tables.
   * Never executes DDL and never exposes connection details.
   */
  async inspectSchemaTables(): Promise<SchemaReadinessSummary> {
    const allRequired = [...CORE_NEON_TABLES, ...M197_ARCHIVE_TABLES];
    const res = await this.sql.query<TableNameRow>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'aethel_%' ORDER BY table_name",
      []
    );
    const presentSet = new Set<string>(res.rows.map((r) => String(r.table_name)));
    const tables: TablePresenceRow[] = allRequired.map((tableName) => ({
      tableName,
      group: (CORE_NEON_TABLES as readonly string[]).includes(tableName) ? "CORE_NEON" : "M197_ARCHIVE",
      present: presentSet.has(tableName),
    }));
    const corePresentCount = tables.filter((t) => t.group === "CORE_NEON" && t.present).length;
    const archivePresentCount = tables.filter((t) => t.group === "M197_ARCHIVE" && t.present).length;
    const status: SchemaReadinessSummary["status"] =
      corePresentCount === CORE_NEON_TABLES.length && archivePresentCount === M197_ARCHIVE_TABLES.length
        ? "READY"
        : corePresentCount === CORE_NEON_TABLES.length
          ? "ARCHIVE_PENDING"
          : "PARTIAL_CORE";
    return {
      inspected: true,
      backendKind: this.backendKind,
      status,
      corePresentCount,
      coreRequiredCount: CORE_NEON_TABLES.length,
      archivePresentCount,
      archiveRequiredCount: M197_ARCHIVE_TABLES.length,
      schemaAutoApplied: false,
      archiveSchemaRelPath: M197_ARCHIVE_SCHEMA_REL_PATH,
      tables,
    };
  }

  async archivePilotDossier(input: ArchiveCommitInput): Promise<ArchiveCommitResult> {
    const { record, expectedEpoch, instanceId, auditAction, auditDetail, recordedAt } = input;
    if (!Number.isInteger(expectedEpoch) || expectedEpoch < 0) {
      throw new LaunchPreflightError("INVALID_REQUEST", "expectedEpoch must be a non-negative integer.", 422);
    }
    const recomputed = canonicalSha256(extractArchivePayload(record));
    if (recomputed !== record.recordSha256) {
      throw new LaunchPreflightError(
        "ARCHIVE_TAMPER_DETECTED",
        "Refusing to archive pilot dossier whose recordSha256 does not match its payload.",
        422
      );
    }

    return this.sql.transaction(async (tx) => {
      const existing = await tx.query<PilotDossierRow>(
        "SELECT tenant_id, pilot_id, customer_label, epoch, record_json, record_sha256, dossier_sha256, archive_signature, prev_audit_sha256, audit_entry_count, updated_by_instance, updated_at FROM aethel_m197_pilot_dossiers WHERE tenant_id = $1 AND pilot_id = $2",
        [record.tenantId, record.pilotId]
      );
      const currentRow = existing.rows[0] ?? null;
      const currentEpoch = currentRow ? toInt(currentRow.epoch) : 0;
      if (currentEpoch !== expectedEpoch) {
        throw new LaunchPreflightError(
          "EXPECTED_EPOCH_MISMATCH",
          "Optimistic concurrency fence rejected stale writer.",
          409,
          { expectedEpoch, observedEpoch: currentEpoch }
        );
      }
      const nextEpoch = currentEpoch + 1;
      if (record.epoch !== nextEpoch) {
        throw new LaunchPreflightError(
          "INVALID_REQUEST",
          "Record epoch must equal expectedEpoch + 1.",
          422,
          { expectedNextEpoch: nextEpoch, recordEpoch: record.epoch }
        );
      }

      const prevAuditSha256 = currentRow ? String(currentRow.prev_audit_sha256) : PILOT_AUDIT_GENESIS_SHA256;
      const nextSeq = currentRow ? toInt(currentRow.audit_entry_count) + 1 : 1;

      const auditPayload: PilotArchiveAuditPayload = {
        schema: PILOT_ARCHIVE_AUDIT_SCHEMA,
        contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
        tenantId: record.tenantId,
        pilotId: record.pilotId,
        seq: nextSeq,
        epoch: nextEpoch,
        instanceId,
        action: auditAction,
        recordSha256: record.recordSha256,
        dossierSha256: record.dossierSha256,
        detail: auditDetail,
        recordedAt,
        prevSha256: prevAuditSha256,
      };
      const entrySha256 = canonicalSha256(auditPayload);
      const auditEntry: PilotArchiveAuditEntry = { ...auditPayload, entrySha256 };

      if (!currentRow) {
        await tx.query(
          "INSERT INTO aethel_m197_pilot_dossiers (tenant_id, pilot_id, customer_label, epoch, record_json, record_sha256, dossier_sha256, archive_signature, prev_audit_sha256, audit_entry_count, updated_by_instance, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12)",
          [
            record.tenantId,
            record.pilotId,
            record.customerLabel,
            nextEpoch,
            JSON.stringify(record),
            record.recordSha256,
            record.dossierSha256,
            record.archiveSignature,
            entrySha256,
            nextSeq,
            instanceId,
            recordedAt,
          ]
        );
      } else {
        await tx.query(
          "UPDATE aethel_m197_pilot_dossiers SET customer_label = $3, epoch = $4, record_json = $5::jsonb, record_sha256 = $6, dossier_sha256 = $7, archive_signature = $8, prev_audit_sha256 = $9, audit_entry_count = $10, updated_by_instance = $11, updated_at = $12 WHERE tenant_id = $1 AND pilot_id = $2 AND epoch = $13",
          [
            record.tenantId,
            record.pilotId,
            record.customerLabel,
            nextEpoch,
            JSON.stringify(record),
            record.recordSha256,
            record.dossierSha256,
            record.archiveSignature,
            entrySha256,
            nextSeq,
            instanceId,
            recordedAt,
            expectedEpoch,
          ]
        );
      }

      await tx.query(
        "INSERT INTO aethel_m197_pilot_audit_entries (tenant_id, pilot_id, seq, epoch, prev_sha256, entry_sha256, entry_json, instance_id, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)",
        [
          record.tenantId,
          record.pilotId,
          nextSeq,
          nextEpoch,
          prevAuditSha256,
          entrySha256,
          JSON.stringify(auditEntry),
          instanceId,
          recordedAt,
        ]
      );

      return {
        tenantId: record.tenantId,
        pilotId: record.pilotId,
        epoch: nextEpoch,
        recordSha256: record.recordSha256,
        dossierSha256: record.dossierSha256,
        auditSeq: nextSeq,
        auditHeadSha256: entrySha256,
      };
    });
  }

  async loadAndVerifyPilotDossier(input: {
    readonly tenantId: string;
    readonly pilotId: string;
    readonly signingSecret: string | null;
  }): Promise<LoadedPilotArchive> {
    const { tenantId, pilotId, signingSecret } = input;
    const res = await this.sql.query<PilotDossierRow>(
      "SELECT tenant_id, pilot_id, customer_label, epoch, record_json, record_sha256, dossier_sha256, archive_signature, prev_audit_sha256, audit_entry_count, updated_by_instance, updated_at FROM aethel_m197_pilot_dossiers WHERE tenant_id = $1 AND pilot_id = $2",
      [tenantId, pilotId]
    );
    const row = res.rows[0];
    if (!row) {
      throw new LaunchPreflightError("ARCHIVE_NOT_FOUND", "Archived pilot dossier not found for tenant.", 404, {
        tenantId,
        pilotId,
      });
    }

    const parsed = parseJsonColumn(row.record_json) as SealedPilotDossierArchiveRecord | null;
    if (!parsed || typeof parsed !== "object" || parsed.tenantId !== tenantId || parsed.pilotId !== pilotId) {
      throw new LaunchPreflightError("ARCHIVE_TAMPER_DETECTED", "Stored pilot dossier envelope is malformed or cross-tenant.", 500);
    }

    const recomputed = canonicalSha256(extractArchivePayload(parsed));
    if (recomputed !== parsed.recordSha256 || recomputed !== String(row.record_sha256)) {
      throw new LaunchPreflightError("ARCHIVE_TAMPER_DETECTED", "Stored pilot dossier SHA-256 mismatch.", 500);
    }

    if (String(row.archive_signature) !== parsed.archiveSignature) {
      throw new LaunchPreflightError("ARCHIVE_SIGNATURE_INVALID", "Stored archive signature column mismatch.", 500);
    }

    if (signingSecret && !verifyDigestHmac(parsed.recordSha256, parsed.archiveSignature, signingSecret)) {
      throw new LaunchPreflightError("ARCHIVE_SIGNATURE_INVALID", "Archive HMAC-SHA256 signature verification failed.", 500);
    }

    const auditRes = await this.sql.query<PilotAuditRow>(
      "SELECT tenant_id, pilot_id, seq, epoch, prev_sha256, entry_sha256, entry_json, instance_id, recorded_at FROM aethel_m197_pilot_audit_entries WHERE tenant_id = $1 AND pilot_id = $2 ORDER BY seq ASC",
      [tenantId, pilotId]
    );
    const auditEntries: PilotArchiveAuditEntry[] = auditRes.rows.map((ar) => {
      const entry = parseJsonColumn(ar.entry_json) as PilotArchiveAuditEntry | null;
      if (!entry || typeof entry !== "object") {
        throw new LaunchPreflightError("ARCHIVE_AUDIT_CHAIN_BROKEN", "Audit entry JSON is malformed.", 500);
      }
      if (String(ar.entry_sha256) !== entry.entrySha256 || String(ar.prev_sha256) !== entry.prevSha256) {
        throw new LaunchPreflightError("ARCHIVE_AUDIT_CHAIN_BROKEN", "Audit row hash columns disagree with JSON payload.", 500);
      }
      return entry;
    });

    const chainCheck = verifyPilotAuditChain(auditEntries, tenantId, pilotId);
    if (!chainCheck.valid) {
      throw new LaunchPreflightError("ARCHIVE_AUDIT_CHAIN_BROKEN", "Pilot archive audit hash chain failed verification.", 500, {
        reason: chainCheck.reason,
      });
    }
    if (auditEntries.length !== toInt(row.audit_entry_count) || chainCheck.headSha256 !== String(row.prev_audit_sha256)) {
      throw new LaunchPreflightError("ARCHIVE_AUDIT_CHAIN_BROKEN", "Pilot archive head hash or count mismatch.", 500);
    }

    return {
      record: parsed,
      epoch: toInt(row.epoch),
      auditEntries,
      auditHeadSha256: chainCheck.headSha256,
      updatedByInstance: String(row.updated_by_instance),
      updatedAt: toIsoString(row.updated_at),
    };
  }

  async listTenantPilots(tenantId: string): Promise<readonly ArchivedPilotSummary[]> {
    const res = await this.sql.query<PilotDossierRow>(
      "SELECT tenant_id, pilot_id, customer_label, epoch, record_json, record_sha256, dossier_sha256, archive_signature, prev_audit_sha256, audit_entry_count, updated_by_instance, updated_at FROM aethel_m197_pilot_dossiers WHERE tenant_id = $1 ORDER BY updated_at DESC",
      [tenantId]
    );
    return res.rows.map((r) => ({
      tenantId: String(r.tenant_id),
      pilotId: String(r.pilot_id),
      customerLabel: String(r.customer_label),
      epoch: toInt(r.epoch),
      recordSha256: String(r.record_sha256),
      dossierSha256: String(r.dossier_sha256),
      auditEntryCount: toInt(r.audit_entry_count),
      updatedByInstance: String(r.updated_by_instance),
      updatedAt: toIsoString(r.updated_at),
    }));
  }
}

// ---------------------------------------------------------------------------
// Deterministic In-Memory Transactional SQL Executor (for offline/CI verification)
// ---------------------------------------------------------------------------

interface InMemoryState {
  dossiers: Map<string, PilotDossierRow>;
  audits: Map<string, PilotAuditRow[]>;
  tables: Set<string>;
}

function cloneState(s: InMemoryState): InMemoryState {
  const dossiers = new Map<string, PilotDossierRow>();
  for (const [k, v] of s.dossiers.entries()) {
    dossiers.set(k, { ...v });
  }
  const audits = new Map<string, PilotAuditRow[]>();
  for (const [k, list] of s.audits.entries()) {
    audits.set(k, list.map((item) => ({ ...item })));
  }
  return { dossiers, audits, tables: new Set(s.tables) };
}

export class M197InMemorySqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private state: InMemoryState;

  constructor(options?: { readonly includeM197ArchiveTables?: boolean }) {
    const tables = new Set<string>([...CORE_NEON_TABLES]);
    if (options?.includeM197ArchiveTables !== false) {
      for (const t of M197_ARCHIVE_TABLES) tables.add(t);
    }
    this.state = {
      dossiers: new Map(),
      audits: new Map(),
      tables,
    };
  }

  private key(tenantId: string, pilotId: string): string {
    return tenantId + "::" + pilotId;
  }

  /** Test-only helper to simulate single-bit storage tampering for fail-closed checks. */
  mutateRawDossierForTamperTest(
    tenantId: string,
    pilotId: string,
    mutator: (row: PilotDossierRow) => void
  ): void {
    const row = this.state.dossiers.get(this.key(tenantId, pilotId));
    if (row) mutator(row);
  }

  /** Test-only helper to simulate audit-log tampering for fail-closed checks. */
  mutateRawAuditForTamperTest(
    tenantId: string,
    pilotId: string,
    mutator: (rows: PilotAuditRow[]) => void
  ): void {
    const rows = this.state.audits.get(this.key(tenantId, pilotId));
    if (rows) mutator(rows);
  }

  private execAgainst<Row extends Record<string, unknown>>(
    target: InMemoryState,
    sql: string,
    params: readonly unknown[] = []
  ): SqlQueryResult<Row> {
    const normalized = sql.replace(/\s+/g, " ").trim();

    if (normalized.startsWith("SELECT table_name FROM information_schema.tables")) {
      const rows = Array.from(target.tables)
        .sort()
        .map((table_name) => ({ table_name })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.includes("FROM aethel_m197_pilot_dossiers WHERE tenant_id = $1 AND pilot_id = $2")) {
      const row = target.dossiers.get(this.key(String(params[0]), String(params[1])));
      const rows = row ? ([{ ...row }] as unknown as Row[]) : [];
      return { rows, rowCount: rows.length };
    }

    if (normalized.includes("FROM aethel_m197_pilot_dossiers WHERE tenant_id = $1 ORDER BY")) {
      const tenantId = String(params[0]);
      const rows = Array.from(target.dossiers.values())
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .map((r) => ({ ...r })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("INSERT INTO aethel_m197_pilot_dossiers")) {
      const tenant_id = String(params[0]);
      const pilot_id = String(params[1]);
      const row: PilotDossierRow = {
        tenant_id,
        pilot_id,
        customer_label: String(params[2]),
        epoch: Number(params[3]),
        record_json: String(params[4]),
        record_sha256: String(params[5]),
        dossier_sha256: String(params[6]),
        archive_signature: String(params[7]),
        prev_audit_sha256: String(params[8]),
        audit_entry_count: Number(params[9]),
        updated_by_instance: String(params[10]),
        updated_at: String(params[11]),
      };
      target.dossiers.set(this.key(tenant_id, pilot_id), row);
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("UPDATE aethel_m197_pilot_dossiers")) {
      const tenant_id = String(params[0]);
      const pilot_id = String(params[1]);
      const k = this.key(tenant_id, pilot_id);
      const existing = target.dossiers.get(k);
      const expectedEpoch = Number(params[12]);
      if (!existing || Number(existing.epoch) !== expectedEpoch) {
        return { rows: [], rowCount: 0 };
      }
      target.dossiers.set(k, {
        tenant_id,
        pilot_id,
        customer_label: String(params[2]),
        epoch: Number(params[3]),
        record_json: String(params[4]),
        record_sha256: String(params[5]),
        dossier_sha256: String(params[6]),
        archive_signature: String(params[7]),
        prev_audit_sha256: String(params[8]),
        audit_entry_count: Number(params[9]),
        updated_by_instance: String(params[10]),
        updated_at: String(params[11]),
      });
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO aethel_m197_pilot_audit_entries")) {
      const tenant_id = String(params[0]);
      const pilot_id = String(params[1]);
      const k = this.key(tenant_id, pilot_id);
      const list = target.audits.get(k) ?? [];
      list.push({
        tenant_id,
        pilot_id,
        seq: Number(params[2]),
        epoch: Number(params[3]),
        prev_sha256: String(params[4]),
        entry_sha256: String(params[5]),
        entry_json: String(params[6]),
        instance_id: String(params[7]),
        recorded_at: String(params[8]),
      });
      target.audits.set(k, list);
      return { rows: [], rowCount: 1 };
    }

    if (normalized.includes("FROM aethel_m197_pilot_audit_entries WHERE tenant_id = $1 AND pilot_id = $2")) {
      const list = target.audits.get(this.key(String(params[0]), String(params[1]))) ?? [];
      const rows = list
        .slice()
        .sort((a, b) => Number(a.seq) - Number(b.seq))
        .map((r) => ({ ...r })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    throw new Error("M197InMemorySqlExecutor: unsupported SQL statement: " + normalized);
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    return this.execAgainst<Row>(this.state, sql, params);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const working = cloneState(this.state);
    const txExecutor: SqlQueryExecutor = {
      backendKind: this.backendKind,
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params?: readonly unknown[]
      ) => this.execAgainst<Row>(working, sql, params),
      transaction: async <U>(inner: (innerTx: SqlQueryExecutor) => Promise<U>) => inner(txExecutor),
    };
    const result = await fn(txExecutor);
    this.state = working;
    return result;
  }
}
