/**
 * Pre-registered task stream for Virtual Silicon V0.
 * Seeds were searched across fixtures/ and scripts/ and had no prior occurrence.
 * Reserved seeds, including 9 and 13, are not used. The excluded integers are not copied here.
 */
import type { VertexFeatures } from "./cell";

/** Fresh seeds. No prior occurrence in fixtures/ or scripts/ at the time of pre-registration. */
export const FRESH_SEEDS = [810011, 810019, 810023, 660017] as const;

export const UNIQUES_PER_SEED = 4;
export const STREAM_PASSES = 4;

export type VirtualSiliconTask = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

function lcg(state: number): number {
  return (Math.imul(1664525, state) + 1013904223) >>> 0;
}

export function featuresFor(seed: number, unique: number): VertexFeatures {
  if (!Number.isInteger(seed) || seed <= 0) throw new Error("seed must be a positive integer");
  if (!Number.isInteger(unique) || unique < 0 || unique >= UNIQUES_PER_SEED) throw new Error("unique index is out of range");
  let state = seed >>> 0;
  const warmup = unique * 4 + 4;
  for (let index = 0; index < warmup; index += 1) state = lcg(state);
  const features: [number, number, number, number] = [0, 0, 0, 0];
  for (let vertex = 0; vertex < 4; vertex += 1) {
    state = lcg(state);
    features[vertex] = (state % 250) + 1;
  }
  return features;
}

export function futureProbeFor(taskIndex: number): VertexFeatures {
  return [-1, -1, -1, taskIndex];
}

export function buildVirtualSiliconTasks(): readonly VirtualSiliconTask[] {
  const cold: Array<Omit<VirtualSiliconTask, "taskIndex" | "pass" | "taskId" | "futureProbe">> = [];
  const seen = new Set<string>();
  for (const seed of FRESH_SEEDS) {
    for (let unique = 0; unique < UNIQUES_PER_SEED; unique += 1) {
      const features = featuresFor(seed, unique);
      const signature = features.join(",");
      if (seen.has(signature)) throw new Error(`signature collision at seed ${seed} unique ${unique}`);
      seen.add(signature);
      cold.push({ seed, unique, features, signature });
    }
  }
  const tasks: VirtualSiliconTask[] = [];
  for (let pass = 0; pass < STREAM_PASSES; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      tasks.push({
        taskId: `v0-p${pass}-s${item.seed}-u${item.unique}`,
        taskIndex,
        pass,
        seed: item.seed,
        unique: item.unique,
        features: item.features,
        signature: item.signature,
        futureProbe: futureProbeFor(taskIndex),
      });
    }
  }
  const expected = FRESH_SEEDS.length * UNIQUES_PER_SEED * STREAM_PASSES;
  if (tasks.length !== expected) throw new Error("task stream length drifted");
  return tasks;
}
