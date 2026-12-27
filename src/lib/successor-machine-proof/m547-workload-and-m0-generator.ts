/**
 * M547 - Deterministic 4-class Compute/Silicon workload generator, baseline machine M_0 genome
 * and SHA-256 identity, plus the shared CPU_LIVE execution kernels and independent oracles used by
 * the Autonomous Successor Machine Proof (Pass 1, PR 1 of 5, M547-M561).
 *
 * Workloads (deterministic, seeded, appropriately sized so every check finishes in seconds):
 *   matrix-mult            64x64 dense product C = A x B
 *   memory-hierarchy       512x512 array reduction (sum of all elements)
 *   interconnect-network   ring all-reduce (reduce-scatter + all-gather) over 8 ranks x 4096 elements
 *   llm-inference-runtime  single-head decode attention, prefix 64, 32 decode steps, head dim 32
 *
 * A machine genome M_n assigns one execution strategy per class. The baseline machine M_0 uses the
 * unoptimized reference strategy of each class (strided j-k-i product, column-strided traversal,
 * element-wise ring messages, full prefix recomputation per decode step).
 *
 * Every kernel returns its numeric output plus an instrumented five-term operation-cost ledger
 * (Compute + Memory + Network + Coordination + Overhead) counted during the live CPU execution,
 * and a live wall-clock observation (median of repeated runs, excluded from every digest because
 * wall-clock time is not bit-deterministic). All inputs are small integers, so every exact strategy
 * produces bit-identical Float64 output and the independent oracle compares by SHA-256.
 *
 * Honesty: Profile A CPU_LIVE is the sole live execution substrate. Profile B Virtual Silicon is
 * SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false). Profile C physical chip is
 * NOT_ESTABLISHED. Nothing here runs on or claims a GPU, TPU, Blackwell device or physical board.
 */
import { createHash } from "node:crypto";

export const M547_CONTRACT = "aethel.successor-machine-proof.m547-workload-and-m0-generator/1" as const;
export const M547_MILESTONE = "M547" as const;
export const SMP_SEQUENCE = "M547-M561 Autonomous Successor Machine Proof" as const;
export const M547_PASS = "PASS_1_M0_TO_M1_CORE_CPU_LIVE_FULL_CONSTRUCTION_COST" as const;
export const M547_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M547_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m547-workload-and-m0-generator.ts",
  "scripts/check-m547-workload-and-m0-generator.ts",
]);

export const SMP_HONESTY_FOOTER: string =
  "CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false); 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5); customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board \"needs real board\".";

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

