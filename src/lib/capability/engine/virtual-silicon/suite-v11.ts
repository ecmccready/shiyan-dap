/**
 * Pre-registered tasks for Virtual Silicon V1.1 (autonomous multiscale strategy selection).
 * The four V1.0 workload families keep their exact shape (profile, hot and cold widths, run structure).
 * Every held-out workload has a separate calibration instance of the same family on different fresh seeds.
 * 108 fresh seeds: 54 for calibration, 54 for held-out. Seeds 9 and 13 and every seed of an earlier fixture are excluded.
 * This module imports V0 through V1.0 unchanged and writes nothing outside its return value.
 */
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import { EPOCHS_PER_RUN, RUNS, TASKS_PER_EPOCH, TASKS_PER_RUN, WORKLOADS as V10_FAMILIES, type CellInputV10, type V10Task, type WorkloadId as FamilyId } from "./suite-v10";

export { EPOCHS_PER_RUN, RUNS, TASKS_PER_EPOCH, TASKS_PER_RUN };
export type { FamilyId };

export const SEED_BASE = 13418003;
export const SEED_STEP = 12;

/** Pre-declared held-out order. The policy for workload i may consult only records written by workloads 0..i-1. */
export const HELD_OUT_ORDER = [
  { id: "repeat-cycle", family: "repeat-cycle" },
  { id: "hot-cold", family: "hot-cold" },
  { id: "no-repeat", family: "no-repeat" },
  { id: "cross-run", family: "cross-run" },
  { id: "repeat-cycle-b", family: "repeat-cycle" },
  { id: "no-repeat-b", family: "no-repeat" },
] as const satisfies readonly { readonly id: string; readonly family: FamilyId }[];

export type InstanceId = (typeof HELD_OUT_ORDER)[number]["id"];
export type Phase = "calibration" | "held-out";

function family(id: FamilyId) {
  const found = V10_FAMILIES.find((item) => item.id === id);
  if (!found) throw new Error(`missing family ${id}`);
  return found;
}

/** Seeds a family instance needs: hot seeds plus cold seeds, the same counts as the V1.0 family. */
export function seedCount(id: FamilyId): number {
  const spec = family(id);
  return spec.hotSeeds.length + spec.coldSeeds.length;
}

const PER_PHASE = HELD_OUT_ORDER.reduce((sum, item) => sum + seedCount(item.family), 0);

/** Calibration seeds are the first block, held-out seeds the second, both in held-out order. */
export function seedsFor(instance: InstanceId, phase: Phase): readonly number[] {
  let offset = phase === "calibration" ? 0 : PER_PHASE;
  for (const item of HELD_OUT_ORDER) {
    const count = seedCount(item.family);
    if (item.id === instance) return Array.from({ length: count }, (_, k) => SEED_BASE + SEED_STEP * (offset + k));
    offset += count;
  }
  throw new Error(`missing instance ${instance}`);
}

export const FRESH_SEEDS: readonly number[] = (["calibration", "held-out"] as const).flatMap((phase) => HELD_OUT_ORDER.flatMap((item) => [...seedsFor(item.id, phase)]));

export type V11Task = V10Task & { readonly instance: InstanceId; readonly phase: Phase };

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

/** Same construction as the V1.0 family builder, with the instance's own seeds. */
export function buildInstance(instance: InstanceId, phase: Phase): readonly V11Task[] {
  const familyId = HELD_OUT_ORDER.find((item) => item.id === instance)!.family;
  const spec = family(familyId);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  const seeds = seedsFor(instance, phase);
  const hotSeeds = seeds.slice(0, spec.hotSeeds.length);
  const coldSeeds = seeds.slice(spec.hotSeeds.length);
  const hot: Identity[] = hotSeeds.flatMap((seed) => spec.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold: Identity[] = coldSeeds.flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== spec.hotPerEpoch) throw new Error(`${instance} hot set drifted`);
  const coldPerRun = spec.coldPerEpoch * EPOCHS_PER_RUN;
  const coldNeeded = spec.coldAcrossRuns === "fresh" ? coldPerRun * RUNS : coldPerRun;
  if (cold.length !== coldNeeded) throw new Error(`${instance} cold set drifted`);
  const tasks: V11Task[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const runCold = spec.coldAcrossRuns === "fresh" ? cold.slice(run * coldPerRun, (run + 1) * coldPerRun) : cold;
    for (let epoch = 0; epoch < EPOCHS_PER_RUN; epoch += 1) {
      const items = [...hot, ...runCold.slice(epoch * spec.coldPerEpoch, (epoch + 1) * spec.coldPerEpoch)];
      items.forEach((item, slot) => {
        const taskIndex = tasks.length;
        const cells = cellsFor(item.seed, item.unique, spec.profile, taskIndex);
        tasks.push({
          workload: familyId,
          instance,
          phase,
          taskId: `v11-${instance}-${phase}-r${run}-e${epoch}-k${slot}-s${item.seed}-u${item.unique}-i${taskIndex}`,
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
  if (tasks.length !== RUNS * TASKS_PER_RUN) throw new Error(`${instance} task count drifted`);
  return tasks;
}

export type V11Schedule = Readonly<Record<InstanceId, Readonly<Record<Phase, readonly V11Task[]>>>>;

export function buildVirtualSiliconV11Tasks(): V11Schedule {
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  const out = {} as Record<InstanceId, Record<Phase, readonly V11Task[]>>;
  const identityBySignature = new Map<string, string>();
  for (const item of HELD_OUT_ORDER) {
    const both = { calibration: buildInstance(item.id, "calibration"), "held-out": buildInstance(item.id, "held-out") };
    for (const task of [...both.calibration, ...both["held-out"]]) {
      const identity = `${task.seed}:${task.unique}`;
      const prior = identityBySignature.get(task.signature);
      if (prior !== undefined && prior !== identity) throw new Error("two different task identities share a supercluster signature");
      identityBySignature.set(task.signature, identity);
    }
    const calibrationSeeds = new Set(both.calibration.map((task) => task.seed));
    if (both["held-out"].some((task) => calibrationSeeds.has(task.seed))) throw new Error("calibration and held-out share a seed");
    out[item.id] = both;
  }
  return out;
}

/** Workload signature words used as the experience-record identity: family shape only, never seeds. */
export function workloadSignature(familyId: FamilyId): readonly number[] {
  const spec = family(familyId);
  const familyCode = V10_FAMILIES.findIndex((item) => item.id === familyId) + 1;
  const profileCode = spec.profile === "compact" ? 1 : 2;
  const acrossRunsCode = spec.coldAcrossRuns === "fresh" ? 1 : 2;
  return [familyCode, profileCode, spec.hotPerEpoch, spec.coldPerEpoch, acrossRunsCode, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH];
}
