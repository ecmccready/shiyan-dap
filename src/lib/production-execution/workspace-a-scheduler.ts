/**
 * M260 - Workspace A Production Scheduler & Queue Orchestrator.
 *
 * Priority + 5-term cost-aware scheduling across the 4 canonical workload classes, with deterministic
 * admission control, per-tenant fairness caps and global backpressure. Admitted jobs are dispatched in
 * order to Workbench B through the M253 production execution and recursive cost-reduction harness
 * (real CPU_LIVE execution).
 *
 * Admission control (fail closed, checked in this order):
 *   1. payload validation (jobId slug, tenantId slug, canonical classId, priority tier, positive budget)
 *      and duplicate jobId in the queue -> ADMISSION_REJECTED_INVALID_JOB
 *   2. global queue depth >= maxQueueDepth            -> ADMISSION_REJECTED_BACKPRESSURE
 *   3. tenant queued jobs >= perTenantInflightCap     -> ADMISSION_REJECTED_TENANT_CAP
 *   On ADMITTED, the deterministic estimated baseline 5-term cost estimatedBaselineJ is recorded from the
 *   class canonical 11D state evaluated under the M253 baseline execution plan.
 *
 * Deterministic drain order:
 *   priority tier rank (P0_CRITICAL < P1_STANDARD < P2_BATCH), then lowest estimatedBaselineJ, then
 *   lexical jobId. Each dispatched job completes as COMPLETED_VERIFIED only when exactnessVerified === true,
 *   the monotone invariant J_{t+1} <= J_t held and finalJ <= maxCostBudgetUnits; otherwise it fails closed
 *   (FAILED_EXACTNESS_OR_MONOTONE or FAILED_BUDGET_EXCEEDED).
 *
 * No wall-clock timings enter any hashed payload. CPU_LIVE is the sole live substrate. Virtual Silicon is
 * SIMULATION_ONLY added evidence only. Pure computation: no writes, no persistence, no network.
 */
import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  BASELINE_EXECUTION_PLAN,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  evaluateExecutionPlan,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  type CommercialPosture,
  type WorkloadClass,
  type WorkloadState11D,
} from "./recursive-cost-harness";

export const M260_CONTRACT = "aethel.production-execution.workspace-a-scheduler/1" as const;
export const M260_MILESTONE = "M260" as const;
export const M260_MANIFEST_SCHEMA = "m260-workspace-a-scheduler-manifest-v1" as const;
export const M260_RECEIPT_SCHEMA = "m260-scheduled-job-receipt-v1" as const;
export const M260_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M260_HONESTY_FOOTER = M253_HONESTY_FOOTER;

/** Alias for the M253 workload class identifier used by scheduled jobs. */
export type WorkloadClassId = WorkloadClass;

/** Canonical 11D workload states (the M253 canonical seeds) for the 4 workload classes. */
export const CANONICAL_WORKLOAD_STATES_11D: Readonly<Record<WorkloadClassId, WorkloadState11D>> = CANONICAL_WORKLOAD_SEEDS;

export const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,47}$/;
export const JOB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export type PriorityTier = "P0_CRITICAL" | "P1_STANDARD" | "P2_BATCH";
export const PRIORITY_TIERS: readonly PriorityTier[] = Object.freeze(["P0_CRITICAL", "P1_STANDARD", "P2_BATCH"]);
export const PRIORITY_RANK: Readonly<Record<PriorityTier, number>> = Object.freeze({
  P0_CRITICAL: 0,
  P1_STANDARD: 1,
  P2_BATCH: 2,
});

export const M260_TENANTS = Object.freeze({
  alpha: "tenant-alpha-compute",
  beta: "tenant-beta-silicon",
  gamma: "tenant-gamma-foundry",
});

