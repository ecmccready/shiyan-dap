/**
 * Customer Execution v1, Phase 9 — BYOB runner service, rate limiting, replay protection, and workflow handlers.
 *
 * Strictly enforces tenant isolation, constant-time token verification, deterministic server-side integer recheck,
 * mandatory provenance labeling ("output verified, timing customer-reported"), and 0 Shiyan-hosted metered CPU ms.
 */
import { FAMILIES } from "../aethel-v1/workloads";
import { WORKLOAD_ID_PATTERN } from "../customer-execution/contract";
import type { WorkloadStore } from "../customer-execution/store";
import {
  BYOB_ABORT_REASONS,
  BYOB_CONTRACT_VERSION,
  BYOB_EXECUTION_ORIGIN,
  BYOB_IDEMPOTENCY_KEY_PATTERN,
  BYOB_JOB_ID_PATTERN,
  BYOB_LEASE_ID_PATTERN,
  BYOB_LIMITS,
  BYOB_OUTPUT_ENCODING,
  BYOB_PROVENANCE_LABEL,
  BYOB_RUNNER_ID_PATTERN,
  BYOB_SHA256_PATTERN,
  BYOB_TIMING_KIND,
  BYOB_TRANSIENT_ABORT_REASONS,
  toPublicRunnerView,
  type ByobAbortReason,
  type ByobClaimedWorkloadSpec,
  type ByobRunnerRecord,
  type ByobSubmitResponse,
} from "./contract";
import {
  decodeInt32LeBase64,
  expectedOutputLength,
  isWithinRecheckBudget,
  maxSubmitBodyBytesFor,
  recheckByobOutput,
} from "./recheck";
import { ByobConflictError, ByobStoreUnavailableError, type ByobStore } from "./store";
import {
  constantTimeSha256Match,
  generateLeaseToken,
  generateRunnerToken,
  sha256Hex,
} from "./tokens";

export type ByobOutcome = {
  readonly status: number;
  readonly body: Record<string, unknown> | null;
};

function err(status: number, code: string, error: string): ByobOutcome {
  return { status, body: { ok: false, code, error } };
}

/** Per-instance sliding-window rate limiter (fail-closed on burst). */
export class ByobRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  allow(key: string, maxRequests: number, windowMs: number, nowMs: number): boolean {
    const cutoff = nowMs - windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= maxRequests) {
      this.buckets.set(key, active);
      return false;
    }
    active.push(nowMs);
    this.buckets.set(key, active);
    return true;
  }

  reset(): void {
    this.buckets.clear();
  }
}

/** Per-instance replay cache scoped to (tenant_id, actor_id, target_id, action, idempotency_key). */
export class ByobReplayCache {
  private readonly entries = new Map<string, ByobOutcome>();

  keyOf(parts: readonly string[]): string {
    return parts.join("|");
  }

  get(key: string): ByobOutcome | undefined {
    return this.entries.get(key);
  }

  set(key: string, outcome: ByobOutcome): void {
    if (this.entries.size >= 5_000) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, outcome);
  }
}

export type ByobServiceDeps = {
  readonly byobStore: ByobStore;
  readonly workloadStoreForTenant: (tenantId: string) => WorkloadStore | null;
  readonly rateLimiter: ByobRateLimiter;
  readonly replayCache: ByobReplayCache;
  readonly now?: () => Date;
};

const defaultRateLimiter = new ByobRateLimiter();
const defaultReplayCache = new ByobReplayCache();

export function sharedByobRateLimiter(): ByobRateLimiter {
  return defaultRateLimiter;
}

