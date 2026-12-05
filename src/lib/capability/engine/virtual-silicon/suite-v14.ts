/**
 * Pre-registered tasks for Virtual Silicon V1.4: scaled Level 1 advantage and a structural test of Level 2.
 * No new geometry and no new level. Every task is the V1.0 16-cell supercluster task: Level 0 cells, Level 1
 * four-cell clusters, Level 2 sixteen-cell supercluster. What changes between families is how the 16 cells' inputs
 * recur and the run shape (runs x epochs per run), which V1.3 held fixed at 3 x 16. Each family declares its own
 * shape. Fresh seeds only: seeds 9 and 13, every V1.3 and V1.3a seed, and every number recorded in any earlier
 * capability fixture are excluded; the check asserts disjointness, including calibration against held-out.
 * Imports V0 through V1.3 unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import type { CellInputV10 } from "./suite-v10";
import { CALIBRATION, CALIBRATION_EPOCHS, CALIBRATION_RUNS, FRESH_SEEDS_V13, SCHEDULE_MULTIPLIER, TASKS_PER_EPOCH, type PositionInput, type Suitability, type V13Task } from "./suite-v13";
import { FRESH_SEEDS_V13A } from "./amendment-v13a";
import type { Shape } from "./estimator-v14";

export { CALIBRATION, CALIBRATION_EPOCHS, CALIBRATION_RUNS, TASKS_PER_EPOCH };

export const SEED_BASE_V14 = 14071001;
export const SEED_STEP_V14 = 12;

/** How one cluster position picks its input for global task g (0-based across all runs of the family). */
export type SourceV14 =
  /** member = digit `digit` (base `pool`) of (7919 * g) mod pool^digits: compositional reuse, whole tasks distinct. */
  | { readonly kind: "digit"; readonly pool: number; readonly digit: number; readonly digits: number }
  /** member = (mult * g + shift) mod pool. */
  | { readonly kind: "affine"; readonly pool: number; readonly mult: number; readonly shift: number }
  /** member = floor(g / advance) + ((g + phase) mod window): a window of inputs that slides forward and retires old ones. */
  | { readonly kind: "sliding"; readonly advance: number; readonly window: number; readonly phase: number }
  /** a new input on every task. */
  | { readonly kind: "fresh" };

export type FamilySpecV14 = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly shape: Shape;
  readonly positions: readonly [SourceV14, SourceV14, SourceV14, SourceV14];
  readonly suitability: Suitability;
  readonly role: string;
  readonly rationale: string;
};

const pos4 = (make: (c: number) => SourceV14) => [make(0), make(1), make(2), make(3)] as const;
const shape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: TASKS_PER_EPOCH });

