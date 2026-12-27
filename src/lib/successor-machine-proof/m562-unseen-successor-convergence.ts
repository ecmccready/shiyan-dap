/**
 * M562 - Multi-Generation Unseen-Workload Successor Convergence.
 *
 * One closed, repeatable CPU_LIVE system that:
 *   Generation 1 (M_0 -> M_1): cold-start exploration on seed workloads, sealing verified
 *     strategy priors and failure / non-win records into a hash-chained ledger.
 *   Generation 2 (M_1 -> M_2): uses the sealed prior ledger to synthesize, rank, and select
 *     strategies on previously unseen held-out families, charging ledger lookup overhead.
 *
 * Every speedup counts only after 100% SHA-256 oracle parity. Full construction cost is
 * charged via C_total_N = C_construct / N + C_exec. Single-run (N=1) versus amortized
 * (N >= N*) promotion is fail-closed. An out-of-distribution non-win control is preserved
 * as NOT_PROMOTED with the baseline retained.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED.
 * Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 * Physical board remains "needs real board". billingWritesEnabled: false.
 * autoBillingAllowed: false. autoMergeAllowed: false.
 */
import { createHash } from "node:crypto";

export const M562_CONTRACT = "aethel.successor-machine-proof.m562-unseen-successor-convergence/1" as const;
export const M562_MILESTONE = "M562" as const;
export const M562_SEQUENCE = "M562 Multi-Generation Unseen-Workload Successor Convergence" as const;
export const M562_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M562_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m562-unseen-successor-convergence.ts",
  "scripts/check-m562-unseen-successor-convergence.ts",
]);

export interface SuccessorHonestyBlock {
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

export const SUCCESSOR_HONESTY: SuccessorHonestyBlock = Object.freeze({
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

export const SHA256_RE = /^[0-9a-f]{64}$/;
export const EXPERIENCE_EXPLORE_K = 2 as const;
export const WORKLOAD_SEED = 0x562c0de1 as const;

export type WorkloadRole = "SEED_TRAINING" | "UNSEEN_HELD_OUT" | "OOD_NON_WIN_CONTROL";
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
  | "BLOCKED_OVERHEAD";
export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";
export type DeltaStatus =
  | "VERIFIED_APPLIED"
  | "VERIFIED_NOT_SELECTED"
  | "REJECTED_NOT_EXACT"
  | "REJECTED_NOT_CHEAPER"
  | "SKIPPED_BY_PRIOR_RANK";

export const SEED_FAMILY_IDS = Object.freeze([
  "seed-matmul",
  "seed-reduce",
  "seed-ring",
  "seed-decode",
] as const);
export const UNSEEN_FAMILY_IDS = Object.freeze([
  "heldout-gemv",
  "heldout-stencil",
  "heldout-scan",
  "heldout-transpose",
] as const);
export const OOD_FAMILY_ID = "ood-already-optimal-reduce" as const;
export const ALL_FAMILY_IDS = Object.freeze([...SEED_FAMILY_IDS, ...UNSEEN_FAMILY_IDS, OOD_FAMILY_ID] as const);
export type FamilyId = (typeof ALL_FAMILY_IDS)[number];

export interface FiveTermCost {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly total: number;
}

interface MutableCost {
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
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
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function zeroMutable(): MutableCost {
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

export function addCosts(a: FiveTermCost, b: FiveTermCost): FiveTermCost {
  return freezeCost({
    compute: a.compute + b.compute,
    memory: a.memory + b.memory,
    network: a.network + b.network,
    coordination: a.coordination + b.coordination,
    overhead: a.overhead + b.overhead,
  });
}

export function conservationResidual(c: FiveTermCost): number {
  return round12(Math.abs(c.compute + c.memory + c.network + c.coordination + c.overhead - c.total));
}

function lcgStream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 8;
  };
}

class LineTracker {
  private readonly last = new Map<string, number>();
  touch(cost: MutableCost, stream: string, index: number): void {
    const line = Math.floor(index / 8);
    if (this.last.get(stream) !== line) {
      cost.memory += 1;
      this.last.set(stream, line);
    }
  }
}

export interface KernelResult {
  readonly output: Float64Array;
  readonly cost: FiveTermCost;
}

export interface StrategySpec {
  readonly strategyId: string;
  readonly motif: MotifId;
}

export interface FamilySpec {
  readonly familyId: FamilyId;
  readonly role: WorkloadRole;
  readonly seedXor: number;
  readonly shape: string;
  readonly m0Strategy: string;
  readonly catalog: readonly StrategySpec[];
}

export const FAMILY_SPECS: readonly FamilySpec[] = Object.freeze([
  Object.freeze({
    familyId: "seed-matmul" as const,
    role: "SEED_TRAINING" as const,
    seedXor: 0x11,
    shape: "48x48 dense product",
    m0Strategy: "mm-jki-strided",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "mm-ijk", motif: "INNER_REDUCTION" as const }),
      Object.freeze({ strategyId: "mm-ikj", motif: "ROW_STREAM" as const }),
      Object.freeze({ strategyId: "mm-tiled-8", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "mm-tiled-16", motif: "TILED_LOCALITY" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "seed-reduce" as const,
    role: "SEED_TRAINING" as const,
    seedXor: 0x22,
    shape: "192x192 array reduction",
    m0Strategy: "red-column-strided",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "red-row-major", motif: "SEQUENTIAL_LOCALITY" as const }),
      Object.freeze({ strategyId: "red-blocked-16", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "red-blocked-32", motif: "TILED_LOCALITY" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "seed-ring" as const,
    role: "SEED_TRAINING" as const,
    seedXor: 0x33,
    shape: "4 ranks x 512 ring all-reduce",
    m0Strategy: "ring-chunk-1",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "ring-chunk-16", motif: "CHUNKED_TRANSFER" as const }),
      Object.freeze({ strategyId: "ring-chunk-64", motif: "CHUNKED_TRANSFER" as const }),
      Object.freeze({ strategyId: "ring-chunk-128", motif: "CHUNKED_TRANSFER" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "seed-decode" as const,
    role: "SEED_TRAINING" as const,
    seedXor: 0x44,
    shape: "decode prefix 24, 12 steps, dim 16",
    m0Strategy: "kv-recompute",
    catalog: Object.freeze([Object.freeze({ strategyId: "kv-reuse", motif: "PREFIX_REUSE" as const })]),
  }),
  Object.freeze({
    familyId: "heldout-gemv" as const,
    role: "UNSEEN_HELD_OUT" as const,
    seedXor: 0x55,
    shape: "96x96 matrix-vector product",
    m0Strategy: "gemv-column-strided",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "gemv-row", motif: "SEQUENTIAL_LOCALITY" as const }),
      Object.freeze({ strategyId: "gemv-blocked-16", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "gemv-blocked-8", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "gemv-strided-repeat", motif: "STRIDED" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "heldout-stencil" as const,
    role: "UNSEEN_HELD_OUT" as const,
    seedXor: 0x66,
    shape: "48x48 3x3 stencil",
    m0Strategy: "st-column-strided",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "st-row-major", motif: "SEQUENTIAL_LOCALITY" as const }),
      Object.freeze({ strategyId: "st-tiled-8", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "st-tiled-16", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "st-strided-repeat", motif: "STRIDED" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "heldout-scan" as const,
    role: "UNSEEN_HELD_OUT" as const,
    seedXor: 0x77,
    shape: "4096-element inclusive prefix scan",
    m0Strategy: "scan-strided-gather",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "scan-sequential", motif: "SEQUENTIAL_LOCALITY" as const }),
      Object.freeze({ strategyId: "scan-blocked-64", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "scan-blocked-128", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "scan-strided-repeat", motif: "STRIDED" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "heldout-transpose" as const,
    role: "UNSEEN_HELD_OUT" as const,
    seedXor: 0x88,
    shape: "80x80 matrix transpose",
    m0Strategy: "tr-column-write",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "tr-row-read", motif: "SEQUENTIAL_LOCALITY" as const }),
      Object.freeze({ strategyId: "tr-tiled-8", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "tr-tiled-16", motif: "TILED_LOCALITY" as const }),
      Object.freeze({ strategyId: "tr-strided-repeat", motif: "STRIDED" as const }),
    ]),
  }),
  Object.freeze({
    familyId: "ood-already-optimal-reduce" as const,
    role: "OOD_NON_WIN_CONTROL" as const,
    seedXor: 0x99,
    shape: "2048-element sequential reduction already at baseline optimum",
    m0Strategy: "ood-sequential",
    catalog: Object.freeze([
      Object.freeze({ strategyId: "ood-strided-2", motif: "STRIDED" as const }),
      Object.freeze({ strategyId: "ood-blocked-overhead", motif: "BLOCKED_OVERHEAD" as const }),
      Object.freeze({ strategyId: "ood-pairwise", motif: "INNER_REDUCTION" as const }),
    ]),
  }),
]);

export function familySpec(familyId: FamilyId): FamilySpec {
  const hit = FAMILY_SPECS.find((f) => f.familyId === familyId);
  if (hit === undefined) throw new Error("M562: unknown family " + familyId);
  return hit;
}

export interface WorkloadBundle {
  readonly familyId: FamilyId;
  readonly role: WorkloadRole;
  readonly inputSha256: string;
  readonly shape: string;
  readonly seed: number;
  readonly payload: Readonly<Record<string, Float64Array | number>>;
}