export const M260_COMMERCIAL_POSTURE: CommercialPosture = Object.freeze({
  coreMetric: "Verified useful outcomes / Total compute cost",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  substrate: "CPU_LIVE",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface VirtualSiliconEvidencePosture {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export const M260_VIRTUAL_SILICON_EVIDENCE: VirtualSiliconEvidencePosture = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

export const M260_CANONICAL_ANCHORS = Object.freeze({
  archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
  portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
});

// ---------------------------------------------------------------------------
// Scheduler config and state
// ---------------------------------------------------------------------------

export interface SchedulerConfig {
  readonly maxQueueDepth: number;
  readonly perTenantInflightCap: number;
  readonly defaultIterations: number;
}

export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = Object.freeze({
  maxQueueDepth: 8,
  perTenantInflightCap: 3,
  defaultIterations: DEFAULT_RECURSIVE_ITERATIONS,
});

export interface ScheduleJobInput {
  readonly jobId?: unknown;
  readonly tenantId?: unknown;
  readonly classId?: unknown;
  readonly priorityTier?: unknown;
  readonly maxCostBudgetUnits?: unknown;
  readonly iterations?: unknown;
}

export interface AdmittedJob {
  readonly jobId: string;
  readonly tenantId: string;
  readonly classId: WorkloadClassId;
  readonly priorityTier: PriorityTier;
  readonly priorityRank: number;
  readonly maxCostBudgetUnits: number;
  readonly iterations: number;
  readonly estimatedBaselineJ: number;
  readonly stateSignatureSha256: string;
  readonly submissionIndex: number;
  readonly admissionDigestSha256: string;
}

export interface WorkspaceAScheduler {
  readonly schemaVersion: "m260-workspace-a-scheduler-state-v1";
  readonly config: SchedulerConfig;
  readonly queue: AdmittedJob[];
  submissionCounter: number;
  drainCount: number;
}

export type AdmissionDecision =
  | "ADMITTED"
  | "ADMISSION_REJECTED_INVALID_JOB"
  | "ADMISSION_REJECTED_BACKPRESSURE"
  | "ADMISSION_REJECTED_TENANT_CAP";

export interface AdmissionResult {
  readonly decision: AdmissionDecision;
  readonly admitted: boolean;
  readonly jobId: string | null;
  readonly tenantId: string | null;
  readonly reason: string;
  readonly queueDepthAfter: number;
  readonly tenantQueuedAfter: number;
  readonly job: AdmittedJob | null;
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export function isValidTenantId(tenantId: unknown): tenantId is string {
  if (typeof tenantId !== "string") return false;
  if (tenantId.includes("..") || tenantId.includes("/") || tenantId.includes("\\") || tenantId.includes("*")) return false;
  return TENANT_ID_PATTERN.test(tenantId);
}

export function isValidJobId(jobId: unknown): jobId is string {
  if (typeof jobId !== "string") return false;
  if (jobId.includes("..") || jobId.includes("/") || jobId.includes("\\")) return false;
  return JOB_ID_PATTERN.test(jobId);
}

function isWorkloadClassId(v: unknown): v is WorkloadClassId {
  return typeof v === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

function isPriorityTier(v: unknown): v is PriorityTier {
  return typeof v === "string" && (PRIORITY_TIERS as readonly string[]).includes(v);
}

export function isValidSchedulerConfig(config: unknown): config is SchedulerConfig {
  if (!config || typeof config !== "object") return false;
  const c = config as Partial<SchedulerConfig>;
  return (
    Number.isInteger(c.maxQueueDepth) &&
    (c.maxQueueDepth as number) >= 1 &&
    Number.isInteger(c.perTenantInflightCap) &&
    (c.perTenantInflightCap as number) >= 1 &&
    Number.isInteger(c.defaultIterations) &&
    (c.defaultIterations as number) >= 1 &&
    (c.defaultIterations as number) <= 32
  );
}

/** Creates an empty scheduler. Throws fail closed on an invalid config. */
export function createWorkspaceAScheduler(config: Partial<SchedulerConfig> = {}): WorkspaceAScheduler {
  const merged: SchedulerConfig = {
    maxQueueDepth: config.maxQueueDepth ?? DEFAULT_SCHEDULER_CONFIG.maxQueueDepth,
    perTenantInflightCap: config.perTenantInflightCap ?? DEFAULT_SCHEDULER_CONFIG.perTenantInflightCap,
    defaultIterations: config.defaultIterations ?? DEFAULT_SCHEDULER_CONFIG.defaultIterations,
  };
  if (!isValidSchedulerConfig(merged)) {
    throw new RangeError("invalid scheduler config");
  }
  return {
    schemaVersion: "m260-workspace-a-scheduler-state-v1",
    config: Object.freeze(merged),
    queue: [],
    submissionCounter: 0,
    drainCount: 0,
  };
}

/** Deterministic estimated baseline 5-term cost J for a class canonical 11D state (M253 baseline plan). */
export function estimateBaselineJ(classId: WorkloadClassId): { readonly estimatedBaselineJ: number; readonly stateSignatureSha256: string } {
  const evaluation = evaluateExecutionPlan(CANONICAL_WORKLOAD_STATES_11D[classId], BASELINE_EXECUTION_PLAN);
  return { estimatedBaselineJ: evaluation.deterministicCostUnits.totalJ, stateSignatureSha256: evaluation.stateSignatureSha256 };
}

function tenantQueued(scheduler: WorkspaceAScheduler, tenantId: string): number {
  return scheduler.queue.filter((j) => j.tenantId === tenantId).length;
}

function rejectAdmission(
  scheduler: WorkspaceAScheduler,
  decision: Exclude<AdmissionDecision, "ADMITTED">,
  input: ScheduleJobInput,
  reason: string,
): AdmissionResult {
  const tenantId = typeof input?.tenantId === "string" ? input.tenantId : null;
  return {
    decision,
    admitted: false,
    jobId: typeof input?.jobId === "string" ? input.jobId : null,
    tenantId,
    reason,
    queueDepthAfter: scheduler.queue.length,
    tenantQueuedAfter: tenantId !== null ? tenantQueued(scheduler, tenantId) : 0,
    job: null,
  };
}

/** Deterministic admission control with fail-closed validation, backpressure and per-tenant fairness caps. */
export function submitScheduleJob(scheduler: WorkspaceAScheduler, input: ScheduleJobInput): AdmissionResult {
  if (!scheduler || !isValidSchedulerConfig(scheduler.config) || !Array.isArray(scheduler.queue)) {
    throw new RangeError("invalid scheduler state");
  }
  const payload: ScheduleJobInput = input && typeof input === "object" ? input : {};
  if (!isValidJobId(payload.jobId)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "jobId must be a non-empty lowercase slug");
  }
  if (scheduler.queue.some((j) => j.jobId === payload.jobId)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "duplicate jobId in queue");
  }
  if (!isValidTenantId(payload.tenantId)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "tenantId must match the tenant slug pattern");
  }
  if (!isWorkloadClassId(payload.classId)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "classId must be one of the 4 canonical workload classes");
  }
  if (!isPriorityTier(payload.priorityTier)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "priorityTier must be P0_CRITICAL, P1_STANDARD or P2_BATCH");
  }
  if (!isPositiveFinite(payload.maxCostBudgetUnits)) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "maxCostBudgetUnits must be a positive finite number");
  }
  const iterations = payload.iterations ?? scheduler.config.defaultIterations;
  if (!Number.isInteger(iterations) || (iterations as number) < 1 || (iterations as number) > 32) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_INVALID_JOB", payload, "iterations must be an integer in [1, 32]");
  }
  if (scheduler.queue.length >= scheduler.config.maxQueueDepth) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_BACKPRESSURE", payload, "global queue depth reached maxQueueDepth");
  }
  if (tenantQueued(scheduler, payload.tenantId) >= scheduler.config.perTenantInflightCap) {
    return rejectAdmission(scheduler, "ADMISSION_REJECTED_TENANT_CAP", payload, "tenant reached perTenantInflightCap");
  }

  const estimate = estimateBaselineJ(payload.classId);
  const submissionIndex = scheduler.submissionCounter;
  const core = {
    jobId: payload.jobId,
    tenantId: payload.tenantId,
    classId: payload.classId,
    priorityTier: payload.priorityTier,
    priorityRank: PRIORITY_RANK[payload.priorityTier],
    maxCostBudgetUnits: payload.maxCostBudgetUnits,
    iterations: iterations as number,
    estimatedBaselineJ: estimate.estimatedBaselineJ,
    stateSignatureSha256: estimate.stateSignatureSha256,
    submissionIndex,
  };
  const job: AdmittedJob = Object.freeze({ ...core, admissionDigestSha256: hashOf({ schema: "m260-admitted-job-v1", ...core }) });
  scheduler.queue.push(job);
  scheduler.submissionCounter += 1;
  return {
    decision: "ADMITTED",
    admitted: true,
    jobId: job.jobId,
    tenantId: job.tenantId,
    reason: "admitted",
    queueDepthAfter: scheduler.queue.length,
    tenantQueuedAfter: tenantQueued(scheduler, job.tenantId),
    job,
  };
}

