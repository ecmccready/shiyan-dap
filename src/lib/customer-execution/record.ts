/**
 * Customer Execution v1, Phase 1 — the workload record: lifecycle, evidence commitments and the four telemetry pillars
 * (latency, cost, accuracy, learning). Measurements are null until measured on a real CPU execution; nothing is estimated
 * or fabricated. All returned values are deep-frozen defensive copies.
 */
import { EXEC_HARDWARE_STATUS } from "../aethel-exec/evidence-ref";
import { SUBSTRATES } from "../aethel-v1/compute-abstraction";
import { hashOf, sha256Hex, sha256Typed } from "../aethel-v1/sha256";
import { contextOf, FAMILIES, type WorkloadInput } from "../aethel-v1/workloads";
import { WORKLOAD_CONTRACT_VERSION, type WorkloadLifecycleState, type WorkloadSpec, type WorkloadSubmission } from "./contract";

export const WORKLOAD_NOTICE =
  "Phase 1 records the workload and its evidence commitments only; nothing has executed. CPU is the only live customer execution substrate. " +
  "The 4D-SCP shadow runner and engine stub are not a customer or hardware execution API (4D-SCP STUB_ONLY; power: needs real board; acquisition gate LOCKED (0 of 5)).";

export type WorkloadBoundary = {
  readonly execution_substrate: "cpu";
  readonly live_customer_substrate: "cpu";
  readonly cpu_status: string;
  readonly executed: false;
  readonly scp4d: "STUB_ONLY";
  readonly scp4d_power: "needs real board";
  readonly physical_board: "needs real board";
  readonly acquisition_gate: "LOCKED (0 of 5)";
  readonly shadow_runner_exposed: false;
  readonly hardware_execution_api: false;
  readonly notice: string;
};

export type WorkloadRecord = {
  readonly contract_version: typeof WORKLOAD_CONTRACT_VERSION;
  readonly workload_id: string;
  readonly tenant_id: string;
  readonly client_request_id: string;
  readonly label: string | null;
  readonly submitted_at: string;
  readonly ownership: { readonly intelligence: "workspace-a"; readonly execution: "workbench-b"; readonly workload_owner: "client" };
  readonly workload: WorkloadSpec & { readonly kernel_class: string; readonly size_class: string; readonly cohort_key: string };
  readonly lifecycle: {
    readonly state: WorkloadLifecycleState;
    readonly history: readonly { readonly state: WorkloadLifecycleState; readonly at: string }[];
    readonly next_step: "predictive-selection";
  };
  readonly evidence: {
    readonly spec_sha256: string;
    readonly input_sha256: string;
    readonly input_part_sha256: readonly string[];
    readonly input_kind: WorkloadInput["kind"];
    readonly input_derivation: string;
  };
  readonly telemetry: {
    readonly latency: {
      readonly status: "not_measured";
      readonly execution_ms: null;
      readonly baseline_ms: null;
      readonly improvement_ms: null;
      readonly improvement_ratio: null;
      readonly timing_kind: null;
    };
    readonly cost: {
      readonly status: "not_measured";
      readonly cost_per_workload: null;
      readonly currency: null;
      readonly metered_cpu_ms: null;
      readonly rate_basis: null;
    };
    readonly accuracy: {
      readonly status: "pending";
      readonly input_committed: true;
      readonly output_sha256: null;
      readonly certificate_passed: null;
      readonly verified: null;
      readonly certificate_note: string;
    };
    readonly learning: {
      readonly status: "baseline_cohort_member" | "awaiting_measurement";
      readonly cohort_key: string;
      readonly cohort_index: number;
      readonly prior_workload_id: string | null;
      readonly delta_latency_ms: null;
      readonly delta_cost: null;
    };
  };
  readonly boundary: WorkloadBoundary;
};

/** Recursive defensive copy + freeze for plain JSON data. */
export function frozenCopy<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return Object.freeze(value.map((item) => frozenCopy(item))) as T;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) if (item !== undefined) out[key] = frozenCopy(item);
  return Object.freeze(out) as T;
}

/** Deterministic, tenant-bound id: the same tenant + client_request_id always maps to the same workload_id (idempotency). */
export function workloadIdFor(tenant: string, clientRequestId: string): string {
  return "wl-" + sha256Hex(WORKLOAD_CONTRACT_VERSION + "\n" + tenant + "\n" + clientRequestId).slice(0, 32);
}

export function cohortKeyOf(spec: WorkloadSpec): string {
  return contextOf(spec.family, FAMILIES[spec.family].sizeClass(spec.size), spec.family === "int-sort" ? spec.distribution ?? "uniform" : undefined);
}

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
 * Input commitment. The input is regenerated from the public, seeded generator of the workload family; any client can
 * rebuild it with the same family/size/seed/distribution and recompute these hashes. Generation is not execution.
 */
