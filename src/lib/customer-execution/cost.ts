/**
 * Customer Execution v1, Phase 5 — measured cost of verified runs, for the existing Paid conversion step (/workbench/convert).
 *
 * Two halves, both pure (no browser APIs, no I/O):
 *   - Server: costRateConfig(env) reads ONE server env var, AETHEL_CPU_RATE_USD_PER_CPU_SECOND, and declares it as config on
 *     the existing authenticated GET /api/v1/workloads/{id} (body.cost_rate). Nothing is hard-coded: when the variable is
 *     unset or not a finite positive decimal, the rate is null and the UI says "no rate configured". An invalid raw value is
 *     never echoed back.
 *   - Client: costViewOf(body) turns that GET body into display rows. cost of a verified run = metered_cpu_ms / 1000 × rate
 *     (USD per CPU-second). Per-arm costs use the arm's median metered_cpu_ms over VERIFIED samples; the best-vs-reference
 *     figure is the measured difference of those two medians; the total is the server's sum of metered_cpu_ms over this
 *     workload's VERIFIED runs (execution.measured_cpu). Unverified runs are excluded. No projection, no forecast, no billing:
 *     everything is measured, at the configured rate. Tested offline by scripts/check-customer-execution-v1-phase5.ts.
 */
import { NOT_RECORDED, evidenceViewOf, type BestArmStatusView, type EvidenceShape } from "./evidence-view";

export const CPU_RATE_ENV = "AETHEL_CPU_RATE_USD_PER_CPU_SECOND" as const;
export const COST_RATE_CONTRACT = "aethel.cost-rate/1" as const;
export const COST_PANEL_ID = "measured-cost-evidence" as const;
export const MEASURED_COST_LABEL = "measured, at the configured rate" as const;
export const NO_RATE_CONFIGURED = "no rate configured" as const;
export const COST_RATE_UNIT = "USD per CPU-second" as const;
export const COST_BASIS = "cost = metered_cpu_ms / 1000 × configured rate (USD per CPU-second); verified runs only; measured, at the configured rate" as const;
export const COST_BOUNDARY_LINES = Object.freeze([
  "CPU is the sole live customer execution substrate.",
  "GPU/TPU NOT_AVAILABLE.",
  "Virtual Silicon SIMULATION_ONLY.",
  "4D-SCP STUB_ONLY (shadow advisory only).",
  "Physical chip NOT_ESTABLISHED.",
  "Physical board \"needs real board\".",
  "Acquisition gate LOCKED (0 of 5).",
] as const);

/** Plain decimal (optionally with an exponent). Rejects hex, signs, "Infinity", "NaN", units and thousands separators. */
const RATE_PATTERN = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export type RateStatus = "configured" | "unset" | "invalid";

/** Strict parse of the env value: a finite number greater than zero, else unset/invalid (value null). */
export function parseCpuRate(raw: string | undefined | null): { readonly status: RateStatus; readonly value: number | null } {
  if (raw === undefined || raw === null || raw.trim() === "") return { status: "unset", value: null };
  const t = raw.trim();
  if (!RATE_PATTERN.test(t)) return { status: "invalid", value: null };
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return { status: "invalid", value: null };
  return { status: "configured", value: n };
}

export type CostRateConfig = {
  readonly contract: typeof COST_RATE_CONTRACT;
  readonly status: RateStatus;
  readonly configured: boolean;
  readonly usd_per_cpu_second: number | null;
  readonly currency: "USD" | null;
  readonly unit: typeof COST_RATE_UNIT;
  readonly source: "server config";
  readonly env_var: typeof CPU_RATE_ENV;
  readonly basis: typeof COST_BASIS;
  readonly billing: "none";
  readonly note: string;
};

