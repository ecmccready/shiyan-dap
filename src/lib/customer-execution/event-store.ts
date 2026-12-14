/**
 * Customer Execution v1, Phase 2 — tenant-scoped, append-only storage for workload lifecycle events.
 *
 * Same explicit backend selection as the Phase 1 workload store (resolveStorageBackend; no silent fallback):
 *   - filesystem: <store root>/tenants/<tenant>/customer-workload-events/<workload_id>/<event_seq>.json (exclusive create)
 *   - neon: shiyan.customer_workload_events (db/migrations/009_shiyan_customer_workload_events.sql, UNAPPLIED until the
 *     owner applies it; until then every neon call fails closed as STORE_UNAVAILABLE)
 * Every read re-verifies each event's SHA-256, tenant and workload id.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";
import { poolFor } from "../../core/neon-db";
import { resolveStorageBackend } from "../../core/storage-provider";
import { tenantRoot, TENANT_ID_PATTERN } from "../../core/tenant-auth";
import { WORKLOAD_ID_PATTERN } from "./contract";
import { EXECUTION_LIMITS, eventDigest, isWorkloadEvent, type StoredEvent, type WorkloadEvent } from "./events";
import { frozenCopy } from "./record";
import { WorkloadIntegrityError, WorkloadStoreUnavailableError } from "./store";

type Env = Record<string, string | undefined>;

/** Another append already holds this event_seq (concurrent execute on the same workload). Nothing was overwritten. */
export class WorkloadEventConflictError extends Error { constructor() { super("event sequence already taken"); this.name = "WorkloadEventConflictError"; } }

export interface WorkloadEventStore {
  readonly backend: "filesystem" | "neon";
  append(event: WorkloadEvent): Promise<StoredEvent>;
  /** One workload's events in event_seq order (identity + SHA-256 verified; chain verified by the caller). */
  listFor(workloadId: string): Promise<readonly StoredEvent[]>;
  /** Every event of this tenant (for cohort learning), oldest first. */
  listTenant(): Promise<readonly StoredEvent[]>;
}

const MAX_EVENT_BYTES = 64 * 1024;
const MAX_TENANT_EVENTS = 20_000;
const sha256Text = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const SEQ_FILE = /^[0-9]{6}\.json$/;

function checkTenant(tenant: string): void {
  if (!TENANT_ID_PATTERN.test(tenant)) throw new Error("Invalid tenant id");
}

export function verifyStoredEvent(tenant: string, expectedId: string | null, parsed: unknown, storedSha: unknown): StoredEvent {
  if (!isWorkloadEvent(parsed)) throw new WorkloadIntegrityError("stored event failed schema validation");
  if (parsed.tenant_id !== tenant) throw new WorkloadIntegrityError("stored event tenant mismatch");
  if (expectedId !== null && parsed.workload_id !== expectedId) throw new WorkloadIntegrityError("stored event workload mismatch");
  if (!WORKLOAD_ID_PATTERN.test(parsed.workload_id)) throw new WorkloadIntegrityError("stored event workload id malformed");
  const digest = eventDigest(parsed);
  if (typeof storedSha !== "string" || storedSha !== digest) throw new WorkloadIntegrityError("stored event does not match event_sha256");
  return frozenCopy({ event: parsed, event_sha256: digest });
}

function checkAppend(tenant: string, event: WorkloadEvent): void {
  if (event.tenant_id !== tenant || !WORKLOAD_ID_PATTERN.test(event.workload_id)) throw new WorkloadIntegrityError("event does not belong to this tenant store");
  if (!Number.isInteger(event.event_seq) || event.event_seq < 1 || event.event_seq > EXECUTION_LIMITS.maxEventsPerWorkload) throw new WorkloadIntegrityError("event_seq out of range");
}

const byOrder = (a: StoredEvent, b: StoredEvent) =>
  a.event.at.localeCompare(b.event.at) || a.event.workload_id.localeCompare(b.event.workload_id) || a.event.event_seq - b.event.event_seq;

