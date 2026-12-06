/**
 * AR-4 learning rule: a plan-structure belief for STREAMED slots (Workspace A sees only the header: runs, epochs per run,
 * tasks per epoch, profile; which child input recurs where is hidden until verified outcomes reveal it).
 *  - Prior: before any verified outcome, the scale is chosen by EXPECTED cost over a declared template prior: the distinct
 *    input-rule sets (positions) of the sealed AR-3 and AR-3a sequences, each instantiated at the slot's header and priced
 *    by the sealed AR-2 policy (planAR2, the V1.4 prices), equal weight; argmin over the whole-repeat scales (ties keep the
 *    earlier scale, optimized L0 first). Its bound is the largest template price at the chosen scale plus D.
 *  - Update: after a repeat whose every block was bit-exact, verified by the symmetric flat recompute, and admitted, Workspace
 *    A reconstructs the observed symbolic plan from the verified task inputs (first-seen numbering per position) and writes a
 *    checksummed record shared/observations/<k>. The belief becomes that observed plan.
 *  - Decision: the next repeat reads and checks the record and runs the sealed AR-2 policy on the observed plan.
 * Warm continuation (AR-3a held memory, both arms): with no summary entry, the expected cost of the one-repeat window over
 * the belief's plan hypotheses (the observed plan, or the templates) and both recurrence classes, equal weight; bound = the
 * largest window price + D. With an admitted summary entry: entry + D (AR-3a), bound = entry + 2D.
 * Software operation counts only (proxy, not market price). Does not write Level 4.
 */
import { sha256Text, stableJson } from "../hash";
import type { Shape } from "../virtual-silicon/estimator-v14";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { MeterAR3 } from "./ledger-ar3";
import type { EvidenceAR2, LearningAR2, Decision, ScaleAction } from "./policy-ar2";
import { planAR2, type MemoryScale } from "./policy-ar3";
import { WARM_DRIFT_D_AR3A, priceWarmBounded, type SummaryEntries } from "./policy-ar3a";
import { symbolicPlanOf, type Positions } from "./suite-ar4";

/** The bound constant: D of AR-3a (derived there from the AR-3 fixture), reused unchanged. */
export const BOUND_D_AR4 = WARM_DRIFT_D_AR3A;

export const PRIOR_TEMPLATE_SOURCES_AR4 = ["fixtures/capability/ar-3-prereg.json", "fixtures/capability/ar-3a-prereg.json"] as const;

/** The declared template prior (checked against the sealed fixtures by deriveTemplatesAR4 before every run). */
export const TEMPLATES_AR4: readonly Positions[] = [
  [{ kind: "cycle", pool: 10, mult: 1, shift: 0 }, { kind: "cycle", pool: 10, mult: 1, shift: 1 }, { kind: "cycle", pool: 10, mult: 1, shift: 2 }, { kind: "cycle", pool: 10, mult: 1, shift: 3 }],
  [{ kind: "cycle", pool: 24, mult: 1, shift: 0 }, { kind: "cycle", pool: 24, mult: 1, shift: 1 }, { kind: "cycle", pool: 24, mult: 1, shift: 2 }, { kind: "cycle", pool: 24, mult: 1, shift: 3 }],
  [{ kind: "bounce", pool: 7, phase: 0 }, { kind: "bounce", pool: 7, phase: 1 }, { kind: "bounce", pool: 7, phase: 2 }, { kind: "bounce", pool: 7, phase: 3 }],
  [{ kind: "fresh" }, { kind: "fresh" }, { kind: "fresh" }, { kind: "fresh" }],
  [{ kind: "cycle", pool: 29, mult: 1, shift: 0 }, { kind: "cycle", pool: 30, mult: 1, shift: 0 }, { kind: "cycle", pool: 31, mult: 1, shift: 0 }, { kind: "cycle", pool: 32, mult: 1, shift: 0 }],
];

