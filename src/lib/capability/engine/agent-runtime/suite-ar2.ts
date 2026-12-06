/**
 * AR-2 (Autonomous Agent Intelligence) unseen workloads. No new geometry: every task is the V1.0 16-cell supercluster
 * task (Level 0 cells, Level 1 four-cell clusters, Level 2 sixteen-cell supercluster). What is new is how the 16 cells'
 * inputs recur, the run shapes, and (in two families) a change of recurrence at a run boundary. None of these families,
 * input rules with these parameters, or shapes was used by V1.0-V1.4 or AR-1. They were written from structural reasons
 * only (recorded per family) and were not run, simulated, or priced before the preregistration was sealed.
 * Fresh seeds only (prefix 1853, never used anywhere in the repository; the check asserts it).
 * Imports V0-V1.4 modules unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "../virtual-silicon/cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "../virtual-silicon/suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "../virtual-silicon/cluster-v08";
import { featuresForUnit, type ResidueProfile } from "../virtual-silicon/suite-v08";
import type { CellInputV10 } from "../virtual-silicon/suite-v10";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";

export const TASKS_PER_EPOCH_AR2 = 4;
export const SEED_BASE_AR2 = 18531001;
export const SEED_STEP_AR2 = 12;

/** How one cluster position picks its input for global task g (0-based across all runs of the family). */
export type SourceAR2 =
  /** member = (mult * g + shift) mod pool: a fixed cycle. */
  | { readonly kind: "cycle"; readonly pool: number; readonly mult: number; readonly shift: number }
  /** a triangle wave over the pool: 0, 1, ..., pool-1, pool-2, ..., 1, 0, ... (period 2 x (pool - 1)), started at `phase`. */
  | { readonly kind: "bounce"; readonly pool: number; readonly phase: number }
  /** each input is held for `hold` consecutive tasks, then the next one; the pool cycles. */
  | { readonly kind: "hold"; readonly hold: number; readonly pool: number }
  /** each input is seen once and returns exactly once, `distance` tasks later, then retires. */
  | { readonly kind: "echo"; readonly distance: number }
  /** a new input on every task. */
  | { readonly kind: "fresh" };

type Positions = readonly [SourceAR2, SourceAR2, SourceAR2, SourceAR2];

export type FamilySpecAR2 = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly shape: Shape;
  /** Input rule per run range; `fromRun` ascending, the first is 0. Two families change rule at a run boundary. */
  readonly phases: readonly { readonly fromRun: number; readonly positions: Positions }[];
  readonly kind: "reuse" | "level0" | "borderline" | "state-change";
  readonly structuralExpectation: string;
  readonly rationale: string;
};

const pos4 = (make: (c: number) => SourceAR2): Positions => [make(0), make(1), make(2), make(3)];
const shape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: TASKS_PER_EPOCH_AR2 });

