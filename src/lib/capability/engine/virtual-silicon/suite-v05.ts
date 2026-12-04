/**
 * Pre-registered workload for Virtual Silicon V0.5.
 * Same 4-cell feature map and repeat schedule shape as V0.4.
 * The four seeds had no prior decimal occurrence under fixtures, scripts, src, or hw.
 * Reserved seeds 9 and 13 are not used. Earlier seeds are not copied into this file.
 */
import type { VertexFeatures } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_FEATURE_BIASES, featuresForCell } from "./suite-v04";

export { CELL_FEATURE_BIASES };

export const STREAM_PASSES = 4;

export const V05_SEEDS = [4182031, 4182043, 4182061, 4182073] as const;

export const FRESH_SEEDS = V05_SEEDS;

export type ClusterCellInput = {
  readonly cell: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type ClusterTask = {
  readonly cluster: "four-cell";
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly clusterSignature: string;
  readonly cells: readonly ClusterCellInput[];
};

export function buildVirtualSiliconV05Tasks(): readonly ClusterTask[] {
  if (FOUR_CELL.cells !== 4) throw new Error("V0.5 requires the V0.4 4-cell cluster");
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (UNIQUES_PER_SEED !== 4 || STREAM_PASSES !== 4) throw new Error("V0.5 schedule shape drifted");
  if (CELL_FEATURE_BIASES.length !== 4) throw new Error("cell feature bias table drifted");
  const cold: Array<Omit<ClusterTask, "taskIndex" | "pass" | "taskId">> = [];
  const seenClusters = new Set<string>();
  const seenByCell = Array.from({ length: FOUR_CELL.cells }, () => new Set<string>());
  for (const seed of FRESH_SEEDS) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const base = featuresFor(seed, unique);
      if (base.length !== 4) throw new Error("feature generator drifted");
      const cells: ClusterCellInput[] = [];
      for (let cell = 0; cell < FOUR_CELL.cells; cell += 1) {
        const features = featuresForCell(seed, unique, cell);
        const signature = features.join(",");
        if (seenByCell[cell]!.has(signature)) {
          throw new Error(`cell ${cell} repeats a cold signature at seed ${seed} unique ${unique}`);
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
      if (seenClusters.has(clusterSignature)) throw new Error("cold cluster signature collision");
      seenClusters.add(clusterSignature);
      cold.push({ cluster: "four-cell", seed, unique, clusterSignature, cells });
    }
  }
  const tasks: ClusterTask[] = [];
  for (let pass = 0; pass < STREAM_PASSES; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      const cells = item.cells.map((cell) => ({
        ...cell,
        futureProbe: futureProbeFor(taskIndex * FOUR_CELL.cells + cell.cell),
      }));
      tasks.push({
        cluster: "four-cell",
        taskId: `v05-four-cell-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        clusterSignature: item.clusterSignature,
        cells,
      });
    }
  }
  const expected = FRESH_SEEDS.length * UNIQUES_PER_SEED * STREAM_PASSES;
  if (tasks.length !== expected || cold.length * STREAM_PASSES !== expected) {
    throw new Error("V0.5 task stream length drifted");
  }
  return tasks;
}
