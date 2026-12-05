/**
 * Pre-registered tasks for Virtual Silicon V1.3, the hierarchy advantage test.
 * No new geometry and no new level. Every task is the V1.0 16-cell supercluster task: Level 0 cells,
 * Level 1 four-cell clusters, Level 2 sixteen-cell supercluster. What changes between families is only how the
 * 16 cells' feature inputs recur: at cluster scale (a cluster position draws its whole 4-cell input from a small
 * recurring pool), at supercluster scale (whole tasks recur), at cell scale only, or not at all.
 * Fresh seeds: 2 calibration seeds and held-out seeds per family. Seeds 9 and 13 and every seed recorded in an earlier
 * capability fixture (V0 through V1.2 and amendments) are excluded; the check asserts disjointness, including
 * calibration against held-out. Imports V0 through V1.2 unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import type { CellInputV10 } from "./suite-v10";
import { L1_CAPACITY, L2_CAPACITY } from "./persistent-memory-v10";

/** Held-out schedule per family: R = 3 runs of K = 16 epochs of four supercluster tasks = 192 tasks. */
export const RUNS = 3;
export const EPOCHS_PER_RUN = 16;
export const TASKS_PER_EPOCH = 4;
export const TASKS_PER_FAMILY = RUNS * EPOCHS_PER_RUN * TASKS_PER_EPOCH;

/** Calibration schedule (the V1.2 learning shape): R = 2 runs of K = 2 epochs of the same four supercluster tasks. */
export const CALIBRATION_RUNS = 2;
export const CALIBRATION_EPOCHS = 2;

export const SEED_BASE_V13 = 13741001;
export const SEED_STEP_V13 = 12;
/** Affine multiplier for pool schedules (prime, coprime to every pool modulus used below). */
export const SCHEDULE_MULTIPLIER = 7919;

export type PositionRule =
  /** Pooled positions take a pool index from the mixed-radix digits of (A * g) mod P^m; fresh positions take a new input per task. */
  | { readonly kind: "cluster-pool"; readonly pool: number; readonly pooled: readonly number[]; readonly fresh: readonly number[] }
  /** Whole task g is pool member g mod P at every position. */
  | { readonly kind: "whole-pool"; readonly pool: number }
  /** Position c takes pool member (g + offset * c) mod P. */
  | { readonly kind: "cyclic-pool"; readonly pool: number; readonly offset: number }
  /** Cell k of position c takes pool member digit k of (A * g + 61 * c) mod P^4: cells recur, clusters never do. */
  | { readonly kind: "cell-pool"; readonly pool: number }
  /** Every position of every task is a new input. */
  | { readonly kind: "fresh" };

export type Suitability = "suited-L1" | "suited-L2" | "borderline" | "not-suited";

export type FamilySpecV13 = {
  readonly id: string;
  readonly profile: ResidueProfile;
  readonly rule: PositionRule;
  readonly suitability: Suitability;
  readonly rationale: string;
};

export const CALIBRATION = [
  { id: "calibrate-compact", profile: "compact" },
  { id: "calibrate-spread", profile: "spread" },
] as const satisfies readonly { id: string; profile: ResidueProfile }[];