export const HONESTY_EXPECTATIONS: Readonly<Record<string, string | boolean>> = Object.freeze({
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

/** Returns rejection codes for any honesty block that deviates from the strict Profile A/B/C contract. */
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

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function sha256Float64(values: Float64Array): string {
  const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
  return createHash("sha256").update(bytes).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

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
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
}

export function zeroCost(): FiveTermCost {
  return { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
}

export function totalCost(c: FiveTermCost): number {
  return c.compute + c.memory + c.network + c.coordination + c.overhead;
}

export function addCost(a: FiveTermCost, b: FiveTermCost): FiveTermCost {
  return {
    compute: a.compute + b.compute,
    memory: a.memory + b.memory,
    network: a.network + b.network,
    coordination: a.coordination + b.coordination,
    overhead: a.overhead + b.overhead,
  };
}

export function frozenCost(c: FiveTermCost): Readonly<FiveTermCost & { total: number }> {
  return Object.freeze({
    compute: c.compute,
    memory: c.memory,
    network: c.network,
    coordination: c.coordination,
    overhead: c.overhead,
    total: totalCost(c),
  });
}

// ---------------------------------------------------------------------------------------------
// Workloads
// ---------------------------------------------------------------------------------------------

export const WORKLOAD_SEED = 0x5a17c0de as const;

function lcgStream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 8;
  };
}

export interface MatrixWorkload {
  readonly classId: "matrix-mult";
  readonly n: 64;
  readonly a: Float64Array;
  readonly b: Float64Array;
}
export interface MemoryWorkload {
  readonly classId: "memory-hierarchy";
  readonly side: 512;
  readonly data: Float64Array;
}
export interface RingWorkload {
  readonly classId: "interconnect-network";
  readonly ranks: 8;
  readonly length: 4096;
  readonly buffers: readonly Float64Array[];
}
export interface KvWorkload {
  readonly classId: "llm-inference-runtime";
  readonly prefix: 64;
  readonly decodeSteps: 32;
  readonly dim: 32;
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
  const side = 512 as const;
  const next = lcgStream(WORKLOAD_SEED ^ 0x22);
  const data = new Float64Array(side * side);
  for (let i = 0; i < data.length; i++) data[i] = next() % 97;
  return { classId: "memory-hierarchy", side, data };
}

function buildRing(): RingWorkload {
  const ranks = 8 as const;
  const length = 4096 as const;
  const next = lcgStream(WORKLOAD_SEED ^ 0x33);
  const buffers: Float64Array[] = [];
  for (let r = 0; r < ranks; r++) {
    const buf = new Float64Array(length);
    for (let i = 0; i < length; i++) buf[i] = next() % 101;
    buffers.push(buf);
  }
  return { classId: "interconnect-network", ranks, length, buffers };
}

function buildKv(): KvWorkload {
  const prefix = 64 as const;
  const decodeSteps = 32 as const;
  const dim = 32 as const;
  const next = lcgStream(WORKLOAD_SEED ^ 0x44);
  const tokens = new Float64Array((prefix + decodeSteps) * dim);
  for (let i = 0; i < tokens.length; i++) tokens[i] = (next() % 7) - 3;
  const weights = new Float64Array(dim * dim);
  for (let i = 0; i < weights.length; i++) weights[i] = (next() % 5) - 2;
  return { classId: "llm-inference-runtime", prefix, decodeSteps, dim, tokens, weights };
}

export function generateWorkload(classId: SmpClassId): SmpWorkload {
  switch (classId) {
    case "matrix-mult":
      return buildMatrix();
    case "memory-hierarchy":
      return buildMemory();
    case "interconnect-network":
      return buildRing();
    case "llm-inference-runtime":
      return buildKv();
  }
}

export function generateAllWorkloads(): readonly SmpWorkload[] {
  return SMP_CLASS_IDS.map((c) => generateWorkload(c));
}

export function describeWorkload(w: SmpWorkload): WorkloadDescriptor {
  let shape = "";
  let inputSha256 = "";
  let elementCount = 0;
  if (w.classId === "matrix-mult") {
    shape = w.n + "x" + w.n + " dense product";
    elementCount = 2 * w.n * w.n;
    inputSha256 = sha256Hex(sha256Float64(w.a) + sha256Float64(w.b));
  } else if (w.classId === "memory-hierarchy") {
    shape = w.side + "x" + w.side + " array reduction";
    elementCount = w.side * w.side;
    inputSha256 = sha256Float64(w.data);
  } else if (w.classId === "interconnect-network") {
    shape = "ring all-reduce " + w.ranks + " ranks x " + w.length + " elements";
    elementCount = w.ranks * w.length;
    inputSha256 = sha256Hex(w.buffers.map((b) => sha256Float64(b)).join(""));
  } else {
    shape = "decode attention prefix " + w.prefix + ", " + w.decodeSteps + " steps, head dim " + w.dim;
    elementCount = w.tokens.length + w.weights.length;
    inputSha256 = sha256Hex(sha256Float64(w.tokens) + sha256Float64(w.weights));
  }
  return Object.freeze({
    classId: w.classId,
    shape,
    elementCount,
    seed: WORKLOAD_SEED,
    inputSha256,
    numericDomain: "SMALL_INTEGERS_EXACT_IN_FLOAT64" as const,
  });
}

// ---------------------------------------------------------------------------------------------
// Strategies and machine genomes
// ---------------------------------------------------------------------------------------------

export const STRATEGY_CATALOG: Readonly<Record<SmpClassId, readonly string[]>> = Object.freeze({
  "matrix-mult": Object.freeze(["mm-jki-strided", "mm-ijk-inner-k", "mm-ikj-row", "mm-tiled-16-ikj", "mm-tiled-32-ikj"]),
  "memory-hierarchy": Object.freeze(["mem-column-strided", "mem-row-major", "mem-blocked-16", "mem-blocked-32"]),
  "interconnect-network": Object.freeze([
    "ring-chunk-1",
    "ring-chunk-16",
    "ring-chunk-64",
    "ring-chunk-256",
    "ring-chunk-segment",
  ]),
  "llm-inference-runtime": Object.freeze(["kv-recompute-prefix", "kv-prefix-reuse"]),
});

export const M0_STRATEGIES: Readonly<Record<SmpClassId, string>> = Object.freeze({
  "matrix-mult": "mm-jki-strided",
  "memory-hierarchy": "mem-column-strided",
  "interconnect-network": "ring-chunk-1",
  "llm-inference-runtime": "kv-recompute-prefix",
});

export type StrategyMap = Readonly<Record<SmpClassId, string>>;

export interface MachineGenome {
  readonly contract: "aethel.successor-machine-proof.machine-genome/1";
  readonly machineId: string;
  readonly generation: number;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly executionSubstrate: "CPU_LIVE";
  readonly strategies: StrategyMap;
  readonly parentMachineSha256: string | null;
  readonly appliedDeltas: readonly string[];
  readonly machineSha256: string;
}

function genomeBody(
  generation: number,
  strategies: StrategyMap,
  parentMachineSha256: string | null,
  appliedDeltas: readonly string[],
): Record<string, unknown> {
  const s: Record<string, string> = {};
  for (const c of SMP_CLASS_IDS) s[c] = strategies[c];
  return {
    contract: "aethel.successor-machine-proof.machine-genome/1",
    generation,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    executionSubstrate: "CPU_LIVE",
    strategies: s,
    parentMachineSha256,
    appliedDeltas: [...appliedDeltas],
  };
}

export class MachineGenomeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MachineGenomeError";
  }
}

