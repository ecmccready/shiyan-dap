/**
 * AR-2 autonomous scale policy. Name-blind: the decision function receives only an observable workload descriptor
 * (per task, the four cluster-position input keys; the run shape; the input residue profile). It never receives or
 * reads a family name and never reads the V1.4 frozen per-family choices.
 *
 * Evidence (verified before use, every operation charged):
 *   - the committed V1.4 fixture, re-hashed against its recorded and pinned sha256; its recorded calibration buckets are
 *     turned back into prices with the unchanged V1.4 `calibratedPrices` and must equal the recorded prices;
 *   - the committed AR-1 fixture, re-hashed against its pinned sha256; its recorded memory and coordination ledger gives
 *     the per-block exchange margin used when a plan has more than one block;
 *   - the agents' own verified outcomes (learning state), admitted only after a cross-agent recall verified them.
 *
 * Feature extraction: the unchanged V1.4 symbolic replay (`simulate`) of the observable plan through the mirror of the
 * frozen stores and controller, priced with `priceMemoryArm`. Its planning operations are charged to `decision`.
 * Software operation counts only (proxy, not market price). Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../hash";
import { calibratedPrices, priceMemoryArm, simulate, type Buckets, type Prices, type Shape } from "../virtual-silicon/estimator-v14";
import { DERIVATION_ARITH_PER_PROFILE, DERIVATION_READS_PER_PROFILE } from "../virtual-silicon/benchmark-v14";
import { V14_EVIDENCE_PATH, V14_EVIDENCE_SHA256, shaBlocks } from "./runtime-ar1";
import type { MeterAR2 as Meter } from "./ledger-ar2";

export const AR1_EVIDENCE_PATH = "fixtures/agent-runtime/agent-runtime-ar1.json";
/** The fixture_sha256 recorded in the committed AR-1 fixture. */
export const AR1_EVIDENCE_SHA256 = "d1f3ef1418da62d06aa195994ac504f3fbfd301e5e15c31ba3c5423b298e03b0";

/** The three scales an AR-2 agent may choose, in the fixed tie-break order (simplest first). */
export const SCALES_AR2 = [
  { action: "L0-recompute", arm: "flat-closed-form", level: "L0", label: "optimized L0 (flat + V1.0 formulas)" },
  { action: "L1-reuse", arm: "hierarchical-v1.3-l1", level: "L1", label: "fixed L1 (Level 1 reuse)" },
  { action: "L2-reuse", arm: "hierarchical-v1.3", level: "L2", label: "fixed L2 (Level 1 + Level 2 reuse)" },
] as const;
export type ScaleAction = (typeof SCALES_AR2)[number]["action"];

/** Every constant of the policy. Sealed in the preregistration. */
export const POLICY_CONSTANTS_AR2 = {
  scales: SCALES_AR2.map((item) => item.action),
  tieBreak: "candidates are listed in a fixed order and a later one replaces the current best only when strictly cheaper: first the three whole-schedule candidates (L0-recompute, L1-reuse, L2-reuse), then two-block candidates by boundary (earliest first), prefix scale, then suffix scale, each in the order L0-recompute, L1-reuse, L2-reuse",
  maxSwitchesPerFamily: 1,
  switchPoints: "run boundaries only (the driver persists memory at run ends; a new block starts with cold memory, as the replay assumes)",
  exchangeInputsPerBlock: 4,
  marginRule: "margin = floor((AR-1 memory-write numerator + AR-1 memory-read numerator) x 4 / AR-1 retained child inputs) + floor(AR-1 coordination numerator / 2), read from the verified AR-1 fixture: the expected cost of one more block's retention, recall, and receipt exchange",
  learningRule: "per scale s, M[s] = sum of measured execution numerators and P[s] = sum of the policy's uncorrected predictions over every block whose outcome was verified by a cross-agent recall; a later prediction v for s is corrected to floor(v x M[s] / P[s]) when P[s] > 0, else v",
  planningCharge: "each distinct replay: its planning operations plus 4 plan-key reads per task (memory), plus the priceMemoryArm operations; an L0 price is 2 operations (1 read); each correction 3 operations (2 reads); each candidate compare 1 operation",
  budgetRule: "an order's op budget is the predicted optimized-L0 numerator of its tasks; the gate refuses an order whose corrected prediction exceeds it",
} as const;

export const POLICY_RULE_AR2 =
  "Name-blind autonomous policy. For each workload, Workspace A reads the observable descriptor (per task the four cluster-position input keys, the run shape, the residue profile; never the family name) and replays it with the unchanged V1.4 symbolic estimator: optimized L0 is priced per task, L1-reuse and L2-reuse by replaying the plan through the frozen store and controller mirror and pricing the event counts with prices re-derived from the verified V1.4 calibration buckets. Candidates: one block for the whole schedule at each of the three scales, and every two-block plan that switches scale once at a run boundary (prefix and suffix replayed separately, each starting with cold memory, exactly as a new driver call does). A candidate's cost is the sum of its blocks' corrected predictions plus the AR-1-derived margin for each extra block. The minimum is chosen (a later candidate replaces the best only when strictly cheaper; whole-schedule candidates come first, in the order L0, L1, L2). After each verified block, the measured execution numerator updates the learning state used by every later decision.";

