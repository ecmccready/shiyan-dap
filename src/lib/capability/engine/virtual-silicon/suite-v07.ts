/**
 * Pre-registered tasks for Virtual Silicon V0.7.
 * Four fresh seeds. Reserved seeds 9 and 13 are not used.
 * The same tasks are the flat arm and the hierarchical arm.
 */
import type { VertexFeatures } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { featuresForCell } from "./suite-v04";

export const WORKLOADS = [
  {
    id: "compact",
    profile: "compact",
    passes: 1,
    seeds: [7303003, 7303031],
    factor: "V0.4 cell feature map. One pass. Vertex features stay in 1..250.",
  },
  {
    id: "spread",
    profile: "spread",
    passes: 1,
    seeds: [7303061, 7303063],
    factor: "Spread feature map. One pass. The cost ledger does not depend on the feature values.",
  },
] as const;

export type WorkloadId = (typeof WORKLOADS)[number]["id"];
export type ResidueProfile = (typeof WORKLOADS)[number]["profile"];

export const FRESH_SEEDS = WORKLOADS.flatMap((workload) => [...workload.seeds]) as readonly number[];

export type ClusterCellInput = {
  readonly cell: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type V07Task = {
  readonly workload: WorkloadId;
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly clusterSignature: string;
  readonly cells: readonly ClusterCellInput[];
};

export function workloadById(id: WorkloadId): (typeof WORKLOADS)[number] {
  const found = WORKLOADS.find((workload) => workload.id === id);
  if (!found) throw new Error(`missing workload ${id}`);
  return found;
}

export function featuresForProfile(seed: number, unique: number, cell: number, profile: ResidueProfile): VertexFeatures {
  const base = featuresForCell(seed, unique, cell);
  if (profile === "compact") return base;
  if (profile !== "spread") throw new Error("unknown residue profile");
  const shifted = base.map((value, index) => ((value * 17 + cell * 41 + index * 13) % 250) + 1);
  const features: VertexFeatures = [shifted[0]!, shifted[1]!, shifted[2]!, shifted[3]!];
  if (features.some((value) => !Number.isInteger(value) || value < 1 || value > 250)) {
    throw new Error("spread features left 1..250");
  }
  return features;
}

export function buildWorkload(id: WorkloadId): readonly V07Task[] {
  const workload = workloadById(id);
  if (FOUR_CELL.cells !== 4) throw new Error("V0.7 requires the V0.4 4-cell cluster");
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (workload.passes !== 1) throw new Error("V0.7 uses one pass because BarrierNode is off");
  const cold: Array<Omit<V07Task, "taskIndex" | "pass" | "taskId">> = [];
  const seenClusters = new Set<string>();
  const seenByCell = Array.from({ length: FOUR_CELL.cells }, () => new Set<string>());
  for (const seed of workload.seeds) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const cells: ClusterCellInput[] = [];
      for (let cell = 0; cell < FOUR_CELL.cells; cell += 1) {
        const features = featuresForProfile(seed, unique, cell, workload.profile);
        const signature = features.join(",");
        if (seenByCell[cell]!.has(signature)) throw new Error(`${id} repeats a signature on cell ${cell}`);
        seenByCell[cell]!.add(signature);
        cells.push({ cell, features, signature, futureProbe: futureProbeFor(0) });
      }
      const clusterSignature = cells.map((cell) => cell.signature).join("|");
      if (seenClusters.has(clusterSignature)) throw new Error(`${id} cluster signature collision`);
      seenClusters.add(clusterSignature);
      cold.push({ workload: id, seed, unique, clusterSignature, cells });
    }
  }
  const tasks: V07Task[] = [];
  for (let pass = 0; pass < workload.passes; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      const cells = item.cells.map((cell) => ({
        ...cell,
        futureProbe: futureProbeFor(taskIndex * FOUR_CELL.cells + cell.cell),
      }));
      tasks.push({
        workload: id,
        taskId: `v07-${id}-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        clusterSignature: item.clusterSignature,
        cells,
      });
    }
  }
  const expected = workload.seeds.length * UNIQUES_PER_SEED * workload.passes;
  if (tasks.length !== expected) throw new Error(`${id} task count drifted`);
  return tasks;
}

export function buildVirtualSiliconV07Tasks(): Readonly<Record<WorkloadId, readonly V07Task[]>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const probe = featuresFor(FRESH_SEEDS[0]!, 0);
  if (probe.length !== 4) throw new Error("feature generator drifted");
  const out = {} as Record<WorkloadId, readonly V07Task[]>;
  const seen = new Set<string>();
  for (const workload of WORKLOADS) {
    const tasks = buildWorkload(workload.id);
    for (const task of tasks) {
      if (seen.has(task.clusterSignature)) throw new Error("two workloads share a cluster signature");
      seen.add(task.clusterSignature);
    }
    out[workload.id] = tasks;
  }
  return out;
}