/** The pre-declared unseen families, in the order Workspace A plans them. */
export const FAMILIES_AR2: readonly FamilySpecAR2[] = [
  {
    id: "coprime-cycles",
    profile: "compact",
    shape: shape(2, 40),
    phases: [{ fromRun: 0, positions: [
      { kind: "cycle", pool: 5, mult: 1, shift: 0 }, { kind: "cycle", pool: 6, mult: 1, shift: 0 },
      { kind: "cycle", pool: 7, mult: 1, shift: 0 }, { kind: "cycle", pool: 8, mult: 1, shift: 0 },
    ] }],
    kind: "reuse",
    structuralExpectation: "Level 1 reuse should help; Level 2 should not add anything.",
    rationale: "The four cluster positions cycle through pools of 5, 6, 7 and 8 inputs. Every cluster input returns within 8 tasks, far inside the 32-record Level 1 store, so after 26 first sights per run nearly every child lookup can be a verified hit. Whole tasks repeat only every lcm(5,6,7,8) = 840 tasks, more than the 320 tasks of the family, so no Level 2 composite ever recurs: Level 2 would pay a composite miss on every task.",
  },
  {
    id: "fresh-single-run",
    profile: "spread",
    shape: shape(1, 48),
    phases: [{ fromRun: 0, positions: pos4(() => ({ kind: "fresh" })) }],
    kind: "level0",
    structuralExpectation: "Optimized Level 0 should be correct.",
    rationale: "Every cluster input and every whole task is new, in a single run of 48 epochs. Nothing can be reused at any level, so any memory arm pays its probe harness, misses, persistence, and controller decisions for nothing.",
  },
  {
    id: "warm-then-cold",
    profile: "compact",
    shape: shape(4, 24),
    phases: [
      { fromRun: 0, positions: pos4((c) => ({ kind: "cycle", pool: 4, mult: 1, shift: c })) },
      { fromRun: 2, positions: pos4(() => ({ kind: "fresh" })) },
    ],
    kind: "state-change",
    structuralExpectation: "A memory scale should help in runs 0-1 and optimized Level 0 should be correct in runs 2-3, so a switch at the run-2 boundary can matter.",
    rationale: "Runs 0 and 1: every position cycles four inputs (whole tasks repeat with period 4), so Level 1 and Level 2 reuse are both available. Runs 2 and 3: every input is new. A memory arm fixed for the whole schedule keeps paying in the cold half (compute-only tasks, stale image loads and persistence, controller decisions) after its evidence stops paying; an agent that observes the change can stop using memory at the boundary.",
  },
  {
    id: "bounce-supercluster",
    profile: "spread",
    shape: shape(2, 48),
    phases: [{ fromRun: 0, positions: pos4((c) => ({ kind: "bounce", pool: 6, phase: c })) }],
    kind: "reuse",
    structuralExpectation: "Memory reuse should help; Level 2 may add a little over Level 1.",
    rationale: "Every position runs a triangle wave over 6 inputs (0..5..0, period 10) with a per-position phase, so the whole task repeats with period 10: 10 distinct composites, inside the 32-slot composite store, each recurring about 19 times per run of 192 tasks. That is the structural condition V1.4 identified for a Level 2 benefit (small recurring composite pool, long runs). Level 1 hits are available on every position.",
  },
  {
    id: "late-echo",
    profile: "compact",
    shape: shape(2, 20),
    phases: [{ fromRun: 0, positions: pos4(() => ({ kind: "echo", distance: 40 })) }],
    kind: "level0",
    structuralExpectation: "Optimized Level 0 should be correct.",
    rationale: "Each input appears once and returns exactly once, 40 tasks later. Between the two sights 39 other inputs are written to the same 32-record least-recently-used store (and 39 other composites to the 32-slot composite store), so every input is evicted before it returns. The reuse distance exceeds the capacity: memory cannot pay.",
  },
  {
    id: "cold-then-warm",
    profile: "spread",
    shape: shape(4, 24),
    phases: [
      { fromRun: 0, positions: pos4(() => ({ kind: "fresh" })) },
      { fromRun: 2, positions: pos4((c) => ({ kind: "bounce", pool: 5, phase: c })) },
    ],
    kind: "state-change",
    structuralExpectation: "Optimized Level 0 should be correct in runs 0-1 and a memory scale should help in runs 2-3, so a switch at the run-2 boundary can matter.",
    rationale: "Runs 0 and 1: every input is new. Runs 2 and 3: every position runs a triangle wave over 5 inputs (period 8). A memory arm fixed for the whole schedule pays misses, persistence of records that never return, and decisions through the cold half; an agent can start without memory and turn reuse on at the boundary, paying a fresh probe harness and warm-up there.",
  },
  {
    id: "held-bursts",
    profile: "compact",
    shape: shape(3, 16),
    phases: [{ fromRun: 0, positions: pos4(() => ({ kind: "hold", hold: 4, pool: 48 })) }],
    kind: "borderline",
    structuralExpectation: "Borderline: each input gives three within-epoch repeats and then never returns; the agent decides.",
    rationale: "Every position holds one input for 4 consecutive tasks (one epoch), so the whole task repeats 4 times inside each epoch and then retires; a run sees 16 inputs per position and no input recurs across runs. Each burst offers three Level 1 hits (and three composite hits) after one first sight, against per-run persistence of 64 records that never return and the probe harness. Declared borderline: the policy decides.",
  },
];

export const TASKS_AR2 = (spec: FamilySpecAR2) => spec.shape.runs * spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;

