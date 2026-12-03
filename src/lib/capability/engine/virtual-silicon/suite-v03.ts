/**
 * Pre-registered task streams for Virtual Silicon V0.3.
 * The face-sum skip-and-recovery rule is unchanged.
 * Each bin changes only the miss rate and the feature schedule that sets the face-sum residues.
 * Seeds had no prior occurrence under fixtures/ or scripts/ when this schedule was frozen.
 */
import { featuresFor, futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import type { VertexFeatures } from "./cell";

export { UNIQUES_PER_SEED };

/** Declared RTL simulation feature grid. Each value is a legal vertex feature. */
export const RTL_SIM_FEATURE_GRID = [1, 17, 250] as const;

export const MISS_RATE_BINS = [
  {
    id: "low",
    label: "low",
    missRateMinNumerator: 10,
    missRateMinDenominator: 100,
    missRateMaxNumerator: 15,
    missRateMaxDenominator: 100,
    seeds: [1830211, 1830223, 1830253, 1830263] as const,
    fullPasses: 8,
    extraRepeats: 0,
  },
  {
    id: "medium",
    label: "medium",
    missRateMinNumerator: 25,
    missRateMinDenominator: 100,
    missRateMaxNumerator: 35,
    missRateMaxDenominator: 100,
    seeds: [1830287, 1830307, 1830319, 1830331] as const,
    fullPasses: 3,
    extraRepeats: 0,
  },
  {
    id: "high",
    label: "high",
    missRateMinNumerator: 60,
    missRateMinDenominator: 100,
    missRateMaxNumerator: 75,
    missRateMaxDenominator: 100,
    seeds: [1830337, 1830341, 1830343, 1830347] as const,
    fullPasses: 1,
    extraRepeats: 8,
  },
] as const;

export type MissRateBinId = (typeof MISS_RATE_BINS)[number]["id"];

export const FRESH_SEEDS = MISS_RATE_BINS.flatMap((bin) => [...bin.seeds]) as readonly number[];

export type VirtualSiliconV03Task = {
  readonly bin: MissRateBinId;
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

type ColdTask = {
  readonly seed: number;
  readonly unique: number;
  readonly features: VertexFeatures;
  readonly signature: string;
};

function coldTasks(seeds: readonly number[]): ColdTask[] {
  const cold: ColdTask[] = [];
  const seen = new Set<string>();
  for (const seed of seeds) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const features = featuresFor(seed, unique);
      const signature = features.join(",");
      if (seen.has(signature)) throw new Error(`signature collision at seed ${seed} unique ${unique}`);
      seen.add(signature);
      cold.push({ seed, unique, features, signature });
    }
  }
  return cold;
}

export function missRateInDeclaredRange(
  misses: number,
  total: number,
  bin: (typeof MISS_RATE_BINS)[number],
): boolean {
  if (misses <= 0 || total <= 0 || misses > total) return false;
  const atLeastMin = misses * bin.missRateMinDenominator >= bin.missRateMinNumerator * total;
  const atMostMax = misses * bin.missRateMaxDenominator <= bin.missRateMaxNumerator * total;
  return atLeastMin && atMostMax;
}

export function buildVirtualSiliconV03Bin(bin: (typeof MISS_RATE_BINS)[number]): readonly VirtualSiliconV03Task[] {
  if (bin.fullPasses < 1) throw new Error(`${bin.id} needs at least one pass`);
  if (bin.extraRepeats < 0) throw new Error(`${bin.id} extra repeats are negative`);
  const cold = coldTasks(bin.seeds);
  if (bin.extraRepeats > cold.length) throw new Error(`${bin.id} repeats more signatures than the cold set`);
  const tasks: VirtualSiliconV03Task[] = [];
  const push = (pass: number, item: ColdTask) => {
    const taskIndex = tasks.length;
    tasks.push({
      bin: bin.id,
      taskId: `v03-${bin.id}-p${pass}-s${item.seed}-u${item.unique}-i${taskIndex}`,
      taskIndex,
      pass,
      seed: item.seed,
      unique: item.unique,
      features: item.features,
      signature: item.signature,
      futureProbe: futureProbeFor(taskIndex),
    });
  };
  for (let pass = 0; pass < bin.fullPasses; pass += 1) {
    for (const item of cold) push(pass, item);
  }
  for (let index = 0; index < bin.extraRepeats; index += 1) {
    push(bin.fullPasses, cold[index]!);
  }
  const expected = cold.length * bin.fullPasses + bin.extraRepeats;
  if (tasks.length !== expected) throw new Error(`${bin.id} task stream length drifted`);
  const firstSeen = new Set<string>();
  let misses = 0;
  for (const task of tasks) {
    if (!firstSeen.has(task.signature)) {
      firstSeen.add(task.signature);
      misses += 1;
    }
  }
  if (misses !== cold.length) throw new Error(`${bin.id} cold signatures are not all first seen before a repeat`);
  if (!missRateInDeclaredRange(misses, tasks.length, bin)) {
    throw new Error(`${bin.id} miss rate ${misses}/${tasks.length} is outside the declared range`);
  }
  return tasks;
}

export function buildVirtualSiliconV03Tasks(): Readonly<Record<MissRateBinId, readonly VirtualSiliconV03Task[]>> {
  const bins = {} as Record<MissRateBinId, readonly VirtualSiliconV03Task[]>;
  for (const bin of MISS_RATE_BINS) bins[bin.id] = buildVirtualSiliconV03Bin(bin);
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  return bins;
}
