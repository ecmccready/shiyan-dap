/**
 * Customer Execution v1, Phase 1 — aethel.workload/1 submission contract (workload submission + retrieval).
 *
 * Workspace A owns the intelligence, Workbench B owns the execution, and the client owns the workload and receives
 * independently inspectable evidence. Phase 1 records and returns a customer workload with its lifecycle state, SHA-256
 * evidence commitments and four telemetry pillars. It executes nothing: every measurement field is null until a real CPU
 * execution produces it in a later phase. CPU is the only live customer execution substrate; the 4D-SCP shadow runner
 * and engine stub are not reachable from this contract.
 *
 * Reuses (read-only imports, nothing modified): workload families, generators and certificates from
 * src/lib/aethel-v1/workloads.ts; per-family size limits from src/lib/aethel-v1/decision-engine.ts.
 */
import { SIZE_LIMITS } from "../aethel-v1/decision-engine";
import { FAMILY_IDS, isFamilyId, type FamilyId, type SortDistribution } from "../aethel-v1/workloads";

export const WORKLOAD_CONTRACT_VERSION = "aethel.workload/1" as const;

export const WORKLOAD_LIMITS = Object.freeze({
  maxBodyBytes: 16 * 1024,
  maxSeed: 4294967295,
  maxLabelChars: 120,
  listDefault: 50,
  listMax: 100,
});

export const CLIENT_REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
export const WORKLOAD_ID_PATTERN = /^wl-[0-9a-f]{32}$/;
export const SORT_DISTRIBUTIONS: readonly SortDistribution[] = Object.freeze(["uniform", "few-unique", "nearly-sorted"]);

/** Lifecycle states in implementation order. Phase 1 creates SUBMITTED only; later phases append transitions. */
export const WORKLOAD_LIFECYCLE_STATES = Object.freeze([
  "SUBMITTED", "SELECTED", "EXECUTING", "EXECUTED", "VERIFIED", "FAILED", "REJECTED",
] as const);
export type WorkloadLifecycleState = (typeof WORKLOAD_LIFECYCLE_STATES)[number];

export type WorkloadSpec = {
  readonly family: FamilyId;
  readonly size: number;
  readonly seed: number;
  readonly distribution?: SortDistribution;
};

export type WorkloadSubmission = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly client_request_id: string;
  readonly workload: WorkloadSpec;
  readonly label: string | null;
};

export type SubmissionCheck =
  | { readonly ok: true; readonly submission: WorkloadSubmission }
  | { readonly ok: false; readonly problems: readonly string[] };

const TOP_LEVEL_FIELDS: readonly string[] = ["contract_version", "client_request_id", "workload", "label"];
const WORKLOAD_FIELDS: readonly string[] = ["family", "size", "seed", "distribution"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Strict, non-throwing validation. Unknown fields (tenant, verdicts, timings, hashes, outputs, substrates) are rejected. */
export function validateWorkloadSubmission(value: unknown): SubmissionCheck {
  const problems: string[] = [];
  try {
    if (!isRecord(value)) return { ok: false, problems: ["body must be a JSON object"] };
    for (const key of Object.keys(value)) if (!TOP_LEVEL_FIELDS.includes(key)) problems.push("unknown field " + JSON.stringify(key).slice(0, 80));
    if (value.contract_version !== WORKLOAD_CONTRACT_VERSION) problems.push("contract_version must be " + WORKLOAD_CONTRACT_VERSION);
    const requestId = value.client_request_id;
    if (typeof requestId !== "string" || !CLIENT_REQUEST_ID_PATTERN.test(requestId)) problems.push("client_request_id must match " + CLIENT_REQUEST_ID_PATTERN.source);
    const label = value.label;
    if (label !== undefined && label !== null && (typeof label !== "string" || label.length > WORKLOAD_LIMITS.maxLabelChars || /[\u0000-\u001f\u007f]/.test(label))) {
      problems.push("label must be a string of at most " + WORKLOAD_LIMITS.maxLabelChars + " printable characters or null");
    }
    const w = value.workload;
    let spec: WorkloadSpec | null = null;
    if (!isRecord(w)) problems.push("workload must be an object { family, size, seed, distribution? }");
    else {
      for (const key of Object.keys(w)) if (!WORKLOAD_FIELDS.includes(key)) problems.push("unknown workload field " + JSON.stringify(key).slice(0, 80));
      const family = w.family;
      if (typeof family !== "string" || !isFamilyId(family)) problems.push("workload.family must be one of " + FAMILY_IDS.join(", "));
      else {
        const [lo, hi] = SIZE_LIMITS[family];
        const size = w.size, seed = w.seed, distribution = w.distribution;
        if (typeof size !== "number" || !Number.isInteger(size) || size < lo || size > hi) problems.push("workload.size must be an integer in " + lo + ".." + hi + " for " + family);
        if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > WORKLOAD_LIMITS.maxSeed) problems.push("workload.seed must be an integer in 0.." + WORKLOAD_LIMITS.maxSeed);
        let dist: SortDistribution | undefined;
        if (distribution !== undefined) {
          if (family !== "int-sort") problems.push("workload.distribution applies to int-sort only");
          else if (typeof distribution !== "string" || !(SORT_DISTRIBUTIONS as readonly string[]).includes(distribution)) problems.push("workload.distribution must be one of " + SORT_DISTRIBUTIONS.join(", "));
          else dist = distribution as SortDistribution;
        }
        if (typeof size === "number" && typeof seed === "number") spec = dist ? { family, size, seed, distribution: dist } : { family, size, seed };
      }
    }
    if (problems.length > 0 || spec === null || typeof requestId !== "string") return { ok: false, problems: problems.length ? problems : ["invalid submission"] };
    return {
      ok: true,
      submission: { contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: requestId, workload: spec, label: typeof label === "string" ? label : null },
    };
  } catch {
    // Exotic inputs (throwing getters, proxies) are rejected, never thrown.
    return { ok: false, problems: ["body could not be inspected"] };
  }
}