export function familyForAR2(id: string): FamilySpecAR2 {
  const found = FAMILIES_AR2.find((item) => item.id === id);
  if (!found) throw new Error(`unknown AR-2 family ${id}`);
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

export type PositionInputAR2 = { readonly key: string; readonly source: "pool" | "fresh"; readonly member: number };

function positionsFor(spec: FamilySpecAR2, run: number): Positions {
  let current = spec.phases[0]!.positions;
  for (const phase of spec.phases) if (phase.fromRun <= run) current = phase.positions;
  return current;
}

export function planFamilyAR2(id: string): readonly (readonly PositionInputAR2[])[] {
  const spec = familyForAR2(id);
  const perRun = spec.shape.epochsPerRun * spec.shape.tasksPerEpoch;
  return Array.from({ length: TASKS_AR2(spec) }, (_, g) => positionsFor(spec, Math.floor(g / perRun)).map((source) => {
    const member = memberOf(source, g);
    return source.kind === "fresh" ? { key: `f${member}`, source: "fresh" as const, member } : { key: `p${member}`, source: "pool" as const, member };
  }));
}

/** The symbolic plan an agent may observe: per task, the four cluster-position keys (no seeds, no features, no family name). */
export function symbolicPlanAR2(id: string): string[][] {
  return planFamilyAR2(id).map((plan) => plan.map((item) => item.key));
}

function seedCount(id: string): { pool: number; fresh: number } {
  let maxPool = -1;
  let maxFresh = -1;
  for (const plan of planFamilyAR2(id)) for (const item of plan) {
    if (item.source === "pool") maxPool = Math.max(maxPool, item.member);
    else maxFresh = Math.max(maxFresh, item.member);
  }
  return { pool: Math.ceil((maxPool + 1) / UNIQUES_PER_SEED), fresh: Math.ceil((maxFresh + 1) / UNIQUES_PER_SEED) };
}

export const INSTANCE_ORDER_AR2: readonly string[] = FAMILIES_AR2.map((item) => item.id);
export const SEED_COUNT_AR2 = INSTANCE_ORDER_AR2.reduce((sum, id) => sum + seedCount(id).pool + seedCount(id).fresh, 0);
export const FRESH_SEEDS_AR2: readonly number[] = Array.from({ length: SEED_COUNT_AR2 }, (_, k) => SEED_BASE_AR2 + SEED_STEP_AR2 * k);

export function seedsForAR2(id: string, seedList: readonly number[] = FRESH_SEEDS_AR2): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const item of INSTANCE_ORDER_AR2) {
    const count = seedCount(item);
    if (item === id) {
      const seeds = seedList.slice(offset, offset + count.pool + count.fresh);
      return { pool: seeds.slice(0, count.pool), fresh: seeds.slice(count.pool) };
    }
    offset += count.pool + count.fresh;
  }
  throw new Error(`unknown AR-2 instance ${id}`);
}

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("input member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

/** The V1.3 / V1.4 task builder, copied with the AR-2 seeds and task-id prefix. */
function buildTask(instance: string, profile: ResidueProfile, plan: readonly PositionInputAR2[], seeds: { pool: readonly number[]; fresh: readonly number[] }, taskIndex: number, run: number, epoch: number, slot: number): V13Task {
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
    taskId: `ar2-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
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

/** Builds every AR-2 family on the given seed list. */
export function buildAR2Tasks(seedList: readonly number[] = FRESH_SEEDS_AR2): Readonly<Record<string, readonly V13Task[]>> {
  if (seedList.length !== SEED_COUNT_AR2) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out: Record<string, V13Task[]> = {};
  for (const item of FAMILIES_AR2) {
    const seeds = seedsForAR2(item.id, seedList);
    const perRun = item.shape.epochsPerRun * item.shape.tasksPerEpoch;
    out[item.id] = planFamilyAR2(item.id).map((plan, g) => buildTask(item.id, item.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / item.shape.tasksPerEpoch), g % item.shape.tasksPerEpoch));
  }
  const ownerBySignature = new Map<string, string>();
  for (const id of INSTANCE_ORDER_AR2) {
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