/** Held-out families, declared before any run. None is a V1.1 or V1.2 family. */
export const FAMILIES = [
  {
    id: "shared-clusters",
    profile: "compact",
    rule: { kind: "cluster-pool", pool: 6, pooled: [0, 1, 2, 3], fresh: [] },
    suitability: "suited-L1",
    rationale: "Compositional inputs: each of the four cluster positions draws its whole 4-cell input from a recurring pool of 6, and the 192 whole tasks are distinct combinations (the affine schedule is a permutation of 0..1295). Engine cost model: a flat task always pays 16 cell computations, 24 intra-cluster bond deliveries, and 4 cluster folds and aggregations, because flat has no unit boundary at which a verified record could be keyed. A Level 1 child keys its record on exactly its 16 inbound feature words and, on a verified hit, returns its committed 11-word view for the exact gates (lookup 17, gate 6, touch 1 operations) and skips its four cells, its 12 bond deliveries, its fold, and its aggregation. Level 2 still recomputes the inter-cluster routing and aggregation, which is cheap. Whole tasks never recur, so Level 2 composites cannot help; Level 1 reuse is the predicted winner.",
  },
  {
    id: "shared-clusters-wide",
    profile: "spread",
    rule: { kind: "cluster-pool", pool: 12, pooled: [0, 1, 2, 3], fresh: [] },
    suitability: "suited-L1",
    rationale: "The same compositional structure with a pool of 12 per position (still under the 32-record Level 1 capacity) on the spread residue profile, so more first sights and cross-run admissions are paid. Same cost-model reason as shared-clusters: cluster-scale recurrence is only capturable at a cluster boundary.",
  },
  {
    id: "recurring-superclusters",
    profile: "compact",
    rule: { kind: "whole-pool", pool: 12 },
    suitability: "suited-L2",
    rationale: "Twelve whole supercluster tasks recur with period 12 tasks (3 epochs), across runs. Engine cost model: on top of the Level 1 savings, a Level 2 composite keyed by the four child record handles returns the 11-word Level 2 view and skips the 8 inter-cluster bond deliveries and the Level 2 aggregation. Twelve composites fit the 32-slot composite store, so Level 2 reuse is the predicted winner. Unlike the V1.1 and V1.2 repeat families (4 tasks repeating inside every epoch), the period spans epochs and the pool is three times larger.",
  },
  {
    id: "half-shared",
    profile: "spread",
    rule: { kind: "cluster-pool", pool: 4, pooled: [0, 1], fresh: [2, 3] },
    suitability: "borderline",
    rationale: "Two cluster positions draw from a pool of 4; the other two are new on every task. About half of all child lookups can hit, near the break-even point implied by the V1.2 measurements (a miss costs a record write and lookup on top of compute). Declared borderline: the estimator decides, and no direction is claimed.",
  },
  {
    id: "capacity-thrash",
    profile: "compact",
    rule: { kind: "cyclic-pool", pool: 40, offset: 10 },
    suitability: "not-suited",
    rationale: "Each position cycles through 40 inputs in a fixed order. The Level 1 store holds 32 records per child slot with least-recently-used eviction, so every input is evicted before it returns and every lookup misses (and the 40 whole-task composites overflow the 32-slot composite store the same way). Hierarchy should not help: memory pays lookups and writes for nothing.",
  },
  {
    id: "local-repeat",
    profile: "spread",
    rule: { kind: "cell-pool", pool: 4 },
    suitability: "not-suited",
    rationale: "Purely local recurrence: individual cells recur (each cell slot draws from a pool of 4 inputs), but the 4-cell combination inside a cluster never repeats (each cluster position's schedule is a permutation of 0..255). A Level 1 record is keyed on all 16 inbound words of its cluster, so no Level 1 or Level 2 lookup can hit. Hierarchy should not help.",
  },
  {
    id: "no-repeat",
    profile: "compact",
    rule: { kind: "fresh" },
    suitability: "not-suited",
    rationale: "All 192 tasks and all 768 cluster inputs are new. Memory has nothing to hit; hierarchy should not help.",
  },
] as const satisfies readonly FamilySpecV13[];

export type FamilyId = (typeof FAMILIES)[number]["id"];
export type CalibrationId = (typeof CALIBRATION)[number]["id"];

function poolSize(rule: PositionRule): number {
  return rule.kind === "fresh" ? 0 : rule.pool;
}

function needsFresh(rule: PositionRule): boolean {
  return rule.kind === "fresh" || (rule.kind === "cluster-pool" && rule.fresh.length > 0);
}

