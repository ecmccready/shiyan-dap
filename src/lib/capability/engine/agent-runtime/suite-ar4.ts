/**
 * AR-4 workload sequence. No new geometry: every task is the V1.0 16-cell supercluster task and every input rule is an
 * AR-2 rule. Six slots run back to back as one batch, the batch REPEATED R = 6 times. Three slots are STREAMED: Workspace A
 * receives only their header (runs, epochs per run, tasks per epoch, profile), byte-identical for all three; the symbolic
 * plan (which child input recurs where) is hidden from the AR-4 runtime and can only be learned from verified outcomes.
 * The other three are PLANNED (the AR-3a observable plan) and keep AR-3a structures on fresh seeds. Written from
 * structural reasons only (recorded per slot); not run, simulated, or priced before the preregistration was sealed.
 * Fresh seeds only (prefix 2419, never used anywhere in the repository or its history). Does not write Level 4.
 */
import type { VertexFeatures } from "../virtual-silicon/cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "../virtual-silicon/suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "../virtual-silicon/cluster-v08";
import { featuresForUnit, type ResidueProfile } from "../virtual-silicon/suite-v08";
import type { CellInputV10 } from "../virtual-silicon/suite-v10";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import type { SourceAR2 } from "./suite-ar2";

export const REPEATS_AR4 = 6;
export const TASKS_PER_EPOCH_AR4 = 4;
export const SEED_BASE_AR4 = 24190003;
export const SEED_STEP_AR4 = 10;

export type Positions = readonly [SourceAR2, SourceAR2, SourceAR2, SourceAR2];

/** Which seed set a repeat uses: "same" (one set for all repeats), "new" (a new set every repeat), or "same-then-new" (one set for repeats 1..switchAt-1, then a new set every repeat). */
export type SeedPolicyAR4 = { readonly kind: "same" } | { readonly kind: "new" } | { readonly kind: "same-then-new"; readonly switchAt: number };

export type SlotSpecAR4 = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly shape: Shape;
  readonly positions: Positions;
  /** A structure change: from repeat `from` the positions become `positions`. */
  readonly regime: { readonly from: number; readonly positions: Positions } | null;
  readonly seedPolicy: SeedPolicyAR4;
  readonly streamed: boolean;
  readonly kind: "hidden-reuse" | "hidden-none" | "hidden-regime-change" | "planned-reuse" | "planned-level0";
  readonly structuralReason: string;
  readonly analyticPrediction: string;
};

const pos4 = (make: (c: number) => SourceAR2): Positions => [make(0), make(1), make(2), make(3)];
const shape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: TASKS_PER_EPOCH_AR4 });
const smallCycle = pos4((c) => ({ kind: "cycle", pool: 10, mult: 1, shift: c }));
const cycle8 = pos4((c) => ({ kind: "cycle", pool: 8, mult: 1, shift: c }));
const fresh = pos4(() => ({ kind: "fresh" }));
const STREAM_SHAPE = shape(1, 16);

