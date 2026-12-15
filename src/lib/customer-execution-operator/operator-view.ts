/**
 * Customer Execution v1, Phase 7 — operator view model (pure, read-only, client-safe).
 *
 * Turns the existing per-workload read results (getWorkload + attachExecution, exactly what the authenticated
 * GET /api/v1/workloads/{id} serves) into rows, per-tenant summaries and overall totals for the operator page at
 * /ops/customer-execution. No I/O, no writes, no billing. Costs are measured, at the configured rate (display only).
 */
import { costUsd, formatUsd, NO_RATE_CONFIGURED } from "../customer-execution/cost";
import type { WorkloadWithExecutionBody } from "../customer-execution/execute";
import type { WorkloadRecord } from "../customer-execution/record";
import type { WorkloadOutcome } from "../customer-execution/service";

export const OPERATOR_ROUTE = "/ops/customer-execution" as const;
export const OPERATOR_PANEL_ID = "operator-customer-workloads" as const;
/** Same value as EXECUTION_LIMITS.maxRunsPerWorkload (asserted by the Phase 7 check; kept literal so the client bundle stays free of server modules). */
export const OPERATOR_RUN_CAP = 50;
/** A workload with this many runs left, or fewer, is flagged "near cap". */
export const NEAR_CAP_REMAINING = 10;
/** Per-tenant display bound (newest first); the summary says when a tenant has more. */
export const OPERATOR_MAX_WORKLOADS_PER_TENANT = 200;
export const OPERATOR_LOCKED_MESSAGE = "Locked: operator credential not accepted." as const;
export const OPERATOR_RATE_LIMITED_MESSAGE = "Locked: too many attempts from this address; try again later." as const;
export const OPERATOR_READ_FAILED_MESSAGE = "Unlocked, but the workload read failed; nothing is shown. Try again." as const;
export const OPERATOR_READ_ONLY_NOTE =
  "Read-only operator view: no writes, no billing, no payment or invoice. Not linked from customer navigation. Costs are measured, at the configured rate." as const;

export type CapState = "ok" | "near cap" | "at cap";
export type ChainState = "verified" | "no runs" | "integrity failed" | "execution unavailable" | "read failed";
export type BestArmState = "provisional" | "settled" | "none" | "not recorded";

export type OperatorWorkloadRow = {
  readonly workloadId: string;
  readonly family: string;
  readonly size: number;
  readonly distribution: string | null;
  readonly submittedAt: string;
  readonly runCount: number | null;
  readonly verifiedRuns: number | null;
  readonly cap: number;
  readonly remaining: number | null;
  readonly capState: CapState | "unknown";
  readonly chain: ChainState;
  readonly chainLength: number | null;
  readonly bestArm: string | null;
  readonly bestArmStatus: BestArmState;
  readonly meteredCpuMs: number | null;
  readonly costUsd: number | null;
};

export type OperatorTotals = {
  readonly workloads: number;
  readonly runs: number;
  readonly verifiedRuns: number;
  readonly meteredCpuMs: number;
  readonly costUsd: number | null;
  readonly nearCap: number;
  readonly atCap: number;
  readonly chainProblems: number;
};

export type OperatorTenantView = {
  readonly tenant: string;
  readonly storage: "ok" | "unavailable";
  readonly rows: readonly OperatorWorkloadRow[];
  readonly totalWorkloads: number;
  readonly truncated: boolean;
  readonly totals: OperatorTotals;
};

export type OperatorRate = { readonly configured: boolean; readonly usdPerCpuSecond: number | null; readonly label: string };

export type OperatorView = {
  readonly generatedAt: string;
  readonly tenantAuthConfigured: boolean;
  readonly rate: OperatorRate;
  readonly tenants: readonly OperatorTenantView[];
  readonly totals: OperatorTotals;
};

export type OperatorResult =
  | { readonly ok: true; readonly view: OperatorView }
  | { readonly ok: false; readonly reason: "locked" | "rate-limited" | "read-failed"; readonly message: string };

export function capStateOf(runCount: number, cap: number = OPERATOR_RUN_CAP): { readonly remaining: number; readonly capState: CapState } {
  const remaining = Math.max(0, cap - Math.max(0, Math.floor(runCount)));
  return { remaining, capState: remaining === 0 ? "at cap" : remaining <= NEAR_CAP_REMAINING ? "near cap" : "ok" };
}

export function operatorRateOf(usdPerCpuSecond: number | null): OperatorRate {
  const configured = usdPerCpuSecond !== null && Number.isFinite(usdPerCpuSecond) && usdPerCpuSecond > 0;
  return configured
    ? { configured, usdPerCpuSecond, label: formatUsd(usdPerCpuSecond) + " per CPU-second (measured, at the configured rate)" }
    : { configured: false, usdPerCpuSecond: null, label: NO_RATE_CONFIGURED };
}

