/**
 * Pre-registered tasks for Virtual Silicon V1.0.
 * 35 fresh seeds. Reserved seeds 9 and 13 are not used, and no seed from an earlier capability fixture is used.
 * Every workload runs R = 3 pre-declared runs. Each run is K = 6 epochs of four Level 2 tasks.
 * Every arm runs the same tasks in the same order. This module does not modify V0 through V0.9 and does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";

export const RUNS = 3;
export const EPOCHS_PER_RUN = 6;
export const TASKS_PER_EPOCH = 4;
export const TASKS_PER_RUN = EPOCHS_PER_RUN * TASKS_PER_EPOCH;

type WorkloadSpec = {
  readonly id: string;
  readonly kind: "repeat-heavy" | "mixed" | "no-repeat" | "cross-run";
  readonly profile: ResidueProfile;
  readonly hotSeeds: readonly number[];
  readonly hotUniques: readonly number[];
  readonly coldSeeds: readonly number[];
  readonly hotPerEpoch: number;
  readonly coldPerEpoch: number;
  /** "fresh": every run draws new cold tasks. "replay": every run replays run 0's cold tasks in the same order. */
  readonly coldAcrossRuns: "fresh" | "replay";
  readonly factor: string;
};

export const WORKLOADS = [
  {
    id: "repeat-cycle",
    kind: "repeat-heavy",
    profile: "compact",
    hotSeeds: [11274101],
    hotUniques: [0, 1, 2, 3],
    coldSeeds: [],
    hotPerEpoch: 4,
    coldPerEpoch: 0,
    coldAcrossRuns: "fresh",
    factor: "The same four Level 2 tasks run in every epoch of every run. Run 0 epoch 0 meets them for the first time.",
  },
  {
    id: "hot-cold",
    kind: "mixed",
    profile: "spread",
    hotSeeds: [11274113],
    hotUniques: [0, 1],
    coldSeeds: [11274125, 11274137, 11274149, 11274161, 11274173, 11274185, 11274197, 11274209, 11274221],
    hotPerEpoch: 2,
    coldPerEpoch: 2,
    coldAcrossRuns: "fresh",
    factor: "Two hot tasks repeat in every epoch of every run. Two cold tasks per epoch are new and never repeat, in any run.",
  },
  {
    id: "no-repeat",
    kind: "no-repeat",
    profile: "compact",
    hotSeeds: [],
    hotUniques: [],
    coldSeeds: [
      11274233, 11274245, 11274257, 11274269, 11274281, 11274293, 11274305, 11274317, 11274329,
      11274341, 11274353, 11274365, 11274377, 11274389, 11274401, 11274413, 11274425, 11274437,
    ],
    hotPerEpoch: 0,
    coldPerEpoch: 4,
    coldAcrossRuns: "fresh",
    factor: "Every one of the 72 tasks is new, within a run and across runs. Persistent memory has nothing to hit. This workload measures what memory costs when it cannot help.",
  },
  {
    id: "cross-run",
    kind: "cross-run",
    profile: "spread",
    hotSeeds: [],
    hotUniques: [],
    coldSeeds: [11274449, 11274461, 11274473, 11274485, 11274497, 11274509],
    hotPerEpoch: 0,
    coldPerEpoch: 4,
    coldAcrossRuns: "replay",
    factor: "No task repeats inside a run: each run holds 24 distinct tasks. Runs 1 and 2 replay run 0's 24 tasks in the same order, so only memory that survives the run boundary can hit.",
  },
] as const satisfies readonly WorkloadSpec[];

export type WorkloadId = (typeof WORKLOADS)[number]["id"];

export const FRESH_SEEDS = WORKLOADS.flatMap((workload) => [...workload.hotSeeds, ...workload.coldSeeds]) as readonly number[];

export type CellInputV10 = {
  readonly cluster: number;
  readonly cell: number;
  readonly index: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type V10Task = {
  readonly workload: WorkloadId;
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

export function workloadById(id: WorkloadId): (typeof WORKLOADS)[number] {
  const found = WORKLOADS.find((workload) => workload.id === id);
  if (!found) throw new Error(`missing workload ${id}`);
  return found;
}

type Identity = { readonly seed: number; readonly unique: number; readonly role: "hot" | "cold" };

function cellsFor(seed: number, unique: number, profile: ResidueProfile, taskIndex: number): CellInputV10[] {
  const cells: CellInputV10[] = [];
  const localSeen = new Set<string>();
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      const features = featuresForUnit(seed, unique, cluster, cell, profile);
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

export function buildWorkloadV10(id: WorkloadId): readonly V10Task[] {
  const workload: WorkloadSpec = workloadById(id);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (workload.hotPerEpoch + workload.coldPerEpoch !== TASKS_PER_EPOCH) throw new Error(`${id} epoch width drifted`);
  const hot: Identity[] = workload.hotSeeds.flatMap((seed) => workload.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold: Identity[] = workload.coldSeeds.flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== workload.hotPerEpoch) throw new Error(`${id} hot set drifted`);
  const coldPerRun = workload.coldPerEpoch * EPOCHS_PER_RUN;
  const coldNeeded = workload.coldAcrossRuns === "fresh" ? coldPerRun * RUNS : coldPerRun;
  if (cold.length !== coldNeeded) throw new Error(`${id} cold set drifted`);
  const tasks: V10Task[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const runCold = workload.coldAcrossRuns === "fresh" ? cold.slice(run * coldPerRun, (run + 1) * coldPerRun) : cold;
    for (let epoch = 0; epoch < EPOCHS_PER_RUN; epoch += 1) {
      const items = [...hot, ...runCold.slice(epoch * workload.coldPerEpoch, (epoch + 1) * workload.coldPerEpoch)];
      items.forEach((item, slot) => {
        const taskIndex = tasks.length;
        const cells = cellsFor(item.seed, item.unique, workload.profile, taskIndex);
        tasks.push({
          workload: id,
          taskId: `v10-${id}-r${run}-e${epoch}-k${slot}-s${item.seed}-u${item.unique}-i${taskIndex}`,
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
  if (tasks.length !== RUNS * TASKS_PER_RUN) throw new Error(`${id} task count drifted`);
  return tasks;
}

export function buildVirtualSiliconV10Tasks(): Readonly<Record<WorkloadId, readonly V10Task[]>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out = {} as Record<WorkloadId, readonly V10Task[]>;
  const identityBySignature = new Map<string, string>();
  const childInputs = new Map<string, string>();
  for (const workload of WORKLOADS) {
    const tasks = buildWorkloadV10(workload.id);
    for (const task of tasks) {
      const identity = `${task.seed}:${task.unique}:${workload.profile}`;
      const prior = identityBySignature.get(task.signature);
      if (prior !== undefined && prior !== identity) throw new Error("two different task identities share a supercluster signature");
      identityBySignature.set(task.signature, identity);
      for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
        const key = task.cells.filter((cell) => cell.cluster === cluster).map((cell) => cell.signature).join("|");
        const owner = childInputs.get(key);
        if (owner !== undefined && owner !== identity) throw new Error("two different task identities share a Level 1 child input");
        childInputs.set(key, identity);
      }
    }
    out[workload.id] = tasks;
  }
  return out;
}

export function distinctIdentities(tasks: readonly V10Task[]): number {
  return new Set(tasks.map((task) => task.signature)).size;
}