/** Declared rate config served on the authenticated GET (server side). Never includes the raw env text. */
export function costRateConfig(env: Record<string, string | undefined>): CostRateConfig {
  const parsed = parseCpuRate(env[CPU_RATE_ENV]);
  const configured = parsed.status === "configured";
  return {
    contract: COST_RATE_CONTRACT, status: parsed.status, configured, usd_per_cpu_second: parsed.value, currency: configured ? "USD" : null,
    unit: COST_RATE_UNIT, source: "server config", env_var: CPU_RATE_ENV, basis: COST_BASIS, billing: "none",
    note: configured
      ? "Costs are measured, at the configured rate. No payment, invoice or billing record is created."
      : parsed.status === "invalid"
        ? NO_RATE_CONFIGURED + ": " + CPU_RATE_ENV + " is set but is not a finite positive number, so no cost is shown."
        : NO_RATE_CONFIGURED + ": " + CPU_RATE_ENV + " is not set, so no cost is shown.",
  };
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** USD cost of a measured CPU time at a rate (USD per CPU-second); null when either side is missing. */
export function costUsd(meteredCpuMs: number | null, rate: number | null): number | null {
  if (meteredCpuMs === null || rate === null || !Number.isFinite(meteredCpuMs) || meteredCpuMs < 0 || !(rate > 0) || !Number.isFinite(rate)) return null;
  return (meteredCpuMs / 1000) * rate;
}

/** "$0.00001541"-style, 4 significant digits, never exponent notation. */
export function formatUsd(v: number | null): string {
  if (v === null) return NOT_RECORDED;
  if (v === 0) return "$0";
  const s = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4, useGrouping: true }).format(Math.abs(v));
  return (v < 0 ? "-$" : "$") + s;
}

export type RateView = { readonly status: RateStatus | "not served"; readonly usdPerCpuSecond: number | null; readonly label: string };
export type ArmCostRow = {
  readonly arm: string;
  readonly role: string;
  readonly eligible: boolean | null;
  readonly verifiedSamples: number | null;
  readonly medianCpuMs: number | null;
  readonly medianCostUsd: number | null;
};
export type CostView = {
  readonly shape: EvidenceShape;
  readonly workloadId: string;
  readonly spec: string;
  readonly rate: RateView;
  readonly runCount: number;
  readonly verifiedRuns: number;
  readonly latest: null | {
    readonly runIndex: number | null;
    readonly state: string;
    readonly verified: boolean;
    readonly arm: string;
    readonly mode: string | null;
    readonly meteredCpuMs: number | null;
    readonly costUsd: number | null;
    readonly excludedReason: string | null;
  };
  readonly arms: null | {
    readonly policy: string;
    readonly armCohortKey: string | null;
    readonly referenceArm: string | null;
    readonly bestArm: string | null;
    readonly bestArmStatus: BestArmStatusView;
    readonly rows: readonly ArmCostRow[];
    readonly bestVsReference: null | {
      readonly bestIsReference: boolean;
      readonly bestMedianCpuMs: number;
      readonly referenceMedianCpuMs: number;
      readonly differenceCpuMs: number;
      readonly bestMedianCostUsd: number | null;
      readonly referenceMedianCostUsd: number | null;
      readonly differenceUsd: number | null;
    };
  };
  readonly total: { readonly verifiedRunsMetered: number | null; readonly meteredCpuMsTotal: number | null; readonly costUsd: number | null };
  readonly chain: { readonly verified: boolean; readonly length: number };
};
export type CostResult = { readonly ok: true; readonly view: CostView } | { readonly ok: false; readonly message: string };

