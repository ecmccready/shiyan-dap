/**
 * AR-3a (AR-3 Amendment A) workload sequence. No new geometry: every task is the V1.0 16-cell supercluster task and every
 * input rule is an AR-2 rule. Five slots run back to back as one batch, the batch REPEATED R = 6 times, with a declared
 * per-slot seed policy across repeats. Four slots keep the AR-3 structures (same-small-cycle, new-small-cycle,
 * recur-then-new, fresh-wide) on fresh seeds; AR-3's same-wide-cycle (planned at L0 by the AR-2 policy, so it never
 * carried memory) is replaced by same-coprime-cycle, a slot built so that a memory scale is the cold choice AND the
 * cross-repeat recurrence of its inputs is large, which gives the learned belief a decision it could reverse.
 * Written from structural reasons only (recorded per slot); not run, simulated, or priced before the preregistration was
 * sealed. Fresh seeds only (prefix 2311, never used anywhere in the repository). Imports V0-V1.4 and AR-2 modules
 * unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "../virtual-silicon/cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "../virtual-silicon/suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "../virtual-silicon/cluster-v08";
import { featuresForUnit, type ResidueProfile } from "../virtual-silicon/suite-v08";
import type { CellInputV10 } from "../virtual-silicon/suite-v10";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import type { SourceAR2 } from "./suite-ar2";

export const REPEATS_AR3A = 6;
export const TASKS_PER_EPOCH_AR3A = 4;
export const SEED_BASE_AR3A = 23110007;
export const SEED_STEP_AR3A = 10;

type Positions = readonly [SourceAR2, SourceAR2, SourceAR2, SourceAR2];

/** Which seed set a repeat uses: "same" (one set for all repeats), "new" (a new set every repeat), or "same-then-new" (one set for repeats 1..switchAt-1, then a new set every repeat). */
export type SeedPolicyAR3A = { readonly kind: "same" } | { readonly kind: "new" } | { readonly kind: "same-then-new"; readonly switchAt: number };

export type SlotSpecAR3A = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly shape: Shape;
  readonly positions: Positions;
  readonly seedPolicy: SeedPolicyAR3A;
  readonly kind: "reuse" | "level0" | "state-change";
  readonly structuralReason: string;
  readonly analyticPrediction: string;
};

const pos4 = (make: (c: number) => SourceAR2): Positions => [make(0), make(1), make(2), make(3)];
const shape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: TASKS_PER_EPOCH_AR3A });
const smallCycle = pos4((c) => ({ kind: "cycle", pool: 10, mult: 1, shift: c }));

/** The pre-declared slots, in the order Workspace A receives them within every repeat. */
export const SLOTS_AR3A: readonly SlotSpecAR3A[] = [
  {
    id: "a-same-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    seedPolicy: { kind: "same" },
    kind: "reuse",
    structuralReason: "AR-3's same-small-cycle on fresh seeds: 80 tasks; each position cycles through 10 inputs (shift c), every input seen 8 times per repeat, the whole task recurring every 10 tasks. The same seeds every repeat.",
    analyticPrediction: "From AR-3 (same structure, costs depend on seeds only through recurrence): L2 cold at repeat 1, held memory from repeat 2, recurring inputs measured at repeat 2 (AR-3: cold 192722, held-memory execution 149938 with recurring inputs).",
  },
  {
    id: "a-new-small-cycle",
    profile: "compact",
    shape: shape(1, 20),
    positions: smallCycle,
    seedPolicy: { kind: "new" },
    kind: "reuse",
    structuralReason: "Byte-identical descriptor to a-same-small-cycle; new seeds every repeat, so no input recurs across repeats. The plan cannot tell the two slots apart; only measured outcomes can.",
    analyticPrediction: "From AR-3: L2 cold, then held memory every repeat with new inputs (AR-3 held-memory executions 157658, 158798, 160058, 160316, 160316: the held store fills, so the cost drifts upward by at most 1260 per repeat).",
  },
  {
    id: "a-same-coprime-cycle",
    profile: "spread",
    shape: shape(2, 32),
    positions: [{ kind: "cycle", pool: 29, mult: 1, shift: 0 }, { kind: "cycle", pool: 30, mult: 1, shift: 0 }, { kind: "cycle", pool: 31, mult: 1, shift: 0 }, { kind: "cycle", pool: 32, mult: 1, shift: 0 }],
    seedPolicy: { kind: "same" },
    kind: "reuse",
    structuralReason: "256 tasks over 2 runs; the four positions cycle through 29, 30, 31, and 32 inputs (all within the 32-slot store), so every child input is seen about 8 times per repeat while whole tasks almost never recur (the pools are pairwise coprime or nearly so): child-level reuse is high and composite reuse low, which points the cold plan at L1. The same seeds every repeat: 122 distinct child inputs recur across repeats, about 4.4 times the 28 of recur-then-new (AR-3's only L1 slot with recurring inputs).",
    analyticPrediction: "Uncomputed before the seal; the two readings of AR-3 disagree. The per-first-sight model (childCross 1581 - childMiss 1082 = 499 for each of 122 recurring child inputs, about 60878) says carrying memory with recurring inputs costs more than the harness it skips (36204), so once recurrence is measured the learned belief should switch the slot back to cold calls (a learning revision). Scaling AR-3's measured recurrence premium on recur-then-new (194164 - 189348 = 4816 for 28 recurring child inputs) gives about 20983, below the harness, so carrying memory would keep paying and no revision would occur. The run decides.",
  },
  {
    id: "a-recur-then-new",
    profile: "spread",
    shape: shape(2, 12),
    positions: pos4((c) => ({ kind: "bounce", pool: 7, phase: c })),
    seedPolicy: { kind: "same-then-new", switchAt: 4 },
    kind: "state-change",
    structuralReason: "AR-3's recur-then-new on fresh seeds: 96 tasks over 2 runs; each position bounces over 7 inputs. The same seeds for repeats 1-3, new seeds from repeat 4.",
    analyticPrediction: "From AR-3: L1 cold, held memory from repeat 2; the belief learned at repeat 2 (recurring) is wrong at repeat 4 and is revised by the repeat-4 probe (AR-3 held-memory executions 194164 recurring, 189348-191700 new).",
  },
  {
    id: "a-fresh-wide",
    profile: "compact",
    shape: shape(1, 30),
    positions: pos4(() => ({ kind: "fresh" })),
    seedPolicy: { kind: "same" },
    kind: "level0",
    structuralReason: "AR-3's fresh-wide on fresh seeds: 120 tasks, a new input on every task (more than the 32-slot store holds), the same seeds every repeat.",
    analyticPrediction: "From AR-3: optimized L0 every repeat; no memory carried. The declared agent fault F1 is placed here (repeat 2).",
  },
];

