/**
 * Pre-registered tasks for Virtual Silicon V1.2, probabilistic multiscale autonomy.
 * No new geometry and no new level. Every task is the V1.0 16-cell supercluster task: Level 0 cells,
 * Level 1 four-cell clusters, Level 2 sixteen-cell supercluster.
 * 42 fresh seeds: 2 learning seeds and 40 held-out seeds. Seeds 9 and 13 and every seed recorded in an
 * earlier capability fixture (V0 through V1.1 and amendment A) are excluded; the check asserts disjointness.
 * Imports V0 through V1.1 unchanged. Does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import type { CellInputV10 } from "./suite-v10";

/** Held-out schedule: the V1.0 shape, R = 3 runs of K = 6 epochs of four supercluster tasks. */
export const RUNS = 3;
export const EPOCHS_PER_RUN = 6;
export const TASKS_PER_EPOCH = 4;
export const TASKS_PER_WORKLOAD = RUNS * EPOCHS_PER_RUN * TASKS_PER_EPOCH;

/** Learning schedule: R = 2 runs of K = 2 epochs of the same four supercluster tasks. */
export const LEARNING_RUNS = 2;
export const LEARNING_EPOCHS = 2;

export const SEED_BASE_V12 = 13627019;
export const SEED_STEP_V12 = 12;

export type WorkloadSpecV12 = {
  readonly id: string;
  readonly kind: string;
  readonly profile: ResidueProfile;
  readonly hotSeedCount: number;
  readonly hotUniques: readonly number[];
  readonly coldSeedCount: number;
  readonly hotPerEpoch: number;
  readonly coldPerEpoch: number;
  /** "fresh": every run draws new cold tasks. "replay": every run replays run 0's cold tasks in order. */
  readonly coldAcrossRuns: "fresh" | "replay";
  readonly why: string;
};

/** Learning instances, one per residue profile. All four tasks are seen in run 0 epoch 0 and repeat afterwards. */
export const LEARNING = [
  { id: "learn-compact", kind: "learning", profile: "compact", hotSeedCount: 1, hotUniques: [0, 1, 2, 3], coldSeedCount: 0, hotPerEpoch: 4, coldPerEpoch: 0, coldAcrossRuns: "fresh", why: "Learning instance for the compact profile." },
  { id: "learn-spread", kind: "learning", profile: "spread", hotSeedCount: 1, hotUniques: [0, 1, 2, 3], coldSeedCount: 0, hotPerEpoch: 4, coldPerEpoch: 0, coldAcrossRuns: "fresh", why: "Learning instance for the spread profile." },
] as const satisfies readonly WorkloadSpecV12[];

/** Held-out workloads, declared before any run. */
export const HELD_OUT = [
  { id: "repeat-cycle", kind: "repeat-heavy", profile: "compact", hotSeedCount: 1, hotUniques: [0, 1, 2, 3], coldSeedCount: 0, hotPerEpoch: 4, coldPerEpoch: 0, coldAcrossRuns: "fresh", why: "Four tasks repeat in every epoch of every run. Most reuse in the suite, so Level 1 and Level 2 reuse is plausibly cheaper here." },
  { id: "repeat-spread", kind: "repeat-heavy", profile: "spread", hotSeedCount: 1, hotUniques: [0, 1, 2, 3], coldSeedCount: 0, hotPerEpoch: 4, coldPerEpoch: 0, coldAcrossRuns: "fresh", why: "The same repeat shape on the other residue profile, so a profile effect is visible." },
  { id: "hot-cold", kind: "mixed", profile: "spread", hotSeedCount: 1, hotUniques: [0, 1], coldSeedCount: 9, hotPerEpoch: 2, coldPerEpoch: 2, coldAcrossRuns: "fresh", why: "Two hot tasks repeat everywhere. Two cold tasks per epoch never repeat." },
  { id: "hot-cold-replay", kind: "mixed-cross-run", profile: "compact", hotSeedCount: 1, hotUniques: [0, 1], coldSeedCount: 3, hotPerEpoch: 2, coldPerEpoch: 2, coldAcrossRuns: "replay", why: "Two hot tasks repeat everywhere. Cold tasks are new in run 0 and replayed in runs 1 and 2." },
  { id: "no-repeat", kind: "no-repeat", profile: "compact", hotSeedCount: 0, hotUniques: [], coldSeedCount: 18, hotPerEpoch: 0, coldPerEpoch: 4, coldAcrossRuns: "fresh", why: "All 72 tasks are new. Memory has nothing to hit." },
  { id: "cross-run", kind: "cross-run", profile: "spread", hotSeedCount: 0, hotUniques: [], coldSeedCount: 6, hotPerEpoch: 0, coldPerEpoch: 4, coldAcrossRuns: "replay", why: "No repeat inside a run. Runs 1 and 2 replay run 0's 24 tasks." },
] as const satisfies readonly WorkloadSpecV12[];

export type HeldOutId = (typeof HELD_OUT)[number]["id"];
export type LearningId = (typeof LEARNING)[number]["id"];
const ALL: readonly WorkloadSpecV12[] = [...LEARNING, ...HELD_OUT];

const SEED_COUNT = ALL.reduce((sum, item) => sum + item.hotSeedCount + item.coldSeedCount, 0);
export const FRESH_SEEDS_V12: readonly number[] = Array.from({ length: SEED_COUNT }, (_, k) => SEED_BASE_V12 + SEED_STEP_V12 * k);

