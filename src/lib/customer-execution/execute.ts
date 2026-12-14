/**
 * Customer Execution v1, Phase 2 — measured CPU execution with verification for a stored aethel.workload/1 workload.
 *
 * POST /api/v1/workloads/{id}/execute appends one run: the recorded CPU selection, the measured execution and the
 * family correctness certificate, as hash-chained events (./events.ts). Inputs are regenerated from the stored spec with
 * the existing seeded generators and must reproduce the stored input commitment before anything runs.
 *
 * Re-run policy: every execute call appends a new run (run_index 1, 2, ...), up to EXECUTION_LIMITS.maxRunsPerWorkload.
 * Earlier runs are never replaced. Telemetry is measured, never estimated: no price is configured, so cost_per_workload
 * and currency stay null and only metered CPU milliseconds are reported.
 *
 * Reuses (read-only imports, nothing modified): FAMILIES / generators / certificates (src/lib/aethel-v1/workloads.ts),
 * SIZE_LIMITS (src/lib/aethel-v1/decision-engine.ts), SUBSTRATES (src/lib/aethel-v1/compute-abstraction.ts),
 * EXEC_HARDWARE_STATUS (src/lib/aethel-exec/evidence-ref.ts). No routing change.
 */
import { EXEC_HARDWARE_STATUS } from "../aethel-exec/evidence-ref";
import { SUBSTRATE_IDS, SUBSTRATES } from "../aethel-v1/compute-abstraction";
import { SIZE_LIMITS } from "../aethel-v1/decision-engine";
import { hashOf, sha256Typed } from "../aethel-v1/sha256";
import { FAMILIES, type WorkloadInput } from "../aethel-v1/workloads";
import { WORKLOAD_CONTRACT_VERSION, WORKLOAD_ID_PATTERN, type WorkloadSpec } from "./contract";
import {
  EventChainError, EXECUTION_LIMITS, executionBoundary, executionView, runsOf, verifyChain,
  type ExecutionBoundary, type ExecutionPayload, type ExecutionUnavailable, type ExecutionView, type OutcomePayload, type RunTelemetry,
  type RunView, type SelectionPayload, type StoredEvent, type WorkloadEvent,
} from "./events";
import { WorkloadEventConflictError, type WorkloadEventStore } from "./event-store";
import { frozenCopy, type WorkloadRecord } from "./record";
import { workloadError, type WorkloadOutcome, type WorkloadSuccessBody } from "./service";
import { WorkloadIntegrityError, type StoredWorkload, type WorkloadStore } from "./store";

export const COST_NOTE = "no rate configured: cost_per_workload and currency stay null; metered_cpu_ms is the measured CPU time of the execution";

const round3 = (x: number) => Math.round(x * 1000) / 1000;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function inputParts(input: WorkloadInput): Int32Array[] {
  switch (input.kind) {
    case "matrix-pair": return [input.a, input.b];
    case "matrix": return [input.a];
    case "vector": return [input.data];
    case "poly-pair": return [input.a, input.b];
    case "poly": return [input.a];
  }
}

/** Recorded selection. CPU is chosen because it is the only LIVE_EXECUTABLE substrate; nothing is routed differently. */
export function cpuSelection(spec: WorkloadSpec): SelectionPayload {
  const candidates = SUBSTRATE_IDS.map((id) => ({ id, status: SUBSTRATES[id].status, selectable: SUBSTRATES[id].status === "LIVE_EXECUTABLE" && id === "cpu" }));
  const others = candidates.filter((c) => c.id !== "cpu").map((c) => c.id + "=" + c.status).join(", ");
  return {
    substrate: "cpu",
    arm: FAMILIES[spec.family].baselineArm,
    arm_role: "reference",
    reason:
      "cpu is the only LIVE_EXECUTABLE substrate (SUBSTRATES.cpu.status=" + SUBSTRATES.cpu.status + ", EXEC_HARDWARE_STATUS.cpu=" + EXEC_HARDWARE_STATUS.cpu +
      "); every other substrate is unavailable or stub-only (" + others + "; 4D-SCP " + EXEC_HARDWARE_STATUS.scp4d + ", " + EXEC_HARDWARE_STATUS.scp4dPower +
      ", acquisition gate " + EXEC_HARDWARE_STATUS.acquisitionGate + "). The family reference arm runs; predictive arm selection is a later phase.",
    candidates,
    routing_changed: false,
  };
}

