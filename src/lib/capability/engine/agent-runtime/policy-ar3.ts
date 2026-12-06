/**
 * AR-3 multi-agent policy, on top of the unchanged AR-2 policy. Name-blind: Workspace A sees, per slot of the repeated
 * batch, the slot position and the observable descriptor (per task the four cluster-position keys, the shape, the
 * residue profile); never a slot name and never a seed.
 *
 * Cold plans are the AR-2 policy's plans. `planAR2` is the AR-2 `decide` with the scale set as a parameter (identical
 * code path and charges; the run asserts, on a scratch meter, that with all three scales it returns exactly what the
 * sealed `decide` returns and charges exactly the same entries). It also returns every candidate's raw prediction so a
 * verified decision record can be re-used: `reselect` re-applies the current learned corrections to the stored raw
 * predictions and re-runs the compare, which is the AR-2 decision without its replays.
 *
 * New in AR-3:
 *   - warm continuation: an agent that executed a slot's whole repeat at a memory scale (L1 or L2) keeps that driver
 *     memory (persisted at the run end, in its own private namespace) and may run the slot's next repeat as further runs
 *     of the same memory lifetime. Its cost is predicted with the unchanged V1.4 `simulate` over the chain's symbolic plan;
 *   - learning: per slot, a belief about whether the next repeat re-uses the previous repeat's inputs (not knowable from
 *     the plan: keys are workload-local symbols), measured by a verified recall probe against the slot's shared record;
 *     per memory scale, measured-over-predicted corrections of warm predictions (admitted only when the probe confirmed
 *     the belief used);
 *   - budget allocation: a per-repeat envelope split between the agents by a fixed rule.
 * Software operation counts only (proxy, not market price). Does not write Level 4.
 */
import { sha256Text, stableJson } from "../hash";
import { priceMemoryArm, simulate, type Prices, type Shape } from "../virtual-silicon/estimator-v14";
import type { MeterAR2 } from "./ledger-ar2";
import type { MeterAR3 } from "./ledger-ar3";
import { SCALES_AR2, type BlockPlan, type Candidate, type Decision, type Descriptor, type EvidenceAR2, type LearningAR2, type ScaleAction } from "./policy-ar2";

export type MemoryScale = Exclude<ScaleAction, "L0-recompute">;
export const MEMORY_SCALES_AR3: readonly MemoryScale[] = ["L1-reuse", "L2-reuse"];
export type Belief = "unknown" | "same-inputs" | "new-inputs";

