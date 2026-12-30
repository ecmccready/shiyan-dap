/**
 * M691 v2 cost arithmetic.
 * Declared cost unit: core-milliseconds (wall milliseconds times allocated cores).
 * Wall time is reported separately and is never added to core-milliseconds.
 *
 * total(N) = oneTimeCost + N * perJobCost
 * oneTimeCost includes search, compile, lookup, simulator, failed, discarded, and verification.
 * perJobCost is the fresh execution cost of the chosen setup, measured after search.
 */

export const M691_COST_UNIT = "core_ms" as const;

export interface SeparatedCost {
  readonly searchCoreMs: number;
  readonly compileCoreMs: number;
  readonly lookupCoreMs: number;
  readonly simulatorCoreMs: number;
  readonly failedCoreMs: number;
  readonly discardedCoreMs: number;
  readonly verificationCoreMs: number;
  readonly executionCoreMs: number;
  readonly executionWallMs: number;
}

export function oneTimeCost(cost: SeparatedCost): number {
  return (
    cost.searchCoreMs +
    cost.compileCoreMs +
    cost.lookupCoreMs +
    cost.simulatorCoreMs +
    cost.failedCoreMs +
    cost.discardedCoreMs +
    cost.verificationCoreMs
  );
}

export function totalAtJobs(cost: SeparatedCost, jobs: number): number {
  if (!Number.isFinite(jobs) || jobs < 0) {
    throw new Error("jobs must be a non-negative finite number");
  }
  return oneTimeCost(cost) + jobs * cost.executionCoreMs;
}

export function pickBestFreeAtHorizon(
  arms: ReadonlyArray<{ readonly arm: string; readonly cost: SeparatedCost; readonly answerPassed: boolean }>,
  jobs: number,
): { readonly arm: string; readonly total: number } | null {
  const eligible = arms.filter((a) => a.answerPassed);
  if (eligible.length === 0) return null;
  let best = eligible[0]!;
  let bestTotal = totalAtJobs(best.cost, jobs);
  for (const arm of eligible.slice(1)) {
    const total = totalAtJobs(arm.cost, jobs);
    if (total < bestTotal) {
      best = arm;
      bestTotal = total;
    }
  }
  return { arm: best.arm, total: bestTotal };
}

export function breakEvenJobs(shiyan: SeparatedCost, free: SeparatedCost): number | "NEVER" {
  const savePerJob = free.executionCoreMs - shiyan.executionCoreMs;
  if (!(savePerJob > 0)) return "NEVER";
  const extraOneTime = oneTimeCost(shiyan) - oneTimeCost(free);
  if (extraOneTime <= 0) return 0;
  return Math.ceil(extraOneTime / savePerJob);
}

export function savingPct(shiyanTotal: number, freeTotal: number): number {
  if (!(freeTotal > 0)) return 0;
  return ((freeTotal - shiyanTotal) / freeTotal) * 100;
}

export type WinLabel = "MEASURED_WIN" | "MEASURED_NO_WIN" | "INCONCLUSIVE" | "TIE" | "FAILED_ANSWER_CHECK";

export function labelWorkload(input: {
  readonly aaFailed: boolean;
  readonly confirmationVerdict: string | null;
  readonly confirmationPassed: boolean;
  readonly shiyanAnswerFailed: boolean;
  readonly choseFreeSetup: boolean;
  readonly savingPct: number;
  readonly noiseFloorPct: number;
  readonly disjointIntervals: boolean;
  readonly minWinPct: number;
}): WinLabel {
  if (input.shiyanAnswerFailed) return "FAILED_ANSWER_CHECK";
  if (input.aaFailed || !input.confirmationPassed || input.confirmationVerdict === "INCONCLUSIVE") {
    return "INCONCLUSIVE";
  }
  if (input.choseFreeSetup) return "TIE";
  const bar = Math.max(input.minWinPct, input.noiseFloorPct);
  if (
    input.confirmationVerdict === "BETTER" &&
    input.savingPct >= bar &&
    input.disjointIntervals
  ) {
    return "MEASURED_WIN";
  }
  return "MEASURED_NO_WIN";
}