export type CertifiedRun =
  | { readonly ok: true; readonly execution: ExecutionPayload; readonly certificatePassed: boolean; readonly certificateSeed: number }
  | { readonly ok: false; readonly code: "INTEGRITY_FAILED"; readonly detail: string; readonly recomputedInputSha: string | null };

/** Deterministic, recorded certificate seed per run (anyone can re-run the certificate on the published output). */
export const certificateSeedFor = (spec: WorkloadSpec, runIndex: number): number => (spec.seed ^ Math.imul(runIndex, 0x9e3779b1)) >>> 0;

/**
 * Regenerates the input from the stored spec, checks it against the stored commitment, runs the computation on this
 * server's CPU and checks the family certificate. compute is for tests only (e.g. a deliberately wrong arm); the HTTP
 * route always runs the family reference arm.
 */
export function runCertified(spec: WorkloadSpec, evidence: WorkloadRecord["evidence"], runIndex: number, compute?: (input: WorkloadInput) => Int32Array): CertifiedRun {
  const [lo, hi] = SIZE_LIMITS[spec.family];
  if (!Number.isInteger(spec.size) || spec.size < lo || spec.size > hi) return { ok: false, code: "INTEGRITY_FAILED", detail: "stored size outside SIZE_LIMITS", recomputedInputSha: null };
  const family = FAMILIES[spec.family];
  const input = family.generate(spec);
  const parts = inputParts(input).map((part) => sha256Typed(part));
  const inputSha = hashOf({ input_kind: input.kind, input_part_sha256: parts });
  const specSha = hashOf(spec);
  if (inputSha !== evidence.input_sha256 || JSON.stringify(parts) !== JSON.stringify(evidence.input_part_sha256) || input.kind !== evidence.input_kind || specSha !== evidence.spec_sha256) {
    return { ok: false, code: "INTEGRITY_FAILED", detail: "regenerated input does not reproduce the stored input commitment (input_sha256 / spec_sha256)", recomputedInputSha: inputSha };
  }
  const arm = family.arms.find((a) => a.id === family.baselineArm);
  if (!arm) return { ok: false, code: "INTEGRITY_FAILED", detail: "reference arm missing", recomputedInputSha: inputSha };
  const run = compute ?? arm.run;
  const cpu0 = process.cpuUsage();
  const t0 = performance.now();
  const output = run(input);
  const t1 = performance.now();
  const cpu = process.cpuUsage(cpu0);
  const certificateSeed = certificateSeedFor(spec, runIndex);
  const certificatePassed = family.certificate(input, output, certificateSeed);
  return {
    ok: true,
    certificatePassed,
    certificateSeed,
    execution: {
      substrate: "cpu",
      arm: arm.id,
      runtime: "node " + process.version,
      timing_kind: "server-wall-clock",
      execution_ms: round3(t1 - t0),
      metered_cpu_ms: round3((cpu.user + cpu.system) / 1000),
      cpu_user_ms: round3(cpu.user / 1000),
      cpu_system_ms: round3(cpu.system / 1000),
      input_sha256: inputSha,
      input_match: true,
      output_sha256: sha256Typed(output),
      output_length: output.length,
    },
  };
}

type MeasuredPrior = { readonly workloadId: string; readonly runIndex: number; readonly at: string; readonly executionMs: number; readonly meteredCpuMs: number };