export function sharedByobReplayCache(): ByobReplayCache {
  return defaultReplayCache;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateIdempotencyKey(raw: string | null, required: boolean): { ok: true; key: string | null } | { ok: false; outcome: ByobOutcome } {
  if (!raw || raw.trim() === "") {
    if (required) return { ok: false, outcome: err(400, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key header is required") };
    return { ok: true, key: null };
  }
  const trimmed = raw.trim();
  if (!BYOB_IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    return { ok: false, outcome: err(400, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must match /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/") };
  }
  return { ok: true, key: trimmed };
}

function isFiniteNonNegative(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0;
}

export async function authenticateRunnerToken(
  rawToken: string | null,
  byobStore: ByobStore,
): Promise<{ ok: true; runner: ByobRunnerRecord } | { ok: false; outcome: ByobOutcome }> {
  if (!rawToken) {
    return { ok: false, outcome: err(401, "UNAUTHENTICATED", "Missing or invalid runner bearer token") };
  }
  const presentedHash = sha256Hex(rawToken);
  let runner: ByobRunnerRecord | null;
  try {
    runner = await byobStore.findRunnerByTokenSha256(presentedHash);
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return { ok: false, outcome: err(503, "STORE_UNAVAILABLE", error.message) };
    }
    throw error;
  }
  if (!runner || !constantTimeSha256Match(presentedHash, runner.token_sha256)) {
    return { ok: false, outcome: err(401, "UNAUTHENTICATED", "Missing or invalid runner bearer token") };
  }
  if (runner.status === "REVOKED") {
    return { ok: false, outcome: err(401, "RUNNER_REVOKED", "Runner credential has been revoked") };
  }
  return { ok: true, runner };
}

export async function registerByobRunner(
  tenantId: string,
  body: unknown,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  const idem = validateIdempotencyKey(idempotencyKeyHeader, false);
  if (!idem.ok) return idem.outcome;

  if (
    !deps.rateLimiter.allow(
      `runners:${tenantId}`,
      BYOB_LIMITS.rateLimits.runnersPerTenantPerMin,
      BYOB_LIMITS.rateLimits.windowMs,
      now.getTime(),
    )
  ) {
    return err(429, "RATE_LIMITED", "Runner registration rate limit exceeded");
  }

  if (!isPlainObject(body)) {
    return err(400, "INVALID_BODY", "Request body must be a JSON object");
  }
  const rawLabel = typeof body.label === "string" ? body.label.trim() : "";
  if (rawLabel.length < BYOB_LIMITS.minLabelLength || rawLabel.length > BYOB_LIMITS.maxLabelLength) {
    return err(400, "INVALID_LABEL", "label must be between 1 and 120 characters");
  }

  if (idem.key) {
    const cacheKey = deps.replayCache.keyOf([tenantId, "tenant", "runners", "register", idem.key]);
    const cached = deps.replayCache.get(cacheKey);
    if (cached) return cached;
  }

  const generated = generateRunnerToken();
  try {
    const runner = await deps.byobStore.createRunner({
      tenantId,
      label: rawLabel,
      tokenSha256: generated.token_sha256,
      tokenPrefix: generated.token_prefix,
      now,
    });
    const outcome: ByobOutcome = {
      status: 201,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        runner: toPublicRunnerView(runner),
        runner_token: generated.token,
        token_notice: "Store this runner_token securely now; it is shown only once and only its SHA-256 hash is stored.",
      },
    };
    if (idem.key) {
      const cacheKey = deps.replayCache.keyOf([tenantId, "tenant", "runners", "register", idem.key]);
      deps.replayCache.set(cacheKey, outcome);
    }
    return outcome;
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function listByobRunners(tenantId: string, deps: ByobServiceDeps): Promise<ByobOutcome> {
  try {
    const runners = await deps.byobStore.listRunners(tenantId);
    return {
      status: 200,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        runners: runners.map(toPublicRunnerView),
      },
    };
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function rotateByobRunner(
  tenantId: string,
  runnerId: string,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (!BYOB_RUNNER_ID_PATTERN.test(runnerId)) {
    return err(404, "NOT_FOUND", "Runner not found");
  }
  const idem = validateIdempotencyKey(idempotencyKeyHeader, false);
  if (!idem.ok) return idem.outcome;

  if (
    !deps.rateLimiter.allow(
      `runners:${tenantId}`,
      BYOB_LIMITS.rateLimits.runnersPerTenantPerMin,
      BYOB_LIMITS.rateLimits.windowMs,
      now.getTime(),
    )
  ) {
    return err(429, "RATE_LIMITED", "Runner rotation rate limit exceeded");
  }

  if (idem.key) {
    const cacheKey = deps.replayCache.keyOf([tenantId, "tenant", runnerId, "rotate", idem.key]);
    const cached = deps.replayCache.get(cacheKey);
    if (cached) return cached;
  }

  const generated = generateRunnerToken();
  try {
    const updated = await deps.byobStore.rotateRunnerToken({
      tenantId,
      runnerId,
      tokenSha256: generated.token_sha256,
      tokenPrefix: generated.token_prefix,
      now,
    });
    if (!updated) {
      return err(404, "NOT_FOUND", "Runner not found");
    }
    const outcome: ByobOutcome = {
      status: 200,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        runner: toPublicRunnerView(updated),
        runner_token: generated.token,
        token_notice: "Prior runner token is invalidated immediately. Store this new runner_token now; it is shown only once.",
      },
    };
    if (idem.key) {
      const cacheKey = deps.replayCache.keyOf([tenantId, "tenant", runnerId, "rotate", idem.key]);
      deps.replayCache.set(cacheKey, outcome);
    }
    return outcome;
  } catch (error) {
    if (error instanceof ByobConflictError) {
      return err(409, error.code, error.message);
    }
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function revokeByobRunner(
  tenantId: string,
  runnerId: string,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (!BYOB_RUNNER_ID_PATTERN.test(runnerId)) {
    return err(404, "NOT_FOUND", "Runner not found");
  }
  try {
    const revoked = await deps.byobStore.revokeRunner(tenantId, runnerId, now);
    if (!revoked) {
      return err(404, "NOT_FOUND", "Runner not found");
    }
    return {
      status: 200,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        runner: toPublicRunnerView(revoked),
      },
    };
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function enqueueByobJob(
  tenantId: string,
  body: unknown,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  const idem = validateIdempotencyKey(idempotencyKeyHeader, true);
  if (!idem.ok) return idem.outcome;
  if (!isPlainObject(body)) {
    return err(400, "INVALID_BODY", "Request body must be a JSON object");
  }

  const workloadId = typeof body.workload_id === "string" ? body.workload_id.trim() : "";
  if (!WORKLOAD_ID_PATTERN.test(workloadId)) {
    return err(400, "INVALID_WORKLOAD_ID", "workload_id must match /^wl-[0-9a-f]{32}$/");
  }

  let targetRunnerId: string | null = null;
  if (body.target_runner_id !== undefined && body.target_runner_id !== null) {
    if (typeof body.target_runner_id !== "string" || !BYOB_RUNNER_ID_PATTERN.test(body.target_runner_id.trim())) {
      return err(400, "INVALID_RUNNER_ID", "target_runner_id must match /^br-[0-9a-f]{32}$/");
    }
    targetRunnerId = body.target_runner_id.trim();
  }

  let maxAttempts: number = BYOB_LIMITS.defaultMaxAttempts;
  if (body.max_attempts !== undefined) {
    if (
      typeof body.max_attempts !== "number" ||
      !Number.isInteger(body.max_attempts) ||
      body.max_attempts < BYOB_LIMITS.minMaxAttempts ||
      body.max_attempts > BYOB_LIMITS.maxMaxAttempts
    ) {
      return err(400, "INVALID_MAX_ATTEMPTS", "max_attempts must be an integer between 1 and 5");
    }
    maxAttempts = body.max_attempts;
  }

  const workloadStore = deps.workloadStoreForTenant(tenantId);
  if (!workloadStore) {
    return err(503, "STORE_UNAVAILABLE", "Workload storage is not configured");
  }

  try {
    const storedWorkload = await workloadStore.get(workloadId);
    if (!storedWorkload) {
      return err(404, "WORKLOAD_NOT_FOUND", "Workload not found for this tenant");
    }

    if (!isWithinRecheckBudget(storedWorkload.record.workload.family, storedWorkload.record.workload.size)) {
      return err(422, "RECHECK_BUDGET_EXCEEDED", "Workload size exceeds deterministic server-recheck bounds");
    }

    if (targetRunnerId !== null) {
      const target = await deps.byobStore.getRunner(tenantId, targetRunnerId);
      if (!target) {
        return err(404, "RUNNER_NOT_FOUND", "target_runner_id not found for this tenant");
      }
      if (target.status === "REVOKED") {
        return err(409, "RUNNER_REVOKED", "Cannot target a revoked runner");
      }
    }

    const created = await deps.byobStore.createJob({
      tenantId,
      workloadId,
      targetRunnerId,
      maxAttempts,
      idempotencyKey: idem.key!,
      now,
    });

    return {
      status: created.replayed ? 200 : 201,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        replayed: created.replayed,
        execution_origin: BYOB_EXECUTION_ORIGIN,
        timing_kind: BYOB_TIMING_KIND,
        provenance_label: BYOB_PROVENANCE_LABEL,
        metered_cpu_ms: 0,
        job: created.job,
      },
    };
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function inspectByobJob(
  tenantId: string,
  jobId: string,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  if (!BYOB_JOB_ID_PATTERN.test(jobId)) {
    return err(404, "NOT_FOUND", "Job not found");
  }
  try {
    const job = await deps.byobStore.getJob(tenantId, jobId);
    if (!job) {
      return err(404, "NOT_FOUND", "Job not found");
    }
    const results = await deps.byobStore.listResultsForJob(tenantId, jobId);
    return {
      status: 200,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        execution_origin: BYOB_EXECUTION_ORIGIN,
        timing_kind: BYOB_TIMING_KIND,
        provenance_label: BYOB_PROVENANCE_LABEL,
        metered_cpu_ms: 0,
        job,
        results: results.map((r) => ({
          attempt_number: r.attempt_number,
          runner_id: r.runner_id,
          lease_id: r.lease_id,
          outcome: r.outcome,
          failure_code: r.failure_code,
          provenance_label: r.provenance_label,
          timing_kind: r.timing_kind,
          expected_output_sha256: r.expected_output_sha256,
          submitted_output_sha256: r.submitted_output_sha256,
          customer_reported_execution_ms: r.customer_reported_execution_ms,
          customer_reported_cpu_ms: r.customer_reported_cpu_ms,
          server_recheck_ms: r.server_recheck_ms,
          metered_cpu_ms: 0,
          content_sha256: r.content_sha256,
          created_at: r.created_at,
        })),
      },
    };
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function claimByobLease(
  runner: ByobRunnerRecord,
  body: unknown,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (runner.status === "QUARANTINED") {
    return err(403, "RUNNER_QUARANTINED", "Runner is quarantined after repeated output mismatches; rotate token to re-enable");
  }
  if (runner.status === "REVOKED") {
    return err(401, "RUNNER_REVOKED", "Runner credential has been revoked");
  }

  const idem = validateIdempotencyKey(idempotencyKeyHeader, false);
  if (!idem.ok) return idem.outcome;

  if (
    !deps.rateLimiter.allow(
      `claim:runner:${runner.tenant_id}:${runner.runner_id}`,
      BYOB_LIMITS.rateLimits.claimPerRunnerPerMin,
      BYOB_LIMITS.rateLimits.windowMs,
      now.getTime(),
    ) ||
    !deps.rateLimiter.allow(
      `claim:tenant:${runner.tenant_id}`,
      BYOB_LIMITS.rateLimits.claimPerTenantPerMin,
      BYOB_LIMITS.rateLimits.windowMs,
      now.getTime(),
    )
  ) {
    return err(429, "RATE_LIMITED", "Lease claim rate limit exceeded");
  }

  let leaseTtlSeconds: number = BYOB_LIMITS.defaultLeaseTtlSeconds;
  if (body !== null && body !== undefined) {
    if (!isPlainObject(body)) {
      return err(400, "INVALID_BODY", "Request body must be a JSON object");
    }
    if (body.lease_ttl_seconds !== undefined) {
      if (
        typeof body.lease_ttl_seconds !== "number" ||
        !Number.isInteger(body.lease_ttl_seconds) ||
        body.lease_ttl_seconds < BYOB_LIMITS.minLeaseTtlSeconds ||
        body.lease_ttl_seconds > BYOB_LIMITS.maxLeaseTtlSeconds
      ) {
        return err(400, "INVALID_LEASE_TTL", "lease_ttl_seconds must be an integer between 30 and 120");
      }
      leaseTtlSeconds = body.lease_ttl_seconds;
    }
  }

  if (idem.key) {
    const cacheKey = deps.replayCache.keyOf([runner.tenant_id, runner.runner_id, "claim", "claim", idem.key]);
    const cached = deps.replayCache.get(cacheKey);
    if (cached) return cached;
  }

  const workloadStore = deps.workloadStoreForTenant(runner.tenant_id);
  if (!workloadStore) {
    return err(503, "STORE_UNAVAILABLE", "Workload storage is not configured");
  }

  const generatedLease = generateLeaseToken();
  try {
    const claimed = await deps.byobStore.claimNextJob({
      tenantId: runner.tenant_id,
      runnerId: runner.runner_id,
      leaseTokenSha256: generatedLease.lease_token_sha256,
      leaseTtlSeconds,
      now,
    });
    if (!claimed) {
      return { status: 204, body: null };
    }

    const storedWorkload = await workloadStore.get(claimed.job.workload_id);
    if (!storedWorkload) {
      return err(503, "WORKLOAD_UNAVAILABLE", "Claimed workload record is unavailable");
    }

    const familySpec = FAMILIES[storedWorkload.record.workload.family];
    const workloadPayload: ByobClaimedWorkloadSpec = {
      family: storedWorkload.record.workload.family,
      size: storedWorkload.record.workload.size,
      seed: storedWorkload.record.workload.seed,
      ...(storedWorkload.record.workload.distribution ? { distribution: storedWorkload.record.workload.distribution } : {}),
      input_sha256: storedWorkload.record.evidence.input_sha256,
      arm: familySpec.baselineArm,
    };

    const outcome: ByobOutcome = {
      status: 200,
      body: {
        ok: true,
        contract: BYOB_CONTRACT_VERSION,
        lease_id: claimed.lease.lease_id,
        job_id: claimed.job.job_id,
        workload_id: claimed.job.workload_id,
        attempt_number: claimed.lease.attempt_number,
        lease_token: generatedLease.lease_token,
        expires_at: claimed.lease.expires_at,
        workload: workloadPayload,
      },
    };
    if (idem.key) {
      const cacheKey = deps.replayCache.keyOf([runner.tenant_id, runner.runner_id, "claim", "claim", idem.key]);
      deps.replayCache.set(cacheKey, outcome);
    }
    return outcome;
  } catch (error) {
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function heartbeatByobLease(
  runner: ByobRunnerRecord,
  leaseId: string,
  body: unknown,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (!BYOB_LEASE_ID_PATTERN.test(leaseId)) {
    return err(404, "NOT_FOUND", "Lease not found");
  }
  if (!isPlainObject(body) || typeof body.lease_token !== "string" || body.lease_token.length === 0) {
    return err(400, "INVALID_LEASE_TOKEN", "lease_token is required");
  }

  if (
    !deps.rateLimiter.allow(
      `heartbeat:${runner.tenant_id}:${leaseId}`,
      BYOB_LIMITS.rateLimits.heartbeatPerLeasePerMin,
      BYOB_LIMITS.rateLimits.windowMs,
      now.getTime(),
    )
  ) {
    return err(429, "RATE_LIMITED", "Lease heartbeat rate limit exceeded");
  }

  try {
    const existing = await deps.byobStore.getLease(runner.tenant_id, leaseId);
    if (!existing || existing.runner_id !== runner.runner_id) {
      return err(404, "NOT_FOUND", "Lease not found");
    }
    if (!constantTimeSha256Match(sha256Hex(body.lease_token), existing.lease_token_sha256)) {
      return err(401, "INVALID_LEASE_TOKEN", "Invalid lease_token");
    }
    const updated = await deps.byobStore.heartbeatLease({
      tenantId: runner.tenant_id,
      leaseId,
      runnerId: runner.runner_id,
      extendSeconds: BYOB_LIMITS.defaultLeaseTtlSeconds,
      maxTotalSeconds: BYOB_LIMITS.maxLeaseTotalSeconds,
      now,
    });
    if (!updated) {
      return err(404, "NOT_FOUND", "Lease not found");
    }
    return {
      status: 200,
      body: {
        ok: true,
        lease_id: updated.lease_id,
        job_id: updated.job_id,
        heartbeat_at: updated.heartbeat_at,
        expires_at: updated.expires_at,
      },
    };
  } catch (error) {
    if (error instanceof ByobConflictError) {
      return err(409, error.code, error.message);
    }
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function submitByobLease(
  runner: ByobRunnerRecord,
  leaseId: string,
  body: unknown,
  rawBodyByteLength: number,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (!BYOB_LEASE_ID_PATTERN.test(leaseId)) {
    return err(404, "NOT_FOUND", "Lease not found");
  }
  const idem = validateIdempotencyKey(idempotencyKeyHeader, true);
  if (!idem.ok) return idem.outcome;

  const cacheKey = deps.replayCache.keyOf([runner.tenant_id, runner.runner_id, leaseId, "submit", idem.key!]);
  const cached = deps.replayCache.get(cacheKey);
  if (cached) return cached;

  if (!isPlainObject(body)) {
    return err(400, "INVALID_BODY", "Request body must be a JSON object");
  }
  if (typeof body.lease_token !== "string" || body.lease_token.length === 0) {
    return err(400, "INVALID_LEASE_TOKEN", "lease_token is required");
  }
  if (body.output_encoding !== BYOB_OUTPUT_ENCODING) {
    return err(400, "INVALID_OUTPUT_ENCODING", `output_encoding must be "${BYOB_OUTPUT_ENCODING}"`);
  }
  if (typeof body.output_base64 !== "string" || body.output_base64.length === 0) {
    return err(400, "INVALID_OUTPUT_BASE64", "output_base64 is required");
  }
  if (typeof body.output_length !== "number" || !Number.isInteger(body.output_length) || body.output_length <= 0) {
    return err(400, "INVALID_OUTPUT_LENGTH", "output_length must be a positive integer");
  }
  if (typeof body.output_sha256 !== "string" || !BYOB_SHA256_PATTERN.test(body.output_sha256)) {
    return err(400, "INVALID_OUTPUT_SHA256", "output_sha256 must be a 64-char lowercase hex SHA-256");
  }
  if (!isFiniteNonNegative(body.customer_reported_execution_ms) || !isFiniteNonNegative(body.customer_reported_cpu_ms)) {
    return err(400, "INVALID_TIMING", "customer_reported_execution_ms and customer_reported_cpu_ms must be finite non-negative numbers");
  }
  const runnerVersion = typeof body.runner_version === "string" ? body.runner_version.trim() : "unknown";
  if (runnerVersion.length === 0 || runnerVersion.length > BYOB_LIMITS.maxRunnerVersionLength) {
    return err(400, "INVALID_RUNNER_VERSION", "runner_version must be 1..80 characters");
  }

  const workloadStore = deps.workloadStoreForTenant(runner.tenant_id);
  if (!workloadStore) {
    return err(503, "STORE_UNAVAILABLE", "Workload storage is not configured");
  }

  try {
    const lease = await deps.byobStore.getLease(runner.tenant_id, leaseId);
    if (!lease || lease.runner_id !== runner.runner_id) {
      return err(404, "NOT_FOUND", "Lease not found");
    }
    if (!constantTimeSha256Match(sha256Hex(body.lease_token), lease.lease_token_sha256)) {
      return err(401, "INVALID_LEASE_TOKEN", "Invalid lease_token");
    }
    if (lease.state !== "ACTIVE") {
      return err(409, "LEASE_NOT_ACTIVE", `Lease is not active (state: ${lease.state})`);
    }

    const job = await deps.byobStore.getJob(runner.tenant_id, lease.job_id);
    if (!job) {
      return err(404, "JOB_NOT_FOUND", "Job not found");
    }
    const storedWorkload = await workloadStore.get(job.workload_id);
    if (!storedWorkload) {
      return err(503, "WORKLOAD_UNAVAILABLE", "Workload record unavailable");
    }

    const familyMaxBytes = maxSubmitBodyBytesFor(storedWorkload.record.workload.family, storedWorkload.record.workload.size);
    if (rawBodyByteLength > familyMaxBytes) {
      return err(413, "PAYLOAD_TOO_LARGE", `Submit body exceeds family payload cap (${familyMaxBytes} bytes)`);
    }

    const expectedLen = expectedOutputLength(storedWorkload.record.workload.family, storedWorkload.record.workload.size);
    if (body.output_length !== expectedLen) {
      return err(400, "INVALID_OUTPUT_LENGTH", `output_length ${body.output_length} does not match expected ${expectedLen}`);
    }

    const decoded = decodeInt32LeBase64(body.output_base64, expectedLen);
    if (!decoded.ok) {
      return err(400, "INVALID_OUTPUT_BASE64", decoded.error);
    }
    if (decoded.outputSha256 !== body.output_sha256) {
      return err(400, "OUTPUT_HASH_SELF_MISMATCH", "output_sha256 does not match decoded output_base64 bytes");
    }

    const recheck = recheckByobOutput(storedWorkload.record, decoded.output, decoded.outputSha256);

    const responsePayload: ByobSubmitResponse = {
      job_id: job.job_id,
      workload_id: job.workload_id,
      attempt_number: lease.attempt_number,
      outcome: recheck.outcome,
      failure_code: recheck.failure_code,
      execution_origin: BYOB_EXECUTION_ORIGIN,
      timing_kind: BYOB_TIMING_KIND,
      provenance_label: BYOB_PROVENANCE_LABEL,
      output_sha256: recheck.submitted_output_sha256,
      expected_output_sha256: recheck.expected_output_sha256,
      customer_reported_execution_ms: body.customer_reported_execution_ms,
      customer_reported_cpu_ms: body.customer_reported_cpu_ms,
      server_recheck_ms: recheck.server_recheck_ms,
      metered_cpu_ms: 0,
      runner_status: runner.status,
    };

    const resultJson = JSON.stringify({
      contract: BYOB_CONTRACT_VERSION,
      runner_version: runnerVersion,
      workload_record_sha256: storedWorkload.record_sha256,
      family: storedWorkload.record.workload.family,
      size: storedWorkload.record.workload.size,
      ...responsePayload,
    });

    const stored = await deps.byobStore.recordSubmission({
      tenantId: runner.tenant_id,
      leaseId,
      runnerId: runner.runner_id,
      outcome: recheck.outcome,
      failureCode: recheck.failure_code,
      expectedOutputSha256: recheck.expected_output_sha256,
      submittedOutputSha256: recheck.submitted_output_sha256,
      customerReportedExecutionMs: body.customer_reported_execution_ms,
      customerReportedCpuMs: body.customer_reported_cpu_ms,
      serverRecheckMs: recheck.server_recheck_ms,
      resultJson,
      now,
    });

    const finalBody: ByobSubmitResponse & { readonly ok: true } = {
      ok: true,
      ...responsePayload,
      runner_status: stored.runner.status,
    };
    const outcome: ByobOutcome = { status: 200, body: finalBody };
    deps.replayCache.set(cacheKey, outcome);
    return outcome;
  } catch (error) {
    if (error instanceof ByobConflictError) {
      return err(409, error.code, error.message);
    }
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}

export async function abortByobLease(
  runner: ByobRunnerRecord,
  leaseId: string,
  body: unknown,
  idempotencyKeyHeader: string | null,
  deps: ByobServiceDeps,
): Promise<ByobOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  if (!BYOB_LEASE_ID_PATTERN.test(leaseId)) {
    return err(404, "NOT_FOUND", "Lease not found");
  }
  const idem = validateIdempotencyKey(idempotencyKeyHeader, true);
  if (!idem.ok) return idem.outcome;

  const cacheKey = deps.replayCache.keyOf([runner.tenant_id, runner.runner_id, leaseId, "abort", idem.key!]);
  const cached = deps.replayCache.get(cacheKey);
  if (cached) return cached;

  if (!isPlainObject(body)) {
    return err(400, "INVALID_BODY", "Request body must be a JSON object");
  }
  if (typeof body.lease_token !== "string" || body.lease_token.length === 0) {
    return err(400, "INVALID_LEASE_TOKEN", "lease_token is required");
  }
  const reason = body.reason;
  if (typeof reason !== "string" || !(BYOB_ABORT_REASONS as readonly string[]).includes(reason)) {
    return err(400, "INVALID_ABORT_REASON", "reason must be INPUT_MISMATCH, LOCAL_OOM, RUNNER_SHUTDOWN, or UNSUPPORTED_FAMILY");
  }
  const typedReason = reason as ByobAbortReason;

  try {
    const existing = await deps.byobStore.getLease(runner.tenant_id, leaseId);
    if (!existing || existing.runner_id !== runner.runner_id) {
      return err(404, "NOT_FOUND", "Lease not found");
    }
    if (!constantTimeSha256Match(sha256Hex(body.lease_token), existing.lease_token_sha256)) {
      return err(401, "INVALID_LEASE_TOKEN", "Invalid lease_token");
    }

    const requeue = BYOB_TRANSIENT_ABORT_REASONS.has(typedReason);
    const aborted = await deps.byobStore.abortLease({
      tenantId: runner.tenant_id,
      leaseId,
      runnerId: runner.runner_id,
      reason: typedReason,
      requeue,
      now,
    });
    if (!aborted) {
      return err(404, "NOT_FOUND", "Lease not found");
    }

    const outcome: ByobOutcome = {
      status: 200,
      body: {
        ok: true,
        lease_id: aborted.lease.lease_id,
        job_id: aborted.job.job_id,
        lease_state: aborted.lease.state,
        job_status: aborted.job.status,
        reason: typedReason,
        requeued: aborted.job.status === "QUEUED",
      },
    };
    deps.replayCache.set(cacheKey, outcome);
    return outcome;
  } catch (error) {
    if (error instanceof ByobConflictError) {
      return err(409, error.code, error.message);
    }
    if (error instanceof ByobStoreUnavailableError) {
      return err(503, "STORE_UNAVAILABLE", error.message);
    }
    throw error;
  }
}
