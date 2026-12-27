/**
 * M563 - Cryptographically verified disjoint 3-generation workload taxonomy, shared deterministic
 * CPU_LIVE kernels, independent SHA-256 oracles and five-term cost accounting for the
 * Multi-Generation Unseen-Workload Successor Convergence sequence (Pass 1, PR 1 of 5, M563-M577).
 *
 * Generations (each family has its own deterministic seed and input):
 *   GEN_1_SEED              seed-matmul, seed-reduce, seed-ring, seed-decode
 *   GEN_2_UNSEEN_HELD_OUT   heldout-gemv, heldout-stencil, heldout-scan, heldout-transpose
 *   GEN_3_DEEP_UNSEEN_COMPOSITIONAL
 *                           comp-fused-gemv-reduce, comp-blocked-stencil-scan,
 *                           comp-ring-kv-pack, comp-cache-transpose-dot
 *   OOD_NON_WIN_CONTROL     ood-already-optimal-reduce, ood-incompressible-hash-mix
 *
 * Disjointness proof: every family publishes an input SHA-256, a family identity SHA-256
 * (family id + generation + role + seed + shape + input hash) and a structural signature SHA-256
 * (family id + kernel composition). The proof checks that all 14 input hashes, identity hashes and
 * structural signatures are pairwise distinct, that the four generation/control sets share no
 * member, and that no Gen-3 compositional family reuses a Gen-1 or Gen-2 family id. Every family
 * also carries a Merkle inclusion proof against the taxonomy Merkle root.
 *
 * Every kernel executes live on CPU_LIVE and returns its numeric output plus an instrumented
 * five-term operation-cost ledger (Compute + Memory + Network + Coordination + Overhead). Memory
 * cost models cache-line locality deterministically (1 unit on a line hit, 8 units on a line miss).
 * All inputs are small integers, so every exact strategy yields bit-identical Float64 output and the
 * independent oracle (a fixed reference strategy written separately) compares by SHA-256.
 *
 * Honesty: Profile A CPU_LIVE is the sole live execution substrate. Profile B Virtual Silicon is
 * SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false). Profile C physical chip is
 * NOT_ESTABLISHED. Nothing here runs on or claims a GPU, TPU, Blackwell device or physical board.
 */
import { createHash } from "node:crypto";

export const M563_CONTRACT = "aethel.multigen-successor.m563-disjoint-workload-taxonomy/1" as const;
export const M563_MILESTONE = "M563" as const;
export const MG_SEQUENCE = "M563-M577 Multi-Generation Unseen-Workload Successor Convergence" as const;
export const M563_PASS = "PASS_1_MULTIGEN_COMPOUNDING_ENGINE_CPU_LIVE" as const;
export const M563_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M563_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multigen-successor/m563-disjoint-workload-taxonomy.ts",
  "scripts/check-m563-disjoint-workload-taxonomy.ts",
]);

export const MG_HONESTY_FOOTER: string =
  'CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false); 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5); customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board".';

export interface MultigenHonestyBlock {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "SIMULATION_ONLY";
  readonly profileC: "NOT_ESTABLISHED";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
  readonly autoMergeAllowed: false;
}

export const MULTIGEN_HONESTY: MultigenHonestyBlock = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
  profileB: "SIMULATION_ONLY",
  profileC: "NOT_ESTABLISHED",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  liveHardwareMeasured: false,
  blackwellHardwareExecuted: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  scp4dStatus: "STUB_ONLY",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
  billingWritesEnabled: false,
  autoBillingAllowed: false,
  autoMergeAllowed: false,
});

const HONESTY_EXPECTATIONS: Readonly<Record<string, string | boolean>> = Object.freeze({ ...MULTIGEN_HONESTY });

