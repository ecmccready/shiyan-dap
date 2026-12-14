/**
 * Customer Execution v1, Phase 1 — submission and retrieval service. Pure of HTTP: takes an authenticated tenant, an
 * unknown body or id, and a store; returns { status, body } with deep-frozen bodies. Never throws for caller input.
 */
import { validateWorkloadSubmission, WORKLOAD_CONTRACT_VERSION, WORKLOAD_ID_PATTERN, WORKLOAD_LIMITS } from "./contract";
import { buildWorkloadRecord, cohortKeyOf, cohortPosition, frozenCopy, workloadBoundary, workloadIdFor, type WorkloadRecord } from "./record";
import { WorkloadDuplicateError, WorkloadIntegrityError, type StoredWorkload, type WorkloadStore } from "./store";

export type WorkloadErrorCode =
  | "UNAUTHENTICATED" | "AUTH_NOT_CONFIGURED" | "STORAGE_NOT_CONFIGURED" | "STORE_UNAVAILABLE"
  | "INVALID_JSON" | "PAYLOAD_TOO_LARGE" | "INVALID_SUBMISSION" | "INVALID_ID" | "INVALID_QUERY"
  | "NOT_FOUND" | "DUPLICATE_WORKLOAD" | "INTEGRITY_FAILED"
  // Phase 2 (POST /api/v1/workloads/{id}/execute)
  | "INVALID_REQUEST" | "EXECUTION_CONFLICT" | "RUN_LIMIT_REACHED";

export type WorkloadErrorBody = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly ok: false;
  readonly code: WorkloadErrorCode;
  readonly error: string;
  readonly problems?: readonly string[];
  readonly workload_id?: string;
};

export type WorkloadSuccessBody = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly ok: true;
  readonly workload_id: string;
  readonly record_sha256: string;
  readonly workload: WorkloadRecord;
};

export type WorkloadSummary = {
  readonly workload_id: string;
  readonly client_request_id: string;
  readonly label: string | null;
  readonly submitted_at: string;
  readonly family: string;
  readonly size: number;
  readonly cohort_key: string;
  readonly cohort_index: number;
  readonly state: string;
  readonly input_sha256: string;
  readonly record_sha256: string;
};

export type WorkloadListBody = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly ok: true;
  readonly tenant_id: string;
  readonly count: number;
  readonly total: number;
  readonly workloads: readonly WorkloadSummary[];
  readonly boundary: ReturnType<typeof workloadBoundary>;
};

export type WorkloadOutcome<B> = { readonly status: number; readonly body: B | WorkloadErrorBody };

export function workloadError(status: number, code: WorkloadErrorCode, error: string, extra: { problems?: readonly string[]; workload_id?: string } = {}): WorkloadOutcome<never> {
  return frozenCopy({ status, body: { contract_version: WORKLOAD_CONTRACT_VERSION, ok: false as const, code, error, ...extra } });
}

function storeFailure(error: unknown): WorkloadOutcome<never> {
  if (error instanceof WorkloadIntegrityError) return workloadError(422, "INTEGRITY_FAILED", "Stored workload failed integrity verification");
  return workloadError(503, "STORE_UNAVAILABLE", "Workload storage is unavailable");
}

const success = (stored: StoredWorkload): WorkloadSuccessBody => ({
  contract_version: WORKLOAD_CONTRACT_VERSION, ok: true, workload_id: stored.record.workload_id, record_sha256: stored.record_sha256, workload: stored.record,
});

/** POST: validate, derive the tenant-bound id, compute the learning cohort position, append once. */
export async function submitWorkload(tenant: string, body: unknown, store: WorkloadStore, now: () => Date = () => new Date()): Promise<WorkloadOutcome<WorkloadSuccessBody>> {
  const checked = validateWorkloadSubmission(body);
  if (!checked.ok) return workloadError(400, "INVALID_SUBMISSION", "Invalid workload submission", { problems: checked.problems });
  const id = workloadIdFor(tenant, checked.submission.client_request_id);
  try {
    const existing = await store.list();
    if (existing.some((s) => s.record.workload_id === id)) {
      return workloadError(409, "DUPLICATE_WORKLOAD", "A workload with this client_request_id already exists for this tenant", { workload_id: id });
    }
    const prior = cohortPosition(existing.map((s) => s.record), cohortKeyOf(checked.submission.workload));
    const record = buildWorkloadRecord(tenant, checked.submission, now().toISOString(), prior);
    const stored = await store.append(record);
    return frozenCopy({ status: 201, body: success(stored) });
  } catch (error) {
    if (error instanceof WorkloadDuplicateError) return workloadError(409, "DUPLICATE_WORKLOAD", "A workload with this client_request_id already exists for this tenant", { workload_id: id });
    return storeFailure(error);
  }
}

/** GET by id. Another tenant's id is indistinguishable from an unknown id (404). */
export async function getWorkload(id: unknown, store: WorkloadStore): Promise<WorkloadOutcome<WorkloadSuccessBody>> {
  if (typeof id !== "string" || !WORKLOAD_ID_PATTERN.test(id)) return workloadError(400, "INVALID_ID", "workload_id must match " + WORKLOAD_ID_PATTERN.source);
  try {
    const stored = await store.get(id);
    if (!stored) return workloadError(404, "NOT_FOUND", "No workload with this id");
    return frozenCopy({ status: 200, body: success(stored) });
  } catch (error) { return storeFailure(error); }
}

export function parseListLimit(raw: string | null): number | null {
  if (raw === null) return WORKLOAD_LIMITS.listDefault;
  if (!/^[0-9]{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= WORKLOAD_LIMITS.listMax ? n : null;
}

/** GET list: this tenant only, newest first. */
export async function listWorkloads(tenant: string, limitRaw: string | null, store: WorkloadStore): Promise<WorkloadOutcome<WorkloadListBody>> {
  const limit = parseListLimit(limitRaw);
  if (limit === null) return workloadError(400, "INVALID_QUERY", "limit must be an integer in 1.." + WORKLOAD_LIMITS.listMax);
  try {
    const all = await store.list();
    const newest = [...all].reverse().slice(0, limit);
    const workloads: WorkloadSummary[] = newest.map((s) => ({
      workload_id: s.record.workload_id, client_request_id: s.record.client_request_id, label: s.record.label, submitted_at: s.record.submitted_at,
      family: s.record.workload.family, size: s.record.workload.size, cohort_key: s.record.workload.cohort_key,
      cohort_index: s.record.telemetry.learning.cohort_index, state: s.record.lifecycle.state,
      input_sha256: s.record.evidence.input_sha256, record_sha256: s.record_sha256,
    }));
    return frozenCopy({ status: 200, body: { contract_version: WORKLOAD_CONTRACT_VERSION, ok: true as const, tenant_id: tenant, count: workloads.length, total: all.length, workloads, boundary: workloadBoundary() } });
  } catch (error) { return storeFailure(error); }
}
