/**
 * AR-3 (Multi-Agent Autonomous Optimization) workload sequence. No new geometry: every task is the V1.0 16-cell
 * supercluster task (Level 0 cells, Level 1 four-cell clusters, Level 2 sixteen-cell supercluster) and every input rule
 * is an AR-2 rule. What is new is the composition: five slots, each with its own shape, run back to back as one batch,
 * and the batch REPEATED R = 6 times, with a declared per-slot seed policy across repeats (the same seeds every repeat,
 * new seeds every repeat, or the same seeds for repeats 1-3 and new seeds from repeat 4).
 *
 * The seed policy is the statistic the plan cannot show: the observable descriptor (per task the four cluster-position
 * keys, the shape, the residue profile) is identical in every repeat of a slot whatever its seed policy, because keys are
 * workload-local symbols. Two slots (same-small-cycle, new-small-cycle) have byte-identical descriptors and differ only
 * in their seed policy. Written from structural reasons only (recorded per slot); not run, simulated, or priced before
 * the preregistration was sealed. Fresh seeds only (prefix 2207, never used anywhere in the repository).
 * Imports V0-V1.4 and AR-2 modules unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "../virtual-silicon/cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "../virtual-silicon/suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "../virtual-silicon/cluster-v08";
import { featuresForUnit, type ResidueProfile } from "../virtual-silicon/suite-v08";
import type { CellInputV10 } from "../virtual-silicon/suite-v10";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import type { SourceAR2 } from "./suite-ar2";

export const REPEATS_AR3 = 6;
export const TASKS_PER_EPOCH_AR3 = 4;
export const SEED_BASE_AR3 = 22071003;
export const SEED_STEP_AR3 = 10;

type Positions = readonly [SourceAR2, SourceAR2, SourceAR2, SourceAR2];

/** Which seed set a repeat uses: "same" (one set for all repeats), "new" (a new set every repeat), or "same-then-new" (one set for repeats 1..switchAt-1, then a new set every repeat). */
export type SeedPolicyAR3 = { readonly kind: "same" } | { readonly kind: "new" } | { readonly kind: "same-then-new"; readonly switchAt: number };

export type SlotSpecAR3 = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly shape: Shape;
  readonly positions: Positions;
  readonly seedPolicy: SeedPolicyAR3;
  readonly kind: "reuse" | "level0" | "state-change";
  readonly structuralReason: string;
  readonly analyticPrediction: string;
};

const pos4 = (make: (c: number) => SourceAR2): Positions => [make(0), make(1), make(2), make(3)];
const shape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: TASKS_PER_EPOCH_AR3 });
const smallCycle = pos4((c) => ({ kind: "cycle", pool: 10, mult: 1, shift: c }));

/** The pre-declared slots, in the order Workspace A receives them within every repeat. */
export const SLOTS_AR3: readonly SlotSpecAR3[] = [
  {
    id: "same-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    seedPolicy: { kind: "same" },
    kind: "reuse",
    structuralReason: "80 tasks; each position cycles through 10 inputs (shift c), so every input is seen 8 times per repeat and the whole task recurs every 10 tasks. The same seeds every repeat: the batch job re-runs on identical inputs.",
    analyticPrediction: "Within-repeat reuse is high, so a memory scale (L1 or L2) should be chosen cold. Carrying the agent's memory into the next repeat skips the per-call probe harness (36204) and pays the cross-run premium (childCross 1581 - childMiss 1082 = 499) on at most 4 x 10 first sights (about 19960): carrying memory should pay even when inputs recur.",
  },
  {
    id: "new-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    seedPolicy: { kind: "new" },
    kind: "reuse",
    structuralReason: "Byte-identical descriptor to same-small-cycle (same keys, shape, profile); new seeds every repeat, so no input recurs across repeats. The plan cannot tell the two slots apart; only measured outcomes can.",
    analyticPrediction: "Same cold choice as same-small-cycle. Carrying memory skips the harness and pays no cross-run premium (no input recurs), so it should pay by more than for same-small-cycle.",
  },
  {
    id: "same-wide-cycle",
    profile: "compact",
    shape: shape(1, 24),
    positions: pos4((c) => ({ kind: "cycle", pool: 24, mult: 1, shift: c })),
    seedPolicy: { kind: "same" },
    kind: "reuse",
    structuralReason: "96 tasks; each position cycles through 24 inputs (within the 32-slot store), each seen 4 times per repeat. The same seeds every repeat.",
    analyticPrediction: "The prior (no recurrence across repeats) predicts that carrying memory pays (harness skipped, misses unchanged). If inputs recur, the first sights become cross-run hits: premium about 4 x 24 x 499 = 47904 > 36204, so carrying memory should cost more than a cold call. This is the slot where measured recurrence is expected to reverse a decision.",
  },
  {
    id: "recur-then-new",
    profile: "spread",
    shape: shape(2, 12),
    positions: pos4((c) => ({ kind: "bounce", pool: 7, phase: c })),
    seedPolicy: { kind: "same-then-new", switchAt: 4 },
    kind: "state-change",
    structuralReason: "96 tasks over 2 runs; each position bounces over 7 inputs. The same seeds for repeats 1-3, new seeds from repeat 4: the slot's state changes mid-sequence, after the agents have learned it recurs.",
    analyticPrediction: "A memory scale should be chosen cold. Carrying memory should pay in every repeat (premium at most 4 x 7 x 499 = 13972 < 36204); the learned recurrence is wrong from repeat 4, and the first repeat after the change should cost less than predicted until the probe revises the belief.",
  },
  {
    id: "fresh-wide",
    profile: "compact",
    shape: shape(1, 30),
    positions: pos4(() => ({ kind: "fresh" })),
    seedPolicy: { kind: "same" },
    kind: "level0",
    structuralReason: "120 tasks, a new input on every task within a repeat (120 distinct inputs per position, more than the 32-slot store), the same seeds every repeat. Inputs recur exactly across repeats but cannot all stay in memory.",
    analyticPrediction: "Optimized L0 should be chosen cold every repeat; no memory scale is chosen, so no memory is carried and no recurrence probe is needed. The declared agent fault F1 is placed here (repeat 2).",
  },
];