/** The rate as served by the GET (re-validated here; a malformed block counts as not configured). */
export function rateViewOf(body: unknown): RateView {
  const c = obj(obj(body).cost_rate);
  if (c.contract !== COST_RATE_CONTRACT) return { status: "not served", usdPerCpuSecond: null, label: NO_RATE_CONFIGURED };
  const status = c.status === "configured" || c.status === "invalid" || c.status === "unset" ? c.status : "unset";
  const v = num(c.usd_per_cpu_second);
  if (status !== "configured" || c.configured !== true || v === null || !(v > 0)) return { status: status === "configured" ? "invalid" : status, usdPerCpuSecond: null, label: NO_RATE_CONFIGURED };
  return { status: "configured", usdPerCpuSecond: v, label: formatUsd(v) + " per CPU-second (server config)" };
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Maps a 200 GET body to the cost panel view. Every number is a measured field of the body or that field × the rate. */
export function costViewOf(body: unknown): CostResult {
  const ev = evidenceViewOf(body);
  if (!ev.ok) return ev;
  const v = ev.view;
  const rate = rateViewOf(body);
  const r = rate.usdPerCpuSecond;
  const ex = obj(obj(body).execution);

  const latest = v.latest
    ? {
        runIndex: v.latest.runIndex, state: v.latest.state, verified: v.latest.verified, arm: v.latest.arm, mode: v.latest.mode, meteredCpuMs: v.latest.meteredCpuMs,
        costUsd: v.latest.verified ? costUsd(v.latest.meteredCpuMs, r) : null,
        excludedReason: v.latest.verified ? null : "run not verified: excluded from cost",
      }
    : null;

  let arms: CostView["arms"] = null;
  if (v.comparison) {
    const c = v.comparison;
    const ac = obj(ex.arm_comparison);
    const rows: ArmCostRow[] = c.rows.map((row) => ({
      arm: row.arm, role: row.role, eligible: row.eligible, verifiedSamples: row.samples, medianCpuMs: row.medianCpuMs,
      medianCostUsd: row.samples !== null && row.samples > 0 ? costUsd(row.medianCpuMs, r) : null,
    }));
    const referenceArm = str(ac.reference_arm) ?? rows.find((x) => x.role === "reference")?.arm ?? null;
    const best = c.bestArm !== null && c.bestArmStatus !== "none" ? rows.find((x) => x.arm === c.bestArm) : undefined;
    const ref = referenceArm ? rows.find((x) => x.arm === referenceArm) : undefined;
    let bestVsReference: NonNullable<CostView["arms"]>["bestVsReference"] = null;
    if (best && ref && best.medianCpuMs !== null && ref.medianCpuMs !== null && (best.verifiedSamples ?? 0) > 0 && (ref.verifiedSamples ?? 0) > 0) {
      const bc = costUsd(best.medianCpuMs, r), rc = costUsd(ref.medianCpuMs, r);
      bestVsReference = {
        bestIsReference: best.arm === ref.arm, bestMedianCpuMs: best.medianCpuMs, referenceMedianCpuMs: ref.medianCpuMs,
        differenceCpuMs: round3(best.medianCpuMs - ref.medianCpuMs),
        bestMedianCostUsd: bc, referenceMedianCostUsd: rc, differenceUsd: bc !== null && rc !== null ? bc - rc : null,
      };
    }
    arms = { policy: c.policy, armCohortKey: c.armCohortKey, referenceArm, bestArm: c.bestArm, bestArmStatus: c.bestArmStatus, rows, bestVsReference };
  }

  const mc = obj(ex.measured_cpu);
  const metered = num(mc.verified_runs_metered), totalMs = num(mc.metered_cpu_ms_total);
  const total = mc.unit === "metered_cpu_ms" && metered !== null && totalMs !== null && totalMs >= 0
    ? { verifiedRunsMetered: metered, meteredCpuMsTotal: totalMs, costUsd: metered > 0 ? costUsd(totalMs, r) : r !== null ? 0 : null }
    : { verifiedRunsMetered: null, meteredCpuMsTotal: null, costUsd: null };

  const spec = v.family + (v.size !== null ? " · size " + v.size : "") + (v.seed !== null ? " · seed " + v.seed : "") + (v.distribution ? " · " + v.distribution : "");
  return {
    ok: true,
    view: { shape: v.shape, workloadId: v.workloadId, spec, rate, runCount: v.runCount, verifiedRuns: v.verifiedRuns, latest, arms, total, chain: { verified: v.chain.verified, length: v.chain.length } },
  };
}

/** Plain-language measured difference (no savings claim beyond the measured medians). */
export function differenceSentence(d: NonNullable<NonNullable<CostView["arms"]>["bestVsReference"]>, bestArm: string, referenceArm: string): string {
  if (d.bestIsReference) return "The best arm is the reference arm (" + referenceArm + "), so the measured difference is " + (d.differenceUsd === null ? "0 ms of CPU time" : "$0") + ".";
  const dir = d.differenceCpuMs < 0 ? "lower" : d.differenceCpuMs > 0 ? "higher" : "equal";
  if (dir === "equal") return bestArm + " and " + referenceArm + " have the same measured median CPU time per run.";
  if (d.differenceUsd === null) return bestArm + "'s median CPU time per run is " + Math.abs(d.differenceCpuMs) + " ms " + dir + " than " + referenceArm + "'s (measured difference of verified medians; no rate configured, so no cost).";
  return bestArm + "'s median per-run cost is " + formatUsd(Math.abs(d.differenceUsd)) + " " + dir + " than " + referenceArm + "'s (measured difference of verified medians).";
}
