/**
 * Customer Execution v1, Phase 2 — append-only, hash-chained lifecycle events for a workload.
 *
 * The Phase 1 workload record (and its record_sha256) is never modified. Every execute call appends one run of events:
 *   SELECTED -> EXECUTED -> VERIFIED   (certificate passed)
 *   SELECTED -> EXECUTED -> FAILED     (certificate failed; the run executed but is not verified)
 *   SELECTED -> FAILED                 (input integrity mismatch; nothing executed)
 * Each event carries event_seq (1-based, contiguous per workload), run_index, the workload's record_sha256 and the
 * SHA-256 of the previous event (prev_event_sha256), so the whole history is one verifiable chain. The current lifecycle
 * state and the latest run telemetry are derived from the chain on read; nothing is stored twice.
 *
 * Phase 3 (measured CPU arm selection, ./arm-selection.ts) adds optional fields inside event_json only: selection.arm_policy,
 * selection.substrate_routing_changed / arm_selection, execution.arm_role / host, accuracy.reference_gate and the
 * REFERENCE_MISMATCH failure code. Phase 2 events without them still parse, hash and verify unchanged.
 */
import { hashOf } from "../aethel-v1/sha256";
import type { ArmComparison, ArmSelectionRecord } from "./arm-selection";
import { WORKLOAD_CONTRACT_VERSION } from "./contract";
import { frozenCopy, workloadBoundary, type WorkloadBoundary } from "./record";

export const EVENT_STATES = Object.freeze(["SELECTED", "EXECUTED", "VERIFIED", "FAILED"] as const);
export type WorkloadEventState = (typeof EVENT_STATES)[number];

export const EXECUTION_LIMITS = Object.freeze({ maxRunsPerWorkload: 50, maxEventsPerWorkload: 150, maxBodyBytes: 1024 });

export type SubstrateCandidate = { readonly id: string; readonly status: string; readonly selectable: boolean };

export type SelectionPayload = {
  readonly substrate: "cpu";
  readonly arm: string;
  /** "reference" = the family reference (baseline) arm; "candidate" = another checked registry arm (Phase 3). */
  readonly arm_role: "reference" | "candidate";
  readonly reason: string;
  readonly candidates: readonly SubstrateCandidate[];
  /** Substrate routing (Phase 2 field, unchanged meaning): always false; CPU is the only live substrate. */
  readonly routing_changed: false;
  /** Phase 3 only (absent on Phase 2 events). */
  readonly substrate_routing_changed?: false;
  readonly arm_selection?: true;
  readonly arm_policy?: ArmSelectionRecord;
};

export type ExecutionPayload = {
  readonly substrate: "cpu";
  readonly arm: string;
  readonly runtime: string;
  readonly timing_kind: "server-wall-clock";
  readonly execution_ms: number;
  readonly metered_cpu_ms: number;
  readonly cpu_user_ms: number;
  readonly cpu_system_ms: number;
  readonly input_sha256: string;
  readonly input_match: true;
  readonly output_sha256: string;
  readonly output_length: number;
  /** Phase 3 only (absent on Phase 2 events). */
  readonly arm_role?: "reference" | "candidate";
  readonly host?: "vercel-serverless" | "local-node";
};

/** Phase 3 correctness gate: certificate AND output equal to the reference arm's output for the identical input. */
export type ReferenceGate = {
  readonly reference_arm: string;
  readonly reference_output_sha256: string | null;
  readonly reference_source: "self-reference-arm" | "stored-verified-reference-run" | "recomputed-reference-arm";
  readonly reference_run_index: number | null;
  /** Wall-clock ms of the untimed-for-the-arm reference recomputation (only when reference_source is recomputed-reference-arm). */
  readonly reference_check_ms: number | null;
  readonly output_matches_reference: boolean | null;
  readonly certificate_passed: boolean;
  readonly passed: boolean;
};

export type RunTelemetry = {
  readonly latency: {
    readonly status: "measured" | "not_measured";
    readonly execution_ms: number | null;
    readonly baseline_ms: number | null;
    readonly baseline_run_index: number | null;
    readonly improvement_ms: number | null;
    readonly improvement_ratio: number | null;
    readonly timing_kind: "server-wall-clock" | null;
  };
  readonly cost: {
    readonly status: "measured" | "not_measured";
    readonly cost_per_workload: null;
    readonly currency: null;
    readonly metered_cpu_ms: number | null;
    readonly rate_basis: null;
    readonly note: string;
  };
  readonly accuracy: {
    readonly status: "verified" | "certificate_failed" | "reference_mismatch" | "integrity_failed";
    readonly input_committed: true;
    readonly input_match: boolean;
    readonly output_sha256: string | null;
    readonly certificate_passed: boolean | null;
    readonly certificate_seed: number | null;
    readonly verified: boolean;
    readonly certificate_note: string;
    /** Phase 3 only (absent on Phase 2 events). */
    readonly reference_gate?: ReferenceGate;
  };
  readonly learning: {
    readonly status: "first_measured_run_in_cohort" | "measured_vs_prior_run" | "not_measured";
    readonly cohort_key: string;
    readonly prior_workload_id: string | null;
    readonly prior_run_index: number | null;
    readonly delta_latency_ms: number | null;
    readonly delta_cost: number | null;
    readonly delta_cost_unit: "metered_cpu_ms";
  };
};