/** Held-out families, declared before any run. None is a V1.3 family: each differs from every V1.3 family in its input rule, its run shape, or both. */
export const FAMILIES_V14: readonly FamilySpecV14[] = [
  {
    id: "shared-clusters-scaled",
    profile: "compact",
    shape: shape(4, 48),
    positions: pos4((c) => ({ kind: "digit", pool: 6, digit: c, digits: 4 })),
    suitability: "suited-L1",
    role: "scaled Level 1 family (success condition a)",
    rationale: "V1.3's shared-clusters, scaled: 768 tasks instead of 192 (4 runs instead of 3, 48 epochs per run instead of 16), same pool of 6 whole 4-cell inputs per cluster position, same affine schedule (a permutation of 0..1295, so all 768 whole tasks are distinct). What scales is the number of verified Level 1 hits per first sight: each of the 24 cluster inputs is computed once and then reused by up to 127 later tasks per run, and the one-time costs (probe harness, first sights, persistence, cross-run admissions) are spread over 4x the work. Level 2 cannot help: whole tasks never recur, so every composite is a miss that costs a handle read, lookup and write. Prediction: L1-reuse < flat-closed-form.",
  },
  {
    id: "recurring-superclusters-long-runs",
    profile: "compact",
    shape: shape(3, 32),
    positions: pos4(() => ({ kind: "affine", pool: 12, mult: 1, shift: 0 })),
    suitability: "suited-L2",
    role: "Level 2 family 1: the V1.3 composite pool with twice the run length",
    rationale: "The same twelve whole tasks with the same period (12 tasks, 3 epochs) as V1.3's recurring-superclusters, but each run is 32 epochs instead of 16. Structural reason from the engine cost model: the inter-cluster bond deliveries (48 operations) and the Level 2 aggregation (63) depend jointly on all four cluster views, so Level 1 reuse must redo them on every task; a composite hit skips them at a memory price of 60, a net saving of 51 per hit. Against that, each composite pays per run: a miss (105) or a cross-run admission (207, worse than a miss), plus persistence (66) and load (30). V1.3 ran 16 epochs per run, so each composite earned only about 4 within-run hits per run, not enough. Doubling the run length doubles the within-run hits while the per-run composite costs stay fixed.",
  },
  {
    id: "recurring-superclusters-interleaved",
    profile: "spread",
    shape: shape(2, 48),
    positions: pos4(() => ({ kind: "affine", pool: 8, mult: 5, shift: 0 })),
    suitability: "suited-L2",
    role: "Level 2 family 2: a new order, fewer and longer runs",
    rationale: "Eight whole tasks visited in the stride-5 order 0, 5, 2, 7, 4, 1, 6, 3 (period 8 tasks, 2 epochs), on the spread profile, in 2 runs of 48 epochs. Same structural reason as long-runs: a whole-task pool small enough to fit the composite store, recurring within the controller's two-epoch warm-up so Level 1 stays in reuse mode, with many within-run composite hits per composite (about 23 per run) against fixed per-run composite costs, and only one cross-run admission per composite.",
  },
  {
    id: "recurring-superclusters-short-runs",
    profile: "spread",
    shape: shape(12, 4),
    positions: pos4(() => ({ kind: "affine", pool: 6, mult: 1, shift: 0 })),
    suitability: "not-suited",
    role: "Level 2 control: same structure, run shape against it",
    rationale: "Six whole tasks recur (period 6), but in 12 short runs of 4 epochs. The same cost model predicts the opposite of the long-run families: each composite earns about 1 to 2 within-run hits per run but pays a cross-run admission, a load, and a persistence share on every one of the 11 later runs, so Level 2 should lose to Level 1. Every run also pays a fresh Level 1 load and controller warm-up, and the memory arms pay the probe harness, so on 192 tasks optimized Level 0 is predicted cheapest overall. Declared before running as the control that Level 2 must lose when its structural condition is absent.",
  },
  {
    id: "sliding-window",
    profile: "compact",
    shape: shape(3, 16),
    positions: pos4((c) => ({ kind: "sliding", advance: 8, window: 4, phase: c })),
    suitability: "borderline",
    role: "new shape: drifting cluster inputs",
    rationale: "Each cluster position draws from a window of 4 inputs that slides forward by one input every 8 tasks, retiring the oldest; positions are phase-shifted so whole tasks rarely recur. Level 1 sees moderate reuse with a steady stream of first sights; Level 2 composites mostly miss. Declared borderline: the estimator decides.",
  },
  {
    id: "mixed-recurrence",
    profile: "spread",
    shape: shape(3, 16),
    positions: [
      { kind: "digit", pool: 6, digit: 0, digits: 2 },
      { kind: "digit", pool: 6, digit: 1, digits: 2 },
      { kind: "affine", pool: 5, mult: 1, shift: 0 },
      { kind: "fresh" },
    ],
    suitability: "borderline",
    role: "new shape: three kinds of recurrence in one task",
    rationale: "Positions 0 and 1 draw compositionally from pools of 6 (affine schedule over 36 pairs), position 2 cycles through 5 inputs, position 3 is new on every task. Three of four child lookups can hit, one always misses, and whole tasks never recur. Declared borderline: near the Level 1 break-even, the estimator decides between Level 0 and Level 1.",
  },
  {
    id: "capacity-thrash-48",
    profile: "compact",
    shape: shape(3, 16),
    positions: pos4((c) => ({ kind: "affine", pool: 48, mult: 1, shift: 12 * c })),
    suitability: "not-suited",
    role: "new shape: cyclic thrash beyond capacity",
    rationale: "Each position cycles through 48 inputs (phase-shifted by 12 per position). The Level 1 store holds 32 records per position with least-recently-used eviction, so every input is evicted before it returns; 48 whole-task composites overflow the 32-slot composite store the same way. Memory pays for nothing; Level 0 is predicted cheapest.",
  },
  {
    id: "no-repeat-long",
    profile: "spread",
    shape: shape(2, 24),
    positions: pos4(() => ({ kind: "fresh" })),
    suitability: "not-suited",
    role: "new shape: no recurrence, two long runs",
    rationale: "All 192 tasks and all 768 cluster inputs are new, in 2 runs of 24 epochs. Nothing can hit at any level; Level 0 is predicted cheapest.",
  },
];