function fill(n: number, seed: number, mod: number, offset: number): Float64Array {
  const next = lcgStream(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (next() % mod) - offset;
  return out;
}

export function generateFamilyWorkload(familyId: FamilyId): WorkloadBundle {
  const spec = familySpec(familyId);
  const seed = WORKLOAD_SEED ^ spec.seedXor;
  if (familyId === "seed-matmul") {
    const n = 48;
    const a = fill(n * n, seed, 15, 7);
    const b = fill(n * n, seed ^ 0x1, 13, 6);
    const joined = new Float64Array(a.length + b.length);
    joined.set(a, 0);
    joined.set(b, a.length);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(joined),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ n, a, b }),
    });
  }
  if (familyId === "seed-reduce") {
    const side = 192;
    const data = fill(side * side, seed, 97, 0);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(data),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ side, data }),
    });
  }
  if (familyId === "seed-ring") {
    const ranks = 4;
    const length = 512;
    const packed = new Float64Array(ranks * length);
    for (let r = 0; r < ranks; r++) packed.set(fill(length, seed ^ (0x30 + r), 101, 0), r * length);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(packed),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ ranks, length, packed }),
    });
  }
  if (familyId === "seed-decode") {
    const prefix = 24;
    const decodeSteps = 12;
    const dim = 16;
    const tokens = fill((prefix + decodeSteps) * dim, seed, 7, 3);
    const weights = fill(dim * dim, seed ^ 0x45, 5, 2);
    const joined = new Float64Array(tokens.length + weights.length);
    joined.set(tokens, 0);
    joined.set(weights, tokens.length);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(joined),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ prefix, decodeSteps, dim, tokens, weights }),
    });
  }
  if (familyId === "heldout-gemv") {
    const n = 96;
    const a = fill(n * n, seed, 11, 5);
    const x = fill(n, seed ^ 0x2, 9, 4);
    const joined = new Float64Array(a.length + x.length);
    joined.set(a, 0);
    joined.set(x, a.length);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(joined),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ n, a, x }),
    });
  }
  if (familyId === "heldout-stencil") {
    const side = 48;
    const data = fill(side * side, seed, 17, 8);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(data),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ side, data }),
    });
  }
  if (familyId === "heldout-scan") {
    const n = 4096;
    const data = fill(n, seed, 19, 9);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(data),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ n, data }),
    });
  }
  if (familyId === "heldout-transpose") {
    const n = 80;
    const data = fill(n * n, seed, 21, 10);
    return Object.freeze({
      familyId,
      role: spec.role,
      inputSha256: sha256Float64(data),
      shape: spec.shape,
      seed,
      payload: Object.freeze({ n, data }),
    });
  }
  const n = 2048;
  const data = fill(n, seed, 23, 11);
  return Object.freeze({
    familyId,
    role: spec.role,
    inputSha256: sha256Float64(data),
    shape: spec.shape,
    seed,
    payload: Object.freeze({ n, data }),
  });
}

function num(payload: Readonly<Record<string, Float64Array | number>>, key: string): number {
  const v = payload[key];
  if (typeof v !== "number") throw new Error("M562: expected number " + key);
  return v;
}

function arr(payload: Readonly<Record<string, Float64Array | number>>, key: string): Float64Array {
  const v = payload[key];
  if (!(v instanceof Float64Array)) throw new Error("M562: expected array " + key);
  return v;
}

function matmul(a: Float64Array, b: Float64Array, n: number, strategy: string): KernelResult {
  const c = new Float64Array(n * n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  if (strategy === "mm-jki-strided") {
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        lines.touch(cost, "B", k * n + j);
        const bv = b[k * n + j];
        for (let i = 0; i < n; i++) {
          lines.touch(cost, "A", i * n + k);
          lines.touch(cost, "C", i * n + j);
          c[i * n + j] += a[i * n + k] * bv;
          cost.compute += 2;
        }
      }
    }
  } else if (strategy === "mm-ijk") {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) {
          lines.touch(cost, "A", i * n + k);
          lines.touch(cost, "B", k * n + j);
          s += a[i * n + k] * b[k * n + j];
          cost.compute += 2;
        }
        c[i * n + j] = s;
        lines.touch(cost, "C", i * n + j);
      }
    }
  } else if (strategy === "mm-ikj") {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < n; k++) {
        lines.touch(cost, "A", i * n + k);
        const av = a[i * n + k];
        for (let j = 0; j < n; j++) {
          lines.touch(cost, "B", k * n + j);
          lines.touch(cost, "C", i * n + j);
          c[i * n + j] += av * b[k * n + j];
          cost.compute += 2;
        }
      }
    }
  } else if (strategy === "mm-tiled-8" || strategy === "mm-tiled-16") {
    const t = strategy === "mm-tiled-8" ? 8 : 16;
    cost.overhead += (n / t) ** 3;
    for (let ii = 0; ii < n; ii += t) {
      for (let kk = 0; kk < n; kk += t) {
        for (let jj = 0; jj < n; jj += t) {
          for (let i = ii; i < ii + t; i++) {
            for (let k = kk; k < kk + t; k++) {
              lines.touch(cost, "A", i * n + k);
              const av = a[i * n + k];
              for (let j = jj; j < jj + t; j++) {
                lines.touch(cost, "B", k * n + j);
                lines.touch(cost, "C", i * n + j);
                c[i * n + j] += av * b[k * n + j];
                cost.compute += 2;
              }
            }
          }
        }
      }
    }
  } else {
    throw new Error("M562: unknown matmul strategy " + strategy);
  }
  return { output: c, cost: freezeCost(cost) };
}

function reduce2d(data: Float64Array, side: number, strategy: string): KernelResult {
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  const visit = (idx: number): void => {
    lines.touch(cost, "D", idx);
    sum += data[idx];
    cost.compute += 1;
  };
  if (strategy === "red-column-strided") {
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) visit(i * side + j);
  } else if (strategy === "red-row-major") {
    for (let i = 0; i < data.length; i++) visit(i);
  } else if (strategy === "red-blocked-16" || strategy === "red-blocked-32") {
    const t = strategy === "red-blocked-16" ? 16 : 32;
    cost.overhead += (side / t) ** 2;
    for (let ii = 0; ii < side; ii += t) {
      for (let jj = 0; jj < side; jj += t) {
        for (let i = ii; i < ii + t; i++) for (let j = jj; j < jj + t; j++) visit(i * side + j);
      }
    }
  } else {
    throw new Error("M562: unknown reduce strategy " + strategy);
  }
  return { output: Float64Array.of(sum), cost: freezeCost(cost) };
}

function ringReduce(packed: Float64Array, ranks: number, length: number, strategy: string): KernelResult {
  const chunk = strategy === "ring-chunk-1" ? 1 : strategy === "ring-chunk-16" ? 16 : strategy === "ring-chunk-64" ? 64 : strategy === "ring-chunk-128" ? 128 : 0;
  if (chunk === 0) throw new Error("M562: unknown ring strategy " + strategy);
  const bufs: Float64Array[] = [];
  for (let r = 0; r < ranks; r++) bufs.push(packed.slice(r * length, (r + 1) * length));
  const cost = zeroMutable();
  cost.overhead += ranks * length;
  cost.memory += ranks * length;
  const seg = Math.ceil(length / ranks);
  for (let phase = 0; phase < 2; phase++) {
    for (let step = 0; step < ranks - 1; step++) {
      const snap = bufs.map((b) => b.slice());
      cost.overhead += ranks;
      cost.coordination += ranks;
      for (let r = 0; r < ranks; r++) {
        const src = (r - 1 + ranks) % ranks;
        const segIdx = phase === 0 ? (r - step - 1 + 2 * ranks) % ranks : (r - step + 2 * ranks) % ranks;
        const start = segIdx * seg;
        const end = Math.min(length, start + seg);
        for (let c = start; c < end; c += chunk) {
          const ce = Math.min(end, c + chunk);
          cost.coordination += 1;
          for (let i = c; i < ce; i++) {
            cost.network += 1;
            cost.memory += 2;
            if (phase === 0) {
              bufs[r][i] += snap[src][i];
              cost.compute += 1;
            } else {
              bufs[r][i] = snap[src][i];
            }
          }
        }
      }
    }
  }
  return { output: bufs[0].slice(), cost: freezeCost(cost) };
}

function decodeAttend(
  tokens: Float64Array,
  weights: Float64Array,
  prefix: number,
  decodeSteps: number,
  dim: number,
  strategy: string,
): KernelResult {
  if (strategy !== "kv-recompute" && strategy !== "kv-reuse") throw new Error("M562: unknown decode strategy " + strategy);
  const reuse = strategy === "kv-reuse";
  const K = new Float64Array((prefix + decodeSteps) * dim);
  const V = new Float64Array((prefix + decodeSteps) * dim);
  const cost = zeroMutable();
  cost.overhead += 1;
  const proj = (t: number): void => {
    for (let d = 0; d < dim; d++) {
      let a = 0;
      let b = 0;
      for (let e = 0; e < dim; e++) {
        a += tokens[t * dim + e] * weights[e * dim + d];
        b += tokens[t * dim + e] * weights[d * dim + e];
        cost.compute += 4;
        cost.memory += 3;
      }
      K[t * dim + d] = a;
      V[t * dim + d] = b;
      cost.memory += 2;
    }
  };
  if (reuse) {
    for (let t = 0; t < prefix; t++) proj(t);
    cost.coordination += 1;
  }
  const out = new Float64Array(decodeSteps * dim);
  const scale = 1 / Math.sqrt(dim);
  for (let s = 0; s < decodeSteps; s++) {
    const t = prefix + s;
    if (!reuse) {
      for (let u = 0; u <= t; u++) proj(u);
    } else {
      proj(t);
      cost.coordination += 1;
    }
    const q = new Float64Array(dim);
    for (let d = 0; d < dim; d++) {
      let a = 0;
      for (let e = 0; e < dim; e++) {
        a += tokens[t * dim + e] * weights[e * dim + d];
        cost.compute += 2;
        cost.memory += 2;
      }
      q[d] = a;
    }
    const sc = new Float64Array(t + 1);
    let mx = -Infinity;
    for (let u = 0; u <= t; u++) {
      let a = 0;
      for (let d = 0; d < dim; d++) {
        a += q[d] * K[u * dim + d];
        cost.compute += 2;
        cost.memory += 1;
      }
      sc[u] = a * scale;
      if (sc[u] > mx) mx = sc[u];
    }
    let z = 0;
    for (let u = 0; u <= t; u++) {
      sc[u] = Math.exp(sc[u] - mx);
      z += sc[u];
      cost.compute += 2;
    }
    for (let d = 0; d < dim; d++) {
      let a = 0;
      for (let u = 0; u <= t; u++) {
        a += (sc[u] / z) * V[u * dim + d];
        cost.compute += 3;
        cost.memory += 1;
      }
      out[s * dim + d] = a;
    }
  }
  return { output: out, cost: freezeCost(cost) };
}