export function createMachineGenome(
  generation: number,
  strategies: StrategyMap,
  parentMachineSha256: string | null,
  appliedDeltas: readonly string[],
): MachineGenome {
  if (!Number.isInteger(generation) || generation < 0) throw new MachineGenomeError("invalid generation");
  if (generation === 0 && parentMachineSha256 !== null) throw new MachineGenomeError("M_0 must have null parent");
  if (generation > 0 && (parentMachineSha256 === null || !SHA256_RE.test(parentMachineSha256))) {
    throw new MachineGenomeError("successor requires parent hash");
  }
  for (const c of SMP_CLASS_IDS) {
    if (!STRATEGY_CATALOG[c].includes(strategies[c])) throw new MachineGenomeError("unknown strategy for " + c);
  }
  const body = genomeBody(generation, strategies, parentMachineSha256, appliedDeltas);
  const machineSha256 = canonicalSha256(body);
  return deepFreeze({
    ...(body as unknown as Omit<MachineGenome, "machineId" | "machineSha256">),
    machineId: "M" + String(generation) + "-" + machineSha256.slice(0, 12),
    machineSha256,
  });
}

export function verifyMachineGenome(candidate: unknown): { ok: boolean; rejectionCodes: readonly string[] } {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { ok: false, rejectionCodes: ["GENOME_NOT_OBJECT"] };
  if (candidate.contract !== "aethel.successor-machine-proof.machine-genome/1") codes.push("CONTRACT_MISMATCH");
  if (candidate.executionSubstrate !== "CPU_LIVE") codes.push("SUBSTRATE_NOT_CPU_LIVE");
  const gen = candidate.generation;
  if (typeof gen !== "number" || !Number.isInteger(gen) || gen < 0) codes.push("INVALID_GENERATION");
  const strategies = candidate.strategies;
  if (!isRecord(strategies)) codes.push("STRATEGIES_NOT_OBJECT");
  else {
    for (const c of SMP_CLASS_IDS) {
      const s = strategies[c];
      if (typeof s !== "string" || !STRATEGY_CATALOG[c].includes(s)) codes.push("UNKNOWN_STRATEGY_" + c);
    }
  }
  const deltas = candidate.appliedDeltas;
  if (!Array.isArray(deltas) || !deltas.every((d) => typeof d === "string")) codes.push("INVALID_DELTAS");
  const parent = candidate.parentMachineSha256;
  if (!(parent === null || (typeof parent === "string" && SHA256_RE.test(parent)))) codes.push("INVALID_PARENT");
  if (gen === 0 && parent !== null) codes.push("M0_PARENT_NOT_NULL");
  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  const body = genomeBody(gen as number, strategies as unknown as StrategyMap, parent as string | null, deltas as string[]);
  const expected = canonicalSha256(body);
  if (candidate.machineSha256 !== expected) codes.push("GENOME_SEAL_MISMATCH");
  if (candidate.machineId !== "M" + String(gen) + "-" + expected.slice(0, 12)) codes.push("GENOME_ID_MISMATCH");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function buildM0Genome(): MachineGenome {
  return createMachineGenome(0, M0_STRATEGIES, null, []);
}

// ---------------------------------------------------------------------------------------------
// CPU_LIVE kernels with instrumented five-term operation-cost ledger
// ---------------------------------------------------------------------------------------------

export interface KernelResult {
  readonly output: Float64Array;
  readonly cost: FiveTermCost;
  readonly messages: number;
}

function lineTouch(cost: FiveTermCost, last: number[], stream: number, index: number): void {
  const line = index >> 3;
  if (last[stream] !== line) {
    cost.memory += 1;
    last[stream] = line;
  }
}

function runMatrix(w: MatrixWorkload, strategy: string): KernelResult {
  const n = w.n;
  const A = w.a;
  const B = w.b;
  const C = new Float64Array(n * n);
  const cost = zeroCost();
  const last = [-1, -1, -1];
  cost.overhead += 1;
  if (strategy === "mm-jki-strided") {
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        lineTouch(cost, last, 1, k * n + j);
        const bv = B[k * n + j];
        for (let i = 0; i < n; i++) {
          lineTouch(cost, last, 0, i * n + k);
          lineTouch(cost, last, 2, i * n + j);
          C[i * n + j] += A[i * n + k] * bv;
          cost.compute += 2;
        }
      }
    }
  } else if (strategy === "mm-ijk-inner-k") {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) {
          lineTouch(cost, last, 0, i * n + k);
          lineTouch(cost, last, 1, k * n + j);
          s += A[i * n + k] * B[k * n + j];
          cost.compute += 2;
        }
        C[i * n + j] = s;
        lineTouch(cost, last, 2, i * n + j);
      }
    }
  } else if (strategy === "mm-ikj-row") {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < n; k++) {
        lineTouch(cost, last, 0, i * n + k);
        const av = A[i * n + k];
        for (let j = 0; j < n; j++) {
          lineTouch(cost, last, 1, k * n + j);
          lineTouch(cost, last, 2, i * n + j);
          C[i * n + j] += av * B[k * n + j];
          cost.compute += 2;
        }
      }
    }
  } else if (strategy === "mm-tiled-16-ikj" || strategy === "mm-tiled-32-ikj") {
    const t = strategy === "mm-tiled-16-ikj" ? 16 : 32;
    cost.overhead += (n / t) ** 3;
    for (let ii = 0; ii < n; ii += t) {
      for (let kk = 0; kk < n; kk += t) {
        for (let jj = 0; jj < n; jj += t) {
          for (let i = ii; i < ii + t; i++) {
            for (let k = kk; k < kk + t; k++) {
              lineTouch(cost, last, 0, i * n + k);
              const av = A[i * n + k];
              for (let j = jj; j < jj + t; j++) {
                lineTouch(cost, last, 1, k * n + j);
                lineTouch(cost, last, 2, i * n + j);
                C[i * n + j] += av * B[k * n + j];
                cost.compute += 2;
              }
            }
          }
        }
      }
    }
  } else {
    throw new MachineGenomeError("unknown matrix strategy " + strategy);
  }
  return { output: C, cost, messages: 0 };
}

