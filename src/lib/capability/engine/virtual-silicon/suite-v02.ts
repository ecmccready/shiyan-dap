/**
 * Pre-registered task stream for Virtual Silicon V0.2.
 * Seeds were searched across fixtures/ and scripts/ and had no prior occurrence.
 * Reserved seeds are not used. The excluded integers are not copied here.
 * The feature generator, cell, and pass shape match Virtual Silicon V0.
 */
import { featuresFor, futureProbeFor, STREAM_PASSES, UNIQUES_PER_SEED } from "./suite";
import type { VertexFeatures } from "./cell";

/** Fresh seeds. No prior occurrence in fixtures/ or scripts/ at the time of pre-registration. */
export const FRESH_SEEDS = [910103, 910109, 910127, 910139] as const;

export { STREAM_PASSES, UNIQUES_PER_SEED };

export type VirtualSiliconV02Task = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly features: VertexFeatures;
  readonly signature: string;
  readonly futureProbe: VertexFeatures;
};

export function buildVirtualSiliconV02Tasks(): readonly VirtualSiliconV02Task[] {
  const cold: Array<Omit<VirtualSiliconV02Task, "taskIndex" | "pass" | "taskId" | "futureProbe">> = [];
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
  const tasks: VirtualSiliconV02Task[] = [];
  for (let pass = 0; pass < STREAM_PASSES; pass += 1) {
    for (const item of cold) {
      const taskIndex = tasks.length;
      tasks.push({
        taskId: `v02-p${pass}-s${item.seed}-u${item.unique}`,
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