export const TASKS_V14 = (spec: FamilySpecV14) => spec.shape.runs * spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;

function memberOf(source: SourceV14, g: number): number {
  switch (source.kind) {
    case "digit": {
      const u = (SCHEDULE_MULTIPLIER * g) % source.pool ** source.digits;
      return Math.floor(u / source.pool ** source.digit) % source.pool;
    }
    case "affine":
      return (source.mult * g + source.shift) % source.pool;
    case "sliding":
      return Math.floor(g / source.advance) + ((g + source.phase) % source.window);
    case "fresh":
      return g;
  }
}

export function planPositionV14(source: SourceV14, g: number): PositionInput {
  const member = memberOf(source, g);
  return source.kind === "fresh" ? { key: `f${member}`, source: "fresh", member, cellMembers: [] } : { key: `p${member}`, source: "pool", member, cellMembers: [] };
}

export function familyForV14(id: string): FamilySpecV14 {
  const found = FAMILIES_V14.find((item) => item.id === id);
  if (!found) throw new Error(`unknown V1.4 family ${id}`);
  return found;
}

export function planFamilyV14(id: string): readonly (readonly PositionInput[])[] {
  const spec = familyForV14(id);
  return Array.from({ length: TASKS_V14(spec) }, (_, g) => spec.positions.map((source) => planPositionV14(source, g)));
}

/** The symbolic plan the estimator replays: the four cluster-position keys per task (no seeds, no features). */
export function symbolicPlanV14(id: string): string[][] {
  return planFamilyV14(id).map((plan) => plan.map((item) => item.key));
}

function seedCount(id: string): { pool: number; fresh: number } {
  if (CALIBRATION.some((item) => item.id === id)) return { pool: 1, fresh: 0 };
  const plans = planFamilyV14(id);
  let maxPool = -1;
  let fresh = false;
  for (const plan of plans) for (const item of plan) {
    if (item.source === "pool") maxPool = Math.max(maxPool, item.member);
    else fresh = true;
  }
  return { pool: Math.ceil((maxPool + 1) / UNIQUES_PER_SEED), fresh: fresh ? plans.length / UNIQUES_PER_SEED : 0 };
}

export const INSTANCE_ORDER_V14: readonly string[] = [...CALIBRATION.map((item) => item.id), ...FAMILIES_V14.map((item) => item.id)];
const SEED_COUNT = INSTANCE_ORDER_V14.reduce((sum, id) => sum + seedCount(id).pool + seedCount(id).fresh, 0);
export const FRESH_SEEDS_V14: readonly number[] = Array.from({ length: SEED_COUNT }, (_, k) => SEED_BASE_V14 + SEED_STEP_V14 * k);