// ---------------------------------------------------------------------------
// Deterministic priority + cost-aware drain
// ---------------------------------------------------------------------------

/** Comparator: priority tier rank, then lowest estimatedBaselineJ, then lexical jobId. */
export function compareScheduledJobs(a: AdmittedJob, b: AdmittedJob): number {
  if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
  if (a.estimatedBaselineJ !== b.estimatedBaselineJ) return a.estimatedBaselineJ - b.estimatedBaselineJ;
  return a.jobId < b.jobId ? -1 : a.jobId > b.jobId ? 1 : 0;
}

export type DispatchOutcome = "COMPLETED_VERIFIED" | "FAILED_BUDGET_EXCEEDED" | "FAILED_EXACTNESS_OR_MONOTONE";

export interface DispatchedJobReceipt {
  readonly schemaVersion: "m260-scheduled-job-receipt-v1";
  readonly dispatchSequenceIndex: number;
  readonly jobId: string;
  readonly tenantId: string;
  readonly classId: WorkloadClassId;
  readonly priorityTier: PriorityTier;
  readonly priorityRank: number;
  readonly dispatchedTo: "WORKBENCH_B";
  readonly substrate: "CPU_LIVE";
  readonly estimatedBaselineJ: number;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly maxCostBudgetUnits: number;
  readonly budgetHeld: boolean;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly jTrajectory: readonly number[];
  readonly outcome: DispatchOutcome;
  readonly verifiedUsefulOutcome: boolean;
  readonly artifactDigestSha256: string;
  readonly admissionDigestSha256: string;
  readonly queueWaitOrderDigestSha256: string;
  readonly jobReceiptSha256: string;
}

