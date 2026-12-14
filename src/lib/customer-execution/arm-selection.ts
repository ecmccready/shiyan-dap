/**
 * Customer Execution v1, Phase 3 — measured CPU arm selection (policy aethel.arm-select/1).
 *
 * Arm selection happens inside the CPU substrate only: the substrate is still "cpu" for every run and nothing is routed
 * to any other substrate (substrate_routing_changed: false). The arms are the existing, checked CPU implementations of
 * each family in the read-only registry (FAMILIES[family].arms in src/lib/aethel-v1/workloads.ts); the family's
 * unsafeArm is never eligible.
 *
 * Arm cohort: the same tenant, the same family and the exact same size (for int-sort also the same distribution,
 * default "uniform"). Seeds may differ. Only this tenant's stored, chain-verified events are read; nothing crosses tenants.
 * The arm cohort of every stored run is taken from that workload's own Phase 1 record (authoritative spec), so Phase 2
 * runs recorded before this phase count as evidence for the reference arm without any rewrite.
 *
 * Policy (deterministic, no random numbers, no predictions without measured samples):
 *   1. Eligible arms = registry arms in registry order, minus the unsafe arm, minus any arm with a recorded gate failure
 *      (CERTIFICATE_FAILED or REFERENCE_MISMATCH) in this arm cohort. Exclusion is permanent (derived from event history).
 *   2. explore: if an eligible arm has no VERIFIED sample yet, choose the first such arm in registry order (the reference
 *      arm is first in every family, so the first run of a new cohort always runs the reference arm).
 *   3. exploit: otherwise choose the eligible arm with the lowest median measured execution_ms over its VERIFIED samples;
 *      a tie goes to registry order.
 *   4. reference-fallback: if no arm is eligible, the reference arm runs so the output stays checkable.
 *
 * Phase 3.1 — policy aethel.arm-select/2 (chooseArmV2; new SELECTED events record it, /1 events stay valid evidence):
 *   cohort_run_number = completed executed runs in the arm cohort (verified + gate-failed, any policy version) + 1.
 *   1. reference-fallback when no arm is eligible.
 *   2. explore: first eligible arm with 0 verified samples (registry order).
 *   3. resample (trigger min_samples): while any eligible arm has < MIN_SAMPLES verified samples, the eligible arm with the
 *      fewest verified samples (tie -> registry order). best_arm is "provisional" during this phase.
 *   4. resample (trigger scheduled): once settled, when cohort_run_number % RESAMPLE_EVERY === 0, the eligible arm with the
 *      fewest verified samples (tie -> registry order).
 *   5. exploit: lowest median execution_ms among eligible arms (tie -> registry order); best_arm is "settled".
 * Excluded and unsafe arms are never resampled (they are not eligible).
 */
import { FAMILIES, type FamilyId } from "../aethel-v1/workloads";
import type { WorkloadSpec } from "./contract";
import type { StoredEvent } from "./events";
import { frozenCopy } from "./record";

export const ARM_SELECTION_POLICY = "aethel.arm-select/1" as const;
export const ARM_COHORT_SCOPE = "same tenant, same family, exact same size (int-sort: same distribution); seeds may differ" as const;
export const ARM_MEASUREMENT_NOTE: string =
  "Server CPU measurements only (Vercel serverless node runtime in production, local node in tests): wall-clock execution_ms and metered process CPU ms. " +
  "Arm choice is a software implementation choice on the CPU; no hardware claim is made.";
export const ARM_SELECTION_POLICY_V2 = "aethel.arm-select/2" as const;
/** A winner is "settled" only when every eligible arm has at least this many verified samples. */
export const MIN_SAMPLES = 3;
/** Scheduled resample cadence over the arm cohort's run number (cohort-based, like selection itself). */
export const RESAMPLE_EVERY = 5;
export const RESAMPLE_RULE = "fewest verified samples among eligible arms; tie -> registry order" as const;
export const SPREAD_NOTE = "min/max are the observed range of verified samples only; overlaps_best compares observed ranges and is not a significance test" as const;
export const EXPLOIT_RULE = "lowest median execution_ms among eligible arms with >= 1 verified sample; tie -> registry order" as const;

export type ArmSelectionMode = "explore" | "exploit" | "resample" | "reference-fallback";
export type ArmPolicyVersion = typeof ARM_SELECTION_POLICY | typeof ARM_SELECTION_POLICY_V2;
export type ResampleTrigger = "min_samples" | "scheduled";
export type BestArmStatus = "provisional" | "settled" | "none";
export type GateFailureCode = "CERTIFICATE_FAILED" | "REFERENCE_MISMATCH";