/** The pre-declared slots, in the order Workspace A receives them within every repeat. */
export const SLOTS_AR4: readonly SlotSpecAR4[] = [
  {
    id: "b-same-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    regime: null,
    seedPolicy: { kind: "same" },
    streamed: false,
    kind: "planned-reuse",
    structuralReason: "PLANNED. AR-3a's a-same-small-cycle structure on fresh seeds: 80 tasks; each position cycles through 10 inputs (shift c). The same seeds every repeat. Its plan is visible to every system, so the AR-4 structure learner has nothing to learn here; it measures the inherited AR-3a behaviour inside the AR-4 runtime.",
    analyticPrediction: "From AR-3/AR-3a (same structure; costs depend on seeds only through recurrence): L2 cold at repeat 1 (192722), held memory from repeat 2 (149938 with recurring inputs).",
  },
  {
    id: "b-new-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    regime: null,
    seedPolicy: { kind: "new" },
    streamed: false,
    kind: "planned-reuse",
    structuralReason: "PLANNED. AR-3a's a-new-small-cycle structure on fresh seeds: byte-identical descriptor to b-same-small-cycle with new seeds every repeat.",
    analyticPrediction: "From AR-3/AR-3a: L2 cold, then held memory every repeat with new inputs (157658 rising by at most 1260 per repeat).",
  },
  {
    id: "b-stream-reuse",
    profile: "compact",
    shape: STREAM_SHAPE,
    positions: cycle8,
    regime: null,
    seedPolicy: { kind: "same" },
    streamed: true,
    kind: "hidden-reuse",
    structuralReason: "STREAMED (hidden feature: within-repeat reuse). 64 tasks; each position cycles through 8 inputs (shift c), every input seen 8 times per repeat. The header is byte-identical to b-stream-none and b-stream-regime, so before any verified outcome no rule can tell them apart. The same seeds every repeat. Learning should switch this slot toward reuse.",
    analyticPrediction: "Qualitative, from the smoke shape S-cycle6-48 only (not this slot): a small cycle at this size makes a memory scale cheaper than optimized L0 cold and a held memory cheaper again, so once the plan is learned from repeat 1 the learning arm should choose memory (repeat 2) and then hold it; the control keeps the prior choice. If the prior's expected cost already picks a memory scale, there is nothing to switch and no learning-change case is expected here.",
  },
  {
    id: "b-stream-none",
    profile: "compact",
    shape: STREAM_SHAPE,
    positions: fresh,
    regime: null,
    seedPolicy: { kind: "new" },
    streamed: true,
    kind: "hidden-none",
    structuralReason: "STREAMED (hidden feature absent). Same header; a new input on every task and new seeds every repeat, so nothing recurs. The prior should already be right here (optimized L0); learning should NOT switch, and any switch is reported as a learning-changed decision even if it makes things worse.",
    analyticPrediction: "Qualitative, from smoke S-distinct-24 only: with no reuse a memory scale costs about twice optimized L0, so the learned plan should confirm L0; no change versus the control is expected, and the learning arm pays its observation cost here for nothing.",
  },
  {
    id: "b-stream-regime",
    profile: "compact",
    shape: STREAM_SHAPE,
    positions: cycle8,
    regime: { from: 4, positions: fresh },
    seedPolicy: { kind: "same-then-new", switchAt: 4 },
    streamed: true,
    kind: "hidden-regime-change",
    structuralReason: "STREAMED (regime change; learning can be misled). Same header; repeats 1-3 are b-stream-reuse's structure on their own seeds (same seeds for repeats 1-3); from repeat 4 every task carries a new input on new seeds every repeat. A belief learned in repeats 1-3 predicts reuse that is gone at repeat 4; the assignment bound (budget refusal) and the next observation are what limit the damage.",
    analyticPrediction: "Qualitative: repeats 2-3 as b-stream-reuse; at repeat 4 the learning arm acts on a stale belief (memory) on inputs that never recur, its measured spend should exceed the declared bound, the order is cut and refused, the work redone at optimized L0, and the repeat-4 verified outcome then re-teaches L0 for repeats 5-6. Repeat 4 is expected to cost the learning arm more than the control.",
  },
  {
    id: "b-fresh-wide",
    profile: "compact",
    shape: shape(1, 30),
    positions: fresh,
    regime: null,
    seedPolicy: { kind: "same" },
    streamed: false,
    kind: "planned-level0",
    structuralReason: "PLANNED. AR-3a's a-fresh-wide structure on fresh seeds: 120 tasks, a new input on every task. The declared agent fault F1 is placed here (repeat 2).",
    analyticPrediction: "From AR-3/AR-3a: optimized L0 every repeat; no memory carried.",
  },
];

export const TASKS_AR4 = (spec: SlotSpecAR4) => spec.shape.runs * spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;

export function slotForAR4(id: string, specs: readonly SlotSpecAR4[] = SLOTS_AR4): SlotSpecAR4 {
  const found = specs.find((item) => item.id === id);
  if (!found) throw new Error(`unknown AR-4 slot ${id}`);
  return found;
}

export const positionsAt = (spec: SlotSpecAR4, repeat: number): Positions => (spec.regime && repeat >= spec.regime.from ? spec.regime.positions : spec.positions);