export interface SchedulerDrainResult {
  readonly drainIndex: number;
  readonly submissionOrderJobIds: readonly string[];
  readonly dispatchOrderJobIds: readonly string[];
  readonly queueWaitOrderDigestSha256: string;
  readonly receipts: readonly DispatchedJobReceipt[];
  readonly liveCpuMs: number;
  readonly cpuRuns: number;
}

/** Drains the admitted queue in deterministic priority + cost-aware order, executing each job on CPU_LIVE via M253. */
export function drainSchedulerQueue(scheduler: WorkspaceAScheduler): SchedulerDrainResult {
  if (!scheduler || !isValidSchedulerConfig(scheduler.config) || !Array.isArray(scheduler.queue)) {
    throw new RangeError("invalid scheduler state");
  }
  const t0 = performance.now();
  const submissionOrderJobIds = scheduler.queue.map((j) => j.jobId);
  const ordered = [...scheduler.queue].sort(compareScheduledJobs);
  scheduler.queue.length = 0;
  const drainIndex = scheduler.drainCount;
  scheduler.drainCount += 1;

  const queueWaitOrderDigestSha256 = hashOf({
    schema: "m260-queue-wait-order-v1",
    drainIndex,
    order: ordered.map((j, i) => ({
      dispatchSequenceIndex: i,
      jobId: j.jobId,
      tenantId: j.tenantId,
      priorityTier: j.priorityTier,
      estimatedBaselineJ: j.estimatedBaselineJ,
    })),
  });

  let cpuRuns = 0;
  const receipts: DispatchedJobReceipt[] = ordered.map((job, dispatchSequenceIndex) => {
    const artifact = runRecursiveCostReduction(CANONICAL_WORKLOAD_STATES_11D[job.classId], { iterations: job.iterations });
    cpuRuns += 1;
    const jTrajectory = [artifact.baselineJ, ...artifact.stepTrace.map((s) => s.incumbentJAfter)];
    let monotone = artifact.monotoneInvariantHeld && artifact.finalJ <= artifact.baselineJ;
    for (let i = 1; i < jTrajectory.length; i++) {
      if (!(jTrajectory[i] <= jTrajectory[i - 1])) monotone = false;
    }
    const exact = artifact.exactnessVerified === true && artifact.acceptedOutputDigestSha256 === artifact.referenceDigestSha256;
    const budgetHeld = artifact.finalJ <= job.maxCostBudgetUnits;
    const outcome: DispatchOutcome = !(exact && monotone)
      ? "FAILED_EXACTNESS_OR_MONOTONE"
      : !budgetHeld
        ? "FAILED_BUDGET_EXCEEDED"
        : "COMPLETED_VERIFIED";
    const core = {
      schemaVersion: M260_RECEIPT_SCHEMA,
      dispatchSequenceIndex,
      jobId: job.jobId,
      tenantId: job.tenantId,
      classId: job.classId,
      priorityTier: job.priorityTier,
      priorityRank: job.priorityRank,
      dispatchedTo: "WORKBENCH_B" as const,
      substrate: "CPU_LIVE" as const,
      estimatedBaselineJ: job.estimatedBaselineJ,
      baselineJ: artifact.baselineJ,
      finalJ: artifact.finalJ,
      maxCostBudgetUnits: job.maxCostBudgetUnits,
      budgetHeld,
      exactnessVerified: exact,
      monotoneInvariantHeld: monotone,
      jTrajectory,
      outcome,
      verifiedUsefulOutcome: outcome === "COMPLETED_VERIFIED",
      artifactDigestSha256: artifact.artifactDigestSha256,
      admissionDigestSha256: job.admissionDigestSha256,
      queueWaitOrderDigestSha256,
    };
    return Object.freeze({ ...core, jobReceiptSha256: hashOf(core) });
  });

  return {
    drainIndex,
    submissionOrderJobIds,
    dispatchOrderJobIds: ordered.map((j) => j.jobId),
    queueWaitOrderDigestSha256,
    receipts,
    liveCpuMs: performance.now() - t0,
    cpuRuns,
  };
}