export function seedsForV14(id: string, seedList: readonly number[] = FRESH_SEEDS_V14): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const item of INSTANCE_ORDER_V14) {
    const count = seedCount(item);
    if (item === id) {
      const seeds = seedList.slice(offset, offset + count.pool + count.fresh);
      return { pool: seeds.slice(0, count.pool), fresh: seeds.slice(count.pool) };
    }
    offset += count.pool + count.fresh;
  }
  throw new Error(`unknown V1.4 instance ${id}`);
}

export function calibrationSeedsV14(): readonly number[] {
  return CALIBRATION.map((item) => seedsForV14(item.id).pool[0]!);
}

export function heldOutSeedsV14(): readonly number[] {
  return FAMILIES_V14.flatMap((item) => [...seedsForV14(item.id).pool, ...seedsForV14(item.id).fresh]);
}

// ---------------------------------------------------------------------------
// Task builder (the V1.3 builder, copied with the V1.4 seeds and task-id prefix)

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("pool member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

function buildTask(instance: string, phase: V13Task["phase"], profile: ResidueProfile, plan: readonly PositionInput[], seeds: { pool: readonly number[]; fresh: readonly number[] }, taskIndex: number, run: number, epoch: number, slot: number): V13Task {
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
    phase,
    taskId: `v14-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
    taskIndex,
    run,
    epoch,
    slot,
    childKeys: plan.map((item) => item.key),
    signature: childSignatures.join("/"),
    childSignatures,
    cells,
  };
}

/** Builds every instance on the given seed list (the V1.4 fresh seeds unless a pre-seal smoke test passes old ones). */
export function buildVirtualSiliconV14Tasks(seedList: readonly number[] = FRESH_SEEDS_V14): Readonly<Record<string, readonly V13Task[]>> {
  if (seedList.length !== SEED_COUNT) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  if (seedList === FRESH_SEEDS_V14 && FRESH_SEEDS_V14.some((seed) => FRESH_SEEDS_V13.includes(seed) || FRESH_SEEDS_V13A.includes(seed))) throw new Error("a V1.4 seed was used by V1.3 or V1.3a");
  const calibration = new Set(CALIBRATION.map((item) => seedsForV14(item.id, seedList).pool[0]!));
  if (FAMILIES_V14.some((item) => [...seedsForV14(item.id, seedList).pool, ...seedsForV14(item.id, seedList).fresh].some((seed) => calibration.has(seed)))) throw new Error("a calibration seed is also a held-out seed");
  const out: Record<string, V13Task[]> = {};
  for (const item of CALIBRATION) {
    const seeds = seedsForV14(item.id, seedList);
    const tasks: V13Task[] = [];
    for (let run = 0; run < CALIBRATION_RUNS; run += 1) {
      for (let epoch = 0; epoch < CALIBRATION_EPOCHS; epoch += 1) {
        for (let slot = 0; slot < TASKS_PER_EPOCH; slot += 1) {
          const plan = [0, 1, 2, 3].map(() => ({ key: `p${slot}`, source: "pool" as const, member: slot, cellMembers: [] }));
          tasks.push(buildTask(item.id, "calibration", item.profile, plan, seeds, tasks.length, run, epoch, slot));
        }
      }
    }
    out[item.id] = tasks;
  }
  for (const item of FAMILIES_V14) {
    const seeds = seedsForV14(item.id, seedList);
    const perRun = item.shape.epochsPerRun * item.shape.tasksPerEpoch;
    out[item.id] = planFamilyV14(item.id).map((plan, g) => buildTask(item.id, "held-out", item.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / item.shape.tasksPerEpoch), g % item.shape.tasksPerEpoch));
  }
  const ownerBySignature = new Map<string, string>();
  for (const id of INSTANCE_ORDER_V14) {
    for (const task of out[id]!) {
      task.childSignatures.forEach((signature, cluster) => {
        const owner = `${id}:${cluster}:${task.childKeys[cluster]}`;
        const prior = ownerBySignature.get(signature);
        if (prior !== undefined && prior !== owner) throw new Error(`two different cluster inputs share a signature (${prior} vs ${owner})`);
        ownerBySignature.set(signature, owner);
      });
    }
  }
  return out;
}
