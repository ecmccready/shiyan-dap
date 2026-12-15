/**
 * Customer Execution v1 — HTTP adapters for the aethel.workload/1 routes (Phase 1 submission + retrieval, Phase 2
 * execute). Route files stay thin (HTTP verbs and route config only). Order on every request: tenant authentication
 * first, then storage resolution, then the body.
 */
import { authenticateTenant } from "../../core/tenant-auth";
import { WORKLOAD_LIMITS } from "./contract";
import { configuredWorkloadEventStore, type WorkloadEventStore } from "./event-store";
import type { ExecutionUnavailable } from "./events";
import { attachExecution, executeWorkload, validateExecuteBody } from "./execute";
import { costRateConfig } from "./cost";
import { getWorkload, listWorkloads, submitWorkload, workloadError, type WorkloadOutcome } from "./service";
import { configuredWorkloadStore, type WorkloadStore } from "./store";

type Env = Record<string, string | undefined>;

export const WORKLOAD_RESPONSE_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Authorization",
  "X-Content-Type-Options": "nosniff",
});

export type WorkloadRouteDeps = {
  readonly env?: Env;
  readonly store?: (tenant: string) => WorkloadStore;
  readonly events?: (tenant: string) => WorkloadEventStore;
  readonly now?: () => Date;
};

function respond<B>(outcome: WorkloadOutcome<B>): Response {
  return Response.json(outcome.body, { status: outcome.status, headers: WORKLOAD_RESPONSE_HEADERS });
}

type Gate = { readonly ok: true; readonly tenant: string; readonly store: WorkloadStore } | { readonly ok: false; readonly response: Response };

function gate(request: Request, deps: WorkloadRouteDeps): Gate {
  const env = deps.env ?? process.env;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return { ok: false, response: respond(workloadError(auth.status, auth.code, auth.error)) };
  if (deps.store) return { ok: true, tenant: auth.tenant, store: deps.store(auth.tenant) };
  const storage = configuredWorkloadStore(auth.tenant, env);
  if (!storage.ok) return { ok: false, response: respond(workloadError(storage.status, storage.code, storage.error)) };
  return { ok: true, tenant: auth.tenant, store: storage.store };
}

export async function handleWorkloadSubmit(request: Request, deps: WorkloadRouteDeps = {}): Promise<Response> {
  const g = gate(request, deps);
  if (!g.ok) return g.response;
  let text: string;
  try { text = await request.text(); } catch { return respond(workloadError(400, "INVALID_JSON", "Unreadable body")); }
  if (new TextEncoder().encode(text).length > WORKLOAD_LIMITS.maxBodyBytes) return respond(workloadError(400, "PAYLOAD_TOO_LARGE", "Body exceeds " + WORKLOAD_LIMITS.maxBodyBytes + " bytes"));
  let body: unknown;
  try { body = JSON.parse(text); } catch { return respond(workloadError(400, "INVALID_JSON", "Invalid JSON")); }
  return respond(await submitWorkload(g.tenant, body, g.store, deps.now));
}

export async function handleWorkloadList(request: Request, deps: WorkloadRouteDeps = {}): Promise<Response> {
  const g = gate(request, deps);
  if (!g.ok) return g.response;
  let limit: string | null = null;
  try { limit = new URL(request.url).searchParams.get("limit"); } catch { limit = "invalid"; }
  return respond(await listWorkloads(g.tenant, limit, g.store));
}

function eventStoreFor(tenant: string, deps: WorkloadRouteDeps): WorkloadEventStore | ExecutionUnavailable {
  if (deps.events) return deps.events(tenant);
  const storage = configuredWorkloadEventStore(tenant, deps.env ?? process.env);
  return storage.ok ? storage.store : { available: false, code: storage.code, reason: storage.error };
}

/**
 * GET one workload: the unchanged Phase 1 body plus a derived, read-only execution view (Phase 2) with the Phase 3 per-arm
 * comparison, and (Phase 5) the declared CPU rate config (cost_rate). The rate is server config only; it is served behind
 * the same tenant authentication and never changes a stored record or event.
 */
export async function handleWorkloadGet(request: Request, id: string, deps: WorkloadRouteDeps = {}): Promise<Response> {
  const g = gate(request, deps);
  if (!g.ok) return g.response;
  const outcome = await getWorkload(id, g.store);
  if (outcome.status !== 200) return respond(outcome);
  const withExecution = await attachExecution(outcome, eventStoreFor(g.tenant, deps), g.store);
  if (withExecution.status !== 200) return respond(withExecution);
  return respond({ status: withExecution.status, body: { ...withExecution.body, cost_rate: costRateConfig(deps.env ?? process.env) } });
}

/** POST execute (Phase 2, arm selection Phase 3): auth, storage, then the optional body; appends one measured, verified CPU run. */
export async function handleWorkloadExecute(request: Request, id: string, deps: WorkloadRouteDeps = {}): Promise<Response> {
  const g = gate(request, deps);
  if (!g.ok) return g.response;
  const events = eventStoreFor(g.tenant, deps);
  if ("available" in events) return respond(workloadError(503, events.code, events.reason));
  let text: string;
  try { text = await request.text(); } catch { return respond(workloadError(400, "INVALID_JSON", "Unreadable body")); }
  const checked = validateExecuteBody(text);
  if (!checked.ok) return respond(workloadError(400, checked.code, "Invalid execute request", { problems: checked.problems }));
  return respond(await executeWorkload(id, g.store, events, deps.now));
}