/** Recomputes a job receipt seal (deterministic fields only). */
export function verifyJobReceipt(receipt: DispatchedJobReceipt): boolean {
  if (!receipt || typeof receipt !== "object") return false;
  const copy = JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>;
  delete copy.jobReceiptSha256;
  return hashOf(copy) === receipt.jobReceiptSha256;
}

// ---------------------------------------------------------------------------
// Canonical scheduler evaluation
// ---------------------------------------------------------------------------

export interface AdmissionProbeRecord {
  readonly probe: string;
  readonly jobId: string | null;
  readonly tenantId: string | null;
  readonly decision: AdmissionDecision;
  readonly admitted: boolean;
  readonly reason: string;
}

export interface BudgetProbeRecord {
  readonly probe: "POST_RUN_BUDGET_EXCEEDED";
  readonly jobId: string;
  readonly classId: WorkloadClassId;
  readonly maxCostBudgetUnits: number;
  readonly finalJ: number;
  readonly outcome: DispatchOutcome;
  readonly verifiedUsefulOutcome: boolean;
  readonly jobReceiptSha256: string;
}

export interface WorkspaceASchedulerManifest {
  readonly schemaVersion: "m260-workspace-a-scheduler-manifest-v1";
  readonly contract: typeof M260_CONTRACT;
  readonly milestone: "M260";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: "SCHEDULER_TENANCY_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly upstream: { readonly m253HarnessManifestSha256: string };
  readonly config: SchedulerConfig;
  readonly admittedJobs: readonly AdmittedJob[];
  readonly admissionResults: readonly AdmissionProbeRecord[];
  readonly submissionOrderJobIds: readonly string[];
  readonly dispatchOrderJobIds: readonly string[];
  readonly queueWaitOrderDigestSha256: string;
  readonly receipts: readonly DispatchedJobReceipt[];
  readonly admissionProbes: readonly AdmissionProbeRecord[];
  readonly budgetProbe: BudgetProbeRecord;
  readonly schedulingPolicy: {
    readonly order: readonly ["priorityTierRank", "lowestEstimatedBaselineJ", "lexicalJobId"];
    readonly admissionChecks: readonly ["INVALID_JOB", "BACKPRESSURE", "TENANT_CAP"];
    readonly completionRequires: readonly ["exactnessVerified", "monotoneJ", "finalJWithinBudget"];
  };
  readonly summary: {
    readonly admitted: number;
    readonly dispatched: number;
    readonly completedVerified: number;
    readonly failedBudgetExceeded: number;
    readonly classesCovered: number;
    readonly tenantsServed: number;
    readonly priorityTiersCovered: number;
    readonly admissionProbeRejections: number;
    readonly allReceiptsSealed: boolean;
  };
  readonly virtualSiliconEvidence: VirtualSiliconEvidencePosture;
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: typeof M260_CANONICAL_ANCHORS;
  readonly honestyFooter: string;
  readonly schedulerManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly substrate: "CPU_LIVE";
    readonly cpuRuns: number;
    readonly totalMs: number;
    readonly note: string;
  };
}

