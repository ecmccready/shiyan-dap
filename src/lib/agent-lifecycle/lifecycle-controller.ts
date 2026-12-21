/**
 * M186 - Managed Agent & Workbench Lifecycle Controller & Cloud Store
 * (aethel.agent-lifecycle/1).
 *
 * Implements:
 *   1. Deterministic SHA-256 sealing & verification for Workbench records,
 *      hash-chained lifecycle audit trails, tenant snapshots, and evidence bundles.
 *   2. LifecycleCloudStore backed by SqlQueryExecutor (Neon Postgres or
 *      InMemoryLifecycleSqlExecutor) or atomic filesystem fallback.
 *   3. AgentLifecycleController enforcing the strict state machine,
 *      drain-before-retire in-flight guards, terminal RETIRED immutability,
 *      isolated failover provisioning, and lifecycle-aware routing.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SqlQueryResult } from "../cloud-persistence-neon";
import {
  AGENT_LIFECYCLE_AUDIT_SCHEMA,
  AGENT_LIFECYCLE_CONTRACT,
  LIFECYCLE_AUDIT_GENESIS,
  LifecycleError,
  type AgentPrincipal,
  type CpuFamilyId,
  type HydratedTenantLifecycleState,
  type LifecycleAuditEntry,
  type LifecycleAuditEntryPayload,
  type LifecycleAuditEventKind,
  type LifecycleEvidenceBundle,
  type LifecycleEvidencePayload,
  type LifecycleStateCounts,
  type ManagedWorkbenchPayload,
  type ManagedWorkbenchRecord,
  type SqlQueryExecutor,
  type TenantLifecycleSnapshot,
  type TenantLifecycleSnapshotPayload,
  type WorkbenchLifecycleAction,
  type WorkbenchLifecycleState,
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

export function sha256Canonical(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalize(value)).digest("hex");
}

export function sealWorkbench(payload: ManagedWorkbenchPayload): ManagedWorkbenchRecord {
  const normalized: ManagedWorkbenchPayload = {
    workbenchId: payload.workbenchId,
    tenantId: payload.tenantId,
    familyIds: Object.freeze([...payload.familyIds]),
    state: payload.state,
    inFlightCount: payload.inFlightCount,
    activeInFlightMarkers: Object.freeze([...payload.activeInFlightMarkers]),
    replacedByWorkbenchId: payload.replacedByWorkbenchId,
    replacesWorkbenchId: payload.replacesWorkbenchId,
    provisionedAt: payload.provisionedAt,
    updatedAt: payload.updatedAt,
    lastTransitionReason: payload.lastTransitionReason,
    lastTransitionBy: payload.lastTransitionBy,
    executedIntents: payload.executedIntents,
    verifiedOutcomes: payload.verifiedOutcomes,
    totalComputeMs: payload.totalComputeMs,
  };
  return Object.freeze({
    ...normalized,
    stateSha256: sha256Canonical(normalized),
  });
}

export function verifyWorkbenchSeal(record: ManagedWorkbenchRecord): boolean {
  const payload: ManagedWorkbenchPayload = {
    workbenchId: record.workbenchId,
    tenantId: record.tenantId,
    familyIds: record.familyIds,
    state: record.state,
    inFlightCount: record.inFlightCount,
    activeInFlightMarkers: record.activeInFlightMarkers,
    replacedByWorkbenchId: record.replacedByWorkbenchId,
    replacesWorkbenchId: record.replacesWorkbenchId,
    provisionedAt: record.provisionedAt,
    updatedAt: record.updatedAt,
    lastTransitionReason: record.lastTransitionReason,
    lastTransitionBy: record.lastTransitionBy,
    executedIntents: record.executedIntents,
    verifiedOutcomes: record.verifiedOutcomes,
    totalComputeMs: record.totalComputeMs,
  };
  return sha256Canonical(payload) === record.stateSha256;
}

export function sealAuditEntry(payload: LifecycleAuditEntryPayload): LifecycleAuditEntry {
  return Object.freeze({
    ...payload,
    entrySha256: sha256Canonical(payload),
  });
}

export function verifyAuditChain(entries: readonly LifecycleAuditEntry[]): {
  readonly ok: boolean;
  readonly headSha256: string;
  readonly errorDetail: string | null;
} {
  let prev: string = LIFECYCLE_AUDIT_GENESIS;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.seq !== i + 1) {
      return {
        ok: false,
        headSha256: prev,
        errorDetail: "Unexpected lifecycle audit sequence at index " + String(i),
      };
    }
    if (entry.prevSha256 !== prev) {
      return {
        ok: false,
        headSha256: prev,
        errorDetail: "Lifecycle audit prevSha256 chain break at seq " + String(entry.seq),
      };
    }
    const payload: LifecycleAuditEntryPayload = {
      schema: entry.schema,
      seq: entry.seq,
      epoch: entry.epoch,
      tenantId: entry.tenantId,
      workbenchId: entry.workbenchId,
      eventKind: entry.eventKind,
      fromState: entry.fromState,
      toState: entry.toState,
      actorAgentId: entry.actorAgentId,
      actorRole: entry.actorRole,
      reason: entry.reason,
      replacementWorkbenchId: entry.replacementWorkbenchId,
      recordedAt: entry.recordedAt,
      prevSha256: entry.prevSha256,
    };
    const recomputed = sha256Canonical(payload);
    if (recomputed !== entry.entrySha256) {
      return {
        ok: false,
        headSha256: prev,
        errorDetail: "Lifecycle audit entry SHA-256 mismatch at seq " + String(entry.seq),
      };
    }
    prev = entry.entrySha256;
  }
  return { ok: true, headSha256: prev, errorDetail: null };
}

export function sealSnapshot(payload: TenantLifecycleSnapshotPayload): TenantLifecycleSnapshot {
  return Object.freeze({
    ...payload,
    snapshotSha256: sha256Canonical(payload),
  });
}

export function verifySnapshotSeal(snapshot: TenantLifecycleSnapshot): boolean {
  const payload: TenantLifecycleSnapshotPayload = {
    tenantId: snapshot.tenantId,
    lifecycleEpoch: snapshot.lifecycleEpoch,
    auditHeadSha256: snapshot.auditHeadSha256,
    updatedAt: snapshot.updatedAt,
    workbenches: snapshot.workbenches,
  };
  return sha256Canonical(payload) === snapshot.snapshotSha256;
}

export function sealLifecycleEvidenceBundle(
  payload: LifecycleEvidencePayload
): LifecycleEvidenceBundle {
  return Object.freeze({
    ...payload,
    bundleSha256: sha256Canonical(payload),
  });
}

export function verifyLifecycleEvidenceBundle(bundle: LifecycleEvidenceBundle): boolean {
  const { bundleSha256, ...payload } = bundle;
  return sha256Canonical(payload) === bundleSha256;
}

export function computeCountsByState(
  workbenches: readonly ManagedWorkbenchRecord[]
): LifecycleStateCounts {
  const counts = {
    PROVISIONED: 0,
    ACTIVE: 0,
    PAUSED: 0,
    DRAINING: 0,
    QUARANTINED: 0,
    RETIRED: 0,
  };
  for (const wb of workbenches) {
    counts[wb.state] += 1;
  }
  return Object.freeze(counts);
}

// ---------------------------------------------------------------------------
// Lifecycle Persistence Backends (SQL + Atomic Filesystem Fallback)
// ---------------------------------------------------------------------------

export interface LifecycleSnapshotRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly lifecycle_epoch: number;
  readonly audit_head_sha256: string;
  readonly snapshot_sha256: string;
  readonly snapshot_json: TenantLifecycleSnapshot;
  readonly updated_at: string;
}

export interface LifecycleAuditRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly seq: number;
  readonly epoch: number;
  readonly prev_sha256: string;
  readonly entry_sha256: string;
  readonly entry_json: LifecycleAuditEntry;
}

interface InMemoryLifecycleTables {
  snapshots: Map<string, LifecycleSnapshotRow>;
  audit: Map<string, LifecycleAuditRow>;
}

function cloneLifecycleTables(tables: InMemoryLifecycleTables): InMemoryLifecycleTables {
  return {
    snapshots: new Map(
      Array.from(tables.snapshots.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
    audit: new Map(
      Array.from(tables.audit.entries()).map(([k, v]) => [k, structuredClone(v)])
    ),
  };
}

export class InMemoryLifecycleSqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private tables: InMemoryLifecycleTables = {
    snapshots: new Map(),
    audit: new Map(),
  };

  tamperSnapshotRow(
    tenantId: string,
    mutator: (row: LifecycleSnapshotRow) => LifecycleSnapshotRow
  ): void {
    const existing = this.tables.snapshots.get(tenantId);
    if (!existing) throw new Error("No lifecycle snapshot row to tamper for tenant " + tenantId);
    this.tables.snapshots.set(tenantId, mutator(structuredClone(existing)));
  }

  peekSnapshotRow(tenantId: string): LifecycleSnapshotRow | null {
    const row = this.tables.snapshots.get(tenantId);
    return row ? structuredClone(row) : null;
  }

  restoreSnapshotRow(tenantId: string, row: LifecycleSnapshotRow): void {
    this.tables.snapshots.set(tenantId, structuredClone(row));
  }

  tamperAuditRow(
    tenantId: string,
    seq: number,
    mutator: (row: LifecycleAuditRow) => LifecycleAuditRow
  ): void {
    const key = tenantId + ":" + String(seq);
    const existing = this.tables.audit.get(key);
    if (!existing) throw new Error("No lifecycle audit row to tamper for " + key);
    this.tables.audit.set(key, mutator(structuredClone(existing)));
  }

  peekAuditRow(tenantId: string, seq: number): LifecycleAuditRow | null {
    const row = this.tables.audit.get(tenantId + ":" + String(seq));
    return row ? structuredClone(row) : null;
  }

  restoreAuditRow(tenantId: string, seq: number, row: LifecycleAuditRow): void {
    this.tables.audit.set(tenantId + ":" + String(seq), structuredClone(row));
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = []
  ): Promise<SqlQueryResult<Row>> {
    return this.executeOnTables<Row>(this.tables, sql, params);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const working = cloneLifecycleTables(this.tables);
    const txExec: SqlQueryExecutor = {
      backendKind: this.backendKind,
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params: readonly unknown[] = []
      ): Promise<SqlQueryResult<Row>> => this.executeOnTables<Row>(working, sql, params),
      transaction: async <U>(nested: (t: SqlQueryExecutor) => Promise<U>): Promise<U> =>
        nested(txExec),
    };
    const result = await fn(txExec);
    this.tables = working;
    return result;
  }

  private async executeOnTables<Row extends Record<string, unknown>>(
    tables: InMemoryLifecycleTables,
    sql: string,
    params: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    const normalized = sql.replace(/\s+/g, " ").trim();

    if (normalized.startsWith("CREATE TABLE IF NOT EXISTS")) {
      return { rows: [], rowCount: 0 };
    }

    if (
      normalized.startsWith(
        "SELECT tenant_id, lifecycle_epoch, audit_head_sha256, snapshot_sha256, snapshot_json, updated_at FROM aethel_m186_lifecycle_snapshots WHERE tenant_id = $1"
      )
    ) {
      const tenantId = String(params[0]);
      const row = tables.snapshots.get(tenantId);
      return {
        rows: row ? ([structuredClone(row)] as unknown as Row[]) : [],
        rowCount: row ? 1 : 0,
      };
    }

    if (
      normalized.startsWith(
        "SELECT tenant_id, seq, epoch, prev_sha256, entry_sha256, entry_json FROM aethel_m186_lifecycle_audit WHERE tenant_id = $1 ORDER BY seq ASC"
      )
    ) {
      const tenantId = String(params[0]);
      const rows = Array.from(tables.audit.values())
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => a.seq - b.seq)
        .map((r) => structuredClone(r));
      return {
        rows: rows as unknown as Row[],
        rowCount: rows.length,
      };
    }

    if (normalized.startsWith("INSERT INTO aethel_m186_lifecycle_snapshots")) {
      const tenantId = String(params[0]);
      const epoch = Number(params[1]);
      const auditHeadSha256 = String(params[2]);
      const snapshotSha256 = String(params[3]);
      const snapshotJson =
        typeof params[4] === "string"
          ? (JSON.parse(params[4]) as TenantLifecycleSnapshot)
          : (structuredClone(params[4]) as TenantLifecycleSnapshot);
      const updatedAt = String(params[5]);
      tables.snapshots.set(tenantId, {
        tenant_id: tenantId,
        lifecycle_epoch: epoch,
        audit_head_sha256: auditHeadSha256,
        snapshot_sha256: snapshotSha256,
        snapshot_json: snapshotJson,
        updated_at: updatedAt,
      });
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO aethel_m186_lifecycle_audit")) {
      const tenantId = String(params[0]);
      const seq = Number(params[1]);
      const epoch = Number(params[2]);
      const prevSha256 = String(params[3]);
      const entrySha256 = String(params[4]);
      const entryJson =
        typeof params[5] === "string"
          ? (JSON.parse(params[5]) as LifecycleAuditEntry)
          : (structuredClone(params[5]) as LifecycleAuditEntry);
      const key = tenantId + ":" + String(seq);
      if (!tables.audit.has(key)) {
        tables.audit.set(key, {
          tenant_id: tenantId,
          seq,
          epoch,
          prev_sha256: prevSha256,
          entry_sha256: entrySha256,
          entry_json: entryJson,
        });
      }
      return { rows: [], rowCount: 1 };
    }

    throw new Error("Unsupported M186 in-memory lifecycle SQL query: " + normalized);
  }
}

export interface LifecyclePersistenceStore {
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql" | "atomic-filesystem";
  hydrateTenant(tenantId: string): Promise<HydratedTenantLifecycleState>;
  commitTenantState(input: {
    readonly tenantId: string;
    readonly expectedEpoch: number;
    readonly snapshot: TenantLifecycleSnapshot;
    readonly newAuditEntries: readonly LifecycleAuditEntry[];
  }): Promise<void>;
}

export class SqlLifecycleCloudStore implements LifecyclePersistenceStore {
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  private readonly sql: SqlQueryExecutor;
  private tablesReady = false;

  constructor(sql: SqlQueryExecutor) {
    this.sql = sql;
    this.backendKind = sql.backendKind;
  }

  private async ensureTables(): Promise<void> {
    if (this.tablesReady) return;
    await this.sql.query(
      "CREATE TABLE IF NOT EXISTS aethel_m186_lifecycle_snapshots (tenant_id TEXT PRIMARY KEY, lifecycle_epoch INTEGER NOT NULL, audit_head_sha256 TEXT NOT NULL, snapshot_sha256 TEXT NOT NULL, snapshot_json JSONB NOT NULL, updated_at TEXT NOT NULL)"
    );
    await this.sql.query(
      "CREATE TABLE IF NOT EXISTS aethel_m186_lifecycle_audit (tenant_id TEXT NOT NULL, seq INTEGER NOT NULL, epoch INTEGER NOT NULL, prev_sha256 TEXT NOT NULL, entry_sha256 TEXT NOT NULL, entry_json JSONB NOT NULL, PRIMARY KEY (tenant_id, seq))"
    );
    this.tablesReady = true;
  }

  async hydrateTenant(tenantId: string): Promise<HydratedTenantLifecycleState> {
    await this.ensureTables();
    const snapRes = await this.sql.query<LifecycleSnapshotRow>(
      "SELECT tenant_id, lifecycle_epoch, audit_head_sha256, snapshot_sha256, snapshot_json, updated_at FROM aethel_m186_lifecycle_snapshots WHERE tenant_id = $1",
      [tenantId]
    );
    if (snapRes.rows.length === 0) {
      return {
        tenantId,
        exists: false,
        lifecycleEpoch: 0,
        workbenches: [],
        auditEntries: [],
        auditHeadSha256: LIFECYCLE_AUDIT_GENESIS,
        updatedAt: null,
      };
    }

    const row = snapRes.rows[0];
    const snapshot: TenantLifecycleSnapshot =
      typeof row.snapshot_json === "string"
        ? (JSON.parse(row.snapshot_json) as TenantLifecycleSnapshot)
        : row.snapshot_json;

    if (
      snapshot.snapshotSha256 !== row.snapshot_sha256 ||
      !verifySnapshotSeal(snapshot)
    ) {
      throw new LifecycleError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Committed lifecycle snapshot failed SHA-256 verification.",
        { tenantId, lifecycleEpoch: row.lifecycle_epoch }
      );
    }

    for (const wb of snapshot.workbenches) {
      if (!verifyWorkbenchSeal(wb)) {
        throw new LifecycleError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Committed Workbench record failed SHA-256 verification.",
          { tenantId, workbenchId: wb.workbenchId }
        );
      }
    }

    const auditRes = await this.sql.query<LifecycleAuditRow>(
      "SELECT tenant_id, seq, epoch, prev_sha256, entry_sha256, entry_json FROM aethel_m186_lifecycle_audit WHERE tenant_id = $1 ORDER BY seq ASC",
      [tenantId]
    );
    const auditEntries: LifecycleAuditEntry[] = auditRes.rows.map((r) => {
      const parsed: LifecycleAuditEntry =
        typeof r.entry_json === "string"
          ? (JSON.parse(r.entry_json) as LifecycleAuditEntry)
          : r.entry_json;
      if (parsed.entrySha256 !== r.entry_sha256 || parsed.prevSha256 !== r.prev_sha256) {
        throw new LifecycleError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Committed lifecycle audit row digest mismatch.",
          { tenantId, seq: r.seq }
        );
      }
      return parsed;
    });

    const chainCheck = verifyAuditChain(auditEntries);
    if (!chainCheck.ok || chainCheck.headSha256 !== snapshot.auditHeadSha256) {
      throw new LifecycleError(
        "PERSISTENCE_COMMITTED_TAMPER",
        chainCheck.errorDetail ?? "Committed lifecycle audit head SHA-256 mismatch.",
        { tenantId, lifecycleEpoch: snapshot.lifecycleEpoch }
      );
    }

    return {
      tenantId,
      exists: true,
      lifecycleEpoch: snapshot.lifecycleEpoch,
      workbenches: snapshot.workbenches,
      auditEntries,
      auditHeadSha256: chainCheck.headSha256,
      updatedAt: snapshot.updatedAt,
    };
  }

  async commitTenantState(input: {
    readonly tenantId: string;
    readonly expectedEpoch: number;
    readonly snapshot: TenantLifecycleSnapshot;
    readonly newAuditEntries: readonly LifecycleAuditEntry[];
  }): Promise<void> {
    await this.ensureTables();
    await this.sql.transaction(async (tx) => {
      const currentRes = await tx.query<LifecycleSnapshotRow>(
        "SELECT tenant_id, lifecycle_epoch, audit_head_sha256, snapshot_sha256, snapshot_json, updated_at FROM aethel_m186_lifecycle_snapshots WHERE tenant_id = $1",
        [input.tenantId]
      );
      const currentEpoch = currentRes.rows.length > 0 ? currentRes.rows[0].lifecycle_epoch : 0;
      if (currentEpoch !== input.expectedEpoch) {
        throw new LifecycleError(
          "CONCURRENCY_EPOCH_CONFLICT",
          "Lifecycle epoch conflict: another instance committed a newer lifecycle epoch.",
          {
            tenantId: input.tenantId,
            expectedEpoch: input.expectedEpoch,
            currentEpoch,
          }
        );
      }

      for (const entry of input.newAuditEntries) {
        await tx.query(
          "INSERT INTO aethel_m186_lifecycle_audit (tenant_id, seq, epoch, prev_sha256, entry_sha256, entry_json) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id, seq) DO NOTHING",
          [
            input.tenantId,
            entry.seq,
            entry.epoch,
            entry.prevSha256,
            entry.entrySha256,
            JSON.stringify(entry),
          ]
        );
      }

      await tx.query(
        "INSERT INTO aethel_m186_lifecycle_snapshots (tenant_id, lifecycle_epoch, audit_head_sha256, snapshot_sha256, snapshot_json, updated_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id) DO UPDATE SET lifecycle_epoch = EXCLUDED.lifecycle_epoch, audit_head_sha256 = EXCLUDED.audit_head_sha256, snapshot_sha256 = EXCLUDED.snapshot_sha256, snapshot_json = EXCLUDED.snapshot_json, updated_at = EXCLUDED.updated_at",
        [
          input.tenantId,
          input.snapshot.lifecycleEpoch,
          input.snapshot.auditHeadSha256,
          input.snapshot.snapshotSha256,
          JSON.stringify(input.snapshot),
          input.snapshot.updatedAt,
        ]
      );
    });
  }
}

interface FilesystemLifecycleFile {
  readonly snapshot: TenantLifecycleSnapshot;
  readonly auditEntries: readonly LifecycleAuditEntry[];
}

export class AtomicFilesystemLifecycleStore implements LifecyclePersistenceStore {
  readonly backendKind = "atomic-filesystem" as const;
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  private tenantFilePath(tenantId: string): string {
    const safe = tenantId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48);
    const digest = crypto.createHash("sha256").update(tenantId).digest("hex").slice(0, 12);
    return path.join(this.rootDir, safe + "-" + digest + ".lifecycle.json");
  }

  async hydrateTenant(tenantId: string): Promise<HydratedTenantLifecycleState> {
    const filePath = this.tenantFilePath(tenantId);
    if (!fs.existsSync(filePath)) {
      return {
        tenantId,
        exists: false,
        lifecycleEpoch: 0,
        workbenches: [],
        auditEntries: [],
        auditHeadSha256: LIFECYCLE_AUDIT_GENESIS,
        updatedAt: null,
      };
    }

    let parsed: FilesystemLifecycleFile;
    try {
      parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as FilesystemLifecycleFile;
    } catch {
      throw new LifecycleError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Lifecycle state file is corrupted or unreadable.",
        { tenantId }
      );
    }

    if (!verifySnapshotSeal(parsed.snapshot)) {
      throw new LifecycleError(
        "PERSISTENCE_COMMITTED_TAMPER",
        "Committed lifecycle snapshot failed SHA-256 verification.",
        { tenantId }
      );
    }
    for (const wb of parsed.snapshot.workbenches) {
      if (!verifyWorkbenchSeal(wb)) {
        throw new LifecycleError(
          "PERSISTENCE_COMMITTED_TAMPER",
          "Committed Workbench record failed SHA-256 verification.",
          { tenantId, workbenchId: wb.workbenchId }
        );
      }
    }
    const chainCheck = verifyAuditChain(parsed.auditEntries);
    if (!chainCheck.ok || chainCheck.headSha256 !== parsed.snapshot.auditHeadSha256) {
      throw new LifecycleError(
        "PERSISTENCE_COMMITTED_TAMPER",
        chainCheck.errorDetail ?? "Committed lifecycle audit head SHA-256 mismatch.",
        { tenantId }
      );
    }

    return {
      tenantId,
      exists: true,
      lifecycleEpoch: parsed.snapshot.lifecycleEpoch,
      workbenches: parsed.snapshot.workbenches,
      auditEntries: parsed.auditEntries,
      auditHeadSha256: chainCheck.headSha256,
      updatedAt: parsed.snapshot.updatedAt,
    };
  }

  async commitTenantState(input: {
    readonly tenantId: string;
    readonly expectedEpoch: number;
    readonly snapshot: TenantLifecycleSnapshot;
    readonly newAuditEntries: readonly LifecycleAuditEntry[];
  }): Promise<void> {
    const existing = await this.hydrateTenant(input.tenantId);
    if (existing.lifecycleEpoch !== input.expectedEpoch) {
      throw new LifecycleError(
        "CONCURRENCY_EPOCH_CONFLICT",
        "Lifecycle epoch conflict on filesystem store.",
        {
          tenantId: input.tenantId,
          expectedEpoch: input.expectedEpoch,
          currentEpoch: existing.lifecycleEpoch,
        }
      );
    }

    const filePath = this.tenantFilePath(input.tenantId);
    const tmpPath = filePath + "." + crypto.randomUUID() + ".tmp";
    const payload: FilesystemLifecycleFile = {
      snapshot: input.snapshot,
      auditEntries: [...existing.auditEntries, ...input.newAuditEntries],
    };
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  }
}

// ---------------------------------------------------------------------------
// Managed Workbench Lifecycle Controller
// ---------------------------------------------------------------------------

export interface ProvisionWorkbenchInput {
  readonly workbenchId?: string;
  readonly familyIds: readonly CpuFamilyId[];
  readonly autoActivate?: boolean;
  readonly reason?: string;
  readonly replacesWorkbenchId?: string | null;
}

export interface ProvisionWorkbenchResult {
  readonly workbench: ManagedWorkbenchRecord;
  readonly auditEntries: readonly LifecycleAuditEntry[];
  readonly lifecycleEpoch: number;
}

export interface TransitionWorkbenchInput {
  readonly action: WorkbenchLifecycleAction;
  readonly reason?: string;
  readonly oldWorkbenchState?: "DRAINING" | "QUARANTINED";
  readonly replacementWorkbenchId?: string;
}

export interface TransitionWorkbenchResult {
  readonly workbench: ManagedWorkbenchRecord;
  readonly replacementWorkbench: ManagedWorkbenchRecord | null;
  readonly auditEntries: readonly LifecycleAuditEntry[];
  readonly lifecycleEpoch: number;
}

export interface LifecycleRoutingDecision {
  readonly workbench: ManagedWorkbenchRecord;
  readonly failoverTriggered: boolean;
  readonly autoProvisioned: boolean;
  readonly lifecycleEpoch: number;
}

export class AgentLifecycleController {
  readonly store: LifecyclePersistenceStore;
  private readonly now: () => number;

  constructor(store: LifecyclePersistenceStore, now: () => number = () => Date.now()) {
    this.store = store;
    this.now = now;
  }

  private nextGeneratedWorkbenchId(
    existing: readonly ManagedWorkbenchRecord[],
    familyIds: readonly CpuFamilyId[]
  ): string {
    const prefix =
      familyIds.length === 1 ? "wb-" + familyIds[0] : "wb-multi";
    let seq = 1;
    const used = new Set(existing.map((w) => w.workbenchId));
    while (used.has(prefix + "-" + String(seq).padStart(2, "0"))) {
      seq += 1;
    }
    return prefix + "-" + String(seq).padStart(2, "0");
  }

  async provisionWorkbench(
    principal: AgentPrincipal,
    input: ProvisionWorkbenchInput
  ): Promise<ProvisionWorkbenchResult> {
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);
    const nowIso = new Date(this.now()).toISOString();
    const wbId =
      input.workbenchId && input.workbenchId.trim().length > 0
        ? input.workbenchId.trim()
        : this.nextGeneratedWorkbenchId(state.workbenches, input.familyIds);

    if (state.workbenches.some((w) => w.workbenchId === wbId)) {
      throw new LifecycleError(
        "LIFECYCLE_WORKBENCH_EXISTS",
        "Workbench already exists for tenant: " + wbId,
        { tenantId, workbenchId: wbId }
      );
    }

    const nextEpoch = state.lifecycleEpoch + 1;
    const autoActivate = input.autoActivate !== false;
    const provisionReason =
      input.reason && input.reason.trim().length > 0
        ? input.reason.trim()
        : "Provisioned via " + AGENT_LIFECYCLE_CONTRACT;

    let seq = state.auditEntries.length;
    let prevSha = state.auditHeadSha256;
    const newAuditEntries: LifecycleAuditEntry[] = [];

    const appendAudit = (
      eventKind: LifecycleAuditEventKind,
      fromState: WorkbenchLifecycleState | null,
      toState: WorkbenchLifecycleState,
      reason: string,
      replacementWorkbenchId: string | null = null
    ): LifecycleAuditEntry => {
      seq += 1;
      const entry = sealAuditEntry({
        schema: AGENT_LIFECYCLE_AUDIT_SCHEMA,
        seq,
        epoch: nextEpoch,
        tenantId,
        workbenchId: wbId,
        eventKind,
        fromState,
        toState,
        actorAgentId: principal.agentId,
        actorRole: principal.role,
        reason,
        replacementWorkbenchId,
        recordedAt: nowIso,
        prevSha256: prevSha,
      });
      prevSha = entry.entrySha256;
      newAuditEntries.push(entry);
      return entry;
    };

    appendAudit("PROVISION", null, "PROVISIONED", provisionReason);
    if (autoActivate) {
      appendAudit("ACTIVATE", "PROVISIONED", "ACTIVE", "Auto-activated upon provisioning");
    }

    const wb = sealWorkbench({
      workbenchId: wbId,
      tenantId,
      familyIds: input.familyIds,
      state: autoActivate ? "ACTIVE" : "PROVISIONED",
      inFlightCount: 0,
      activeInFlightMarkers: [],
      replacedByWorkbenchId: null,
      replacesWorkbenchId: input.replacesWorkbenchId ?? null,
      provisionedAt: nowIso,
      updatedAt: nowIso,
      lastTransitionReason: autoActivate ? "Auto-activated upon provisioning" : provisionReason,
      lastTransitionBy: principal.agentId,
      executedIntents: 0,
      verifiedOutcomes: 0,
      totalComputeMs: 0,
    });

    const nextWorkbenches = [...state.workbenches, wb];
    const snapshot = sealSnapshot({
      tenantId,
      lifecycleEpoch: nextEpoch,
      auditHeadSha256: prevSha,
      updatedAt: nowIso,
      workbenches: nextWorkbenches,
    });

    await this.store.commitTenantState({
      tenantId,
      expectedEpoch: state.lifecycleEpoch,
      snapshot,
      newAuditEntries,
    });

    return {
      workbench: wb,
      auditEntries: newAuditEntries,
      lifecycleEpoch: nextEpoch,
    };
  }

  async transitionWorkbench(
    principal: AgentPrincipal,
    workbenchId: string,
    input: TransitionWorkbenchInput
  ): Promise<TransitionWorkbenchResult> {
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);
    const idx = state.workbenches.findIndex((w) => w.workbenchId === workbenchId);
    if (idx < 0) {
      throw new LifecycleError(
        "LIFECYCLE_WORKBENCH_NOT_FOUND",
        "Workbench not found for tenant: " + workbenchId,
        { tenantId, workbenchId }
      );
    }

    const current = state.workbenches[idx];
    if (current.state === "RETIRED") {
      throw new LifecycleError(
        "LIFECYCLE_TERMINAL_STATE",
        "Workbench is RETIRED (terminal state) and cannot accept action " + input.action + ".",
        { tenantId, workbenchId, currentState: current.state, action: input.action }
      );
    }

    const nowIso = new Date(this.now()).toISOString();
    const nextEpoch = state.lifecycleEpoch + 1;
    const reason =
      input.reason && input.reason.trim().length > 0
        ? input.reason.trim()
        : "Transition " + input.action + " by " + principal.agentId;

    let seq = state.auditEntries.length;
    let prevSha = state.auditHeadSha256;
    const newAuditEntries: LifecycleAuditEntry[] = [];

    const appendAudit = (
      targetWbId: string,
      eventKind: LifecycleAuditEventKind,
      fromState: WorkbenchLifecycleState | null,
      toState: WorkbenchLifecycleState,
      auditReason: string,
      replacementWorkbenchId: string | null = null
    ): LifecycleAuditEntry => {
      seq += 1;
      const entry = sealAuditEntry({
        schema: AGENT_LIFECYCLE_AUDIT_SCHEMA,
        seq,
        epoch: nextEpoch,
        tenantId,
        workbenchId: targetWbId,
        eventKind,
        fromState,
        toState,
        actorAgentId: principal.agentId,
        actorRole: principal.role,
        reason: auditReason,
        replacementWorkbenchId,
        recordedAt: nowIso,
        prevSha256: prevSha,
      });
      prevSha = entry.entrySha256;
      newAuditEntries.push(entry);
      return entry;
    };

    const nextWorkbenches = [...state.workbenches];
    let updatedCurrent: ManagedWorkbenchRecord;
    let replacementWorkbench: ManagedWorkbenchRecord | null = null;

    if (input.action === "FAILOVER") {
      const allowedFailoverFrom: readonly WorkbenchLifecycleState[] = [
        "ACTIVE",
        "PAUSED",
        "DRAINING",
        "QUARANTINED",
      ];
      if (!allowedFailoverFrom.includes(current.state)) {
        throw new LifecycleError(
          "LIFECYCLE_INVALID_TRANSITION",
          "Cannot FAILOVER Workbench from state " + current.state + ".",
          { tenantId, workbenchId, currentState: current.state, action: input.action }
        );
      }

      const replacementId =
        input.replacementWorkbenchId && input.replacementWorkbenchId.trim().length > 0
          ? input.replacementWorkbenchId.trim()
          : this.nextGeneratedWorkbenchId(nextWorkbenches, current.familyIds);

      if (nextWorkbenches.some((w) => w.workbenchId === replacementId)) {
        throw new LifecycleError(
          "LIFECYCLE_WORKBENCH_EXISTS",
          "Replacement Workbench id already exists: " + replacementId,
          { tenantId, workbenchId: replacementId }
        );
      }

      const oldTargetState: WorkbenchLifecycleState =
        input.oldWorkbenchState === "QUARANTINED" || current.state === "QUARANTINED"
          ? "QUARANTINED"
          : "DRAINING";

      replacementWorkbench = sealWorkbench({
        workbenchId: replacementId,
        tenantId,
        familyIds: current.familyIds,
        state: "ACTIVE",
        inFlightCount: 0,
        activeInFlightMarkers: [],
        replacedByWorkbenchId: null,
        replacesWorkbenchId: current.workbenchId,
        provisionedAt: nowIso,
        updatedAt: nowIso,
        lastTransitionReason: "Provisioned as failover replacement for " + current.workbenchId,
        lastTransitionBy: principal.agentId,
        executedIntents: 0,
        verifiedOutcomes: 0,
        totalComputeMs: 0,
      });

      updatedCurrent = sealWorkbench({
        ...current,
        state: oldTargetState,
        replacedByWorkbenchId: replacementId,
        updatedAt: nowIso,
        lastTransitionReason: reason,
        lastTransitionBy: principal.agentId,
      });

      nextWorkbenches[idx] = updatedCurrent;
      nextWorkbenches.push(replacementWorkbench);

      appendAudit(
        replacementId,
        "PROVISION",
        null,
        "ACTIVE",
        "Provisioned isolated failover replacement for " + current.workbenchId,
        null
      );
      appendAudit(
        current.workbenchId,
        "FAILOVER",
        current.state,
        oldTargetState,
        reason,
        replacementId
      );
    } else {
      let targetState: WorkbenchLifecycleState | null = null;
      if (input.action === "ACTIVATE" && current.state === "PROVISIONED") {
        targetState = "ACTIVE";
      } else if (input.action === "PAUSE" && current.state === "ACTIVE") {
        targetState = "PAUSED";
      } else if (input.action === "RESUME" && current.state === "PAUSED") {
        targetState = "ACTIVE";
      } else if (
        input.action === "DRAIN" &&
        (current.state === "ACTIVE" || current.state === "PAUSED")
      ) {
        targetState = "DRAINING";
      } else if (input.action === "RETIRE" && current.state === "DRAINING") {
        if (current.inFlightCount > 0) {
          throw new LifecycleError(
            "LIFECYCLE_DRAIN_IN_FLIGHT",
            "Cannot RETIRE Workbench while in-flight work remains active.",
            {
              tenantId,
              workbenchId,
              inFlightCount: current.inFlightCount,
            }
          );
        }
        targetState = "RETIRED";
      } else if (
        input.action === "QUARANTINE" &&
        (current.state === "ACTIVE" || current.state === "PAUSED" || current.state === "DRAINING")
      ) {
        targetState = "QUARANTINED";
      } else if (input.action === "RECOVER" && current.state === "QUARANTINED") {
        targetState = "ACTIVE";
      }

      if (!targetState) {
        throw new LifecycleError(
          "LIFECYCLE_INVALID_TRANSITION",
          "Invalid lifecycle transition " + input.action + " from state " + current.state + ".",
          { tenantId, workbenchId, currentState: current.state, action: input.action }
        );
      }

      updatedCurrent = sealWorkbench({
        ...current,
        state: targetState,
        updatedAt: nowIso,
        lastTransitionReason: reason,
        lastTransitionBy: principal.agentId,
      });
      nextWorkbenches[idx] = updatedCurrent;

      appendAudit(current.workbenchId, input.action, current.state, targetState, reason);
    }

    const snapshot = sealSnapshot({
      tenantId,
      lifecycleEpoch: nextEpoch,
      auditHeadSha256: prevSha,
      updatedAt: nowIso,
      workbenches: nextWorkbenches,
    });

    await this.store.commitTenantState({
      tenantId,
      expectedEpoch: state.lifecycleEpoch,
      snapshot,
      newAuditEntries,
    });

    return {
      workbench: updatedCurrent,
      replacementWorkbench,
      auditEntries: newAuditEntries,
      lifecycleEpoch: nextEpoch,
    };
  }

  async markInFlightStart(
    principal: AgentPrincipal,
    workbenchId: string,
    markerId: string
  ): Promise<ManagedWorkbenchRecord> {
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);
    const idx = state.workbenches.findIndex((w) => w.workbenchId === workbenchId);
    if (idx < 0) {
      throw new LifecycleError(
        "LIFECYCLE_WORKBENCH_NOT_FOUND",
        "Workbench not found for tenant: " + workbenchId,
        { tenantId, workbenchId }
      );
    }
    const current = state.workbenches[idx];
    const markers = current.activeInFlightMarkers.includes(markerId)
      ? current.activeInFlightMarkers
      : [...current.activeInFlightMarkers, markerId];
    const nowIso = new Date(this.now()).toISOString();
    const nextEpoch = state.lifecycleEpoch + 1;
    const updated = sealWorkbench({
      ...current,
      inFlightCount: markers.length,
      activeInFlightMarkers: markers,
      updatedAt: nowIso,
    });
    const nextWorkbenches = [...state.workbenches];
    nextWorkbenches[idx] = updated;

    const entry = sealAuditEntry({
      schema: AGENT_LIFECYCLE_AUDIT_SCHEMA,
      seq: state.auditEntries.length + 1,
      epoch: nextEpoch,
      tenantId,
      workbenchId,
      eventKind: "IN_FLIGHT_START",
      fromState: current.state,
      toState: current.state,
      actorAgentId: principal.agentId,
      actorRole: principal.role,
      reason: "In-flight marker started: " + markerId,
      replacementWorkbenchId: null,
      recordedAt: nowIso,
      prevSha256: state.auditHeadSha256,
    });

    const snapshot = sealSnapshot({
      tenantId,
      lifecycleEpoch: nextEpoch,
      auditHeadSha256: entry.entrySha256,
      updatedAt: nowIso,
      workbenches: nextWorkbenches,
    });

    await this.store.commitTenantState({
      tenantId,
      expectedEpoch: state.lifecycleEpoch,
      snapshot,
      newAuditEntries: [entry],
    });
    return updated;
  }

  async markInFlightComplete(
    principal: AgentPrincipal,
    workbenchId: string,
    markerId: string
  ): Promise<ManagedWorkbenchRecord> {
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);
    const idx = state.workbenches.findIndex((w) => w.workbenchId === workbenchId);
    if (idx < 0) {
      throw new LifecycleError(
        "LIFECYCLE_WORKBENCH_NOT_FOUND",
        "Workbench not found for tenant: " + workbenchId,
        { tenantId, workbenchId }
      );
    }
    const current = state.workbenches[idx];
    const markers = current.activeInFlightMarkers.filter((m) => m !== markerId);
    const nowIso = new Date(this.now()).toISOString();
    const nextEpoch = state.lifecycleEpoch + 1;
    const updated = sealWorkbench({
      ...current,
      inFlightCount: markers.length,
      activeInFlightMarkers: markers,
      updatedAt: nowIso,
    });
    const nextWorkbenches = [...state.workbenches];
    nextWorkbenches[idx] = updated;

    const entry = sealAuditEntry({
      schema: AGENT_LIFECYCLE_AUDIT_SCHEMA,
      seq: state.auditEntries.length + 1,
      epoch: nextEpoch,
      tenantId,
      workbenchId,
      eventKind: "IN_FLIGHT_COMPLETE",
      fromState: current.state,
      toState: current.state,
      actorAgentId: principal.agentId,
      actorRole: principal.role,
      reason: "In-flight marker completed: " + markerId,
      replacementWorkbenchId: null,
      recordedAt: nowIso,
      prevSha256: state.auditHeadSha256,
    });

    const snapshot = sealSnapshot({
      tenantId,
      lifecycleEpoch: nextEpoch,
      auditHeadSha256: entry.entrySha256,
      updatedAt: nowIso,
      workbenches: nextWorkbenches,
    });

    await this.store.commitTenantState({
      tenantId,
      expectedEpoch: state.lifecycleEpoch,
      snapshot,
      newAuditEntries: [entry],
    });
    return updated;
  }

  async selectWorkbenchForIntent(
    principal: AgentPrincipal,
    input: {
      readonly familyId: CpuFamilyId;
      readonly requestedWorkbenchId?: string;
      readonly allowAutoProvision: boolean;
      readonly allowAutoFailover: boolean;
    }
  ): Promise<LifecycleRoutingDecision> {
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);

    if (input.requestedWorkbenchId) {
      const requested = state.workbenches.find(
        (w) => w.workbenchId === input.requestedWorkbenchId
      );
      if (!requested) {
        throw new LifecycleError(
          "LIFECYCLE_WORKBENCH_NOT_FOUND",
          "Requested Workbench not found for tenant: " + input.requestedWorkbenchId,
          { tenantId, workbenchId: input.requestedWorkbenchId }
        );
      }
      if (!requested.familyIds.includes(input.familyId)) {
        throw new LifecycleError(
          "LIFECYCLE_NO_ACTIVE_WORKBENCH",
          "Requested Workbench does not serve family " + input.familyId + ".",
          { tenantId, workbenchId: requested.workbenchId, familyId: input.familyId }
        );
      }
      if (requested.state === "ACTIVE") {
        return {
          workbench: requested,
          failoverTriggered: false,
          autoProvisioned: false,
          lifecycleEpoch: state.lifecycleEpoch,
        };
      }
      if (!input.allowAutoFailover) {
        throw new LifecycleError(
          "LIFECYCLE_NO_ACTIVE_WORKBENCH",
          "Requested Workbench " +
            requested.workbenchId +
            " is in state " +
            requested.state +
            " and auto-failover is disabled.",
          {
            tenantId,
            workbenchId: requested.workbenchId,
            state: requested.state,
            familyId: input.familyId,
          }
        );
      }
      const activePeer = state.workbenches.find(
        (w) => w.state === "ACTIVE" && w.familyIds.includes(input.familyId)
      );
      if (activePeer) {
        return {
          workbench: activePeer,
          failoverTriggered: true,
          autoProvisioned: false,
          lifecycleEpoch: state.lifecycleEpoch,
        };
      }
      if (!input.allowAutoProvision) {
        throw new LifecycleError(
          "LIFECYCLE_NO_ACTIVE_WORKBENCH",
          "No ACTIVE replacement Workbench available for family " + input.familyId + ".",
          { tenantId, familyId: input.familyId, blockedState: requested.state }
        );
      }
      const provisioned = await this.provisionWorkbench(principal, {
        familyIds: [input.familyId],
        autoActivate: true,
        reason: "Auto-failover replacement for " + requested.workbenchId,
        replacesWorkbenchId: requested.workbenchId,
      });
      return {
        workbench: provisioned.workbench,
        failoverTriggered: true,
        autoProvisioned: true,
        lifecycleEpoch: provisioned.lifecycleEpoch,
      };
    }

    const matching = state.workbenches.filter((w) => w.familyIds.includes(input.familyId));
    const activeMatch = matching.find((w) => w.state === "ACTIVE");
    if (activeMatch) {
      return {
        workbench: activeMatch,
        failoverTriggered: false,
        autoProvisioned: false,
        lifecycleEpoch: state.lifecycleEpoch,
      };
    }

    if (matching.length > 0) {
      if (input.allowAutoFailover && input.allowAutoProvision) {
        const primary = matching[0];
        const provisioned = await this.provisionWorkbench(principal, {
          familyIds: [input.familyId],
          autoActivate: true,
          reason:
            "Auto-failover replacement because existing Workbench " +
            primary.workbenchId +
            " is " +
            primary.state,
          replacesWorkbenchId: primary.workbenchId,
        });
        return {
          workbench: provisioned.workbench,
          failoverTriggered: true,
          autoProvisioned: true,
          lifecycleEpoch: provisioned.lifecycleEpoch,
        };
      }
      throw new LifecycleError(
        "LIFECYCLE_NO_ACTIVE_WORKBENCH",
        "All matching Workbenches for family " +
          input.familyId +
          " are inactive (" +
          matching.map((m) => m.workbenchId + ":" + m.state).join(", ") +
          ").",
        {
          tenantId,
          familyId: input.familyId,
          matchingCount: matching.length,
        }
      );
    }

    if (!input.allowAutoProvision) {
      throw new LifecycleError(
        "LIFECYCLE_NO_ACTIVE_WORKBENCH",
        "No ACTIVE Workbench provisioned for family " +
          input.familyId +
          " and auto-provision is disabled.",
        { tenantId, familyId: input.familyId }
      );
    }

    const created = await this.provisionWorkbench(principal, {
      familyIds: [input.familyId],
      autoActivate: true,
      reason: "Auto-provisioned for family " + input.familyId,
    });
    return {
      workbench: created.workbench,
      failoverTriggered: false,
      autoProvisioned: true,
      lifecycleEpoch: created.lifecycleEpoch,
    };
  }

  async recordIntentExecutionOutcome(
    principal: AgentPrincipal,
    workbenchId: string,
    input: {
      readonly familyId: CpuFamilyId;
      readonly verified: boolean;
      readonly computeMs: number;
      readonly replayed: boolean;
    }
  ): Promise<number> {
    if (input.replayed) {
      const state = await this.store.hydrateTenant(principal.tenantId);
      return state.lifecycleEpoch;
    }
    const tenantId = principal.tenantId;
    const state = await this.store.hydrateTenant(tenantId);
    const idx = state.workbenches.findIndex((w) => w.workbenchId === workbenchId);
    if (idx < 0) return state.lifecycleEpoch;

    const current = state.workbenches[idx];
    const nowIso = new Date(this.now()).toISOString();
    const nextEpoch = state.lifecycleEpoch + 1;
    const updated = sealWorkbench({
      ...current,
      executedIntents: current.executedIntents + 1,
      verifiedOutcomes: current.verifiedOutcomes + (input.verified ? 1 : 0),
      totalComputeMs: Number((current.totalComputeMs + input.computeMs).toFixed(6)),
      updatedAt: nowIso,
    });
    const nextWorkbenches = [...state.workbenches];
    nextWorkbenches[idx] = updated;

    const entry = sealAuditEntry({
      schema: AGENT_LIFECYCLE_AUDIT_SCHEMA,
      seq: state.auditEntries.length + 1,
      epoch: nextEpoch,
      tenantId,
      workbenchId,
      eventKind: "INTENT_ROUTED",
      fromState: current.state,
      toState: current.state,
      actorAgentId: principal.agentId,
      actorRole: principal.role,
      reason:
        "Executed CPU_LIVE intent for " +
        input.familyId +
        " (verified=" +
        String(input.verified) +
        ")",
      replacementWorkbenchId: null,
      recordedAt: nowIso,
      prevSha256: state.auditHeadSha256,
    });

    const snapshot = sealSnapshot({
      tenantId,
      lifecycleEpoch: nextEpoch,
      auditHeadSha256: entry.entrySha256,
      updatedAt: nowIso,
      workbenches: nextWorkbenches,
    });

    await this.store.commitTenantState({
      tenantId,
      expectedEpoch: state.lifecycleEpoch,
      snapshot,
      newAuditEntries: [entry],
    });
    return nextEpoch;
  }

  async getTenantLifecycleView(tenantId: string): Promise<{
    readonly lifecycleEpoch: number;
    readonly workbenches: readonly ManagedWorkbenchRecord[];
    readonly countsByState: LifecycleStateCounts;
    readonly auditEntries: readonly LifecycleAuditEntry[];
    readonly auditHeadSha256: string;
    readonly auditChainVerified: boolean;
  }> {
    const state = await this.store.hydrateTenant(tenantId);
    const chain = verifyAuditChain(state.auditEntries);
    return {
      lifecycleEpoch: state.lifecycleEpoch,
      workbenches: state.workbenches,
      countsByState: computeCountsByState(state.workbenches),
      auditEntries: state.auditEntries,
      auditHeadSha256: chain.headSha256,
      auditChainVerified: chain.ok,
    };
  }
}