function seedCount(spec: { readonly rule?: PositionRule }): { pool: number; fresh: number } {
  if (!spec.rule) return { pool: 1, fresh: 0 };
  const rule = spec.rule;
  const pool = rule.kind === "cell-pool" ? 1 : Math.ceil(poolSize(rule) / UNIQUES_PER_SEED);
  return { pool, fresh: needsFresh(rule) ? TASKS_PER_FAMILY / UNIQUES_PER_SEED : 0 };
}

const ALL_IDS: readonly { readonly id: string; readonly rule?: PositionRule }[] = [...CALIBRATION, ...FAMILIES];
const SEED_COUNT = ALL_IDS.reduce((sum, item) => sum + seedCount(item).pool + seedCount(item).fresh, 0);
export const FRESH_SEEDS_V13: readonly number[] = Array.from({ length: SEED_COUNT }, (_, k) => SEED_BASE_V13 + SEED_STEP_V13 * k);

export function seedsFor(id: string): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const item of ALL_IDS) {
    const count = seedCount(item);
    if (item.id === id) {
      const seeds = FRESH_SEEDS_V13.slice(offset, offset + count.pool + count.fresh);
      return { pool: seeds.slice(0, count.pool), fresh: seeds.slice(count.pool) };
    }
    offset += count.pool + count.fresh;
  }
  throw new Error(`unknown V1.3 instance ${id}`);
}

export function familyFor(id: string): FamilySpecV13 {
  const found = (FAMILIES as readonly FamilySpecV13[]).find((item) => item.id === id);
  if (!found) throw new Error(`unknown V1.3 family ${id}`);
  return found;
}

export function calibrationSeeds(): readonly number[] {
  return CALIBRATION.map((item) => seedsFor(item.id).pool[0]!);
}

export function heldOutSeeds(): readonly number[] {
  return FAMILIES.flatMap((item) => [...seedsFor(item.id).pool, ...seedsFor(item.id).fresh]);
}

/**
 * Symbolic input plan: for global task g (0..191) and cluster position c, which pool member or fresh input feeds it.
 * key is a seed-free symbol, so the workload signature is a function of the declared rule alone.
 */
export type PositionInput = { readonly key: string; readonly source: "pool" | "fresh" | "cells"; readonly member: number; readonly cellMembers: readonly number[] };

function digits(value: number, base: number, count: number): number[] {
  const out: number[] = [];
  let rest = value;
  for (let index = 0; index < count; index += 1) {
    out.push(rest % base);
    rest = Math.floor(rest / base);
  }
  return out;
}

export function planPosition(rule: PositionRule, g: number, c: number): PositionInput {
  switch (rule.kind) {
    case "cluster-pool": {
      const slot = rule.pooled.indexOf(c);
      if (slot < 0) {
        if (!rule.fresh.includes(c)) throw new Error("position has no rule");
        return { key: `f${g}`, source: "fresh", member: g, cellMembers: [] };
      }
      const modulus = rule.pool ** rule.pooled.length;
      const u = (SCHEDULE_MULTIPLIER * g) % modulus;
      const member = digits(u, rule.pool, rule.pooled.length)[slot]!;
      return { key: `p${member}`, source: "pool", member, cellMembers: [] };
    }
    case "whole-pool": {
      const member = g % rule.pool;
      return { key: `p${member}`, source: "pool", member, cellMembers: [] };
    }
    case "cyclic-pool": {
      const member = (g + rule.offset * c) % rule.pool;
      return { key: `p${member}`, source: "pool", member, cellMembers: [] };
    }
    case "cell-pool": {
      const u = (SCHEDULE_MULTIPLIER * g + 61 * c) % rule.pool ** CELLS_PER_CHILD;
      const cellMembers = digits(u, rule.pool, CELLS_PER_CHILD);
      return { key: `l${cellMembers.join(".")}`, source: "cells", member: -1, cellMembers };
    }
    case "fresh":
      return { key: `f${g}`, source: "fresh", member: g, cellMembers: [] };
  }
}

