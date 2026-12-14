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
 *
 * Phase 3 — measured CPU arm selection: before each run, Workspace A picks one of the family's checked CPU arms from this
 * tenant's measured, verified runs of the same arm cohort (./arm-selection.ts, policy aethel.arm-select/1) and records
 * the policy, mode, per-arm stats and reason in the SELECTED event. The chosen arm's output must pass the family
 * certificate AND equal the reference arm's output for the identical input (correctness gate); otherwise the run is
 * FAILED with REFERENCE_MISMATCH (or CERTIFICATE_FAILED) and the arm is excluded from that arm cohort for good.
 * The substrate stays cpu; substrate_routing_changed is false.
 *
 * Phase 3.1 — new runs are selected with policy aethel.arm-select/2 (chooseArmV2: explore -> min_samples resample ->
 * settled exploit with a scheduled resample every RESAMPLE_EVERY cohort runs). Runs recorded under /1 stay evidence.
 */
import { EXEC_HARDWARE_STATUS } from "../aethel-exec/evidence-ref";
import { SUBSTRATE_IDS, SUBSTRATES } from "../aethel-v1/compute-abstraction";
import { SIZE_LIMITS } from "../aethel-v1/decision-engine";
import { hashOf, sha256Typed } from "../aethel-v1/sha256";
import { FAMILIES, type WorkloadInput } from "../aethel-v1/workloads";
import { WORKLOAD_CONTRACT_VERSION, WORKLOAD_ID_PATTERN, type WorkloadSpec } from "./contract";
import {
  EventChainError, EXECUTION_LIMITS, executionBoundary, executionView, runsOf, verifyChain,
  type ExecutionBoundary, type ExecutionPayload, type ExecutionUnavailable, type ExecutionView, type OutcomePayload, type ReferenceGate, type RunTelemetry,
  type RunView, type SelectionPayload, type StoredEvent, type WorkloadEvent,
} from "./events";
import { WorkloadEventConflictError, type WorkloadEventStore } from "./event-store";
import { frozenCopy, type WorkloadRecord } from "./record";
import { workloadError, type WorkloadOutcome, type WorkloadSuccessBody } from "./service";
import {
  armCohortKeyOf, armComparison, armSamples, armSelectionRecordV2, armStats, chooseArmV2, cohortMapOf,
  type ArmComparison, type ArmSelectionRecord,
} from "./arm-selection";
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

/**
 * Recorded selection. CPU is chosen because it is the only LIVE_EXECUTABLE substrate; nothing is routed differently.
 * Without a policy this is exactly the Phase 2 selection (reference arm); with one (Phase 3) the chosen CPU arm and the
 * policy record are added.
 */
export function cpuSelection(spec: WorkloadSpec, policy?: ArmSelectionRecord): SelectionPayload {
  const candidates = SUBSTRATE_IDS.map((id) => ({ id, status: SUBSTRATES[id].status, selectable: SUBSTRATES[id].status === "LIVE_EXECUTABLE" && id === "cpu" }));
  const others = candidates.filter((c) => c.id !== "cpu").map((c) => c.id + "=" + c.status).join(", ");
  return {
    substrate: "cpu",
    arm: policy ? policy.chosen_arm : FAMILIES[spec.family].baselineArm,
    arm_role: policy && policy.chosen_arm !== FAMILIES[spec.family].baselineArm ? "candidate" : "reference",
    reason:
      "cpu is the only LIVE_EXECUTABLE substrate (SUBSTRATES.cpu.status=" + SUBSTRATES.cpu.status + ", EXEC_HARDWARE_STATUS.cpu=" + EXEC_HARDWARE_STATUS.cpu +
      "); every other substrate is unavailable or stub-only (" + others + "; 4D-SCP " + EXEC_HARDWARE_STATUS.scp4d + ", " + EXEC_HARDWARE_STATUS.scp4dPower +
      ", acquisition gate " + EXEC_HARDWARE_STATUS.acquisitionGate + ")." +
      (policy
        ? " Arm selection within the CPU (" + policy.policy + ", mode " + policy.mode + "): " + policy.reason
        : " The family reference arm runs; predictive arm selection is a later phase."),
    candidates,
    routing_changed: false,
    ...(policy ? { substrate_routing_changed: false as const, arm_selection: true as const, arm_policy: policy } : {}),
  };
}