export class FileWorkloadEventStore implements WorkloadEventStore {
  readonly backend = "filesystem" as const;
  private readonly dir: string;
  constructor(private readonly tenant: string, env: Env = process.env) {
    checkTenant(tenant);
    this.dir = join(tenantRoot(tenant, env), "customer-workload-events");
  }

  private read(workloadId: string, file: string): StoredEvent {
    let envelope: unknown;
    try { envelope = JSON.parse(readFileSync(join(this.dir, workloadId, file), "utf8")); } catch { throw new WorkloadIntegrityError("stored event is not readable JSON"); }
    if (typeof envelope !== "object" || envelope === null || Array.isArray(envelope)) throw new WorkloadIntegrityError("stored event envelope malformed");
    const e = envelope as Record<string, unknown>;
    const stored = verifyStoredEvent(this.tenant, workloadId, e.event, e.event_sha256);
    if (String(stored.event.event_seq).padStart(6, "0") + ".json" !== file) throw new WorkloadIntegrityError("stored event file name mismatch");
    return stored;
  }

  async append(event: WorkloadEvent): Promise<StoredEvent> {
    checkAppend(this.tenant, event);
    const event_sha256 = eventDigest(event);
    const text = JSON.stringify({ event, event_sha256 }, null, 2) + "\n";
    if (Buffer.byteLength(text, "utf8") > MAX_EVENT_BYTES) throw new WorkloadIntegrityError("event too large");
    const dir = join(this.dir, event.workload_id);
    const file = String(event.event_seq).padStart(6, "0") + ".json";
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, file), text, { flag: "wx" });
    } catch (error) {
      if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "EEXIST") throw new WorkloadEventConflictError();
      throw new WorkloadStoreUnavailableError();
    }
    const back = this.read(event.workload_id, file);
    if (back.event_sha256 !== event_sha256) throw new WorkloadIntegrityError("event write read-back mismatch");
    return back;
  }

  async listFor(workloadId: string): Promise<readonly StoredEvent[]> {
    if (!WORKLOAD_ID_PATTERN.test(workloadId)) return [];
    const dir = join(this.dir, workloadId);
    if (!existsSync(dir)) return [];
    const files = readdirSync(dir).filter((name) => SEQ_FILE.test(name)).sort().slice(0, EXECUTION_LIMITS.maxEventsPerWorkload);
    return Object.freeze(files.map((file) => this.read(workloadId, file)));
  }

  async listTenant(): Promise<readonly StoredEvent[]> {
    if (!existsSync(this.dir)) return [];
    const ids = readdirSync(this.dir).filter((name) => WORKLOAD_ID_PATTERN.test(name)).sort();
    const all: StoredEvent[] = [];
    for (const id of ids) {
      all.push(...(await this.listFor(id)));
      if (all.length > MAX_TENANT_EVENTS) break;
    }
    return Object.freeze(all.slice(0, MAX_TENANT_EVENTS).sort(byOrder));
  }
}

type Row = { tenant_id: unknown; workload_id: unknown; event_seq: unknown; event_json: unknown; event_sha256: unknown };
const COLUMNS = "tenant_id, workload_id, event_seq, event_json, event_sha256";

export class NeonWorkloadEventStore implements WorkloadEventStore {
  readonly backend = "neon" as const;
  constructor(private readonly tenant: string, private readonly pool: Pick<Pool, "query">) { checkTenant(tenant); }

  private verifyRow(row: Row, expectedId: string | null): StoredEvent {
    if (row.tenant_id !== this.tenant) throw new WorkloadIntegrityError("stored event tenant mismatch");
    if (typeof row.event_json !== "string" || typeof row.event_sha256 !== "string") throw new WorkloadIntegrityError("stored event row malformed");
    let parsed: unknown;
    try { parsed = JSON.parse(row.event_json); } catch { throw new WorkloadIntegrityError("stored event is not JSON"); }
    const p = parsed as { workload_id?: unknown; event_seq?: unknown } | null;
    if (row.workload_id !== p?.workload_id || Number(row.event_seq) !== p?.event_seq) throw new WorkloadIntegrityError("stored event row/body mismatch");
    return verifyStoredEvent(this.tenant, expectedId, parsed, row.event_sha256);
  }