/** One row from the stored record and the existing read outcome for it. Never copies key material, hashes or env text. */
export function workloadRowOf(record: WorkloadRecord, outcome: WorkloadOutcome<WorkloadWithExecutionBody>, rate: OperatorRate): OperatorWorkloadRow {
  const base = {
    workloadId: record.workload_id,
    family: record.workload.family,
    size: record.workload.size,
    distribution: record.workload.distribution ?? null,
    submittedAt: record.submitted_at,
    cap: OPERATOR_RUN_CAP,
  };
  const unknown = { runCount: null, verifiedRuns: null, remaining: null, capState: "unknown" as const, chainLength: null, bestArm: null, bestArmStatus: "not recorded" as const, meteredCpuMs: null, costUsd: null };
  if (outcome.status !== 200 || !outcome.body.ok) return { ...base, ...unknown, chain: outcome.status === 422 ? "integrity failed" : "read failed" };
  const execution = outcome.body.execution;
  if (!execution.available) return { ...base, ...unknown, chain: "execution unavailable" };
  const cap = capStateOf(execution.run_count);
  const comparison = execution.arm_comparison;
  const ms = execution.measured_cpu.metered_cpu_ms_total;
  return {
    ...base,
    runCount: execution.run_count,
    verifiedRuns: execution.verified_runs,
    remaining: cap.remaining,
    capState: cap.capState,
    chain: execution.chain.length === 0 ? "no runs" : "verified",
    chainLength: execution.chain.length,
    bestArm: comparison?.best_arm ?? null,
    bestArmStatus: comparison ? (comparison.best_arm_status ?? "not recorded") : "not recorded",
    meteredCpuMs: ms,
    costUsd: rate.configured ? costUsd(ms, rate.usdPerCpuSecond) : null,
  };
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

export function totalsOf(rows: readonly OperatorWorkloadRow[], rate: OperatorRate, workloadCount: number = rows.length): OperatorTotals {
  let runs = 0, verified = 0, ms = 0, cost = 0, near = 0, at = 0, problems = 0;
  for (const r of rows) {
    runs += r.runCount ?? 0;
    verified += r.verifiedRuns ?? 0;
    ms += r.meteredCpuMs ?? 0;
    cost += r.costUsd ?? 0;
    if (r.capState === "near cap") near += 1;
    if (r.capState === "at cap") at += 1;
    if (r.chain === "integrity failed" || r.chain === "read failed" || r.chain === "execution unavailable") problems += 1;
  }
  return { workloads: workloadCount, runs, verifiedRuns: verified, meteredCpuMs: round3(ms), costUsd: rate.configured ? cost : null, nearCap: near, atCap: at, chainProblems: problems };
}

export function sumTotals(parts: readonly OperatorTotals[], rate: OperatorRate): OperatorTotals {
  const t = { workloads: 0, runs: 0, verifiedRuns: 0, meteredCpuMs: 0, costUsd: 0, nearCap: 0, atCap: 0, chainProblems: 0 };
  for (const p of parts) {
    t.workloads += p.workloads; t.runs += p.runs; t.verifiedRuns += p.verifiedRuns; t.meteredCpuMs += p.meteredCpuMs;
    t.costUsd += p.costUsd ?? 0; t.nearCap += p.nearCap; t.atCap += p.atCap; t.chainProblems += p.chainProblems;
  }
  return { ...t, meteredCpuMs: round3(t.meteredCpuMs), costUsd: rate.configured ? t.costUsd : null };
}

export function tenantViewOf(tenant: string, rows: readonly OperatorWorkloadRow[], totalWorkloads: number, rate: OperatorRate): OperatorTenantView {
  return { tenant, storage: "ok", rows, totalWorkloads, truncated: totalWorkloads > rows.length, totals: totalsOf(rows, rate, totalWorkloads) };
}

export function unavailableTenantOf(tenant: string, rate: OperatorRate): OperatorTenantView {
  return { tenant, storage: "unavailable", rows: [], totalWorkloads: 0, truncated: false, totals: totalsOf([], rate, 0) };
}

export function operatorViewOf(generatedAt: string, tenantAuthConfigured: boolean, rate: OperatorRate, tenants: readonly OperatorTenantView[]): OperatorView {
  return { generatedAt, tenantAuthConfigured, rate, tenants, totals: sumTotals(tenants.map((t) => t.totals), rate) };
}

export const formatCpuMs = (ms: number | null): string => (ms === null ? "not recorded" : round3(ms).toLocaleString("en-US", { maximumFractionDigits: 3 }) + " ms");
export const formatCost = (usd: number | null): string => (usd === null ? NO_RATE_CONFIGURED : formatUsd(usd));