/** Rejection codes for any honesty block deviating from the strict Profile A/B/C contract. */
export function auditHonesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const codes: string[] = [];
  for (const k of Object.keys(HONESTY_EXPECTATIONS)) {
    if (candidate[k] !== HONESTY_EXPECTATIONS[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  for (const k of Object.keys(candidate)) {
    if (!(k in HONESTY_EXPECTATIONS)) codes.push("HONESTY_UNKNOWN_FIELD_" + k);
  }
  return codes;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function sha256Float64(values: Float64Array): string {
  return createHash("sha256").update(Buffer.from(values.buffer, values.byteOffset, values.byteLength)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------------------------
// Five-term cost
// ---------------------------------------------------------------------------------------------

export interface FiveTermCost {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly total: number;
}

export interface MutableCost {
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
}

export function zeroMutable(): MutableCost {
  return { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
}

export function freezeCost(c: MutableCost): FiveTermCost {
  return Object.freeze({
    compute: c.compute,
    memory: c.memory,
    network: c.network,
    coordination: c.coordination,
    overhead: c.overhead,
    total: c.compute + c.memory + c.network + c.coordination + c.overhead,
  });
}

export function costOfOverhead(overhead: number): FiveTermCost {
  return freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead });
}

export function addCosts(a: FiveTermCost, b: FiveTermCost): FiveTermCost {
  return freezeCost({
    compute: a.compute + b.compute,
    memory: a.memory + b.memory,
    network: a.network + b.network,
    coordination: a.coordination + b.coordination,
    overhead: a.overhead + b.overhead,
  });
}

export function sumCosts(list: readonly FiveTermCost[]): FiveTermCost {
  let acc = freezeCost(zeroMutable());
  for (const c of list) acc = addCosts(acc, c);
  return acc;
}

export const ZERO_COST: FiveTermCost = freezeCost(zeroMutable());

/** Deterministic cache-line locality model: 8 Float64 elements per line. */
export class LineTracker {
  private readonly last = new Map<string, number>();
  touch(cost: MutableCost, tag: string, index: number): void {
    const line = Math.floor(index / 8);
    const prev = this.last.get(tag);
    cost.memory += prev === line ? 1 : 8;
    this.last.set(tag, line);
  }
}

// ---------------------------------------------------------------------------------------------
// Taxonomy
// ---------------------------------------------------------------------------------------------

export type GenerationId = "GEN_1_SEED" | "GEN_2_UNSEEN_HELD_OUT" | "GEN_3_DEEP_UNSEEN_COMPOSITIONAL" | "OOD_NON_WIN_CONTROL";

export type MotifId =
  | "STRIDED"
  | "INNER_REDUCTION"
  | "ROW_STREAM"
  | "SEQUENTIAL_LOCALITY"
  | "TILED_LOCALITY"
  | "ELEMENTWISE_TRANSFER"
  | "CHUNKED_TRANSFER"
  | "RECOMPUTE"
  | "PREFIX_REUSE"
  | "BLOCKED_OVERHEAD"
  | "APPROXIMATE_INEXACT";

export const GEN1_FAMILY_IDS = Object.freeze(["seed-matmul", "seed-reduce", "seed-ring", "seed-decode"] as const);
export const GEN2_FAMILY_IDS = Object.freeze(["heldout-gemv", "heldout-stencil", "heldout-scan", "heldout-transpose"] as const);
export const GEN3_FAMILY_IDS = Object.freeze([
  "comp-fused-gemv-reduce",
  "comp-blocked-stencil-scan",
  "comp-ring-kv-pack",
  "comp-cache-transpose-dot",
] as const);
export const OOD_FAMILY_IDS = Object.freeze(["ood-already-optimal-reduce", "ood-incompressible-hash-mix"] as const);
export const ALL_FAMILY_IDS = Object.freeze([...GEN1_FAMILY_IDS, ...GEN2_FAMILY_IDS, ...GEN3_FAMILY_IDS, ...OOD_FAMILY_IDS] as const);
export type FamilyId = (typeof ALL_FAMILY_IDS)[number];
export type Gen3FamilyId = (typeof GEN3_FAMILY_IDS)[number];
export type OodFamilyId = (typeof OOD_FAMILY_IDS)[number];

export interface StrategySpec {
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
}

export interface FamilySpec {
  readonly familyId: FamilyId;
  readonly generation: GenerationId;
  readonly kernelComposition: readonly string[];
  readonly seedXor: number;
  readonly shape: string;
  readonly baselineStrategy: string;
  readonly catalog: readonly StrategySpec[];
}

function s(strategyId: string, ...motifs: MotifId[]): StrategySpec {
  return Object.freeze({ strategyId, motifs: Object.freeze(motifs) });
}

const FAMILY_SPECS: readonly FamilySpec[] = Object.freeze([
  Object.freeze({
    familyId: "seed-matmul", generation: "GEN_1_SEED", kernelComposition: Object.freeze(["matmul"]), seedXor: 0x101,
    shape: "32x32 dense product C = A x B", baselineStrategy: "mm-jki-strided",
    catalog: Object.freeze([s("mm-ijk-inner-k", "INNER_REDUCTION"), s("mm-ikj-row", "ROW_STREAM"), s("mm-tiled-8-ikj", "TILED_LOCALITY")]),
  }),
  Object.freeze({
    familyId: "seed-reduce", generation: "GEN_1_SEED", kernelComposition: Object.freeze(["reduce2d"]), seedXor: 0x102,
    shape: "128x128 array reduction", baselineStrategy: "red-column-strided",
    catalog: Object.freeze([s("red-row-major", "SEQUENTIAL_LOCALITY"), s("red-blocked-16", "TILED_LOCALITY")]),
  }),
  Object.freeze({
    familyId: "seed-ring", generation: "GEN_1_SEED", kernelComposition: Object.freeze(["ring"]), seedXor: 0x103,
    shape: "ring all-reduce 4 ranks x 512 elements", baselineStrategy: "ring-chunk-1",
    catalog: Object.freeze([s("ring-chunk-16", "CHUNKED_TRANSFER"), s("ring-chunk-64", "CHUNKED_TRANSFER"), s("ring-chunk-segment", "CHUNKED_TRANSFER")]),
  }),
  Object.freeze({
    familyId: "seed-decode", generation: "GEN_1_SEED", kernelComposition: Object.freeze(["decode"]), seedXor: 0x104,
    shape: "single-head decode attention prefix 24, 12 steps, head dim 16", baselineStrategy: "kv-recompute-prefix",
    catalog: Object.freeze([s("kv-prefix-reuse", "PREFIX_REUSE")]),
  }),
  Object.freeze({
    familyId: "heldout-gemv", generation: "GEN_2_UNSEEN_HELD_OUT", kernelComposition: Object.freeze(["gemv"]), seedXor: 0x201,
    shape: "96x96 matrix-vector product y = A x", baselineStrategy: "gemv-column-strided",
    catalog: Object.freeze([s("gemv-row", "ROW_STREAM"), s("gemv-blocked-8", "TILED_LOCALITY"), s("gemv-row-paired", "ROW_STREAM", "SEQUENTIAL_LOCALITY")]),
  }),
  Object.freeze({
    familyId: "heldout-stencil", generation: "GEN_2_UNSEEN_HELD_OUT", kernelComposition: Object.freeze(["stencil"]), seedXor: 0x202,
    shape: "48x48 five-point stencil", baselineStrategy: "st-column-strided",
    catalog: Object.freeze([s("st-row-major", "SEQUENTIAL_LOCALITY"), s("st-tiled-8", "TILED_LOCALITY")]),
  }),
  Object.freeze({
    familyId: "heldout-scan", generation: "GEN_2_UNSEEN_HELD_OUT", kernelComposition: Object.freeze(["scan"]), seedXor: 0x203,
    shape: "4096-element inclusive prefix scan", baselineStrategy: "scan-strided-gather",
    catalog: Object.freeze([s("scan-sequential", "SEQUENTIAL_LOCALITY"), s("scan-blocked-128", "TILED_LOCALITY")]),
  }),
  Object.freeze({
    familyId: "heldout-transpose", generation: "GEN_2_UNSEEN_HELD_OUT", kernelComposition: Object.freeze(["transpose"]), seedXor: 0x204,
    shape: "80x80 matrix transpose", baselineStrategy: "tr-row-read",
    catalog: Object.freeze([s("tr-column-read", "STRIDED"), s("tr-blocked-8", "TILED_LOCALITY"), s("tr-blocked-16", "TILED_LOCALITY"), s("tr-blocked-overhead", "BLOCKED_OVERHEAD")]),
  }),
  Object.freeze({
    familyId: "comp-fused-gemv-reduce", generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", kernelComposition: Object.freeze(["gemv", "reduce1d"]), seedXor: 0x301,
    shape: "fused 64x64 GEMV followed by reduction of y", baselineStrategy: "gemv-column-strided+red1-strided-2",
    catalog: Object.freeze([
      s("gemv-column-strided+red1-sequential", "STRIDED", "SEQUENTIAL_LOCALITY"),
      s("gemv-row+red1-strided-2", "ROW_STREAM", "STRIDED"),
      s("gemv-row+red1-sequential", "ROW_STREAM", "SEQUENTIAL_LOCALITY"),
      s("gemv-blocked-8+red1-sequential", "TILED_LOCALITY", "SEQUENTIAL_LOCALITY"),
      s("gemv-row-paired+red1-sequential", "ROW_STREAM", "SEQUENTIAL_LOCALITY"),
      s("gemv-row+red1-blocked-overhead", "ROW_STREAM", "BLOCKED_OVERHEAD"),
    ]),
  }),
  Object.freeze({
    familyId: "comp-blocked-stencil-scan", generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", kernelComposition: Object.freeze(["stencil", "scan"]), seedXor: 0x302,
    shape: "40x40 five-point stencil followed by inclusive prefix scan of the stencil output", baselineStrategy: "st-column-strided+scan-strided-gather",
    catalog: Object.freeze([
      s("st-column-strided+scan-sequential", "STRIDED", "SEQUENTIAL_LOCALITY"),
      s("st-row-major+scan-strided-gather", "SEQUENTIAL_LOCALITY", "STRIDED"),
      s("st-row-major+scan-sequential", "SEQUENTIAL_LOCALITY", "SEQUENTIAL_LOCALITY"),
      s("st-tiled-8+scan-sequential", "TILED_LOCALITY", "SEQUENTIAL_LOCALITY"),
      s("st-tiled-8+scan-blocked-128", "TILED_LOCALITY", "TILED_LOCALITY"),
      s("st-row-major+scan-blocked-overhead", "SEQUENTIAL_LOCALITY", "BLOCKED_OVERHEAD"),
    ]),
  }),
  Object.freeze({
    familyId: "comp-ring-kv-pack", generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", kernelComposition: Object.freeze(["ring", "decode"]), seedXor: 0x303,
    shape: "ring all-reduce 4 ranks x 576 elements packed as KV tokens, then decode attention prefix 24, 12 steps, head dim 16",
    baselineStrategy: "ring-chunk-1+kv-recompute-prefix",
    catalog: Object.freeze([
      s("ring-chunk-1+kv-prefix-reuse", "ELEMENTWISE_TRANSFER", "PREFIX_REUSE"),
      s("ring-chunk-64+kv-recompute-prefix", "CHUNKED_TRANSFER", "RECOMPUTE"),
      s("ring-chunk-16+kv-prefix-reuse", "CHUNKED_TRANSFER", "PREFIX_REUSE"),
      s("ring-chunk-64+kv-prefix-reuse", "CHUNKED_TRANSFER", "PREFIX_REUSE"),
      s("ring-chunk-segment+kv-prefix-reuse", "CHUNKED_TRANSFER", "PREFIX_REUSE"),
      s("ring-chunk-segment+kv-recompute-prefix", "CHUNKED_TRANSFER", "RECOMPUTE"),
    ]),
  }),
  Object.freeze({
    familyId: "comp-cache-transpose-dot", generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", kernelComposition: Object.freeze(["transpose", "gemv"]), seedXor: 0x304,
    shape: "64x64 transpose cached, then GEMV of the transposed matrix", baselineStrategy: "tr-column-read+gemv-column-strided",
    catalog: Object.freeze([
      s("tr-column-read+gemv-row", "STRIDED", "ROW_STREAM"),
      s("tr-row-read+gemv-column-strided", "SEQUENTIAL_LOCALITY", "STRIDED"),
      s("tr-row-read+gemv-row", "SEQUENTIAL_LOCALITY", "ROW_STREAM"),
      s("tr-blocked-8+gemv-row", "TILED_LOCALITY", "ROW_STREAM"),
      s("tr-row-read+gemv-row-paired", "SEQUENTIAL_LOCALITY", "ROW_STREAM"),
      s("tr-blocked-16+gemv-blocked-8", "TILED_LOCALITY", "TILED_LOCALITY"),
    ]),
  }),
  Object.freeze({
    familyId: "ood-already-optimal-reduce", generation: "OOD_NON_WIN_CONTROL", kernelComposition: Object.freeze(["reduce1d"]), seedXor: 0x401,
    shape: "2048-element sequential reduction already at baseline optimum", baselineStrategy: "ood-sequential",
    catalog: Object.freeze([s("ood-strided-2", "STRIDED"), s("ood-blocked-overhead", "BLOCKED_OVERHEAD"), s("ood-pairwise", "INNER_REDUCTION")]),
  }),
  Object.freeze({
    familyId: "ood-incompressible-hash-mix", generation: "OOD_NON_WIN_CONTROL", kernelComposition: Object.freeze(["hashmix"]), seedXor: 0x402,
    shape: "1024-element integer hash mix, 4 rounds, data-dependent reads (already sequential at baseline)", baselineStrategy: "mix-sequential",
    catalog: Object.freeze([
      s("mix-blocked-overhead", "BLOCKED_OVERHEAD"),
      s("mix-two-pass", "INNER_REDUCTION"),
      s("mix-truncated-rounds", "APPROXIMATE_INEXACT"),
    ]),
  }),
] as const);

export function familySpec(familyId: FamilyId): FamilySpec {
  const hit = FAMILY_SPECS.find((f) => f.familyId === familyId);
  if (hit === undefined) throw new Error("M563: unknown family " + familyId);
  return hit;
}

export function allFamilySpecs(): readonly FamilySpec[] {
  return FAMILY_SPECS;
}

export const TAXONOMY_SEED = 0x563c0de3 as const;

function lcgStream(seed: number): () => number {
  let st = seed >>> 0;
  return () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st >>> 8;
  };
}

function fill(n: number, seed: number, mod: number, offset: number): Float64Array {
  const next = lcgStream(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (next() % mod) - offset;
  return out;
}

function joinArrays(parts: readonly Float64Array[]): Float64Array {
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float64Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export interface WorkloadBundle {
  readonly familyId: FamilyId;
  readonly generation: GenerationId;
  readonly seed: number;
  readonly shape: string;
  readonly inputSha256: string;
  readonly payload: Readonly<Record<string, Float64Array | number>>;
}

const workloadCache = new Map<FamilyId, WorkloadBundle>();

export function generateFamilyWorkload(familyId: FamilyId): WorkloadBundle {
  const cached = workloadCache.get(familyId);
  if (cached !== undefined) return cached;
  const spec = familySpec(familyId);
  const seed = (TAXONOMY_SEED ^ spec.seedXor) >>> 0;
  let payload: Record<string, Float64Array | number>;
  let input: Float64Array;
  switch (familyId) {
    case "seed-matmul": {
      const n = 32;
      const a = fill(n * n, seed, 15, 7);
      const b = fill(n * n, seed ^ 0x1, 13, 6);
      payload = { n, a, b };
      input = joinArrays([a, b]);
      break;
    }
    case "seed-reduce": {
      const side = 128;
      const data = fill(side * side, seed, 97, 0);
      payload = { side, data };
      input = data;
      break;
    }
    case "seed-ring": {
      const ranks = 4;
      const length = 512;
      const packed = new Float64Array(ranks * length);
      for (let r = 0; r < ranks; r++) packed.set(fill(length, seed ^ (0x30 + r), 101, 0), r * length);
      payload = { ranks, length, packed };
      input = packed;
      break;
    }
    case "seed-decode": {
      const prefix = 24;
      const decodeSteps = 12;
      const dim = 16;
      const tokens = fill((prefix + decodeSteps) * dim, seed, 7, 3);
      const weights = fill(dim * dim, seed ^ 0x45, 5, 2);
      payload = { prefix, decodeSteps, dim, tokens, weights };
      input = joinArrays([tokens, weights]);
      break;
    }
    case "heldout-gemv": {
      const n = 96;
      const a = fill(n * n, seed, 11, 5);
      const x = fill(n, seed ^ 0x2, 9, 4);
      payload = { n, a, x };
      input = joinArrays([a, x]);
      break;
    }
    case "heldout-stencil": {
      const side = 48;
      const data = fill(side * side, seed, 17, 8);
      payload = { side, data };
      input = data;
      break;
    }
    case "heldout-scan": {
      const n = 4096;
      const data = fill(n, seed, 19, 9);
      payload = { n, data };
      input = data;
      break;
    }
    case "heldout-transpose": {
      const n = 80;
      const data = fill(n * n, seed, 21, 10);
      payload = { n, data };
      input = data;
      break;
    }
    case "comp-fused-gemv-reduce": {
      const n = 64;
      const a = fill(n * n, seed, 11, 5);
      const x = fill(n, seed ^ 0x3, 9, 4);
      payload = { n, a, x };
      input = joinArrays([a, x]);
      break;
    }
    case "comp-blocked-stencil-scan": {
      const side = 40;
      const data = fill(side * side, seed, 17, 8);
      payload = { side, data };
      input = data;
      break;
    }
    case "comp-ring-kv-pack": {
      const ranks = 4;
      const length = 576;
      const prefix = 24;
      const decodeSteps = 12;
      const dim = 16;
      const packed = new Float64Array(ranks * length);
      for (let r = 0; r < ranks; r++) packed.set(fill(length, seed ^ (0x50 + r), 7, 3), r * length);
      const weights = fill(dim * dim, seed ^ 0x46, 5, 2);
      payload = { ranks, length, prefix, decodeSteps, dim, packed, weights };
      input = joinArrays([packed, weights]);
      break;
    }
    case "comp-cache-transpose-dot": {
      const n = 64;
      const a = fill(n * n, seed, 13, 6);
      const x = fill(n, seed ^ 0x4, 9, 4);
      payload = { n, a, x };
      input = joinArrays([a, x]);
      break;
    }
    case "ood-already-optimal-reduce": {
      const n = 2048;
      const data = fill(n, seed, 23, 11);
      payload = { n, data };
      input = data;
      break;
    }
    case "ood-incompressible-hash-mix": {
      const n = 1024;
      const data = fill(n, seed, 251, 0);
      payload = { n, data };
      input = data;
      break;
    }
  }
  const bundle: WorkloadBundle = Object.freeze({
    familyId,
    generation: spec.generation,
    seed,
    shape: spec.shape,
    inputSha256: sha256Float64(input),
    payload: Object.freeze(payload),
  });
  workloadCache.set(familyId, bundle);
  return bundle;
}

function num(p: Readonly<Record<string, Float64Array | number>>, key: string): number {
  const v = p[key];
  if (typeof v !== "number") throw new Error("M563: expected number " + key);
  return v;
}

function arr(p: Readonly<Record<string, Float64Array | number>>, key: string): Float64Array {
  const v = p[key];
  if (!(v instanceof Float64Array)) throw new Error("M563: expected array " + key);
  return v;
}

// ---------------------------------------------------------------------------------------------
// Kernels (live CPU_LIVE execution with instrumented five-term cost)
// ---------------------------------------------------------------------------------------------

export interface KernelResult {
  readonly output: Float64Array;
  readonly cost: FiveTermCost;
}

interface RawResult {
  output: Float64Array;
  cost: MutableCost;
}

function matmul(a: Float64Array, b: Float64Array, n: number, strategy: string): RawResult {
  const c = new Float64Array(n * n);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  if (strategy === "mm-jki-strided") {
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      lt.touch(cost, "B", k * n + j);
      const bv = b[k * n + j];
      for (let i = 0; i < n; i++) {
        lt.touch(cost, "A", i * n + k);
        lt.touch(cost, "C", i * n + j);
        c[i * n + j] += a[i * n + k] * bv;
        cost.compute += 2;
      }
    }
  } else if (strategy === "mm-ijk-inner-k") {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let acc = 0;
      for (let k = 0; k < n; k++) {
        lt.touch(cost, "A", i * n + k);
        lt.touch(cost, "B", k * n + j);
        acc += a[i * n + k] * b[k * n + j];
        cost.compute += 2;
      }
      c[i * n + j] = acc;
      lt.touch(cost, "C", i * n + j);
    }
  } else if (strategy === "mm-ikj-row" || strategy === "mm-tiled-8-ikj") {
    const t = strategy === "mm-tiled-8-ikj" ? 8 : n;
    if (t !== n) cost.overhead += (n / t) ** 3;
    for (let ii = 0; ii < n; ii += t) for (let kk = 0; kk < n; kk += t) for (let jj = 0; jj < n; jj += t) {
      for (let i = ii; i < ii + t; i++) for (let k = kk; k < kk + t; k++) {
        lt.touch(cost, "A", i * n + k);
        const av = a[i * n + k];
        for (let j = jj; j < jj + t; j++) {
          lt.touch(cost, "B", k * n + j);
          lt.touch(cost, "C", i * n + j);
          c[i * n + j] += av * b[k * n + j];
          cost.compute += 2;
        }
      }
    }
  } else throw new Error("M563: unknown matmul strategy " + strategy);
  return { output: c, cost };
}

function reduce2d(data: Float64Array, side: number, strategy: string): RawResult {
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  const visit = (idx: number): void => {
    lt.touch(cost, "D", idx);
    sum += data[idx];
    cost.compute += 1;
  };
  if (strategy === "red-column-strided") {
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) visit(i * side + j);
  } else if (strategy === "red-row-major") {
    for (let i = 0; i < data.length; i++) visit(i);
  } else if (strategy === "red-blocked-16") {
    cost.overhead += (side / 16) ** 2;
    for (let ii = 0; ii < side; ii += 16) for (let jj = 0; jj < side; jj += 16) {
      for (let i = ii; i < ii + 16; i++) for (let j = jj; j < jj + 16; j++) visit(i * side + j);
    }
  } else throw new Error("M563: unknown reduce strategy " + strategy);
  return { output: Float64Array.of(sum), cost };
}

function ringReduce(packed: Float64Array, ranks: number, length: number, strategy: string): RawResult {
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  const out = new Float64Array(length);
  let chunk: number;
  if (strategy === "ring-chunk-1") chunk = 1;
  else if (strategy === "ring-chunk-16") chunk = 16;
  else if (strategy === "ring-chunk-64") chunk = 64;
  else if (strategy === "ring-chunk-segment") chunk = Math.ceil(length / ranks);
  else throw new Error("M563: unknown ring strategy " + strategy);
  // Reduce-scatter followed by all-gather: 2 * (ranks - 1) ring steps, each moving chunk-sized messages.
  for (let phase = 0; phase < 2; phase++) {
    for (let step = 0; step < ranks - 1; step++) {
      for (let r = 0; r < ranks; r++) {
        for (let base = 0; base < length; base += chunk) {
          const end = Math.min(length, base + chunk);
          cost.network += end - base;
          cost.coordination += 1;
          for (let i = base; i < end; i++) {
            lt.touch(cost, "R" + r, i);
            if (phase === 0 && step === 0) {
              out[i] += packed[r * length + i];
              cost.compute += 1;
            }
          }
        }
      }
    }
  }
  return { output: out, cost };
}

function decodeAttend(tokens: Float64Array, weights: Float64Array, prefix: number, decodeSteps: number, dim: number, strategy: string): RawResult {
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  if (strategy !== "kv-recompute-prefix" && strategy !== "kv-prefix-reuse") throw new Error("M563: unknown decode strategy " + strategy);
  const reuse = strategy === "kv-prefix-reuse";
  const total = prefix + decodeSteps;
  const proj = new Float64Array(total * dim);
  const projected = new Uint8Array(total);
  const project = (t: number): void => {
    if (reuse && projected[t] === 1) {
      cost.memory += 1;
      return;
    }
    for (let d = 0; d < dim; d++) {
      let acc = 0;
      for (let e = 0; e < dim; e++) {
        lt.touch(cost, "T", t * dim + e);
        lt.touch(cost, "W", e * dim + d);
        acc += tokens[t * dim + e] * weights[e * dim + d];
        cost.compute += 2;
      }
      proj[t * dim + d] = acc;
    }
    projected[t] = 1;
  };
  const out = new Float64Array(decodeSteps * dim);
  for (let step = 0; step < decodeSteps; step++) {
    const ctx = prefix + step;
    for (let t = 0; t <= ctx; t++) project(t);
    for (let d = 0; d < dim; d++) {
      let acc = 0;
      for (let t = 0; t <= ctx; t++) {
        lt.touch(cost, "P", t * dim + d);
        acc += proj[t * dim + d];
        cost.compute += 1;
      }
      out[step * dim + d] = acc;
    }
    cost.coordination += 1;
  }
  return { output: out, cost };
}

function gemv(a: Float64Array, x: Float64Array, n: number, strategy: string): RawResult {
  const y = new Float64Array(n);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  if (strategy === "gemv-column-strided") {
    for (let j = 0; j < n; j++) {
      lt.touch(cost, "X", j);
      const xv = x[j];
      for (let i = 0; i < n; i++) {
        lt.touch(cost, "A", i * n + j);
        y[i] += a[i * n + j] * xv;
        cost.compute += 2;
      }
    }
  } else if (strategy === "gemv-row") {
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let j = 0; j < n; j++) {
        lt.touch(cost, "A", i * n + j);
        lt.touch(cost, "X", j);
        acc += a[i * n + j] * x[j];
        cost.compute += 2;
      }
      y[i] = acc;
    }
  } else if (strategy === "gemv-row-paired") {
    for (let i = 0; i < n; i++) {
      let acc = 0;
      let j = 0;
      for (; j + 1 < n; j += 2) {
        lt.touch(cost, "A", i * n + j);
        lt.touch(cost, "A", i * n + j + 1);
        lt.touch(cost, "X", j);
        lt.touch(cost, "X", j + 1);
        acc += a[i * n + j] * x[j] + a[i * n + j + 1] * x[j + 1];
        cost.compute += 4;
      }
      for (; j < n; j++) {
        lt.touch(cost, "A", i * n + j);
        acc += a[i * n + j] * x[j];
        cost.compute += 2;
      }
      y[i] = acc;
    }
  } else if (strategy === "gemv-blocked-8") {
    cost.overhead += (n / 8) ** 2;
    for (let jj = 0; jj < n; jj += 8) for (let i = 0; i < n; i++) {
      for (let j = jj; j < jj + 8; j++) {
        lt.touch(cost, "A", i * n + j);
        lt.touch(cost, "X", j);
        y[i] += a[i * n + j] * x[j];
        cost.compute += 2;
      }
    }
  } else throw new Error("M563: unknown gemv strategy " + strategy);
  return { output: y, cost };
}