export type ArmStat = {
  readonly arm: string;
  readonly arm_role: "reference" | "candidate";
  readonly registry_role: string;
  readonly eligible: boolean;
  readonly excluded_reason: string | null;
  readonly verified_samples: number;
  readonly failed_runs: number;
  readonly median_execution_ms: number | null;
  readonly median_metered_cpu_ms: number | null;
  /** Phase 3.1 (absent in /1 records). */
  readonly samples_needed?: number;
  readonly min_execution_ms?: number | null;
  readonly max_execution_ms?: number | null;
  readonly min_metered_cpu_ms?: number | null;
  readonly max_metered_cpu_ms?: number | null;
};

export type ArmChoice = {
  readonly mode: ArmSelectionMode;
  readonly arm: string;
  readonly arm_role: "reference" | "candidate";
  readonly reason: string;
  /** Phase 3.1 only. */
  readonly trigger?: ResampleTrigger;
  readonly cohort_run_number?: number;
};

export type ArmSelectionRecord = {
  readonly policy: ArmPolicyVersion;
  readonly mode: ArmSelectionMode;
  readonly chosen_arm: string;
  readonly reason: string;
  readonly arm_cohort_key: string;
  readonly arm_cohort_scope: typeof ARM_COHORT_SCOPE;
  readonly reference_arm: string;
  readonly never_eligible: readonly string[];
  readonly evidence_runs: number;
  readonly candidates: readonly ArmStat[];
  readonly exploit_rule: typeof EXPLOIT_RULE;
  /** Phase 3.1 (aethel.arm-select/2) only. */
  readonly trigger?: ResampleTrigger;
  readonly cohort_run_number?: number;
  readonly min_samples?: number;
  readonly resample_every?: number;
  readonly resample_rule?: typeof RESAMPLE_RULE;
  readonly best_arm_status?: BestArmStatus;
};

export type ArmComparison = {
  readonly status: "measured" | "no_verified_runs";
  readonly policy: ArmPolicyVersion;
  readonly arm_cohort_key: string;
  readonly arm_cohort_scope: typeof ARM_COHORT_SCOPE;
  readonly reference_arm: string;
  readonly arms: readonly (ArmStat & { readonly speedup_vs_reference_median: number | null; readonly overlaps_best?: boolean | null })[];
  readonly best_arm: string | null;
  /** Phase 3.1: "settled" only when every eligible arm has >= MIN_SAMPLES verified samples. */
  readonly best_arm_status?: BestArmStatus;
  readonly min_samples?: number;
  readonly resample_every?: number;
  readonly cohort_runs?: number;
  readonly spread_note?: typeof SPREAD_NOTE;
  readonly best_arm_basis: typeof EXPLOIT_RULE;
  readonly next_selection: ArmChoice;
  readonly substrate: "cpu";
  readonly substrate_routing_changed: false;
  readonly measurement: string;
};

