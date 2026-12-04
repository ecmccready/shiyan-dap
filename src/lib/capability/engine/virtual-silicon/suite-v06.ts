/**
 * Pre-registered workload grid for Virtual Silicon V0.6.
 * Four small cells. Each factor the question names appears at two or more declared values.
 * Calibration uniques are 0 and 1. Evaluation uniques are 2 and 3. The splits do not share a signature.
 * The eight seeds had no prior decimal occurrence under fixtures, scripts, src, or hw.
 * Reserved seeds 9 and 13 are not used.
 */
import type { VertexFeatures } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { featuresForCell } from "./suite-v04";

export const CALIBRATION_UNIQUES = [0, 1] as const;
export const EVALUATION_UNIQUES = [2, 3] as const;

export const WORKLOADS = [
  {
    id: "repeat",
    passes: 4,
    profile: "compact",
    cellWorkload: 1,
    commWeight: 1,
    seeds: [5182031, 5182043],
    factor: "High repetition. Four passes of each cold cluster. Compact features, vertex ledger once, communication weight 1.",
  },
  {
    id: "once",
    passes: 1,
    profile: "compact",
    cellWorkload: 1,
    commWeight: 1,
    seeds: [5182061, 5182073],
    factor: "No repetition. One pass, so a barrier arm has no hit. Compact features, vertex ledger once, communication weight 1.",
  },
  {
    id: "wide-comm",
    passes: 4,
    profile: "spread",
    cellWorkload: 1,
    commWeight: 4,
    seeds: [5182091, 5182117],
    factor: "Spread feature map and communication weight 4. Four passes, vertex ledger once.",
  },
  {
    id: "heavy",
    passes: 2,
    profile: "compact",
    cellWorkload: 3,
    commWeight: 1,
    seeds: [5182129, 5182141],
    factor: "Medium repetition, two passes, and a vertex ledger counted three times. Compact features, communication weight 1.",
  },
] as const;

export type WorkloadId = (typeof WORKLOADS)[number]["id"];
export type ResidueProfile = (typeof WORKLOADS)[number]["profile"];
export type SplitName = "calibration" | "evaluation";

export const FRESH_SEEDS = WORKLOADS.flatMap((workload) => [...workload.seeds]) as readonly number[];

export type ClusterCellInput = {
  readonly cell: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export type V06Task = {
  readonly workload: WorkloadId;
  readonly split: SplitName;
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

function uniquesFor(split: SplitName): readonly number[] {
  return split === "calibration" ? CALIBRATION_UNIQUES : EVALUATION_UNIQUES;
}

export function buildWorkloadSplit(id: WorkloadId, split: SplitName): readonly V06Task[] {
  const workload = workloadById(id);
  if (FOUR_CELL.cells !== 4) throw new Error("V0.6 requires the V0.4 4-cell cluster");
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (workload.cellWorkload < 1 || workload.commWeight < 1) throw new Error("weights must be positive integers");
  if (workload.passes < 1) throw new Error("a workload needs at least one pass");
  const uniques = uniquesFor(split);
  const cold: Array<Omit<V06Task, "taskIndex" | "pass" | "taskId" | "split">> = [];
  const seenClusters = new Set<string>();
  const seenByCell = Array.from({ length: FOUR_CELL.cells }, () => new Set<string>());
  for (const seed of workload.seeds) {
    for (const unique of uniques) {
      const cells: ClusterCellInput[] = [];
      for (let cell = 0; cell < FOUR_CELL.cells; cell += 1) {
        const features = featuresForProfile(seed, unique, cell, workload.profile);
        const signature = features.join(",");
        if (seenByCell[cell]!.has(signature)) {
          throw new Error(`${id} ${split} repeats a cold signature on cell ${cell}`);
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
      if (seenClusters.has(clusterSignature)) throw new Error(`${id} ${split} cold cluster signature collision`);
      seenClusters.add(clusterSignature);
      cold.push({ workload: id, seed, unique, clusterSignature, cells });
    }
  }
  const tasks: V06Task[] = [];
  for (let pass = 0; pass < workload.passes; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      const cells = item.cells.map((cell) => ({
        ...cell,
        futureProbe: futureProbeFor(taskIndex * FOUR_CELL.cells + cell.cell),
      }));
      tasks.push({
        workload: id,
        split,
        taskId: `v06-${id}-${split}-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        clusterSignature: item.clusterSignature,
        cells,
      });
    }
  }
  const expected = workload.seeds.length * uniques.length * workload.passes;
  if (tasks.length !== expected) throw new Error(`${id} ${split} task count drifted`);
  if (split === "calibration" && tasks.some((task) => task.unique > 1)) throw new Error("calibration saw an evaluation unique");
  if (split === "evaluation" && tasks.some((task) => task.unique < 2)) throw new Error("evaluation saw a calibration unique");
  return tasks;
}

export function buildVirtualSiliconV06Tasks(): Readonly<Record<WorkloadId, { readonly calibration: readonly V06Task[]; readonly evaluation: readonly V06Task[] }>> {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const baseProbe = featuresFor(FRESH_SEEDS[0]!, 0);
  if (baseProbe.length !== 4) throw new Error("feature generator drifted");
  const out = {} as Record<WorkloadId, { calibration: readonly V06Task[]; evaluation: readonly V06Task[] }>;
  const seen = new Set<string>();
  for (const workload of WORKLOADS) {
    const calibration = buildWorkloadSplit(workload.id, "calibration");
    const evaluation = buildWorkloadSplit(workload.id, "evaluation");
    for (const task of [...calibration, ...evaluation]) {
      if (seen.has(task.clusterSignature) && task.pass === 0) {
        throw new Error("two workloads share a cold cluster signature");
      }
      if (task.pass === 0) seen.add(task.clusterSignature);
    }
    const calibrationSignatures = new Set(calibration.filter((task) => task.pass === 0).map((task) => task.clusterSignature));
    if (evaluation.some((task) => calibrationSignatures.has(task.clusterSignature))) {
      throw new Error(`${workload.id} evaluation repeats a calibration signature`);
    }
    out[workload.id] = { calibration, evaluation };
  }
  return out;
}