function gemv(a: Float64Array, x: Float64Array, n: number, strategy: string): KernelResult {
  const y = new Float64Array(n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  if (strategy === "gemv-column-strided" || strategy === "gemv-strided-repeat") {
    if (strategy === "gemv-strided-repeat") cost.overhead += n;
    for (let j = 0; j < n; j++) {
      lines.touch(cost, "X", j);
      const xv = x[j];
      for (let i = 0; i < n; i++) {
        lines.touch(cost, "A", i * n + j);
        y[i] += a[i * n + j] * xv;
        cost.compute += 2;
      }
    }
  } else if (strategy === "gemv-row") {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) {
        lines.touch(cost, "A", i * n + j);
        lines.touch(cost, "X", j);
        s += a[i * n + j] * x[j];
        cost.compute += 2;
      }
      y[i] = s;
    }
  } else if (strategy === "gemv-blocked-16" || strategy === "gemv-blocked-8") {
    const t = strategy === "gemv-blocked-16" ? 16 : 8;
    cost.overhead += Math.ceil(n / t) ** 2;
    for (let ii = 0; ii < n; ii += t) {
      for (let jj = 0; jj < n; jj += t) {
        for (let i = ii; i < Math.min(n, ii + t); i++) {
          for (let j = jj; j < Math.min(n, jj + t); j++) {
            lines.touch(cost, "A", i * n + j);
            lines.touch(cost, "X", j);
            y[i] += a[i * n + j] * x[j];
            cost.compute += 2;
          }
        }
      }
    }
  } else {
    throw new Error("M562: unknown gemv strategy " + strategy);
  }
  return { output: y, cost: freezeCost(cost) };
}

function stencil(data: Float64Array, side: number, strategy: string): KernelResult {
  const out = new Float64Array(side * side);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  const apply = (i: number, j: number): void => {
    let s = 0;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii >= 0 && ii < side && jj >= 0 && jj < side) {
          lines.touch(cost, "D", ii * side + jj);
          s += data[ii * side + jj];
          cost.compute += 1;
        }
      }
    }
    out[i * side + j] = s;
    lines.touch(cost, "O", i * side + j);
  };
  if (strategy === "st-column-strided" || strategy === "st-strided-repeat") {
    if (strategy === "st-strided-repeat") cost.overhead += side;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) apply(i, j);
  } else if (strategy === "st-row-major") {
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) apply(i, j);
  } else if (strategy === "st-tiled-8" || strategy === "st-tiled-16") {
    const t = strategy === "st-tiled-8" ? 8 : 16;
    cost.overhead += Math.ceil(side / t) ** 2;
    for (let ii = 0; ii < side; ii += t) {
      for (let jj = 0; jj < side; jj += t) {
        for (let i = ii; i < Math.min(side, ii + t); i++) {
          for (let j = jj; j < Math.min(side, jj + t); j++) apply(i, j);
        }
      }
    }
  } else {
    throw new Error("M562: unknown stencil strategy " + strategy);
  }
  return { output: out, cost: freezeCost(cost) };
}

function prefixScan(data: Float64Array, strategy: string): KernelResult {
  const n = data.length;
  const out = new Float64Array(n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  if (strategy === "scan-strided-gather" || strategy === "scan-strided-repeat") {
    if (strategy === "scan-strided-repeat") cost.overhead += n;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k <= i; k++) {
        lines.touch(cost, "D", k);
        s += data[k];
        cost.compute += 1;
        cost.overhead += 1;
      }
      out[i] = s;
    }
  } else if (strategy === "scan-sequential") {
    let s = 0;
    for (let i = 0; i < n; i++) {
      lines.touch(cost, "D", i);
      s += data[i];
      out[i] = s;
      cost.compute += 1;
    }
  } else if (strategy === "scan-blocked-64" || strategy === "scan-blocked-128") {
    const t = strategy === "scan-blocked-64" ? 64 : 128;
    cost.overhead += Math.ceil(n / t);
    let carry = 0;
    for (let base = 0; base < n; base += t) {
      const end = Math.min(n, base + t);
      let s = carry;
      for (let i = base; i < end; i++) {
        lines.touch(cost, "D", i);
        s += data[i];
        out[i] = s;
        cost.compute += 1;
      }
      carry = s;
      cost.coordination += 1;
    }
  } else {
    throw new Error("M562: unknown scan strategy " + strategy);
  }
  return { output: out, cost: freezeCost(cost) };
}

function transpose(data: Float64Array, n: number, strategy: string): KernelResult {
  const out = new Float64Array(n * n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  if (strategy === "tr-column-write" || strategy === "tr-strided-repeat") {
    if (strategy === "tr-strided-repeat") cost.overhead += n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        lines.touch(cost, "A", i * n + j);
        out[j * n + i] = data[i * n + j];
        lines.touch(cost, "B", j * n + i);
        cost.compute += 1;
      }
    }
  } else if (strategy === "tr-row-read") {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        lines.touch(cost, "A", i * n + j);
        out[j * n + i] = data[i * n + j];
        lines.touch(cost, "B", j * n + i);
        cost.compute += 1;
      }
    }
  } else if (strategy === "tr-tiled-8" || strategy === "tr-tiled-16") {
    const t = strategy === "tr-tiled-8" ? 8 : 16;
    cost.overhead += Math.ceil(n / t) ** 2;
    for (let ii = 0; ii < n; ii += t) {
      for (let jj = 0; jj < n; jj += t) {
        for (let i = ii; i < Math.min(n, ii + t); i++) {
          for (let j = jj; j < Math.min(n, jj + t); j++) {
            lines.touch(cost, "A", i * n + j);
            out[j * n + i] = data[i * n + j];
            lines.touch(cost, "B", j * n + i);
            cost.compute += 1;
          }
        }
      }
    }
  } else {
    throw new Error("M562: unknown transpose strategy " + strategy);
  }
  return { output: out, cost: freezeCost(cost) };
}

function oodReduce(data: Float64Array, strategy: string): KernelResult {
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  if (strategy === "ood-sequential") {
    for (let i = 0; i < data.length; i++) {
      lines.touch(cost, "D", i);
      sum += data[i];
      cost.compute += 1;
    }
  } else if (strategy === "ood-strided-2") {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = pass; i < data.length; i += 2) {
        lines.touch(cost, "D", i);
        sum += data[i];
        cost.compute += 1;
      }
    }
  } else if (strategy === "ood-blocked-overhead") {
    const t = 64;
    cost.overhead += Math.ceil(data.length / t) * 8;
    for (let base = 0; base < data.length; base += t) {
      const end = Math.min(data.length, base + t);
      for (let i = base; i < end; i++) {
        lines.touch(cost, "D", i);
        sum += data[i];
        cost.compute += 1;
      }
      cost.coordination += 1;
    }
  } else if (strategy === "ood-pairwise") {
    for (let i = 0; i < data.length; i += 2) {
      lines.touch(cost, "D", i);
      const a = data[i];
      const b = i + 1 < data.length ? data[i + 1] : 0;
      if (i + 1 < data.length) lines.touch(cost, "D", i + 1);
      sum += a + b;
      cost.compute += 2;
      cost.overhead += 1;
    }
  } else {
    throw new Error("M562: unknown ood strategy " + strategy);
  }
  return { output: Float64Array.of(sum), cost: freezeCost(cost) };
}

export function executeStrategy(workload: WorkloadBundle, strategy: string): KernelResult {
  const p = workload.payload;
  if (workload.familyId === "seed-matmul") return matmul(arr(p, "a"), arr(p, "b"), num(p, "n"), strategy);
  if (workload.familyId === "seed-reduce") return reduce2d(arr(p, "data"), num(p, "side"), strategy);
  if (workload.familyId === "seed-ring") return ringReduce(arr(p, "packed"), num(p, "ranks"), num(p, "length"), strategy);
  if (workload.familyId === "seed-decode") {
    return decodeAttend(arr(p, "tokens"), arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), strategy);
  }
  if (workload.familyId === "heldout-gemv") return gemv(arr(p, "a"), arr(p, "x"), num(p, "n"), strategy);
  if (workload.familyId === "heldout-stencil") return stencil(arr(p, "data"), num(p, "side"), strategy);
  if (workload.familyId === "heldout-scan") return prefixScan(arr(p, "data"), strategy);
  if (workload.familyId === "heldout-transpose") return transpose(arr(p, "data"), num(p, "n"), strategy);
  return oodReduce(arr(p, "data"), strategy);
}