export const TASKS_AR3A = (spec: SlotSpecAR3A) => spec.shape.runs * spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;

export function slotForAR3A(id: string): SlotSpecAR3A {
  const found = SLOTS_AR3A.find((item) => item.id === id);
  if (!found) throw new Error(`unknown AR-3a slot ${id}`);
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

function planSlot(spec: SlotSpecAR3A): readonly (readonly PositionInput[])[] {
  return Array.from({ length: TASKS_AR3A(spec) }, (_, g) => spec.positions.map((source) => {
    const member = memberOf(source, g);
    return source.kind === "fresh" ? { key: `f${member}`, source: "fresh" as const, member } : { key: `p${member}`, source: "pool" as const, member };
  }));
}

/** The symbolic plan an agent may observe for one repeat of a slot (identical in every repeat). */
export function symbolicPlanAR3A(id: string): string[][] {
  return planSlot(slotForAR3A(id)).map((plan) => plan.map((item) => item.key));
}

function seedsPerSet(spec: SlotSpecAR3A): { pool: number; fresh: number } {
  let maxPool = -1;
  let maxFresh = -1;
  for (const plan of planSlot(spec)) for (const item of plan) {
    if (item.source === "pool") maxPool = Math.max(maxPool, item.member);
    else maxFresh = Math.max(maxFresh, item.member);
  }
  return { pool: Math.ceil((maxPool + 1) / UNIQUES_PER_SEED), fresh: Math.ceil((maxFresh + 1) / UNIQUES_PER_SEED) };
}

/** The seed set index (0-based, per slot) a repeat (1-based) uses. */
export function seedSetOf(spec: SlotSpecAR3A, repeat: number): number {
  switch (spec.seedPolicy.kind) {
    case "same":
      return 0;
    case "new":
      return repeat - 1;
    case "same-then-new":
      return repeat < spec.seedPolicy.switchAt ? 0 : repeat - spec.seedPolicy.switchAt + 1;
  }
}

const setsOf = (spec: SlotSpecAR3A) => seedSetOf(spec, REPEATS_AR3A) + 1;

export const SEED_COUNT_AR3A = SLOTS_AR3A.reduce((sum, spec) => { const n = seedsPerSet(spec); return sum + setsOf(spec) * (n.pool + n.fresh); }, 0);
export const FRESH_SEEDS_AR3A: readonly number[] = Array.from({ length: SEED_COUNT_AR3A }, (_, k) => SEED_BASE_AR3A + SEED_STEP_AR3A * k);

/** Seeds of one slot's seed set, carved from the list in slot order, then set order. */
export function seedsForAR3A(id: string, set: number, seedList: readonly number[] = FRESH_SEEDS_AR3A): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const spec of SLOTS_AR3A) {
    const n = seedsPerSet(spec);
    if (spec.id === id) {
      if (set < 0 || set >= setsOf(spec)) throw new Error("seed set out of range");
      const seeds = seedList.slice(offset + set * (n.pool + n.fresh), offset + (set + 1) * (n.pool + n.fresh));
      return { pool: seeds.slice(0, n.pool), fresh: seeds.slice(n.pool) };
    }
    offset += setsOf(spec) * (n.pool + n.fresh);
  }
  throw new Error(`unknown AR-3a slot ${id}`);
}

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("input member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

/** The V1.3 / V1.4 / AR-2 task builder, copied with the AR-3a seeds and task-id prefix. */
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
    taskId: `ar3a-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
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
export function buildAR3ARepeat(id: string, repeat: number, seedList: readonly number[] = FRESH_SEEDS_AR3A): readonly V13Task[] {
  const spec = slotForAR3A(id);
  const seeds = seedsForAR3A(id, seedSetOf(spec, repeat), seedList);
  const perRun = spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;
  return planSlot(spec).map((plan, g) => buildTask(`${id}/q${repeat}`, spec.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / spec.shape.tasksPerEpoch), g % spec.shape.tasksPerEpoch));
}

/** Every repeat of every slot, plus the structural assertions: distinct seeds; two different inputs never share a signature; an input recurs across repeats exactly when the seed policy says so. */
export function buildAR3ASequence(seedList: readonly number[] = FRESH_SEEDS_AR3A): Readonly<Record<string, readonly (readonly V13Task[])[]>> {
  if (seedList.length !== SEED_COUNT_AR3A) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out: Record<string, (readonly V13Task[])[]> = {};
  const ownerBySignature = new Map<string, string>();
  for (const spec of SLOTS_AR3A) {
    out[spec.id] = [];
    for (let repeat = 1; repeat <= REPEATS_AR3A; repeat += 1) {
      const tasks = buildAR3ARepeat(spec.id, repeat, seedList);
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
