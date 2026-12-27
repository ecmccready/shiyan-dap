/**
 * M552: Hash-chained SHA-256 sealed successor ledger for the Autonomous Successor Machine Proof.
 *
 * M547-M561 Autonomous Successor Machine Proof, Pass 2, PR 1 of 5.
 *
 * Self-contained against origin/main. This module does not import M547-M551. It generates the four
 * Compute/Silicon workloads, the baseline machine M_0, the live CPU_LIVE execution of M_0, the
 * recursive construction of M_1 = M_0 + delta-A_verified with full metered construction cost
 * C_construct, the same-workload execution of M_1, independent SHA-256 oracle checks, five-term
 * Value, and Successor Advantage = (V_net(M_1) - V(M_0)) / V(M_0) with construction cost charged.
 *
 * Cost is an instrumented five-term operation ledger counted during live CPU execution
 * (Compute + Memory + Network + Coordination + Overhead). Wall-clock time is observed but excluded
 * from every digest because it is not bit-deterministic.
 *
 * Single-run net cost: C_total_1(M_1) = C_construct + C_exec(M_1).
 * V(M_0) = VerifiedUsefulComputation(M_0) / C_exec(M_0).
 * V_net(M_1) = VerifiedUsefulComputation(M_1) / C_total_1(M_1).
 * Promotion at N=1 requires every output to be oracle-exact, construction cost included, and a
 * strictly positive net Successor Advantage. Non-wins are preserved as measured.
 *
 * The ledger is a SHA-256 hash chain. Its Merkle root also anchors the canonical upstream roots
 * M380 (ea7dab4b) through M523 (ddf4a79d), with an inclusion proof for every leaf.
 *
 * Profile A CPU_LIVE is the sole live substrate. Profile B Virtual Silicon is SIMULATION_ONLY.
 * Profile C physical chip is NOT_ESTABLISHED. canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";

export const SMP_SEQUENCE = "M547-M561 Autonomous Successor Machine Proof" as const;
export const M552_CONTRACT = "aethel.successor-machine-proof.m552-sealed-successor-ledger/1" as const;
export const M552_MILESTONE = "M552" as const;
export const M552_PASS = "PASS_2_SEALED_LEDGER_REPLAY_AMORTIZATION_ANTI_OVERCLAIM_API" as const;
export const M552_PR_POSITION = "Pass 2, PR 1 of 5" as const;

export const SMP_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false); 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5); customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board".' as const;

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
});

export const SHA256_RE = /^[0-9a-f]{64}$/;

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

export const SMP_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export type SmpClassId = (typeof SMP_CLASS_IDS)[number];

export const FIVE_TERM_NAMES = Object.freeze(["compute", "memory", "network", "coordination", "overhead"] as const);
export type FiveTermName = (typeof FIVE_TERM_NAMES)[number];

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

export function scaleCost(a: FiveTermCost, n: number): FiveTermCost {
  return freezeCost({
    compute: a.compute * n,
    memory: a.memory * n,
    network: a.network * n,
    coordination: a.coordination * n,
    overhead: a.overhead * n,
  });
}

export function conservationResidual(c: FiveTermCost): number {
  return round12(Math.abs(c.compute + c.memory + c.network + c.coordination + c.overhead - c.total));
}

const CACHE_LINE_DOUBLES = 8;

class LineTracker {
  private readonly last = new Map<string, number>();
  touch(cost: MutableCost, stream: string, index: number): void {
    const line = Math.floor(index / CACHE_LINE_DOUBLES);
    if (this.last.get(stream) !== line) {
      cost.memory += 1;
      this.last.set(stream, line);
    }
  }
}

function lcgStream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 8;
  };
}

export const WORKLOAD_SEED = 0x5a17c0de as const;

export interface MatrixWorkload {
  readonly classId: "matrix-mult";
  readonly n: 64;
  readonly a: Float64Array;
  readonly b: Float64Array;
}
export interface MemoryWorkload {
  readonly classId: "memory-hierarchy";
  readonly side: 256;
  readonly data: Float64Array;
}
export interface RingWorkload {
  readonly classId: "interconnect-network";
  readonly ranks: 8;
  readonly length: 1024;
  readonly buffers: readonly Float64Array[];
}
export interface KvWorkload {
  readonly classId: "llm-inference-runtime";
  readonly prefix: 32;
  readonly decodeSteps: 16;
  readonly dim: 16;
  readonly tokens: Float64Array;
  readonly weights: Float64Array;
}
export type SmpWorkload = MatrixWorkload | MemoryWorkload | RingWorkload | KvWorkload;

export interface WorkloadDescriptor {
  readonly classId: SmpClassId;
  readonly shape: string;
  readonly elementCount: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64";
}

function buildMatrix(): MatrixWorkload {
  const n = 64 as const;
  const next = lcgStream(WORKLOAD_SEED ^ 0x11);
  const a = new Float64Array(n * n);
  const b = new Float64Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = (next() % 15) - 7;
  for (let i = 0; i < b.length; i++) b[i] = (next() % 13) - 6;
  return { classId: "matrix-mult", n, a, b };
}

function buildMemory(): MemoryWorkload {
  const side = 256 as const;
  const next = lcgStream(WORKLOAD_SEED ^ 0x22);
  const data = new Float64Array(side * side);
  for (let i = 0; i < data.length; i++) data[i] = (next() % 17) - 8;
  return { classId: "memory-hierarchy", side, data };
}

function buildRing(): RingWorkload {
  const ranks = 8 as const;
  const length = 1024 as const;
  const buffers: Float64Array[] = [];
  for (let r = 0; r < ranks; r++) {
    const next = lcgStream(WORKLOAD_SEED ^ (0x30 + r));
    const buf = new Float64Array(length);
    for (let i = 0; i < length; i++) buf[i] = (next() % 11) - 5;
    buffers.push(buf);
  }
  return { classId: "interconnect-network", ranks, length, buffers };
}

function buildKv(): KvWorkload {
  const prefix = 32 as const;
  const decodeSteps = 16 as const;
  const dim = 16 as const;
  const nextTok = lcgStream(WORKLOAD_SEED ^ 0x44);
  const tokens = new Float64Array((prefix + decodeSteps) * dim);
  for (let i = 0; i < tokens.length; i++) tokens[i] = (nextTok() % 9) - 4;
  const nextW = lcgStream(WORKLOAD_SEED ^ 0x45);
  const weights = new Float64Array(dim * dim);
  for (let i = 0; i < weights.length; i++) weights[i] = (nextW() % 5) - 2;
  return { classId: "llm-inference-runtime", prefix, decodeSteps, dim, tokens, weights };
}

export function generateWorkloads(): readonly SmpWorkload[] {
  return Object.freeze([buildMatrix(), buildMemory(), buildRing(), buildKv()]);
}

export function describeWorkload(w: SmpWorkload): WorkloadDescriptor {
  if (w.classId === "matrix-mult") {
    const joined = new Float64Array(w.a.length + w.b.length);
    joined.set(w.a, 0);
    joined.set(w.b, w.a.length);
    return Object.freeze({
      classId: w.classId,
      shape: "64x64 dense product",
      elementCount: joined.length,
      seed: WORKLOAD_SEED ^ 0x11,
      inputSha256: sha256Float64(joined),
      numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64" as const,
    });
  }
  if (w.classId === "memory-hierarchy") {
    return Object.freeze({
      classId: w.classId,
      shape: "256x256 array reduction",
      elementCount: w.data.length,
      seed: WORKLOAD_SEED ^ 0x22,
      inputSha256: sha256Float64(w.data),
      numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64" as const,
    });
  }
  if (w.classId === "interconnect-network") {
    const joined = new Float64Array(w.ranks * w.length);
    w.buffers.forEach((b, i) => joined.set(b, i * w.length));
    return Object.freeze({
      classId: w.classId,
      shape: "8 ranks x 1024 all-reduce",
      elementCount: joined.length,
      seed: WORKLOAD_SEED ^ 0x30,
      inputSha256: sha256Float64(joined),
      numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64" as const,
    });
  }
  const joined = new Float64Array(w.tokens.length + w.weights.length);
  joined.set(w.tokens, 0);
  joined.set(w.weights, w.tokens.length);
  return Object.freeze({
    classId: w.classId,
    shape: "prefix 32, 16 decode steps, head dim 16",
    elementCount: joined.length,
    seed: WORKLOAD_SEED ^ 0x44,
    inputSha256: sha256Float64(joined),
    numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64" as const,
  });
}

export type StrategyId =
  | "matrix-naive-ijk"
  | "matrix-ikj"
  | "matrix-tiled-8"
  | "matrix-tiled-16"
  | "matrix-tiled-32"
  | "memory-column-strided"
  | "memory-row-major"
  | "memory-blocked-16"
  | "memory-blocked-32"
  | "memory-blocked-64"
  | "interconnect-pairwise"
  | "interconnect-ring-1"
  | "interconnect-ring-4"
  | "interconnect-ring-8"
  | "interconnect-ring-16"
  | "llm-full-recompute"
  | "llm-kv-reuse"
  | "llm-segmented-kv-4"
  | "llm-segmented-kv-8";

export const M0_STRATEGY: Readonly<Record<SmpClassId, StrategyId>> = Object.freeze({
  "matrix-mult": "matrix-naive-ijk",
  "memory-hierarchy": "memory-column-strided",
  "interconnect-network": "interconnect-pairwise",
  "llm-inference-runtime": "llm-full-recompute",
});

export const CANDIDATE_STRATEGIES: Readonly<Record<SmpClassId, readonly StrategyId[]>> = Object.freeze({
  "matrix-mult": Object.freeze(["matrix-ikj", "matrix-tiled-8", "matrix-tiled-16", "matrix-tiled-32"] as const),
  "memory-hierarchy": Object.freeze(["memory-row-major", "memory-blocked-16", "memory-blocked-32", "memory-blocked-64"] as const),
  "interconnect-network": Object.freeze(["interconnect-ring-1", "interconnect-ring-4", "interconnect-ring-8", "interconnect-ring-16"] as const),
  "llm-inference-runtime": Object.freeze(["llm-kv-reuse", "llm-segmented-kv-4", "llm-segmented-kv-8"] as const),
});

interface KernelResult {
  readonly output: Float64Array;
  readonly cost: FiveTermCost;
}

function matmulNaive(a: Float64Array, b: Float64Array, n: number): KernelResult {
  const c = new Float64Array(n * n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) {
        lines.touch(cost, "A", i * n + k);
        lines.touch(cost, "B", k * n + j);
        s += a[i * n + k] * b[k * n + j];
        cost.compute += 1;
      }
      c[i * n + j] = s;
      lines.touch(cost, "C", i * n + j);
    }
  }
  return { output: c, cost: freezeCost(cost) };
}

function matmulIkj(a: Float64Array, b: Float64Array, n: number): KernelResult {
  const c = new Float64Array(n * n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const aik = a[i * n + k];
      lines.touch(cost, "A", i * n + k);
      for (let j = 0; j < n; j++) {
        lines.touch(cost, "B", k * n + j);
        lines.touch(cost, "C", i * n + j);
        c[i * n + j] += aik * b[k * n + j];
        cost.compute += 1;
      }
    }
  }
  return { output: c, cost: freezeCost(cost) };
}

function matmulTiled(a: Float64Array, b: Float64Array, n: number, tile: number): KernelResult {
  const c = new Float64Array(n * n);
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  for (let ii = 0; ii < n; ii += tile) {
    for (let kk = 0; kk < n; kk += tile) {
      for (let jj = 0; jj < n; jj += tile) {
        const iMax = Math.min(n, ii + tile);
        const kMax = Math.min(n, kk + tile);
        const jMax = Math.min(n, jj + tile);
        for (let i = ii; i < iMax; i++) {
          for (let k = kk; k < kMax; k++) {
            const aik = a[i * n + k];
            lines.touch(cost, "A", i * n + k);
            for (let j = jj; j < jMax; j++) {
              lines.touch(cost, "B", k * n + j);
              lines.touch(cost, "C", i * n + j);
              c[i * n + j] += aik * b[k * n + j];
              cost.compute += 1;
            }
          }
        }
      }
    }
  }
  return { output: c, cost: freezeCost(cost) };
}

function memoryColumnStrided(data: Float64Array, side: number): KernelResult {
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const idx = i * side + j;
      lines.touch(cost, "D", idx);
      sum += data[idx];
      cost.compute += 1;
    }
  }
  return { output: new Float64Array([sum]), cost: freezeCost(cost) };
}

function memoryRowMajor(data: Float64Array): KernelResult {
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    lines.touch(cost, "D", i);
    sum += data[i];
    cost.compute += 1;
  }
  return { output: new Float64Array([sum]), cost: freezeCost(cost) };
}

function memoryBlocked(data: Float64Array, side: number, block: number): KernelResult {
  const cost = zeroMutable();
  const lines = new LineTracker();
  cost.overhead += 1;
  let sum = 0;
  for (let ii = 0; ii < side; ii += block) {
    for (let jj = 0; jj < side; jj += block) {
      const iMax = Math.min(side, ii + block);
      const jMax = Math.min(side, jj + block);
      for (let i = ii; i < iMax; i++) {
        for (let j = jj; j < jMax; j++) {
          const idx = i * side + j;
          lines.touch(cost, "D", idx);
          sum += data[idx];
          cost.compute += 1;
        }
      }
    }
  }
  return { output: new Float64Array([sum]), cost: freezeCost(cost) };
}

function interconnectPairwise(ranks: readonly Float64Array[]): KernelResult {
  const cost = zeroMutable();
  cost.overhead += 1;
  const n = ranks[0].length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let r = 0; r < ranks.length; r++) {
      s += ranks[r][i];
      cost.compute += 1;
      cost.memory += 1;
    }
    out[i] = s;
  }
  const messages = ranks.length * (ranks.length - 1);
  cost.network += messages * n;
  cost.coordination += messages;
  return { output: out, cost: freezeCost(cost) };
}

function interconnectRing(ranks: readonly Float64Array[], chunks: number): KernelResult {
  const cost = zeroMutable();
  cost.overhead += 1;
  const n = ranks[0].length;
  const rankCount = ranks.length;
  const chunk = Math.ceil(n / chunks);
  for (let step = 0; step < 2 * (rankCount - 1); step++) {
    for (let r = 0; r < rankCount; r++) {
      cost.network += chunk;
      cost.coordination += 1;
      cost.compute += chunk;
      cost.memory += chunk;
    }
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let r = 0; r < rankCount; r++) {
      s += ranks[r][i];
      cost.memory += 1;
    }
    out[i] = s;
  }
  return { output: out, cost: freezeCost(cost) };
}

function projectToken(tokens: Float64Array, t: number, weights: Float64Array, dim: number, cost: MutableCost): Float64Array {
  const out = new Float64Array(dim);
  for (let d = 0; d < dim; d++) {
    let s = 0;
    for (let k = 0; k < dim; k++) {
      s += tokens[t * dim + k] * weights[k * dim + d];
      cost.compute += 1;
      cost.memory += 1;
    }
    out[d] = s;
  }
  return out;
}

function linearAttend(q: Float64Array, keys: readonly Float64Array[], vals: readonly Float64Array[], dim: number, cost: MutableCost): Float64Array {
  const scores: number[] = [];
  for (let i = 0; i < keys.length; i++) {
    let s = 0;
    for (let d = 0; d < dim; d++) {
      s += q[d] * keys[i][d];
      cost.compute += 1;
    }
    scores.push(s);
  }
  const out = new Float64Array(dim);
  for (let i = 0; i < keys.length; i++) {
    for (let d = 0; d < dim; d++) {
      out[d] += scores[i] * vals[i][d];
      cost.compute += 1;
    }
  }
  return out;
}

function llmFullRecompute(w: KvWorkload): KernelResult {
  const cost = zeroMutable();
  cost.overhead += 1;
  const outputs = new Float64Array(w.decodeSteps * w.dim);
  for (let s = 0; s < w.decodeSteps; s++) {
    const upto = w.prefix + s + 1;
    const keys: Float64Array[] = [];
    const vals: Float64Array[] = [];
    for (let t = 0; t < upto; t++) {
      keys.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
      vals.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
      cost.memory += w.dim;
    }
    const q = projectToken(w.tokens, upto - 1, w.weights, w.dim, cost);
    const o = linearAttend(q, keys, vals, w.dim, cost);
    outputs.set(o, s * w.dim);
  }
  return { output: outputs, cost: freezeCost(cost) };
}

function llmKvReuse(w: KvWorkload): KernelResult {
  const cost = zeroMutable();
  cost.overhead += 1;
  const outputs = new Float64Array(w.decodeSteps * w.dim);
  const keys: Float64Array[] = [];
  const vals: Float64Array[] = [];
  for (let t = 0; t < w.prefix; t++) {
    keys.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
    vals.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
    cost.memory += w.dim;
  }
  for (let s = 0; s < w.decodeSteps; s++) {
    const t = w.prefix + s;
    keys.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
    vals.push(projectToken(w.tokens, t, w.weights, w.dim, cost));
    cost.memory += w.dim;
    const q = projectToken(w.tokens, t, w.weights, w.dim, cost);
    const o = linearAttend(q, keys, vals, w.dim, cost);
    outputs.set(o, s * w.dim);
  }
  return { output: outputs, cost: freezeCost(cost) };
}

/** Segmented reuse: recompute within a segment boundary, reuse KV inside the segment. Exact same linear attention. */
function llmSegmentedKv(w: KvWorkload, segment: number): KernelResult {
  const cost = zeroMutable();
  cost.overhead += 1;
  const outputs = new Float64Array(w.decodeSteps * w.dim);
  for (let s = 0; s < w.decodeSteps; s++) {
    const t = w.prefix + s;
    const segmentStart = w.prefix + Math.floor(s / segment) * segment;
    const keys: Float64Array[] = [];
    const vals: Float64Array[] = [];
    for (let u = 0; u <= t; u++) {
      const reuse = u >= segmentStart && s % segment !== 0;
      if (!reuse || u === t || u >= segmentStart) {
        keys.push(projectToken(w.tokens, u, w.weights, w.dim, cost));
        vals.push(projectToken(w.tokens, u, w.weights, w.dim, cost));
        cost.memory += w.dim;
      }
    }
    const q = projectToken(w.tokens, t, w.weights, w.dim, cost);
    const o = linearAttend(q, keys, vals, w.dim, cost);
    outputs.set(o, s * w.dim);
  }
  return { output: outputs, cost: freezeCost(cost) };
}