function memberOf(source: SourceAR2, g: number): number {
  switch (source.kind) {
    case "cycle":
      return (source.mult * g + source.shift) % source.pool;
    case "bounce": {
      const period = 2 * (source.pool - 1);
      const t = (g + source.phase) % period;
      return t < source.pool ? t : period - t;
    }
    case "hold":
      return Math.floor(g / source.hold) % source.pool;
    case "echo":
      return Math.floor(g / (2 * source.distance)) * source.distance + (g % source.distance);
    case "fresh":
      return g;
  }
}

type PositionInput = { readonly key: string; readonly source: "pool" | "fresh"; readonly member: number };

function planPositions(positions: Positions, tasks: number): readonly (readonly PositionInput[])[] {
  return Array.from({ length: tasks }, (_, g) => positions.map((source) => {
    const member = memberOf(source, g);
    return source.kind === "fresh" ? { key: `f${member}`, source: "fresh" as const, member } : { key: `p${member}`, source: "pool" as const, member };
  }));
}

/** The symbolic plan of a position-rule set instantiated at a task count (used for slots and for the prior's templates). */
export function symbolicPlanOf(positions: Positions, tasks: number): string[][] {
  return planPositions(positions, tasks).map((plan) => plan.map((item) => item.key));
}

/** The true symbolic plan of one repeat of a slot. Visible to Workspace A only for planned slots; for streamed slots it is given ONLY to the baselines (B1, B2, fixed arms), which are therefore oracle-informed there. */
export function symbolicPlanAR4(id: string, repeat: number, specs: readonly SlotSpecAR4[] = SLOTS_AR4): string[][] {
  const spec = slotForAR4(id, specs);
  return symbolicPlanOf(positionsAt(spec, repeat), TASKS_AR4(spec));
}

function seedsPerSet(spec: SlotSpecAR4): { pool: number; fresh: number } {
  let maxPool = -1;
  let maxFresh = -1;
  for (const positions of spec.regime ? [spec.positions, spec.regime.positions] : [spec.positions]) for (const plan of planPositions(positions, TASKS_AR4(spec))) for (const item of plan) {
    if (item.source === "pool") maxPool = Math.max(maxPool, item.member);
    else maxFresh = Math.max(maxFresh, item.member);
  }
  return { pool: Math.ceil((maxPool + 1) / UNIQUES_PER_SEED), fresh: Math.ceil((maxFresh + 1) / UNIQUES_PER_SEED) };
}

/** The seed set index (0-based, per slot) a repeat (1-based) uses. */
export function seedSetOf(spec: SlotSpecAR4, repeat: number): number {
  switch (spec.seedPolicy.kind) {
    case "same":
      return 0;
    case "new":
      return repeat - 1;
    case "same-then-new":
      return repeat < spec.seedPolicy.switchAt ? 0 : repeat - spec.seedPolicy.switchAt + 1;
  }
}

const setsOf = (spec: SlotSpecAR4, repeats: number) => seedSetOf(spec, repeats) + 1;

/** Seeds needed by a slot list over `repeats` repeats. */
export const seedCountOf = (specs: readonly SlotSpecAR4[], repeats: number) => specs.reduce((sum, spec) => { const n = seedsPerSet(spec); return sum + setsOf(spec, repeats) * (n.pool + n.fresh); }, 0);
export const SEED_COUNT_AR4 = seedCountOf(SLOTS_AR4, REPEATS_AR4);
export const FRESH_SEEDS_AR4: readonly number[] = Array.from({ length: SEED_COUNT_AR4 }, (_, k) => SEED_BASE_AR4 + SEED_STEP_AR4 * k);

