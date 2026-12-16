/**
 * Customer Execution v1, Phase 8 — server-side, read-only usage read for the operator's usage statement.
 *
 * Tenant ids come from the existing AETHEL_TENANT_KEYS map (ids only; the hashes are never read out). Per tenant it uses the
 * existing stores: store.list() (every record integrity-checked) and events.listFor(id), then verifyChain() and runsOf(),
 * the same chain verification and verified-run derivation behind GET /api/v1/workloads/{id} (Phases 2–5). A run's
 * timestamp is the "at" of its last event (the VERIFIED event for a verified run), set by the server clock when the run
 * was recorded and covered by the event's SHA-256 in the hash chain. This module never appends, writes or bills.
 */
import { loadTenantKeys } from "../../core/tenant-auth";
import { costRateConfig } from "../customer-execution/cost";
import { configuredWorkloadEventStore, type WorkloadEventStore } from "../customer-execution/event-store";
import { EventChainError, runsOf, verifyChain } from "../customer-execution/events";
import { configuredWorkloadStore, type StoredWorkload } from "../customer-execution/store";
import {
  STATEMENT_UNKNOWN_TENANT_MESSAGE, buildUsageStatement,
  type StatementRange, type StatementTenantInput, type StatementWorkloadInput, type UsageStatement,
} from "./usage-statement";

type Env = Record<string, string | undefined>;

async function workloadInput(stored: StoredWorkload, events: Pick<WorkloadEventStore, "listFor">): Promise<StatementWorkloadInput> {
  const record = stored.record;
  const base = { workloadId: record.workload_id, family: record.workload.family, size: record.workload.size };
  try {
    const list = await events.listFor(record.workload_id);
    verifyChain(list, record.tenant_id, record.workload_id, stored.record_sha256);
    const lastAt = new Map<number, string>();
    for (const s of list) lastAt.set(s.event.run_index, s.event.at);
    const runs = runsOf(list).map((r) => ({
      runIndex: r.run_index,
      at: lastAt.get(r.run_index) ?? "",
      verified: r.verified,
      meteredCpuMs: r.verified && r.execution ? r.execution.metered_cpu_ms : null,
    }));
    return { ...base, read: "ok", runs };
  } catch (error) {
    return { ...base, read: error instanceof EventChainError ? "integrity failed" : "read failed", runs: [] };
  }
}

async function tenantInput(tenant: string, env: Env): Promise<StatementTenantInput> {
  const storage = configuredWorkloadStore(tenant, env);
  const events = configuredWorkloadEventStore(tenant, env);
  if (!storage.ok || !events.ok) return { tenant, storage: "unavailable", workloads: [] };
  let records: readonly StoredWorkload[];
  try { records = await storage.store.list(); } catch { return { tenant, storage: "unavailable", workloads: [] }; }
  const workloads: StatementWorkloadInput[] = [];
  for (const stored of records) workloads.push(await workloadInput(stored, events.store));
  return { tenant, storage: "ok", workloads };
}

/** The usage statement for the range. Call only after operatorCredentialMatches. */
export async function readUsageStatement(env: Env, range: StatementRange, now: Date = new Date()):
  Promise<{ readonly ok: true; readonly statement: UsageStatement } | { readonly ok: false; readonly message: string }> {
  const keys = loadTenantKeys(env);
  const configured = keys ? [...keys.keys()].sort() : [];
  const tenants = range.tenant === null ? configured : configured.filter((t) => t === range.tenant);
  if (range.tenant !== null && tenants.length === 0) return { ok: false, message: STATEMENT_UNKNOWN_TENANT_MESSAGE };
  const inputs: StatementTenantInput[] = [];
  for (const tenant of tenants) inputs.push(await tenantInput(tenant, env));
  return { ok: true, statement: buildUsageStatement({ generatedAt: now.toISOString(), range, usdPerCpuSecond: costRateConfig(env).usd_per_cpu_second, tenants: inputs }) };
}