  private async query(text: string, values: readonly (string | number | null)[]): Promise<{ rows: Row[]; rowCount: number | null }> {
    try {
      const result = await this.pool.query<Row>(text, [...values]);
      return { rows: result.rows, rowCount: result.rowCount };
    } catch (error) {
      if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505") throw new WorkloadEventConflictError();
      // Includes 42P01 (relation does not exist): migration 009 not applied yet. Fail closed, never fall back.
      throw new WorkloadStoreUnavailableError();
    }
  }

  async append(event: WorkloadEvent): Promise<StoredEvent> {
    checkAppend(this.tenant, event);
    const json = JSON.stringify(event);
    if (Buffer.byteLength(json, "utf8") > MAX_EVENT_BYTES) throw new WorkloadIntegrityError("event too large");
    const event_sha256 = eventDigest(event);
    const inserted = await this.query(
      "INSERT INTO shiyan.customer_workload_events (" + COLUMNS + ", run_index, state, prev_event_sha256, content_sha256) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) " +
      "ON CONFLICT (tenant_id, workload_id, event_seq) DO NOTHING RETURNING event_seq",
      [this.tenant, event.workload_id, event.event_seq, json, event_sha256, event.run_index, event.state, event.prev_event_sha256, sha256Text(json)]);
    if (inserted.rowCount !== 1) throw new WorkloadEventConflictError();
    const back = (await this.listFor(event.workload_id)).find((s) => s.event.event_seq === event.event_seq);
    if (!back || back.event_sha256 !== event_sha256) throw new WorkloadIntegrityError("event write read-back mismatch");
    return back;
  }

  async listFor(workloadId: string): Promise<readonly StoredEvent[]> {
    if (!WORKLOAD_ID_PATTERN.test(workloadId)) return [];
    const result = await this.query("SELECT " + COLUMNS + " FROM shiyan.customer_workload_events WHERE tenant_id = $1 AND workload_id = $2 ORDER BY event_seq ASC LIMIT $3",
      [this.tenant, workloadId, EXECUTION_LIMITS.maxEventsPerWorkload]);
    return Object.freeze(result.rows.map((row) => this.verifyRow(row, workloadId)));
  }

  async listTenant(): Promise<readonly StoredEvent[]> {
    const result = await this.query("SELECT " + COLUMNS + " FROM shiyan.customer_workload_events WHERE tenant_id = $1 ORDER BY created_at ASC, workload_id ASC, event_seq ASC LIMIT $2",
      [this.tenant, MAX_TENANT_EVENTS]);
    return Object.freeze(result.rows.map((row) => this.verifyRow(row, null)).sort(byOrder));
  }
}

export type WorkloadEventStoreResolution =
  | { readonly ok: true; readonly store: WorkloadEventStore }
  | { readonly ok: false; readonly status: 503; readonly code: "STORAGE_NOT_CONFIGURED"; readonly error: string };

/** The tenant must come from authenticateTenant. Same explicit backend rules as the workload store; no silent fallback. */
export function configuredWorkloadEventStore(tenant: string, env: Env = process.env): WorkloadEventStoreResolution {
  checkTenant(tenant);
  const backend = resolveStorageBackend(env);
  if (backend.kind === "neon") return { ok: true, store: new NeonWorkloadEventStore(tenant, poolFor("storage", backend.database)) };
  if (backend.kind === "filesystem") return { ok: true, store: new FileWorkloadEventStore(tenant, env) };
  return { ok: false, status: 503, code: "STORAGE_NOT_CONFIGURED", error: "Durable storage is not configured: " + backend.reason };
}
