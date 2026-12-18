/**
 * Customer Execution v1, Phase 9 — tenant-isolated BYOB persistence (Neon Postgres, filesystem, and in-memory).
 *
 * Uses the existing explicit storage backend selection (src/core/storage-provider.ts) and Neon pool
 * (src/core/neon-db.ts). Never silently falls back: an unconfigured backend or unapplied migration 010
 * fails closed with ByobStoreUnavailableError (503 STORE_UNAVAILABLE).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Pool } from "pg";
import { resolveExperienceStoreRoot } from "../../core/experience-store";
import { poolFor } from "../../core/neon-db";
import { resolveStorageBackend } from "../../core/storage-provider";
import { TENANT_ID_PATTERN } from "../../core/tenant-auth";
import {
  BYOB_LIMITS,
  BYOB_PROVENANCE_LABEL,
  BYOB_TIMING_KIND,
  toPublicRunnerView,
  type ByobAbortReason,
  type ByobFailureCode,
  type ByobJobRecord,
  type ByobLeaseRecord,
  type ByobResultOutcome,
  type ByobResultRecord,
  type ByobRunnerPublicView,
  type ByobRunnerRecord,
  type ByobRunnerStatus,
} from "./contract";
import { newByobId, sha256Hex } from "./tokens";

type Env = Record<string, string | undefined>;

export class ByobStoreUnavailableError extends Error {
  constructor(detail = "BYOB storage unavailable") {
    super(detail);
    this.name = "ByobStoreUnavailableError";
  }
}

export class ByobConflictError extends Error {
  constructor(readonly code: string, detail: string) {
    super(detail);
    this.name = "ByobConflictError";
  }
}

export type ByobCreateJobResult = {
  readonly job: ByobJobRecord;
  readonly replayed: boolean;
};

export type ByobClaimedLease = {
  readonly lease: ByobLeaseRecord;
  readonly job: ByobJobRecord;
};

export type ByobSubmitInput = {
  readonly tenantId: string;
  readonly leaseId: string;
  readonly runnerId: string;
  readonly outcome: ByobResultOutcome;
  readonly failureCode: ByobFailureCode | null;
  readonly expectedOutputSha256: string;
  readonly submittedOutputSha256: string;
  readonly customerReportedExecutionMs: number;
  readonly customerReportedCpuMs: number;
  readonly serverRecheckMs: number;
  readonly resultJson: string;
  readonly now: Date;
};

export type ByobSubmitStored = {
  readonly result: ByobResultRecord;
  readonly job: ByobJobRecord;
  readonly runner: ByobRunnerRecord;
};

export type ByobOperatorTenantSummary = {
  readonly tenant_id: string;
  readonly active_runners: number;
  readonly quarantined_runners: number;
  readonly revoked_runners: number;
  readonly verified_runs: number;
  readonly failed_runs: number;
  readonly mismatch_runs: number;
  readonly runners: readonly ByobRunnerPublicView[];
};

export type ByobOperatorSummary = {
  readonly backend: "neon" | "filesystem" | "memory";
  readonly generated_at: string;
  readonly tenants: readonly ByobOperatorTenantSummary[];
  readonly totals: {
    readonly active_runners: number;
    readonly quarantined_runners: number;
    readonly revoked_runners: number;
    readonly verified_runs: number;
    readonly failed_runs: number;
    readonly mismatch_runs: number;
  };
};

export interface ByobStore {
  readonly backend: "neon" | "filesystem" | "memory";

  createRunner(input: {
    tenantId: string;
    label: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord>;

  listRunners(tenantId: string): Promise<readonly ByobRunnerRecord[]>;
  getRunner(tenantId: string, runnerId: string): Promise<ByobRunnerRecord | null>;
  findRunnerByTokenSha256(tokenSha256: string): Promise<ByobRunnerRecord | null>;

  rotateRunnerToken(input: {
    tenantId: string;
    runnerId: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord | null>;

  revokeRunner(tenantId: string, runnerId: string, now: Date): Promise<ByobRunnerRecord | null>;
  touchRunnerSeen(tenantId: string, runnerId: string, now: Date): Promise<void>;

  createJob(input: {
    tenantId: string;
    workloadId: string;
    targetRunnerId: string | null;
    maxAttempts: number;
    idempotencyKey: string;
    now: Date;
  }): Promise<ByobCreateJobResult>;

  getJob(tenantId: string, jobId: string): Promise<ByobJobRecord | null>;
  listResultsForJob(tenantId: string, jobId: string): Promise<readonly ByobResultRecord[]>;

  claimNextJob(input: {
    tenantId: string;
    runnerId: string;
    leaseTokenSha256: string;
    leaseTtlSeconds: number;
    now: Date;
  }): Promise<ByobClaimedLease | null>;

  getLease(tenantId: string, leaseId: string): Promise<ByobLeaseRecord | null>;

  heartbeatLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    extendSeconds: number;
    maxTotalSeconds: number;
    now: Date;
  }): Promise<ByobLeaseRecord | null>;

  recordSubmission(input: ByobSubmitInput): Promise<ByobSubmitStored>;

  abortLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    reason: ByobAbortReason;
    requeue: boolean;
    now: Date;
  }): Promise<{ lease: ByobLeaseRecord; job: ByobJobRecord } | null>;

  readOperatorSummary(now: Date): Promise<ByobOperatorSummary>;
}

function assertTenant(tenantId: string): void {
  if (!TENANT_ID_PATTERN.test(tenantId)) {
    throw new Error("Invalid tenant_id");
  }
}

type PersistedState = {
  runners: ByobRunnerRecord[];
  jobs: ByobJobRecord[];
  leases: ByobLeaseRecord[];
  results: ByobResultRecord[];
};

function emptyState(): PersistedState {
  return { runners: [], jobs: [], leases: [], results: [] };
}

function buildOperatorSummary(
  backend: "neon" | "filesystem" | "memory",
  runners: readonly ByobRunnerRecord[],
  results: readonly ByobResultRecord[],
  now: Date,
): ByobOperatorSummary {
  const tenantIds = new Set<string>();
  for (const r of runners) tenantIds.add(r.tenant_id);
  for (const res of results) tenantIds.add(res.tenant_id);

  const tenants: ByobOperatorTenantSummary[] = [];
  let activeTotal = 0;
  let quarantinedTotal = 0;
  let revokedTotal = 0;
  let verifiedTotal = 0;
  let failedTotal = 0;
  let mismatchTotal = 0;

  for (const tenantId of [...tenantIds].sort()) {
    const tRunners = runners
      .filter((r) => r.tenant_id === tenantId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.runner_id.localeCompare(b.runner_id));
    const tResults = results.filter((res) => res.tenant_id === tenantId);

    const active = tRunners.filter((r) => r.status === "ACTIVE").length;
    const quarantined = tRunners.filter((r) => r.status === "QUARANTINED").length;
    const revoked = tRunners.filter((r) => r.status === "REVOKED").length;
    const verified = tResults.filter((res) => res.outcome === "VERIFIED").length;
    const failed = tResults.filter((res) => res.outcome === "FAILED").length;
    const mismatch = tResults.filter((res) => res.failure_code === "BYOB_OUTPUT_MISMATCH").length;

    activeTotal += active;
    quarantinedTotal += quarantined;
    revokedTotal += revoked;
    verifiedTotal += verified;
    failedTotal += failed;
    mismatchTotal += mismatch;

    tenants.push({
      tenant_id: tenantId,
      active_runners: active,
      quarantined_runners: quarantined,
      revoked_runners: revoked,
      verified_runs: verified,
      failed_runs: failed,
      mismatch_runs: mismatch,
      runners: tRunners.map(toPublicRunnerView),
    });
  }

  return {
    backend,
    generated_at: now.toISOString(),
    tenants,
    totals: {
      active_runners: activeTotal,
      quarantined_runners: quarantinedTotal,
      revoked_runners: revokedTotal,
      verified_runs: verifiedTotal,
      failed_runs: failedTotal,
      mismatch_runs: mismatchTotal,
    },
  };
}

/** Shared state-machine implementation backing MemoryByobStore and FileByobStore. */
class StateBackedByobStore implements ByobStore {
  constructor(
    readonly backend: "memory" | "filesystem",
    private readonly loadState: () => PersistedState,
    private readonly saveState: (state: PersistedState) => void,
  ) {}