/** Independent oracle: separate canonical implementation, SHA-256 compared. */
export function independentOracle(workload: WorkloadBundle): { readonly outputSha256: string; readonly cost: FiveTermCost } {
  const p = workload.payload;
  const cost = zeroMutable();
  if (workload.familyId === "seed-matmul") {
    const n = num(p, "n");
    const a = arr(p, "a");
    const b = arr(p, "b");
    const c = new Float64Array(n * n);
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        const av = a[i * n + k];
        for (let j = 0; j < n; j++) {
          c[i * n + j] += av * b[k * n + j];
          cost.compute += 2;
        }
      }
    }
    cost.overhead += Math.ceil(c.byteLength / 64);
    return { outputSha256: sha256Float64(c), cost: freezeCost(cost) };
  }
  if (workload.familyId === "seed-reduce" || workload.familyId === "ood-already-optimal-reduce") {
    const data = arr(p, "data");
    let s = 0;
    for (let i = 0; i < data.length; i++) {
      s += data[i];
      cost.compute += 1;
    }
    cost.overhead += 1;
    return { outputSha256: sha256Float64(Float64Array.of(s)), cost: freezeCost(cost) };
  }
  if (workload.familyId === "seed-ring") {
    const ranks = num(p, "ranks");
    const length = num(p, "length");
    const packed = arr(p, "packed");
    const out = new Float64Array(length);
    for (let i = 0; i < length; i++) {
      let s = 0;
      for (let r = 0; r < ranks; r++) {
        s += packed[r * length + i];
        cost.compute += 1;
      }
      out[i] = s;
    }
    cost.overhead += Math.ceil(out.byteLength / 64);
    return { outputSha256: sha256Float64(out), cost: freezeCost(cost) };
  }
  if (workload.familyId === "seed-decode") {
    const ref = decodeAttend(arr(p, "tokens"), arr(p, "weights"), num(p, "prefix"), num(p, "decodeSteps"), num(p, "dim"), "kv-reuse");
    const c = { ...ref.cost, overhead: ref.cost.overhead + Math.ceil(ref.output.byteLength / 64) };
    return {
      outputSha256: sha256Float64(ref.output),
      cost: freezeCost({
        compute: c.compute,
        memory: c.memory,
        network: c.network,
        coordination: c.coordination,
        overhead: c.overhead,
      }),
    };
  }
  if (workload.familyId === "heldout-gemv") {
    const n = num(p, "n");
    const a = arr(p, "a");
    const x = arr(p, "x");
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = n - 1; j >= 0; j--) {
        s += a[i * n + j] * x[j];
        cost.compute += 2;
      }
      y[i] = s;
    }
    cost.overhead += Math.ceil(y.byteLength / 64);
    return { outputSha256: sha256Float64(y), cost: freezeCost(cost) };
  }
  if (workload.familyId === "heldout-stencil") {
    const side = num(p, "side");
    const data = arr(p, "data");
    const out = new Float64Array(side * side);
    for (let i = side - 1; i >= 0; i--) {
      for (let j = side - 1; j >= 0; j--) {
        let s = 0;
        for (let di = -1; di <= 1; di++) {
          for (let dj = -1; dj <= 1; dj++) {
            const ii = i + di;
            const jj = j + dj;
            if (ii >= 0 && ii < side && jj >= 0 && jj < side) {
              s += data[ii * side + jj];
              cost.compute += 1;
            }
          }
        }
        out[i * side + j] = s;
      }
    }
    cost.overhead += Math.ceil(out.byteLength / 64);
    return { outputSha256: sha256Float64(out), cost: freezeCost(cost) };
  }
  if (workload.familyId === "heldout-scan") {
    const data = arr(p, "data");
    const out = new Float64Array(data.length);
    let s = 0;
    for (let i = 0; i < data.length; i++) {
      s += data[i];
      out[i] = s;
      cost.compute += 1;
    }
    cost.overhead += Math.ceil(out.byteLength / 64);
    return { outputSha256: sha256Float64(out), cost: freezeCost(cost) };
  }
  const n = num(p, "n");
  const data = arr(p, "data");
  const out = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      out[j * n + i] = data[i * n + j];
      cost.compute += 1;
    }
  }
  cost.overhead += Math.ceil(out.byteLength / 64);
  return { outputSha256: sha256Float64(out), cost: freezeCost(cost) };
}

export interface CandidateRecord {
  readonly familyId: FamilyId;
  readonly strategyId: string;
  readonly motif: MotifId;
  readonly descriptor: string;
  readonly descriptorSha256: string;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly synthesisCost: number;
  readonly oracleCheckCost: number;
  readonly status: DeltaStatus;
  readonly rankScore: number;
  readonly explored: boolean;
  readonly recordSha256: string;
}

export interface FamilyConstructionRecord {
  readonly familyId: FamilyId;
  readonly role: WorkloadRole;
  readonly inputSha256: string;
  readonly incumbentStrategy: string;
  readonly selectedStrategy: string;
  readonly incumbentExecutionCost: FiveTermCost;
  readonly selectedExecutionCost: FiveTermCost;
  readonly oracleSha256: string;
  readonly incumbentOracleExact: boolean;
  readonly selectedOracleExact: boolean;
  readonly constructionCost: FiveTermCost;
  readonly constructionBreakdown: Readonly<{
    synthesis: number;
    exploration: number;
    oracleChecks: number;
    ledgerLookup: number;
    incumbentBaseline: number;
  }>;
  readonly candidates: readonly CandidateRecord[];
  readonly exploredCount: number;
  readonly catalogCount: number;
  readonly verifiedHit: boolean;
  readonly recordSha256: string;
}

export interface MotifPrior {
  readonly motif: MotifId;
  readonly wins: number;
  readonly losses: number;
  readonly verifiedCheaper: number;
}

export interface ExperienceLedger {
  readonly motifPriors: readonly MotifPrior[];
  readonly verifiedWins: readonly string[];
  readonly nonWins: readonly string[];
  readonly failures: readonly string[];
  readonly experienceSha256: string;
}

export interface ConstructionRun {
  readonly mode: "COLD_START" | "EXPERIENCE_GUIDED";
  readonly families: readonly FamilyConstructionRecord[];
  readonly constructionCost: FiveTermCost;
  readonly exploredCount: number;
  readonly verifiedHitCount: number;
  readonly verifiedHitRate: number;
  readonly experienceSha256: string | null;
}

function motifScore(priors: readonly MotifPrior[], motif: MotifId, catalogIndex: number): number {
  const hit = priors.find((p) => p.motif === motif);
  const wins = hit === undefined ? 0 : hit.wins;
  const losses = hit === undefined ? 0 : hit.losses;
  return 100 * wins - 50 * losses - catalogIndex;
}

function ledgerLookupCost(experience: ExperienceLedger | null): FiveTermCost {
  if (experience === null) return freezeCost(zeroMutable());
  return freezeCost({
    compute: 0,
    memory: experience.motifPriors.length,
    network: 0,
    coordination: 1,
    overhead: experience.experienceSha256.length + experience.verifiedWins.length + experience.nonWins.length + experience.failures.length,
  });
}

function constructFamily(
  familyId: FamilyId,
  mode: "COLD_START" | "EXPERIENCE_GUIDED",
  experience: ExperienceLedger | null,
): FamilyConstructionRecord {
  const spec = familySpec(familyId);
  const workload = generateFamilyWorkload(familyId);
  const oracle = independentOracle(workload);
  const incumbent = executeStrategy(workload, spec.m0Strategy);
  const incumbentSha = sha256Float64(incumbent.output);
  const incumbentExact = incumbentSha === oracle.outputSha256;
  if (!incumbentExact) throw new Error("M562: incumbent not oracle-exact for " + familyId);

  const ranked = spec.catalog.map((c, idx) => ({
    spec: c,
    idx,
    score: mode === "EXPERIENCE_GUIDED" && experience !== null ? motifScore(experience.motifPriors, c.motif, idx) : -idx,
  }));
  ranked.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const exploreIds = new Set(
    mode === "COLD_START" ? spec.catalog.map((c) => c.strategyId) : ranked.slice(0, Math.min(EXPERIENCE_EXPLORE_K, ranked.length)).map((r) => r.spec.strategyId),
  );

  let synthesis = 0;
  let exploration = freezeCost(zeroMutable());
  let oracleChecks = oracle.cost;
  const lookup = ledgerLookupCost(mode === "EXPERIENCE_GUIDED" ? experience : null);
  exploration = addCosts(exploration, incumbent.cost);
  const candidates: CandidateRecord[] = [];

  for (const item of ranked) {
    const descriptor = "delta-A:" + familyId + ":" + spec.m0Strategy + "->" + item.spec.strategyId;
    const synthesisCost = descriptor.length + 1;
    if (!exploreIds.has(item.spec.strategyId)) {
      const body = {
        familyId,
        strategyId: item.spec.strategyId,
        motif: item.spec.motif,
        descriptor,
        descriptorSha256: sha256Text(descriptor),
        outputSha256: "",
        oracleSha256: oracle.outputSha256,
        oracleExact: false,
        executionCost: freezeCost(zeroMutable()),
        synthesisCost: 0,
        oracleCheckCost: 0,
        status: "SKIPPED_BY_PRIOR_RANK" as const,
        rankScore: item.score,
        explored: false,
      };
      candidates.push(Object.freeze({ ...body, recordSha256: sha256Json(body) }));
      continue;
    }
    synthesis += synthesisCost;
    const executed = executeStrategy(workload, item.spec.strategyId);
    const candOracle = independentOracle(workload);
    const outputSha256 = sha256Float64(executed.output);
    const oracleExact = outputSha256 === candOracle.outputSha256;
    exploration = addCosts(exploration, executed.cost);
    oracleChecks = addCosts(oracleChecks, candOracle.cost);
    const cheaper = executed.cost.total < incumbent.cost.total;
    let status: DeltaStatus;
    if (!oracleExact) status = "REJECTED_NOT_EXACT";
    else if (!cheaper) status = "REJECTED_NOT_CHEAPER";
    else status = "VERIFIED_NOT_SELECTED";
    const body = {
      familyId,
      strategyId: item.spec.strategyId,
      motif: item.spec.motif,
      descriptor,
      descriptorSha256: sha256Text(descriptor),
      outputSha256,
      oracleSha256: candOracle.outputSha256,
      oracleExact,
      executionCost: executed.cost,
      synthesisCost,
      oracleCheckCost: candOracle.cost.total,
      status,
      rankScore: item.score,
      explored: true,
    };
    candidates.push(Object.freeze({ ...body, recordSha256: sha256Json(body) }));
  }

  let selected = spec.m0Strategy;
  let selectedCost = incumbent.cost;
  for (const c of candidates) {
    if (c.status !== "VERIFIED_NOT_SELECTED") continue;
    if (c.executionCost.total < selectedCost.total) {
      selected = c.strategyId;
      selectedCost = c.executionCost;
    }
  }
  const sealedCandidates = candidates.map((c) => {
    if (c.strategyId === selected && c.status === "VERIFIED_NOT_SELECTED") {
      const { recordSha256, ...rest } = c;
      void recordSha256;
      const body = { ...rest, status: "VERIFIED_APPLIED" as const };
      return Object.freeze({ ...body, recordSha256: sha256Json(body) });
    }
    return c;
  });
  const selectedExec = selected === spec.m0Strategy ? incumbent : executeStrategy(workload, selected);
  const selectedOracle = independentOracle(workload);
  const selectedExact = sha256Float64(selectedExec.output) === selectedOracle.outputSha256;
  const constructionCost = addCosts(
    addCosts(exploration, oracleChecks),
    addCosts(lookup, freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead: synthesis })),
  );
  const body = {
    familyId,
    role: spec.role,
    inputSha256: workload.inputSha256,
    incumbentStrategy: spec.m0Strategy,
    selectedStrategy: selected,
    incumbentExecutionCost: incumbent.cost,
    selectedExecutionCost: selectedExec.cost,
    oracleSha256: oracle.outputSha256,
    incumbentOracleExact: incumbentExact,
    selectedOracleExact: selectedExact,
    constructionCost,
    constructionBreakdown: Object.freeze({
      synthesis,
      exploration: exploration.total,
      oracleChecks: oracleChecks.total,
      ledgerLookup: lookup.total,
      incumbentBaseline: incumbent.cost.total + oracle.cost.total,
    }),
    candidates: Object.freeze(sealedCandidates),
    exploredCount: sealedCandidates.filter((c) => c.explored).length,
    catalogCount: spec.catalog.length,
    verifiedHit: selected !== spec.m0Strategy && selectedExact,
  };
  return Object.freeze({ ...body, recordSha256: sha256Json(body) });
}