/** The tenant's most recent VERIFIED run in a cohort (any workload of that cohort), or null. */
export function priorVerifiedInCohort(tenantEvents: readonly StoredEvent[], cohortKey: string): MeasuredPrior | null {
  let best: MeasuredPrior | null = null;
  for (const s of tenantEvents) {
    const e = s.event;
    if (e.state !== "VERIFIED" || e.cohort_key !== cohortKey) continue;
    const lat = e.outcome.telemetry.latency.execution_ms, cost = e.outcome.telemetry.cost.metered_cpu_ms;
    if (typeof lat !== "number" || typeof cost !== "number") continue;
    const candidate = { workloadId: e.workload_id, runIndex: e.run_index, at: e.at, executionMs: lat, meteredCpuMs: cost };
    if (!best || candidate.at > best.at || (candidate.at === best.at && (candidate.workloadId + candidate.runIndex) > (best.workloadId + best.runIndex))) best = candidate;
  }
  return best;
}

function telemetryFor(record: WorkloadRecord, run: CertifiedRun, priorRuns: readonly RunView[], cohortPrior: MeasuredPrior | null): RunTelemetry {
  const family = FAMILIES[record.workload.family];
  const cohort = record.workload.cohort_key;
  if (!run.ok) {
    return {
      latency: { status: "not_measured", execution_ms: null, baseline_ms: null, baseline_run_index: null, improvement_ms: null, improvement_ratio: null, timing_kind: null },
      cost: { status: "not_measured", cost_per_workload: null, currency: null, metered_cpu_ms: null, rate_basis: null, note: COST_NOTE },
      accuracy: { status: "integrity_failed", input_committed: true, input_match: false, output_sha256: null, certificate_passed: null, certificate_seed: null, verified: false, certificate_note: family.certificateNote },
      learning: { status: "not_measured", cohort_key: cohort, prior_workload_id: null, prior_run_index: null, delta_latency_ms: null, delta_cost: null, delta_cost_unit: "metered_cpu_ms" },
    };
  }
  const x = run.execution;
  // Baseline: the first verified run of this same workload (identical input), when one exists.
  const baseline = priorRuns.find((r) => r.verified && r.telemetry !== null && typeof r.telemetry.latency.execution_ms === "number");
  const baselineMs = baseline?.telemetry?.latency.execution_ms ?? null;
  const usePrior = run.certificatePassed ? cohortPrior : null;
  return {
    latency: {
      status: "measured", execution_ms: x.execution_ms,
      baseline_ms: baselineMs, baseline_run_index: baseline ? baseline.run_index : null,
      improvement_ms: baselineMs === null ? null : round3(baselineMs - x.execution_ms),
      improvement_ratio: baselineMs === null || x.execution_ms <= 0 ? null : Math.round((baselineMs / x.execution_ms) * 10000) / 10000,
      timing_kind: "server-wall-clock",
    },
    cost: { status: "measured", cost_per_workload: null, currency: null, metered_cpu_ms: x.metered_cpu_ms, rate_basis: null, note: COST_NOTE },
    accuracy: {
      status: run.certificatePassed ? "verified" : "certificate_failed", input_committed: true, input_match: true,
      output_sha256: x.output_sha256, certificate_passed: run.certificatePassed, certificate_seed: run.certificateSeed,
      verified: run.certificatePassed, certificate_note: family.certificateNote,
    },
    learning: {
      status: !run.certificatePassed ? "not_measured" : usePrior ? "measured_vs_prior_run" : "first_measured_run_in_cohort",
      cohort_key: cohort,
      prior_workload_id: usePrior ? usePrior.workloadId : null,
      prior_run_index: usePrior ? usePrior.runIndex : null,
      delta_latency_ms: usePrior ? round3(x.execution_ms - usePrior.executionMs) : null,
      delta_cost: usePrior ? round3(x.metered_cpu_ms - usePrior.meteredCpuMs) : null,
      delta_cost_unit: "metered_cpu_ms",
    },
  };
}

