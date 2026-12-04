/**
 * Pre-registered workloads for Virtual Silicon V0.4.
 * Repeats copy an entire cluster configuration. A cell signature is not reused
 * across two different cold cluster tasks. Seeds had no prior fixture seed field.
 */
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import type { VertexFeatures } from "./cell";
import { CLUSTERS, type ClusterId, type ClusterSpec, clusterById } from "./cluster-v04";

export const CELL_FEATURE_BIASES = [0, 17, 41, 73] as const;
export const STREAM_PASSES = 4;

export const CLUSTER_SCHEDULES = [
  {
    id: "two-cell" as const,
    seeds: [2741111, 2741123, 2741147, 2741161] as const,
  },
  {
    id: "four-cell" as const,
    seeds: [2741177, 2741189, 2741207, 2741231] as const,
  },
] as const;

export const FRESH_SEEDS = CLUSTER_SCHEDULES.flatMap((schedule) => [...schedule.seeds]) as readonly number[];

export type ClusterCellInput = {
  readonly cell: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type ClusterTask = {
  readonly cluster: ClusterId;
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly clusterSignature: string;
  readonly cells: readonly ClusterCellInput[];
};

export function featuresForCell(seed: number, unique: number, cell: number): VertexFeatures {
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELL_FEATURE_BIASES.length) {
    throw new Error("cell index is outside the frozen bias table");
  }
  const base = featuresFor(seed, unique);
  const bias = CELL_FEATURE_BIASES[cell]!;
  const shifted = base.map((value, index) => ((value - 1 + bias + index * (cell + 1)) % 250) + 1);
  const features: VertexFeatures = [shifted[0]!, shifted[1]!, shifted[2]!, shifted[3]!];
  if (features.some((value) => !Number.isInteger(value) || value < 1 || value > 250)) {
    throw new Error("cell features left the legal range");
  }
  return features;
}

function scheduleFor(id: ClusterId) {
  const schedule = CLUSTER_SCHEDULES.find((item) => item.id === id);
  if (!schedule) throw new Error(`missing schedule for ${id}`);
  return schedule;
}

export function buildClusterTasks(id: ClusterId): readonly ClusterTask[] {
  const cluster: ClusterSpec = clusterById(id);
  const schedule = scheduleFor(id);
  if (schedule.seeds.length < 1) throw new Error(`${id} has no seeds`);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  const cold: Array<Omit<ClusterTask, "taskIndex" | "pass" | "taskId">> = [];
  const seenClusters = new Set<string>();
  const seenByCell = Array.from({ length: cluster.cells }, () => new Set<string>());
  for (const seed of schedule.seeds) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const cells: ClusterCellInput[] = [];
      for (let cell = 0; cell < cluster.cells; cell += 1) {
        const features = featuresForCell(seed, unique, cell);
        const signature = features.join(",");
        if (seenByCell[cell]!.has(signature)) {
          throw new Error(`${id} cell ${cell} repeats a cold signature at seed ${seed} unique ${unique}`);
        }
        seenByCell[cell]!.add(signature);
        cells.push({
          cell,
          features,
          signature,
          futureProbe: futureProbeFor(0),
        });
      }
      const clusterSignature = cells.map((cell) => cell.signature).join("|");
      if (seenClusters.has(clusterSignature)) throw new Error(`${id} cold cluster signature collision`);
      seenClusters.add(clusterSignature);
      cold.push({ cluster: id, seed, unique, clusterSignature, cells });
    }
  }
  const tasks: ClusterTask[] = [];
  for (let pass = 0; pass < STREAM_PASSES; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      const cells = item.cells.map((cell) => ({
        ...cell,
        futureProbe: futureProbeFor(taskIndex * cluster.cells + cell.cell),
      }));
      tasks.push({
        cluster: id,
        taskId: `v04-${id}-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        clusterSignature: item.clusterSignature,
        cells,
      });
    }
  }
  const expected = schedule.seeds.length * UNIQUES_PER_SEED * STREAM_PASSES;
  if (tasks.length !== expected || cold.length * STREAM_PASSES !== expected) {
    throw new Error(`${id} task stream length drifted`);
  }
  const firstPass = tasks.slice(0, cold.length);
  if (firstPass.some((task, index) => task.clusterSignature !== cold[index]!.clusterSignature)) {
    throw new Error(`${id} first pass is not the cold schedule`);
  }
  for (let pass = 1; pass < STREAM_PASSES; pass += 1) {
    for (let index = 0; index < cold.length; index += 1) {
      const task = tasks[pass * cold.length + index]!;
      if (task.clusterSignature !== cold[index]!.clusterSignature) {
        throw new Error(`${id} repeat is not a whole-cluster copy`);
      }
    }
  }
  return tasks;
}

export function buildVirtualSiliconV04Tasks(): Readonly<Record<ClusterId, readonly ClusterTask[]>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (CLUSTERS.length !== CLUSTER_SCHEDULES.length) throw new Error("a cluster is missing a schedule");
  const out = {} as Record<ClusterId, readonly ClusterTask[]>;
  for (const cluster of CLUSTERS) out[cluster.id] = buildClusterTasks(cluster.id);
  const overlap = out["two-cell"].some((left) => out["four-cell"].some((right) => right.seed === left.seed));
  if (overlap) throw new Error("2-cell and 4-cell seeds overlap");
  return out;
}