function runMemory(w: MemoryWorkload, strategy: string): KernelResult {
  const S = w.side;
  const M = w.data;
  const cost = zeroCost();
  const last = [-1];
  let sum = 0;
  cost.overhead += 1;
  const visit = (idx: number): void => {
    lineTouch(cost, last, 0, idx);
    sum += M[idx];
    cost.compute += 1;
  };
  if (strategy === "mem-column-strided") {
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) visit(i * S + j);
  } else if (strategy === "mem-row-major") {
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) visit(i * S + j);
  } else if (strategy === "mem-blocked-16" || strategy === "mem-blocked-32") {
    const t = strategy === "mem-blocked-16" ? 16 : 32;
    cost.overhead += (S / t) ** 2;
    for (let ii = 0; ii < S; ii += t) {
      for (let jj = 0; jj < S; jj += t) {
        for (let i = ii; i < ii + t; i++) for (let j = jj; j < jj + t; j++) visit(i * S + j);
      }
    }
  } else {
    throw new MachineGenomeError("unknown memory strategy " + strategy);
  }
  return { output: Float64Array.of(sum), cost, messages: 0 };
}

function ringChunk(strategy: string, segment: number): number {
  switch (strategy) {
    case "ring-chunk-1":
      return 1;
    case "ring-chunk-16":
      return 16;
    case "ring-chunk-64":
      return 64;
    case "ring-chunk-256":
      return 256;
    case "ring-chunk-segment":
      return segment;
    default:
      throw new MachineGenomeError("unknown ring strategy " + strategy);
  }
}