/** Every constant of the AR-3 policy. Sealed in the preregistration. */
export const POLICY_CONSTANTS_AR3 = {
  coldPlan: "the AR-2 policy (decide) unchanged: whole-schedule candidates at each permitted scale and every two-block plan that switches scale once at a run boundary, plus the AR-1-derived margin per extra block; strict less-than keeps the earlier, simpler candidate",
  decisionReuse: "a slot's decision record (descriptor words and every candidate's raw predictions) is written to shared/plans/<slot position> only after every block of that plan was bit-exact and its measured execution equalled its prediction. In a later repeat Workspace A reads the record and compares the new descriptor with it word by word (5 header words + 4 keys per task; each word 2 reads and 1 compare); if every word matches, it re-applies the current learned corrections to the stored raw predictions and re-runs the compare (the AR-2 decision without replays); otherwise it calls the AR-2 policy",
  warmCandidate: "one warm-continuation candidate per slot when an agent holds that slot's memory at a memory scale (the previous repeat of the slot ran as one whole-repeat block at that scale on that agent and was bit-exact): predicted cost = simulate(chain plan + this repeat's plan) - simulate(chain plan), priced with the verified V1.4 prices, then corrected by the learned warm correction for that scale",
  chainSymbols: "the chain's symbolic plan tags each repeat's keys with a generation: a repeat gets the previous repeat's generation when inputs were measured (or are believed) to be the same, and a new generation otherwise",
  prior: "with no measured transition for a slot, its next repeat is assumed to use new inputs (keys are workload-local; nothing in the plan says otherwise)",
  choice: "the warm candidate replaces the cold plan only when its corrected prediction is strictly lower; ties keep the cold plan",
  probe: "after a whole-repeat block at a memory scale whose slot already has a shared record from the previous repeat, the executing agent recalls the previous repeat's shared record with this repeat's last-task 4 child inputs (unchanged AR-1 recall: store gates and a pure V0 audit of every served child). Measured transition = same inputs when hits = served = 4 with no rejection and 4 bit-exact, else new inputs. Belief for the next repeat = the latest measured transition",
  sharedRecord: "after the probe, Workspace A copies the executor's retained .self() image (the block's last task, AR-1 retain, audited against the pure V0 reference) into shared/experience/<slot position>, one word read and one word written per image word",
  warmCorrection: "per memory scale s: Mw[s] = sum of measured warm execution numerators, Pw[s] = sum of their uncorrected predictions, over warm blocks whose belief was confirmed by the probe of the same repeat; a warm prediction v is corrected to floor(v x Mw[s] / Pw[s]) when Pw[s] > 0, else v",
  allocation: "per repeat, envelope E = sum over slots of tasks x verified optimized-L0 price (what all-L0 execution of the repeat is predicted to cost); agent-1 receives ceil(E/2), agent-2 floor(E/2). An order is admitted when its corrected prediction is at most the executing agent's remaining allocation; otherwise Workspace A moves the shortfall from the other agent's remaining allocation (a transfer); if the two remainders together do not cover it, the order is refused and replaced by optimized L0 on the least-loaded agent. After execution the agent's allocation is debited by the measured numerator; a measured numerator above the order's prediction is an overrun (counted)",
  delegation: "a warm block goes to the agent holding the slot's memory (evidence affinity: the memory is private and cannot move). A cold block goes to the least-loaded permitted agent (ties: agent-1). After an agent fault, a cold block is reassigned to the least-loaded other permitted agent (else the same agent restarts); a warm block restarts on its holder from the memory persisted at the start of the repeat",
  planningCharge: "each simulate: its planning operations plus 4 plan-key reads per task (memory) plus the priceMemoryArm operations; each correction 3 operations (2 reads); each compare 1 operation",
} as const;

export const POLICY_RULE_AR3 =
  "Workspace A receives the batch's slots in order, every repeat. For each slot it obtains the cold plan from the AR-2 policy (or, from the slot's second repeat on, from the slot's verified decision record when the descriptor matches word for word), prices one warm-continuation candidate when an agent holds the slot's memory at a memory scale, and chooses the cheaper (ties: cold). The warm prediction depends on a learned belief: whether the slot's next repeat re-uses the previous repeat's inputs. The plan cannot show this; it is measured after each memory-scale repeat by a verified recall probe of the slot's shared record, and the prior is 'new inputs'. Workspace A delegates by memory affinity, load, and permission, and allocates a per-repeat budget envelope between the agents by a fixed rule.";

// ---------------------------------------------------------------------------
// The AR-2 policy with the scale set as a parameter

export type RawCandidate = { readonly blocks: readonly { readonly fromRun: number; readonly toRun: number; readonly action: ScaleAction; readonly predicted: number }[]; readonly boundary: number | null };
export type PlannedAR2 = { readonly decision: Decision; readonly raw: readonly RawCandidate[]; readonly margin: number };