  private expireStaleLeases(state: PersistedState, tenantId: string, now: Date): void {
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    for (let i = 0; i < state.leases.length; i += 1) {
      const lease = state.leases[i];
      if (lease.tenant_id !== tenantId || lease.state !== "ACTIVE") continue;
      if (Date.parse(lease.expires_at) <= nowMs) {
        state.leases[i] = { ...lease, state: "EXPIRED", finalized_at: nowIso };
        const jIdx = state.jobs.findIndex((j) => j.tenant_id === tenantId && j.job_id === lease.job_id);
        if (jIdx >= 0 && state.jobs[jIdx].status === "LEASED") {
          const job = state.jobs[jIdx];
          if (job.attempt_count < job.max_attempts) {
            state.jobs[jIdx] = { ...job, status: "QUEUED" };
          } else {
            state.jobs[jIdx] = { ...job, status: "FAILED", finalized_at: nowIso };
          }
        }
      }
    }
  }

  async createRunner(input: {
    tenantId: string;
    label: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    const record: ByobRunnerRecord = {
      tenant_id: input.tenantId,
      runner_id: newByobId("br"),
      label: input.label,
      status: "ACTIVE",
      token_sha256: input.tokenSha256,
      token_prefix: input.tokenPrefix,
      mismatch_count: 0,
      created_at: input.now.toISOString(),
      rotated_at: null,
      revoked_at: null,
      last_seen_at: null,
    };
    state.runners.push(record);
    this.saveState(state);
    return record;
  }

  async listRunners(tenantId: string): Promise<readonly ByobRunnerRecord[]> {
    assertTenant(tenantId);
    const state = this.loadState();
    return state.runners
      .filter((r) => r.tenant_id === tenantId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.runner_id.localeCompare(b.runner_id));
  }

  async getRunner(tenantId: string, runnerId: string): Promise<ByobRunnerRecord | null> {
    assertTenant(tenantId);
    const state = this.loadState();
    return state.runners.find((r) => r.tenant_id === tenantId && r.runner_id === runnerId) ?? null;
  }

  async findRunnerByTokenSha256(tokenSha256: string): Promise<ByobRunnerRecord | null> {
    const state = this.loadState();
    return state.runners.find((r) => r.token_sha256 === tokenSha256) ?? null;
  }

  async rotateRunnerToken(input: {
    tenantId: string;
    runnerId: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord | null> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    const idx = state.runners.findIndex((r) => r.tenant_id === input.tenantId && r.runner_id === input.runnerId);
    if (idx < 0) return null;
    const existing = state.runners[idx];
    if (existing.status === "REVOKED") {
      throw new ByobConflictError("RUNNER_REVOKED", "Cannot rotate token for a revoked runner");
    }
    const updated: ByobRunnerRecord = {
      ...existing,
      status: "ACTIVE",
      mismatch_count: 0,
      token_sha256: input.tokenSha256,
      token_prefix: input.tokenPrefix,
      rotated_at: input.now.toISOString(),
    };
    state.runners[idx] = updated;
    this.saveState(state);
    return updated;
  }

  async revokeRunner(tenantId: string, runnerId: string, now: Date): Promise<ByobRunnerRecord | null> {
    assertTenant(tenantId);
    const state = this.loadState();
    const idx = state.runners.findIndex((r) => r.tenant_id === tenantId && r.runner_id === runnerId);
    if (idx < 0) return null;
    const existing = state.runners[idx];
    const nowIso = now.toISOString();
    const updated: ByobRunnerRecord = existing.status === "REVOKED"
      ? existing
      : { ...existing, status: "REVOKED", revoked_at: nowIso };
    state.runners[idx] = updated;

    // Revoke all active leases belonging to this runner and requeue/fail their jobs
    for (let i = 0; i < state.leases.length; i += 1) {
      const lease = state.leases[i];
      if (lease.tenant_id === tenantId && lease.runner_id === runnerId && lease.state === "ACTIVE") {
        state.leases[i] = { ...lease, state: "REVOKED", finalized_at: nowIso };
        const jIdx = state.jobs.findIndex((j) => j.tenant_id === tenantId && j.job_id === lease.job_id);
        if (jIdx >= 0 && state.jobs[jIdx].status === "LEASED") {
          const job = state.jobs[jIdx];
          if (job.target_runner_id === runnerId || job.attempt_count >= job.max_attempts) {
            state.jobs[jIdx] = { ...job, status: "FAILED", finalized_at: nowIso };
          } else {
            state.jobs[jIdx] = { ...job, status: "QUEUED" };
          }
        }
      }
    }

    this.saveState(state);
    return updated;
  }

  async touchRunnerSeen(tenantId: string, runnerId: string, now: Date): Promise<void> {
    assertTenant(tenantId);
    const state = this.loadState();
    const idx = state.runners.findIndex((r) => r.tenant_id === tenantId && r.runner_id === runnerId);
    if (idx < 0) return;
    state.runners[idx] = { ...state.runners[idx], last_seen_at: now.toISOString() };
    this.saveState(state);
  }

  async createJob(input: {
    tenantId: string;
    workloadId: string;
    targetRunnerId: string | null;
    maxAttempts: number;
    idempotencyKey: string;
    now: Date;
  }): Promise<ByobCreateJobResult> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    const existing = state.jobs.find(
      (j) => j.tenant_id === input.tenantId && j.idempotency_key === input.idempotencyKey,
    );
    if (existing) {
      return { job: existing, replayed: true };
    }
    const job: ByobJobRecord = {
      tenant_id: input.tenantId,
      job_id: newByobId("bj"),
      workload_id: input.workloadId,
      target_runner_id: input.targetRunnerId,
      status: "QUEUED",
      attempt_count: 0,
      max_attempts: input.maxAttempts,
      idempotency_key: input.idempotencyKey,
      created_at: input.now.toISOString(),
      finalized_at: null,
    };
    state.jobs.push(job);
    this.saveState(state);
    return { job, replayed: false };
  }

  async getJob(tenantId: string, jobId: string): Promise<ByobJobRecord | null> {
    assertTenant(tenantId);
    const state = this.loadState();
    return state.jobs.find((j) => j.tenant_id === tenantId && j.job_id === jobId) ?? null;
  }

  async listResultsForJob(tenantId: string, jobId: string): Promise<readonly ByobResultRecord[]> {
    assertTenant(tenantId);
    const state = this.loadState();
    return state.results
      .filter((r) => r.tenant_id === tenantId && r.job_id === jobId)
      .sort((a, b) => a.attempt_number - b.attempt_number);
  }

  async claimNextJob(input: {
    tenantId: string;
    runnerId: string;
    leaseTokenSha256: string;
    leaseTtlSeconds: number;
    now: Date;
  }): Promise<ByobClaimedLease | null> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    this.expireStaleLeases(state, input.tenantId, input.now);

    const rIdx = state.runners.findIndex((r) => r.tenant_id === input.tenantId && r.runner_id === input.runnerId);
    if (rIdx >= 0) {
      state.runners[rIdx] = { ...state.runners[rIdx], last_seen_at: input.now.toISOString() };
    }

    const candidates = state.jobs
      .map((job, idx) => ({ job, idx }))
      .filter(
        ({ job }) =>
          job.tenant_id === input.tenantId &&
          job.status === "QUEUED" &&
          (job.target_runner_id === null || job.target_runner_id === input.runnerId),
      )
      .sort((a, b) => a.job.created_at.localeCompare(b.job.created_at) || a.job.job_id.localeCompare(b.job.job_id));

    if (candidates.length === 0) {
      this.saveState(state);
      return null;
    }

    const chosen = candidates[0];
    const attemptNumber = chosen.job.attempt_count + 1;
    const leasedAtIso = input.now.toISOString();
    const expiresAtIso = new Date(input.now.getTime() + input.leaseTtlSeconds * 1000).toISOString();

    const updatedJob: ByobJobRecord = {
      ...chosen.job,
      status: "LEASED",
      attempt_count: attemptNumber,
    };
    state.jobs[chosen.idx] = updatedJob;

    const lease: ByobLeaseRecord = {
      tenant_id: input.tenantId,
      lease_id: newByobId("bl"),
      job_id: updatedJob.job_id,
      runner_id: input.runnerId,
      attempt_number: attemptNumber,
      lease_token_sha256: input.leaseTokenSha256,
      state: "ACTIVE",
      leased_at: leasedAtIso,
      heartbeat_at: leasedAtIso,
      expires_at: expiresAtIso,
      finalized_at: null,
    };
    state.leases.push(lease);
    this.saveState(state);
    return { lease, job: updatedJob };
  }