function stencil(data: Float64Array, side: number, strategy: string): RawResult {
  const out = new Float64Array(side * side);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  const at = (i: number, j: number): number => data[i * side + j];
  const visit = (i: number, j: number): void => {
    const idx = i * side + j;
    lt.touch(cost, "S", idx);
    let v = at(i, j);
    cost.compute += 1;
    if (i > 0) { lt.touch(cost, "N", idx - side); v += at(i - 1, j); cost.compute += 1; }
    if (i < side - 1) { lt.touch(cost, "N", idx + side); v += at(i + 1, j); cost.compute += 1; }
    if (j > 0) { lt.touch(cost, "N", idx - 1); v += at(i, j - 1); cost.compute += 1; }
    if (j < side - 1) { lt.touch(cost, "N", idx + 1); v += at(i, j + 1); cost.compute += 1; }
    out[idx] = v;
    lt.touch(cost, "O", idx);
  };
  if (strategy === "st-column-strided") {
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) visit(i, j);
  } else if (strategy === "st-row-major") {
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) visit(i, j);
  } else if (strategy === "st-tiled-8") {
    cost.overhead += (side / 8) ** 2;
    for (let ii = 0; ii < side; ii += 8) for (let jj = 0; jj < side; jj += 8) {
      for (let i = ii; i < Math.min(side, ii + 8); i++) for (let j = jj; j < Math.min(side, jj + 8); j++) visit(i, j);
    }
  } else throw new Error("M563: unknown stencil strategy " + strategy);
  return { output: out, cost };
}