export type V13Task = {
  readonly instance: string;
  readonly phase: "calibration" | "held-out";
  readonly taskId: string;
  readonly taskIndex: number;
  readonly run: number;
  readonly epoch: number;
  readonly slot: number;
  readonly childKeys: readonly string[];
  readonly signature: string;
  readonly childSignatures: readonly string[];
  readonly cells: readonly CellInputV10[];
};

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
      let id: { seed: number; unique: number };
      if (input.source === "pool") id = identity(seeds.pool, input.member);
      else if (input.source === "fresh") id = identity(seeds.fresh, input.member);
      else id = identity(seeds.pool, input.cellMembers[cell]!);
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
    taskId: `v13-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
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

export function buildCalibration(id: CalibrationId): readonly V13Task[] {
  const spec = CALIBRATION.find((item) => item.id === id)!;
  const seeds = seedsFor(id);
  const tasks: V13Task[] = [];
  for (let run = 0; run < CALIBRATION_RUNS; run += 1) {
    for (let epoch = 0; epoch < CALIBRATION_EPOCHS; epoch += 1) {
      for (let slot = 0; slot < TASKS_PER_EPOCH; slot += 1) {
        const plan = [0, 1, 2, 3].map(() => ({ key: `p${slot}`, source: "pool" as const, member: slot, cellMembers: [] }));
        tasks.push(buildTask(id, "calibration", spec.profile, plan, seeds, tasks.length, run, epoch, slot));
      }
    }
  }
  return tasks;
}

export function planFamily(id: string): readonly (readonly PositionInput[])[] {
  const spec = familyFor(id);
  return Array.from({ length: TASKS_PER_FAMILY }, (_, g) => [0, 1, 2, 3].map((c) => planPosition(spec.rule, g, c)));
}

export function buildFamily(id: FamilyId): readonly V13Task[] {
  const spec = familyFor(id);
  const seeds = seedsFor(id);
  const plans = planFamily(id);
  const perRun = EPOCHS_PER_RUN * TASKS_PER_EPOCH;
  return plans.map((plan, g) => buildTask(id, "held-out", spec.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / TASKS_PER_EPOCH), g % TASKS_PER_EPOCH));
}

export const INSTANCE_ORDER: readonly string[] = ALL_IDS.map((item) => item.id);

/** Builds every instance and asserts the declared structure: symbol equality is exactly input equality. */
export function buildVirtualSiliconV13Tasks(): Readonly<Record<string, readonly V13Task[]>> {
  if (new Set(FRESH_SEEDS_V13).size !== FRESH_SEEDS_V13.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS_V13.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const calibration = new Set(calibrationSeeds());
  if (heldOutSeeds().some((seed) => calibration.has(seed))) throw new Error("a calibration seed is also a held-out seed");
  const out: Record<string, readonly V13Task[]> = {};
  const ownerBySignature = new Map<string, string>();
  for (const item of CALIBRATION) out[item.id] = buildCalibration(item.id);
  for (const item of FAMILIES) out[item.id] = buildFamily(item.id);
  for (const id of INSTANCE_ORDER) {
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

// ---------------------------------------------------------------------------
// Workload signature X: event counts derived from the declared rule alone (no seeds, no features, no arm runs).

export type SignatureV13 = {
  readonly family: string;
  readonly profile: ResidueProfile;
  readonly tasks: number;
  readonly runs: number;
  readonly epochsPerRun: number;
  /** Level 1 child lookups by predicted outcome under the declared store model (sum = 4 * tasks). */
  readonly childFirst: number;
  readonly childCross: number;
  readonly childWithin: number;
  /** Level 2 composite proposals by predicted outcome (sum = tasks). */
  readonly compositeFirst: number;
  readonly compositeCross: number;
  readonly compositeWithin: number;
  /** Planning operations spent deriving this signature (one per simulated proposal, one per eviction, one per persisted key). */
  readonly planningOps: number;
};

export const SIGNATURE_RULE =
  `Workload signature X (read from the declared rule before any held-out run): the symbolic input plan of each family is replayed through a model of the V1.0 store, one Level 1 store per cluster position with ${L1_CAPACITY} slots and one composite store with ${L2_CAPACITY} slots, least-recently-used eviction, and persistence of the live set at the end of each run. A proposal is "within" if its key is live and was already proposed in this run, "cross" if it is live only because it was loaded from the previous run's image, and "first" otherwise (a new key or one that was evicted). A composite key is the four child keys plus the version each child record had when it was last written, so a composite over a rewritten child record is a new key. The model ignores the V0.9 controller (it assumes every task looks up and records). Planning cost: 1 operation per simulated proposal, 1 per eviction, and 1 per persisted key, charged to the one-time calibration and planning ledger.`;