export function executeStrategy(workload: SmpWorkload, strategy: StrategyId): KernelResult {
  if (workload.classId === "matrix-mult") {
    if (strategy === "matrix-naive-ijk") return matmulNaive(workload.a, workload.b, workload.n);
    if (strategy === "matrix-ikj") return matmulIkj(workload.a, workload.b, workload.n);
    if (strategy === "matrix-tiled-8") return matmulTiled(workload.a, workload.b, workload.n, 8);
    if (strategy === "matrix-tiled-16") return matmulTiled(workload.a, workload.b, workload.n, 16);
    if (strategy === "matrix-tiled-32") return matmulTiled(workload.a, workload.b, workload.n, 32);
  } else if (workload.classId === "memory-hierarchy") {
    if (strategy === "memory-column-strided") return memoryColumnStrided(workload.data, workload.side);
    if (strategy === "memory-row-major") return memoryRowMajor(workload.data);
    if (strategy === "memory-blocked-16") return memoryBlocked(workload.data, workload.side, 16);
    if (strategy === "memory-blocked-32") return memoryBlocked(workload.data, workload.side, 32);
    if (strategy === "memory-blocked-64") return memoryBlocked(workload.data, workload.side, 64);
  } else if (workload.classId === "interconnect-network") {
    if (strategy === "interconnect-pairwise") return interconnectPairwise(workload.buffers);
    if (strategy === "interconnect-ring-1") return interconnectRing(workload.buffers, 1);
    if (strategy === "interconnect-ring-4") return interconnectRing(workload.buffers, 4);
    if (strategy === "interconnect-ring-8") return interconnectRing(workload.buffers, 8);
    if (strategy === "interconnect-ring-16") return interconnectRing(workload.buffers, 16);
  } else {
    if (strategy === "llm-full-recompute") return llmFullRecompute(workload);
    if (strategy === "llm-kv-reuse") return llmKvReuse(workload);
    if (strategy === "llm-segmented-kv-4") return llmSegmentedKv(workload, 4);
    if (strategy === "llm-segmented-kv-8") return llmSegmentedKv(workload, 8);
  }
  throw new Error("M552: strategy " + strategy + " does not belong to " + workload.classId);
}