export const M260_CANONICAL_SUBMISSIONS: readonly ScheduleJobInput[] = Object.freeze([
  Object.freeze({ jobId: "job-f-gamma-interconnect", tenantId: M260_TENANTS.gamma, classId: "interconnect-network", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 }),
  Object.freeze({ jobId: "job-c-alpha-llm", tenantId: M260_TENANTS.alpha, classId: "llm-inference-runtime", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 }),
  Object.freeze({ jobId: "job-a-beta-matrix", tenantId: M260_TENANTS.beta, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 200_000 }),
  Object.freeze({ jobId: "job-e-alpha-memory", tenantId: M260_TENANTS.alpha, classId: "memory-hierarchy", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 }),
  Object.freeze({ jobId: "job-b-gamma-memory", tenantId: M260_TENANTS.gamma, classId: "memory-hierarchy", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 200_000 }),
  Object.freeze({ jobId: "job-d-beta-interconnect", tenantId: M260_TENANTS.beta, classId: "interconnect-network", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 }),
]);

function probeRecord(probe: string, r: AdmissionResult): AdmissionProbeRecord {
  return { probe, jobId: r.jobId, tenantId: r.tenantId, decision: r.decision, admitted: r.admitted, reason: r.reason };
}

export function runWorkspaceASchedulerEvaluation(): WorkspaceASchedulerManifest {
  const t0 = performance.now();
  let cpuRuns = 0;
  const harness = runProductionExecutionHarness();

  // Canonical mixed-priority, multi-tenant batch.
  const config = DEFAULT_SCHEDULER_CONFIG;
  const scheduler = createWorkspaceAScheduler(config);
  const admissionResults: AdmissionProbeRecord[] = [];
  const admittedJobs: AdmittedJob[] = [];
  for (const sub of M260_CANONICAL_SUBMISSIONS) {
    const r = submitScheduleJob(scheduler, sub);
    admissionResults.push(probeRecord("CANONICAL_SUBMIT", r));
    if (r.job) admittedJobs.push(r.job);
    cpuRuns += 1;
  }
  // Duplicate job id while the original is queued.
  admissionResults.push(probeRecord("DUPLICATE_JOB_ID", submitScheduleJob(scheduler, M260_CANONICAL_SUBMISSIONS[2])));
  const drain = drainSchedulerQueue(scheduler);
  cpuRuns += drain.cpuRuns;

  const admissionProbes: AdmissionProbeRecord[] = [];

  // Backpressure: global depth cap 2.
  const bp = createWorkspaceAScheduler({ maxQueueDepth: 2, perTenantInflightCap: 5 });
  admissionProbes.push(probeRecord("BACKPRESSURE_FILL_1", submitScheduleJob(bp, { jobId: "bp-1", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 })));
  admissionProbes.push(probeRecord("BACKPRESSURE_FILL_2", submitScheduleJob(bp, { jobId: "bp-2", tenantId: M260_TENANTS.beta, classId: "memory-hierarchy", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 })));
  admissionProbes.push(probeRecord("BACKPRESSURE_CAP", submitScheduleJob(bp, { jobId: "bp-3", tenantId: M260_TENANTS.gamma, classId: "llm-inference-runtime", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 200_000 })));

  // Per-tenant fairness cap 2.
  const tc = createWorkspaceAScheduler({ maxQueueDepth: 8, perTenantInflightCap: 2 });
  admissionProbes.push(probeRecord("TENANT_CAP_FILL_1", submitScheduleJob(tc, { jobId: "tc-a1", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 })));
  admissionProbes.push(probeRecord("TENANT_CAP_FILL_2", submitScheduleJob(tc, { jobId: "tc-a2", tenantId: M260_TENANTS.alpha, classId: "memory-hierarchy", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 })));
  admissionProbes.push(probeRecord("TENANT_CAP", submitScheduleJob(tc, { jobId: "tc-a3", tenantId: M260_TENANTS.alpha, classId: "interconnect-network", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 200_000 })));
  admissionProbes.push(probeRecord("TENANT_CAP_OTHER_TENANT", submitScheduleJob(tc, { jobId: "tc-b1", tenantId: M260_TENANTS.beta, classId: "llm-inference-runtime", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 })));

  // Invalid payloads.
  const inv = createWorkspaceAScheduler();
  const validBase = { jobId: "inv-ok", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 };
  admissionProbes.push(probeRecord("INVALID_EMPTY_TENANT", submitScheduleJob(inv, { ...validBase, tenantId: "" })));
  admissionProbes.push(probeRecord("INVALID_BAD_TENANT", submitScheduleJob(inv, { ...validBase, tenantId: "Bad_Tenant" })));
  admissionProbes.push(probeRecord("INVALID_EMPTY_JOB_ID", submitScheduleJob(inv, { ...validBase, jobId: "" })));
  admissionProbes.push(probeRecord("INVALID_BAD_JOB_ID", submitScheduleJob(inv, { ...validBase, jobId: "Job Id!" })));
  admissionProbes.push(probeRecord("INVALID_CLASS", submitScheduleJob(inv, { ...validBase, classId: "quantum-anneal" })));
  admissionProbes.push(probeRecord("INVALID_PRIORITY", submitScheduleJob(inv, { ...validBase, priorityTier: "P9_URGENT" })));
  admissionProbes.push(probeRecord("INVALID_ZERO_BUDGET", submitScheduleJob(inv, { ...validBase, maxCostBudgetUnits: 0 })));
  admissionProbes.push(probeRecord("INVALID_NEGATIVE_BUDGET", submitScheduleJob(inv, { ...validBase, maxCostBudgetUnits: -5 })));
  admissionProbes.push(probeRecord("VALID_BASE_ADMITTED", submitScheduleJob(inv, validBase)));
  admissionProbes.push(probeRecord("DUPLICATE_JOB_ID", submitScheduleJob(inv, validBase)));
  admissionProbes.push(probeRecord("DUPLICATE_JOB_ID_REPEAT", submitScheduleJob(inv, { ...validBase, tenantId: M260_TENANTS.beta })));

  // Post-run budget-exceeded fail-closed probe.
  const bg = createWorkspaceAScheduler();
  submitScheduleJob(bg, { jobId: "budget-probe-llm", tenantId: M260_TENANTS.gamma, classId: "llm-inference-runtime", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1000 });
  const bgDrain = drainSchedulerQueue(bg);
  cpuRuns += bgDrain.cpuRuns;
  const bgReceipt = bgDrain.receipts[0];
  const budgetProbe: BudgetProbeRecord = {
    probe: "POST_RUN_BUDGET_EXCEEDED",
    jobId: bgReceipt.jobId,
    classId: bgReceipt.classId,
    maxCostBudgetUnits: bgReceipt.maxCostBudgetUnits,
    finalJ: bgReceipt.finalJ,
    outcome: bgReceipt.outcome,
    verifiedUsefulOutcome: bgReceipt.verifiedUsefulOutcome,
    jobReceiptSha256: bgReceipt.jobReceiptSha256,
  };

  const classesCovered = new Set(drain.receipts.map((r) => r.classId)).size;
  const tenantsServed = new Set(drain.receipts.map((r) => r.tenantId)).size;
  const priorityTiersCovered = new Set(drain.receipts.map((r) => r.priorityTier)).size;

  const hashedPayload = {
    schemaVersion: M260_MANIFEST_SCHEMA,
    contract: M260_CONTRACT,
    milestone: M260_MILESTONE,
    firstVertical: M260_FIRST_VERTICAL,
    plane: "SCHEDULER_TENANCY_PLANE" as const,
    substrate: "CPU_LIVE" as const,
    upstream: { m253HarnessManifestSha256: harness.harnessManifestSha256 },
    config,
    admittedJobs,
    admissionResults,
    submissionOrderJobIds: drain.submissionOrderJobIds,
    dispatchOrderJobIds: drain.dispatchOrderJobIds,
    queueWaitOrderDigestSha256: drain.queueWaitOrderDigestSha256,
    receipts: drain.receipts,
    admissionProbes,
    budgetProbe,
    schedulingPolicy: {
      order: ["priorityTierRank", "lowestEstimatedBaselineJ", "lexicalJobId"] as const,
      admissionChecks: ["INVALID_JOB", "BACKPRESSURE", "TENANT_CAP"] as const,
      completionRequires: ["exactnessVerified", "monotoneJ", "finalJWithinBudget"] as const,
    },
    summary: {
      admitted: admittedJobs.length,
      dispatched: drain.receipts.length,
      completedVerified: drain.receipts.filter((r) => r.outcome === "COMPLETED_VERIFIED").length,
      failedBudgetExceeded: drain.receipts.filter((r) => r.outcome === "FAILED_BUDGET_EXCEEDED").length,
      classesCovered,
      tenantsServed,
      priorityTiersCovered,
      admissionProbeRejections: admissionProbes.filter((p) => !p.admitted).length + admissionResults.filter((p) => !p.admitted).length,
      allReceiptsSealed: drain.receipts.every((r) => verifyJobReceipt(r)) && verifyJobReceipt(bgReceipt),
    },
    virtualSiliconEvidence: M260_VIRTUAL_SILICON_EVIDENCE,
    commercialPosture: M260_COMMERCIAL_POSTURE,
    canonicalAnchors: M260_CANONICAL_ANCHORS,
    honestyFooter: M260_HONESTY_FOOTER,
  };

  return {
    ...hashedPayload,
    schedulerManifestSha256: hashOf(hashedPayload),
    liveCpuSummaryMs: {
      substrate: "CPU_LIVE",
      cpuRuns,
      totalMs: performance.now() - t0,
      note: "Live host CPU wall-clock telemetry; excluded from schedulerManifestSha256.",
    },
  };
}