export type OutcomePayload = {
  readonly verified: boolean;
  readonly executed: boolean;
  readonly failure_code: "INTEGRITY_FAILED" | "CERTIFICATE_FAILED" | "REFERENCE_MISMATCH" | null;
  readonly failure_detail: string | null;
  readonly telemetry: RunTelemetry;
};

type EventBase = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly kind: "workload-event";
  readonly tenant_id: string;
  readonly workload_id: string;
  readonly record_sha256: string;
  readonly cohort_key: string;
  readonly event_seq: number;
  readonly run_index: number;
  readonly at: string;
  readonly prev_event_sha256: string | null;
};

export type WorkloadEvent =
  | (EventBase & { readonly state: "SELECTED"; readonly selection: SelectionPayload })
  | (EventBase & { readonly state: "EXECUTED"; readonly execution: ExecutionPayload })
  | (EventBase & { readonly state: "VERIFIED" | "FAILED"; readonly outcome: OutcomePayload });

export type StoredEvent = { readonly event: WorkloadEvent; readonly event_sha256: string };

export const eventDigest = (event: WorkloadEvent): string => hashOf(event);

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const SHA = /^[0-9a-f]{64}$/;

/** Structural read-back check (fail closed). */
export function isWorkloadEvent(value: unknown): value is WorkloadEvent {
  if (!isObj(value)) return false;
  if (value.contract_version !== WORKLOAD_CONTRACT_VERSION || value.kind !== "workload-event") return false;
  if (typeof value.tenant_id !== "string" || typeof value.workload_id !== "string" || typeof value.cohort_key !== "string") return false;
  if (typeof value.record_sha256 !== "string" || !SHA.test(value.record_sha256)) return false;
  if (!Number.isInteger(value.event_seq) || !Number.isInteger(value.run_index) || typeof value.at !== "string" || !Number.isFinite(Date.parse(value.at))) return false;
  if (value.prev_event_sha256 !== null && (typeof value.prev_event_sha256 !== "string" || !SHA.test(value.prev_event_sha256))) return false;
  if (value.state === "SELECTED") return isObj(value.selection) && value.selection.substrate === "cpu";
  if (value.state === "EXECUTED") return isObj(value.execution) && value.execution.substrate === "cpu" && typeof value.execution.execution_ms === "number";
  if (value.state === "VERIFIED" || value.state === "FAILED") return isObj(value.outcome) && isObj(value.outcome.telemetry);
  return false;
}

export class EventChainError extends Error { constructor(detail: string) { super(detail); this.name = "EventChainError"; } }

/**
 * Verifies one workload's events: contiguous event_seq from 1, prev_event_sha256 links, one record_sha256, legal state
 * order inside each run (SELECTED first; EXECUTED only after SELECTED; a terminal state closes the run).
 */
export function verifyChain(events: readonly StoredEvent[], tenant: string, workloadId: string, recordSha: string): void {
  let prev: string | null = null;
  let run = 0;
  let open: WorkloadEventState | null = null;
  events.forEach((stored, index) => {
    const e = stored.event;
    if (e.tenant_id !== tenant || e.workload_id !== workloadId) throw new EventChainError("event identity mismatch");
    if (e.record_sha256 !== recordSha) throw new EventChainError("event bound to a different record_sha256");
    if (e.event_seq !== index + 1) throw new EventChainError("event_seq not contiguous");
    if (e.prev_event_sha256 !== prev) throw new EventChainError("prev_event_sha256 does not link");
    if (eventDigest(e) !== stored.event_sha256) throw new EventChainError("event_sha256 mismatch");
    if (e.state === "SELECTED") {
      if (e.run_index !== run + 1) throw new EventChainError("run_index not contiguous");
      run = e.run_index;
      open = "SELECTED";
    } else {
      if (e.run_index !== run || open === null) throw new EventChainError("event outside an open run");
      if (e.state === "EXECUTED" && open !== "SELECTED") throw new EventChainError("EXECUTED out of order");
      open = e.state === "EXECUTED" ? "EXECUTED" : null;
    }
    prev = stored.event_sha256;
  });
}

export type ExecutionBoundary = Omit<WorkloadBoundary, "executed" | "notice"> & { readonly executed: boolean; readonly notice: string };

export const EXECUTION_NOTICE =
  "Phase 2 executes the stored workload on the server CPU only, with measured wall-clock and metered CPU time and the family correctness certificate. " +
  "CPU is the only live customer execution substrate. Not a hardware execution API; the 4D-SCP shadow runner and engine stub are not reachable " +
  "(4D-SCP STUB_ONLY; power: needs real board; acquisition gate LOCKED (0 of 5)).";