function prefixScan(data: Float64Array, strategy: string): RawResult {
  const n = data.length;
  const out = new Float64Array(n);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  if (strategy === "scan-strided-gather") {
    // Each output re-reads its whole prefix with a large stride (poor locality, quadratic reads).
    const stride = 1021;
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let k = 0; k <= i; k++) {
        const idx = (k * stride) % n <= i ? k : k;
        lt.touch(cost, "D", (idx * stride) % n);
        acc += data[k];
        cost.compute += 1;
      }
      out[i] = acc;
    }
  } else if (strategy === "scan-sequential") {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      lt.touch(cost, "D", i);
      acc += data[i];
      cost.compute += 1;
      out[i] = acc;
    }
  } else if (strategy === "scan-blocked-128") {
    cost.overhead += Math.ceil(n / 128);
    let carry = 0;
    for (let base = 0; base < n; base += 128) {
      let acc = carry;
      const end = Math.min(n, base + 128);
      for (let i = base; i < end; i++) {
        lt.touch(cost, "D", i);
        acc += data[i];
        cost.compute += 1;
        out[i] = acc;
      }
      carry = acc;
      cost.coordination += 1;
    }
  } else if (strategy === "scan-blocked-overhead") {
    cost.overhead += 2 * n;
    let acc = 0;
    for (let i = 0; i < n; i++) {
      lt.touch(cost, "D", i);
      acc += data[i];
      cost.compute += 1;
      out[i] = acc;
      cost.coordination += 1;
    }
  } else throw new Error("M563: unknown scan strategy " + strategy);
  return { output: out, cost };
}