export function inputCommitment(spec: WorkloadSpec): WorkloadRecord["evidence"] {
  const input = FAMILIES[spec.family].generate(spec);
  const parts = inputParts(input).map((part) => sha256Typed(part));
  return {
    spec_sha256: hashOf(spec),
    input_sha256: hashOf({ input_kind: input.kind, input_part_sha256: parts }),
    input_part_sha256: parts,
    input_kind: input.kind,
    input_derivation:
      "input_part_sha256[i] = SHA-256 over the little-endian Int32 bytes of each generated input array (FAMILIES[family].generate); " +
      "input_sha256 and spec_sha256 = SHA-256 of canonical JSON (sorted keys, 2-space indent, trailing newline).",
  };
}

export function workloadBoundary(): WorkloadBoundary {
  return {
    execution_substrate: "cpu",
    live_customer_substrate: "cpu",
    cpu_status: SUBSTRATES.cpu.status,
    executed: false,
    scp4d: "STUB_ONLY",
    scp4d_power: EXEC_HARDWARE_STATUS.scp4dPower,
    physical_board: EXEC_HARDWARE_STATUS.scp4dPower,
    acquisition_gate: EXEC_HARDWARE_STATUS.acquisitionGate,
    shadow_runner_exposed: false,
    hardware_execution_api: false,
    notice: WORKLOAD_NOTICE,
  };
}

export type CohortPrior = { readonly cohortIndex: number; readonly priorWorkloadId: string | null };

/** Learning position from the tenant's earlier records of the same cohort (same family, size class, distribution). */
export function cohortPosition(earlier: readonly WorkloadRecord[], cohortKey: string): CohortPrior {
  const same = earlier
    .filter((r) => r.workload.cohort_key === cohortKey)
    .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at) || a.workload_id.localeCompare(b.workload_id));
  return { cohortIndex: same.length + 1, priorWorkloadId: same.length ? same[same.length - 1].workload_id : null };
}

export function buildWorkloadRecord(tenant: string, submission: WorkloadSubmission, submittedAt: string, prior: CohortPrior): WorkloadRecord {
  const spec = submission.workload;
  const family = FAMILIES[spec.family];
  const cohortKey = cohortKeyOf(spec);
  return frozenCopy<WorkloadRecord>({
    contract_version: WORKLOAD_CONTRACT_VERSION,
    workload_id: workloadIdFor(tenant, submission.client_request_id),
    tenant_id: tenant,
    client_request_id: submission.client_request_id,
    label: submission.label,
    submitted_at: submittedAt,
    ownership: { intelligence: "workspace-a", execution: "workbench-b", workload_owner: "client" },
    workload: { ...spec, kernel_class: family.kernelClass, size_class: family.sizeClass(spec.size), cohort_key: cohortKey },
    lifecycle: { state: "SUBMITTED", history: [{ state: "SUBMITTED", at: submittedAt }], next_step: "predictive-selection" },
    evidence: inputCommitment(spec),
    telemetry: {
      latency: { status: "not_measured", execution_ms: null, baseline_ms: null, improvement_ms: null, improvement_ratio: null, timing_kind: null },
      cost: { status: "not_measured", cost_per_workload: null, currency: null, metered_cpu_ms: null, rate_basis: null },
      accuracy: { status: "pending", input_committed: true, output_sha256: null, certificate_passed: null, verified: null, certificate_note: family.certificateNote },
      learning: {
        status: prior.priorWorkloadId === null ? "baseline_cohort_member" : "awaiting_measurement",
        cohort_key: cohortKey, cohort_index: prior.cohortIndex, prior_workload_id: prior.priorWorkloadId,
        delta_latency_ms: null, delta_cost: null,
      },
    },
    boundary: workloadBoundary(),
  });
}

/** record_sha256: SHA-256 of the canonical JSON of the full record (independently recomputable by the client). */
export const recordDigest = (record: WorkloadRecord): string => hashOf(record);

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Structural read-back check for stored records (fail closed on anything unexpected). */
export function isWorkloadRecord(value: unknown): value is WorkloadRecord {
  if (!isRecordObject(value)) return false;
  if (value.contract_version !== WORKLOAD_CONTRACT_VERSION || typeof value.workload_id !== "string" || typeof value.tenant_id !== "string") return false;
  if (typeof value.submitted_at !== "string" || !Number.isFinite(Date.parse(value.submitted_at))) return false;
  const w = value.workload, l = value.lifecycle, e = value.evidence, t = value.telemetry, b = value.boundary;
  if (!isRecordObject(w) || typeof w.family !== "string" || typeof w.cohort_key !== "string") return false;
  if (!isRecordObject(l) || typeof l.state !== "string" || !Array.isArray(l.history)) return false;
  if (!isRecordObject(e) || typeof e.input_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(e.input_sha256)) return false;
  if (!isRecordObject(t) || !isRecordObject(t.latency) || !isRecordObject(t.cost) || !isRecordObject(t.accuracy) || !isRecordObject(t.learning)) return false;
  return isRecordObject(b) && b.live_customer_substrate === "cpu" && b.hardware_execution_api === false;
}