export type ExecuteRequestCheck = { readonly ok: true } | { readonly ok: false; readonly code: "INVALID_JSON" | "PAYLOAD_TOO_LARGE" | "INVALID_REQUEST"; readonly problems: readonly string[] };

/** The execute body is optional: empty, {} or { "contract_version": "aethel.workload/1" }. Anything else is rejected. */
export function validateExecuteBody(text: string): ExecuteRequestCheck {
  if (new TextEncoder().encode(text).length > EXECUTION_LIMITS.maxBodyBytes) return { ok: false, code: "PAYLOAD_TOO_LARGE", problems: ["body exceeds " + EXECUTION_LIMITS.maxBodyBytes + " bytes"] };
  if (text.trim() === "") return { ok: true };
  let body: unknown;
  try { body = JSON.parse(text); } catch { return { ok: false, code: "INVALID_JSON", problems: ["body is not JSON"] }; }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, code: "INVALID_REQUEST", problems: ["body must be empty or a JSON object"] };
  const problems: string[] = [];
  for (const key of Object.keys(body)) if (key !== "contract_version") problems.push("unknown field " + JSON.stringify(key).slice(0, 80));
  const version = (body as Record<string, unknown>).contract_version;
  if (version !== undefined && version !== WORKLOAD_CONTRACT_VERSION) problems.push("contract_version must be " + WORKLOAD_CONTRACT_VERSION);
  return problems.length ? { ok: false, code: "INVALID_REQUEST", problems } : { ok: true };
}

export type WorkloadExecuteBody = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly ok: true;
  readonly workload_id: string;
  readonly record_sha256: string;
  readonly run: RunView;
  readonly execution: ExecutionView;
  readonly boundary: ExecutionBoundary;
};

export type WorkloadWithExecutionBody = WorkloadSuccessBody & { readonly execution: ExecutionView | ExecutionUnavailable };

function eventFailure(error: unknown): WorkloadOutcome<never> {
  if (error instanceof WorkloadEventConflictError) return workloadError(409, "EXECUTION_CONFLICT", "Another execution of this workload is being recorded; retry");
  if (error instanceof WorkloadIntegrityError || error instanceof EventChainError) return workloadError(422, "INTEGRITY_FAILED", "Stored workload or its events failed integrity verification");
  return workloadError(503, "STORE_UNAVAILABLE", "Workload storage is unavailable");
}

async function verifiedEvents(stored: StoredWorkload, events: WorkloadEventStore): Promise<readonly StoredEvent[]> {
  const list = await events.listFor(stored.record.workload_id);
  verifyChain(list, stored.record.tenant_id, stored.record.workload_id, stored.record_sha256);
  return list;
}