  async getLease(tenantId: string, leaseId: string): Promise<ByobLeaseRecord | null> {
    assertTenant(tenantId);
    const state = this.loadState();
    return state.leases.find((l) => l.tenant_id === tenantId && l.lease_id === leaseId) ?? null;
  }

  async heartbeatLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    extendSeconds: number;
    maxTotalSeconds: number;
    now: Date;
  }): Promise<ByobLeaseRecord | null> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    this.expireStaleLeases(state, input.tenantId, input.now);

    const idx = state.leases.findIndex(
      (l) => l.tenant_id === input.tenantId && l.lease_id === input.leaseId && l.runner_id === input.runnerId,
    );
    if (idx < 0) return null;
    const lease = state.leases[idx];
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_EXPIRED", `Lease is not active (state: ${lease.state})`);
    }

    const leasedAtMs = Date.parse(lease.leased_at);
    const maxExpiryMs = leasedAtMs + input.maxTotalSeconds * 1000;
    const requestedExpiryMs = input.now.getTime() + input.extendSeconds * 1000;
    const nextExpiryMs = Math.min(maxExpiryMs, requestedExpiryMs);
    if (nextExpiryMs <= input.now.getTime()) {
      state.leases[idx] = { ...lease, state: "EXPIRED", finalized_at: input.now.toISOString() };
      this.saveState(state);
      throw new ByobConflictError("LEASE_EXPIRED", "Lease reached maximum total duration");
    }

    const updated: ByobLeaseRecord = {
      ...lease,
      heartbeat_at: input.now.toISOString(),
      expires_at: new Date(nextExpiryMs).toISOString(),
    };
    state.leases[idx] = updated;

    const rIdx = state.runners.findIndex((r) => r.tenant_id === input.tenantId && r.runner_id === input.runnerId);
    if (rIdx >= 0) {
      state.runners[rIdx] = { ...state.runners[rIdx], last_seen_at: input.now.toISOString() };
    }

    this.saveState(state);
    return updated;
  }

  async recordSubmission(input: ByobSubmitInput): Promise<ByobSubmitStored> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    this.expireStaleLeases(state, input.tenantId, input.now);

    const lIdx = state.leases.findIndex(
      (l) => l.tenant_id === input.tenantId && l.lease_id === input.leaseId && l.runner_id === input.runnerId,
    );
    if (lIdx < 0) {
      throw new ByobConflictError("LEASE_NOT_FOUND", "Lease not found");
    }
    const lease = state.leases[lIdx];
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_NOT_ACTIVE", `Lease is already ${lease.state}`);
    }

    const jIdx = state.jobs.findIndex((j) => j.tenant_id === input.tenantId && j.job_id === lease.job_id);
    if (jIdx < 0) {
      throw new ByobConflictError("JOB_NOT_FOUND", "Job not found");
    }
    const rIdx = state.runners.findIndex((r) => r.tenant_id === input.tenantId && r.runner_id === input.runnerId);
    if (rIdx < 0) {
      throw new ByobConflictError("RUNNER_NOT_FOUND", "Runner not found");
    }

    const nowIso = input.now.toISOString();
    state.leases[lIdx] = { ...lease, state: "SUBMITTED", finalized_at: nowIso };

    const updatedJob: ByobJobRecord = {
      ...state.jobs[jIdx],
      status: input.outcome === "VERIFIED" ? "VERIFIED" : "FAILED",
      finalized_at: nowIso,
    };
    state.jobs[jIdx] = updatedJob;

    const currentRunner = state.runners[rIdx];
    let nextMismatchCount = currentRunner.mismatch_count;
    let nextStatus: ByobRunnerStatus = currentRunner.status;
    if (input.outcome === "VERIFIED") {
      nextMismatchCount = 0;
    } else if (input.failureCode === "BYOB_OUTPUT_MISMATCH" || input.failureCode === "BYOB_CERTIFICATE_FAILED") {
      nextMismatchCount += 1;
      if (nextMismatchCount >= BYOB_LIMITS.quarantineMismatchThreshold && nextStatus === "ACTIVE") {
        nextStatus = "QUARANTINED";
      }
    }
    const updatedRunner: ByobRunnerRecord = {
      ...currentRunner,
      mismatch_count: nextMismatchCount,
      status: nextStatus,
      last_seen_at: nowIso,
    };
    state.runners[rIdx] = updatedRunner;

    const resultRow: ByobResultRecord = {
      tenant_id: input.tenantId,
      job_id: lease.job_id,
      attempt_number: lease.attempt_number,
      runner_id: input.runnerId,
      lease_id: lease.lease_id,
      outcome: input.outcome,
      failure_code: input.failureCode,
      provenance_label: BYOB_PROVENANCE_LABEL,
      timing_kind: BYOB_TIMING_KIND,
      expected_output_sha256: input.expectedOutputSha256,
      submitted_output_sha256: input.submittedOutputSha256,
      customer_reported_execution_ms: input.customerReportedExecutionMs,
      customer_reported_cpu_ms: input.customerReportedCpuMs,
      server_recheck_ms: input.serverRecheckMs,
      result_json: input.resultJson,
      content_sha256: sha256Hex(input.resultJson),
      created_at: nowIso,
    };
    state.results.push(resultRow);
    this.saveState(state);

    return { result: resultRow, job: updatedJob, runner: updatedRunner };
  }

  async abortLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    reason: ByobAbortReason;
    requeue: boolean;
    now: Date;
  }): Promise<{ lease: ByobLeaseRecord; job: ByobJobRecord } | null> {
    assertTenant(input.tenantId);
    const state = this.loadState();
    this.expireStaleLeases(state, input.tenantId, input.now);

    const lIdx = state.leases.findIndex(
      (l) => l.tenant_id === input.tenantId && l.lease_id === input.leaseId && l.runner_id === input.runnerId,
    );
    if (lIdx < 0) return null;
    const lease = state.leases[lIdx];
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_NOT_ACTIVE", `Lease is already ${lease.state}`);
    }

    const nowIso = input.now.toISOString();
    const updatedLease: ByobLeaseRecord = { ...lease, state: "ABORTED", finalized_at: nowIso };
    state.leases[lIdx] = updatedLease;

    const jIdx = state.jobs.findIndex((j) => j.tenant_id === input.tenantId && j.job_id === lease.job_id);
    if (jIdx < 0) return null;
    const job = state.jobs[jIdx];
    const shouldRequeue = input.requeue && job.attempt_count < job.max_attempts;
    const updatedJob: ByobJobRecord = shouldRequeue
      ? { ...job, status: "QUEUED" }
      : { ...job, status: "FAILED", finalized_at: nowIso };
    state.jobs[jIdx] = updatedJob;

    const rIdx = state.runners.findIndex((r) => r.tenant_id === input.tenantId && r.runner_id === input.runnerId);
    if (rIdx >= 0) {
      state.runners[rIdx] = { ...state.runners[rIdx], last_seen_at: nowIso };
    }

    this.saveState(state);
    return { lease: updatedLease, job: updatedJob };
  }

  async readOperatorSummary(now: Date): Promise<ByobOperatorSummary> {
    const state = this.loadState();
    return buildOperatorSummary(this.backend, state.runners, state.results, now);
  }
}