class ModelStore {
  readonly capacity: number;
  #live = new Map<string, { fromImage: boolean; proposed: boolean }>();
  ops = 0;
  constructor(capacity: number) {
    this.capacity = capacity;
  }
  startRun(image: readonly string[]): void {
    this.#live = new Map(image.map((key) => [key, { fromImage: true, proposed: false }]));
  }
  propose(key: string): "first" | "cross" | "within" {
    this.ops += 1;
    const found = this.#live.get(key);
    if (found) {
      this.#live.delete(key);
      this.#live.set(key, { fromImage: found.fromImage, proposed: true });
      return found.proposed || !found.fromImage ? "within" : "cross";
    }
    if (this.#live.size >= this.capacity) {
      const oldest = this.#live.keys().next().value as string;
      this.#live.delete(oldest);
      this.ops += 1;
    }
    this.#live.set(key, { fromImage: false, proposed: true });
    return "first";
  }
  image(): string[] {
    this.ops += this.#live.size;
    return [...this.#live.keys()];
  }
}

export function signatureOf(id: string): SignatureV13 {
  const spec = familyFor(id);
  const plans = planFamily(id);
  const perRun = EPOCHS_PER_RUN * TASKS_PER_EPOCH;
  const children = [0, 1, 2, 3].map(() => new ModelStore(L1_CAPACITY));
  const composite = new ModelStore(L2_CAPACITY);
  const versions = [0, 1, 2, 3].map(() => new Map<string, number>());
  let childImages: string[][] = [[], [], [], []];
  let compositeImage: string[] = [];
  const counts = { childFirst: 0, childCross: 0, childWithin: 0, compositeFirst: 0, compositeCross: 0, compositeWithin: 0 };
  plans.forEach((plan, g) => {
    if (g % perRun === 0) {
      children.forEach((store, index) => store.startRun(childImages[index]!));
      composite.startRun(compositeImage);
    }
    const handles = plan.map((input, c) => {
      const outcome = children[c]!.propose(input.key);
      if (outcome === "first") versions[c]!.set(input.key, (versions[c]!.get(input.key) ?? 0) + 1);
      if (outcome === "first") counts.childFirst += 1;
      else if (outcome === "cross") counts.childCross += 1;
      else counts.childWithin += 1;
      return `${input.key}#${versions[c]!.get(input.key)}`;
    });
    const outcome = composite.propose(handles.join("/"));
    if (outcome === "first") counts.compositeFirst += 1;
    else if (outcome === "cross") counts.compositeCross += 1;
    else counts.compositeWithin += 1;
    if (g % perRun === perRun - 1) {
      childImages = children.map((store) => store.image());
      compositeImage = composite.image();
    }
  });
  const planningOps = children.reduce((sum, store) => sum + store.ops, 0) + composite.ops;
  return { family: id, profile: spec.profile, tasks: TASKS_PER_FAMILY, runs: RUNS, epochsPerRun: EPOCHS_PER_RUN, ...counts, planningOps };
}