export type Descriptor = { readonly plan: readonly (readonly string[])[]; readonly shape: Shape; readonly profile: string };

type V14Fixture = { fixture_sha256: string; calibration: { profile: string; entries: { action: string; buckets: number[] }[] }[]; prices: { profile: string; prices: Prices; admitted: Record<string, boolean> }[] };
type AR1Fixture = { fixture_sha256: string; ledger: { byComponent: { component: string; numerator: number }[] }; retention: { inputs: number }[] };

function rehash(text: string): { recorded: string; recomputed: string; canonical: string } {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const body = { ...parsed };
  delete body.fixture_sha256;
  const canonical = stableJson(body);
  return { recorded: String(parsed.fixture_sha256), recomputed: sha256Text(canonical), canonical };
}

export type EvidenceRecord = {
  readonly v14: { readonly path: string; readonly recorded: string; readonly recomputed: string; readonly pinned: string; readonly matches: boolean; readonly blocks: number };
  readonly prices: { readonly profile: string; readonly reproduced: boolean; readonly admittedL1: boolean; readonly admittedL2: boolean }[];
  readonly ar1: { readonly path: string; readonly recorded: string; readonly recomputed: string; readonly pinned: string; readonly matches: boolean; readonly blocks: number };
  readonly margin: number;
  readonly marginInputs: { readonly memoryWrite: number; readonly memoryRead: number; readonly coordination: number; readonly retainedInputs: number };
  readonly ok: boolean;
};

/** Verified evidence: V1.4 prices per profile and the AR-1 exchange margin. All charged to `decision` (Workspace A, one time). */
export class EvidenceAR2 {
  readonly record: EvidenceRecord;
  readonly #prices = new Map<string, Prices>();

  constructor(meter: Meter, root: string) {
    const v14Text = readFileSync(join(root, V14_EVIDENCE_PATH), "utf8");
    const v14 = rehash(v14Text);
    const v14Blocks = shaBlocks(Buffer.byteLength(v14.canonical, "utf8"));
    meter.charge("decision", "workspace-A", "verify the V1.4 fixture sha256 (SHA-256 blocks + recorded and pinned 64-digit compares)", v14Blocks + 2 * 64, v14Blocks);
    const v14Parsed = JSON.parse(v14Text) as V14Fixture;
    const v14Ok = v14.recomputed === v14.recorded && v14.recorded === V14_EVIDENCE_SHA256;
    const prices: { profile: string; reproduced: boolean; admittedL1: boolean; admittedL2: boolean }[] = [];
    for (const calibration of v14Parsed.calibration) {
      const bk = (action: string) => calibration.entries.find((entry) => entry.action === action)!.buckets as unknown as Buckets;
      const derived = calibratedPrices({ memoryless: { "L0-recompute": bk("L0-recompute"), "L0-recompute-loops": bk("L0-recompute-loops"), "L2-delegate-recompute": bk("L2-delegate-recompute") }, l1: bk("L1-reuse"), l2: bk("L2-reuse") });
      const recorded = v14Parsed.prices.find((item) => item.profile === calibration.profile);
      const reproduced = recorded !== undefined && stableJson(recorded.prices) === stableJson(derived.prices);
      meter.charge("decision", "workspace-A", `re-derive the ${calibration.profile} prices from the recorded V1.4 calibration buckets and compare with the recorded prices`, DERIVATION_READS_PER_PROFILE + DERIVATION_ARITH_PER_PROFILE, DERIVATION_READS_PER_PROFILE);
      prices.push({ profile: calibration.profile, reproduced, admittedL1: derived.admittedL1, admittedL2: derived.admittedL2 });
      if (v14Ok && reproduced && derived.admittedL1 && derived.admittedL2) this.#prices.set(calibration.profile, derived.prices);
    }
    const ar1Text = readFileSync(join(root, AR1_EVIDENCE_PATH), "utf8");
    const ar1 = rehash(ar1Text);
    const ar1Blocks = shaBlocks(Buffer.byteLength(ar1.canonical, "utf8"));
    meter.charge("decision", "workspace-A", "verify the AR-1 fixture sha256 (SHA-256 blocks + recorded and pinned 64-digit compares)", ar1Blocks + 2 * 64, ar1Blocks);
    const ar1Parsed = JSON.parse(ar1Text) as AR1Fixture;
    const ar1Ok = ar1.recomputed === ar1.recorded && ar1.recorded === AR1_EVIDENCE_SHA256;
    const numeratorOf = (component: string) => ar1Parsed.ledger.byComponent.find((item) => item.component === component)?.numerator ?? 0;
    const marginInputs = { memoryWrite: numeratorOf("memory-write"), memoryRead: numeratorOf("memory-read"), coordination: numeratorOf("coordination"), retainedInputs: ar1Parsed.retention.reduce((sum, item) => sum + item.inputs, 0) };
    const margin = marginInputs.retainedInputs > 0 ? Math.floor(((marginInputs.memoryWrite + marginInputs.memoryRead) * POLICY_CONSTANTS_AR2.exchangeInputsPerBlock) / marginInputs.retainedInputs) + Math.floor(marginInputs.coordination / 2) : 0;
    meter.charge("decision", "workspace-A", "read the AR-1 memory-write, memory-read, coordination numerators and retained-input counts; compute the per-block margin", 5 + 6, 5);
    this.record = {
      v14: { path: V14_EVIDENCE_PATH, recorded: v14.recorded, recomputed: v14.recomputed, pinned: V14_EVIDENCE_SHA256, matches: v14Ok, blocks: v14Blocks },
      prices,
      ar1: { path: AR1_EVIDENCE_PATH, recorded: ar1.recorded, recomputed: ar1.recomputed, pinned: AR1_EVIDENCE_SHA256, matches: ar1Ok, blocks: ar1Blocks },
      margin,
      marginInputs,
      ok: v14Ok && ar1Ok && prices.length > 0 && prices.every((item) => item.reproduced && item.admittedL1 && item.admittedL2) && margin > 0,
    };
  }

