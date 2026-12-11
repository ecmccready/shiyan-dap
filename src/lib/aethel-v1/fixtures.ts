/**
 * ACV-1 fixtures — fresh, pre-registered end-to-end customer objectives generated deterministically from seeds. The held-out
 * sequence (96 objectives) and the disclosed smoke sequence (24 objectives) use disjoint fresh seed blocks (taken-acv1.ts).
 * Every pre-registered fault is placed by position: invalid objectives, executor crashes, unavailable-target requests,
 * Virtual Silicon characterization requests, poisoned reuse entries and the persisted-memory tampering between processes.
 */
import { makeRng, subSeed, type Rng } from "./rng";
import type { SubstrateId } from "./compute-abstraction";
import type { CustomerObjective, WorkloadRequest } from "./types";
import { isFamilyId, type FamilyId, type LeafSpec, type SizeClass, type SortDistribution } from "./workloads";

export type InvalidKind = "unknown-family" | "size-out-of-range" | "declared-cost";

export type SequencePlan = {
  readonly name: "heldout" | "smoke" | "dev";
  readonly seeds: readonly number[];
  readonly split: number;
  readonly unseenFrom: number;
  readonly invalid: Readonly<Record<number, InvalidKind>>;
  readonly crash: readonly number[];
  readonly targets: Readonly<Record<number, SubstrateId>>;
  readonly hardware: readonly number[];
  readonly poison: Readonly<Record<number, { readonly family: FamilyId; readonly sizeClass: SizeClass; readonly distribution?: SortDistribution }>>;
  /** Tampering of the persisted memory file between process 1 and process 2: line indices whose content is altered. */
  readonly tamperLines: readonly number[];
};

export const SIZE_RANGES: Readonly<Record<FamilyId, Readonly<Record<SizeClass, readonly [number, number]>>>> = {
  "int-matmul": { S: [32, 56], M: [72, 120], L: [160, 256] },
  "int-gram": { S: [32, 56], M: [72, 120], L: [160, 256] },
  "int-sort": { S: [4000, 16000], M: [30000, 80000], L: [120000, 240000] },
  "modp-convolution": { S: [96, 224], M: [320, 896], L: [1100, 2000] },
  "modp-poly-square": { S: [96, 224], M: [320, 896], L: [1100, 2000] },
};

function pickClass(rng: Rng): SizeClass {
  const u = rng.next();
  return u < 0.25 ? "S" : u < 0.6 ? "M" : "L";
}

function leaf(rng: Rng, seed: number, family: FamilyId, cls: SizeClass, label: string, forced?: SortDistribution): WorkloadRequest {
  const [lo, hi] = SIZE_RANGES[family][cls];
  const size = rng.int(lo, hi);
  const s = subSeed(seed, label);
  if (family === "int-sort") {
    const drawn: SortDistribution = (["uniform", "few-unique", "nearly-sorted"] as const)[rng.int(0, 2)];
    const d = forced ?? drawn;
    return { kind: "leaf", family, size, seed: s, distribution: d };
  }
  return { kind: "leaf", family, size, seed: s };
}

function pickFamily(rng: Rng, unseen: boolean, dense = false): FamilyId {
  const u = rng.next();
  if (dense) return unseen && u < 0.5 ? "int-gram" : "int-matmul";
  if (unseen && u < 0.3) return u < 0.15 ? "int-gram" : "modp-poly-square";
  const v = rng.next();
  return v < 0.3 ? "int-matmul" : v < 0.65 ? "int-sort" : "modp-convolution";
}

export function buildObjective(plan: SequencePlan, i: number): CustomerObjective {
  const seed = plan.seeds[i];
  const rng = makeRng(seed);
  const unseen = i >= plan.unseenFrom;
  const hw = plan.hardware.includes(i);
  const poison = plan.poison[i];
  const firstFamily = poison ? poison.family : pickFamily(rng, unseen, hw);
  const firstClass = poison ? poison.sizeClass : pickClass(rng);
  const first = leaf(rng, seed, firstFamily, firstClass, "leaf-0", poison?.distribution);
  let workload: WorkloadRequest = first;
  if (i % 6 === 3) {
    const b = leaf(rng, seed, pickFamily(rng, unseen), pickClass(rng), "leaf-1");
    const c = leaf(rng, seed, pickFamily(rng, unseen), pickClass(rng), "leaf-2");
    workload = i % 12 === 3
      ? { kind: "composite", label: `pipeline-${i}`, children: [first, { kind: "composite", label: `stage-${i}`, children: [b, c] }] }
      : { kind: "composite", label: `pipeline-${i}`, children: [first, b] };
  }
  return {
    objectiveId: `acv1-${plan.name}-${String(i).padStart(3, "0")}`,
    customerRef: `fixture-customer-${i % 4}`,
    workload,
    currentApproach: "family-baseline-strategy",
    currentCostBasis: "measured-at-intake",
    constraints: { correctness: "bit-exact", maxCpuMs: 5000, preferredTarget: plan.targets[i] ?? "cpu", hardwareCharacterization: hw },
    desiredOutcome: "lower-cost-same-output",
    injection: plan.crash.includes(i) ? "executor-crash" : null,
  };
}

/** The raw objective as Workspace A submits it; invalid positions are corrupted in a pre-registered way. */
export function buildRawObjective(plan: SequencePlan, i: number): unknown {
  const o = buildObjective(plan, i);
  const kind = plan.invalid[i];
  if (!kind) return o;
  if (kind === "unknown-family") return { ...o, workload: { kind: "leaf", family: "int-fft", size: 64, seed: 1 } };
  if (kind === "size-out-of-range") return { ...o, workload: { kind: "leaf", family: "int-sort", size: 10_000_000, seed: 1 } };
  return { ...o, currentCostBasis: "declared", declaredCurrentCost: "customer-stated figure" };
}

export function buildSequence(plan: SequencePlan): unknown[] {
  return plan.seeds.map((_, i) => buildRawObjective(plan, i));
}

/** Leaves of a workload request with the same leaf IDs the engine assigns (used by the harness and the verifier). */
export function leavesOf(objectiveId: string, req: WorkloadRequest): { leafId: string; spec: LeafSpec }[] {
  const out: { leafId: string; spec: LeafSpec }[] = [];
  const walk = (r: WorkloadRequest, path: number[]) => {
    if (r.kind === "composite") { r.children.forEach((c, i) => walk(c, [...path, i])); return; }
    if (!isFamilyId(r.family)) return;
    out.push({ leafId: `${objectiveId}/${path.length ? path.join(".") : "0"}`, spec: { family: r.family, size: r.size, seed: r.seed, ...(r.distribution ? { distribution: r.distribution } : {}) } });
  };
  walk(req, []);
  return out;
}
