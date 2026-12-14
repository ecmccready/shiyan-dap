/**
 * Customer Execution v1, Phase 4 — pure view model for the "Measured execution evidence" panels on the existing proof
 * (/workbench/proof) and acceptance (/workbench/acceptance) pages.
 *
 * Input: the JSON body the customer's own authenticated GET /api/v1/workloads/{id} returned (unknown, validated here).
 * Output: display rows only. Nothing is computed beyond formatting and picking fields: no number is estimated,
 * interpolated or invented, and a field the response does not carry is shown as not recorded. Handles every shape the
 * API has served: Phase 1 only (no runs), Phase 2 (no arm_comparison), Phase 3 policy /1 (no best_arm_status, no spread)
 * and Phase 3.1 policy /2. No browser APIs; testable offline (scripts/check-customer-execution-v1-phase4.ts).
 */

export const EVIDENCE_PANEL_ID = "measured-execution-evidence" as const;
export const WORKLOAD_ID_INPUT_PATTERN = /^wl-[0-9a-f]{32}$/;
/** Same shape authenticateTenant accepts for a bearer token (src/core/tenant-auth.ts). */
export const TENANT_KEY_INPUT_PATTERN = /^[A-Za-z0-9._~-]{16,256}$/;
export const MEASURED_LABEL = "Measured on server CPU (Vercel serverless)" as const;
export const NO_RATE_LABEL = "no rate configured" as const;
export const NOT_RECORDED = "not recorded" as const;
export const BOUNDARY_LINES = Object.freeze([
  "CPU is the sole live customer execution substrate.",
  "4D-SCP STUB_ONLY (shadow advisory only, not used in these runs).",
  "Physical board: \"needs real board\".",
  "Acquisition gate: LOCKED (0 of 5).",
] as const);
export const PIPELINE_LINKS = Object.freeze([
  { label: "Commercial Entry", href: "/" },
  { label: "Workspace A", href: "/workspace" },
  { label: "Workbench B", href: "/workbench" },
  { label: "Proof", href: "/workbench/proof" },
  { label: "Acceptance", href: "/workbench/acceptance" },
  { label: "Paid conversion", href: "/workbench/convert" },
  { label: "back to Workspace A", href: "/workspace" },
] as const);

export type EvidenceShape = "phase1-no-runs" | "phase2" | "phase3-policy-v1" | "phase3.1-policy-v2" | "execution-unavailable";
export type BestArmStatusView = "provisional" | "settled" | "none" | "not recorded";

export type ArmRowView = {
  readonly arm: string;
  readonly role: string;
  readonly eligible: boolean | null;
  readonly samples: number | null;
  readonly medianMs: number | null;
  readonly minMs: number | null;
  readonly maxMs: number | null;
  readonly medianCpuMs: number | null;
  readonly minCpuMs: number | null;
  readonly maxCpuMs: number | null;
  readonly overlapsBest: boolean | null;
  readonly speedupVsReference: number | null;
};

export type EvidenceView = {
  readonly shape: EvidenceShape;
  readonly workloadId: string;
  readonly family: string;
  readonly size: number | null;
  readonly seed: number | null;
  readonly distribution: string | null;
  readonly recordSha256: string;
  readonly state: string;
  readonly runCount: number;
  readonly verifiedRuns: number;
  readonly latest: null | {
    readonly runIndex: number | null;
    readonly state: string;
    readonly verified: boolean;
    readonly arm: string;
    readonly mode: string | null;
    readonly executionMs: number | null;
    readonly meteredCpuMs: number | null;
    readonly outputSha256: string | null;
    readonly outputShort: string | null;
    readonly costLabel: string;
    readonly host: string | null;
  };
  readonly comparison: null | {
    readonly policy: string;
    readonly armCohortKey: string | null;
    readonly bestArm: string | null;
    readonly bestArmStatus: BestArmStatusView;
    readonly nextSelection: null | { readonly mode: string; readonly arm: string; readonly trigger: string | null };
    readonly rows: readonly ArmRowView[];
    readonly hasSpread: boolean;
  };
  readonly chain: { readonly verified: boolean; readonly length: number; readonly headSha256: string | null };
  readonly unavailableReason: string | null;
  readonly boundary: { readonly physicalBoard: string | null; readonly acquisitionGate: string | null; readonly scp4d: string | null; readonly liveSubstrate: string | null };
};

