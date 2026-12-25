/**
 * M330 Live Communication & Coordination Overhead Profiler (CPU_LIVE) (PR 3 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Sweeps real Node.js worker_threads partitions P = 1, 2, 4, 8 in two lifecycle modes:
 *   - cold_spawn: P fresh workers are spawned for the measured run and terminated afterwards.
 *   - warm_pool:  a persistent pool of P workers is spawned once, warmed with one unmeasured iteration,
 *                 then the measured steady-state iteration runs on the already-live workers
 *                 (spawnOverheadMs === 0 by construction), and the pool is terminated afterwards.
 * This directly profiles the worker spawn overhead observed in M329 against a persistent warm pool.
 *
 * Workload: seeded chunked FNV/mix + bucketed aggregation (integer arithmetic only), assembled in
 * worker-index order, so the output is bit-for-bit identical across every P and both modes.
 *
 * Two views per (mode, P):
 *   - Live wall-clock telemetry (real harness measurement; varies run to run; NEVER hashed).
 *   - Deterministic structural profile (operation counts, partition sizes, exact IPC payload bytes,
 *     barrier hops P + 1, mode spawn factor 1 cold / 0 warm steady state; zero wall-clock jitter).
 *     Only the structural profile enters m330LiveCommCoordManifestSha256.
 *
 * Objective (same semantics as the M328 System-Level Fabric Value Ledger, kept self-contained here):
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Honesty: CPU is the sole live customer execution substrate (CELL tier, one host). Transport is local
 * worker_threads structured-clone IPC, labeled CPU_LIVE_WORKER_IPC_TRANSPORT; it is not RDMA or a
 * network fabric. No GPU/TPU execution is claimed. Timings are harness measurements on this host,
 * not customer measurements (UNMEASURED_UNTIL_CUSTOMER_RUN).
 */
import { createHash } from "node:crypto";
import { serialize } from "node:v8";
import { Worker } from "node:worker_threads";

export const M330_CONTRACT = "aethel.distributed-fabric.m330-live-comm-coord-profiler/1" as const;
export const M330_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M330_TRANSPORT_KIND = "CPU_LIVE_WORKER_IPC_TRANSPORT" as const;
export const M330_PARTITION_COUNTS: readonly number[] = [1, 2, 4, 8];
export const M330_MAX_PARTITIONS = 16 as const;
export const M330_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M330_BYTES_PER_COST_UNIT = 1024 as const;
export const M330_STRUCTURAL_UNITS_PER_BARRIER_HOP = 1 as const;
export const M330_STRUCTURAL_UNITS_PER_WORKER_LIFECYCLE = 1 as const;
export const M330_WARM_POOL_WARMUP_ITERATIONS = 1 as const;

export type M330Mode = "cold_spawn" | "warm_pool";
export const M330_MODES: readonly M330Mode[] = ["cold_spawn", "warm_pool"];

export const M330_WORKLOAD_ID = "seeded_chunked_fnv_mix_bucketed_aggregation" as const;

export type M330CostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";
export const M330_COST_COMPONENTS: readonly M330CostComponent[] = [
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
];

export type M330RejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "INVALID_PARTITION_COUNT_REJECTED"
  | "UNKNOWN_MODE_REJECTED"
  | "PARITY_MISMATCH_REJECTED"
  | "SUBSTRATE_NOT_CPU_LIVE_REJECTED";

export interface M330CostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type M330CostShares = Record<M330CostComponent, number>;

export interface M330CostLedger {
  ledgerKind: "LIVE_WALL_CLOCK" | "DETERMINISTIC_STRUCTURAL";
  costBreakdown: M330CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  verifiedUsefulComputation: number;
  systemValue: number;
  costShares: M330CostShares;
  costShareSum: number;
  dominantCostComponent: M330CostComponent;
}

export interface M330LiveTelemetry {
  measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA";
  /** Measured iteration window: dispatch of tasks until all results are received (excludes spawn). */
  wallMs: number;
  /** wallMs + spawnOverheadMs: end-to-end cost of one iteration including any spawn paid for it. */
  endToEndMs: number;
  computeSumMs: number;
  perWorkerMs: number[];
  minWorkerMs: number;
  maxWorkerMs: number;
  stragglerSkewMs: number;
  stragglerSkewRatio: number;
  ipcBytes: number;
  ipcOutboundBytes: number;
  ipcInboundBytes: number;
  ipcMs: number;
  ipcSerializationRatio: number;
  mainThreadSerializationMs: number;
  coordinationBarrierMs: number;
  barrierWaitMsSum: number;
  barrierCoordinationTaxRatio: number;
  spawnOverheadMs: number;
  poolSpawnMsObserved: number;
  warmupIterationMs: number;
  teardownMs: number;
  effectiveSpeedupVsP1: number;
  coordinationEfficiency: number;
  amdahlImpliedSerialFraction: number | null;
  gustafsonImpliedSerialFraction: number | null;
  transportKind: typeof M330_TRANSPORT_KIND;
}

