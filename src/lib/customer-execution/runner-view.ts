/**
 * Customer Execution v1, Phase 6 — pure view model for "Run your workload" on Workbench B (/workbench): submit a workload
 * and run it on the server CPU from the browser, through the EXISTING endpoints only:
 *   POST /api/v1/workloads              (submit; 201 created, 409 DUPLICATE_WORKLOAD carries the existing workload_id)
 *   POST /api/v1/workloads/{id}/execute (one measured, verified CPU run per call)
 *   GET  /api/v1/workloads/{id}         (refresh: full evidence and the configured rate, via evidence-view.ts / cost.ts)
 * The accepted families, sizes, distributions and seed range are passed in from the server's own contract code
 * (submitOptionsOf); nothing here invents a family or a size. The server stays authoritative and re-validates everything.
 * The key is a parameter of the request builders only: it goes into the Authorization header and nowhere else.
 * No browser APIs; testable offline (scripts/check-customer-execution-v1-phase6.ts).
 */
import { WORKLOAD_ID_INPUT_PATTERN, errorMessage, evidenceViewOf, proofPanelHref, shortSha } from "./evidence-view";

export const RUNNER_PANEL_ID = "run-your-workload" as const;
/** Hard client cap: at most this many sequential runs per click. The server separately caps runs per workload. */
export const RUNNER_MAX_RUNS_PER_CLICK = 5;
export const RUNNER_CONTRACT_VERSION = "aethel.workload/1" as const;
/** Same pattern the server enforces for client_request_id (the aethel.workload/1 contract). */
export const CLIENT_REQUEST_ID_INPUT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export type FamilyOption = { readonly id: string; readonly minSize: number; readonly maxSize: number; readonly distributions: readonly string[] };
export type SubmitOptions = { readonly families: readonly FamilyOption[]; readonly maxSeed: number };

/** Built on the server from FAMILY_IDS, SIZE_LIMITS, SORT_DISTRIBUTIONS and WORKLOAD_LIMITS.maxSeed. */
export function submitOptionsOf(familyIds: readonly string[], sizeLimits: Readonly<Record<string, readonly [number, number]>>, sortDistributions: readonly string[], maxSeed: number): SubmitOptions {
  return {
    families: familyIds.filter((id) => Array.isArray(sizeLimits[id])).map((id) => ({
      id, minSize: sizeLimits[id][0], maxSize: sizeLimits[id][1], distributions: id === "int-sort" ? [...sortDistributions] : [],
    })),
    maxSeed,
  };
}

export type SubmitForm = { readonly family: string; readonly size: string; readonly seed: string; readonly distribution: string; readonly clientRequestId: string };
export type SubmissionBody = {
  readonly contract_version: typeof RUNNER_CONTRACT_VERSION;
  readonly client_request_id: string;
  readonly workload: { readonly family: string; readonly size: number; readonly seed: number; readonly distribution?: string };
  readonly label: string;
};
export const RUNNER_LABEL = "Submitted from Workbench B" as const;

/** A readable, valid request id for a spec. Re-submitting the same spec with it returns 409 and the same workload. */
export function defaultClientRequestId(family: string, size: string, seed: string, distribution: string): string {
  const raw = "wb-" + family + "-n" + size.trim() + "-s" + seed.trim() + (distribution ? "-" + distribution : "");
  return raw.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80);
}

const DIGITS = /^[0-9]{1,10}$/;

/** Client-side validation mirroring the server contract. Returns the exact JSON body to POST. */
export function buildSubmission(form: SubmitForm, options: SubmitOptions): { readonly ok: true; readonly body: SubmissionBody; readonly json: string } | { readonly ok: false; readonly problems: readonly string[] } {
  const problems: string[] = [];
  const fam = options.families.find((f) => f.id === form.family);
  if (!fam) problems.push("Choose a workload family from the list.");
  const sizeText = form.size.trim(), seedText = form.seed.trim();
  const size = DIGITS.test(sizeText) ? Number(sizeText) : NaN;
  const seed = DIGITS.test(seedText) ? Number(seedText) : NaN;
  if (fam && !(Number.isInteger(size) && size >= fam.minSize && size <= fam.maxSize)) problems.push("Size must be a whole number from " + fam.minSize + " to " + fam.maxSize + " for " + fam.id + ".");
  if (!(Number.isInteger(seed) && seed >= 0 && seed <= options.maxSeed)) problems.push("Seed must be a whole number from 0 to " + options.maxSeed + ".");
  let distribution: string | undefined;
  if (form.distribution) {
    if (!fam || !fam.distributions.includes(form.distribution)) problems.push("Distribution applies to int-sort only (" + (options.families.find((f) => f.distributions.length)?.distributions.join(", ") ?? "none") + ").");
    else distribution = form.distribution;
  }
  const requestId = form.clientRequestId.trim();
  if (!CLIENT_REQUEST_ID_INPUT_PATTERN.test(requestId)) problems.push("Request id: 1–80 characters, letters, digits, . _ - (starting with a letter or digit).");
  if (problems.length || !fam) return { ok: false, problems };
  const body: SubmissionBody = {
    contract_version: RUNNER_CONTRACT_VERSION, client_request_id: requestId,
    workload: distribution ? { family: fam.id, size, seed, distribution } : { family: fam.id, size, seed },
    label: RUNNER_LABEL,
  };
  return { ok: true, body, json: JSON.stringify(body) };
}

