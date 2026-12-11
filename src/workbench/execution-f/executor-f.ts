/**
 * TRC-1 + ACVR-2 Amendment F — Workbench execution plane. #117's executor is imported read-only and used unchanged: E1
 * (the untimed conditional full collection) and D1 (the untimed minor collection) before every arm; held-out reference
 * sweep arms E@d measured twice with the lower price kept (#117's measurement, identical A9). Amendment F adds only the
 * single-measurement arm specs used for F2's first development pass and F2's re-measurement pass (one more measurement
 * of selected development sweep points), each charged.
 */
import type { RunRecordTRC1, RoundTRC1, WorkloadSpecTRC1, WorkloadTRC1 } from "@/engine/trc1";
import type { ArmSpecB, SweepBaseB } from "@/workbench/execution-b/executor-b";
import { armSpecsD } from "@/workbench/execution-d/executor-d";
import { measureWorkloadE } from "@/workbench/execution-e/executor-e";
export { armSpecsE as heldArmSpecsF, measureWorkloadE as measureWorkloadF, collectionCountsE as collectionCountsF, oracleOfE as oracleOfF, tokensOfE as tokensOfF, warmupE as warmupF } from "@/workbench/execution-e/executor-e";

/** Single-measurement specs (#116's arm specs, no repeat): F2's first development pass and its re-measurement pass. */
export function singleArmSpecsF(w: WorkloadTRC1, arms: readonly string[], sweep: SweepBaseB): ArmSpecB[] {
  return armSpecsD(w, arms, null, null, sweep);
}

export type RemeasureF = { pricedRuns: [number, number]; nsRuns: [number, number]; correctRuns: [boolean, boolean]; kept: 0 | 1; reason: "spike" | "boundary" | "spike+boundary" };
/** F2: one further measurement of the given sweep points (E1 + D1 before each, a fresh seeded random order), merged into the first records: the lower price is kept, both timings recorded, correct only if both runs are. */
export function remeasureF(s: WorkloadSpecTRC1, oracle: string, w: WorkloadTRC1, first: readonly RunRecordTRC1[], points: ReadonlyMap<string, RemeasureF["reason"]>, sweep: SweepBaseB, orderSeed: number, price: number, group: string): { runs: (RunRecordTRC1 & { remeasure?: RemeasureF })[]; second: RunRecordTRC1[]; round: RoundTRC1 | null } {
  const arms = [...points.keys()];
  if (arms.length === 0) return { runs: [...first], second: [], round: null };
  const m = measureWorkloadE(s, oracle, singleArmSpecsF(w, arms, sweep), orderSeed, price, group);
  const byArm = new Map(m.runs.map((r) => [r.arm, r]));
  const runs = first.map((r) => {
    const b = byArm.get(r.arm);
    if (!b) return r;
    const kept: 0 | 1 = b.priced < r.priced ? 1 : 0;
    const k = kept ? b : r;
    return { ...k, arm: r.arm, order: r.order, correct: r.correct && b.correct, remeasure: { pricedRuns: [r.priced, b.priced] as [number, number], nsRuns: [r.ledger.ns.total, b.ledger.ns.total] as [number, number], correctRuns: [r.correct, b.correct] as [boolean, boolean], kept, reason: points.get(r.arm)! } };
  });
  if (arms.some((a) => !byArm.has(a))) throw new Error("F2: a re-measured point has no second run");
  return { runs, second: m.runs, round: m.round };
}