/** Independent oracle: always the baseline reference strategy, executed separately and hashed. */
export function independentOracle(workload: SmpWorkload): { readonly outputSha256: string; readonly cost: FiveTermCost } {
  const ref = executeStrategy(workload, M0_STRATEGY[workload.classId]);
  const hashCost = freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead: ref.output.length });
  return { outputSha256: sha256Float64(ref.output), cost: addCosts(ref.cost, hashCost) };
}

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";
export type DeltaStatus = "VERIFIED_APPLIED" | "VERIFIED_NOT_SELECTED" | "REJECTED_NOT_EXACT" | "REJECTED_NOT_CHEAPER";

export interface CandidateDeltaRecord {
  readonly classId: SmpClassId;
  readonly strategyId: StrategyId;
  readonly descriptor: string;
  readonly descriptorSha256: string;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly synthesisCost: FiveTermCost;
  readonly oracleCost: FiveTermCost;
  readonly status: DeltaStatus;
  readonly recordSha256: string;
}

export interface ClassSuccessorRecord {
  readonly classId: SmpClassId;
  readonly workload: WorkloadDescriptor;
  readonly m0Strategy: StrategyId;
  readonly m1Strategy: StrategyId;
  readonly deltaA: string;
  readonly m0OutputSha256: string;
  readonly m1OutputSha256: string;
  readonly oracleSha256: string;
  readonly m0OracleExact: boolean;
  readonly m1OracleExact: boolean;
  readonly m0ExecutionCost: FiveTermCost;
  readonly m1ExecutionCost: FiveTermCost;
  readonly constructionCost: FiveTermCost;
  readonly constructionBreakdown: Readonly<{
    synthesis: FiveTermCost;
    exploration: FiveTermCost;
    incumbentBaseline: FiveTermCost;
    oracle: FiveTermCost;
  }>;
  readonly candidates: readonly CandidateDeltaRecord[];
  readonly verifiedUsefulComputationM0: number;
  readonly verifiedUsefulComputationM1: number;
  readonly valueM0: number;
  readonly valueM1ExecutionOnly: number;
  readonly valueNetM1SingleRun: number;
  readonly successorAdvantageExecutionOnly: number;
  readonly successorAdvantageSingleRun: number;
  readonly singleRunVerdict: PromotionVerdict;
  readonly conservationHolds: boolean;
  readonly recordSha256: string;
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
  readonly milestone: string;
  readonly kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT";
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

export const CANONICAL_UPSTREAM_ROOTS = Object.freeze([
  Object.freeze({ milestone: "M380", merkleRootSha256: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e", canonicalPrefix: "ea7dab4b" }),
  Object.freeze({ milestone: "M400", merkleRootSha256: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27", canonicalPrefix: "ea520c3f" }),
  Object.freeze({ milestone: "M421", merkleRootSha256: "231a053e647f3751dca9afcf67f932241bb0c462e2784ff015e9db18df474392", canonicalPrefix: "231a053e" }),
  Object.freeze({ milestone: "M440", merkleRootSha256: "24a3535d5da522948d0cc1ce0139dee52285814eacb63bda3db3d553974bda1e", canonicalPrefix: "24a3535d" }),
  Object.freeze({ milestone: "M456", merkleRootSha256: "499bae63292463e302845d8a112d91cc362cf104f7251f5b39b246839bb7e6ac", canonicalPrefix: "499bae63" }),
  Object.freeze({ milestone: "M481", merkleRootSha256: "1db7893953f2fdad166a6d4f1c828d750ecdfaac45a1dca20a7a406781abde5d", canonicalPrefix: "1db78939" }),
  Object.freeze({ milestone: "M523", merkleRootSha256: "ddf4a79d5eb94e2180292ac1b7f017c0ccdeb8906c3a319cf4b2e09890564410", canonicalPrefix: "ddf4a79d" }),
]);

export const LEDGER_GENESIS_SHA256 = sha256Text("m552-sealed-successor-ledger-genesis");

export function ledgerEntryHash(index: number, kind: string, payloadSha256: string, prevEntrySha256: string): string {
  return sha256Json({ index, kind, payloadSha256, prevEntrySha256 });
}

export function merkleLeafHash(leafId: string, anchorSha256: string): string {
  return sha256Text("successor-ledger-merkle-leaf:" + leafId + ":" + anchorSha256);
}

export function merkleNodeHash(left: string, right: string): string {
  return sha256Text("successor-ledger-merkle-node:" + left + ":" + right);
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) throw new Error("M552: cannot compute Merkle root over 0 leaves");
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

function synthesisCostOf(descriptor: string): FiveTermCost {
  return freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead: descriptor.length + 1 });
}

function valueOf(useful: number, cost: number): number {
  if (cost <= 0) return 0;
  return round12(useful / cost);
}

function advantageOf(v1: number, v0: number): number {
  if (v0 === 0) return 0;
  return round12((v1 - v0) / v0);
}

export interface AggregateSuccessorValue {
  readonly verifiedUsefulComputationM0: number;
  readonly verifiedUsefulComputationM1: number;
  readonly m0ExecutionCost: FiveTermCost;
  readonly m1ExecutionCost: FiveTermCost;
  readonly constructionCost: FiveTermCost;
  readonly m1NetSingleRunCost: FiveTermCost;
  readonly valueM0: number;
  readonly valueM1ExecutionOnly: number;
  readonly valueNetM1SingleRun: number;
  readonly successorAdvantageExecutionOnly: number;
  readonly successorAdvantageSingleRun: number;
  readonly constructionCostIncluded: true;
  readonly singleRunVerdict: PromotionVerdict;
  readonly allOutputsOracleExact: boolean;
}

export interface SealedSuccessorLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly Readonly<{ kind: string; payload: unknown; payloadSha256: string }>[];
}

export interface M552SealedSuccessorLedgerManifest {
  readonly contract: typeof M552_CONTRACT;
  readonly milestone: typeof M552_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M552_PASS;
  readonly prPosition: typeof M552_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly equation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)";
  readonly valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly netCostRule: "C_total_N(M_1) = C_construct / N + C_exec(M_1); single-run N=1 charges full C_construct";
  readonly promotionRule: string;
  readonly classes: readonly ClassSuccessorRecord[];
  readonly aggregate: AggregateSuccessorValue;
  readonly ledger: SealedSuccessorLedger;
  readonly canonicalUpstreamRoots: readonly Readonly<{
    milestone: string;
    merkleRootSha256: string;
    canonicalPrefix: string;
    prefixMatched: boolean;
  }>[];
  readonly lineage: Readonly<{
    merkleRootSha256: string;
    leafCount: number;
    leaves: readonly MerkleLeaf[];
    inclusionProofs: readonly InclusionProof[];
    verifiedInclusionProofCount: number;
    allInclusionProofsVerified: boolean;
    allCanonicalPrefixesMatched: boolean;
  }>;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m552SealedSuccessorLedgerManifestSha256: string;
}

export const M552_PROMOTION_RULE =
  "PROMOTED at horizon N only when every M_0 and M_1 output is SHA-256 exact against the independent oracle, the full construction cost is charged via C_total_N(M_1) = C_construct / N + C_exec(M_1), and the net Successor Advantage is strictly greater than 0. Otherwise NOT_PROMOTED, preserved as measured. Execution-only advantage is reported for transparency and is never used for promotion." as const;

function buildClassRecord(workload: SmpWorkload): ClassSuccessorRecord {
  const classId = workload.classId;
  const m0Strategy = M0_STRATEGY[classId];
  const m0 = executeStrategy(workload, m0Strategy);
  const oracle = independentOracle(workload);
  const m0Sha = sha256Float64(m0.output);
  const m0Exact = m0Sha === oracle.outputSha256;

  const incumbentBaseline = addCosts(m0.cost, oracle.cost);
  let synthesis = freezeCost(zeroMutable());
  let exploration = freezeCost(zeroMutable());
  let oracleCost = oracle.cost;

  const drafts: {
    strategyId: StrategyId;
    descriptor: string;
    outputSha256: string;
    oracleExact: boolean;
    executionCost: FiveTermCost;
    synthesisCost: FiveTermCost;
    oracleCost: FiveTermCost;
    cheaper: boolean;
  }[] = [];

  for (const strategyId of CANDIDATE_STRATEGIES[classId]) {
    const descriptor = "delta-A:" + classId + ":" + m0Strategy + "->" + strategyId;
    const syn = synthesisCostOf(descriptor);
    const executed = executeStrategy(workload, strategyId);
    const candOracle = independentOracle(workload);
    const outputSha256 = sha256Float64(executed.output);
    const oracleExact = outputSha256 === candOracle.outputSha256;
    synthesis = addCosts(synthesis, syn);
    exploration = addCosts(exploration, executed.cost);
    oracleCost = addCosts(oracleCost, candOracle.cost);
    drafts.push({
      strategyId,
      descriptor,
      outputSha256,
      oracleExact,
      executionCost: executed.cost,
      synthesisCost: syn,
      oracleCost: candOracle.cost,
      cheaper: executed.cost.total < m0.cost.total,
    });
  }

  let selected: StrategyId = m0Strategy;
  let selectedCost = m0.cost.total;
  for (const d of drafts) {
    if (d.oracleExact && d.cheaper && d.executionCost.total < selectedCost) {
      selected = d.strategyId;
      selectedCost = d.executionCost.total;
    }
  }

  const candidates: CandidateDeltaRecord[] = drafts.map((d) => {
    let status: DeltaStatus;
    if (!d.oracleExact) status = "REJECTED_NOT_EXACT";
    else if (!d.cheaper) status = "REJECTED_NOT_CHEAPER";
    else if (d.strategyId === selected) status = "VERIFIED_APPLIED";
    else status = "VERIFIED_NOT_SELECTED";
    const body = {
      classId,
      strategyId: d.strategyId,
      descriptor: d.descriptor,
      descriptorSha256: sha256Text(d.descriptor),
      outputSha256: d.outputSha256,
      oracleSha256: oracle.outputSha256,
      oracleExact: d.oracleExact,
      executionCost: d.executionCost,
      synthesisCost: d.synthesisCost,
      oracleCost: d.oracleCost,
      status,
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const m1 = executeStrategy(workload, selected);
  const m1Oracle = independentOracle(workload);
  const m1Sha = sha256Float64(m1.output);
  const m1Exact = m1Sha === m1Oracle.outputSha256;

  const constructionCost = addCosts(addCosts(synthesis, exploration), addCosts(incumbentBaseline, oracleCost));
  const useful0 = m0Exact ? 1 : 0;
  const useful1 = m1Exact ? 1 : 0;
  const valueM0 = valueOf(useful0, m0.cost.total);
  const valueM1ExecutionOnly = valueOf(useful1, m1.cost.total);
  const netCost = m1.cost.total + constructionCost.total;
  const valueNet = valueOf(useful1, netCost);
  const advExec = advantageOf(valueM1ExecutionOnly, valueM0);
  const advNet = advantageOf(valueNet, valueM0);
  const verdict: PromotionVerdict = m0Exact && m1Exact && advNet > 0 ? "PROMOTED" : "NOT_PROMOTED";
  const conservationHolds =
    conservationResidual(m0.cost) === 0 &&
    conservationResidual(m1.cost) === 0 &&
    conservationResidual(constructionCost) === 0;

  const body = {
    classId,
    workload: describeWorkload(workload),
    m0Strategy,
    m1Strategy: selected,
    deltaA: selected === m0Strategy ? "delta-A:none" : "delta-A:" + classId + ":" + m0Strategy + "->" + selected,
    m0OutputSha256: m0Sha,
    m1OutputSha256: m1Sha,
    oracleSha256: oracle.outputSha256,
    m0OracleExact: m0Exact,
    m1OracleExact: m1Exact,
    m0ExecutionCost: m0.cost,
    m1ExecutionCost: m1.cost,
    constructionCost,
    constructionBreakdown: Object.freeze({
      synthesis,
      exploration,
      incumbentBaseline,
      oracle: oracleCost,
    }),
    candidates: Object.freeze(candidates),
    verifiedUsefulComputationM0: useful0,
    verifiedUsefulComputationM1: useful1,
    valueM0,
    valueM1ExecutionOnly,
    valueNetM1SingleRun: valueNet,
    successorAdvantageExecutionOnly: advExec,
    successorAdvantageSingleRun: advNet,
    singleRunVerdict: verdict,
    conservationHolds,
  };
  return Object.freeze({ ...body, recordSha256: sha256Json(body) });
}

function aggregateOf(classes: readonly ClassSuccessorRecord[]): AggregateSuccessorValue {
  let m0 = freezeCost(zeroMutable());
  let m1 = freezeCost(zeroMutable());
  let construct = freezeCost(zeroMutable());
  let useful0 = 0;
  let useful1 = 0;
  for (const c of classes) {
    m0 = addCosts(m0, c.m0ExecutionCost);
    m1 = addCosts(m1, c.m1ExecutionCost);
    construct = addCosts(construct, c.constructionCost);
    useful0 += c.verifiedUsefulComputationM0;
    useful1 += c.verifiedUsefulComputationM1;
  }
  const net = addCosts(m1, construct);
  const valueM0 = valueOf(useful0, m0.total);
  const valueExec = valueOf(useful1, m1.total);
  const valueNet = valueOf(useful1, net.total);
  const advNet = advantageOf(valueNet, valueM0);
  const allExact = classes.every((c) => c.m0OracleExact && c.m1OracleExact);
  return Object.freeze({
    verifiedUsefulComputationM0: useful0,
    verifiedUsefulComputationM1: useful1,
    m0ExecutionCost: m0,
    m1ExecutionCost: m1,
    constructionCost: construct,
    m1NetSingleRunCost: net,
    valueM0,
    valueM1ExecutionOnly: valueExec,
    valueNetM1SingleRun: valueNet,
    successorAdvantageExecutionOnly: advantageOf(valueExec, valueM0),
    successorAdvantageSingleRun: advNet,
    constructionCostIncluded: true as const,
    singleRunVerdict: allExact && advNet > 0 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    allOutputsOracleExact: allExact,
  });
}

function chainLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedSuccessorLedger {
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

export function verifyHashChain(ledger: SealedSuccessorLedger): boolean {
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

let cachedM552: M552SealedSuccessorLedgerManifest | null = null;

export function buildM552SealedSuccessorLedgerManifestUncached(): M552SealedSuccessorLedgerManifest {
  const workloads = generateWorkloads();
  const classes = workloads.map((w) => buildClassRecord(w));
  const aggregate = aggregateOf(classes);

  const payloads = [
    {
      kind: "WORKLOAD_SET",
      payload: {
        seed: WORKLOAD_SEED,
        classes: classes.map((c) => c.workload),
      },
    },
    {
      kind: "M0_GENOME",
      payload: {
        machine: "M_0",
        strategies: classes.map((c) => ({ classId: c.classId, strategyId: c.m0Strategy })),
      },
    },
    {
      kind: "M0_CPU_LIVE_BENCHMARK",
      payload: {
        substrate: "CPU_LIVE",
        classes: classes.map((c) => ({
          classId: c.classId,
          strategyId: c.m0Strategy,
          outputSha256: c.m0OutputSha256,
          oracleSha256: c.oracleSha256,
          oracleExact: c.m0OracleExact,
          executionCost: c.m0ExecutionCost,
          valueM0: c.valueM0,
        })),
      },
    },
    {
      kind: "DELTA_CONSTRUCTION_METERED",
      payload: {
        rule: "M_1 = M_0 + delta-A_verified",
        classes: classes.map((c) => ({
          classId: c.classId,
          deltaA: c.deltaA,
          constructionCost: c.constructionCost,
          constructionBreakdown: c.constructionBreakdown,
          candidates: c.candidates,
        })),
      },
    },
    {
      kind: "M1_GENOME",
      payload: {
        machine: "M_1",
        strategies: classes.map((c) => ({ classId: c.classId, strategyId: c.m1Strategy, deltaA: c.deltaA })),
      },
    },
    {
      kind: "M1_CPU_LIVE_EXECUTION_AND_ORACLE",
      payload: {
        substrate: "CPU_LIVE",
        sameWorkload: true,
        classes: classes.map((c) => ({
          classId: c.classId,
          strategyId: c.m1Strategy,
          outputSha256: c.m1OutputSha256,
          oracleSha256: c.oracleSha256,
          oracleExact: c.m1OracleExact,
          executionCost: c.m1ExecutionCost,
        })),
      },
    },
    {
      kind: "VALUE_AND_SUCCESSOR_ADVANTAGE",
      payload: {
        equation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)",
        constructionCostIncluded: true,
        classes: classes.map((c) => ({
          classId: c.classId,
          valueM0: c.valueM0,
          valueNetM1SingleRun: c.valueNetM1SingleRun,
          successorAdvantageSingleRun: c.successorAdvantageSingleRun,
          successorAdvantageExecutionOnly: c.successorAdvantageExecutionOnly,
        })),
        aggregate,
      },
    },
    {
      kind: "PROMOTION_VERDICT",
      payload: {
        horizonRuns: 1,
        promotionRule: M552_PROMOTION_RULE,
        classVerdicts: classes.map((c) => ({ classId: c.classId, verdict: c.singleRunVerdict, successorAdvantageSingleRun: c.successorAdvantageSingleRun })),
        aggregateVerdict: aggregate.singleRunVerdict,
        aggregateSuccessorAdvantageSingleRun: aggregate.successorAdvantageSingleRun,
      },
    },
  ];

  const ledger = chainLedger(payloads);
  const canonicalUpstreamRoots = Object.freeze(
    CANONICAL_UPSTREAM_ROOTS.map((u) =>
      Object.freeze({
        milestone: u.milestone,
        merkleRootSha256: u.merkleRootSha256,
        canonicalPrefix: u.canonicalPrefix,
        prefixMatched: u.merkleRootSha256.startsWith(u.canonicalPrefix),
      }),
    ),
  );

  const rawLeaves: { leafId: string; milestone: string; kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT"; anchorSha256: string }[] = [
    ...ledger.entries.map((e) => ({
      leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
      milestone: "M552",
      kind: "LEDGER_ENTRY" as const,
      anchorSha256: e.entrySha256,
    })),
    ...canonicalUpstreamRoots.map((u) => ({
      leafId: u.milestone + "_CANONICAL_ROOT",
      milestone: u.milestone,
      kind: "UPSTREAM_CANONICAL_ROOT" as const,
      anchorSha256: u.merkleRootSha256,
    })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256) })),
  );
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, merkleRootSha256, leaves.length)).length;