const hostKind = (): "vercel-serverless" | "local-node" => (process.env.VERCEL ? "vercel-serverless" : "local-node");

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
export function runCertified(
  spec: WorkloadSpec, evidence: WorkloadRecord["evidence"], runIndex: number, compute?: (input: WorkloadInput) => Int32Array, armId?: string,
): CertifiedRun {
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
  const wanted = armId ?? family.baselineArm;
  const arm = wanted === family.unsafeArm.id ? undefined : family.arms.find((a) => a.id === wanted && a.role !== "unsafe");
  if (!arm) return { ok: false, code: "INTEGRITY_FAILED", detail: "arm " + wanted + " is not a selectable registry arm", recomputedInputSha: inputSha };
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
      ...(armId !== undefined ? { arm_role: arm.id === family.baselineArm ? "reference" as const : "candidate" as const, host: hostKind() } : {}),
    },
  };
}

/**
 * Correctness gate (Phase 3). The reference output for the identical input is, in order of preference:
 *   - the run's own output when the reference arm ran (self-reference-arm);
 *   - the output_sha256 of an earlier VERIFIED reference-arm run of this same workload (stored-verified-reference-run;
 *     same stored spec, same regenerated input, chain-verified evidence);
 *   - otherwise the reference arm is recomputed now on the regenerated input (recomputed-reference-arm). That time is
 *     recorded separately as reference_check_ms and is never counted in the chosen arm's execution_ms.
 */
