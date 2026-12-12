/**
 * Customer Execution v1, Phase 1 — tenant-scoped, append-only workload persistence.
 *
 * Reuses the existing explicit storage selection (src/core/storage-provider.ts resolveStorageBackend) and the existing
 * per-tenant filesystem root (src/core/tenant-auth.ts tenantRoot) and Neon pool (src/core/neon-db.ts poolFor). Nothing is
 * silently downgraded: an unconfigured backend answers 503. Every read re-verifies the record's SHA-256 and tenant.
 *   - filesystem: <store root>/tenants/<tenant>/customer-workloads/<workload_id>.json (exclusive create, never overwritten)
 *   - neon: shiyan.customer_workloads (db/migrations/008_shiyan_customer_workloads.sql, UNAPPLIED until the owner applies it)
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";
import { poolFor } from "../../core/neon-db";
import { resolveStorageBackend } from "../../core/storage-provider";
import { tenantRoot, TENANT_ID_PATTERN } from "../../core/tenant-auth";
import { WORKLOAD_ID_PATTERN } from "./contract";
import { frozenCopy, isWorkloadRecord, recordDigest, type WorkloadRecord } from "./record";

type Env = Record<string, string | undefined>;

export class WorkloadDuplicateError extends Error { constructor() { super("workload already exists"); this.name = "WorkloadDuplicateError"; } }
export class WorkloadIntegrityError extends Error { constructor(detail: string) { super(detail); this.name = "WorkloadIntegrityError"; } }
export class WorkloadStoreUnavailableError extends Error { constructor() { super("workload storage unavailable"); this.name = "WorkloadStoreUnavailableError"; } }

export type StoredWorkload = { readonly record: WorkloadRecord; readonly record_sha256: string };

/** Contract every backend implements. get returns null only for authoritative absence in this tenant. */
export interface WorkloadStore {
  readonly backend: "filesystem" | "neon";
  append(record: WorkloadRecord): Promise<StoredWorkload>;
  get(workloadId: string): Promise<StoredWorkload | null>;
  /** Every record of this tenant, oldest first, each integrity-checked (fails closed). */
  list(): Promise<readonly StoredWorkload[]>;
}

const MAX_RECORD_BYTES = 256 * 1024;
const MAX_TENANT_RECORDS = 10_000;
const sha256Text = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function checkTenant(tenant: string): void {
  if (!TENANT_ID_PATTERN.test(tenant)) throw new Error("Invalid tenant id");
}

/** Shared read-back verification: schema, identity, tenant and record_sha256. */
export function verifyStored(tenant: string, expectedId: string | null, parsed: unknown, storedSha: unknown): StoredWorkload {
  if (!isWorkloadRecord(parsed)) throw new WorkloadIntegrityError("stored workload failed schema validation");
  if (parsed.tenant_id !== tenant) throw new WorkloadIntegrityError("stored workload tenant mismatch");
  if (expectedId !== null && parsed.workload_id !== expectedId) throw new WorkloadIntegrityError("stored workload id mismatch");
  if (!WORKLOAD_ID_PATTERN.test(parsed.workload_id)) throw new WorkloadIntegrityError("stored workload id malformed");
  const digest = recordDigest(parsed);
  if (typeof storedSha !== "string" || storedSha !== digest) throw new WorkloadIntegrityError("stored workload does not match record_sha256");
  return frozenCopy({ record: parsed, record_sha256: digest });
}

const byOrder = (a: StoredWorkload, b: StoredWorkload) =>
  a.record.submitted_at.localeCompare(b.record.submitted_at) || a.record.workload_id.localeCompare(b.record.workload_id);

export class FileWorkloadStore implements WorkloadStore {
  readonly backend = "filesystem" as const;
  private readonly dir: string;
  constructor(private readonly tenant: string, env: Env = process.env) {
    checkTenant(tenant);
    this.dir = join(tenantRoot(tenant, env), "customer-workloads");
  }

  private read(file: string, expectedId: string | null): StoredWorkload {
    let envelope: unknown;
    try { envelope = JSON.parse(readFileSync(join(this.dir, file), "utf8")); } catch { throw new WorkloadIntegrityError("stored workload is not readable JSON"); }
    if (typeof envelope !== "object" || envelope === null || Array.isArray(envelope)) throw new WorkloadIntegrityError("stored workload envelope malformed");
    const e = envelope as Record<string, unknown>;
    return verifyStored(this.tenant, expectedId, e.record, e.record_sha256);
  }

