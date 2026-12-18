/**
 * Customer Execution v1, Phase 9 — Bring Your Own Box (BYOB) CPU runner contract, limits, and types.
 *
 * Customer-hosted runners execute checked deterministic CPU workloads locally and submit exact Int32Array outputs for
 * synchronous server-side integer recheck. Verified BYOB runs carry the mandatory provenance label
 * "output verified, timing customer-reported", record 0 Shiyan-hosted metered CPU milliseconds, and never enter
 * Shiyan-hosted aethel.arm-select/2 cohorts or Phase 8 hosted CSV usage statements.
 */
import { SIZE_LIMITS } from "../aethel-v1/decision-engine";
import type { FamilyId, SortDistribution } from "../aethel-v1/workloads";

export const BYOB_CONTRACT_VERSION = "aethel.byob/1" as const;
export const BYOB_EXECUTION_ORIGIN = "byob-cpu" as const;
export const BYOB_TIMING_KIND = "customer-reported" as const;
export const BYOB_PROVENANCE_LABEL = "output verified, timing customer-reported" as const;
export const BYOB_OUTPUT_ENCODING = "int32le-base64" as const;

export const BYOB_RUNNER_ID_PATTERN = /^br-[0-9a-f]{32}$/;
export const BYOB_JOB_ID_PATTERN = /^bj-[0-9a-f]{32}$/;
export const BYOB_LEASE_ID_PATTERN = /^bl-[0-9a-f]{32}$/;
export const BYOB_IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
export const BYOB_SHA256_PATTERN = /^[0-9a-f]{64}$/;
export const BYOB_TOKEN_HEADER_PREFIX = "shiyan_byob_";

export type ByobRunnerStatus = "ACTIVE" | "QUARANTINED" | "REVOKED";
export type ByobJobStatus = "QUEUED" | "LEASED" | "VERIFIED" | "FAILED";
export type ByobLeaseState = "ACTIVE" | "SUBMITTED" | "EXPIRED" | "ABORTED" | "REVOKED";
export type ByobResultOutcome = "VERIFIED" | "FAILED";

export const BYOB_ABORT_REASONS = ["INPUT_MISMATCH", "LOCAL_OOM", "RUNNER_SHUTDOWN", "UNSUPPORTED_FAMILY"] as const;
export type ByobAbortReason = (typeof BYOB_ABORT_REASONS)[number];

export const BYOB_TRANSIENT_ABORT_REASONS: ReadonlySet<ByobAbortReason> = new Set([
  "RUNNER_SHUTDOWN",
  "LOCAL_OOM",
]);

export type ByobFailureCode =
  | "BYOB_OUTPUT_MISMATCH"
  | "BYOB_CERTIFICATE_FAILED"
  | "BYOB_INPUT_INTEGRITY_FAILED"
  | "LEASE_EXHAUSTED"
  | ByobAbortReason;

export const BYOB_LIMITS = Object.freeze({
  minLabelLength: 1,
  maxLabelLength: 120,
  defaultLeaseTtlSeconds: 60,
  minLeaseTtlSeconds: 30,
  maxLeaseTtlSeconds: 120,
  maxLeaseTotalSeconds: 300,
  defaultMaxAttempts: 3,
  minMaxAttempts: 1,
  maxMaxAttempts: 5,
  quarantineMismatchThreshold: 3,
  maxControlBodyBytes: 16 * 1024,
  maxSubmitHardBytes: 16 * 1024 * 1024,
  submitEnvelopeBytes: 4 * 1024,
  maxResultJsonBytes: 262_144,
  maxRunnerVersionLength: 80,
  rateLimits: Object.freeze({
    windowMs: 60_000,
    claimPerRunnerPerMin: 60,
    claimPerTenantPerMin: 300,
    heartbeatPerLeasePerMin: 12,
    runnersPerTenantPerMin: 10,
  }),
});

/** Synchronous server-side integer recheck bounds match the frozen checked-family SIZE_LIMITS. */
export const BYOB_RECHECK_SIZE_LIMITS: Readonly<Record<FamilyId, readonly [number, number]>> = SIZE_LIMITS;