function transpose(data: Float64Array, n: number, strategy: string): RawResult {
  const out = new Float64Array(n * n);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  const move = (i: number, j: number): void => {
    lt.touch(cost, "D", i * n + j);
    out[j * n + i] = data[i * n + j];
    lt.touch(cost, "O", j * n + i);
  };
  if (strategy === "tr-row-read") {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) move(i, j);
  } else if (strategy === "tr-column-read") {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) move(i, j);
  } else if (strategy === "tr-blocked-overhead") {
    cost.overhead += n * n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) move(i, j);
  } else if (strategy === "tr-blocked-8" || strategy === "tr-blocked-16") {
    const t = strategy === "tr-blocked-8" ? 8 : 16;
    cost.overhead += (n / t) ** 2;
    for (let ii = 0; ii < n; ii += t) for (let jj = 0; jj < n; jj += t) {
      for (let i = ii; i < Math.min(n, ii + t); i++) for (let j = jj; j < Math.min(n, jj + t); j++) move(i, j);
    }
  } else throw new Error("M563: unknown transpose strategy " + strategy);
  return { output: out, cost };
}

function reduce1d(data: Float64Array, strategy: string): RawResult {
  const n = data.length;
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  if (strategy === "red1-sequential" || strategy === "ood-sequential") {
    for (let i = 0; i < n; i++) {
      lt.touch(cost, "D", i);
      sum += data[i];
      cost.compute += 1;
    }
  } else if (strategy === "red1-strided-2" || strategy === "ood-strided-2") {
    for (let p = 0; p < 2; p++) for (let i = p; i < n; i += 2) {
      lt.touch(cost, "D", i);
      sum += data[i];
      cost.compute += 1;
    }
  } else if (strategy === "red1-blocked-overhead" || strategy === "ood-blocked-overhead") {
    cost.overhead += n;
    for (let base = 0; base < n; base += 64) {
      let part = 0;
      for (let i = base; i < Math.min(n, base + 64); i++) {
        lt.touch(cost, "D", i);
        part += data[i];
        cost.compute += 1;
      }
      sum += part;
      cost.coordination += 1;
    }
  } else if (strategy === "ood-pairwise") {
    let buf = Float64Array.from(data);
    while (buf.length > 1) {
      const next = new Float64Array(Math.ceil(buf.length / 2));
      for (let i = 0; i < next.length; i++) {
        lt.touch(cost, "P", 2 * i);
        next[i] = buf[2 * i] + (2 * i + 1 < buf.length ? buf[2 * i + 1] : 0);
        cost.compute += 1;
        cost.memory += 2;
      }
      buf = next;
    }
    sum = buf[0];
  } else throw new Error("M563: unknown reduce1d strategy " + strategy);
  return { output: Float64Array.of(sum), cost };
}