/** POST execute. Tenant already authenticated; another tenant's id is indistinguishable from an unknown id (404). */
export async function executeWorkload(
  id: unknown, store: WorkloadStore, events: WorkloadEventStore, now: () => Date = () => new Date(),
): Promise<WorkloadOutcome<WorkloadExecuteBody>> {
  if (typeof id !== "string" || !WORKLOAD_ID_PATTERN.test(id)) return workloadError(400, "INVALID_ID", "workload_id must match " + WORKLOAD_ID_PATTERN.source);
  try {
    const stored = await store.get(id);
    if (!stored) return workloadError(404, "NOT_FOUND", "No workload with this id");
    const record = stored.record;
    const existing = await verifiedEvents(stored, events);
    const priorRuns = runsOf(existing);
    if (priorRuns.length >= EXECUTION_LIMITS.maxRunsPerWorkload) {
      return workloadError(409, "RUN_LIMIT_REACHED", "This workload already has " + EXECUTION_LIMITS.maxRunsPerWorkload + " runs", { workload_id: id });
    }
    const tenantEvents = await events.listTenant();
    const runIndex = priorRuns.length + 1;
    const spec: WorkloadSpec = record.workload.distribution
      ? { family: record.workload.family, size: record.workload.size, seed: record.workload.seed, distribution: record.workload.distribution }
      : { family: record.workload.family, size: record.workload.size, seed: record.workload.seed };
    const selectedAt = now().toISOString();
    const selection = cpuSelection(spec);
    const run = runCertified(spec, record.evidence, runIndex);
    const doneAt = now().toISOString();
    const telemetry = telemetryFor(record, run, priorRuns, priorVerifiedInCohort(tenantEvents, record.workload.cohort_key));
    const outcome: OutcomePayload = run.ok
      ? { verified: run.certificatePassed, executed: true, failure_code: run.certificatePassed ? null : "CERTIFICATE_FAILED", failure_detail: run.certificatePassed ? null : "family correctness certificate rejected the output", telemetry }
      : { verified: false, executed: false, failure_code: "INTEGRITY_FAILED", failure_detail: run.detail, telemetry };

    const base = { contract_version: WORKLOAD_CONTRACT_VERSION, kind: "workload-event" as const, tenant_id: record.tenant_id, workload_id: id, record_sha256: stored.record_sha256, cohort_key: record.workload.cohort_key, run_index: runIndex };
    const drafts: DistributiveOmit<WorkloadEvent, "event_seq" | "prev_event_sha256">[] = [{ ...base, at: selectedAt, state: "SELECTED", selection }];
    if (run.ok) drafts.push({ ...base, at: doneAt, state: "EXECUTED", execution: run.execution });
    drafts.push({ ...base, at: doneAt, state: outcome.verified ? "VERIFIED" : "FAILED", outcome });

    const appended: StoredEvent[] = [];
    let prev = existing.length ? existing[existing.length - 1].event_sha256 : null;
    for (const [i, draft] of drafts.entries()) {
      const event = frozenCopy({ ...draft, event_seq: existing.length + i + 1, prev_event_sha256: prev } as WorkloadEvent);
      const saved = await events.append(event);
      appended.push(saved);
      prev = saved.event_sha256;
    }
    const all = [...existing, ...appended];
    verifyChain(all, record.tenant_id, id, stored.record_sha256);
    if (!run.ok) {
      return workloadError(422, "INTEGRITY_FAILED", "Regenerated input does not match the stored input commitment; nothing executed (run recorded as FAILED)", {
        workload_id: id, problems: [run.detail],
      });
    }
    const view = executionView(all);
    const runs = runsOf(all);
    return frozenCopy({
      status: 201,
      body: { contract_version: WORKLOAD_CONTRACT_VERSION, ok: true as const, workload_id: id, record_sha256: stored.record_sha256, run: runs[runs.length - 1], execution: view, boundary: executionBoundary(true) },
    });
  } catch (error) { return eventFailure(error); }
}

/**
 * Derived execution view for GET /api/v1/workloads/{id}. The Phase 1 record and record_sha256 are returned unchanged
 * next to it. If the events store is unavailable (e.g. migration 009 not yet applied on Neon), the record is still
 * served and execution says so explicitly; a broken chain fails closed (422).
 */
export async function attachExecution(
  outcome: WorkloadOutcome<WorkloadSuccessBody>, events: WorkloadEventStore | ExecutionUnavailable,
): Promise<WorkloadOutcome<WorkloadWithExecutionBody>> {
  if (outcome.status !== 200 || !outcome.body.ok) return outcome as WorkloadOutcome<never>;
  const body = outcome.body;
  if ("available" in events) return frozenCopy({ status: 200, body: { ...body, execution: events } });
  try {
    const list = await verifiedEvents({ record: body.workload, record_sha256: body.record_sha256 }, events);
    return frozenCopy({ status: 200, body: { ...body, execution: executionView(list) } });
  } catch (error) {
    if (error instanceof WorkloadIntegrityError || error instanceof EventChainError) return eventFailure(error);
    return frozenCopy({ status: 200, body: { ...body, execution: { available: false as const, code: "STORE_UNAVAILABLE" as const, reason: "Workload event storage is unavailable; the submitted record is shown without execution history" } } });
  }
}
