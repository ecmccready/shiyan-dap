/**
 * Pre-registered tasks for Virtual Silicon V0.8.
 * Four fresh seeds. Reserved seeds 9 and 13 are not used.
 * One pass. A supercluster signature is not repeated, so reuse has nothing to hit.
 * The same tasks are the flat arm and the hierarchical arm.
 */
import type { VertexFeatures } from "./cell";
import { featuresForCell } from "./suite-v04";
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";

export const WORKLOADS = [
  {
    id: "compact",
    profile: "compact",
    passes: 1,
    seeds: [9408419, 9408433],
    factor: "V0.4 cell feature map on child 0, shifted maps on the other three children. One pass. No repeated supercluster signature.",
  },
  {
    id: "spread",
    profile: "spread",
    passes: 1,
    seeds: [9408451, 9408467],
    factor: "Spread feature map on every child. One pass. The cost ledger does not depend on the feature values.",
  },
] as const;

export type WorkloadId = (typeof WORKLOADS)[number]["id"];
export type ResidueProfile = (typeof WORKLOADS)[number]["profile"];

export const FRESH_SEEDS = WORKLOADS.flatMap((workload) => [...workload.seeds]) as readonly number[];

export type CellInput = {
  readonly cluster: number;
  readonly cell: number;
  readonly index: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type V08Task = {
  readonly workload: WorkloadId;
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly cells: readonly CellInput[];
};

export function workloadById(id: WorkloadId): (typeof WORKLOADS)[number] {
  const found = WORKLOADS.find((workload) => workload.id === id);
  if (!found) throw new Error(`missing workload ${id}`);
  return found;
}

export function featuresForUnit(seed: number, unique: number, cluster: number, cell: number, profile: ResidueProfile): VertexFeatures {
  if (!Number.isInteger(cluster) || cluster < 0 || cluster >= CHILD_COUNT) throw new Error("cluster index is outside 0..3");
  const base = featuresForCell(seed, unique, cell);
  if (profile === "compact" && cluster === 0) return base;
  const shift = profile === "spread" ? 17 : 0;
  const shifted = base.map((value, index) => ((value - 1 + cluster * 29 + shift + index * (cluster + 3)) % 250) + 1);
  const features: VertexFeatures = [shifted[0]!, shifted[1]!, shifted[2]!, shifted[3]!];
  if (features.some((value) => !Number.isInteger(value) || value < 1 || value > 250)) {
    throw new Error("unit features left 1..250");
  }
  return features;
}

export function buildWorkload(id: WorkloadId): readonly V08Task[] {
  const workload = workloadById(id);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (workload.passes !== 1) throw new Error("V0.8 uses one pass");
  const cold: Array<Omit<V08Task, "taskIndex" | "pass" | "taskId" | "cells"> & { cells: CellInput[] }> = [];
  const seen = new Set<string>();
  for (const seed of workload.seeds) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const cells: CellInput[] = [];
      const localSeen = new Set<string>();
      for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
        for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
          const features = featuresForUnit(seed, unique, cluster, cell, workload.profile);
          const signature = features.join(",");
          if (localSeen.has(signature)) throw new Error(`${id} repeats a cell signature inside one supercluster`);
          localSeen.add(signature);
          cells.push({
            cluster,
            cell,
            index: cluster * CELLS_PER_CHILD + cell,
            features,
            signature,
            futureProbe: futureProbeFor(0),
          });
        }
      }
      if (cells.length !== CELL_COUNT) throw new Error("a supercluster task must hold 16 cells");
      const signature = cells.map((cell) => cell.signature).join("|");
      if (seen.has(signature)) throw new Error(`${id} supercluster signature collision`);
      seen.add(signature);
      cold.push({ workload: id, seed, unique, signature, cells });
    }
  }
  const tasks: V08Task[] = [];
  for (let pass = 0; pass < workload.passes; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      const cells = item.cells.map((cell) => ({
        ...cell,
        futureProbe: futureProbeFor(taskIndex * CELL_COUNT + cell.index),
      }));
      tasks.push({
        workload: id,
        taskId: `v08-${id}-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        signature: item.signature,
        cells,
      });
    }
  }
  const expected = workload.seeds.length * UNIQUES_PER_SEED * workload.passes;
  if (tasks.length !== expected) throw new Error(`${id} task count drifted`);
  return tasks;
}

export function buildVirtualSiliconV08Tasks(): Readonly<Record<WorkloadId, readonly V08Task[]>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const probe = featuresFor(FRESH_SEEDS[0]!, 0);
  if (probe.length !== 4) throw new Error("feature generator drifted");
  const out = {} as Record<WorkloadId, readonly V08Task[]>;
  const seen = new Set<string>();
  for (const workload of WORKLOADS) {
    const tasks = buildWorkload(workload.id);
    for (const task of tasks) {
      if (seen.has(task.signature)) throw new Error("two workloads share a supercluster signature");
      seen.add(task.signature);
    }
    out[workload.id] = tasks;
  }
  return out;
}