type Init = { readonly method: "POST"; readonly headers: Readonly<Record<string, string>>; readonly body?: string; readonly cache: "no-store"; readonly credentials: "omit" };

/** The exact submit request (same origin; the key only in the Authorization header). */
export function submitRequest(json: string, key: string): { readonly url: string; readonly init: Init } {
  return { url: "/api/v1/workloads", init: { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: json, cache: "no-store", credentials: "omit" } };
}

/** The exact execute request: empty body, one run. */
export function executeRequest(workloadId: string, key: string): { readonly url: string; readonly init: Init } {
  return { url: "/api/v1/workloads/" + encodeURIComponent(workloadId.trim()) + "/execute", init: { method: "POST", headers: { Authorization: "Bearer " + key }, cache: "no-store", credentials: "omit" } };
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});

/** Customer-facing message for a failed submit or run. Never includes the key. */
export function runnerErrorMessage(status: number | "network", body: unknown): string {
  const b = obj(body);
  const code = typeof b.code === "string" ? b.code : "";
  const problems = Array.isArray(b.problems) ? b.problems.filter((p): p is string => typeof p === "string").slice(0, 6) : [];
  if (status === 400 && (code === "INVALID_SUBMISSION" || code === "INVALID_REQUEST") && problems.length) return "400 Bad request: " + problems.join("; ") + ".";
  if (status === 400 && code === "PAYLOAD_TOO_LARGE") return "400 Bad request: the request body is too large.";
  if (status === 409 && code === "RUN_LIMIT_REACHED") return "409 Run limit reached: this workload already has the server's maximum number of runs. Submit a new workload (new request id) to keep measuring.";
  if (status === 409 && code === "EXECUTION_CONFLICT") return "409 Conflict: another run of this workload was being recorded at the same moment. Nothing was overwritten; run again.";
  if (status === 409 && code === "DUPLICATE_WORKLOAD") return "409 Already exists: a workload with this request id already exists for this tenant.";
  if (status === 409) return "409 Conflict" + (typeof b.error === "string" ? ": " + b.error : ".");
  if (status === 429) return "429 Too many requests: the server asked to slow down. Wait a moment and try again.";
  return errorMessage(status);
}

export type SubmitOutcome =
  | { readonly kind: "created"; readonly workloadId: string; readonly message: string }
  | { readonly kind: "duplicate"; readonly workloadId: string; readonly message: string }
  | { readonly kind: "error"; readonly message: string };

/** Maps a submit response. 409 DUPLICATE_WORKLOAD with an id is not an error: the existing workload is reused. */
export function submitOutcomeOf(status: number | "network", body: unknown): SubmitOutcome {
  const b = obj(body);
  const id = typeof b.workload_id === "string" && WORKLOAD_ID_INPUT_PATTERN.test(b.workload_id) ? b.workload_id : null;
  if (status === 201 && b.ok === true && id) return { kind: "created", workloadId: id, message: "201 Created: workload " + id + " recorded. Run it on the server CPU below." };
  if (status === 409 && b.code === "DUPLICATE_WORKLOAD") {
    if (id) return { kind: "duplicate", workloadId: id, message: "409 Already exists: this tenant already has a workload with this request id, so its existing id " + id + " is used. Nothing new was recorded; use a different request id for a new workload." };
    return { kind: "error", message: "409 Already exists, but the response did not include the workload id. Use a different request id, or paste the existing workload id." };
  }
  return { kind: "error", message: runnerErrorMessage(status, body) };
}

export type RunSummary = {
  readonly runIndex: number | null;
  readonly state: string;
  readonly verified: boolean;
  readonly arm: string;
  readonly mode: string | null;
  readonly executionMs: number | null;
  readonly meteredCpuMs: number | null;
  readonly outputShort: string | null;
  readonly verifiedRuns: number;
  readonly runCount: number;
  readonly chainVerified: boolean;
  readonly chainLength: number;
};

/** One run's display row from an execute 201 body (or a GET body), via the Phase 4 view model. */
export function runSummaryOf(body: unknown): RunSummary | null {
  const m = evidenceViewOf(body);
  if (!m.ok || !m.view.latest) return null;
  const v = m.view, l = m.view.latest;
  return {
    runIndex: l.runIndex, state: l.state, verified: l.verified, arm: l.arm, mode: l.mode, executionMs: l.executionMs, meteredCpuMs: l.meteredCpuMs,
    outputShort: l.outputShort ?? shortSha(l.outputSha256), verifiedRuns: v.verifiedRuns, runCount: v.runCount, chainVerified: v.chain.verified, chainLength: v.chain.length,
  };
}