/** Seeds of one slot's seed set, carved from the list in slot order, then set order. */
export function seedsForAR4(id: string, set: number, seedList: readonly number[] = FRESH_SEEDS_AR4, specs: readonly SlotSpecAR4[] = SLOTS_AR4, repeats: number = REPEATS_AR4): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const spec of specs) {
    const n = seedsPerSet(spec);
    if (spec.id === id) {
      if (set < 0 || set >= setsOf(spec, repeats)) throw new Error("seed set out of range");
      const seeds = seedList.slice(offset + set * (n.pool + n.fresh), offset + (set + 1) * (n.pool + n.fresh));
      return { pool: seeds.slice(0, n.pool), fresh: seeds.slice(n.pool) };
    }
    offset += setsOf(spec, repeats) * (n.pool + n.fresh);
  }
  throw new Error(`unknown AR-4 slot ${id}`);
}

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("input member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

/** The V1.3 / V1.4 / AR-2 task builder, copied with the AR-4 seeds and task-id prefix. */
function buildTask(instance: string, profile: ResidueProfile, plan: readonly PositionInput[], seeds: { pool: readonly number[]; fresh: readonly number[] }, taskIndex: number, run: number, epoch: number, slot: number): V13Task {
  const cells: CellInputV10[] = [];
  const localSeen = new Set<string>();
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const input = plan[cluster]!;
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      const id = identity(input.source === "fresh" ? seeds.fresh : seeds.pool, input.member);
      const features: VertexFeatures = featuresForUnit(id.seed, id.unique, cluster, cell, profile);
      const signature = features.join(",");
      if (localSeen.has(signature)) throw new Error("a supercluster task repeats a cell signature");
      localSeen.add(signature);
      const index = cluster * CELLS_PER_CHILD + cell;
      cells.push({ cluster, cell, index, features, signature, futureProbe: futureProbeFor(taskIndex * CELL_COUNT + index) });
    }
  }
  if (cells.length !== CELL_COUNT) throw new Error("a supercluster task must hold 16 cells");
  const childSignatures = [0, 1, 2, 3].map((cluster) => cells.filter((cell) => cell.cluster === cluster).map((cell) => cell.signature).join("|"));
  return {
    instance,
    phase: "held-out",
    taskId: `ar4-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
    taskIndex,
    run,
    epoch,
    slot,
    childKeys: plan.map((item) => item.key),
    signature: childSignatures.join("/"),
    childSignatures,
    cells,
  } as V13Task;
}

/** One repeat (1-based) of one slot: its tasks, runs numbered from 0. */
export function buildAR4Repeat(id: string, repeat: number, seedList: readonly number[] = FRESH_SEEDS_AR4, specs: readonly SlotSpecAR4[] = SLOTS_AR4, repeats: number = REPEATS_AR4): readonly V13Task[] {
  const spec = slotForAR4(id, specs);
  const seeds = seedsForAR4(id, seedSetOf(spec, repeat), seedList, specs, repeats);
  const perRun = spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;
  return planPositions(positionsAt(spec, repeat), TASKS_AR4(spec)).map((plan, g) => buildTask(`${id}/q${repeat}`, spec.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / spec.shape.tasksPerEpoch), g % spec.shape.tasksPerEpoch));
}

/** Every repeat of every slot, plus the structural assertions: distinct seeds; two different inputs never share a signature; the three streamed headers are byte-identical. */
export function buildAR4Sequence(seedList: readonly number[] = FRESH_SEEDS_AR4, specs: readonly SlotSpecAR4[] = SLOTS_AR4, repeats: number = REPEATS_AR4): Readonly<Record<string, readonly (readonly V13Task[])[]>> {
  if (seedList.length !== seedCountOf(specs, repeats)) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const headers = new Set(specs.filter((spec) => spec.streamed).map((spec) => JSON.stringify([spec.shape, spec.profile])));
  if (headers.size !== 1) throw new Error("streamed headers must be byte-identical");
  const out: Record<string, (readonly V13Task[])[]> = {};
  const ownerBySignature = new Map<string, string>();
  for (const spec of specs) {
    out[spec.id] = [];
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      const tasks = buildAR4Repeat(spec.id, repeat, seedList, specs, repeats);
      out[spec.id]!.push(tasks);
      const set = seedSetOf(spec, repeat);
      for (const task of tasks) task.childSignatures.forEach((signature, cluster) => {
        const owner = `${spec.id}:${set}:${cluster}:${task.childKeys[cluster]}`;
        const prior = ownerBySignature.get(signature);
        if (prior !== undefined && prior !== owner) throw new Error(`two different cluster inputs share a signature (${prior} vs ${owner})`);
        ownerBySignature.set(signature, owner);
      });
    }
  }
  return out;
}