/** AR-2 `decide`, verbatim, over the permitted scales (in the AR-2 tie-break order). */
export function planAR2(meterIn: MeterAR2 | MeterAR3, evidence: EvidenceAR2, learning: LearningAR2, descriptor: Descriptor, permitted: readonly ScaleAction[]): PlannedAR2 {
  const meter = meterIn as MeterAR2;
  const { plan, shape, profile } = descriptor;
  const descriptorSha256 = sha256Text(stableJson({ plan, shape, profile }));
  const perRun = shape.epochsPerRun * shape.tasksPerEpoch;
  const prices = evidence.pricesFor(profile);
  meter.charge("decision", "workspace-A", "read the observable descriptor header (runs, epochs per run, tasks per epoch, profile) and look up the verified prices", 5, 5);
  if (!evidence.record.ok || prices === null || plan.length !== shape.runs * perRun) {
    const block: BlockPlan = { fromRun: 0, toRun: shape.runs, action: "L0-recompute", predicted: 0, corrected: 0 };
    const fallback = { blocks: [block], cost: 0, boundary: null };
    return { decision: { blocks: [block], candidates: 0, replays: 0, best: fallback, bestSingle: fallback, refused: "no verified evidence for this descriptor: optimized L0 (no memory) by rule", descriptorSha256 }, raw: [], margin: evidence.record.margin };
  }
  meter.charge("learning", "workspace-A", "read the learning state (M and P for three scales)", 6, 6);
  const cache = new Map<string, number>();
  let replays = 0;
  const predict = (action: ScaleAction, fromRun: number, toRun: number): number => {
    const key = `${action}:${fromRun}:${toRun}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const tasks = (toRun - fromRun) * perRun;
    let value: number;
    if (action === "L0-recompute") {
      value = tasks * prices.perTask["L0-recompute"]!;
      meter.charge("decision", "workspace-A", `price optimized L0 for runs ${fromRun}-${toRun - 1} (${tasks} tasks)`, 2, 1);
    } else {
      const recursion = action === "L2-reuse";
      const counts = simulate(plan.slice(fromRun * perRun, toRun * perRun), { runs: toRun - fromRun, epochsPerRun: shape.epochsPerRun, tasksPerEpoch: shape.tasksPerEpoch }, recursion);
      const priced = priceMemoryArm(counts, prices, recursion);
      value = priced.value;
      replays += 1;
      meter.charge("decision", "workspace-A", `replay the plan for ${action} over runs ${fromRun}-${toRun - 1} (${tasks} tasks): planning ops + plan-key reads + pricing`, counts.planningOps + 4 * tasks + priced.ops, 4 * tasks);
    }
    cache.set(key, value);
    return value;
  };
  const block = (action: ScaleAction, fromRun: number, toRun: number): BlockPlan => {
    const predicted = predict(action, fromRun, toRun);
    const corrected = learning.corrected(action, predicted);
    meter.charge("decision", "workspace-A", `apply the learned correction for ${action}`, 3, 2);
    return { fromRun, toRun, action, predicted, corrected };
  };
  const scales = SCALES_AR2.map((item) => item.action).filter((action) => permitted.includes(action));
  const candidates: Candidate[] = [];
  for (const action of scales) {
    const only = block(action, 0, shape.runs);
    candidates.push({ blocks: [only], cost: only.corrected, boundary: null });
  }
  for (let boundary = 1; boundary < shape.runs; boundary += 1) {
    for (const first of scales) for (const second of scales) {
      if (first === second) continue;
      const a = block(first, 0, boundary);
      const b = block(second, boundary, shape.runs);
      candidates.push({ blocks: [a, b], cost: a.corrected + b.corrected + evidence.record.margin, boundary });
      meter.charge("decision", "workspace-A", "sum a two-block candidate and add the margin", 2, 0);
    }
  }
  let best = candidates[0]!;
  for (const candidate of candidates.slice(1)) if (candidate.cost < best.cost) best = candidate;
  meter.charge("decision", "workspace-A", `compare ${candidates.length} candidates (strict less-than keeps the earlier, simpler candidate on ties)`, candidates.length, 0);
  let bestSingle = candidates[0]!;
  for (const candidate of candidates.slice(1, scales.length)) if (candidate.cost < bestSingle.cost) bestSingle = candidate;
  const raw = candidates.map((candidate) => ({ blocks: candidate.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action, predicted: item.predicted })), boundary: candidate.boundary }));
  return { decision: { blocks: best.blocks, candidates: candidates.length, replays, best, bestSingle, refused: null, descriptorSha256 }, raw, margin: evidence.record.margin };
}

/** The AR-2 decision from a verified decision record: re-apply the current corrections to the stored raw predictions and re-run the compare (same charges as `decide` minus its replays and prices). */
export function reselect(meterIn: MeterAR3, learning: LearningAR2, record: PlannedAR2, descriptorSha256: string): Decision {
  const meter = meterIn;
  meter.charge("learning", "workspace-A", "read the learning state (M and P for three scales)", 6, 6);
  const candidates: Candidate[] = record.raw.map((candidate) => {
    const blocks = candidate.blocks.map((item) => {
      meter.charge("decision", "workspace-A", `apply the learned correction for ${item.action}`, 3, 2);
      return { ...item, corrected: learning.corrected(item.action, item.predicted) };
    });
    if (blocks.length > 1) meter.charge("decision", "workspace-A", "sum a two-block candidate and add the margin", 2, 0);
    return { blocks, cost: blocks.reduce((sum, item) => sum + item.corrected, 0) + (blocks.length - 1) * record.margin, boundary: candidate.boundary };
  });
  let best = candidates[0]!;
  for (const candidate of candidates.slice(1)) if (candidate.cost < best.cost) best = candidate;
  meter.charge("decision", "workspace-A", `compare ${candidates.length} candidates (strict less-than keeps the earlier, simpler candidate on ties)`, candidates.length, 0);
  const singles = candidates.filter((candidate) => candidate.boundary === null);
  let bestSingle = singles[0]!;
  for (const candidate of singles.slice(1)) if (candidate.cost < bestSingle.cost) bestSingle = candidate;
  return { blocks: best.blocks, candidates: candidates.length, replays: 0, best, bestSingle, refused: null, descriptorSha256 };
}

/** Words of a decision record: 5 header words, 4 keys per task, and 4 words (from, to, action, prediction) per candidate block. */
export function recordWords(descriptor: Descriptor, record: PlannedAR2): number {
  return 5 + 4 * descriptor.plan.length + record.raw.reduce((sum, candidate) => sum + 4 * candidate.blocks.length, 0);
}

// ---------------------------------------------------------------------------
// Warm continuation

/** A chain: the symbolic plan of the repeats already run in one memory lifetime, each repeat's keys tagged with its input generation. */
export type ChainPlan = { readonly symbols: readonly (readonly string[])[]; readonly runs: number; readonly lastGeneration: number };

export const tagged = (plan: readonly (readonly string[])[], generation: number): string[][] => plan.map((keys) => keys.map((key) => `g${generation}:${key}`));

/** Predicted execution numerator of one more repeat in the chain (uncorrected), and the operations to compute it (two simulates, charged by the caller). */
export function predictWarm(meter: MeterAR3, prices: Prices, chain: ChainPlan, plan: readonly (readonly string[])[], shape: Shape, scale: MemoryScale, belief: Belief, slotLabel: string): { predicted: number; generation: number } {
  const recursion = scale === "L2-reuse";
  const generation = belief === "same-inputs" ? chain.lastGeneration : chain.lastGeneration + 1;
  const prefix = chain.symbols;
  const full = [...prefix, ...tagged(plan, generation)];
  const runsPrefix = chain.runs;
  const runsFull = chain.runs + shape.runs;
  const a = simulate(prefix, { runs: runsPrefix, epochsPerRun: shape.epochsPerRun, tasksPerEpoch: shape.tasksPerEpoch }, recursion);
  const pa = priceMemoryArm(a, prices, recursion);
  meter.charge("decision", "workspace-A", `${slotLabel}: replay the held memory's chain for ${scale} (${prefix.length} tasks): planning ops + plan-key reads + pricing`, a.planningOps + 4 * prefix.length + pa.ops, 4 * prefix.length);
  const b = simulate(full, { runs: runsFull, epochsPerRun: shape.epochsPerRun, tasksPerEpoch: shape.tasksPerEpoch }, recursion);
  const pb = priceMemoryArm(b, prices, recursion);
  meter.charge("decision", "workspace-A", `${slotLabel}: replay the chain plus this repeat for ${scale} (${full.length} tasks, belief: ${belief}): planning ops + plan-key reads + pricing`, b.planningOps + 4 * full.length + pb.ops, 4 * full.length);
  meter.charge("decision", "workspace-A", `${slotLabel}: subtract the two chain prices`, 1, 0);
  return { predicted: pb.value - pa.value, generation };
}

// ---------------------------------------------------------------------------
// Learning state

export type Revision = { readonly repeat: number; readonly slot: number; readonly belief: Belief; readonly chosen: string; readonly priorChoice: string; readonly reason: string };

export class LearningAR3 {
  readonly beliefs = new Map<number, { belief: Belief; measuredAt: number }>();
  readonly warmMeasured: Record<MemoryScale, number> = { "L1-reuse": 0, "L2-reuse": 0 };
  readonly warmPredicted: Record<MemoryScale, number> = { "L1-reuse": 0, "L2-reuse": 0 };
  readonly observations: { readonly repeat: number; readonly slot: number; readonly transition: Belief; readonly hits: number; readonly served: number }[] = [];
  readonly warmUpdates: { readonly repeat: number; readonly slot: number; readonly scale: MemoryScale; readonly predicted: number; readonly measured: number }[] = [];

  belief(meter: MeterAR3, slot: number): Belief {
    meter.charge("learning", "workspace-A", `read the belief for slot ${slot}`, 2, 2);
    return this.beliefs.get(slot)?.belief ?? "unknown";
  }

  observe(meter: MeterAR3, repeat: number, slot: number, transition: Belief, hits: number, served: number): void {
    this.beliefs.set(slot, { belief: transition, measuredAt: repeat });
    this.observations.push({ repeat, slot, transition, hits, served });
    meter.charge("learning", "workspace-A", `slot ${slot} repeat ${repeat}: measured transition ${transition} (${hits}/${served} verified hits); write the belief`, 4, 2);
  }

  correctedWarm(meter: MeterAR3, scale: MemoryScale, value: number): number {
    meter.charge("learning", "workspace-A", `read the warm correction for ${scale} and apply it`, 5, 2);
    const p = this.warmPredicted[scale];
    return p > 0 ? Math.floor((value * this.warmMeasured[scale]) / p) : value;
  }

  admitWarm(meter: MeterAR3, repeat: number, slot: number, scale: MemoryScale, predicted: number, measured: number): void {
    this.warmMeasured[scale] += measured;
    this.warmPredicted[scale] += predicted;
    this.warmUpdates.push({ repeat, slot, scale, predicted, measured });
    meter.charge("learning", "workspace-A", `warm learning update from slot ${slot} repeat ${repeat}: Mw[${scale}] += ${measured}, Pw[${scale}] += ${predicted}`, 6, 4);
  }

  snapshot() {
    return { beliefs: Object.fromEntries([...this.beliefs].map(([slot, item]) => [String(slot), item])), warmMeasured: { ...this.warmMeasured }, warmPredicted: { ...this.warmPredicted } };
  }
}

// ---------------------------------------------------------------------------
// Budget allocation

export function allocate(meter: MeterAR3, envelopeTerms: readonly { tasks: number; price: number }[], repeat: number): { envelope: number; allocation: Map<string, number> } {
  let envelope = 0;
  for (const term of envelopeTerms) envelope += term.tasks * term.price;
  meter.charge("allocation", "workspace-A", `repeat ${repeat}: envelope = sum of tasks x optimized-L0 price over ${envelopeTerms.length} slots (2 reads, 1 multiply, 1 add each)`, 4 * envelopeTerms.length, 2 * envelopeTerms.length);
  const allocation = new Map<string, number>([["agent-1", Math.ceil(envelope / 2)], ["agent-2", Math.floor(envelope / 2)]]);
  meter.charge("allocation", "workspace-A", `repeat ${repeat}: split the envelope (halve, ceil, floor) and write two allocation words`, 5, 2);
  return { envelope, allocation };
}