/** Requested runs per click, clamped to 1..RUNNER_MAX_RUNS_PER_CLICK. */
export function clampRunCount(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(RUNNER_MAX_RUNS_PER_CLICK, Math.max(1, Math.trunc(n)));
}

export type RunStep = { readonly ok: true; readonly summary: RunSummary } | { readonly ok: false; readonly message: string };
export type BatchResult = { readonly requested: number; readonly completed: number; readonly summaries: readonly RunSummary[]; readonly stoppedReason: string | null };

/**
 * Runs up to clampRunCount(count) runs strictly one after another (each awaits the previous). Stops on the first error and
 * on the first run that is not VERIFIED. Never loops beyond the cap.
 */
export async function runSequentially(count: number, runOnce: () => Promise<RunStep>, onStep?: (summary: RunSummary, index: number) => void): Promise<BatchResult> {
  const requested = clampRunCount(count);
  const summaries: RunSummary[] = [];
  for (let i = 0; i < requested; i++) {
    const step = await runOnce();
    if (!step.ok) return { requested, completed: summaries.length, summaries, stoppedReason: step.message };
    summaries.push(step.summary);
    onStep?.(step.summary, i);
    if (!step.summary.verified) return { requested, completed: summaries.length, summaries, stoppedReason: "Run " + (step.summary.runIndex ?? "?") + " is " + step.summary.state + " (not verified); stopped." };
  }
  return { requested, completed: summaries.length, summaries, stoppedReason: null };
}

/** Next pipeline steps for this workload; the URL carries the workload id only, never the key. */
export function stageLinks(workloadId: string): readonly { readonly label: string; readonly href: string }[] {
  const id = workloadId.trim();
  if (!WORKLOAD_ID_INPUT_PATTERN.test(id)) return [];
  return [
    { label: "Proof: measured evidence", href: proofPanelHref(id) },
    { label: "Acceptance", href: "/workbench/acceptance?workload=" + id },
    { label: "Paid conversion: measured cost", href: "/workbench/convert?workload=" + id },
  ];
}

// ---- Phase 6.1: keep the workload id in the address bar, and explain a disabled Run button ----

/** Query parameter that carries the workload id (and only the id) on /workbench. */
export const WORKLOAD_QUERY_PARAM = "workload" as const;

/**
 * Returns the address-bar URL (path + query + hash) with `workload` set to the id when the id is valid, or with `workload`
 * removed when it is empty or invalid. Every other query parameter and the hash are kept as they are. The result never
 * contains anything but the workload id in that one parameter; all other pre-existing `workload` values are dropped.
 */
export function urlWithWorkloadId(href: string, workloadId: string): string {
  const u = new URL(href);
  const id = workloadId.trim();
  const valid = WORKLOAD_ID_INPUT_PATTERN.test(id);
  if (u.searchParams.has(WORKLOAD_QUERY_PARAM)) {
    // Keep the parameter in its original position; collapse duplicates to this one entry.
    const entries = [...u.searchParams.entries()].filter(([k], i, all) => k !== WORKLOAD_QUERY_PARAM || all.findIndex(([k2]) => k2 === WORKLOAD_QUERY_PARAM) === i);
    u.search = "";
    for (const [k, v] of entries) {
      if (k === WORKLOAD_QUERY_PARAM) { if (valid) u.searchParams.append(k, id); }
      else u.searchParams.append(k, v);
    }
  } else if (valid) u.searchParams.append(WORKLOAD_QUERY_PARAM, id);
  return u.pathname + u.search + u.hash;
}

export const RUN_NEEDS_ID_HINT = "Enter or submit a workload id (wl- followed by 32 hex characters) to run." as const;
export const RUN_NEEDS_KEY_HINT = "Enter your tenant API key above before running; without it the run is refused (401)." as const;
export const RUN_ID_HINT_ID = "run-your-workload-id-hint" as const;
export const RUN_KEY_HINT_ID = "run-your-workload-key-hint" as const;

export type RunHint = { readonly kind: "needs-id" | "needs-key"; readonly id: string; readonly text: string } | null;

/**
 * Hint shown next to the Run button. When the id is not valid, Run is disabled and the id hint is shown (also while busy).
 * When the id is valid but the key field is empty, a soft key hint is shown and Run stays enabled (the existing 401 handling
 * and the key check before any request are unchanged). Otherwise no hint.
 */
export function runHintOf(idOk: boolean, keyEntered: boolean): RunHint {
  if (!idOk) return { kind: "needs-id", id: RUN_ID_HINT_ID, text: RUN_NEEDS_ID_HINT };
  if (!keyEntered) return { kind: "needs-key", id: RUN_KEY_HINT_ID, text: RUN_NEEDS_KEY_HINT };
  return null;
}