export type ByobRunnerRecord = {
  readonly tenant_id: string;
  readonly runner_id: string;
  readonly label: string;
  readonly status: ByobRunnerStatus;
  readonly token_sha256: string;
  readonly token_prefix: string;
  readonly mismatch_count: number;
  readonly created_at: string;
  readonly rotated_at: string | null;
  readonly revoked_at: string | null;
  readonly last_seen_at: string | null;
};

/** Public runner view: never includes token_sha256 or raw token plaintext. */
export type ByobRunnerPublicView = {
  readonly runner_id: string;
  readonly label: string;
  readonly status: ByobRunnerStatus;
  readonly token_prefix: string;
  readonly mismatch_count: number;
  readonly created_at: string;
  readonly rotated_at: string | null;
  readonly revoked_at: string | null;
  readonly last_seen_at: string | null;
};

export type ByobJobRecord = {
  readonly tenant_id: string;
  readonly job_id: string;
  readonly workload_id: string;
  readonly target_runner_id: string | null;
  readonly status: ByobJobStatus;
  readonly attempt_count: number;
  readonly max_attempts: number;
  readonly idempotency_key: string;
  readonly created_at: string;
  readonly finalized_at: string | null;
};

export type ByobLeaseRecord = {
  readonly tenant_id: string;
  readonly lease_id: string;
  readonly job_id: string;
  readonly runner_id: string;
  readonly attempt_number: number;
  readonly lease_token_sha256: string;
  readonly state: ByobLeaseState;
  readonly leased_at: string;
  readonly heartbeat_at: string;
  readonly expires_at: string;
  readonly finalized_at: string | null;
};

export type ByobResultRecord = {
  readonly tenant_id: string;
  readonly job_id: string;
  readonly attempt_number: number;
  readonly runner_id: string;
  readonly lease_id: string;
  readonly outcome: ByobResultOutcome;
  readonly failure_code: ByobFailureCode | null;
  readonly provenance_label: typeof BYOB_PROVENANCE_LABEL;
  readonly timing_kind: typeof BYOB_TIMING_KIND;
  readonly expected_output_sha256: string;
  readonly submitted_output_sha256: string;
  readonly customer_reported_execution_ms: number;
  readonly customer_reported_cpu_ms: number;
  readonly server_recheck_ms: number;
  readonly result_json: string;
  readonly content_sha256: string;
  readonly created_at: string;
};

export type ByobClaimedWorkloadSpec = {
  readonly family: FamilyId;
  readonly size: number;
  readonly seed: number;
  readonly distribution?: SortDistribution;
  readonly input_sha256: string;
  readonly arm: string;
};

export type ByobSubmitResponse = {
  readonly job_id: string;
  readonly workload_id: string;
  readonly attempt_number: number;
  readonly outcome: ByobResultOutcome;
  readonly failure_code: ByobFailureCode | null;
  readonly execution_origin: typeof BYOB_EXECUTION_ORIGIN;
  readonly timing_kind: typeof BYOB_TIMING_KIND;
  readonly provenance_label: typeof BYOB_PROVENANCE_LABEL;
  readonly output_sha256: string;
  readonly expected_output_sha256: string;
  readonly customer_reported_execution_ms: number;
  readonly customer_reported_cpu_ms: number;
  readonly server_recheck_ms: number;
  readonly metered_cpu_ms: 0;
  readonly runner_status: ByobRunnerStatus;
};

export function toPublicRunnerView(runner: ByobRunnerRecord): ByobRunnerPublicView {
  return {
    runner_id: runner.runner_id,
    label: runner.label,
    status: runner.status,
    token_prefix: runner.token_prefix,
    mismatch_count: runner.mismatch_count,
    created_at: runner.created_at,
    rotated_at: runner.rotated_at,
    revoked_at: runner.revoked_at,
    last_seen_at: runner.last_seen_at,
  };
}