function hashMix(data: Float64Array, strategy: string): RawResult {
  const n = data.length;
  const out = new Float64Array(n);
  const cost = zeroMutable();
  const lt = new LineTracker();
  cost.overhead += 1;
  const rounds = strategy === "mix-truncated-rounds" ? 3 : 4;
  if (!["mix-sequential", "mix-blocked-overhead", "mix-two-pass", "mix-truncated-rounds"].includes(strategy)) {
    throw new Error("M563: unknown hash-mix strategy " + strategy);
  }
  if (strategy === "mix-blocked-overhead") cost.overhead += n;
  const passes = strategy === "mix-two-pass" ? 2 : 1;
  for (let i = 0; i < n; i++) {
    lt.touch(cost, "D", i);
    let h = data[i];
    for (let r = 0; r < rounds; r++) {
      const j = (h * 7 + r * 13 + i) % n;
      lt.touch(cost, "D", j);
      h = (h * 31 + data[j] + r) % 65521;
      cost.compute += 3;
    }
    if (passes === 2) {
      cost.memory += 2;
      cost.coordination += 1;
    }
    out[i] = h;
  }
  return { output: out, cost };
}

function splitStrategy(strategy: string): readonly [string, string] {
  const parts = strategy.split("+");
  if (parts.length !== 2) throw new Error("M563: compositional strategy must have two stages: " + strategy);
  return [parts[0], parts[1]];
}

function mergeRaw(a: RawResult, b: RawResult, output: Float64Array): RawResult {
  const cost = zeroMutable();
  for (const c of [a.cost, b.cost]) {
    cost.compute += c.compute;
    cost.memory += c.memory;
    cost.network += c.network;
    cost.coordination += c.coordination;
    cost.overhead += c.overhead;
  }
  cost.coordination += 1;
  return { output, cost };
}

function runFamily(w: WorkloadBundle, strategy: string): RawResult {
  const p = w.payload;
  switch (w.familyId) {
    case "seed-matmul":
      return matmul(arr(p, "a"), arr(p, "b"), num(p, "n"), strategy);
    case "seed-reduce":
      return reduce2d(arr(p, "data"), num(p, "side"), strategy);
    case "seed-ring":
      return ringReduce(arr(p, "packed"), num(p, "ranks"), num(p, "length"), strategy);
    case "seed-decode":
      return decodeAttend(arr(p, "tokens"), arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), strategy);
    case "heldout-gemv":
      return gemv(arr(p, "a"), arr(p, "x"), num(p, "n"), strategy);
    case "heldout-stencil":
      return stencil(arr(p, "data"), num(p, "side"), strategy);
    case "heldout-scan":
      return prefixScan(arr(p, "data"), strategy);
    case "heldout-transpose":
      return transpose(arr(p, "data"), num(p, "n"), strategy);
    case "comp-fused-gemv-reduce": {
      const [g, r] = splitStrategy(strategy);
      const y = gemv(arr(p, "a"), arr(p, "x"), num(p, "n"), g);
      const red = reduce1d(y.output, r);
      return mergeRaw(y, red, red.output);
    }
    case "comp-blocked-stencil-scan": {
      const [st, sc] = splitStrategy(strategy);
      const so = stencil(arr(p, "data"), num(p, "side"), st);
      const scan = prefixScan(so.output, sc);
      return mergeRaw(so, scan, scan.output);
    }
    case "comp-ring-kv-pack": {
      const [rg, kv] = splitStrategy(strategy);
      const ring = ringReduce(arr(p, "packed"), num(p, "ranks"), num(p, "length"), rg);
      const dec = decodeAttend(ring.output, arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), kv);
      return mergeRaw(ring, dec, dec.output);
    }
    case "comp-cache-transpose-dot": {
      const [tr, g] = splitStrategy(strategy);
      const n = num(p, "n");
      const t = transpose(arr(p, "a"), n, tr);
      const y = gemv(t.output, arr(p, "x"), n, g);
      return mergeRaw(t, y, y.output);
    }
    case "ood-already-optimal-reduce":
      return reduce1d(arr(p, "data"), strategy);
    case "ood-incompressible-hash-mix":
      return hashMix(arr(p, "data"), strategy);
  }
}

export function executeStrategy(w: WorkloadBundle, strategy: string): KernelResult {
  const raw = runFamily(w, strategy);
  return { output: raw.output, cost: freezeCost(raw.cost) };
}

// ---------------------------------------------------------------------------------------------
// Independent oracles: fixed reference implementations written separately from the strategy kernels.
// ---------------------------------------------------------------------------------------------

