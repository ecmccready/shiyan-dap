/**
 * aethel.exec/1 — stateless predictive engine-selection advisory (frozen contract; docs/aethel-exec-contract.md).
 * A sibling of aethel.run/1 and Platform Contract 1.1, which are not changed. Nothing is stored; nothing is executed.
 */
export const EXEC_CONTRACT_VERSION = "aethel.exec/1" as const;

/** Frozen input bounds. D = 256 is the sealed element count; the largest sealed held-out frame had 243 events. */
export const EXEC_LIMITS = {
  minFrames: 1,
  maxFrames: 1024,
  minEvents: 0,
  maxEvents: 256,
  maxBodyBytes: 65536,
  requestIdPattern: "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$",
} as const;

export interface ExecAdviseRequest {
  contract_version: typeof EXEC_CONTRACT_VERSION;
  request_id: string;
  events_per_frame: number[];
}

const ALLOWED = new Set(["contract_version", "request_id", "events_per_frame"]);
/** Fields that would let a caller assert identity or results; named in the error so the rejection is explicit. */
export const REJECTED_CALLER_FIELDS: readonly string[] = [
  "tenant", "tenant_id", "tenantId", "customer", "codes", "frames", "verdict", "hash", "request_sha256", "response_sha256",
  "substrates", "timing_ms", "executed_on", "evidence", "provenance",
];
const REQUEST_ID = new RegExp(EXEC_LIMITS.requestIdPattern);

/** Returns a list of problems; empty means valid. Unknown fields are rejected. */
export function validateExecRequest(value: unknown): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return ["body must be a JSON object"];
  const v = value as Record<string, unknown>;
  const problems: string[] = [];
  for (const k of Object.keys(v)) {
    if (ALLOWED.has(k)) continue;
    problems.push(REJECTED_CALLER_FIELDS.includes(k) ? "caller-supplied field rejected: " + k : "unknown field: " + k);
  }
  if (v.contract_version !== EXEC_CONTRACT_VERSION) problems.push('contract_version must be "' + EXEC_CONTRACT_VERSION + '"');
  if (typeof v.request_id !== "string" || !REQUEST_ID.test(v.request_id)) problems.push("request_id must match " + EXEC_LIMITS.requestIdPattern);
  const e = v.events_per_frame;
  if (!Array.isArray(e)) problems.push("events_per_frame must be an array of integers");
  else {
    if (e.length < EXEC_LIMITS.minFrames || e.length > EXEC_LIMITS.maxFrames) problems.push("events_per_frame must hold " + EXEC_LIMITS.minFrames + ".." + EXEC_LIMITS.maxFrames + " frames");
    const bad = e.findIndex((x) => typeof x !== "number" || !Number.isSafeInteger(x) || x < EXEC_LIMITS.minEvents || x > EXEC_LIMITS.maxEvents);
    if (bad >= 0) problems.push("events_per_frame[" + bad + "] must be an integer " + EXEC_LIMITS.minEvents + ".." + EXEC_LIMITS.maxEvents);
  }
  return problems;
}