export function seedsFor(id: string): { readonly hot: readonly number[]; readonly cold: readonly number[] } {
  let offset = 0;
  for (const item of ALL) {
    const n = item.hotSeedCount + item.coldSeedCount;
    if (item.id === id) {
      const seeds = FRESH_SEEDS_V12.slice(offset, offset + n);
      return { hot: seeds.slice(0, item.hotSeedCount), cold: seeds.slice(item.hotSeedCount) };
    }
    offset += n;
  }
  throw new Error(`unknown V1.2 instance ${id}`);
}

export function specFor(id: string): WorkloadSpecV12 {
  const found = ALL.find((item) => item.id === id);
  if (!found) throw new Error(`unknown V1.2 instance ${id}`);
  return found;
}

/** The workload signature X, read from the declared spec before the workload runs. */
export type SignatureV12 = {
  readonly profile: ResidueProfile;
  readonly runs: number;
  readonly epochsPerRun: number;
  readonly tasksPerEpoch: number;
  readonly hotPerEpoch: number;
  readonly coldPerEpoch: number;
  readonly coldAcrossRuns: "fresh" | "replay";
};

export function signatureOf(id: HeldOutId): SignatureV12 {
  const spec = specFor(id);
  return { profile: spec.profile, runs: RUNS, epochsPerRun: EPOCHS_PER_RUN, tasksPerEpoch: TASKS_PER_EPOCH, hotPerEpoch: spec.hotPerEpoch, coldPerEpoch: spec.coldPerEpoch, coldAcrossRuns: spec.coldAcrossRuns };
}

export type V12Task = {
  readonly instance: string;
  readonly phase: "learning" | "held-out";
  readonly taskId: string;
  readonly taskIndex: number;
  readonly run: number;
  readonly epoch: number;
  readonly slot: number;
  readonly role: "hot" | "cold";
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly cells: readonly CellInputV10[];
};

function cellsFor(seed: number, unique: number, profile: ResidueProfile, taskIndex: number): CellInputV10[] {
  const cells: CellInputV10[] = [];
  const localSeen = new Set<string>();
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      const features: VertexFeatures = featuresForUnit(seed, unique, cluster, cell, profile);
      const signature = features.join(",");
      if (localSeen.has(signature)) throw new Error("a supercluster task repeats a cell signature");
      localSeen.add(signature);
      const index = cluster * CELLS_PER_CHILD + cell;
      cells.push({ cluster, cell, index, features, signature, futureProbe: futureProbeFor(taskIndex * CELL_COUNT + index) });
    }
  }
  if (cells.length !== CELL_COUNT) throw new Error("a supercluster task must hold 16 cells");
  return cells;
}

export function shapeOf(id: string): { readonly runs: number; readonly epochs: number } {
  return LEARNING.some((item) => item.id === id) ? { runs: LEARNING_RUNS, epochs: LEARNING_EPOCHS } : { runs: RUNS, epochs: EPOCHS_PER_RUN };
}

export function buildInstanceV12(id: string): readonly V12Task[] {
  const spec = specFor(id);
  const { runs, epochs } = shapeOf(id);
  const phase = LEARNING.some((item) => item.id === id) ? "learning" : "held-out";
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (spec.hotPerEpoch + spec.coldPerEpoch !== TASKS_PER_EPOCH) throw new Error(`${id} epoch width drifted`);
  const seeds = seedsFor(id);
  const hot = seeds.hot.flatMap((seed) => spec.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold = seeds.cold.flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== spec.hotPerEpoch) throw new Error(`${id} hot set drifted`);
  const coldPerRun = spec.coldPerEpoch * epochs;
  if (cold.length !== (spec.coldAcrossRuns === "fresh" ? coldPerRun * runs : coldPerRun)) throw new Error(`${id} cold set drifted`);
  const tasks: V12Task[] = [];
  for (let run = 0; run < runs; run += 1) {
    const runCold = spec.coldAcrossRuns === "fresh" ? cold.slice(run * coldPerRun, (run + 1) * coldPerRun) : cold;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
      const items = [...hot, ...runCold.slice(epoch * spec.coldPerEpoch, (epoch + 1) * spec.coldPerEpoch)];
      items.forEach((item, slot) => {
        const taskIndex = tasks.length;
        const cells = cellsFor(item.seed, item.unique, spec.profile, taskIndex);
        tasks.push({
          instance: id,
          phase,
          taskId: `v12-${id}-r${run}-e${epoch}-k${slot}-s${item.seed}-u${item.unique}-i${taskIndex}`,
          taskIndex,
          run,
          epoch,
          slot,
          role: item.role,
          seed: item.seed,
          unique: item.unique,
          signature: cells.map((cell) => cell.signature).join("|"),
          cells,
        });
      });
    }
  }
  if (tasks.length !== runs * epochs * TASKS_PER_EPOCH) throw new Error(`${id} task count drifted`);
  return tasks;
}

export const INSTANCE_ORDER: readonly string[] = ALL.map((item) => item.id);

export function buildVirtualSiliconV12Tasks(): Readonly<Record<string, readonly V12Task[]>> {
  if (new Set(FRESH_SEEDS_V12).size !== FRESH_SEEDS_V12.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS_V12.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out: Record<string, readonly V12Task[]> = {};
  const identityBySignature = new Map<string, string>();
  for (const id of INSTANCE_ORDER) {
    const tasks = buildInstanceV12(id);
    for (const task of tasks) {
      const identity = `${task.seed}:${task.unique}:${specFor(id).profile}`;
      const prior = identityBySignature.get(task.signature);
      if (prior !== undefined && prior !== identity) throw new Error("two different task identities share a supercluster signature");
      identityBySignature.set(task.signature, identity);
    }
    out[id] = tasks;
  }
  return out;
}
