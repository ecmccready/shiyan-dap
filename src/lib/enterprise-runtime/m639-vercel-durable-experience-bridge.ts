/**
 * M639 - Vercel durable experience bridge for the founder flywheel paths.
 * Contract: aethel.enterprise-runtime.m639-vercel-durable-experience-bridge/1
 *
 * Routes /api/flywheel, the training emitter and the HF outcome adapter through
 * the production storage provider:
 *   - SHIYAN_STORAGE_BACKEND=neon with a valid SHIYAN_STORAGE_URL (or SHIYAN_DATABASE_URL)
 *     -> NeonExperienceStore from configuredExperienceStore, in a fixed founder namespace;
 *   - on Vercel without Neon -> fail closed, 503 STORAGE_NOT_CONFIGURED, no filesystem access;
 *   - off Vercel with the filesystem default -> the landed local HFMemory behavior.
 *
 * The namespace is fixed on the server. Client-supplied tenant ids are never used, and the
 * bridge refuses to run if that namespace is also configured as a customer tenant.
 * Connection strings are never logged or returned.
 *
 * Honesty: CPU_LIVE is the sole live execution substrate; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5); physical board remains "needs real board".
 */
import { tmpdir } from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import type { ExperienceRecord } from "@/core/experience-schema";
import {
  ExperienceAppendError, ExperienceIntegrityError, ExperienceStoreUnavailableError, type ExperienceStoreLike,
} from "@/core/experience-store";
import { DEFAULT_MEMORY_ROOT, HFMemory, type MemoryResult } from "@/core/hf-memory";
import { poolFor } from "@/core/neon-db";
import { NeonExperienceStore } from "@/core/neon-experience-store";
import { configuredExperienceStore, resolveStorageBackend } from "@/core/storage-provider";
import { loadTenantKeys, TENANT_ID_PATTERN } from "@/core/tenant-auth";

export const M639_MILESTONE = "M639" as const;
export const M639_CONTRACT = "aethel.enterprise-runtime.m639-vercel-durable-experience-bridge/1" as const;

/** Founder-only namespace, matching the local founder-z dataset. Never a customer tenant. */
export const M639_FOUNDER_NAMESPACE = "founder-z" as const;

type Env = Record<string, string | undefined>;

export type StorageNotConfigured = {
  ok: false;
  status: 503;
  code: "STORAGE_NOT_CONFIGURED";
  backend: "unconfigured";
  error: string;
};

const notConfigured = (error: string): StorageNotConfigured =>
  ({ ok: false, status: 503, code: "STORAGE_NOT_CONFIGURED", backend: "unconfigured", error });

export const isOnVercel = (env: Env = process.env) => Boolean(env.VERCEL);

/** True when root resolves to /tmp, /var/tmp, their /private forms, or os.tmpdir(). */
export function isEphemeralRoot(root: string): boolean {
  const resolved = path.resolve(root);
  return ["/tmp", "/var/tmp", "/private/tmp", "/private/var/tmp", tmpdir()].some((dir) => {
    const rel = path.relative(path.resolve(dir), resolved);
    return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
  });
}

/** Read-only view of records already verified by NeonExperienceStore. Never touches the filesystem. */
export class VerifiedExperienceSnapshot extends HFMemory {
  private readonly records: readonly ExperienceRecord[];

  constructor(records: readonly ExperienceRecord[]) {
    super(DEFAULT_MEMORY_ROOT, () => { throw new Error("Snapshot memory has no filesystem backing"); });
    this.records = [...records].sort((a, b) => (a.experience_id < b.experience_id ? -1 : a.experience_id > b.experience_id ? 1 : 0));
  }

  override readExperience(id: string): MemoryResult<ExperienceRecord> {
    const record = this.records.find((row) => row.experience_id === id);
    return record ? { ok: true, value: structuredClone(record) } : { ok: false, error: "ENOENT: no record with this experience_id" };
  }

  override listExperiences(): MemoryResult<ExperienceRecord[]> {
    return { ok: true, value: this.records.map((row) => structuredClone(row)) };
  }

  override writeExperience<T extends ExperienceRecord>(): MemoryResult<T> {
    return { ok: false, error: "Snapshot memory is read-only; append through the durable bridge" };
  }
}

const LIST_SQL = "SELECT tenant_id, experience_id, record_json, content_sha256, proof_timestamp "
  + "FROM shiyan.experiences WHERE tenant_id = $1 ORDER BY experience_id";

type StoredRow = { tenant_id: unknown; experience_id: unknown; record_json: unknown; content_sha256: unknown; proof_timestamp: unknown };

export interface DurableExperienceBridge {
  ok: true;
  backend: "neon";
  namespace: string;
  append<T extends ExperienceRecord>(record: T): Promise<T>;
  readById(id: string): Promise<ExperienceRecord>;
  snapshot(): Promise<HFMemory>;
}