export function referenceGate(spec: WorkloadSpec, run: Extract<CertifiedRun, { ok: true }>, priorRuns: readonly RunView[]): ReferenceGate {
  const family = FAMILIES[spec.family];
  const ref = family.baselineArm;
  const x = run.execution;
  if (x.arm === ref) {
    return { reference_arm: ref, reference_output_sha256: x.output_sha256, reference_source: "self-reference-arm", reference_run_index: null, reference_check_ms: null, output_matches_reference: true, certificate_passed: run.certificatePassed, passed: run.certificatePassed };
  }
  const stored = priorRuns.find((r) => r.verified && r.execution !== null && r.execution.arm === ref && r.execution.input_sha256 === x.input_sha256);
  if (stored && stored.execution) {
    const match = stored.execution.output_sha256 === x.output_sha256;
    return { reference_arm: ref, reference_output_sha256: stored.execution.output_sha256, reference_source: "stored-verified-reference-run", reference_run_index: stored.run_index, reference_check_ms: null, output_matches_reference: match, certificate_passed: run.certificatePassed, passed: run.certificatePassed && match };
  }
  const refArm = family.arms.find((a) => a.id === ref);
  if (!refArm) return { reference_arm: ref, reference_output_sha256: null, reference_source: "recomputed-reference-arm", reference_run_index: null, reference_check_ms: null, output_matches_reference: null, certificate_passed: run.certificatePassed, passed: false };
  const t0 = performance.now();
  const refOut = sha256Typed(refArm.run(family.generate(spec)));
  const ms = round3(performance.now() - t0);
  const match = refOut === x.output_sha256;
  return { reference_arm: ref, reference_output_sha256: refOut, reference_source: "recomputed-reference-arm", reference_run_index: null, reference_check_ms: ms, output_matches_reference: match, certificate_passed: run.certificatePassed, passed: run.certificatePassed && match };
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

function telemetryFor(record: WorkloadRecord, run: CertifiedRun, priorRuns: readonly RunView[], cohortPrior: MeasuredPrior | null, gate?: ReferenceGate): RunTelemetry {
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
  const verified = run.certificatePassed && (gate ? gate.passed : true);
  const usePrior = verified ? cohortPrior : null;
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
      status: !run.certificatePassed ? "certificate_failed" : verified ? "verified" : "reference_mismatch", input_committed: true, input_match: true,
      output_sha256: x.output_sha256, certificate_passed: run.certificatePassed, certificate_seed: run.certificateSeed,
      verified, certificate_note: family.certificateNote,
      ...(gate ? { reference_gate: gate } : {}),
    },
    learning: {
      status: !verified ? "not_measured" : usePrior ? "measured_vs_prior_run" : "first_measured_run_in_cohort",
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

/** TEST ONLY: replaces the computation of a chosen arm (e.g. a deliberately wrong arm). The HTTP route never passes it. */
export type TestArmCompute = (armId: string) => ((input: WorkloadInput) => Int32Array) | undefined;

const specOf = (record: WorkloadRecord): WorkloadSpec => record.workload.distribution
  ? { family: record.workload.family, size: record.workload.size, seed: record.workload.seed, distribution: record.workload.distribution }
  : { family: record.workload.family, size: record.workload.size, seed: record.workload.seed };

type TenantEvidence = { readonly records: ReadonlyMap<string, StoredWorkload>; readonly events: readonly StoredEvent[] };

/** Arm stats for this record's arm cohort from the tenant's own records and chain-verified events. */
function armEvidenceFor(record: WorkloadRecord, tenant: TenantEvidence, extra: readonly StoredEvent[] = []) {
  const cohortOf = cohortMapOf([...tenant.records.values()].map((w) => w.record));
  cohortOf.set(record.workload_id, armCohortKeyOf(record.workload));
  const tenantEvents = [...tenant.events, ...extra];
  const key = armCohortKeyOf(record.workload);
  const samples = armSamples(tenantEvents, cohortOf, key);
  return { key, samples, stats: armStats(record.workload.family, samples) };
}

/**
 * The tenant's own records and events (this tenant's stores only). Each workload's events are chain-verified against
 * its stored record before they count as evidence (fails closed).
 */
async function tenantEvidence(store: WorkloadStore, events: WorkloadEventStore): Promise<TenantEvidence> {
  const [records, all] = await Promise.all([store.list(), events.listTenant()]);
  const byId = new Map(records.map((w) => [w.record.workload_id, w] as const));
  const byWorkload = new Map<string, StoredEvent[]>();
  for (const e of all) byWorkload.set(e.event.workload_id, [...(byWorkload.get(e.event.workload_id) ?? []), e]);
  for (const [workloadId, list] of byWorkload) {
    const stored = byId.get(workloadId);
    if (!stored) throw new EventChainError("events without a workload record");
    verifyChain([...list].sort((x, y) => x.event.event_seq - y.event.event_seq), stored.record.tenant_id, workloadId, stored.record_sha256);
  }
  return { records: byId, events: all };
}

/** POST execute. Tenant already authenticated; another tenant's id is indistinguishable from an unknown id (404). */
export async function executeWorkload(
  id: unknown, store: WorkloadStore, events: WorkloadEventStore, now: () => Date = () => new Date(), testCompute?: TestArmCompute,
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
    const tenant = await tenantEvidence(store, events);
    const tenantEvents = tenant.events;
    const runIndex = priorRuns.length + 1;
    const spec = specOf(record);
    const selectedAt = now().toISOString();
    const evidence = armEvidenceFor(record, tenant);
    const choice = chooseArmV2(spec.family, evidence.stats);
    const policy = armSelectionRecordV2(spec.family, evidence.key, evidence.stats, choice, evidence.samples.length);
    const selection = cpuSelection(spec, policy);
    const run = runCertified(spec, record.evidence, runIndex, testCompute?.(choice.arm), choice.arm);
    const gate = run.ok ? referenceGate(spec, run, priorRuns) : undefined;
    const doneAt = now().toISOString();
    const telemetry = telemetryFor(record, run, priorRuns, priorVerifiedInCohort(tenantEvents, record.workload.cohort_key), gate);
    const outcome: OutcomePayload = !run.ok
      ? { verified: false, executed: false, failure_code: "INTEGRITY_FAILED", failure_detail: run.detail, telemetry }
      : !run.certificatePassed
        ? { verified: false, executed: true, failure_code: "CERTIFICATE_FAILED", failure_detail: "family correctness certificate rejected the output of arm " + run.execution.arm + "; arm excluded from arm cohort " + evidence.key, telemetry }
        : gate && !gate.passed
          ? { verified: false, executed: true, failure_code: "REFERENCE_MISMATCH", failure_detail: "output of arm " + run.execution.arm + " does not equal the reference arm output (" + gate.reference_source + "); arm excluded from arm cohort " + evidence.key, telemetry }
          : { verified: true, executed: true, failure_code: null, failure_detail: null, telemetry };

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
    const after = armEvidenceFor(record, tenant, appended);
    const view = executionView(all, armComparison(spec.family, after.key, after.stats));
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
  outcome: WorkloadOutcome<WorkloadSuccessBody>, events: WorkloadEventStore | ExecutionUnavailable, store?: WorkloadStore,
): Promise<WorkloadOutcome<WorkloadWithExecutionBody>> {
  if (outcome.status !== 200 || !outcome.body.ok) return outcome as WorkloadOutcome<never>;
  const body = outcome.body;
  if ("available" in events) return frozenCopy({ status: 200, body: { ...body, execution: events } });
  try {
    const list = await verifiedEvents({ record: body.workload, record_sha256: body.record_sha256 }, events);
    let comparison: ArmComparison | undefined;
    if (store) {
      const ev = armEvidenceFor(body.workload, await tenantEvidence(store, events));
      comparison = armComparison(body.workload.workload.family, ev.key, ev.stats);
    }
    return frozenCopy({ status: 200, body: { ...body, execution: executionView(list, comparison) } });
  } catch (error) {
    if (error instanceof WorkloadIntegrityError || error instanceof EventChainError) return eventFailure(error);
    return frozenCopy({ status: 200, body: { ...body, execution: { available: false as const, code: "STORE_UNAVAILABLE" as const, reason: "Workload event storage is unavailable; the submitted record is shown without execution history" } } });
  }
}