const round3 = (x: number) => Math.round(x * 1000) / 1000;

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return round3(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

/** Exact-size arm cohort key, e.g. "int-matmul|n=64" or "int-sort|n=1000|uniform". */
export function armCohortKeyOf(spec: Pick<WorkloadSpec, "family" | "size" | "distribution">): string {
  return spec.family + "|n=" + spec.size + (spec.family === "int-sort" ? "|" + (spec.distribution ?? "uniform") : "");
}

/** Registry arms that may ever be chosen, in registry order (the unsafe arm is never one of them). */
export function selectableArms(family: FamilyId): readonly { readonly id: string; readonly role: string }[] {
  const f = FAMILIES[family];
  return f.arms.filter((a) => a.id !== f.unsafeArm.id && a.role !== "unsafe").map((a) => ({ id: a.id, role: a.role }));
}

type ArmSample = { readonly arm: string; readonly verified: boolean; readonly gateFailure: GateFailureCode | null; readonly executionMs: number | null; readonly cpuMs: number | null };

/**
 * Collects one sample per completed run of the tenant's events whose workload belongs to the arm cohort. The arm that
 * actually ran (EXECUTED.execution.arm) is used; runs that never executed (input integrity failure) are ignored.
 */
export function armSamples(tenantEvents: readonly StoredEvent[], cohortOf: ReadonlyMap<string, string>, armCohortKey: string): ArmSample[] {
  const runs = new Map<string, { arm: string | null; verified: boolean; gate: GateFailureCode | null; ms: number | null; cpu: number | null; done: boolean }>();
  for (const s of tenantEvents) {
    const e = s.event;
    if (cohortOf.get(e.workload_id) !== armCohortKey) continue;
    const key = e.workload_id + "#" + e.run_index;
    const r = runs.get(key) ?? { arm: null, verified: false, gate: null, ms: null, cpu: null, done: false };
    if (e.state === "EXECUTED") { r.arm = e.execution.arm; r.ms = e.execution.execution_ms; r.cpu = e.execution.metered_cpu_ms; }
    else if (e.state === "VERIFIED") { r.verified = true; r.done = true; }
    else if (e.state === "FAILED") {
      r.done = true;
      const code = e.outcome.failure_code;
      r.gate = code === "CERTIFICATE_FAILED" || code === "REFERENCE_MISMATCH" ? code : null;
    }
    runs.set(key, r);
  }
  const out: ArmSample[] = [];
  for (const r of runs.values()) {
    if (!r.done || r.arm === null) continue;
    out.push({ arm: r.arm, verified: r.verified, gateFailure: r.gate, executionMs: r.verified ? r.ms : null, cpuMs: r.verified ? r.cpu : null });
  }
  return out;
}

export function armStats(family: FamilyId, samples: readonly ArmSample[]): ArmStat[] {
  const f = FAMILIES[family];
  return selectableArms(family).map((a) => {
    const mine = samples.filter((s) => s.arm === a.id);
    const ok = mine.filter((s) => s.verified && typeof s.executionMs === "number" && typeof s.cpuMs === "number");
    const failures = mine.filter((s) => s.gateFailure !== null);
    const first = failures[0];
    return {
      arm: a.id,
      arm_role: a.id === f.baselineArm ? "reference" as const : "candidate" as const,
      registry_role: a.role,
      eligible: failures.length === 0,
      excluded_reason: first ? first.gateFailure + " recorded in this arm cohort (" + failures.length + " failed run" + (failures.length === 1 ? "" : "s") + "); excluded permanently" : null,
      verified_samples: ok.length,
      failed_runs: failures.length,
      median_execution_ms: median(ok.map((s) => s.executionMs as number)),
      median_metered_cpu_ms: median(ok.map((s) => s.cpuMs as number)),
      samples_needed: Math.max(0, MIN_SAMPLES - ok.length),
      min_execution_ms: ok.length ? Math.min(...ok.map((s) => s.executionMs as number)) : null,
      max_execution_ms: ok.length ? Math.max(...ok.map((s) => s.executionMs as number)) : null,
      min_metered_cpu_ms: ok.length ? Math.min(...ok.map((s) => s.cpuMs as number)) : null,
      max_metered_cpu_ms: ok.length ? Math.max(...ok.map((s) => s.cpuMs as number)) : null,
    };
  });
}

const describe = (s: ArmStat) => s.arm + " (" + s.verified_samples + " verified, median " + (s.median_execution_ms ?? "n/a") + " ms / " + (s.median_metered_cpu_ms ?? "n/a") + " cpu-ms)";

/** Applies the documented policy to measured stats. Pure and deterministic. */
export function chooseArm(family: FamilyId, stats: readonly ArmStat[]): ArmChoice {
  const ref = FAMILIES[family].baselineArm;
  const eligible = stats.filter((s) => s.eligible);
  const unexplored = eligible.find((s) => s.verified_samples === 0);
  const role = (arm: string) => (arm === ref ? "reference" as const : "candidate" as const);
  if (!eligible.length) {
    return { mode: "reference-fallback", arm: ref, arm_role: "reference", reason: "no eligible arm: every selectable arm has a recorded gate failure in this arm cohort; the reference arm runs so the output stays checkable" };
  }
  if (unexplored) {
    const measured = eligible.filter((s) => s.verified_samples > 0);
    return {
      mode: "explore", arm: unexplored.arm, arm_role: role(unexplored.arm),
      reason: measured.length === 0
        ? "no evidence: reference. No verified run in this arm cohort yet; explore starts with the first eligible arm in registry order (" + unexplored.arm + ")"
        : "explore: " + unexplored.arm + " has no verified sample yet (first unexplored eligible arm in registry order); measured so far: " + measured.map(describe).join("; "),
    };
  }
  let best = eligible[0];
  for (const s of eligible) if ((s.median_execution_ms as number) < (best.median_execution_ms as number)) best = s;
  return {
    mode: "exploit", arm: best.arm, arm_role: role(best.arm),
    reason: "exploit: " + best.arm + " has the lowest median measured execution_ms among eligible arms (" + EXPLOIT_RULE + "); " + eligible.map(describe).join("; "),
  };
}

/** Workload id -> arm cohort key, from the tenant's own stored Phase 1 records. */
export function cohortMapOf(records: readonly { readonly workload_id: string; readonly workload: Pick<WorkloadSpec, "family" | "size" | "distribution"> }[]): Map<string, string> {
  return new Map(records.map((r) => [r.workload_id, armCohortKeyOf(r.workload)]));
}

export function armSelectionRecord(family: FamilyId, armCohortKey: string, stats: readonly ArmStat[], choice: ArmChoice, evidenceRuns: number): ArmSelectionRecord {
  return frozenCopy({
    policy: ARM_SELECTION_POLICY, mode: choice.mode, chosen_arm: choice.arm, reason: choice.reason,
    arm_cohort_key: armCohortKey, arm_cohort_scope: ARM_COHORT_SCOPE, reference_arm: FAMILIES[family].baselineArm,
    never_eligible: [FAMILIES[family].unsafeArm.id], evidence_runs: evidenceRuns, candidates: [...stats], exploit_rule: EXPLOIT_RULE,
  });
}

/** Completed executed runs of the arm cohort (verified + gate-failed), from the derived stats. */
export const cohortRunsOf = (stats: readonly ArmStat[]): number => stats.reduce((n, s) => n + s.verified_samples + s.failed_runs, 0);

/** "settled" iff there is an eligible arm and every eligible arm has >= MIN_SAMPLES verified samples. */
export function bestArmStatusOf(stats: readonly ArmStat[]): BestArmStatus {
  const eligible = stats.filter((s) => s.eligible);
  if (!eligible.some((s) => s.verified_samples > 0)) return "none";
  return eligible.every((s) => s.verified_samples >= MIN_SAMPLES) ? "settled" : "provisional";
}

const describeV2 = (s: ArmStat) =>
  s.arm + " (" + s.verified_samples + " verified, median " + (s.median_execution_ms ?? "n/a") + " ms [" + (s.min_execution_ms ?? "n/a") + ".." + (s.max_execution_ms ?? "n/a") + "] / " + (s.median_metered_cpu_ms ?? "n/a") + " cpu-ms)";

function fewest(eligible: readonly ArmStat[]): ArmStat {
  let pick = eligible[0];
  for (const s of eligible) if (s.verified_samples < pick.verified_samples) pick = s;
  return pick;
}

/** Policy aethel.arm-select/2. Pure and deterministic; cohortRunNumber defaults to completed cohort runs + 1. */
export function chooseArmV2(family: FamilyId, stats: readonly ArmStat[], cohortRunNumber: number = cohortRunsOf(stats) + 1): ArmChoice {
  const ref = FAMILIES[family].baselineArm;
  const role = (arm: string) => (arm === ref ? "reference" as const : "candidate" as const);
  const eligible = stats.filter((s) => s.eligible);
  const n = cohortRunNumber;
  if (!eligible.length) {
    return { mode: "reference-fallback", arm: ref, arm_role: "reference", cohort_run_number: n, reason: "no eligible arm: every selectable arm has a recorded gate failure in this arm cohort; the reference arm runs so the output stays checkable" };
  }
  const measured = eligible.filter((s) => s.verified_samples > 0);
  const unexplored = eligible.find((s) => s.verified_samples === 0);
  if (unexplored) {
    return {
      mode: "explore", arm: unexplored.arm, arm_role: role(unexplored.arm), cohort_run_number: n,
      reason: measured.length === 0
        ? "no evidence: reference. No verified run in this arm cohort yet; explore starts with the first eligible arm in registry order (" + unexplored.arm + ")"
        : "explore: " + unexplored.arm + " has no verified sample yet (first unexplored eligible arm in registry order); measured so far: " + measured.map(describeV2).join("; "),
    };
  }
  if (eligible.some((s) => s.verified_samples < MIN_SAMPLES)) {
    const pick = fewest(eligible);
    return {
      mode: "resample", trigger: "min_samples", arm: pick.arm, arm_role: role(pick.arm), cohort_run_number: n,
      reason: "resample (min_samples): best arm is provisional until every eligible arm has " + MIN_SAMPLES + " verified samples; " + pick.arm + " has the fewest (" + RESAMPLE_RULE + "); " + eligible.map(describeV2).join("; "),
    };
  }
  if (n % RESAMPLE_EVERY === 0) {
    const pick = fewest(eligible);
    return {
      mode: "resample", trigger: "scheduled", arm: pick.arm, arm_role: role(pick.arm), cohort_run_number: n,
      reason: "resample (scheduled): cohort run " + n + " is a multiple of " + RESAMPLE_EVERY + "; " + pick.arm + " has the fewest verified samples (" + RESAMPLE_RULE + "); " + eligible.map(describeV2).join("; "),
    };
  }
  let best = eligible[0];
  for (const s of eligible) if ((s.median_execution_ms as number) < (best.median_execution_ms as number)) best = s;
  return {
    mode: "exploit", arm: best.arm, arm_role: role(best.arm), cohort_run_number: n,
    reason: "exploit (settled, every eligible arm has >= " + MIN_SAMPLES + " verified samples): " + best.arm + " has the lowest median measured execution_ms (" + EXPLOIT_RULE + "); " + eligible.map(describeV2).join("; "),
  };
}

export function armSelectionRecordV2(family: FamilyId, armCohortKey: string, stats: readonly ArmStat[], choice: ArmChoice, evidenceRuns: number): ArmSelectionRecord {
  return frozenCopy({
    policy: ARM_SELECTION_POLICY_V2, mode: choice.mode, chosen_arm: choice.arm, reason: choice.reason,
    arm_cohort_key: armCohortKey, arm_cohort_scope: ARM_COHORT_SCOPE, reference_arm: FAMILIES[family].baselineArm,
    never_eligible: [FAMILIES[family].unsafeArm.id], evidence_runs: evidenceRuns, candidates: [...stats], exploit_rule: EXPLOIT_RULE,
    ...(choice.trigger ? { trigger: choice.trigger } : {}),
    cohort_run_number: choice.cohort_run_number ?? cohortRunsOf(stats) + 1,
    min_samples: MIN_SAMPLES, resample_every: RESAMPLE_EVERY, resample_rule: RESAMPLE_RULE, best_arm_status: bestArmStatusOf(stats),
  });
}

/**
 * Per-arm comparison for the execution view (policy /2): measured medians, observed min/max spread, best arm with its
 * provisional/settled status, overlaps_best, and speedup vs the reference median (only when both have samples).
 */
export function armComparison(family: FamilyId, armCohortKey: string, stats: readonly ArmStat[]): ArmComparison {
  const ref = stats.find((s) => s.arm === FAMILIES[family].baselineArm);
  const refMs = ref?.median_execution_ms ?? null;
  const measured = stats.filter((s) => s.eligible && s.verified_samples > 0);
  let best: ArmStat | null = null;
  for (const s of measured) if (!best || (s.median_execution_ms as number) < (best.median_execution_ms as number)) best = s;
  const b = best;
  const overlaps = (s: ArmStat): boolean | null => {
    if (!b || s.verified_samples === 0 || s.min_execution_ms == null || s.max_execution_ms == null || b.min_execution_ms == null || b.max_execution_ms == null) return null;
    return s.min_execution_ms <= b.max_execution_ms && b.min_execution_ms <= s.max_execution_ms;
  };
  return frozenCopy({
    status: stats.some((s) => s.verified_samples > 0) ? "measured" as const : "no_verified_runs" as const,
    policy: ARM_SELECTION_POLICY_V2, arm_cohort_key: armCohortKey, arm_cohort_scope: ARM_COHORT_SCOPE, reference_arm: FAMILIES[family].baselineArm,
    arms: stats.map((s) => ({
      ...s,
      speedup_vs_reference_median: refMs !== null && s.median_execution_ms !== null && s.median_execution_ms > 0 ? Math.round((refMs / s.median_execution_ms) * 10000) / 10000 : null,
      overlaps_best: overlaps(s),
    })),
    best_arm: b ? b.arm : null, best_arm_basis: EXPLOIT_RULE, best_arm_status: bestArmStatusOf(stats),
    min_samples: MIN_SAMPLES, resample_every: RESAMPLE_EVERY, cohort_runs: cohortRunsOf(stats), spread_note: SPREAD_NOTE,
    next_selection: chooseArmV2(family, stats),
    substrate: "cpu" as const, substrate_routing_changed: false as const, measurement: ARM_MEASUREMENT_NOTE,
  });
}