export type EvidenceResult = { readonly ok: true; readonly view: EvidenceView } | { readonly ok: false; readonly message: string };

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

export const shortSha = (sha: string | null): string | null => (sha && sha.length > 16 ? sha.slice(0, 8) + "…" + sha.slice(-4) : sha);

/** Customer-facing message for a non-200 GET or a failed request. Never includes the key. */
export function errorMessage(status: number | "network"): string {
  if (status === "network") return "Network error: the request did not reach the server. Check your connection and try again.";
  if (status === 401) return "401 Unauthorized: the tenant API key was not accepted. Check that you pasted the raw key (not its SHA-256 hash).";
  if (status === 404) return "404 Not found: no workload with this id exists for this tenant.";
  if (status === 503) return "503 Service unavailable: workload storage or tenant authentication is not configured or not reachable right now.";
  if (status === 400) return "400 Bad request: the workload id is not in the expected format (wl- followed by 32 hex characters).";
  if (status === 422) return "422 Integrity check failed: the stored workload or its events did not verify.";
  return "Unexpected response (HTTP " + status + ").";
}

/** Input checks before any request is made (the key is never echoed back). */
export function checkInputs(workloadId: string, key: string): string | null {
  if (!WORKLOAD_ID_INPUT_PATTERN.test(workloadId.trim())) return "Enter a workload id like wl- followed by 32 lowercase hex characters.";
  if (!TENANT_KEY_INPUT_PATTERN.test(key)) return "Enter your tenant API key (16–256 characters: letters, digits, . _ ~ -).";
  return null;
}

/** The exact request the panel makes (same origin, key only in the Authorization header, never in the URL). */
export function evidenceRequest(workloadId: string, key: string): { readonly url: string; readonly init: { readonly method: "GET"; readonly headers: Readonly<Record<string, string>>; readonly cache: "no-store"; readonly credentials: "omit" } } {
  return { url: "/api/v1/workloads/" + encodeURIComponent(workloadId.trim()), init: { method: "GET", headers: { Authorization: "Bearer " + key }, cache: "no-store", credentials: "omit" } };
}

/** curl template for independent verification (placeholder, never a real key). */
export function curlTemplate(origin: string, workloadId: string): string {
  return "curl -sS -H \"Authorization: Bearer $TENANT_API_KEY\" \"" + origin + "/api/v1/workloads/" + (WORKLOAD_ID_INPUT_PATTERN.test(workloadId) ? workloadId : "wl-<your workload id>") + "\"";
}

function rowOf(a: Json): ArmRowView {
  return {
    arm: str(a.arm) ?? "?", role: str(a.arm_role) ?? NOT_RECORDED, eligible: bool(a.eligible), samples: num(a.verified_samples),
    medianMs: num(a.median_execution_ms), minMs: num(a.min_execution_ms), maxMs: num(a.max_execution_ms),
    medianCpuMs: num(a.median_metered_cpu_ms), minCpuMs: num(a.min_metered_cpu_ms), maxCpuMs: num(a.max_metered_cpu_ms),
    overlapsBest: bool(a.overlaps_best), speedupVsReference: num(a.speedup_vs_reference_median),
  };
}