function oracleRaw(w: WorkloadBundle): RawResult {
  const p = w.payload;
  const cost = zeroMutable();
  const ref = (n: number): Float64Array => new Float64Array(n);
  switch (w.familyId) {
    case "seed-matmul": {
      const n = num(p, "n");
      const a = arr(p, "a");
      const b = arr(p, "b");
      const c = ref(n * n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        let acc = 0;
        for (let k = 0; k < n; k++) { acc += a[i * n + k] * b[k * n + j]; cost.compute += 2; cost.memory += 2; }
        c[i * n + j] = acc;
      }
      return { output: c, cost };
    }
    case "seed-reduce": {
      const d = arr(p, "data");
      let acc = 0;
      for (let i = d.length - 1; i >= 0; i--) { acc += d[i]; cost.compute += 1; cost.memory += 1; }
      return { output: Float64Array.of(acc), cost };
    }
    case "seed-ring":
    case "comp-ring-kv-pack": {
      const ranks = num(p, "ranks");
      const length = num(p, "length");
      const packed = arr(p, "packed");
      const red = ref(length);
      for (let i = 0; i < length; i++) for (let r = 0; r < ranks; r++) { red[i] += packed[r * length + i]; cost.compute += 1; cost.memory += 1; }
      if (w.familyId === "seed-ring") return { output: red, cost };
      const dec = oracleDecode(red, arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), cost);
      return { output: dec, cost };
    }
    case "seed-decode":
      return { output: oracleDecode(arr(p, "tokens"), arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), cost), cost };
    case "heldout-gemv":
    case "comp-fused-gemv-reduce": {
      const n = num(p, "n");
      const a = arr(p, "a");
      const x = arr(p, "x");
      const y = ref(n);
      for (let i = 0; i < n; i++) {
        let acc = 0;
        for (let j = n - 1; j >= 0; j--) { acc += a[i * n + j] * x[j]; cost.compute += 2; cost.memory += 2; }
        y[i] = acc;
      }
      if (w.familyId === "heldout-gemv") return { output: y, cost };
      let sum = 0;
      for (let i = 0; i < n; i++) { sum += y[i]; cost.compute += 1; cost.memory += 1; }
      return { output: Float64Array.of(sum), cost };
    }
    case "heldout-stencil":
    case "comp-blocked-stencil-scan": {
      const side = num(p, "side");
      const d = arr(p, "data");
      const o = ref(side * side);
      for (let idx = 0; idx < side * side; idx++) {
        const i = Math.floor(idx / side);
        const j = idx % side;
        let v = d[idx];
        cost.compute += 1;
        cost.memory += 1;
        for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const ni = i + di;
          const nj = j + dj;
          if (ni >= 0 && ni < side && nj >= 0 && nj < side) { v += d[ni * side + nj]; cost.compute += 1; cost.memory += 1; }
        }
        o[idx] = v;
      }
      if (w.familyId === "heldout-stencil") return { output: o, cost };
      const scan = ref(o.length);
      let acc = 0;
      for (let i = 0; i < o.length; i++) { acc += o[i]; scan[i] = acc; cost.compute += 1; cost.memory += 1; }
      return { output: scan, cost };
    }
    case "heldout-scan": {
      const d = arr(p, "data");
      const o = ref(d.length);
      let acc = 0;
      for (let i = 0; i < d.length; i++) { acc += d[i]; o[i] = acc; cost.compute += 1; cost.memory += 1; }
      return { output: o, cost };
    }
    case "heldout-transpose": {
      const n = num(p, "n");
      const d = arr(p, "data");
      const o = ref(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { o[j * n + i] = d[i * n + j]; cost.memory += 2; }
      return { output: o, cost };
    }
    case "comp-cache-transpose-dot": {
      const n = num(p, "n");
      const a = arr(p, "a");
      const x = arr(p, "x");
      const y = ref(n);
      // (A^T x)[i] = sum_j A[j][i] x[j]
      for (let i = 0; i < n; i++) {
        let acc = 0;
        for (let j = 0; j < n; j++) { acc += a[j * n + i] * x[j]; cost.compute += 2; cost.memory += 2; }
        y[i] = acc;
      }
      return { output: y, cost };
    }
    case "ood-already-optimal-reduce": {
      const d = arr(p, "data");
      let acc = 0;
      for (let i = d.length - 1; i >= 0; i--) { acc += d[i]; cost.compute += 1; cost.memory += 1; }
      return { output: Float64Array.of(acc), cost };
    }
    case "ood-incompressible-hash-mix": {
      const d = arr(p, "data");
      const n = d.length;
      const o = ref(n);
      for (let i = 0; i < n; i++) {
        let h = d[i];
        for (let r = 0; r < 4; r++) {
          const j = (h * 7 + r * 13 + i) % n;
          h = (h * 31 + d[j] + r) % 65521;
          cost.compute += 3;
          cost.memory += 2;
        }
        o[i] = h;
      }
      return { output: o, cost };
    }
  }
}

function oracleDecode(tokens: Float64Array, weights: Float64Array, prefix: number, decodeSteps: number, dim: number, cost: MutableCost): Float64Array {
  const total = prefix + decodeSteps;
  const proj = new Float64Array(total * dim);
  for (let t = 0; t < total; t++) for (let d = 0; d < dim; d++) {
    let acc = 0;
    for (let e = 0; e < dim; e++) { acc += tokens[t * dim + e] * weights[e * dim + d]; cost.compute += 2; cost.memory += 2; }
    proj[t * dim + d] = acc;
  }
  const out = new Float64Array(decodeSteps * dim);
  for (let step = 0; step < decodeSteps; step++) for (let d = 0; d < dim; d++) {
    let acc = 0;
    for (let t = 0; t <= prefix + step; t++) { acc += proj[t * dim + d]; cost.compute += 1; cost.memory += 1; }
    out[step * dim + d] = acc;
  }
  return out;
}

export interface OracleResult {
  readonly oracleSha256: string;
  readonly oracleCost: FiveTermCost;
}

export function independentOracle(w: WorkloadBundle): OracleResult {
  const raw = oracleRaw(w);
  return { oracleSha256: sha256Float64(raw.output), oracleCost: freezeCost(raw.cost) };
}

export interface StrategyExactness {
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
  readonly isBaseline: boolean;
  readonly outputSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
}

// ---------------------------------------------------------------------------------------------
// Merkle helpers
// ---------------------------------------------------------------------------------------------

export function merkleLeafHash(leafId: string, anchorSha256: string): string {
  return sha256Hex("leaf:" + leafId + ":" + anchorSha256);
}

export function merkleNodeHash(left: string, right: string): string {
  return sha256Hex("node:" + left + ":" + right);
}