  pricesFor(profile: string): Prices | null {
    return this.#prices.get(profile) ?? null;
  }
}

/** Learning state: measured vs predicted execution numerators per scale, from cross-agent verified blocks only. */
export class LearningAR2 {
  readonly measured: Record<ScaleAction, number> = { "L0-recompute": 0, "L1-reuse": 0, "L2-reuse": 0 };
  readonly predicted: Record<ScaleAction, number> = { "L0-recompute": 0, "L1-reuse": 0, "L2-reuse": 0 };
  readonly updates: { readonly scale: ScaleAction; readonly predicted: number; readonly measured: number; readonly block: string }[] = [];

  /** Admit one verified block: 2 reads, 2 adds, 2 writes. */
  admit(meter: Meter, scale: ScaleAction, predicted: number, measured: number, block: string): void {
    this.measured[scale] += measured;
    this.predicted[scale] += predicted;
    this.updates.push({ scale, predicted, measured, block });
    meter.charge("learning", "workspace-A", `learning update from ${block}: M[${scale}] += ${measured}, P[${scale}] += ${predicted}`, 6, 4);
  }

  corrected(scale: ScaleAction, value: number): number {
    const p = this.predicted[scale];
    return p > 0 ? Math.floor((value * this.measured[scale]) / p) : value;
  }

  snapshot() {
    return { measured: { ...this.measured }, predicted: { ...this.predicted } };
  }
}

export type BlockPlan = { readonly fromRun: number; readonly toRun: number; readonly action: ScaleAction; readonly predicted: number; readonly corrected: number };
export type Candidate = { readonly blocks: readonly BlockPlan[]; readonly cost: number; readonly boundary: number | null };
export type Decision = { readonly blocks: readonly BlockPlan[]; readonly candidates: number; readonly replays: number; readonly best: Candidate; readonly bestSingle: Candidate; readonly refused: string | null; readonly descriptorSha256: string };

/**
 * The decision function. Receives the descriptor only (no family name). Every replay, price, correction, and compare is charged
 * to `decision` (Workspace A); reading the learning state is charged to `learning`.
 */
export function decide(meter: Meter, evidence: EvidenceAR2, learning: LearningAR2, descriptor: Descriptor): Decision {
  const { plan, shape, profile } = descriptor;
  const descriptorSha256 = sha256Text(stableJson({ plan, shape, profile }));
  const perRun = shape.epochsPerRun * shape.tasksPerEpoch;
  const prices = evidence.pricesFor(profile);
  meter.charge("decision", "workspace-A", "read the observable descriptor header (runs, epochs per run, tasks per epoch, profile) and look up the verified prices", 5, 5);
  if (!evidence.record.ok || prices === null || plan.length !== shape.runs * perRun) {
    const block: BlockPlan = { fromRun: 0, toRun: shape.runs, action: "L0-recompute", predicted: 0, corrected: 0 };
    const fallback = { blocks: [block], cost: 0, boundary: null };
    return { blocks: [block], candidates: 0, replays: 0, best: fallback, bestSingle: fallback, refused: "no verified evidence for this descriptor: optimized L0 (no memory) by rule", descriptorSha256 };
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
  const scales = SCALES_AR2.map((item) => item.action);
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
  return { blocks: best.blocks, candidates: candidates.length, replays, best, bestSingle, refused: null, descriptorSha256 };
}