export type ExperienceBridgeResolution =
  | { ok: true; backend: "filesystem"; memory: () => HFMemory }
  | DurableExperienceBridge
  | StorageNotConfigured;

function neonBridge(store: ExperienceStoreLike, pool: Pool, namespace: string): DurableExperienceBridge {
  return {
    ok: true,
    backend: "neon",
    namespace,
    async append<T extends ExperienceRecord>(record: T): Promise<T> {
      if (record.tenant_id !== undefined && record.tenant_id !== namespace) {
        throw new ExperienceAppendError(record.experience_id, "Record tenant does not match the founder namespace");
      }
      return store.append({ ...record, tenant_id: namespace });
    },
    async readById(id: string) {
      return store.readById(id);
    },
    async snapshot() {
      let rows: StoredRow[];
      try {
        rows = (await pool.query<StoredRow>(LIST_SQL, [namespace])).rows;
      } catch {
        throw new ExperienceStoreUnavailableError("*");
      }
      // Replay each fetched row through NeonExperienceStore so its integrity checks apply unchanged.
      const byId = new Map<unknown, StoredRow>();
      for (const row of rows) {
        if (row.tenant_id !== namespace || byId.has(row.experience_id)) {
          throw new ExperienceIntegrityError("*", "Stored listing identity mismatch");
        }
        byId.set(row.experience_id, row);
      }
      const replay = {
        async query(_sql: string, params: unknown[]) {
          const row = byId.get(params[1]);
          return { rows: row ? [row] : [] };
        },
      } as unknown as Pool;
      const verifier = new NeonExperienceStore(namespace, replay);
      const records: ExperienceRecord[] = [];
      for (const row of rows) records.push(await verifier.readById(String(row.experience_id)));
      return new VerifiedExperienceSnapshot(records);
    },
  };
}

/**
 * Resolve the founder experience store. An injected local HFMemory is honored only
 * when the filesystem backend is selected off Vercel.
 */
export function resolveExperienceBridge(env: Env = process.env, localMemory?: HFMemory): ExperienceBridgeResolution {
  const namespace = M639_FOUNDER_NAMESPACE;
  if (!TENANT_ID_PATTERN.test(namespace)) return notConfigured("Durable storage is not configured: invalid founder namespace");

  const backend = resolveStorageBackend(env);

  if (backend.kind === "neon") {
    if (env.AETHEL_TENANT_KEYS) {
      const keys = loadTenantKeys(env);
      if (!keys) return notConfigured("Durable storage is not configured: tenant key configuration is invalid");
      if (keys.has(namespace)) return notConfigured("Durable storage is not configured: founder namespace collides with a customer tenant");
    }
    const resolved = configuredExperienceStore(namespace, env);
    if (!resolved.ok) return notConfigured(resolved.error);
    if (resolved.backend !== "neon") return notConfigured("Durable storage is not configured: Neon storage is required");
    return neonBridge(resolved.store, poolFor("storage", backend.database), namespace);
  }

  if (backend.kind === "unconfigured") {
    if (isOnVercel(env) && env.AETHEL_HF_MEMORY_ROOT && isEphemeralRoot(env.AETHEL_HF_MEMORY_ROOT)) {
      return notConfigured(`Durable storage is not configured: ${backend.reason}; ephemeral temp storage is refused on Vercel`);
    }
    const resolved = configuredExperienceStore(namespace, env);
    return notConfigured(resolved.ok ? "Durable storage is not configured" : resolved.error);
  }

  if (isOnVercel(env)) {
    const localRoot = env.AETHEL_HF_MEMORY_ROOT || "/tmp/aethel-hf-memory";
    return notConfigured(isEphemeralRoot(localRoot)
      ? "Durable storage is not configured: ephemeral temp storage is refused on Vercel"
      : "Durable storage is not configured: only Neon storage is accepted on Vercel");
  }

  return {
    ok: true,
    backend: "filesystem",
    memory: () => localMemory ?? new HFMemory(env.AETHEL_HF_MEMORY_ROOT || DEFAULT_MEMORY_ROOT),
  };
}

export type ExperienceMemoryResolution =
  | { ok: true; backend: "filesystem" | "neon"; memory: HFMemory }
  | StorageNotConfigured;

/** Open a readable HFMemory view backed by the resolved store. */
export async function openExperienceMemory(env: Env = process.env, localMemory?: HFMemory): Promise<ExperienceMemoryResolution> {
  const bridge = resolveExperienceBridge(env, localMemory);
  if (!bridge.ok) return bridge;
  if (bridge.backend === "filesystem") return { ok: true, backend: "filesystem", memory: bridge.memory() };
  return { ok: true, backend: "neon", memory: await bridge.snapshot() };
}