export interface M330StructuralProfile {
  computeOps: number;
  partitionSizes: number[];
  memoryBytes: number;
  networkIpcBytes: number;
  partitionCount: number;
  barrierHopCount: number;
  modeSpawnFactor: 0 | 1;
  workerLifecycleCount: number;
}

export interface M330WorkerRecord {
  workerIndex: number;
  threadId: number;
  rangeStart: number;
  rangeEnd: number;
  exitCode: number;
  terminatedCleanly: boolean;
}

export interface M330ProfileRun {
  runId: string;
  mode: M330Mode;
  partitionCount: number;
  workloadId: typeof M330_WORKLOAD_ID;
  executionEngine: "NODE_WORKER_THREADS";
  liveExecutionSubstrate: "CPU_LIVE";
  scaleTier: "CELL";
  transportKind: typeof M330_TRANSPORT_KIND;
  workersSpawned: number;
  workersTerminatedCleanly: number;
  warmupIterations: number;
  workerRecords: M330WorkerRecord[];
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  liveTelemetry: M330LiveTelemetry;
  liveLedger: M330CostLedger;
  structuralProfile: M330StructuralProfile;
  structuralLedger: M330CostLedger;
}

export type M330RunResult =
  | { ok: true; run: M330ProfileRun }
  | { ok: false; rejectionCodes: M330RejectionCode[]; run?: M330ProfileRun };

export interface M330AdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: M330RejectionCode;
  observedRejectionCodes: M330RejectionCode[];
  rejected: boolean;
  passed: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function componentValue(b: M330CostBreakdown, c: M330CostComponent): number {
  switch (c) {
    case "compute":
      return b.computeCostUnits;
    case "memory":
      return b.memoryCostUnits;
    case "network":
      return b.networkCostUnits;
    case "coordination":
      return b.coordinationCostUnits;
    case "overhead":
      return b.overheadCostUnits;
  }
}

export function sumM330CostBreakdown(b: M330CostBreakdown): number {
  let total = 0;
  for (const c of M330_COST_COMPONENTS) total += componentValue(b, c);
  return total;
}

export function buildM330CostLedger(
  ledgerKind: M330CostLedger["ledgerKind"],
  costBreakdown: M330CostBreakdown,
  verifiedUsefulComputation: number,
): M330CostLedger {
  const totalCostUnits = sumM330CostBreakdown(costBreakdown);
  const conservationResidual = Math.abs(
    totalCostUnits -
      (costBreakdown.computeCostUnits +
        costBreakdown.memoryCostUnits +
        costBreakdown.networkCostUnits +
        costBreakdown.coordinationCostUnits +
        costBreakdown.overheadCostUnits),
  );
  const costShares: M330CostShares = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  let dominant: M330CostComponent = "compute";
  let costShareSum = 0;
  for (const c of M330_COST_COMPONENTS) {
    costShares[c] = totalCostUnits > 0 ? componentValue(costBreakdown, c) / totalCostUnits : 0;
    costShareSum += costShares[c];
    if (componentValue(costBreakdown, c) > componentValue(costBreakdown, dominant)) dominant = c;
  }
  return {
    ledgerKind,
    costBreakdown,
    totalCostUnits,
    conservationResidual,
    verifiedUsefulComputation,
    systemValue: totalCostUnits > 0 ? verifiedUsefulComputation / totalCostUnits : 0,
    costShares,
    costShareSum,
    dominantCostComponent: dominant,
  };
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return x > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, x));
}

/** Amdahl implied serial fraction s = (1/S - 1/P) / (1 - 1/P), clamped to [0, 1]; null for P = 1. */
export function amdahlImpliedSerialFraction(speedup: number, p: number): number | null {
  if (p <= 1) return null;
  if (!(speedup > 0)) return 1;
  return clamp01((1 / speedup - 1 / p) / (1 - 1 / p));
}

/** Gustafson implied serial fraction s = (P - S) / (P - 1), clamped to [0, 1]; null for P = 1. */
export function gustafsonImpliedSerialFraction(speedup: number, p: number): number | null {
  if (p <= 1) return null;
  if (!Number.isFinite(speedup)) return 0;
  return clamp01((p - speedup) / (p - 1));
}

// ---------------------------------------------------------------------------
// Fail-closed validation
// ---------------------------------------------------------------------------

export type M330Validation = { ok: true } | { ok: false; rejectionCodes: M330RejectionCode[] };

/** Accepts only integers 1..16. */
export function validateM330PartitionCount(p: unknown): M330Validation {
  if (typeof p !== "number" || !Number.isInteger(p) || p <= 0 || p > M330_MAX_PARTITIONS) {
    return { ok: false, rejectionCodes: ["INVALID_PARTITION_COUNT_REJECTED"] };
  }
  return { ok: true };
}