/** Distinct `positions` of the sealed AR-3 and AR-3a sequence slots, in order of first appearance (canonical JSON). */
export function deriveTemplatesAR4(fixtureTexts: readonly string[]): Positions[] {
  const seen = new Map<string, Positions>();
  for (const text of fixtureTexts) for (const slot of (JSON.parse(text) as { sequence: { slots: { positions: Positions }[] } }).sequence.slots) {
    const key = stableJson(slot.positions);
    if (!seen.has(key)) seen.set(key, slot.positions);
  }
  return [...seen.values()];
}

export const LEARNING_RULE_AR4 =
  "Streamed slots only. Prior: expected cost over the template prior (the distinct input-rule sets of the sealed AR-3 and AR-3a sequences, equal weight, each instantiated at the slot header and priced by the sealed AR-2 policy with the V1.4 prices); choose the whole-repeat scale with the least expected cost (strict less-than, L0 first). The prior decision is computed once per header and kept as a record (read, not recomputed, afterwards). Update: only from a repeat whose every block was bit-exact under the symmetric flat recompute and admitted by Workspace A; the observed plan is reconstructed from the verified task inputs and written as a checksummed record; a record that fails its check words, or an outcome that is not verified, is refused and the belief is unchanged. Decision with a belief: the sealed AR-2 policy on the observed plan (the AR-3 decision-record reuse applies). The learning-disabled control keeps the prior for every repeat (no observation, no update), everything else identical.";

export type PriorDecisionAR4 = {
  readonly decision: Decision;
  readonly expected: Readonly<Record<string, number>>;
  readonly perTemplate: readonly Readonly<Record<string, number>>[];
  readonly bound: number;
};

/** The prior decision for a header (charged: one planAR2 per template, the averaging, the comparison). */
export function priorDecisionAR4(meter: MeterAR3, evidence: EvidenceAR2, learning: LearningAR2, header: { shape: Shape; profile: string }, templates: readonly Positions[], permitted: readonly ScaleAction[]): PriorDecisionAR4 {
  const tasks = header.shape.runs * header.shape.epochsPerRun * header.shape.tasksPerEpoch;
  const perTemplate: Record<string, number>[] = [];
  let replays = 0;
  for (const template of templates) {
    const planned = planAR2(meter, evidence, learning, { plan: symbolicPlanOf(template, tasks), shape: header.shape, profile: header.profile }, permitted);
    replays += planned.decision.replays;
    const costs: Record<string, number> = {};
    for (const candidate of planned.raw) if (candidate.blocks.length === 1) costs[candidate.blocks[0]!.action] = learning.corrected(candidate.blocks[0]!.action, candidate.blocks[0]!.predicted);
    perTemplate.push(costs);
  }
  const scales = permitted.filter((action) => perTemplate.every((costs) => costs[action] !== undefined));
  const expected: Record<string, number> = {};
  for (const action of scales) expected[action] = Math.round(perTemplate.reduce((sum, costs) => sum + costs[action]!, 0) / perTemplate.length);
  meter.charge("decision", "workspace-A", `prior: average ${templates.length} template prices for ${scales.length} scales`, templates.length * scales.length + scales.length, 0);
  let best = scales[0]!;
  for (const action of scales.slice(1)) if (expected[action]! < expected[best]!) best = action;
  meter.charge("decision", "workspace-A", `prior: compare ${scales.length} expected costs (strict less-than)`, scales.length, 0);
  const bound = Math.max(...perTemplate.map((costs) => costs[best]!)) + BOUND_D_AR4;
  const block = { fromRun: 0, toRun: header.shape.runs, action: best, predicted: expected[best]!, corrected: expected[best]! };
  const candidate = { blocks: [block], cost: block.corrected, boundary: null };
  const decision: Decision = { blocks: [block], candidates: scales.length, replays, best: candidate, bestSingle: candidate, refused: null, descriptorSha256: sha256Text(stableJson({ header, templates })) };
  return { decision, expected, perTemplate, bound };
}

// ---------------------------------------------------------------------------
// Observation records

export const OBSERVATION_HEADER_WORDS = 3;
export const OBSERVATION_CHECK_WORDS = 2;
const MOD = 65521;

