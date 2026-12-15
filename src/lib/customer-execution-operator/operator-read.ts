/**
 * Customer Execution v1, Phase 7 — server-side, read-only cross-tenant read for the operator page.
 *
 * Gate: the existing operator credential LEDGER_ADMIN_SECRET (already used by the ledger admin gate). Unset or empty
 * means the gate is not configured and the operator page fails closed (404; the server action stays locked).
 * Read: tenant ids from the existing AETHEL_TENANT_KEYS map (ids only; the hashes are never read out), then per tenant
 * the existing store.list(), getWorkload() and attachExecution(). This module never appends, writes or bills.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { loadTenantKeys } from "../../core/tenant-auth";
import { costRateConfig } from "../customer-execution/cost";
import { configuredWorkloadEventStore } from "../customer-execution/event-store";
import { attachExecution } from "../customer-execution/execute";
import {
  OPERATOR_MAX_WORKLOADS_PER_TENANT, operatorRateOf, operatorViewOf, tenantViewOf, unavailableTenantOf, workloadRowOf,
  type OperatorTenantView, type OperatorView, type OperatorWorkloadRow,
} from "./operator-view";
import { getWorkload } from "../customer-execution/service";
import { configuredWorkloadStore, type StoredWorkload } from "../customer-execution/store";

type Env = Record<string, string | undefined>;

/** Existing operator credential (ledger admin gate). No new secret or env value. */
export const OPERATOR_GATE_ENV = "LEDGER_ADMIN_SECRET" as const;
export const OPERATOR_ATTEMPTS_PER_WINDOW = 20;
export const OPERATOR_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export function operatorGateConfigured(env: Env = process.env): boolean {
  const v = env[OPERATOR_GATE_ENV];
  return typeof v === "string" && v.length > 0;
}

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Constant-time comparison of sha256 digests. False when the gate is unconfigured or the input is not a non-empty string. */
export function operatorCredentialMatches(given: unknown, env: Env = process.env): boolean {
  const secret = env[OPERATOR_GATE_ENV];
  if (typeof secret !== "string" || secret.length === 0) return false;
  if (typeof given !== "string" || given.length === 0 || given.length > 1024) return false;
  return timingSafeEqual(digest(given), digest(secret));
}

const attempts = new Map<string, { windowStart: number; count: number }>();

/** Best-effort per-instance attempt limiter held in memory only (no store, cookie or Redis write). */
export function operatorAttemptAllowed(client: string, nowMs: number): boolean {
  const key = client.slice(0, 64) || "unknown";
  const cur = attempts.get(key);
  if (!cur || nowMs - cur.windowStart >= OPERATOR_ATTEMPT_WINDOW_MS) {
    if (attempts.size > 5000) attempts.clear();
    attempts.set(key, { windowStart: nowMs, count: 1 });
    return true;
  }
  cur.count += 1;
  return cur.count <= OPERATOR_ATTEMPTS_PER_WINDOW;
}

async function tenantView(tenant: string, env: Env, rate: ReturnType<typeof operatorRateOf>): Promise<OperatorTenantView> {
  const storage = configuredWorkloadStore(tenant, env);
  if (!storage.ok) return unavailableTenantOf(tenant, rate);
  const store = storage.store;
  const eventsResolution = configuredWorkloadEventStore(tenant, env);
  const events = eventsResolution.ok
    ? eventsResolution.store
    : { available: false as const, code: "STORAGE_NOT_CONFIGURED" as const, reason: eventsResolution.error };
  let records: readonly StoredWorkload[];
  try { records = await store.list(); } catch { return unavailableTenantOf(tenant, rate); }
  const newestFirst = [...records].reverse().slice(0, OPERATOR_MAX_WORKLOADS_PER_TENANT);
  const rows: OperatorWorkloadRow[] = [];
  for (const stored of newestFirst) {
    const outcome = await attachExecution(await getWorkload(stored.record.workload_id, store), events, store);
    rows.push(workloadRowOf(stored.record, outcome, rate));
  }
  return tenantViewOf(tenant, rows, records.length, rate);
}

/** Every configured tenant's workloads, read through the existing read path. Call only after operatorCredentialMatches. */
export async function readOperatorView(env: Env = process.env, now: Date = new Date()): Promise<OperatorView> {
  const keys = loadTenantKeys(env);
  const tenants = keys ? [...keys.keys()].sort() : [];
  const rate = operatorRateOf(costRateConfig(env).usd_per_cpu_second);
  const views: OperatorTenantView[] = [];
  for (const tenant of tenants) views.push(await tenantView(tenant, env, rate));
  return operatorViewOf(now.toISOString(), keys !== null, rate, views);
}
