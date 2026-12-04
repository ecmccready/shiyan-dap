/**
 * Pre-registered tasks for Virtual Silicon V0.9.
 * Eleven fresh seeds. Reserved seeds 9 and 13 are not used, and no seed from an earlier capability fixture is used.
 * Every workload runs K = 6 pre-declared epochs of four Level 2 tasks.
 * The flat arm, the V0.8 hierarchical arm, and the V0.9 hierarchical arm run the same tasks in the same order.
 * This module does not modify V0 through V0.8 and does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";

export const EPOCHS = 6;
export const TASKS_PER_EPOCH = 4;

export const WORKLOADS = [
  {
    id: "repeat-cycle",
    kind: "repeat-heavy",
    profile: "compact",
    hotSeeds: [10593203],
    hotUniques: [0, 1, 2, 3],
    coldSeeds: [],
    hotPerEpoch: 4,
    coldPerEpoch: 0,
    factor:
      "Demonstration task. The same four Level 2 tasks run in every epoch. Epoch 0 meets them for the first time. Epochs 1 through 5 repeat them.",
  },
  {
    id: "hot-cold",
    kind: "mixed",
    profile: "spread",
    hotSeeds: [10593209],
    hotUniques: [0, 1],
    coldSeeds: [10593217, 10593241, 10593253],
    hotPerEpoch: 2,
    coldPerEpoch: 2,
    factor:
      "Two hot tasks repeat in every epoch. Two cold tasks per epoch are new and never repeat. After epoch 0 at most half of the tasks can repeat.",
  },
  {
    id: "no-repeat",
    kind: "no-repeat",
    profile: "compact",
    hotSeeds: [],
    hotUniques: [],
    coldSeeds: [10593259, 10593271, 10593283, 10593301, 10593311, 10593323],
    hotPerEpoch: 0,
    coldPerEpoch: 4,
    factor:
      "Every one of the 24 tasks is new. No Level 2 task and no Level 1 child input repeats, so verified reuse has nothing to hit. This workload measures what memory and autonomy cost when they cannot help.",
  },
] as const;

export type WorkloadId = (typeof WORKLOADS)[number]["id"];

export const FRESH_SEEDS = WORKLOADS.flatMap((workload) => [...workload.hotSeeds, ...workload.coldSeeds]) as readonly number[];

export type CellInputV09 = {
  readonly cluster: number;
  readonly cell: number;
  readonly index: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type V09Task = {
  readonly workload: WorkloadId;
  readonly taskId: string;
  readonly taskIndex: number;
  readonly epoch: number;
  readonly slot: number;
  readonly role: "hot" | "cold";
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly cells: readonly CellInputV09[];
};

export function workloadById(id: WorkloadId): (typeof WORKLOADS)[number] {
  const found = WORKLOADS.find((workload) => workload.id === id);
  if (!found) throw new Error(`missing workload ${id}`);
  return found;
}

type Identity = { readonly seed: number; readonly unique: number; readonly role: "hot" | "cold" };

function cellsFor(seed: number, unique: number, profile: ResidueProfile, taskIndex: number): CellInputV09[] {
  const cells: CellInputV09[] = [];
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

export function buildWorkloadV09(id: WorkloadId): readonly V09Task[] {
  const workload = workloadById(id);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (workload.hotPerEpoch + workload.coldPerEpoch !== TASKS_PER_EPOCH) throw new Error(`${id} epoch width drifted`);
  const hot: Identity[] = workload.hotSeeds.flatMap((seed) => workload.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold: Identity[] = workload.coldSeeds.flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== workload.hotPerEpoch) throw new Error(`${id} hot set drifted`);
  if (cold.length !== workload.coldPerEpoch * EPOCHS) throw new Error(`${id} cold set drifted`);
  const tasks: V09Task[] = [];
  for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
    const items = [...hot, ...cold.slice(epoch * workload.coldPerEpoch, (epoch + 1) * workload.coldPerEpoch)];
    items.forEach((item, slot) => {
      const taskIndex = tasks.length;
      const cells = cellsFor(item.seed, item.unique, workload.profile, taskIndex);
      tasks.push({
        workload: id,
        taskId: `v09-${id}-e${epoch}-k${slot}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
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
  if (tasks.length !== EPOCHS * TASKS_PER_EPOCH) throw new Error(`${id} task count drifted`);
  return tasks;
}

export function buildVirtualSiliconV09Tasks(): Readonly<Record<WorkloadId, readonly V09Task[]>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out = {} as Record<WorkloadId, readonly V09Task[]>;
  const identityBySignature = new Map<string, string>();
  const childInputs = new Map<string, string>();
  for (const workload of WORKLOADS) {
    const tasks = buildWorkloadV09(workload.id);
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

/** Number of distinct task identities in a workload. Repeat-heavy workloads repeat them; the no-repeat workload does not. */
export function distinctIdentities(tasks: readonly V09Task[]): number {
  return new Set(tasks.map((task) => task.signature)).size;
}