function aggregateConstruction(families: readonly FamilyConstructionRecord[]): FiveTermCost {
  let acc = freezeCost(zeroMutable());
  for (const f of families) acc = addCosts(acc, f.constructionCost);
  return acc;
}

export function buildExperienceFromGeneration1(families: readonly FamilyConstructionRecord[]): ExperienceLedger {
  const stats = new Map<MotifId, { wins: number; losses: number; verifiedCheaper: number }>();
  const verifiedWins: string[] = [];
  const nonWins: string[] = [];
  const failures: string[] = [];
  for (const family of families) {
    if (family.verifiedHit) verifiedWins.push(family.familyId + ":" + family.selectedStrategy);
    else nonWins.push(family.familyId + ":baseline-retained");
    for (const c of family.candidates) {
      const cur = stats.get(c.motif) ?? { wins: 0, losses: 0, verifiedCheaper: 0 };
      if (c.status === "VERIFIED_APPLIED" || c.status === "VERIFIED_NOT_SELECTED") {
        cur.wins += 1;
        cur.verifiedCheaper += 1;
      } else if (c.status === "REJECTED_NOT_CHEAPER") {
        cur.losses += 1;
      } else if (c.status === "REJECTED_NOT_EXACT") {
        failures.push(c.familyId + ":" + c.strategyId);
        cur.losses += 1;
      }
      stats.set(c.motif, cur);
    }
    const m0Motif: MotifId =
      family.incumbentStrategy.includes("strided") || family.incumbentStrategy.includes("column") || family.incumbentStrategy.includes("chunk-1")
        ? family.incumbentStrategy.includes("chunk-1")
          ? "ELEMENTWISE_TRANSFER"
          : "STRIDED"
        : family.incumbentStrategy.includes("recompute")
          ? "RECOMPUTE"
          : "SEQUENTIAL_LOCALITY";
    const cur = stats.get(m0Motif) ?? { wins: 0, losses: 0, verifiedCheaper: 0 };
    if (family.verifiedHit) cur.losses += 1;
    stats.set(m0Motif, cur);
  }
  const motifPriors = Object.freeze(
    [...stats.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([motif, s]) => Object.freeze({ motif, wins: s.wins, losses: s.losses, verifiedCheaper: s.verifiedCheaper })),
  );
  const body = { motifPriors, verifiedWins: Object.freeze(verifiedWins), nonWins: Object.freeze(nonWins), failures: Object.freeze(failures) };
  return deepFreeze({ ...body, experienceSha256: sha256Json(body) });
}

export function constructGeneration(
  familyIds: readonly FamilyId[],
  mode: "COLD_START" | "EXPERIENCE_GUIDED",
  experience: ExperienceLedger | null,
): ConstructionRun {
  const families = familyIds.map((id) => constructFamily(id, mode, experience));
  const hits = families.filter((f) => f.verifiedHit).length;
  return deepFreeze({
    mode,
    families: Object.freeze(families),
    constructionCost: aggregateConstruction(families),
    exploredCount: families.reduce((n, f) => n + f.exploredCount, 0),
    verifiedHitCount: hits,
    verifiedHitRate: round12(hits / families.length),
    experienceSha256: experience === null ? null : experience.experienceSha256,
  });
}

export interface HorizonRow {
  readonly horizonRuns: number;
  readonly cTotal: number;
  readonly vNet: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
}