export class MemoryByobStore extends StateBackedByobStore {
  private readonly mem: PersistedState = emptyState();

  constructor() {
    super(
      "memory",
      () => this.mem,
      () => {
        // already mutated in place
      },
    );
  }
}

export class FileByobStore extends StateBackedByobStore {
  constructor(filePath: string) {
    super(
      "filesystem",
      () => {
        if (!existsSync(filePath)) return emptyState();
        try {
          const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Partial<PersistedState>;
          return {
            runners: Array.isArray(parsed.runners) ? parsed.runners : [],
            jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
            leases: Array.isArray(parsed.leases) ? parsed.leases : [],
            results: Array.isArray(parsed.results) ? parsed.results : [],
          };
        } catch {
          throw new ByobStoreUnavailableError("BYOB filesystem state unreadable");
        }
      },
      (state) => {
        try {
          mkdirSync(dirname(filePath), { recursive: true });
          const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
          writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
          renameSync(tmp, filePath);
        } catch {
          throw new ByobStoreUnavailableError("BYOB filesystem state write failed");
        }
      },
    );
  }
}

function isoOrNull(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function isoRequired(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

type DbRow = Record<string, unknown>;

function mapRunnerRow(row: DbRow): ByobRunnerRecord {
  return {
    tenant_id: String(row.tenant_id),
    runner_id: String(row.runner_id),
    label: String(row.label),
    status: String(row.status) as ByobRunnerStatus,
    token_sha256: String(row.token_sha256),
    token_prefix: String(row.token_prefix),
    mismatch_count: Number(row.mismatch_count),
    created_at: isoRequired(row.created_at),
    rotated_at: isoOrNull(row.rotated_at),
    revoked_at: isoOrNull(row.revoked_at),
    last_seen_at: isoOrNull(row.last_seen_at),
  };
}

function mapJobRow(row: DbRow): ByobJobRecord {
  return {
    tenant_id: String(row.tenant_id),
    job_id: String(row.job_id),
    workload_id: String(row.workload_id),
    target_runner_id: row.target_runner_id ? String(row.target_runner_id) : null,
    status: String(row.status) as ByobJobRecord["status"],
    attempt_count: Number(row.attempt_count),
    max_attempts: Number(row.max_attempts),
    idempotency_key: String(row.idempotency_key),
    created_at: isoRequired(row.created_at),
    finalized_at: isoOrNull(row.finalized_at),
  };
}

function mapLeaseRow(row: DbRow): ByobLeaseRecord {
  return {
    tenant_id: String(row.tenant_id),
    lease_id: String(row.lease_id),
    job_id: String(row.job_id),
    runner_id: String(row.runner_id),
    attempt_number: Number(row.attempt_number),
    lease_token_sha256: String(row.lease_token_sha256),
    state: String(row.state) as ByobLeaseRecord["state"],
    leased_at: isoRequired(row.leased_at),
    heartbeat_at: isoRequired(row.heartbeat_at),
    expires_at: isoRequired(row.expires_at),
    finalized_at: isoOrNull(row.finalized_at),
  };
}

function mapResultRow(row: DbRow): ByobResultRecord {
  return {
    tenant_id: String(row.tenant_id),
    job_id: String(row.job_id),
    attempt_number: Number(row.attempt_number),
    runner_id: String(row.runner_id),
    lease_id: String(row.lease_id),
    outcome: String(row.outcome) as ByobResultOutcome,
    failure_code: row.failure_code ? (String(row.failure_code) as ByobFailureCode) : null,
    provenance_label: BYOB_PROVENANCE_LABEL,
    timing_kind: BYOB_TIMING_KIND,
    expected_output_sha256: String(row.expected_output_sha256),
    submitted_output_sha256: String(row.submitted_output_sha256),
    customer_reported_execution_ms: Number(row.customer_reported_execution_ms),
    customer_reported_cpu_ms: Number(row.customer_reported_cpu_ms),
    server_recheck_ms: Number(row.server_recheck_ms),
    result_json: String(row.result_json),
    content_sha256: String(row.content_sha256),
    created_at: isoRequired(row.created_at),
  };
}

export class NeonByobStore implements ByobStore {
  readonly backend = "neon" as const;

  constructor(private readonly pool: Pick<Pool, "query">) {}

  private async q(text: string, values: readonly (string | number | null)[] = []): Promise<{ rows: DbRow[]; rowCount: number | null }> {
    try {
      const res = await this.pool.query<DbRow>(text, [...values]);
      return { rows: res.rows, rowCount: res.rowCount };
    } catch {
      throw new ByobStoreUnavailableError("BYOB database storage unavailable (migration 010 may not be applied)");
    }
  }

  private async expireStaleLeases(tenantId: string, now: Date): Promise<void> {
    const nowIso = now.toISOString();
    const expired = await this.q(
      "UPDATE shiyan.customer_byob_leases SET state = 'EXPIRED', finalized_at = $2 WHERE tenant_id = $1 AND state = 'ACTIVE' AND expires_at <= $2 RETURNING job_id",
      [tenantId, nowIso],
    );
    for (const row of expired.rows) {
      const jobId = String(row.job_id);
      await this.q(
        "UPDATE shiyan.customer_byob_jobs SET status = CASE WHEN attempt_count < max_attempts THEN 'QUEUED' ELSE 'FAILED' END, finalized_at = CASE WHEN attempt_count < max_attempts THEN NULL ELSE $3 END WHERE tenant_id = $1 AND job_id = $2 AND status = 'LEASED'",
        [tenantId, jobId, nowIso],
      );
    }
  }

  async createRunner(input: {
    tenantId: string;
    label: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord> {
    assertTenant(input.tenantId);
    const runnerId = newByobId("br");
    const res = await this.q(
      "INSERT INTO shiyan.customer_byob_runners (tenant_id, runner_id, label, status, token_sha256, token_prefix, mismatch_count, created_at) VALUES ($1, $2, $3, 'ACTIVE', $4, $5, 0, $6) RETURNING *",
      [input.tenantId, runnerId, input.label, input.tokenSha256, input.tokenPrefix, input.now.toISOString()],
    );
    return mapRunnerRow(res.rows[0]);
  }

  async listRunners(tenantId: string): Promise<readonly ByobRunnerRecord[]> {
    assertTenant(tenantId);
    const res = await this.q(
      "SELECT * FROM shiyan.customer_byob_runners WHERE tenant_id = $1 ORDER BY created_at ASC, runner_id ASC",
      [tenantId],
    );
    return res.rows.map(mapRunnerRow);
  }

  async getRunner(tenantId: string, runnerId: string): Promise<ByobRunnerRecord | null> {
    assertTenant(tenantId);
    const res = await this.q(
      "SELECT * FROM shiyan.customer_byob_runners WHERE tenant_id = $1 AND runner_id = $2",
      [tenantId, runnerId],
    );
    return res.rows.length === 1 ? mapRunnerRow(res.rows[0]) : null;
  }

  async findRunnerByTokenSha256(tokenSha256: string): Promise<ByobRunnerRecord | null> {
    const res = await this.q("SELECT * FROM shiyan.customer_byob_runners WHERE token_sha256 = $1", [tokenSha256]);
    return res.rows.length === 1 ? mapRunnerRow(res.rows[0]) : null;
  }

  async rotateRunnerToken(input: {
    tenantId: string;
    runnerId: string;
    tokenSha256: string;
    tokenPrefix: string;
    now: Date;
  }): Promise<ByobRunnerRecord | null> {
    assertTenant(input.tenantId);
    const existing = await this.getRunner(input.tenantId, input.runnerId);
    if (!existing) return null;
    if (existing.status === "REVOKED") {
      throw new ByobConflictError("RUNNER_REVOKED", "Cannot rotate token for a revoked runner");
    }
    const res = await this.q(
      "UPDATE shiyan.customer_byob_runners SET status = 'ACTIVE', mismatch_count = 0, token_sha256 = $3, token_prefix = $4, rotated_at = $5 WHERE tenant_id = $1 AND runner_id = $2 RETURNING *",
      [input.tenantId, input.runnerId, input.tokenSha256, input.tokenPrefix, input.now.toISOString()],
    );
    return res.rows.length === 1 ? mapRunnerRow(res.rows[0]) : null;
  }

  async revokeRunner(tenantId: string, runnerId: string, now: Date): Promise<ByobRunnerRecord | null> {
    assertTenant(tenantId);
    const existing = await this.getRunner(tenantId, runnerId);
    if (!existing) return null;
    const nowIso = now.toISOString();
    const res = await this.q(
      "UPDATE shiyan.customer_byob_runners SET status = 'REVOKED', revoked_at = COALESCE(revoked_at, $3) WHERE tenant_id = $1 AND runner_id = $2 RETURNING *",
      [tenantId, runnerId, nowIso],
    );
    const revokedLeases = await this.q(
      "UPDATE shiyan.customer_byob_leases SET state = 'REVOKED', finalized_at = $3 WHERE tenant_id = $1 AND runner_id = $2 AND state = 'ACTIVE' RETURNING job_id",
      [tenantId, runnerId, nowIso],
    );
    for (const row of revokedLeases.rows) {
      await this.q(
        "UPDATE shiyan.customer_byob_jobs SET status = CASE WHEN target_runner_id = $3 OR attempt_count >= max_attempts THEN 'FAILED' ELSE 'QUEUED' END, finalized_at = CASE WHEN target_runner_id = $3 OR attempt_count >= max_attempts THEN $4 ELSE NULL END WHERE tenant_id = $1 AND job_id = $2 AND status = 'LEASED'",
        [tenantId, String(row.job_id), runnerId, nowIso],
      );
    }
    return res.rows.length === 1 ? mapRunnerRow(res.rows[0]) : existing;
  }

  async touchRunnerSeen(tenantId: string, runnerId: string, now: Date): Promise<void> {
    assertTenant(tenantId);
    await this.q(
      "UPDATE shiyan.customer_byob_runners SET last_seen_at = $3 WHERE tenant_id = $1 AND runner_id = $2",
      [tenantId, runnerId, now.toISOString()],
    );
  }

  async createJob(input: {
    tenantId: string;
    workloadId: string;
    targetRunnerId: string | null;
    maxAttempts: number;
    idempotencyKey: string;
    now: Date;
  }): Promise<ByobCreateJobResult> {
    assertTenant(input.tenantId);
    const existing = await this.q(
      "SELECT * FROM shiyan.customer_byob_jobs WHERE tenant_id = $1 AND idempotency_key = $2",
      [input.tenantId, input.idempotencyKey],
    );
    if (existing.rows.length === 1) {
      return { job: mapJobRow(existing.rows[0]), replayed: true };
    }
    const jobId = newByobId("bj");
    const inserted = await this.q(
      "INSERT INTO shiyan.customer_byob_jobs (tenant_id, job_id, workload_id, target_runner_id, status, attempt_count, max_attempts, idempotency_key, created_at) VALUES ($1, $2, $3, $4, 'QUEUED', 0, $5, $6, $7) ON CONFLICT (tenant_id, idempotency_key) DO NOTHING RETURNING *",
      [input.tenantId, jobId, input.workloadId, input.targetRunnerId, input.maxAttempts, input.idempotencyKey, input.now.toISOString()],
    );
    if (inserted.rows.length === 1) {
      return { job: mapJobRow(inserted.rows[0]), replayed: false };
    }
    const replay = await this.q(
      "SELECT * FROM shiyan.customer_byob_jobs WHERE tenant_id = $1 AND idempotency_key = $2",
      [input.tenantId, input.idempotencyKey],
    );
    return { job: mapJobRow(replay.rows[0]), replayed: true };
  }

  async getJob(tenantId: string, jobId: string): Promise<ByobJobRecord | null> {
    assertTenant(tenantId);
    const res = await this.q(
      "SELECT * FROM shiyan.customer_byob_jobs WHERE tenant_id = $1 AND job_id = $2",
      [tenantId, jobId],
    );
    return res.rows.length === 1 ? mapJobRow(res.rows[0]) : null;
  }

  async listResultsForJob(tenantId: string, jobId: string): Promise<readonly ByobResultRecord[]> {
    assertTenant(tenantId);
    const res = await this.q(
      "SELECT * FROM shiyan.customer_byob_results WHERE tenant_id = $1 AND job_id = $2 ORDER BY attempt_number ASC",
      [tenantId, jobId],
    );
    return res.rows.map(mapResultRow);
  }

  async claimNextJob(input: {
    tenantId: string;
    runnerId: string;
    leaseTokenSha256: string;
    leaseTtlSeconds: number;
    now: Date;
  }): Promise<ByobClaimedLease | null> {
    assertTenant(input.tenantId);
    await this.expireStaleLeases(input.tenantId, input.now);
    await this.touchRunnerSeen(input.tenantId, input.runnerId, input.now);

    const jobRes = await this.q(
      "UPDATE shiyan.customer_byob_jobs SET status = 'LEASED', attempt_count = attempt_count + 1 WHERE (tenant_id, job_id) IN (SELECT tenant_id, job_id FROM shiyan.customer_byob_jobs WHERE tenant_id = $1 AND status = 'QUEUED' AND (target_runner_id IS NULL OR target_runner_id = $2) ORDER BY created_at ASC, job_id ASC LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *",
      [input.tenantId, input.runnerId],
    );
    if (jobRes.rows.length !== 1) return null;
    const job = mapJobRow(jobRes.rows[0]);
    const leaseId = newByobId("bl");
    const leasedAtIso = input.now.toISOString();
    const expiresAtIso = new Date(input.now.getTime() + input.leaseTtlSeconds * 1000).toISOString();
    const leaseRes = await this.q(
      "INSERT INTO shiyan.customer_byob_leases (tenant_id, lease_id, job_id, runner_id, attempt_number, lease_token_sha256, state, leased_at, heartbeat_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, $7, $8) RETURNING *",
      [input.tenantId, leaseId, job.job_id, input.runnerId, job.attempt_count, input.leaseTokenSha256, leasedAtIso, expiresAtIso],
    );
    return { lease: mapLeaseRow(leaseRes.rows[0]), job };
  }

  async getLease(tenantId: string, leaseId: string): Promise<ByobLeaseRecord | null> {
    assertTenant(tenantId);
    const res = await this.q(
      "SELECT * FROM shiyan.customer_byob_leases WHERE tenant_id = $1 AND lease_id = $2",
      [tenantId, leaseId],
    );
    return res.rows.length === 1 ? mapLeaseRow(res.rows[0]) : null;
  }

  async heartbeatLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    extendSeconds: number;
    maxTotalSeconds: number;
    now: Date;
  }): Promise<ByobLeaseRecord | null> {
    assertTenant(input.tenantId);
    await this.expireStaleLeases(input.tenantId, input.now);
    const lease = await this.getLease(input.tenantId, input.leaseId);
    if (!lease || lease.runner_id !== input.runnerId) return null;
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_EXPIRED", `Lease is not active (state: ${lease.state})`);
    }
    const maxExpiryMs = Date.parse(lease.leased_at) + input.maxTotalSeconds * 1000;
    const nextExpiryMs = Math.min(maxExpiryMs, input.now.getTime() + input.extendSeconds * 1000);
    if (nextExpiryMs <= input.now.getTime()) {
      await this.q(
        "UPDATE shiyan.customer_byob_leases SET state = 'EXPIRED', finalized_at = $3 WHERE tenant_id = $1 AND lease_id = $2",
        [input.tenantId, input.leaseId, input.now.toISOString()],
      );
      throw new ByobConflictError("LEASE_EXPIRED", "Lease reached maximum total duration");
    }
    const res = await this.q(
      "UPDATE shiyan.customer_byob_leases SET heartbeat_at = $3, expires_at = $4 WHERE tenant_id = $1 AND lease_id = $2 AND state = 'ACTIVE' RETURNING *",
      [input.tenantId, input.leaseId, input.now.toISOString(), new Date(nextExpiryMs).toISOString()],
    );
    await this.touchRunnerSeen(input.tenantId, input.runnerId, input.now);
    return res.rows.length === 1 ? mapLeaseRow(res.rows[0]) : null;
  }

  async recordSubmission(input: ByobSubmitInput): Promise<ByobSubmitStored> {
    assertTenant(input.tenantId);
    await this.expireStaleLeases(input.tenantId, input.now);
    const lease = await this.getLease(input.tenantId, input.leaseId);
    if (!lease || lease.runner_id !== input.runnerId) {
      throw new ByobConflictError("LEASE_NOT_FOUND", "Lease not found");
    }
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_NOT_ACTIVE", `Lease is already ${lease.state}`);
    }
    const nowIso = input.now.toISOString();
    const updatedLease = await this.q(
      "UPDATE shiyan.customer_byob_leases SET state = 'SUBMITTED', finalized_at = $3 WHERE tenant_id = $1 AND lease_id = $2 AND state = 'ACTIVE' RETURNING *",
      [input.tenantId, input.leaseId, nowIso],
    );
    if (updatedLease.rows.length !== 1) {
      throw new ByobConflictError("LEASE_NOT_ACTIVE", "Lease state changed concurrently");
    }

    const jobStatus = input.outcome === "VERIFIED" ? "VERIFIED" : "FAILED";
    const jobRes = await this.q(
      "UPDATE shiyan.customer_byob_jobs SET status = $3, finalized_at = $4 WHERE tenant_id = $1 AND job_id = $2 RETURNING *",
      [input.tenantId, lease.job_id, jobStatus, nowIso],
    );

    const isMismatch =
      input.failureCode === "BYOB_OUTPUT_MISMATCH" || input.failureCode === "BYOB_CERTIFICATE_FAILED";
    const runnerRes = input.outcome === "VERIFIED"
      ? await this.q(
          "UPDATE shiyan.customer_byob_runners SET mismatch_count = 0, last_seen_at = $3 WHERE tenant_id = $1 AND runner_id = $2 RETURNING *",
          [input.tenantId, input.runnerId, nowIso],
        )
      : isMismatch
        ? await this.q(
            "UPDATE shiyan.customer_byob_runners SET mismatch_count = mismatch_count + 1, status = CASE WHEN mismatch_count + 1 >= $4 AND status = 'ACTIVE' THEN 'QUARANTINED' ELSE status END, last_seen_at = $3 WHERE tenant_id = $1 AND runner_id = $2 RETURNING *",
            [input.tenantId, input.runnerId, nowIso, BYOB_LIMITS.quarantineMismatchThreshold],
          )
        : await this.q(
            "UPDATE shiyan.customer_byob_runners SET last_seen_at = $3 WHERE tenant_id = $1 AND runner_id = $2 RETURNING *",
            [input.tenantId, input.runnerId, nowIso],
          );

    const contentSha256 = sha256Hex(input.resultJson);
    const resRow = await this.q(
      "INSERT INTO shiyan.customer_byob_results (tenant_id, job_id, attempt_number, runner_id, lease_id, outcome, failure_code, provenance_label, timing_kind, expected_output_sha256, submitted_output_sha256, customer_reported_execution_ms, customer_reported_cpu_ms, server_recheck_ms, result_json, content_sha256, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING *",
      [
        input.tenantId,
        lease.job_id,
        lease.attempt_number,
        input.runnerId,
        lease.lease_id,
        input.outcome,
        input.failureCode,
        BYOB_PROVENANCE_LABEL,
        BYOB_TIMING_KIND,
        input.expectedOutputSha256,
        input.submittedOutputSha256,
        input.customerReportedExecutionMs,
        input.customerReportedCpuMs,
        input.serverRecheckMs,
        input.resultJson,
        contentSha256,
        nowIso,
      ],
    );

    return {
      result: mapResultRow(resRow.rows[0]),
      job: mapJobRow(jobRes.rows[0]),
      runner: mapRunnerRow(runnerRes.rows[0]),
    };
  }

  async abortLease(input: {
    tenantId: string;
    leaseId: string;
    runnerId: string;
    reason: ByobAbortReason;
    requeue: boolean;
    now: Date;
  }): Promise<{ lease: ByobLeaseRecord; job: ByobJobRecord } | null> {
    assertTenant(input.tenantId);
    await this.expireStaleLeases(input.tenantId, input.now);
    const lease = await this.getLease(input.tenantId, input.leaseId);
    if (!lease || lease.runner_id !== input.runnerId) return null;
    if (lease.state !== "ACTIVE") {
      throw new ByobConflictError("LEASE_NOT_ACTIVE", `Lease is already ${lease.state}`);
    }
    const nowIso = input.now.toISOString();
    const lRes = await this.q(
      "UPDATE shiyan.customer_byob_leases SET state = 'ABORTED', finalized_at = $3 WHERE tenant_id = $1 AND lease_id = $2 AND state = 'ACTIVE' RETURNING *",
      [input.tenantId, input.leaseId, nowIso],
    );
    const jRes = input.requeue
      ? await this.q(
          "UPDATE shiyan.customer_byob_jobs SET status = CASE WHEN attempt_count < max_attempts THEN 'QUEUED' ELSE 'FAILED' END, finalized_at = CASE WHEN attempt_count < max_attempts THEN NULL ELSE $3 END WHERE tenant_id = $1 AND job_id = $2 RETURNING *",
          [input.tenantId, lease.job_id, nowIso],
        )
      : await this.q(
          "UPDATE shiyan.customer_byob_jobs SET status = 'FAILED', finalized_at = $3 WHERE tenant_id = $1 AND job_id = $2 RETURNING *",
          [input.tenantId, lease.job_id, nowIso],
        );
    await this.touchRunnerSeen(input.tenantId, input.runnerId, input.now);
    return { lease: mapLeaseRow(lRes.rows[0]), job: mapJobRow(jRes.rows[0]) };
  }

  async readOperatorSummary(now: Date): Promise<ByobOperatorSummary> {
    const [rRes, resRes] = await Promise.all([
      this.q("SELECT * FROM shiyan.customer_byob_runners ORDER BY tenant_id ASC, created_at ASC"),
      this.q("SELECT * FROM shiyan.customer_byob_results ORDER BY tenant_id ASC, created_at ASC"),
    ]);
    return buildOperatorSummary("neon", rRes.rows.map(mapRunnerRow), resRes.rows.map(mapResultRow), now);
  }
}

export type ByobStoreResolution =
  | { readonly ok: true; readonly store: ByobStore }
  | { readonly ok: false; readonly status: 503; readonly code: "STORE_UNAVAILABLE"; readonly error: string };

export function configuredByobStore(env: Env = process.env): ByobStoreResolution {
  const backend = resolveStorageBackend(env);
  if (backend.kind === "neon") {
    return { ok: true, store: new NeonByobStore(poolFor("storage", backend.database)) };
  }
  if (backend.kind === "filesystem") {
    const root = resolveExperienceStoreRoot(env);
    return { ok: true, store: new FileByobStore(join(root, "customer-byob", "state.json")) };
  }
  return {
    ok: false,
    status: 503,
    code: "STORE_UNAVAILABLE",
    error: "Durable BYOB storage is not configured: " + backend.reason,
  };
}