export function computeMerkleRoot(leaves: readonly string[]): string {
  if (leaves.length === 0) return sha256Hex("empty");
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(merkleNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export interface ProofStep {
  readonly direction: "LEFT" | "RIGHT";
  readonly siblingSha256: string;
}

export interface InclusionProof {
  readonly leafId: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly leafHashSha256: string;
  readonly steps: readonly ProofStep[];
  readonly rootSha256: string;
}

export function buildInclusionProof(leafIds: readonly string[], leafHashes: readonly string[], index: number): InclusionProof {
  const steps: ProofStep[] = [];
  let level = [...leafHashes];
  let idx = index;
  while (level.length > 1) {
    const siblingIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
    const sibling = siblingIdx < level.length ? level[siblingIdx] : level[idx];
    steps.push({ direction: idx % 2 === 0 ? "RIGHT" : "LEFT", siblingSha256: sibling });
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(merkleNodeHash(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return deepFreeze({
    leafId: leafIds[index],
    leafIndex: index,
    leafCount: leafHashes.length,
    leafHashSha256: leafHashes[index],
    steps,
    rootSha256: level[0],
  });
}

export function verifyInclusionProof(proof: InclusionProof, expectedRoot: string): boolean {
  if (proof.rootSha256 !== expectedRoot) return false;
  let h = proof.leafHashSha256;
  for (const st of proof.steps) h = st.direction === "RIGHT" ? merkleNodeHash(h, st.siblingSha256) : merkleNodeHash(st.siblingSha256, h);
  return h === expectedRoot;
}

// ---------------------------------------------------------------------------------------------
// M563 manifest
// ---------------------------------------------------------------------------------------------

export interface FamilyTaxonomyRecord {
  readonly familyId: FamilyId;
  readonly generation: GenerationId;
  readonly kernelComposition: readonly string[];
  readonly seed: number;
  readonly shape: string;
  readonly inputSha256: string;
  readonly familyIdentitySha256: string;
  readonly structuralSignatureSha256: string;
  readonly baselineStrategy: string;
  readonly oracleSha256: string;
  readonly strategies: readonly StrategyExactness[];
  readonly baselineOracleExact: boolean;
  readonly allStrategiesOracleExact: boolean;
  readonly inclusionProof: InclusionProof;
  readonly recordSha256: string;
}

export interface PairwiseDisjointness {
  readonly setA: GenerationId;
  readonly setB: GenerationId;
  readonly sharedFamilyIds: readonly string[];
  readonly sharedInputSha256: readonly string[];
  readonly sharedIdentitySha256: readonly string[];
  readonly disjoint: boolean;
}

export interface DisjointnessProof {
  readonly familyCount: number;
  readonly uniqueFamilyIds: number;
  readonly uniqueInputSha256: number;
  readonly uniqueFamilyIdentitySha256: number;
  readonly uniqueStructuralSignatureSha256: number;
  readonly pairwise: readonly PairwiseDisjointness[];
  readonly gen3CompositionalFamiliesReusingPriorFamilyId: readonly string[];
  readonly merkleRootSha256: string;
  readonly inclusionProofsVerified: number;
  readonly disjoint: boolean;
  readonly proofSha256: string;
}

export interface M563Manifest {
  readonly contract: typeof M563_CONTRACT;
  readonly milestone: typeof M563_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof M563_PASS;
  readonly prPosition: typeof M563_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly generations: readonly Readonly<{ generation: GenerationId; familyIds: readonly string[] }>[];
  readonly families: readonly FamilyTaxonomyRecord[];
  readonly disjointnessProof: DisjointnessProof;
  readonly costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS";
  readonly honesty: MultigenHonestyBlock;
  readonly honestyFooter: string;
  readonly m563ManifestSha256: string;
}

function buildFamilyRecord(familyId: FamilyId): Omit<FamilyTaxonomyRecord, "inclusionProof"> {
  const spec = familySpec(familyId);
  const w = generateFamilyWorkload(familyId);
  const oracle = independentOracle(w);
  const strategies: StrategyExactness[] = [];
  const all = [{ strategyId: spec.baselineStrategy, motifs: [] as readonly MotifId[] }, ...spec.catalog];
  for (const st of all) {
    const res = executeStrategy(w, st.strategyId);
    const out = sha256Float64(res.output);
    strategies.push(Object.freeze({
      strategyId: st.strategyId,
      motifs: st.motifs,
      isBaseline: st.strategyId === spec.baselineStrategy,
      outputSha256: out,
      oracleExact: out === oracle.oracleSha256,
      executionCost: res.cost,
    }));
  }
  const body = {
    familyId,
    generation: spec.generation,
    kernelComposition: spec.kernelComposition,
    seed: w.seed,
    shape: spec.shape,
    inputSha256: w.inputSha256,
    familyIdentitySha256: canonicalSha256({ familyId, generation: spec.generation, seed: w.seed, shape: spec.shape, inputSha256: w.inputSha256 }),
    structuralSignatureSha256: canonicalSha256({ familyId, kernelComposition: spec.kernelComposition }),
    baselineStrategy: spec.baselineStrategy,
    oracleSha256: oracle.oracleSha256,
    strategies: Object.freeze(strategies),
    baselineOracleExact: strategies[0].oracleExact,
    allStrategiesOracleExact: strategies.every((x) => x.oracleExact),
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

function intersect(a: readonly string[], b: readonly string[]): string[] {
  return a.filter((x) => b.includes(x));
}

function buildM563ManifestUncached(): M563Manifest {
  const partial = ALL_FAMILY_IDS.map((f) => buildFamilyRecord(f));
  const leafIds = partial.map((r) => r.familyId as string);
  const leafHashes = partial.map((r) => merkleLeafHash(r.familyId, r.familyIdentitySha256));
  const root = computeMerkleRoot(leafHashes);
  const families = partial.map((r, i) => {
    const inclusionProof = buildInclusionProof(leafIds, leafHashes, i);
    const body = { ...r, inclusionProof };
    return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
  });
  const gens: readonly GenerationId[] = ["GEN_1_SEED", "GEN_2_UNSEEN_HELD_OUT", "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", "OOD_NON_WIN_CONTROL"];
  const pairwise: PairwiseDisjointness[] = [];
  for (let i = 0; i < gens.length; i++) for (let j = i + 1; j < gens.length; j++) {
    const a = families.filter((f) => f.generation === gens[i]);
    const b = families.filter((f) => f.generation === gens[j]);
    const sharedFamilyIds = intersect(a.map((f) => f.familyId), b.map((f) => f.familyId));
    const sharedInputSha256 = intersect(a.map((f) => f.inputSha256), b.map((f) => f.inputSha256));
    const sharedIdentitySha256 = intersect(a.map((f) => f.familyIdentitySha256), b.map((f) => f.familyIdentitySha256));
    pairwise.push(Object.freeze({
      setA: gens[i],
      setB: gens[j],
      sharedFamilyIds: Object.freeze(sharedFamilyIds),
      sharedInputSha256: Object.freeze(sharedInputSha256),
      sharedIdentitySha256: Object.freeze(sharedIdentitySha256),
      disjoint: sharedFamilyIds.length === 0 && sharedInputSha256.length === 0 && sharedIdentitySha256.length === 0,
    }));
  }
  const prior = new Set<string>([...GEN1_FAMILY_IDS, ...GEN2_FAMILY_IDS]);
  const reused = GEN3_FAMILY_IDS.filter((f) => prior.has(f));
  const uniq = (xs: readonly string[]): number => new Set(xs).size;
  const uniqueFamilyIds = uniq(families.map((f) => f.familyId));
  const uniqueInputSha256 = uniq(families.map((f) => f.inputSha256));
  const uniqueFamilyIdentitySha256 = uniq(families.map((f) => f.familyIdentitySha256));
  const uniqueStructuralSignatureSha256 = uniq(families.map((f) => f.structuralSignatureSha256));
  const inclusionProofsVerified = families.filter((f) => verifyInclusionProof(f.inclusionProof, root)).length;
  const n = families.length;
  const proofBody = {
    familyCount: n,
    uniqueFamilyIds,
    uniqueInputSha256,
    uniqueFamilyIdentitySha256,
    uniqueStructuralSignatureSha256,
    pairwise: Object.freeze(pairwise),
    gen3CompositionalFamiliesReusingPriorFamilyId: Object.freeze([...reused]),
    merkleRootSha256: root,
    inclusionProofsVerified,
    disjoint:
      uniqueFamilyIds === n && uniqueInputSha256 === n && uniqueFamilyIdentitySha256 === n && uniqueStructuralSignatureSha256 === n &&
      pairwise.every((p) => p.disjoint) && reused.length === 0 && inclusionProofsVerified === n,
  };
  const disjointnessProof = deepFreeze({ ...proofBody, proofSha256: canonicalSha256(proofBody) });
  const body = {
    contract: M563_CONTRACT,
    milestone: M563_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: M563_PASS,
    prPosition: M563_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    generations: Object.freeze([
      Object.freeze({ generation: "GEN_1_SEED" as const, familyIds: GEN1_FAMILY_IDS as readonly string[] }),
      Object.freeze({ generation: "GEN_2_UNSEEN_HELD_OUT" as const, familyIds: GEN2_FAMILY_IDS as readonly string[] }),
      Object.freeze({ generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL" as const, familyIds: GEN3_FAMILY_IDS as readonly string[] }),
      Object.freeze({ generation: "OOD_NON_WIN_CONTROL" as const, familyIds: OOD_FAMILY_IDS as readonly string[] }),
    ]),
    families: Object.freeze(families),
    disjointnessProof,
    costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS" as const,
    honesty: MULTIGEN_HONESTY,
    honestyFooter: MG_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m563ManifestSha256: canonicalSha256(body) });
}

let cachedM563: M563Manifest | null = null;

export function buildM563Manifest(): M563Manifest {
  if (cachedM563 === null) cachedM563 = buildM563ManifestUncached();
  return cachedM563;
}

export function verifyM563Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m563ManifestSha256, ...rest } = candidate;
  if (typeof m563ManifestSha256 !== "string" || canonicalSha256(rest) !== m563ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m563ManifestSha256 !== buildM563Manifest().m563ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  const proof = candidate.disjointnessProof;
  if (!isRecord(proof) || proof.disjoint !== true) codes.push("DISJOINTNESS_NOT_PROVEN");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