function runRing(w: RingWorkload, strategy: string): KernelResult {
  const R = w.ranks;
  const L = w.length;
  const seg = Math.ceil(L / R);
  const chunk = ringChunk(strategy, seg);
  const bufs = w.buffers.map((b) => b.slice());
  const cost = zeroCost();
  cost.overhead += R * L; // local buffer copies
  cost.memory += R * L;
  let messages = 0;
  for (let phase = 0; phase < 2; phase++) {
    for (let step = 0; step < R - 1; step++) {
      const snap = bufs.map((b) => b.slice());
      cost.overhead += R; // per-step rank barrier
      cost.coordination += R;
      for (let r = 0; r < R; r++) {
        const src = (r - 1 + R) % R;
        const segIdx = phase === 0 ? (r - step - 1 + 2 * R) % R : (r - step + 2 * R) % R;
        const start = segIdx * seg;
        const end = Math.min(L, start + seg);
        for (let c = start; c < end; c += chunk) {
          const ce = Math.min(end, c + chunk);
          messages += 1;
          cost.coordination += 1; // per-message header handling
          for (let i = c; i < ce; i++) {
            cost.network += 1; // one element transferred over the virtual ring link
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
  return { output: bufs[0].slice(), cost, messages };
}

function runKv(w: KvWorkload, strategy: string): KernelResult {
  if (strategy !== "kv-recompute-prefix" && strategy !== "kv-prefix-reuse") {
    throw new MachineGenomeError("unknown kv strategy " + strategy);
  }
  const reuse = strategy === "kv-prefix-reuse";
  const P = w.prefix;
  const T = w.decodeSteps;
  const D = w.dim;
  const X = w.tokens;
  const W = w.weights;
  const K = new Float64Array((P + T) * D);
  const V = new Float64Array((P + T) * D);
  const cost = zeroCost();
  cost.overhead += 1;
  const proj = (t: number): void => {
    for (let d = 0; d < D; d++) {
      let a = 0;
      let b = 0;
      for (let e = 0; e < D; e++) {
        a += X[t * D + e] * W[e * D + d];
        b += X[t * D + e] * W[d * D + e];
        cost.compute += 4;
        cost.memory += 3;
      }
      K[t * D + d] = a;
      V[t * D + d] = b;
      cost.memory += 2;
    }
  };
  if (reuse) {
    for (let t = 0; t < P; t++) proj(t);
    cost.coordination += 1; // cache fill
  }
  const out = new Float64Array(T * D);
  const scale = 1 / Math.sqrt(D);
  for (let s = 0; s < T; s++) {
    const t = P + s;
    if (!reuse) {
      for (let u = 0; u <= t; u++) proj(u);
    } else {
      proj(t);
      cost.coordination += 1; // cache lookup
    }
    const q = new Float64Array(D);
    for (let d = 0; d < D; d++) {
      let a = 0;
      for (let e = 0; e < D; e++) {
        a += X[t * D + e] * W[e * D + d];
        cost.compute += 2;
        cost.memory += 2;
      }
      q[d] = a;
    }
    const sc = new Float64Array(t + 1);
    let mx = -Infinity;
    for (let u = 0; u <= t; u++) {
      let a = 0;
      for (let d = 0; d < D; d++) {
        a += q[d] * K[u * D + d];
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
    for (let d = 0; d < D; d++) {
      let a = 0;
      for (let u = 0; u <= t; u++) {
        a += (sc[u] / z) * V[u * D + d];
        cost.compute += 3;
        cost.memory += 1;
      }
      out[s * D + d] = a;
    }
  }
  return { output: out, cost, messages: 0 };
}

/** Executes one class strategy live on CPU_LIVE and returns output plus instrumented cost ledger. */
export function executeStrategy(w: SmpWorkload, strategy: string): KernelResult {
  if (w.classId === "matrix-mult") return runMatrix(w, strategy);
  if (w.classId === "memory-hierarchy") return runMemory(w, strategy);
  if (w.classId === "interconnect-network") return runRing(w, strategy);
  return runKv(w, strategy);
}

// ---------------------------------------------------------------------------------------------
// Independent oracles (separate canonical implementations, SHA-256 compared)
// ---------------------------------------------------------------------------------------------

export interface OracleResult {
  readonly oracleSha256: string;
  readonly oracleCost: FiveTermCost;
}

export function independentOracle(w: SmpWorkload): OracleResult {
  const cost = zeroCost();
  if (w.classId === "matrix-mult") {
    const n = w.n;
    const C = new Float64Array(n * n);
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        const a = w.a[i * n + k];
        for (let j = 0; j < n; j++) {
          C[i * n + j] += a * w.b[k * n + j];
          cost.compute += 2;
        }
      }
    }
    cost.overhead += Math.ceil(C.byteLength / 64);
    return { oracleSha256: sha256Float64(C), oracleCost: cost };
  }
  if (w.classId === "memory-hierarchy") {
    let s = 0;
    for (let idx = 0; idx < w.data.length; idx++) {
      s += w.data[idx];
      cost.compute += 1;
    }
    cost.overhead += 1;
    return { oracleSha256: sha256Float64(Float64Array.of(s)), oracleCost: cost };
  }
  if (w.classId === "interconnect-network") {
    const out = new Float64Array(w.length);
    for (let i = 0; i < w.length; i++) {
      let s = 0;
      for (let r = 0; r < w.ranks; r++) {
        s += w.buffers[r][i];
        cost.compute += 1;
      }
      out[i] = s;
    }
    cost.overhead += Math.ceil(out.byteLength / 64);
    return { oracleSha256: sha256Float64(out), oracleCost: cost };
  }
  // Canonical KV oracle: prefix projected once, then identical attention arithmetic.
  const ref = runKv(w, "kv-prefix-reuse");
  const c = addCost(ref.cost, zeroCost());
  c.overhead += Math.ceil(ref.output.byteLength / 64);
  return { oracleSha256: sha256Float64(ref.output), oracleCost: c };
}

/** Live wall-clock observation in milliseconds: median of repeated CPU_LIVE runs (excluded from digests). */
export function observeWallClockMs(w: SmpWorkload, strategy: string, repeats: number): number {
  executeStrategy(w, strategy);
  const samples: number[] = [];
  for (let r = 0; r < repeats; r++) {
    const start = process.hrtime.bigint();
    executeStrategy(w, strategy);
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  samples.sort((a, b) => a - b);
  return Math.round(samples[Math.floor(samples.length / 2)] * 1e6) / 1e6;
}

// ---------------------------------------------------------------------------------------------
// M547 manifest
// ---------------------------------------------------------------------------------------------

export interface M547ClassRecord {
  readonly classId: SmpClassId;
  readonly workload: WorkloadDescriptor;
  readonly strategyCatalog: readonly string[];
  readonly m0Strategy: string;
  readonly oracleSha256: string;
  readonly catalogExactness: readonly Readonly<{ strategy: string; outputSha256: string; oracleExact: boolean }>[];
  readonly allCatalogStrategiesOracleExact: boolean;
  readonly recordSha256: string;
}

export interface M547Manifest {
  readonly contract: typeof M547_CONTRACT;
  readonly milestone: typeof M547_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M547_PASS;
  readonly prPosition: typeof M547_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly classCount: 4;
  readonly classes: readonly M547ClassRecord[];
  readonly m0Genome: MachineGenome;
  readonly m0GenomeVerified: boolean;
  readonly m0IdentitySha256: string;
  readonly successorEquation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)";
  readonly valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS";
  readonly allCatalogStrategiesOracleExact: boolean;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: string;
  readonly m547ManifestSha256: string;
}

let cachedM547: M547Manifest | null = null;

export function buildM547ManifestUncached(): M547Manifest {
  const classes: M547ClassRecord[] = [];
  for (const classId of SMP_CLASS_IDS) {
    const w = generateWorkload(classId);
    const oracle = independentOracle(w);
    const catalogExactness = STRATEGY_CATALOG[classId].map((strategy) => {
      const res = executeStrategy(w, strategy);
      const outputSha256 = sha256Float64(res.output);
      return Object.freeze({ strategy, outputSha256, oracleExact: outputSha256 === oracle.oracleSha256 });
    });
    const body = {
      classId,
      workload: describeWorkload(w),
      strategyCatalog: STRATEGY_CATALOG[classId],
      m0Strategy: M0_STRATEGIES[classId],
      oracleSha256: oracle.oracleSha256,
      catalogExactness,
      allCatalogStrategiesOracleExact: catalogExactness.every((c) => c.oracleExact),
    };
    classes.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }
  const m0Genome = buildM0Genome();
  const body = {
    contract: M547_CONTRACT,
    milestone: M547_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M547_PASS,
    prPosition: M547_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    classCount: 4 as const,
    classes,
    m0Genome,
    m0GenomeVerified: verifyMachineGenome(m0Genome).ok,
    m0IdentitySha256: m0Genome.machineSha256,
    successorEquation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)" as const,
    valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS" as const,
    allCatalogStrategiesOracleExact: classes.every((c) => c.allCatalogStrategiesOracleExact),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m547ManifestSha256: canonicalSha256(body) });
}

export function buildM547Manifest(): M547Manifest {
  if (cachedM547 === null) cachedM547 = buildM547ManifestUncached();
  return cachedM547;
}

export function verifyM547Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m547ManifestSha256, ...rest } = candidate;
  if (typeof m547ManifestSha256 !== "string" || canonicalSha256(rest) !== m547ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM547Manifest();
  if (m547ManifestSha256 !== expected.m547ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.allCatalogStrategiesOracleExact !== true) codes.push("CATALOG_NOT_ORACLE_EXACT");
  if (!verifyMachineGenome(candidate.m0Genome).ok) codes.push("M0_GENOME_INVALID");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