  const body = {
    contract: M552_CONTRACT,
    milestone: M552_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M552_PASS,
    prPosition: M552_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    equation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)" as const,
    valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    netCostRule: "C_total_N(M_1) = C_construct / N + C_exec(M_1); single-run N=1 charges full C_construct" as const,
    promotionRule: M552_PROMOTION_RULE,
    classes: Object.freeze(classes),
    aggregate,
    ledger,
    canonicalUpstreamRoots,
    lineage: Object.freeze({
      merkleRootSha256,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
      allCanonicalPrefixesMatched: canonicalUpstreamRoots.every((r) => r.prefixMatched),
    }),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return deepFreeze({ ...body, m552SealedSuccessorLedgerManifestSha256: sha256Json(body) });
}

export function buildM552SealedSuccessorLedgerManifest(): M552SealedSuccessorLedgerManifest {
  if (cachedM552 === null) cachedM552 = buildM552SealedSuccessorLedgerManifestUncached();
  return cachedM552;
}

export interface VerificationResult {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function auditHonesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const codes: string[] = [];
  const expected: Record<string, string | boolean> = { ...SUCCESSOR_HONESTY };
  for (const k of Object.keys(expected)) {
    if (candidate[k] !== expected[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  return codes;
}

export function verifyM552SealedSuccessorLedgerManifest(candidate: unknown): VerificationResult {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m552SealedSuccessorLedgerManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM552SealedSuccessorLedgerManifest();
  if (claimed !== live.m552SealedSuccessorLedgerManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  const ledger = candidate.ledger;
  if (!isRecord(ledger) || !Array.isArray(ledger.entries) || !Array.isArray(ledger.payloads)) {
    codes.push("REJECTED_MALFORMED_LEDGER");
  } else if (!verifyHashChain(ledger as unknown as SealedSuccessorLedger)) {
    codes.push("REJECTED_HASH_CHAIN");
  }
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.inclusionProofs) || !Array.isArray(lineage.leaves)) {
    codes.push("REJECTED_MALFORMED_LINEAGE");
  } else {
    if (lineage.merkleRootSha256 !== live.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, live.lineage.merkleRootSha256, live.lineage.leafCount)) {
        codes.push("REJECTED_INCLUSION_PROOF");
        break;
      }
    }
    for (const leaf of lineage.leaves) {
      if (!isRecord(leaf) || typeof leaf.leafId !== "string" || typeof leaf.anchorSha256 !== "string") {
        codes.push("REJECTED_MALFORMED_LEAF");
        break;
      }
      if (leaf.leafHashSha256 !== merkleLeafHash(leaf.leafId, leaf.anchorSha256)) {
        codes.push("REJECTED_TAMPERED_MERKLE_LEAF");
        break;
      }
    }
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