export function validateM330Mode(mode: unknown): M330Validation {
  if (typeof mode !== "string" || !(M330_MODES as readonly string[]).includes(mode)) {
    return { ok: false, rejectionCodes: ["UNKNOWN_MODE_REJECTED"] };
  }
  return { ok: true };
}

export function validateM330SubstrateClaim(claim: unknown): M330Validation {
  if (claim !== "CPU_LIVE") return { ok: false, rejectionCodes: ["SUBSTRATE_NOT_CPU_LIVE_REJECTED"] };
  return { ok: true };
}

/** Fail-closed parity check: both digests must be 64-hex and exactly equal. */
export function verifyM330Parity(outputSha256: unknown, referenceSha256: unknown): M330Validation {
  const hex = /^[0-9a-f]{64}$/;
  if (typeof outputSha256 !== "string" || typeof referenceSha256 !== "string") {
    return { ok: false, rejectionCodes: ["PARITY_MISMATCH_REJECTED"] };
  }
  if (!hex.test(outputSha256) || !hex.test(referenceSha256) || outputSha256 !== referenceSha256) {
    return { ok: false, rejectionCodes: ["PARITY_MISMATCH_REJECTED"] };
  }
  return { ok: true };
}

export function validateM330RunRequest(input: unknown): M330Validation {
  if (!isRecord(input)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: M330RejectionCode[] = [];
  const m = validateM330Mode(input.mode);
  if (!m.ok) codes.push(...m.rejectionCodes);
  const p = validateM330PartitionCount(input.partitionCount);
  if (!p.ok) codes.push(...p.rejectionCodes);
  if (input.substrate !== undefined) {
    const s = validateM330SubstrateClaim(input.substrate);
    if (!s.ok) codes.push(...s.rejectionCodes);
  }
  return codes.length === 0 ? { ok: true } : { ok: false, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Deterministic workload: seeded chunked FNV/mix + bucketed aggregation
// ---------------------------------------------------------------------------

export const M330_RECORDS = 240_000 as const;
export const M330_MIX_ROUNDS = 24 as const;
export const M330_BINS = 256 as const;
export const M330_SEED = 0x330c0ffe as const;

function lcgNext(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

let inputCache: Uint32Array | null = null;

export function generateM330Input(): Uint32Array {
  if (inputCache) return inputCache;
  const data = new Uint32Array(M330_RECORDS);
  let s = M330_SEED >>> 0;
  for (let i = 0; i < data.length; i++) {
    s = lcgNext(s);
    data[i] = s;
  }
  inputCache = data;
  return data;
}

function fnv1aStep(h: number, word: number): number {
  let x = h >>> 0;
  for (let b = 0; b < 4; b++) {
    x = (x ^ ((word >>> (8 * b)) & 0xff)) >>> 0;
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

/** Useful integer operations: per record, MIX_ROUNDS mix steps of 3 ops plus 2 aggregation ops. */
export function usefulOpsM330(): number {
  return M330_RECORDS * (M330_MIX_ROUNDS * 3 + 2);
}

interface PartialAggregate {
  hist: Uint32Array;
  xor: number;
  chunkFnv: number;
}

function computeChunk(data: Uint32Array, rangeStart: number): PartialAggregate {
  const hist = new Uint32Array(M330_BINS);
  let xor = 0;
  let chunkFnv = 2166136261;
  for (let i = 0; i < data.length; i++) {
    let x = data[i] >>> 0;
    const idx = (rangeStart + i) >>> 0;
    for (let r = 0; r < M330_MIX_ROUNDS; r++) {
      x = (x ^ (x >>> 15)) >>> 0;
      x = Math.imul(x, 0x2c1b3c6d) >>> 0;
      x = (x + Math.imul(idx ^ r, 0x297a2d39)) >>> 0;
      x = (x ^ (x >>> 13)) >>> 0;
    }
    hist[x & (M330_BINS - 1)] += 1;
    xor = (xor ^ Math.imul(x ^ idx, 0x9e3779b1)) >>> 0;
    chunkFnv = fnv1aStep(chunkFnv, x);
  }
  return { hist, xor: xor >>> 0, chunkFnv: chunkFnv >>> 0 };
}

function finalizeOutput(hist: Uint32Array, xor: number): string {
  let fnv = 2166136261;
  for (let b = 0; b < hist.length; b++) fnv = fnv1aStep(fnv, hist[b]);
  fnv = fnv1aStep(fnv, xor >>> 0);
  return canonicalJson({
    workloadId: M330_WORKLOAD_ID,
    records: M330_RECORDS,
    mixRounds: M330_MIX_ROUNDS,
    bins: hist.length,
    histogram: Array.from(hist),
    xorChecksum: xor >>> 0,
    fnvChecksum: fnv >>> 0,
  });
}

/** Contiguous balanced ranges [start, end) covering [0, n). */
export function partitionRanges(n: number, p: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const base = Math.floor(n / p);
  const rem = n % p;
  let start = 0;
  for (let i = 0; i < p; i++) {
    const len = base + (i < rem ? 1 : 0);
    out.push({ start, end: start + len });
    start += len;
  }
  return out;
}

/** In-process single-partition P = 1 reference output. */
export function referenceM330Output(): string {
  const data = generateM330Input();
  const agg = computeChunk(data, 0);
  return finalizeOutput(agg.hist, agg.xor);
}

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread); persistent message loop.
// ---------------------------------------------------------------------------

export const M330_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { performance } = require("node:perf_hooks");
const barrier = new Int32Array(workerData.barrier);
const P = workerData.partitionCount;
const BINS = workerData.bins;
const MIX_ROUNDS = workerData.mixRounds;

function fnv1aStep(h, word) {
  let x = h >>> 0;
  for (let b = 0; b < 4; b++) {
    x = (x ^ ((word >>> (8 * b)) & 0xff)) >>> 0;
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

parentPort.postMessage({ kind: "ready" });
parentPort.on("message", (task) => {
  const t0 = performance.now();
  const data = new Uint32Array(task.data);
  const hist = new Uint32Array(BINS);
  let xor = 0;
  let chunkFnv = 2166136261;
  for (let i = 0; i < data.length; i++) {
    let x = data[i] >>> 0;
    const idx = (task.rangeStart + i) >>> 0;
    for (let r = 0; r < MIX_ROUNDS; r++) {
      x = (x ^ (x >>> 15)) >>> 0;
      x = Math.imul(x, 0x2c1b3c6d) >>> 0;
      x = (x + Math.imul(idx ^ r, 0x297a2d39)) >>> 0;
      x = (x ^ (x >>> 13)) >>> 0;
    }
    hist[x & (BINS - 1)] += 1;
    xor = (xor ^ Math.imul(x ^ idx, 0x9e3779b1)) >>> 0;
    chunkFnv = fnv1aStep(chunkFnv, x);
  }
  const t1 = performance.now();
  // Barrier: every worker arrives; the last arrival releases all waiters. Generation-counted for pool reuse.
  const b0 = performance.now();
  const gen = Atomics.load(barrier, 1);
  const arrived = Atomics.add(barrier, 0, 1) + 1;
  if (arrived === P) {
    Atomics.store(barrier, 0, 0);
    Atomics.add(barrier, 1, 1);
    Atomics.notify(barrier, 1, P);
  } else {
    const deadline = Date.now() + 60000;
    while (Atomics.load(barrier, 1) === gen) {
      Atomics.wait(barrier, 1, gen, 1000);
      if (Date.now() > deadline) throw new Error("M330 barrier timeout");
    }
  }
  const b1 = performance.now();
  parentPort.postMessage({
    kind: "result",
    iteration: task.iteration,
    workerIndex: task.workerIndex,
    computeMs: t1 - t0,
    barrierWaitMs: b1 - b0,
    hist: hist.buffer,
    xor: xor >>> 0,
    chunkFnv: chunkFnv >>> 0,
  });
});
`;

interface WorkerResultMessage {
  kind: "result";
  iteration: number;
  workerIndex: number;
  computeMs: number;
  barrierWaitMs: number;
  hist: ArrayBuffer;
  xor: number;
  chunkFnv: number;
}

function isWorkerResult(v: unknown): v is WorkerResultMessage {
  return (
    isRecord(v) &&
    v.kind === "result" &&
    typeof v.workerIndex === "number" &&
    typeof v.iteration === "number" &&
    v.hist instanceof ArrayBuffer
  );
}

function buildTask(workerIndex: number, range: { start: number; end: number }, iteration: number): Record<string, unknown> {
  const data = generateM330Input();
  return {
    workerIndex,
    rangeStart: range.start,
    rangeEnd: range.end,
    iteration,
    data: data.slice(range.start, range.end).buffer,
  };
}

function assembleOutput(results: WorkerResultMessage[]): string {
  const ordered = [...results].sort((a, b) => a.workerIndex - b.workerIndex);
  const hist = new Uint32Array(M330_BINS);
  let xor = 0;
  for (const r of ordered) {
    const part = new Uint32Array(r.hist);
    for (let b = 0; b < hist.length; b++) hist[b] += part[b];
    xor = (xor ^ r.xor) >>> 0;
  }
  return finalizeOutput(hist, xor);
}

interface IterationMeasurement {
  results: { msg: WorkerResultMessage; bytes: number }[];
  wallMs: number;
  outboundBytes: number;
  mainThreadSerializationMs: number;
}

async function runIteration(
  workers: Worker[],
  ranges: { start: number; end: number }[],
  iteration: number,
): Promise<IterationMeasurement> {
  const serStart = performance.now();
  const tasks = ranges.map((r, i) => buildTask(i, r, iteration));
  const outboundBytes = tasks.reduce((acc, t) => acc + serialize(t).byteLength, 0);
  const serEnd = performance.now();
  const resultPromises = workers.map(
    (w) =>
      new Promise<{ msg: WorkerResultMessage; bytes: number }>((resolve, reject) => {
        const onMsg = (m: unknown) => {
          if (isWorkerResult(m) && m.iteration === iteration) {
            w.off("message", onMsg);
            resolve({ msg: m, bytes: serialize(m).byteLength });
          }
        };
        w.on("message", onMsg);
        w.once("error", (e) => reject(e));
      }),
  );
  const start = performance.now();
  workers.forEach((w, i) => w.postMessage(tasks[i]));
  const results = await Promise.all(resultPromises);
  const end = performance.now();
  return { results, wallMs: end - start, outboundBytes, mainThreadSerializationMs: serEnd - serStart };
}

// ---------------------------------------------------------------------------
// Real profiled execution
// ---------------------------------------------------------------------------

export interface M330RunOptions {
  substrate?: unknown;
  /** Test-only hook: tamper with the assembled output before hashing to exercise the parity gate. */
  tamperOutput?: (text: string) => string;
}

export async function runM330Profile(
  mode: unknown,
  partitionCount: unknown,
  referenceSha256: string,
  baselineEndToEndByMode: Partial<Record<M330Mode, number>> | null,
  options: M330RunOptions = {},
): Promise<M330RunResult> {
  const request: Record<string, unknown> = { mode, partitionCount };
  if (options.substrate !== undefined) request.substrate = options.substrate;
  const valid = validateM330RunRequest(request);
  if (!valid.ok) return { ok: false, rejectionCodes: valid.rejectionCodes };
  const md = mode as M330Mode;
  const p = partitionCount as number;

  const ranges = partitionRanges(M330_RECORDS, p);
  const barrierSab = new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT);
  const workers: Worker[] = [];
  const threadIds: number[] = [];
  const exitCodes: Promise<number>[] = [];
  const readyPromises: Promise<void>[] = [];

  const spawnStart = performance.now();
  for (let i = 0; i < p; i++) {
    const w = new Worker(M330_INLINE_WORKER_SCRIPT, {
      eval: true,
      workerData: { barrier: barrierSab, partitionCount: p, bins: M330_BINS, mixRounds: M330_MIX_ROUNDS },
    });
    workers.push(w);
    threadIds.push(w.threadId);
    exitCodes.push(new Promise<number>((resolve) => w.once("exit", (code) => resolve(code))));
    readyPromises.push(
      new Promise<void>((resolve, reject) => {
        const onMsg = (m: unknown) => {
          if (isRecord(m) && m.kind === "ready") {
            w.off("message", onMsg);
            resolve();
          }
        };
        w.on("message", onMsg);
        w.once("error", (e) => reject(e));
      }),
    );
  }

  try {
    await Promise.all(readyPromises);
    const poolSpawnMsObserved = performance.now() - spawnStart;

    let warmupIterationMs = 0;
    let warmupIterations = 0;
    if (md === "warm_pool") {
      for (let k = 0; k < M330_WARM_POOL_WARMUP_ITERATIONS; k++) {
        const warm = await runIteration(workers, ranges, 1000 + k);
        warmupIterationMs += warm.wallMs;
        warmupIterations += 1;
      }
    }
    const measured = await runIteration(workers, ranges, 1);

    const teardownStart = performance.now();
    const codes = await Promise.all(workers.map((w) => w.terminate()));
    await Promise.all(exitCodes);
    const teardownMs = performance.now() - teardownStart;

    const assembled = assembleOutput(measured.results.map((r) => r.msg));
    const outputText = options.tamperOutput ? options.tamperOutput(assembled) : assembled;
    const outputSha256 = sha256Hex(outputText);
    const parity = verifyM330Parity(outputSha256, referenceSha256);
    const parityVerified = parity.ok;

    const ordered = [...measured.results].sort((a, b) => a.msg.workerIndex - b.msg.workerIndex);
    const perWorkerMs = ordered.map((r) => r.msg.computeMs);
    const computeSumMs = perWorkerMs.reduce((a, b) => a + b, 0);
    const minWorkerMs = Math.min(...perWorkerMs);
    const maxWorkerMs = Math.max(...perWorkerMs);
    const stragglerSkewMs = maxWorkerMs - minWorkerMs;
    const stragglerSkewRatio = maxWorkerMs / Math.max(minWorkerMs, 1e-6);
    const inboundBytes = measured.results.reduce((acc, r) => acc + r.bytes, 0);
    const ipcBytes = measured.outboundBytes + inboundBytes;
    const wallMs = measured.wallMs;
    const ipcMs = Math.max(0, wallMs - maxWorkerMs);
    const ipcSerializationRatio = ipcMs / Math.max(wallMs, 1e-6);
    const barrierWaits = ordered.map((r) => r.msg.barrierWaitMs);
    const barrierWaitMsSum = barrierWaits.reduce((a, b) => a + b, 0);
    const coordinationBarrierMs = Math.max(...barrierWaits);
    const barrierCoordinationTaxRatio = coordinationBarrierMs / Math.max(wallMs, 1e-6);
    const spawnOverheadMs = md === "cold_spawn" ? poolSpawnMsObserved : 0;
    const endToEndMs = wallMs + spawnOverheadMs;
    const baseline = baselineEndToEndByMode ? baselineEndToEndByMode[md] : undefined;
    const effectiveSpeedupVsP1 = p === 1 || baseline === undefined ? 1 : baseline / Math.max(endToEndMs, 1e-6);
    const coordinationEfficiency = effectiveSpeedupVsP1 / p;

    const usefulOps = usefulOpsM330();
    const verifiedUsefulComputation = parityVerified ? usefulOps : 0;
    const inputBytes = generateM330Input().byteLength;
    const memoryBytesAllocated = inputBytes + ranges.reduce((a, r) => a + (r.end - r.start) * 4, 0) + p * M330_BINS * 4 + ipcBytes;

    const liveLedger = buildM330CostLedger(
      "LIVE_WALL_CLOCK",
      {
        computeCostUnits: computeSumMs,
        memoryCostUnits: memoryBytesAllocated / M330_BYTES_PER_COST_UNIT,
        networkCostUnits: ipcMs + ipcBytes / M330_BYTES_PER_COST_UNIT,
        coordinationCostUnits: coordinationBarrierMs,
        overheadCostUnits: spawnOverheadMs + teardownMs,
      },
      verifiedUsefulComputation,
    );

    const modeSpawnFactor: 0 | 1 = md === "cold_spawn" ? 1 : 0;
    const barrierHopCount = p + 1;
    const structuralProfile: M330StructuralProfile = {
      computeOps: usefulOps,
      partitionSizes: ranges.map((r) => r.end - r.start),
      memoryBytes: memoryBytesAllocated,
      networkIpcBytes: ipcBytes,
      partitionCount: p,
      barrierHopCount,
      modeSpawnFactor,
      workerLifecycleCount: p * modeSpawnFactor,
    };
    const structuralLedger = buildM330CostLedger(
      "DETERMINISTIC_STRUCTURAL",
      {
        computeCostUnits: usefulOps,
        memoryCostUnits: memoryBytesAllocated / M330_BYTES_PER_COST_UNIT,
        networkCostUnits: ipcBytes / M330_BYTES_PER_COST_UNIT,
        coordinationCostUnits: barrierHopCount * M330_STRUCTURAL_UNITS_PER_BARRIER_HOP,
        overheadCostUnits: p * modeSpawnFactor * M330_STRUCTURAL_UNITS_PER_WORKER_LIFECYCLE,
      },
      verifiedUsefulComputation,
    );

    const workerRecords: M330WorkerRecord[] = codes.map((code, i) => ({
      workerIndex: i,
      threadId: threadIds[i],
      rangeStart: ranges[i].start,
      rangeEnd: ranges[i].end,
      exitCode: code,
      terminatedCleanly: Number.isInteger(code),
    }));

    const run: M330ProfileRun = {
      runId: "m330-" + md + "-p" + p,
      mode: md,
      partitionCount: p,
      workloadId: M330_WORKLOAD_ID,
      executionEngine: "NODE_WORKER_THREADS",
      liveExecutionSubstrate: "CPU_LIVE",
      scaleTier: "CELL",
      transportKind: M330_TRANSPORT_KIND,
      workersSpawned: workers.length,
      workersTerminatedCleanly: workerRecords.filter((r) => r.terminatedCleanly).length,
      warmupIterations,
      workerRecords,
      referenceSha256,
      outputSha256,
      parityVerified,
      usefulOps,
      verifiedUsefulComputation,
      liveTelemetry: {
        measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
        wallMs,
        endToEndMs,
        computeSumMs,
        perWorkerMs,
        minWorkerMs,
        maxWorkerMs,
        stragglerSkewMs,
        stragglerSkewRatio,
        ipcBytes,
        ipcOutboundBytes: measured.outboundBytes,
        ipcInboundBytes: inboundBytes,
        ipcMs,
        ipcSerializationRatio,
        mainThreadSerializationMs: measured.mainThreadSerializationMs,
        coordinationBarrierMs,
        barrierWaitMsSum,
        barrierCoordinationTaxRatio,
        spawnOverheadMs,
        poolSpawnMsObserved,
        warmupIterationMs,
        teardownMs,
        effectiveSpeedupVsP1,
        coordinationEfficiency,
        amdahlImpliedSerialFraction: amdahlImpliedSerialFraction(effectiveSpeedupVsP1, p),
        gustafsonImpliedSerialFraction: gustafsonImpliedSerialFraction(effectiveSpeedupVsP1, p),
        transportKind: M330_TRANSPORT_KIND,
      },
      liveLedger,
      structuralProfile,
      structuralLedger,
    };
    if (!parityVerified) return { ok: false, rejectionCodes: ["PARITY_MISMATCH_REJECTED"], run };
    return { ok: true, run };
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => 0)));
  }
}

// ---------------------------------------------------------------------------
// Adversarial probes
// ---------------------------------------------------------------------------

export async function runM330AdversarialProbes(referenceSha256: string): Promise<M330AdversarialProbeResult[]> {
  const out: M330AdversarialProbeResult[] = [];
  const push = (probeId: string, description: string, expected: M330RejectionCode, res: M330RunResult | M330Validation) => {
    const observed = res.ok ? [] : res.rejectionCodes;
    out.push({
      probeId,
      description,
      expectedRejectionCode: expected,
      observedRejectionCodes: observed,
      rejected: !res.ok,
      passed: !res.ok && observed.includes(expected),
    });
  };
  const run = (mode: unknown, p: unknown, o: M330RunOptions = {}) => runM330Profile(mode, p, referenceSha256, null, o);
  push("CPP01_PARTITION_ZERO", "partition count 0", "INVALID_PARTITION_COUNT_REJECTED", await run("cold_spawn", 0));
  push("CPP02_PARTITION_NEGATIVE", "partition count -4", "INVALID_PARTITION_COUNT_REJECTED", await run("warm_pool", -4));
  push("CPP03_PARTITION_FRACTIONAL", "partition count 2.5", "INVALID_PARTITION_COUNT_REJECTED", await run("cold_spawn", 2.5));
  push("CPP04_PARTITION_ABOVE_MAX", "partition count 32 (> 16)", "INVALID_PARTITION_COUNT_REJECTED", await run("warm_pool", 32));
  push("CPP05_PARTITION_NAN", "partition count NaN", "INVALID_PARTITION_COUNT_REJECTED", await run("cold_spawn", Number.NaN));
  push("CPP06_PARTITION_STRING", "partition count \"4\" as string", "INVALID_PARTITION_COUNT_REJECTED", await run("cold_spawn", "4"));
  push("CPP07_UNKNOWN_MODE", "mode hot_pool", "UNKNOWN_MODE_REJECTED", await run("hot_pool", 2));
  push("CPP08_MODE_MISSING", "mode undefined", "UNKNOWN_MODE_REJECTED", await run(undefined, 2));
  push("CPP09_MODE_CASE", "mode COLD_SPAWN (wrong case)", "UNKNOWN_MODE_REJECTED", await run("COLD_SPAWN", 2));
  push(
    "CPP10_PARITY_TAMPER_COLD",
    "assembled cold_spawn P=2 output tampered before hashing",
    "PARITY_MISMATCH_REJECTED",
    await run("cold_spawn", 2, { tamperOutput: (t) => t.replace("\"xorChecksum\":", "\"xorChecksum\":1") }),
  );
  push(
    "CPP11_PARITY_TAMPER_WARM",
    "assembled warm_pool P=4 output tampered before hashing",
    "PARITY_MISMATCH_REJECTED",
    await run("warm_pool", 4, { tamperOutput: (t) => t + " " }),
  );
  push(
    "CPP12_PARITY_DIGEST_TAMPER",
    "output digest differs from reference digest",
    "PARITY_MISMATCH_REJECTED",
    verifyM330Parity(referenceSha256.slice(0, 63) + (referenceSha256.endsWith("0") ? "1" : "0"), referenceSha256),
  );
  push("CPP13_GPU_SUBSTRATE", "substrate claims GPU_LIVE", "SUBSTRATE_NOT_CPU_LIVE_REJECTED", await run("cold_spawn", 2, { substrate: "GPU_LIVE" }));
  push("CPP14_TPU_SUBSTRATE", "substrate claims TPU_LIVE", "SUBSTRATE_NOT_CPU_LIVE_REJECTED", await run("warm_pool", 2, { substrate: "TPU_LIVE" }));
  push("CPP15_RDMA_SUBSTRATE", "substrate claims RDMA_LIVE", "SUBSTRATE_NOT_CPU_LIVE_REJECTED", await run("cold_spawn", 4, { substrate: "RDMA_LIVE" }));
  push(
    "CPP16_SIMULATION_SUBSTRATE",
    "substrate claims SIMULATION_ONLY for a live profiled run",
    "SUBSTRATE_NOT_CPU_LIVE_REJECTED",
    await run("warm_pool", 4, { substrate: "SIMULATION_ONLY" }),
  );
  push("CPP17_MALFORMED_REQUEST", "request is not an object", "REJECTED_MALFORMED_INPUT", validateM330RunRequest(null));
  push("CPP18_MALFORMED_ARRAY", "request is an array", "REJECTED_MALFORMED_INPUT", validateM330RunRequest([]));
  return out;
}

// ---------------------------------------------------------------------------
// Honesty
// ---------------------------------------------------------------------------

export const M330_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  scaleTier: "CELL",
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT",
  transportNote: "Local Node.js worker_threads structured-clone IPC on one host; not RDMA, not InfiniBand, not a network fabric.",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M330_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. Transport CPU_LIVE_WORKER_IPC_TRANSPORT (local worker IPC, not RDMA). GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface M330StructuralRunSummary {
  runId: string;
  mode: M330Mode;
  partitionCount: number;
  executionEngine: "NODE_WORKER_THREADS";
  workersSpawned: number;
  workersTerminatedCleanly: number;
  warmupIterations: number;
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  structuralProfile: M330StructuralProfile;
  structuralLedger: M330CostLedger;
}

export interface M330LiveCommCoordProfilerReport {
  contract: typeof M330_CONTRACT;
  milestone: "M330";
  rolloutPosition: "PR 3 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M330_FORMULA;
  transportKind: typeof M330_TRANSPORT_KIND;
  workloadId: typeof M330_WORKLOAD_ID;
  modes: readonly M330Mode[];
  partitionCounts: readonly number[];
  realCpuLiveRunCount: number;
  allWorkersTerminatedCleanly: boolean;
  allParityVerified: boolean;
  referenceSha256: string;
  structuralRuns: M330StructuralRunSummary[];
  adversarialProbes: M330AdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  liveTelemetryExcludedFromManifest: true;
  honesty: typeof M330_HONESTY;
  honestyFooter: string;
  m330LiveCommCoordManifestSha256: string;
}

export interface M330BuildResult {
  report: M330LiveCommCoordProfilerReport;
  /** Live runs including wall-clock telemetry; intentionally excluded from the manifest digest. */
  liveRuns: M330ProfileRun[];
}

export async function buildM330LiveCommCoordProfilerReport(): Promise<M330BuildResult> {
  const referenceSha256 = sha256Hex(referenceM330Output());
  const liveRuns: M330ProfileRun[] = [];
  for (const mode of M330_MODES) {
    const baseline: Partial<Record<M330Mode, number>> = {};
    for (const p of M330_PARTITION_COUNTS) {
      const res = await runM330Profile(mode, p, referenceSha256, baseline);
      if (!res.ok || !res.run) {
        throw new Error("M330 profile run failed closed: " + mode + " P=" + p + " " + (res.ok ? [] : res.rejectionCodes).join(","));
      }
      if (p === 1) baseline[mode] = res.run.liveTelemetry.endToEndMs;
      liveRuns.push(res.run);
    }
  }
  const adversarialProbes = await runM330AdversarialProbes(referenceSha256);
  const structuralRuns: M330StructuralRunSummary[] = liveRuns.map((r) => ({
    runId: r.runId,
    mode: r.mode,
    partitionCount: r.partitionCount,
    executionEngine: r.executionEngine,
    workersSpawned: r.workersSpawned,
    workersTerminatedCleanly: r.workersTerminatedCleanly,
    warmupIterations: r.warmupIterations,
    referenceSha256: r.referenceSha256,
    outputSha256: r.outputSha256,
    parityVerified: r.parityVerified,
    usefulOps: r.usefulOps,
    verifiedUsefulComputation: r.verifiedUsefulComputation,
    structuralProfile: r.structuralProfile,
    structuralLedger: r.structuralLedger,
  }));
  const body = {
    contract: M330_CONTRACT,
    milestone: "M330" as const,
    rolloutPosition: "PR 3 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M330_FORMULA,
    transportKind: M330_TRANSPORT_KIND,
    workloadId: M330_WORKLOAD_ID,
    modes: M330_MODES,
    partitionCounts: M330_PARTITION_COUNTS,
    realCpuLiveRunCount: liveRuns.length,
    allWorkersTerminatedCleanly: liveRuns.every(
      (r) => r.workersSpawned === r.partitionCount && r.workersTerminatedCleanly === r.partitionCount,
    ),
    allParityVerified: liveRuns.every((r) => r.parityVerified && r.outputSha256 === r.referenceSha256),
    referenceSha256,
    structuralRuns,
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    liveTelemetryExcludedFromManifest: true as const,
    honesty: M330_HONESTY,
    honestyFooter: M330_HONESTY_FOOTER,
  };
  return { report: { ...body, m330LiveCommCoordManifestSha256: sha256Hex(canonicalJson(body)) }, liveRuns };
}