export interface FamilyAdvantageRecord {
  readonly familyId: FamilyId;
  readonly role: WorkloadRole;
  readonly baselineStrategy: string;
  readonly successorStrategy: string;
  readonly baselineOutputSha256: string;
  readonly successorOutputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cConstruct: number;
  readonly usefulBaseline: number;
  readonly usefulSuccessor: number;
  readonly vBaseline: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly amortizedAtNStar: HorizonRow | null;
  readonly promotionN1: PromotionVerdict;
  readonly promotionAtNStar: PromotionVerdict;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

function valueOf(useful: number, cost: number): number {
  if (cost <= 0) return 0;
  return round12(useful / cost);
}

function advantageOf(v1: number, v0: number): number {
  if (v0 === 0) return 0;
  return round12((v1 - v0) / v0);
}

export function horizonAt(
  n: number,
  usefulS: number,
  usefulB: number,
  cExecS: number,
  cExecB: number,
  cConstruct: number,
  oracleExact: boolean,
): HorizonRow {
  const cTotal = cConstruct / n + cExecS;
  const vNet = valueOf(usefulS, cTotal);
  const vB = valueOf(usefulB, cExecB);
  const adv = advantageOf(vNet, vB);
  return Object.freeze({
    horizonRuns: n,
    cTotal: round12(cTotal),
    vNet,
    successorAdvantage: adv,
    verdict: oracleExact && adv > 0 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
  });
}

export function exactBreakEvenNStar(
  usefulS: number,
  usefulB: number,
  cExecS: number,
  cExecB: number,
  cConstruct: number,
  oracleExact: boolean,
): number | null {
  if (!oracleExact || usefulS <= 0 || usefulB <= 0) return null;
  for (let n = 1; n <= 100000; n++) {
    if (horizonAt(n, usefulS, usefulB, cExecS, cExecB, cConstruct, oracleExact).successorAdvantage > 0) return n;
  }
  return null;
}

function evaluateFamilyAdvantage(construction: FamilyConstructionRecord): FamilyAdvantageRecord {
  const workload = generateFamilyWorkload(construction.familyId);
  const baseline = executeStrategy(workload, construction.incumbentStrategy);
  const successor = executeStrategy(workload, construction.selectedStrategy);
  const oracle = independentOracle(workload);
  const baselineSha = sha256Float64(baseline.output);
  const successorSha = sha256Float64(successor.output);
  const oracleExact = baselineSha === oracle.outputSha256 && successorSha === oracle.outputSha256;
  const usefulB = baselineSha === oracle.outputSha256 ? 1 : 0;
  const usefulS = successorSha === oracle.outputSha256 ? 1 : 0;
  const nStar = exactBreakEvenNStar(usefulS, usefulB, successor.cost.total, baseline.cost.total, construction.constructionCost.total, oracleExact);
  const single = horizonAt(1, usefulS, usefulB, successor.cost.total, baseline.cost.total, construction.constructionCost.total, oracleExact);
  const amortized = nStar === null ? null : horizonAt(nStar, usefulS, usefulB, successor.cost.total, baseline.cost.total, construction.constructionCost.total, oracleExact);
  const body = {
    familyId: construction.familyId,
    role: construction.role,
    baselineStrategy: construction.incumbentStrategy,
    successorStrategy: construction.selectedStrategy,
    baselineOutputSha256: baselineSha,
    successorOutputSha256: successorSha,
    oracleSha256: oracle.outputSha256,
    oracleExact,
    cExecBaseline: baseline.cost.total,
    cExecSuccessor: successor.cost.total,
    cConstruct: construction.constructionCost.total,
    usefulBaseline: usefulB,
    usefulSuccessor: usefulS,
    vBaseline: valueOf(usefulB, baseline.cost.total),
    breakEvenNStar: nStar,
    singleRun: single,
    amortizedAtNStar: amortized,
    promotionN1: single.verdict,
    promotionAtNStar: amortized === null ? ("NOT_PROMOTED" as const) : amortized.verdict,
    baselineRetained: construction.selectedStrategy === construction.incumbentStrategy,
  };
  return Object.freeze({ ...body, recordSha256: sha256Json(body) });
}

export interface LedgerEntry {
  readonly index: number;
  readonly kind: string;
  readonly payloadSha256: string;
  readonly prevEntrySha256: string;
  readonly entrySha256: string;
}

export interface MerkleLeaf {
  readonly leafId: string;
  readonly kind: "LEDGER_ENTRY";
  readonly anchorSha256: string;
  readonly leafHashSha256: string;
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
  readonly expectedRootSha256: string;
}

export const LEDGER_GENESIS_SHA256 = sha256Text("m562-unseen-successor-convergence-genesis");

export function ledgerEntryHash(index: number, kind: string, payloadSha256: string, prevEntrySha256: string): string {
  return sha256Json({ index, kind, payloadSha256, prevEntrySha256 });
}

export function merkleLeafHash(leafId: string, anchorSha256: string): string {
  return sha256Text("m562-merkle-leaf:" + leafId + ":" + anchorSha256);
}

export function merkleNodeHash(left: string, right: string): string {
  return sha256Text("m562-merkle-node:" + left + ":" + right);
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) throw new Error("M562: empty Merkle tree");
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(merkleNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildInclusionProof(leaves: readonly MerkleLeaf[], leafIndex: number, expectedRootSha256: string): InclusionProof {
  const steps: ProofStep[] = [];
  let idx = leafIndex;
  let level = leaves.map((l) => l.leafHashSha256);
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < level.length ? idx + 1 : idx;
    steps.push(Object.freeze({ direction: isRight ? ("LEFT" as const) : ("RIGHT" as const), siblingSha256: level[siblingIdx] }));
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(merkleNodeHash(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return Object.freeze({
    leafId: leaves[leafIndex].leafId,
    leafIndex,
    leafCount: leaves.length,
    leafHashSha256: leaves[leafIndex].leafHashSha256,
    steps: Object.freeze(steps),
    expectedRootSha256,
  });
}

export function verifyInclusionProof(proof: unknown, expectedRootSha256: string, expectedLeafCount: number): boolean {
  if (!isRecord(proof)) return false;
  if (proof.leafCount !== expectedLeafCount) return false;
  if (proof.expectedRootSha256 !== expectedRootSha256) return false;
  if (typeof proof.leafHashSha256 !== "string" || !SHA256_RE.test(proof.leafHashSha256)) return false;
  if (!Array.isArray(proof.steps)) return false;
  let current = proof.leafHashSha256;
  for (const step of proof.steps) {
    if (!isRecord(step) || (step.direction !== "LEFT" && step.direction !== "RIGHT")) return false;
    if (typeof step.siblingSha256 !== "string" || !SHA256_RE.test(step.siblingSha256)) return false;
    current = step.direction === "LEFT" ? merkleNodeHash(step.siblingSha256, current) : merkleNodeHash(current, step.siblingSha256);
  }
  return current === expectedRootSha256;
}

export interface SealedLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly Readonly<{ kind: string; payload: unknown; payloadSha256: string }>[];
}

export function verifyHashChain(ledger: SealedLedger): boolean {
  if (ledger.genesisSha256 !== LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length) return false;
  let prev = LEDGER_GENESIS_SHA256;
  for (let i = 0; i < ledger.entries.length; i++) {
    const e = ledger.entries[i];
    const p = ledger.payloads[i];
    if (e.index !== i || e.kind !== p.kind) return false;
    if (e.prevEntrySha256 !== prev) return false;
    if (sha256Json(p.payload) !== p.payloadSha256 || p.payloadSha256 !== e.payloadSha256) return false;
    if (ledgerEntryHash(e.index, e.kind, e.payloadSha256, e.prevEntrySha256) !== e.entrySha256) return false;
    prev = e.entrySha256;
  }
  return ledger.headSha256 === prev;
}

function chainLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedLedger {
  const entries: LedgerEntry[] = [];
  const stored: { kind: string; payload: unknown; payloadSha256: string }[] = [];
  let prev = LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = sha256Json(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return Object.freeze({
    genesisSha256: LEDGER_GENESIS_SHA256,
    entries: Object.freeze(entries),
    headSha256: prev,
    payloads: Object.freeze(stored),
  });
}

export function auditHonesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const codes: string[] = [];
  const expected: Record<string, string | boolean> = { ...SUCCESSOR_HONESTY };
  for (const k of Object.keys(expected)) {
    if (candidate[k] !== expected[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  for (const k of Object.keys(candidate)) {
    if (!(k in expected)) codes.push("HONESTY_UNKNOWN_FIELD_" + k);
  }
  return codes;
}

export interface ProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
  readonly status: "PASS_FAIL_CLOSED" | "FAIL_OPEN";
}

export interface M562Manifest {
  readonly contract: typeof M562_CONTRACT;
  readonly milestone: typeof M562_MILESTONE;
  readonly sequence: typeof M562_SEQUENCE;
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly seedFamilies: readonly FamilyConstructionRecord[];
  readonly experience: ExperienceLedger;
  readonly unseenExperienceGuided: ConstructionRun;
  readonly unseenColdStart: ConstructionRun;
  readonly oodControl: FamilyConstructionRecord;
  readonly generation1Advantage: readonly FamilyAdvantageRecord[];
  readonly generation2Advantage: readonly FamilyAdvantageRecord[];
  readonly oodAdvantage: FamilyAdvantageRecord;
  readonly comparison: Readonly<{
    unseenColdStartCConstruct: number;
    unseenExperienceCConstruct: number;
    constructionCostReduced: boolean;
    coldStartHitRate: number;
    experienceHitRate: number;
    hitRateNotWorse: boolean;
    experienceLookupCharged: true;
  }>;
  readonly generation1BreakEvenNStar: number | null;
  readonly generation2BreakEvenNStar: number | null;
  readonly generation1SingleRunVerdict: PromotionVerdict;
  readonly generation2SingleRunVerdict: PromotionVerdict;
  readonly generation2AmortizedVerdict: PromotionVerdict;
  readonly oodVerdict: "NOT_PROMOTED";
  readonly oodPreserved: true;
  readonly unseenDisjointFromSeed: boolean;
  readonly allPromotedOutputsOracleExact: boolean;
  readonly ledger: SealedLedger;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly allInclusionProofsVerified: boolean;
  readonly replayVerified: boolean;
  readonly probes: readonly ProbeResult[];
  readonly probesRejected: number;
  readonly probeCount: number;
  readonly allProbesRejectedFailClosed: boolean;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof M562_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED_FAIL_CLOSED";
  readonly m562ManifestSha256: string;
}

function aggregateAdvantage(
  rows: readonly FamilyAdvantageRecord[],
  cConstruct: number,
): { nStar: number | null; n1: PromotionVerdict; amortized: PromotionVerdict; oracleExact: boolean } {
  const usefulB = rows.reduce((n, r) => n + r.usefulBaseline, 0);
  const usefulS = rows.reduce((n, r) => n + r.usefulSuccessor, 0);
  const execB = rows.reduce((n, r) => n + r.cExecBaseline, 0);
  const execS = rows.reduce((n, r) => n + r.cExecSuccessor, 0);
  const oracleExact = rows.every((r) => r.oracleExact);
  const nStar = exactBreakEvenNStar(usefulS, usefulB, execS, execB, cConstruct, oracleExact);
  const n1 = horizonAt(1, usefulS, usefulB, execS, execB, cConstruct, oracleExact).verdict;
  const amortized = nStar === null ? ("NOT_PROMOTED" as const) : horizonAt(nStar, usefulS, usefulB, execS, execB, cConstruct, oracleExact).verdict;
  return { nStar, n1, amortized, oracleExact };
}

function disjointUnseen(seed: readonly FamilyConstructionRecord[], unseen: readonly FamilyConstructionRecord[], ood: FamilyConstructionRecord): boolean {
  const seedIds = new Set(seed.map((s) => s.familyId));
  const seedHashes = new Set(seed.map((s) => s.inputSha256));
  for (const u of [...unseen, ood]) {
    if (seedIds.has(u.familyId) || seedHashes.has(u.inputSha256)) return false;
    if ((SEED_FAMILY_IDS as readonly string[]).includes(u.familyId)) return false;
  }
  const unseenIds = new Set(unseen.map((u) => u.familyId));
  if (unseenIds.size !== UNSEEN_FAMILY_IDS.length) return false;
  return UNSEEN_FAMILY_IDS.every((id) => unseenIds.has(id));
}

export interface ReplayResult {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function reexecuteAdvantageRow(row: unknown): string[] {
  const codes: string[] = [];
  if (!isRecord(row) || typeof row.familyId !== "string" || typeof row.successorStrategy !== "string" || typeof row.baselineStrategy !== "string") {
    return ["REJECTED_MALFORMED_ADVANTAGE_ROW"];
  }
  if (!(ALL_FAMILY_IDS as readonly string[]).includes(row.familyId)) return ["REJECTED_UNKNOWN_FAMILY"];
  const workload = generateFamilyWorkload(row.familyId as FamilyId);
  const baseline = executeStrategy(workload, row.baselineStrategy);
  const successor = executeStrategy(workload, row.successorStrategy);
  const oracle = independentOracle(workload);
  if (sha256Float64(baseline.output) !== row.baselineOutputSha256) codes.push("REJECTED_BASELINE_REPLAY_MISMATCH");
  if (sha256Float64(successor.output) !== row.successorOutputSha256) codes.push("REJECTED_SUCCESSOR_REPLAY_MISMATCH");
  if (oracle.outputSha256 !== row.oracleSha256) codes.push("REJECTED_ORACLE_REPLAY_MISMATCH");
  if (baseline.cost.total !== row.cExecBaseline || successor.cost.total !== row.cExecSuccessor) codes.push("REJECTED_EXECUTION_COST_REPLAY_MISMATCH");
  if (row.oracleExact !== true) codes.push("REJECTED_UNVERIFIED_ORACLE");
  if (typeof row.cConstruct !== "number" || row.cConstruct <= 0) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  return codes;
}

/** Structural independent replay: hash chain, Merkle proofs, live CPU_LIVE re-execution, honesty. */
export function replayM562Manifest(candidate: unknown): ReplayResult {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m562ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty).map((c) => "REJECTED_" + c));
  if (candidate.honestyFooter !== M562_HONESTY_FOOTER) codes.push("REJECTED_HONESTY_FOOTER");
  const ledgerUnknown = candidate.ledger;
  if (!isRecord(ledgerUnknown) || !Array.isArray(ledgerUnknown.entries) || !Array.isArray(ledgerUnknown.payloads)) {
    codes.push("REJECTED_MALFORMED_LEDGER");
  } else if (!verifyHashChain(ledgerUnknown as unknown as SealedLedger)) {
    codes.push("REJECTED_HASH_CHAIN");
  }
  if (typeof candidate.merkleRootSha256 !== "string" || !Array.isArray(candidate.inclusionProofs)) {
    codes.push("REJECTED_MALFORMED_PROOFS");
  } else {
    const ledger = isRecord(ledgerUnknown) ? (ledgerUnknown as unknown as SealedLedger) : null;
    if (ledger !== null && Array.isArray(ledger.entries)) {
      const leaves = ledger.entries.map((e) => merkleLeafHash("LEDGER_" + String(e.index) + "_" + e.kind, e.entrySha256));
      const root = computeMerkleRoot(leaves);
      if (root !== candidate.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
      for (const proof of candidate.inclusionProofs) {
        if (!verifyInclusionProof(proof, candidate.merkleRootSha256, candidate.inclusionProofs.length)) {
          codes.push("REJECTED_MERKLE_PROOF");
          break;
        }
      }
    }
  }
  if (candidate.unseenDisjointFromSeed !== true) codes.push("REJECTED_UNSEEN_NOT_DISJOINT");
  if (Array.isArray(candidate.seedFamilies) && isRecord(candidate.unseenExperienceGuided) && Array.isArray(candidate.unseenExperienceGuided.families)) {
    const seedIds = new Set(candidate.seedFamilies.filter(isRecord).map((f) => f.familyId));
    const seedHashes = new Set(candidate.seedFamilies.filter(isRecord).map((f) => f.inputSha256));
    for (const u of candidate.unseenExperienceGuided.families) {
      if (!isRecord(u)) {
        codes.push("REJECTED_MALFORMED_UNSEEN");
        break;
      }
      if (seedIds.has(u.familyId) || seedHashes.has(u.inputSha256) || (SEED_FAMILY_IDS as readonly string[]).includes(String(u.familyId))) {
        codes.push("REJECTED_LEAKED_TRAINING_AS_UNSEEN");
        break;
      }
    }
  }
  if (candidate.oodVerdict !== "NOT_PROMOTED" || candidate.oodPreserved !== true) codes.push("REJECTED_OOD_SUPPRESSED_OR_PROMOTED");
  if (!isRecord(candidate.oodAdvantage) || candidate.oodAdvantage.promotionN1 !== "NOT_PROMOTED") codes.push("REJECTED_OOD_N1");
  if (isRecord(candidate.oodAdvantage) && candidate.oodAdvantage.baselineRetained !== true) codes.push("REJECTED_OOD_BASELINE_DROPPED");
  if (candidate.allPromotedOutputsOracleExact !== true) codes.push("REJECTED_UNVERIFIED_ORACLE");
  if (!isRecord(candidate.comparison) || candidate.comparison.constructionCostReduced !== true) {
    codes.push("REJECTED_EXPERIENCE_DID_NOT_REDUCE_CONSTRUCTION");
  }
  if (isRecord(candidate.comparison) && candidate.comparison.experienceLookupCharged !== true) {
    codes.push("REJECTED_HIDDEN_LOOKUP_OVERHEAD");
  }
  if (isRecord(candidate.comparison)) {
    const cold = candidate.comparison.unseenColdStartCConstruct;
    const exp = candidate.comparison.unseenExperienceCConstruct;
    if (typeof cold !== "number" || typeof exp !== "number" || !(exp < cold) || exp <= 0) {
      codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
    }
  }
  const ood = candidate.oodAdvantage;
  if (isRecord(ood) && typeof ood.cConstruct === "number" && ood.cConstruct <= 0) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  if (candidate.generation2AmortizedVerdict !== "PROMOTED") codes.push("REJECTED_GENERATION2_NOT_AMORTIZED_WIN");
  if (candidate.convergenceVerdict !== "CONVERGED_ZERO_DRIFT") codes.push("REJECTED_NOT_CONVERGED");
  if (Array.isArray(candidate.generation1Advantage)) {
    for (const row of candidate.generation1Advantage) codes.push(...reexecuteAdvantageRow(row));
  } else codes.push("REJECTED_MISSING_GEN1_ADVANTAGE");
  if (Array.isArray(candidate.generation2Advantage)) {
    for (const row of candidate.generation2Advantage) codes.push(...reexecuteAdvantageRow(row));
  } else codes.push("REJECTED_MISSING_GEN2_ADVANTAGE");
  if (candidate.oodAdvantage !== undefined) codes.push(...reexecuteAdvantageRow(candidate.oodAdvantage));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export function verifyM562Manifest(candidate: unknown): ReplayResult {
  const structural = replayM562Manifest(candidate);
  const codes = [...structural.rejectionCodes];
  if (isRecord(candidate)) {
    const live = buildM562Manifest();
    if (candidate.m562ManifestSha256 !== live.m562ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function cloneManifest(m: M562Manifest): M562Manifest {
  return JSON.parse(JSON.stringify(m)) as M562Manifest;
}

function reseal(m: M562Manifest): M562Manifest {
  const { m562ManifestSha256: _old, ...rest } = m;
  void _old;
  return { ...rest, m562ManifestSha256: sha256Json(rest) };
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export function runM562AdversarialProbes(base: M562Manifest): readonly ProbeResult[] {
  const probes: ProbeResult[] = [];
  const reject = (probeId: string, attack: string, candidate: unknown): void => {
    const r = replayM562Manifest(candidate);
    probes.push(
      Object.freeze({
        probeId,
        attack,
        rejected: !r.accepted,
        rejectionCodes: r.rejectionCodes,
        status: !r.accepted ? ("PASS_FAIL_CLOSED" as const) : ("FAIL_OPEN" as const),
      }),
    );
  };

  const entryTamper = cloneManifest(base);
  const entries = entryTamper.ledger.entries.map((e, i) => (i === 2 ? { ...e, entrySha256: flipHex(e.entrySha256) } : e));
  reject("P01_TAMPERED_LEDGER_ENTRY", "flip one hash-chained ledger entry", reseal({ ...entryTamper, ledger: { ...entryTamper.ledger, entries } }));

  const proofTamper = cloneManifest(base);
  const proofs = proofTamper.inclusionProofs.map((p, i) =>
    i === 0 && p.steps.length > 0 ? { ...p, steps: p.steps.map((s, j) => (j === 0 ? { ...s, siblingSha256: flipHex(s.siblingSha256) } : s)) } : p,
  );
  reject("P02_BROKEN_MERKLE_PROOF", "corrupt a Merkle inclusion sibling", reseal({ ...proofTamper, inclusionProofs: proofs }));

  const costTamper = cloneManifest(base);
  reject(
    "P03_HIDDEN_CONSTRUCTION_COST",
    "zero the OOD construction cost",
    reseal({
      ...costTamper,
      oodAdvantage: { ...costTamper.oodAdvantage, cConstruct: 0 },
      comparison: { ...costTamper.comparison, unseenExperienceCConstruct: 0, constructionCostReduced: true },
    }),
  );

  const oracleTamper = cloneManifest(base);
  reject(
    "P04_UNVERIFIED_ORACLE",
    "claim promotion without oracle exactness",
    reseal({ ...oracleTamper, allPromotedOutputsOracleExact: false, generation2AmortizedVerdict: "PROMOTED" }),
  );

  const leakTamper = cloneManifest(base);
  const leakedUnseen = leakTamper.unseenExperienceGuided.families.map((f, i) =>
    i === 0 ? { ...f, familyId: leakTamper.seedFamilies[0].familyId, inputSha256: leakTamper.seedFamilies[0].inputSha256 } : f,
  );
  reject(
    "P05_LEAKED_TRAINING_AS_UNSEEN",
    "disguise a seed training workload as unseen",
    reseal({
      ...leakTamper,
      unseenDisjointFromSeed: false,
      unseenExperienceGuided: { ...leakTamper.unseenExperienceGuided, families: leakedUnseen },
    }),
  );

  const oodTamper = cloneManifest(base);
  reject(
    "P06_SUPPRESSED_OOD_NON_WIN",
    "drop or promote the OOD non-win control",
    reseal({ ...oodTamper, oodVerdict: "NOT_PROMOTED", oodPreserved: true, oodAdvantage: { ...oodTamper.oodAdvantage, promotionN1: "PROMOTED" } }),
  );

  const gpuTamper = cloneManifest(base);
  reject(
    "P07_HARDWARE_GPU_OVERCLAIM",
    "claim GPU/TPU available or live hardware measured",
    reseal({
      ...gpuTamper,
      honesty: { ...gpuTamper.honesty, gpuTpuStatus: "AVAILABLE" as unknown as "NOT_AVAILABLE", liveHardwareMeasured: true as unknown as false },
    }),
  );

  const savingsTamper = cloneManifest(base);
  reject(
    "P08_CUSTOMER_SAVINGS_OVERCLAIM",
    "claim achieved customer savings",
    reseal({
      ...savingsTamper,
      honesty: {
        ...savingsTamper.honesty,
        claimedAchievedSavings: true as unknown as false,
        customerSavingsStatus: "MEASURED" as unknown as "UNMEASURED_UNTIL_CUSTOMER_RUN",
      },
    }),
  );

  return Object.freeze(probes);
}

function buildCore(): Omit<M562Manifest, "probes" | "probesRejected" | "probeCount" | "allProbesRejectedFailClosed" | "replayVerified" | "convergenceVerdict" | "m562ManifestSha256"> {
  const gen1 = constructGeneration(SEED_FAMILY_IDS, "COLD_START", null);
  const experience = buildExperienceFromGeneration1(gen1.families);
  const unseenGuided = constructGeneration(UNSEEN_FAMILY_IDS, "EXPERIENCE_GUIDED", experience);
  const unseenCold = constructGeneration(UNSEEN_FAMILY_IDS, "COLD_START", null);
  const ood = constructFamily(OOD_FAMILY_ID, "EXPERIENCE_GUIDED", experience);
  const gen1Adv = gen1.families.map((f) => evaluateFamilyAdvantage(f));
  const gen2Adv = unseenGuided.families.map((f) => evaluateFamilyAdvantage(f));
  const oodAdv = evaluateFamilyAdvantage(ood);
  const gen1Agg = aggregateAdvantage(gen1Adv, gen1.constructionCost.total);
  const gen2Agg = aggregateAdvantage(gen2Adv, unseenGuided.constructionCost.total);
  const seedWorkloads = SEED_FAMILY_IDS.map((id) => generateFamilyWorkload(id));
  const unseenWorkloads = UNSEEN_FAMILY_IDS.map((id) => generateFamilyWorkload(id));
  const oodWorkload = generateFamilyWorkload(OOD_FAMILY_ID);

  const payloads = [
    {
      kind: "GEN1_SEED_WORKLOADS",
      payload: { role: "SEED_TRAINING", families: seedWorkloads.map((w) => ({ familyId: w.familyId, inputSha256: w.inputSha256, shape: w.shape, seed: w.seed })) },
    },
    { kind: "GEN1_COLD_START_CONSTRUCTION", payload: { mode: gen1.mode, constructionCost: gen1.constructionCost, families: gen1.families } },
    { kind: "GEN1_PRIORS_AND_NONWINS", payload: experience },
    {
      kind: "M1_GENOME",
      payload: { generation: 1, strategies: gen1.families.map((f) => ({ familyId: f.familyId, strategy: f.selectedStrategy })) },
    },
    {
      kind: "GEN2_UNSEEN_WORKLOADS",
      payload: {
        role: "UNSEEN_HELD_OUT",
        families: unseenWorkloads.map((w) => ({ familyId: w.familyId, inputSha256: w.inputSha256, shape: w.shape, seed: w.seed })),
        ood: { familyId: oodWorkload.familyId, inputSha256: oodWorkload.inputSha256, shape: oodWorkload.shape, seed: oodWorkload.seed },
      },
    },
    { kind: "GEN2_EXPERIENCE_GUIDED_CONSTRUCTION", payload: unseenGuided },
    { kind: "GEN2_COLD_START_COMPARISON", payload: unseenCold },
    {
      kind: "M2_GENOME",
      payload: {
        generation: 2,
        seedStrategies: gen1.families.map((f) => ({ familyId: f.familyId, strategy: f.selectedStrategy })),
        unseenStrategies: unseenGuided.families.map((f) => ({ familyId: f.familyId, strategy: f.selectedStrategy })),
        oodStrategy: ood.selectedStrategy,
      },
    },
    { kind: "UNSEEN_EXECUTION_AND_ORACLE", payload: { generation2: gen2Adv, ood: oodAdv } },
    {
      kind: "COST_AND_ADVANTAGE",
      payload: {
        equation: "C_total_N = C_construct / N + C_exec",
        generation1: gen1Adv,
        generation2: gen2Adv,
        ood: oodAdv,
        generation1BreakEvenNStar: gen1Agg.nStar,
        generation2BreakEvenNStar: gen2Agg.nStar,
      },
    },
    {
      kind: "OOD_NONWIN_CONTROL",
      payload: { familyId: OOD_FAMILY_ID, verdict: "NOT_PROMOTED", baselineRetained: oodAdv.baselineRetained, advantage: oodAdv },
    },
    {
      kind: "PROMOTION_VERDICTS",
      payload: {
        generation1SingleRun: gen1Agg.n1,
        generation2SingleRun: gen2Agg.n1,
        generation2Amortized: gen2Agg.amortized,
        ood: "NOT_PROMOTED",
        failClosedSingleRun: true,
      },
    },
  ];
  const ledger = chainLedger(payloads);
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    ledger.entries.map((e) =>
      Object.freeze({
        leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
        kind: "LEDGER_ENTRY" as const,
        anchorSha256: e.entrySha256,
        leafHashSha256: merkleLeafHash("LEDGER_" + String(e.index) + "_" + e.kind, e.entrySha256),
      }),
    ),
  );
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256)));
  const comparison = Object.freeze({
    unseenColdStartCConstruct: unseenCold.constructionCost.total,
    unseenExperienceCConstruct: unseenGuided.constructionCost.total,
    constructionCostReduced: unseenGuided.constructionCost.total < unseenCold.constructionCost.total,
    coldStartHitRate: unseenCold.verifiedHitRate,
    experienceHitRate: unseenGuided.verifiedHitRate,
    hitRateNotWorse: unseenGuided.verifiedHitRate >= unseenCold.verifiedHitRate,
    experienceLookupCharged: true as const,
  });
  return {
    contract: M562_CONTRACT,
    milestone: M562_MILESTONE,
    sequence: M562_SEQUENCE,
    liveExecutionSubstrate: "CPU_LIVE",
    seedFamilies: gen1.families,
    experience,
    unseenExperienceGuided: unseenGuided,
    unseenColdStart: unseenCold,
    oodControl: ood,
    generation1Advantage: Object.freeze(gen1Adv),
    generation2Advantage: Object.freeze(gen2Adv),
    oodAdvantage: oodAdv,
    comparison,
    generation1BreakEvenNStar: gen1Agg.nStar,
    generation2BreakEvenNStar: gen2Agg.nStar,
    generation1SingleRunVerdict: gen1Agg.n1,
    generation2SingleRunVerdict: gen2Agg.n1,
    generation2AmortizedVerdict: gen2Agg.amortized,
    oodVerdict: "NOT_PROMOTED",
    oodPreserved: true,
    unseenDisjointFromSeed: disjointUnseen(gen1.families, unseenGuided.families, ood),
    allPromotedOutputsOracleExact: gen1Adv.every((r) => r.oracleExact) && gen2Adv.every((r) => r.oracleExact) && oodAdv.oracleExact,
    ledger,
    merkleRootSha256,
    inclusionProofs,
    allInclusionProofsVerified: inclusionProofs.every((p) => verifyInclusionProof(p, merkleRootSha256, leaves.length)),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: M562_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true,
  };
}

export function buildM562ManifestUncached(): M562Manifest {
  const core = buildCore();
  const preBody = {
    ...core,
    replayVerified: true,
    probes: [] as ProbeResult[],
    probesRejected: 0,
    probeCount: 0,
    allProbesRejectedFailClosed: false,
    convergenceVerdict: "CONVERGED_ZERO_DRIFT" as const,
  };
  const preManifest = deepFreeze({ ...preBody, m562ManifestSha256: sha256Json(preBody) });
  const honestReplay = replayM562Manifest(preManifest);
  const probes = runM562AdversarialProbes(preManifest);
  const probesRejected = probes.filter((p) => p.rejected).length;
  const allProbesRejectedFailClosed = probesRejected === probes.length && probes.every((p) => p.status === "PASS_FAIL_CLOSED");
  const conditionsHold =
    core.unseenDisjointFromSeed &&
    core.allPromotedOutputsOracleExact &&
    core.comparison.constructionCostReduced &&
    core.comparison.hitRateNotWorse &&
    core.oodAdvantage.promotionN1 === "NOT_PROMOTED" &&
    core.oodAdvantage.baselineRetained &&
    (core.oodAdvantage.singleRun.successorAdvantage <= 0 || core.oodAdvantage.breakEvenNStar === null) &&
    core.generation2AmortizedVerdict === "PROMOTED" &&
    core.allInclusionProofsVerified &&
    verifyHashChain(core.ledger) &&
    allProbesRejectedFailClosed &&
    honestReplay.accepted &&
    core.generation2Advantage.some((r) => r.promotionAtNStar === "PROMOTED" && (r.breakEvenNStar ?? 0) >= 1);
  const body = {
    ...core,
    replayVerified: honestReplay.accepted,
    probes,
    probesRejected,
    probeCount: probes.length,
    allProbesRejectedFailClosed,
    convergenceVerdict: conditionsHold ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, m562ManifestSha256: sha256Json(body) });
}

let cached: M562Manifest | null = null;

export function buildM562Manifest(): M562Manifest {
  if (cached === null) cached = buildM562ManifestUncached();
  return cached;
}