/** Same boundary block as Phase 1; executed is true only when a run actually executed on the CPU. */
export function executionBoundary(executed: boolean): ExecutionBoundary {
  return { ...workloadBoundary(), executed, notice: EXECUTION_NOTICE };
}

export type RunView = {
  readonly run_index: number;
  readonly state: WorkloadEventState;
  readonly complete: boolean;
  readonly executed: boolean;
  readonly verified: boolean;
  readonly selection: SelectionPayload | null;
  readonly execution: ExecutionPayload | null;
  readonly outcome: { readonly failure_code: OutcomePayload["failure_code"]; readonly failure_detail: string | null } | null;
  readonly telemetry: RunTelemetry | null;
  readonly event_sha256: readonly string[];
};

export type EventSummary = {
  readonly event_seq: number;
  readonly run_index: number;
  readonly state: WorkloadEventState;
  readonly at: string;
  readonly event_sha256: string;
  readonly prev_event_sha256: string | null;
};

export type ExecutionView = {
  readonly available: true;
  readonly state: "SUBMITTED" | WorkloadEventState;
  readonly run_count: number;
  readonly verified_runs: number;
  readonly latest_run: RunView | null;
  readonly chain: { readonly length: number; readonly head_event_sha256: string | null; readonly verified: true };
  readonly events: readonly EventSummary[];
  readonly boundary: ExecutionBoundary;
  /** Phase 3: per-arm measured comparison for this workload's arm cohort (same tenant only). */
  readonly arm_comparison?: ArmComparison;
  /** Phase 5: read-time sum of measured CPU time over this workload's VERIFIED runs (derived; stored events are unchanged). */
  readonly measured_cpu: MeasuredCpuSummary;
};

export const MEASURED_CPU_BASIS = "sum of metered_cpu_ms over this workload's VERIFIED runs only; FAILED and incomplete runs are excluded" as const;
export type MeasuredCpuSummary = {
  readonly verified_runs_metered: number;
  readonly metered_cpu_ms_total: number;
  readonly unit: "metered_cpu_ms";
  readonly basis: typeof MEASURED_CPU_BASIS;
};

/** Phase 5: measured CPU time of the verified runs (no rate, no estimate; the rate is applied at read time by cost.ts). */
export function measuredCpuOf(runs: readonly RunView[]): MeasuredCpuSummary {
  let count = 0, total = 0;
  for (const r of runs) {
    const ms = r.verified && r.execution ? r.execution.metered_cpu_ms : null;
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) continue;
    count += 1;
    total += ms;
  }
  return { verified_runs_metered: count, metered_cpu_ms_total: Math.round(total * 1000) / 1000, unit: "metered_cpu_ms", basis: MEASURED_CPU_BASIS };
}

export type ExecutionUnavailable = { readonly available: false; readonly code: "STORE_UNAVAILABLE" | "STORAGE_NOT_CONFIGURED"; readonly reason: string };

export function runsOf(events: readonly StoredEvent[]): RunView[] {
  const runs = new Map<number, StoredEvent[]>();
  for (const s of events) runs.set(s.event.run_index, [...(runs.get(s.event.run_index) ?? []), s]);
  return [...runs.entries()].sort((a, b) => a[0] - b[0]).map(([runIndex, list]) => {
    let selection: SelectionPayload | null = null, execution: ExecutionPayload | null = null, outcome: OutcomePayload | null = null;
    for (const s of list) {
      const e = s.event;
      if (e.state === "SELECTED") selection = e.selection;
      else if (e.state === "EXECUTED") execution = e.execution;
      else outcome = e.outcome;
    }
    const last = list[list.length - 1].event;
    return {
      run_index: runIndex,
      state: last.state,
      complete: last.state === "VERIFIED" || last.state === "FAILED",
      executed: execution !== null,
      verified: last.state === "VERIFIED",
      selection, execution,
      outcome: outcome ? { failure_code: outcome.failure_code, failure_detail: outcome.failure_detail } : null,
      telemetry: outcome ? outcome.telemetry : null,
      event_sha256: list.map((s) => s.event_sha256),
    };
  });
}

/** Derived, read-only view of a workload's (already chain-verified) events. */
export function executionView(events: readonly StoredEvent[], armComparison?: ArmComparison): ExecutionView {
  const runs = runsOf(events);
  const latest = runs.length ? runs[runs.length - 1] : null;
  return frozenCopy<ExecutionView>({
    available: true,
    state: events.length ? events[events.length - 1].event.state : "SUBMITTED",
    run_count: runs.length,
    verified_runs: runs.filter((r) => r.verified).length,
    latest_run: latest,
    chain: { length: events.length, head_event_sha256: events.length ? events[events.length - 1].event_sha256 : null, verified: true },
    events: events.map((s) => ({
      event_seq: s.event.event_seq, run_index: s.event.run_index, state: s.event.state, at: s.event.at,
      event_sha256: s.event_sha256, prev_event_sha256: s.event.prev_event_sha256,
    })),
    boundary: executionBoundary(runs.some((r) => r.executed)),
    ...(armComparison ? { arm_comparison: armComparison } : {}),
    measured_cpu: measuredCpuOf(runs),
  });
}