/** Reconstruct the symbolic plan from verified task inputs: per position, child inputs numbered in first-seen order. */
export function reconstructPlanAR4(tasks: readonly V13Task[]): string[][] {
  const tables = [0, 1, 2, 3].map(() => new Map<string, number>());
  return tasks.map((task) => task.childSignatures.map((signature, position) => {
    const table = tables[position]!;
    if (!table.has(signature)) table.set(signature, table.size);
    return `o${table.get(signature)!}`;
  }));
}

/** Charge for reconstructing a plan: per child input, read its verified port word, hash, one table lookup, one symbol write. */
export const reconstructCost = (tasks: number) => ({ totalOps: 4 * 4 * tasks, memoryOps: 4 * tasks });

const checks = (data: readonly number[]): [number, number] => {
  let a = 1;
  let b = 0;
  for (const word of data) { a = (a + word) % MOD; b = (b + a) % MOD; }
  return [a, b];
};

export function encodeObservationAR4(slot: number, repeat: number, plan: readonly (readonly string[])[]): number[] {
  const data = [slot, repeat, plan.length, ...plan.flatMap((keys) => keys.map((key) => Number(key.slice(1))))];
  return [...data, ...checks(data)];
}

export function decodeObservationAR4(words: readonly number[]): { slot: number; repeat: number; plan: string[][] } | null {
  if (words.length < OBSERVATION_HEADER_WORDS + OBSERVATION_CHECK_WORDS) return null;
  const data = words.slice(0, -OBSERVATION_CHECK_WORDS);
  const [a, b] = checks(data);
  if (a !== words[words.length - 2] || b !== words[words.length - 1]) return null;
  const [slot, repeat, tasks] = data as [number, number, number];
  if (data.length !== OBSERVATION_HEADER_WORDS + 4 * tasks) return null;
  const plan = Array.from({ length: tasks }, (_, g) => data.slice(OBSERVATION_HEADER_WORDS + 4 * g, OBSERVATION_HEADER_WORDS + 4 * g + 4).map((n) => `o${n}`));
  return { slot, repeat, plan };
}

export const observationWriteCost = (words: number) => ({ totalOps: 2 * words, memoryOps: words });
export const observationReadCost = (words: number) => ({ totalOps: 2 * words + 2, memoryOps: words });

// ---------------------------------------------------------------------------
// Warm continuation pricing (both arms)

export type WarmPriceAR4 = { readonly predicted: number; readonly bound: number; readonly source: "summary" | "window"; readonly hypotheses: number; readonly prices: readonly number[] };

/** Expected warm price over plan hypotheses x {same, new} recurrence (no summary entry), or the AR-3a summary entry + D. */
export function priceWarmAR4(meter: MeterAR3, prices: NonNullable<ReturnType<EvidenceAR2["pricesFor"]>>, summary: SummaryEntries | null, hypotheses: readonly (readonly (readonly string[])[])[], shape: Shape, scale: MemoryScale, label: string): WarmPriceAR4 {
  const viaSummary = priceWarmBounded(meter, prices, summary, hypotheses[0]!, shape, scale, "unknown", label);
  if (viaSummary.source === "summary") return { predicted: viaSummary.predicted, bound: viaSummary.predicted + BOUND_D_AR4, source: "summary", hypotheses: 1, prices: [viaSummary.predicted] };
  const all: number[] = [viaSummary.predicted];
  for (const [index, plan] of hypotheses.entries()) for (const belief of ["same-inputs", "new-inputs"] as const) {
    if (index === 0 && belief === "new-inputs") continue;
    all.push(priceWarmBounded(meter, prices, null, plan, shape, scale, belief, `${label} hypothesis ${index}`).predicted);
  }
  meter.charge("decision", "workspace-A", `${label}: expected warm price over ${all.length} (plan, recurrence) hypotheses and their maximum`, 2 * all.length, 0);
  return { predicted: Math.round(all.reduce((sum, value) => sum + value, 0) / all.length), bound: Math.max(...all) + BOUND_D_AR4, source: "window", hypotheses: all.length, prices: all };
}
