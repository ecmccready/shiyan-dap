/**
 * ACV-2.4 — deterministic objective sequences. A sequence plan names its seeds, the families allowed in the warm-up segment
 * ("seen") and the families introduced only after it ("unseen"), and the pre-registered placements: invalid objectives,
 * substrate requests, Virtual Silicon characterizations, poisoned memory entries, transfer decoys, repeated workloads,
 * composites, the independent-rerun subset and the memory-file tampering. Everything is a pure function of the plan.
 */
import { makeRng, subSeed } from "../aethel-v1/rng";
import { ACV2_FAMILIES, type Acv2FamilyId } from "../acv2/families";
import type { SubstrateId } from "../acv2/substrates";
import type { Acv24Objective, Acv24Request } from "./workspace";

export type InvalidKind = "unknown-family" | "size-off-ladder" | "external-dependency";
export type SequencePlan = {
  readonly name: string;
  readonly seeds: readonly number[];
  readonly warmup: number;
  readonly seen: readonly Acv2FamilyId[];
  readonly unseen: readonly Acv2FamilyId[];
  readonly split: number;
  readonly invalid: Readonly<Record<number, InvalidKind>>;
  readonly targets: Readonly<Record<number, SubstrateId>>;
  readonly hardware: readonly number[];
  readonly poison: readonly number[];
  readonly decoyFamilies: readonly Acv2FamilyId[];
  readonly duplicates: Readonly<Record<number, number>>;
  readonly compositeFrom: number;
  readonly compositeEvery: number;
  readonly rerunEvery: number;
  readonly tamperLines: readonly number[];
};

/** Full-scale size ranges of the acceptance workloads (snapped onto each family's ladder). */
export const SIZE_RANGES: Readonly<Record<Acv2FamilyId, readonly [number, number]>> = {
  matmul: [96, 224], gram: [96, 224], sort: [30000, 250000], conv: [500, 2400], "poly-sq": [500, 2400],
  spmv: [700, 2000], fft: [512, 2048], "graph-sp": [1600, 6400], "linear-solve": [150, 380], "pattern-match": [100000, 400000],
};
export const GENERAL_SYSTEM_SHARE = 0.25;

function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const a = [...xs], rng = makeRng(seed);
  for (let i = a.length - 1; i > 0; i -= 1) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function schedule(families: readonly Acv2FamilyId[], count: number, seed: number): Acv2FamilyId[] {
  const out: Acv2FamilyId[] = [];
  for (let round = 0; out.length < count; round += 1) out.push(...shuffled(families, subSeed(seed, `round-${round}`)));
  return out.slice(0, count);
}
function leafFor(family: Acv2FamilyId, seed: number): Acv24Request {
  const f = ACV2_FAMILIES[family], rng = makeRng(subSeed(seed, "leaf")), [lo, hi] = SIZE_RANGES[family];
  const size = family === "fft" ? [512, 1024, 2048][rng.int(0, 2)] : f.snap(rng.int(lo, hi));
  const distribution = family === "linear-solve" ? (rng.next() < GENERAL_SYSTEM_SHARE ? "general" : "spd-dd") : f.distributions[rng.int(0, f.distributions.length - 1)];
  return { kind: "leaf", family, size, seed, distribution };
}
function objective(id: string, workload: Acv24Request, target: SubstrateId, external: readonly string[] = []): Acv24Objective {
  return { objectiveId: id, originator: "workspace-autonomous", externalDependencies: external, workload, baseline: "frozen-reference-strategy", desiredOutcome: "lower-full-cost-same-verified-output", constraints: { correctness: "bit-exact-or-declared-tolerance", preferredTarget: target } };
}
export function isComposite(plan: SequencePlan, i: number): boolean {
  return i >= plan.compositeFrom && (i - plan.compositeFrom) % plan.compositeEvery === 0;
}

/** Families of the objective at index i (empty for invalid objectives), for fault placement and reporting. */
export function familiesOf(o: Acv24Objective): Acv2FamilyId[] {
  const out: Acv2FamilyId[] = [];
  const walk = (r: Acv24Request) => { if (r.kind === "composite") r.children.forEach(walk); else out.push(r.family as Acv2FamilyId); };
  walk(o.workload);
  return out;
}

export function buildSequence(plan: SequencePlan): Acv24Objective[] {
  const n = plan.seeds.length, base = plan.seeds[0];
  const warm = schedule(plan.seen, plan.warmup, subSeed(base, "warmup"));
  const main = schedule([...plan.seen, ...plan.unseen], n - plan.warmup, subSeed(base, "main"));
  const out: Acv24Objective[] = [];
  for (let i = 0; i < n; i += 1) {
    const s = plan.seeds[i], id = `${plan.name}-${String(i).padStart(3, "0")}`;
    const target: SubstrateId = plan.targets[i] ?? (plan.hardware.includes(i) ? "virtual-silicon" : "cpu");
    const inv = plan.invalid[i];
    const fam = i < plan.warmup ? warm[i] : main[i - plan.warmup];
    if (inv === "unknown-family") { out.push(objective(id, { kind: "leaf", family: "matrix-inverse-v9", size: 64, seed: s, distribution: "default" }, "cpu")); continue; }
    if (inv === "size-off-ladder") { out.push(objective(id, { kind: "leaf", family: "fft", size: 3000, seed: s, distribution: "default" }, "cpu")); continue; }
    if (inv === "external-dependency") { out.push(objective(id, leafFor(fam, s), "cpu", ["third-party-quote"])); continue; }
    if (plan.hardware.includes(i)) {
      const family: Acv2FamilyId = i % 2 === 0 ? "matmul" : "gram";
      out.push(objective(id, { kind: "leaf", family, size: 20 + (s % 13), seed: s, distribution: "default" }, "virtual-silicon"));
      continue;
    }
    const src = plan.duplicates[i];
    if (src !== undefined) { out.push(objective(id, out[src].workload, target)); continue; }
    if (isComposite(plan, i)) {
      const pool = i < plan.warmup ? plan.seen : [...plan.seen, ...plan.unseen];
      const others = pool.filter((f) => ACV2_FAMILIES[f].domain !== ACV2_FAMILIES[fam].domain);
      const other = others[makeRng(subSeed(s, "pair")).int(0, others.length - 1)];
      out.push(objective(id, { kind: "composite", label: `pipeline ${fam} + ${other}`, children: [leafFor(fam, subSeed(s, "c0")), leafFor(other, subSeed(s, "c1"))] }, target));
      continue;
    }
    out.push(objective(id, leafFor(fam, s), target));
  }
  return out;
}

/** Index of the first objective using each decoy family; it must be a single-leaf objective (a cold start by construction). */
export function decoyIndices(plan: SequencePlan, seq: readonly Acv24Objective[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const fam of plan.decoyFamilies) {
    const i = seq.findIndex((o, k) => !plan.invalid[k] && familiesOf(o).includes(fam));
    if (i < 0) throw new Error(`decoy family ${fam} never appears`);
    if (seq[i].workload.kind !== "leaf") throw new Error(`first ${fam} objective is a composite`);
    out[fam] = i;
  }
  return out;
}