/** Maps a 200 GET body to the panel view. Rejects anything that is not a workload body. */
export function evidenceViewOf(body: unknown): EvidenceResult {
  const b = obj(body);
  if (b.ok !== true || typeof b.workload_id !== "string" || typeof b.record_sha256 !== "string") return { ok: false, message: "The response is not a workload record." };
  const record = obj(b.workload);
  const spec = obj(record.workload);
  const ex = obj(b.execution);
  const boundarySrc = obj(Object.keys(obj(ex.boundary)).length ? ex.boundary : record.boundary);
  const boundary = { physicalBoard: str(boundarySrc.physical_board), acquisitionGate: str(boundarySrc.acquisition_gate), scp4d: str(boundarySrc.scp4d), liveSubstrate: str(boundarySrc.live_customer_substrate) };
  const base = {
    workloadId: b.workload_id, family: str(spec.family) ?? NOT_RECORDED, size: num(spec.size), seed: num(spec.seed), distribution: str(spec.distribution),
    recordSha256: b.record_sha256, boundary,
  };
  if (ex.available !== true) {
    return { ok: true, view: { ...base, shape: "execution-unavailable", state: str(obj(record.lifecycle).state) ?? NOT_RECORDED, runCount: 0, verifiedRuns: 0, latest: null, comparison: null, chain: { verified: false, length: 0, headSha256: null }, unavailableReason: str(ex.reason) ?? "Execution history is not available." } };
  }
  const runCount = num(ex.run_count) ?? 0;
  const lr = obj(ex.latest_run);
  const lx = obj(lr.execution);
  const tel = obj(lr.telemetry);
  const cost = obj(tel.cost);
  const latest = runCount > 0 && Object.keys(lr).length ? {
    runIndex: num(lr.run_index), state: str(lr.state) ?? NOT_RECORDED, verified: lr.verified === true,
    arm: str(lx.arm) ?? str(obj(lr.selection).arm) ?? NOT_RECORDED, mode: str(obj(obj(lr.selection).arm_policy).mode),
    executionMs: num(lx.execution_ms), meteredCpuMs: num(lx.metered_cpu_ms),
    outputSha256: str(lx.output_sha256), outputShort: shortSha(str(lx.output_sha256)),
    costLabel: cost.cost_per_workload === null || cost.cost_per_workload === undefined ? NO_RATE_LABEL : String(cost.cost_per_workload) + (str(cost.currency) ? " " + String(cost.currency) : ""),
    host: str(lx.host),
  } : null;
  const c = obj(ex.arm_comparison);
  const policy = str(c.policy);
  let comparison: EvidenceView["comparison"] = null;
  if (policy) {
    const rows = arr(c.arms).map(rowOf);
    const status = str(c.best_arm_status);
    const ns = obj(c.next_selection);
    comparison = {
      policy, armCohortKey: str(c.arm_cohort_key), bestArm: str(c.best_arm),
      bestArmStatus: status === "provisional" || status === "settled" || status === "none" ? status : "not recorded",
      nextSelection: str(ns.mode) ? { mode: str(ns.mode) as string, arm: str(ns.arm) ?? NOT_RECORDED, trigger: str(ns.trigger) } : null,
      rows, hasSpread: rows.some((r) => r.minMs !== null || r.maxMs !== null),
    };
  }
  const chain = obj(ex.chain);
  const shape: EvidenceShape = runCount === 0 ? "phase1-no-runs" : !policy ? "phase2" : policy === "aethel.arm-select/1" ? "phase3-policy-v1" : "phase3.1-policy-v2";
  return {
    ok: true,
    view: {
      ...base, shape, state: str(ex.state) ?? NOT_RECORDED, runCount, verifiedRuns: num(ex.verified_runs) ?? 0, latest, comparison,
      chain: { verified: chain.verified === true, length: num(chain.length) ?? 0, headSha256: str(chain.head_event_sha256) },
      unavailableReason: null,
    },
  };
}

/** Compact acceptance summary derived from the same view. */
export function acceptanceSummaryOf(view: EvidenceView): { readonly verifiedRuns: number; readonly runCount: number; readonly arm: string; readonly armStatus: BestArmStatusView; readonly chainVerified: boolean; readonly chainLength: number } {
  return {
    verifiedRuns: view.verifiedRuns, runCount: view.runCount,
    arm: view.comparison?.bestArm ?? view.latest?.arm ?? NOT_RECORDED,
    armStatus: view.comparison ? view.comparison.bestArmStatus : "not recorded",
    chainVerified: view.chain.verified, chainLength: view.chain.length,
  };
}

/** Link back to the proof-step panel; carries the workload id only (never the key). */
export const proofPanelHref = (workloadId: string): string =>
  "/workbench/proof" + (WORKLOAD_ID_INPUT_PATTERN.test(workloadId) ? "?workload=" + workloadId : "") + "#" + EVIDENCE_PANEL_ID;