export const TASKS_AR3 = (spec: SlotSpecAR3) => spec.shape.runs * spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;

export function slotForAR3(id: string): SlotSpecAR3 {
  const found = SLOTS_AR3.find((item) => item.id === id);
  if (!found) throw new Error(`unknown AR-3 slot ${id}`);
  return found;
}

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

function planSlot(spec: SlotSpecAR3): readonly (readonly PositionInput[])[] {
  return Array.from({ length: TASKS_AR3(spec) }, (_, g) => spec.positions.map((source) => {
    const member = memberOf(source, g);
    return source.kind === "fresh" ? { key: `f${member}`, source: "fresh" as const, member } : { key: `p${member}`, source: "pool" as const, member };
  }));
}

/** The symbolic plan an agent may observe for one repeat of a slot (identical in every repeat). */
export function symbolicPlanAR3(id: string): string[][] {
  return planSlot(slotForAR3(id)).map((plan) => plan.map((item) => item.key));
}

function seedsPerSet(spec: SlotSpecAR3): { pool: number; fresh: number } {
  let maxPool = -1;
  let maxFresh = -1;
  for (const plan of planSlot(spec)) for (const item of plan) {
    if (item.source === "pool") maxPool = Math.max(maxPool, item.member);
    else maxFresh = Math.max(maxFresh, item.member);
  }
  return { pool: Math.ceil((maxPool + 1) / UNIQUES_PER_SEED), fresh: Math.ceil((maxFresh + 1) / UNIQUES_PER_SEED) };
}

/** The seed set index (0-based, per slot) a repeat (1-based) uses. */
export function seedSetOf(spec: SlotSpecAR3, repeat: number): number {
  switch (spec.seedPolicy.kind) {
    case "same":
      return 0;
    case "new":
      return repeat - 1;
    case "same-then-new":
      return repeat < spec.seedPolicy.switchAt ? 0 : repeat - spec.seedPolicy.switchAt + 1;
  }
}

const setsOf = (spec: SlotSpecAR3) => seedSetOf(spec, REPEATS_AR3) + 1;

export const SEED_COUNT_AR3 = SLOTS_AR3.reduce((sum, spec) => { const n = seedsPerSet(spec); return sum + setsOf(spec) * (n.pool + n.fresh); }, 0);
export const FRESH_SEEDS_AR3: readonly number[] = Array.from({ length: SEED_COUNT_AR3 }, (_, k) => SEED_BASE_AR3 + SEED_STEP_AR3 * k);

/** Seeds of one slot's seed set, carved from the list in slot order, then set order. */
export function seedsForAR3(id: string, set: number, seedList: readonly number[] = FRESH_SEEDS_AR3): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const spec of SLOTS_AR3) {
    const n = seedsPerSet(spec);
    if (spec.id === id) {
      if (set < 0 || set >= setsOf(spec)) throw new Error("seed set out of range");
      const seeds = seedList.slice(offset + set * (n.pool + n.fresh), offset + (set + 1) * (n.pool + n.fresh));
      return { pool: seeds.slice(0, n.pool), fresh: seeds.slice(n.pool) };
    }
    offset += setsOf(spec) * (n.pool + n.fresh);
  }
  throw new Error(`unknown AR-3 slot ${id}`);
}

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("input member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

/** The V1.3 / V1.4 / AR-2 task builder, copied with the AR-3 seeds and task-id prefix. */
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
    taskId: `ar3-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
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
export function buildAR3Repeat(id: string, repeat: number, seedList: readonly number[] = FRESH_SEEDS_AR3): readonly V13Task[] {
  const spec = slotForAR3(id);
  const seeds = seedsForAR3(id, seedSetOf(spec, repeat), seedList);
  const perRun = spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;
  return planSlot(spec).map((plan, g) => buildTask(`${id}/q${repeat}`, spec.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / spec.shape.tasksPerEpoch), g % spec.shape.tasksPerEpoch));
}

/** Every repeat of every slot, plus the structural assertions: distinct seeds; two different inputs never share a signature; an input recurs across repeats exactly when the seed policy says so. */
export function buildAR3Sequence(seedList: readonly number[] = FRESH_SEEDS_AR3): Readonly<Record<string, readonly (readonly V13Task[])[]>> {
  if (seedList.length !== SEED_COUNT_AR3) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out: Record<string, (readonly V13Task[])[]> = {};
  const ownerBySignature = new Map<string, string>();
  for (const spec of SLOTS_AR3) {
    out[spec.id] = [];
    for (let repeat = 1; repeat <= REPEATS_AR3; repeat += 1) {
      const tasks = buildAR3Repeat(spec.id, repeat, seedList);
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