  async append(record: WorkloadRecord): Promise<StoredWorkload> {
    if (record.tenant_id !== this.tenant || !WORKLOAD_ID_PATTERN.test(record.workload_id)) throw new WorkloadIntegrityError("record does not belong to this tenant store");
    const record_sha256 = recordDigest(record);
    const text = JSON.stringify({ record, record_sha256 }, null, 2) + "\n";
    if (Buffer.byteLength(text, "utf8") > MAX_RECORD_BYTES) throw new WorkloadIntegrityError("record too large");
    const file = record.workload_id + ".json";
    try {
      mkdirSync(this.dir, { recursive: true });
      if (existsSync(join(this.dir, file))) throw new WorkloadDuplicateError();
      writeFileSync(join(this.dir, file), text, { flag: "wx" });
    } catch (error) {
      if (error instanceof WorkloadDuplicateError) throw error;
      if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "EEXIST") throw new WorkloadDuplicateError();
      throw new WorkloadStoreUnavailableError();
    }
    const back = this.read(file, record.workload_id);
    if (back.record_sha256 !== record_sha256) throw new WorkloadIntegrityError("write read-back mismatch");
    return back;
  }

  async get(workloadId: string): Promise<StoredWorkload | null> {
    if (!WORKLOAD_ID_PATTERN.test(workloadId)) return null;
    if (!existsSync(join(this.dir, workloadId + ".json"))) return null;
    return this.read(workloadId + ".json", workloadId);
  }

  async list(): Promise<readonly StoredWorkload[]> {
    if (!existsSync(this.dir)) return [];
    const files = readdirSync(this.dir).filter((name) => /^wl-[0-9a-f]{32}\.json$/.test(name)).sort().slice(0, MAX_TENANT_RECORDS);
    return Object.freeze(files.map((file) => this.read(file, file.slice(0, -5))).sort(byOrder));
  }
}

type Row = { tenant_id: unknown; workload_id: unknown; record_json: unknown; record_sha256: unknown };
const COLUMNS = "tenant_id, workload_id, record_json, record_sha256";

export class NeonWorkloadStore implements WorkloadStore {
  readonly backend = "neon" as const;
  constructor(private readonly tenant: string, private readonly pool: Pick<Pool, "query">) { checkTenant(tenant); }

  private verifyRow(row: Row, expectedId: string | null): StoredWorkload {
    if (row.tenant_id !== this.tenant) throw new WorkloadIntegrityError("stored workload tenant mismatch");
    if (typeof row.record_json !== "string" || typeof row.record_sha256 !== "string") throw new WorkloadIntegrityError("stored workload row malformed");
    let parsed: unknown;
    try { parsed = JSON.parse(row.record_json); } catch { throw new WorkloadIntegrityError("stored workload is not JSON"); }
    if (row.workload_id !== (parsed as { workload_id?: unknown } | null)?.workload_id) throw new WorkloadIntegrityError("stored workload id mismatch");
    return verifyStored(this.tenant, expectedId, parsed, row.record_sha256);
  }

  private async query(text: string, values: readonly (string | number)[]): Promise<{ rows: Row[]; rowCount: number | null }> {
    try {
      const result = await this.pool.query<Row>(text, [...values]);
      return { rows: result.rows, rowCount: result.rowCount };
    } catch (error) {
      if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505") throw new WorkloadDuplicateError();
      throw new WorkloadStoreUnavailableError();
    }
  }

  async append(record: WorkloadRecord): Promise<StoredWorkload> {
    if (record.tenant_id !== this.tenant || !WORKLOAD_ID_PATTERN.test(record.workload_id)) throw new WorkloadIntegrityError("record does not belong to this tenant store");
    const json = JSON.stringify(record);
    if (Buffer.byteLength(json, "utf8") > MAX_RECORD_BYTES) throw new WorkloadIntegrityError("record too large");
    const record_sha256 = recordDigest(record);
    const inserted = await this.query("INSERT INTO shiyan.customer_workloads (" + COLUMNS + ", content_sha256) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, workload_id) DO NOTHING RETURNING workload_id",
      [this.tenant, record.workload_id, json, record_sha256, sha256Text(json)]);
    if (inserted.rowCount !== 1) throw new WorkloadDuplicateError();
    const back = await this.get(record.workload_id);
    if (!back || back.record_sha256 !== record_sha256) throw new WorkloadIntegrityError("write read-back mismatch");
    return back;
  }

  async get(workloadId: string): Promise<StoredWorkload | null> {
    if (!WORKLOAD_ID_PATTERN.test(workloadId)) return null;
    const result = await this.query("SELECT " + COLUMNS + " FROM shiyan.customer_workloads WHERE tenant_id = $1 AND workload_id = $2", [this.tenant, workloadId]);
    if (result.rows.length === 0) return null;
    if (result.rows.length !== 1) throw new WorkloadIntegrityError("ambiguous stored workload");
    return this.verifyRow(result.rows[0], workloadId);
  }

  async list(): Promise<readonly StoredWorkload[]> {
    const result = await this.query("SELECT " + COLUMNS + " FROM shiyan.customer_workloads WHERE tenant_id = $1 ORDER BY created_at ASC, workload_id ASC LIMIT $2", [this.tenant, MAX_TENANT_RECORDS]);
    return Object.freeze(result.rows.map((row) => this.verifyRow(row, null)).sort(byOrder));
  }
}

export type WorkloadStoreResolution =
  | { readonly ok: true; readonly store: WorkloadStore }
  | { readonly ok: false; readonly status: 503; readonly code: "STORAGE_NOT_CONFIGURED"; readonly error: string };

/** The tenant must come from authenticateTenant. Same explicit backend rules as the experience store; no silent fallback. */
export function configuredWorkloadStore(tenant: string, env: Env = process.env): WorkloadStoreResolution {
  checkTenant(tenant);
  const backend = resolveStorageBackend(env);
  if (backend.kind === "neon") return { ok: true, store: new NeonWorkloadStore(tenant, poolFor("storage", backend.database)) };
  if (backend.kind === "filesystem") return { ok: true, store: new FileWorkloadStore(tenant, env) };
  return { ok: false, status: 503, code: "STORAGE_NOT_CONFIGURED", error: "Durable storage is not configured: " + backend.reason };
}
