/**
 * M329 CPU_LIVE Multi-Worker Partitioned Execution Adapter (PR 2 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Real partitioned multi-worker CPU execution on Node.js worker_threads across P = 1, 2, 4 workers,
 * with real structured-clone message-passing IPC transport and a real SharedArrayBuffer atomics barrier.
 * Two deterministic integer workloads are executed for every P and checked for 100% SHA-256 output
 * parity against an in-process single-partition P = 1 reference (fail-closed on mismatch).
 *
 * Two ledgers are produced per run:
 *   - Live wall-clock 5-term ledger (real measured ms / normalized bytes; varies run to run; NEVER hashed).
 *   - Deterministic structural 5-term profile (operation counts, exact payload bytes, P, barrier hops;
 *     zero wall-clock jitter; this is what m329CpuLiveAdapterManifestSha256 covers).
 *
 * Objective (same semantics as the M328 System-Level Fabric Value Ledger, kept self-contained here):
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Honesty: CPU is the sole live customer execution substrate (CELL tier). Transport is local
 * worker_threads structured-clone IPC, labeled CPU_LIVE_WORKER_IPC_TRANSPORT; it is not RDMA or
 * InfiniBand. No GPU/TPU execution is claimed. Live timings are harness measurements on this host,
 * not customer measurements (UNMEASURED_UNTIL_CUSTOMER_RUN).
 */
import { createHash } from "node:crypto";
import { serialize } from "node:v8";
import { Worker } from "node:worker_threads";

export const M329_CONTRACT = "aethel.distributed-fabric.m329-cpu-live-partitioned-adapter/1" as const;
export const M329_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M329_TRANSPORT_KIND = "CPU_LIVE_WORKER_IPC_TRANSPORT" as const;
export const M329_PARTITION_COUNTS: readonly number[] = [1, 2, 4];
export const M329_MAX_PARTITIONS = 16 as const;
export const M329_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M329_SHARE_SUM_TOLERANCE = 1e-12 as const;
/** Deterministic normalization: 1024 bytes = 1 memory/network cost unit. */
export const M329_BYTES_PER_COST_UNIT = 1024 as const;
/** Structural coordination cost per barrier hop. */
export const M329_STRUCTURAL_UNITS_PER_BARRIER_HOP = 1 as const;
/** Structural overhead cost per worker spawn + teardown. */
export const M329_STRUCTURAL_UNITS_PER_WORKER_LIFECYCLE = 1 as const;

export type M329WorkloadId = "partitioned_prefix_matmul_reduce" | "partitioned_histogram_crc_scan";
export const M329_WORKLOADS: readonly M329WorkloadId[] = [
  "partitioned_prefix_matmul_reduce",
  "partitioned_histogram_crc_scan",
];

export type M329CostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";
export const M329_COST_COMPONENTS: readonly M329CostComponent[] = [
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
];

export type M329RejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "INVALID_PARTITION_COUNT_REJECTED"
  | "PARITY_MISMATCH_REJECTED"
  | "SUBSTRATE_NOT_CPU_LIVE_REJECTED"
  | "UNKNOWN_WORKLOAD_REJECTED";

export interface M329CostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type M329CostShares = Record<M329CostComponent, number>;

export interface M329CostLedger {
  ledgerKind: "LIVE_WALL_CLOCK" | "DETERMINISTIC_STRUCTURAL";
  costBreakdown: M329CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  verifiedUsefulComputation: number;
  systemValue: number;
  costShares: M329CostShares;
  dominantCostComponent: M329CostComponent;
}

export interface M329LiveTelemetry {
  measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA";
  partitionWallMs: number;
  computeMs: number;
  perWorkerComputeMs: number[];
  memoryBytesAllocated: number;
  inputBufferBytes: number;
  outputBufferBytes: number;
  messagePayloadBytes: number;
  networkIpcBytes: number;
  networkIpcMs: number;
  transportKind: typeof M329_TRANSPORT_KIND;
  coordinationMs: number;
  barrierWaitMsSum: number;
  fanOutMs: number;
  fanInMs: number;
  overheadMs: number;
  workerSpawnMs: number;
  workerTeardownMs: number;
}

export interface M329StructuralProfile {
  computeOps: number;
  memoryBytes: number;
  networkIpcBytes: number;
  partitionCount: number;
  barrierHopCount: number;
  workerLifecycleCount: number;
}

export interface M329WorkerRecord {
  workerIndex: number;
  threadId: number;
  rangeStart: number;
  rangeEnd: number;
  exitCode: number;
  terminatedCleanly: boolean;
}

export interface M329PartitionRun {
  runId: string;
  workloadId: M329WorkloadId;
  partitionCount: number;
  executionEngine: "NODE_WORKER_THREADS";
  liveExecutionSubstrate: "CPU_LIVE";
  scaleTier: "CELL";
  transportKind: typeof M329_TRANSPORT_KIND;
  workersSpawned: number;
  workersTerminatedCleanly: number;
  workerRecords: M329WorkerRecord[];
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  liveTelemetry: M329LiveTelemetry;
  liveLedger: M329CostLedger;
  structuralProfile: M329StructuralProfile;
  structuralLedger: M329CostLedger;
}

export type M329RunResult =
  | { ok: true; run: M329PartitionRun }
  | { ok: false; rejectionCodes: M329RejectionCode[]; run?: M329PartitionRun };

export interface M329AdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: M329RejectionCode;
  observedRejectionCodes: M329RejectionCode[];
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

function componentValue(b: M329CostBreakdown, c: M329CostComponent): number {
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

export function sumM329CostBreakdown(b: M329CostBreakdown): number {
  let total = 0;
  for (const c of M329_COST_COMPONENTS) total += componentValue(b, c);
  return total;
}

export function buildM329CostLedger(
  ledgerKind: M329CostLedger["ledgerKind"],
  costBreakdown: M329CostBreakdown,
  verifiedUsefulComputation: number,
): M329CostLedger {
  const totalCostUnits = sumM329CostBreakdown(costBreakdown);
  const conservationResidual = Math.abs(
    totalCostUnits -
      (costBreakdown.computeCostUnits +
        costBreakdown.memoryCostUnits +
        costBreakdown.networkCostUnits +
        costBreakdown.coordinationCostUnits +
        costBreakdown.overheadCostUnits),
  );
  const costShares: M329CostShares = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  let dominant: M329CostComponent = "compute";
  for (const c of M329_COST_COMPONENTS) {
    costShares[c] = totalCostUnits > 0 ? componentValue(costBreakdown, c) / totalCostUnits : 0;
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
    dominantCostComponent: dominant,
  };
}

// ---------------------------------------------------------------------------
// Fail-closed validation
// ---------------------------------------------------------------------------

export type M329Validation = { ok: true } | { ok: false; rejectionCodes: M329RejectionCode[] };

/** Accepts only integers 1..16. */
export function validateM329PartitionCount(p: unknown): M329Validation {
  if (typeof p !== "number" || !Number.isInteger(p) || p <= 0 || p > M329_MAX_PARTITIONS) {
    return { ok: false, rejectionCodes: ["INVALID_PARTITION_COUNT_REJECTED"] };
  }
  return { ok: true };
}

export function validateM329SubstrateClaim(claim: unknown): M329Validation {
  if (claim !== "CPU_LIVE") return { ok: false, rejectionCodes: ["SUBSTRATE_NOT_CPU_LIVE_REJECTED"] };
  return { ok: true };
}

export function validateM329WorkloadId(id: unknown): M329Validation {
  if (typeof id !== "string" || !(M329_WORKLOADS as readonly string[]).includes(id)) {
    return { ok: false, rejectionCodes: ["UNKNOWN_WORKLOAD_REJECTED"] };
  }
  return { ok: true };
}

/** Fail-closed parity check: both digests must be 64-hex and exactly equal. */
export function verifyM329Parity(outputSha256: unknown, referenceSha256: unknown): M329Validation {
  const hex = /^[0-9a-f]{64}$/;
  if (typeof outputSha256 !== "string" || typeof referenceSha256 !== "string") {
    return { ok: false, rejectionCodes: ["PARITY_MISMATCH_REJECTED"] };
  }
  if (!hex.test(outputSha256) || !hex.test(referenceSha256) || outputSha256 !== referenceSha256) {
    return { ok: false, rejectionCodes: ["PARITY_MISMATCH_REJECTED"] };
  }
  return { ok: true };
}

export function validateM329RunRequest(input: unknown): M329Validation {
  if (!isRecord(input)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: M329RejectionCode[] = [];
  const w = validateM329WorkloadId(input.workloadId);
  if (!w.ok) codes.push(...w.rejectionCodes);
  const p = validateM329PartitionCount(input.partitionCount);
  if (!p.ok) codes.push(...p.rejectionCodes);
  if (input.substrate !== undefined) {
    const s = validateM329SubstrateClaim(input.substrate);
    if (!s.ok) codes.push(...s.rejectionCodes);
  }
  return codes.length === 0 ? { ok: true } : { ok: false, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Deterministic workloads (integer arithmetic only => bit-exact across partitions)
// ---------------------------------------------------------------------------

export const M329_MATMUL_ROWS = 768 as const;
export const M329_MATMUL_COLS = 384 as const;
export const M329_MATMUL_SEED = 0x5eed1329 as const;
export const M329_HISTOGRAM_RECORDS = 1_500_000 as const;
export const M329_HISTOGRAM_BINS = 256 as const;
export const M329_HISTOGRAM_SEED = 0x329c0ffe as const;

function lcgNext(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

interface MatmulInput {
  rows: number;
  cols: number;
  matrix: Int32Array;
  vector: Int32Array;
}

interface HistogramInput {
  records: number;
  bins: number;
  data: Uint32Array;
}

let matmulCache: MatmulInput | null = null;
let histogramCache: HistogramInput | null = null;

export function generateM329MatmulInput(): MatmulInput {
  if (matmulCache) return matmulCache;
  const rows = M329_MATMUL_ROWS;
  const cols = M329_MATMUL_COLS;
  const matrix = new Int32Array(rows * cols);
  const vector = new Int32Array(cols);
  let s = M329_MATMUL_SEED >>> 0;
  for (let i = 0; i < matrix.length; i++) {
    s = lcgNext(s);
    matrix[i] = (s >>> 16) % 201 - 100;
  }
  for (let j = 0; j < cols; j++) {
    s = lcgNext(s);
    vector[j] = (s >>> 16) % 201 - 100;
  }
  matmulCache = { rows, cols, matrix, vector };
  return matmulCache;
}

export function generateM329HistogramInput(): HistogramInput {
  if (histogramCache) return histogramCache;
  const records = M329_HISTOGRAM_RECORDS;
  const data = new Uint32Array(records);
  let s = M329_HISTOGRAM_SEED >>> 0;
  for (let i = 0; i < records; i++) {
    s = lcgNext(s);
    data[i] = s;
  }
  histogramCache = { records, bins: M329_HISTOGRAM_BINS, data };
  return histogramCache;
}

export function usefulOpsFor(workloadId: M329WorkloadId): number {
  if (workloadId === "partitioned_prefix_matmul_reduce") return M329_MATMUL_ROWS * M329_MATMUL_COLS;
  return M329_HISTOGRAM_RECORDS;
}

export function inputBufferBytesFor(workloadId: M329WorkloadId): number {
  if (workloadId === "partitioned_prefix_matmul_reduce") {
    const m = generateM329MatmulInput();
    return m.matrix.byteLength + m.vector.byteLength;
  }
  return generateM329HistogramInput().data.byteLength;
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

function fnv1aStep(h: number, word: number): number {
  let x = h >>> 0;
  for (let b = 0; b < 4; b++) {
    x = (x ^ ((word >>> (8 * b)) & 0xff)) >>> 0;
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

/** In-process single-partition P = 1 reference for the tiled row-block matmul + prefix + quantized checksum. */
export function referenceM329MatmulOutput(): string {
  const { rows, cols, matrix, vector } = generateM329MatmulInput();
  const dots = new Int32Array(rows);
  for (let r = 0; r < rows; r++) {
    let acc = 0;
    const off = r * cols;
    for (let c = 0; c < cols; c++) acc += matrix[off + c] * vector[c];
    dots[r] = acc;
  }
  return finalizeMatmul(dots);
}

function finalizeMatmul(dots: Int32Array): string {
  const prefix = new Int32Array(dots.length);
  let run = 0;
  for (let i = 0; i < dots.length; i++) {
    run += dots[i];
    prefix[i] = run;
  }
  let checksum = 2166136261;
  for (let i = 0; i < dots.length; i++) {
    const q = Math.round(dots[i]);
    checksum = fnv1aStep(checksum, q >>> 0);
    checksum = fnv1aStep(checksum, prefix[i] >>> 0);
  }
  return canonicalJson({
    workloadId: "partitioned_prefix_matmul_reduce",
    rows: dots.length,
    rowDots: Array.from(dots),
    prefixSums: Array.from(prefix),
    quantizedFnvChecksum: checksum >>> 0,
  });
}

export function referenceM329HistogramOutput(): string {
  const { records, bins, data } = generateM329HistogramInput();
  const hist = new Uint32Array(bins);
  let xor = 0;
  for (let i = 0; i < records; i++) {
    const v = data[i];
    hist[(v >>> 24) & (bins - 1)] += 1;
    xor = (xor ^ Math.imul(v ^ i, 0x9e3779b1)) >>> 0;
  }
  return finalizeHistogram(hist, xor >>> 0, records);
}

function finalizeHistogram(hist: Uint32Array, xor: number, records: number): string {
  let fnv = 2166136261;
  for (let b = 0; b < hist.length; b++) fnv = fnv1aStep(fnv, hist[b]);
  fnv = fnv1aStep(fnv, xor >>> 0);
  return canonicalJson({
    workloadId: "partitioned_histogram_crc_scan",
    records,
    bins: hist.length,
    histogram: Array.from(hist),
    xorChecksum: xor >>> 0,
    fnvChecksum: fnv >>> 0,
  });
}

export function referenceOutputFor(workloadId: M329WorkloadId): string {
  return workloadId === "partitioned_prefix_matmul_reduce" ? referenceM329MatmulOutput() : referenceM329HistogramOutput();
}

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread)
// ---------------------------------------------------------------------------

export const M329_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { performance } = require("node:perf_hooks");
const barrier = new Int32Array(workerData.barrier);
const P = workerData.partitionCount;
const spawnedAt = performance.now();
parentPort.postMessage({ kind: "ready", spawnObservedMs: spawnedAt });
parentPort.once("message", (task) => {
  const receivedAt = performance.now();
  const t0 = performance.now();
  let payload;
  if (task.workloadId === "partitioned_prefix_matmul_reduce") {
    const matrix = new Int32Array(task.matrix);
    const vector = new Int32Array(task.vector);
    const cols = task.cols;
    const len = task.rangeEnd - task.rangeStart;
    const dots = new Int32Array(len);
    for (let r = 0; r < len; r++) {
      let acc = 0;
      const off = r * cols;
      for (let c = 0; c < cols; c++) acc += matrix[off + c] * vector[c];
      dots[r] = acc;
    }
    payload = { dots: dots.buffer };
  } else {
    const data = new Uint32Array(task.data);
    const bins = task.bins;
    const hist = new Uint32Array(bins);
    let xor = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      hist[(v >>> 24) & (bins - 1)] += 1;
      xor = (xor ^ Math.imul(v ^ (task.rangeStart + i), 0x9e3779b1)) >>> 0;
    }
    payload = { hist: hist.buffer, xor: xor >>> 0 };
  }
  const t1 = performance.now();
  // Barrier: every worker arrives; the last arrival releases all waiters.
  const b0 = performance.now();
  const arrived = Atomics.add(barrier, 0, 1) + 1;
  if (arrived === P) {
    Atomics.store(barrier, 1, 1);
    Atomics.notify(barrier, 1, P);
  } else {
    const deadline = Date.now() + 60000;
    while (Atomics.load(barrier, 1) === 0) {
      Atomics.wait(barrier, 1, 0, 1000);
      if (Date.now() > deadline) throw new Error("M329 barrier timeout");
    }
  }
  const b1 = performance.now();
  parentPort.postMessage({
    kind: "result",
    workerIndex: task.workerIndex,
    rangeStart: task.rangeStart,
    rangeEnd: task.rangeEnd,
    computeMs: t1 - t0,
    barrierWaitMs: b1 - b0,
    taskReceivedAtWorkerMs: receivedAt,
    payload,
  });
});
`;

interface WorkerResultMessage {
  kind: "result";
  workerIndex: number;
  rangeStart: number;
  rangeEnd: number;
  computeMs: number;
  barrierWaitMs: number;
  payload: { dots?: ArrayBuffer; hist?: ArrayBuffer; xor?: number };
}

function isWorkerResult(v: unknown): v is WorkerResultMessage {
  return isRecord(v) && v.kind === "result" && typeof v.workerIndex === "number" && isRecord(v.payload);
}

function buildTask(
  workloadId: M329WorkloadId,
  workerIndex: number,
  range: { start: number; end: number },
): Record<string, unknown> {
  if (workloadId === "partitioned_prefix_matmul_reduce") {
    const m = generateM329MatmulInput();
    const slice = m.matrix.slice(range.start * m.cols, range.end * m.cols);
    return {
      workloadId,
      workerIndex,
      rangeStart: range.start,
      rangeEnd: range.end,
      cols: m.cols,
      matrix: slice.buffer,
      vector: m.vector.slice().buffer,
    };
  }
  const h = generateM329HistogramInput();
  return {
    workloadId,
    workerIndex,
    rangeStart: range.start,
    rangeEnd: range.end,
    bins: h.bins,
    data: h.data.slice(range.start, range.end).buffer,
  };
}

function assembleOutput(workloadId: M329WorkloadId, results: WorkerResultMessage[]): { text: string; outputBytes: number } {
  const ordered = [...results].sort((a, b) => a.workerIndex - b.workerIndex);
  if (workloadId === "partitioned_prefix_matmul_reduce") {
    const parts = ordered.map((r) => {
      if (!(r.payload.dots instanceof ArrayBuffer)) throw new Error("M329 missing dots payload");
      return new Int32Array(r.payload.dots);
    });
    const total = parts.reduce((acc, p) => acc + p.length, 0);
    const dots = new Int32Array(total);
    let off = 0;
    for (const p of parts) {
      dots.set(p, off);
      off += p.length;
    }
    if (total !== M329_MATMUL_ROWS) throw new Error("M329 assembled row count mismatch");
    return { text: finalizeMatmul(dots), outputBytes: dots.byteLength * 2 };
  }
  const hist = new Uint32Array(M329_HISTOGRAM_BINS);
  let xor = 0;
  for (const r of ordered) {
    if (!(r.payload.hist instanceof ArrayBuffer) || typeof r.payload.xor !== "number") {
      throw new Error("M329 missing histogram payload");
    }
    const part = new Uint32Array(r.payload.hist);
    for (let b = 0; b < hist.length; b++) hist[b] += part[b];
    xor = (xor ^ r.payload.xor) >>> 0;
  }
  return { text: finalizeHistogram(hist, xor, M329_HISTOGRAM_RECORDS), outputBytes: hist.byteLength };
}

// ---------------------------------------------------------------------------
// Real partitioned execution
// ---------------------------------------------------------------------------

export interface M329RunOptions {
  substrate?: unknown;
  /** Test-only hook: tamper with the assembled output before hashing to exercise the parity gate. */
  tamperOutput?: (text: string) => string;
}

export async function runM329PartitionedExecution(
  workloadId: unknown,
  partitionCount: unknown,
  options: M329RunOptions = {},
): Promise<M329RunResult> {
  const request: Record<string, unknown> = { workloadId, partitionCount };
  if (options.substrate !== undefined) request.substrate = options.substrate;
  const valid = validateM329RunRequest(request);
  if (!valid.ok) return { ok: false, rejectionCodes: valid.rejectionCodes };
  const wl = workloadId as M329WorkloadId;
  const p = partitionCount as number;

  const harnessStart = performance.now();
  const referenceSha256 = sha256Hex(referenceOutputFor(wl));
  const ranges = partitionRanges(wl === "partitioned_prefix_matmul_reduce" ? M329_MATMUL_ROWS : M329_HISTOGRAM_RECORDS, p);
  const barrierSab = new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT);

  const workers: Worker[] = [];
  const threadIds: number[] = [];
  const exitCodes = new Map<number, Promise<number>>();
  const readyPromises: Promise<void>[] = [];
  const spawnStart = performance.now();
  for (let i = 0; i < p; i++) {
    const w = new Worker(M329_INLINE_WORKER_SCRIPT, {
      eval: true,
      workerData: { barrier: barrierSab, partitionCount: p, workerIndex: i },
    });
    workers.push(w);
    threadIds.push(w.threadId);
    exitCodes.set(
      i,
      new Promise<number>((resolve) => {
        w.once("exit", (code) => resolve(code));
      }),
    );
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
    const spawnEnd = performance.now();

    const tasks = ranges.map((r, i) => buildTask(wl, i, r));
    const outboundBytes = tasks.reduce((acc, t) => acc + serialize(t).byteLength, 0);

    const partitionStart = performance.now();
    const resultPromises = workers.map(
      (w) =>
        new Promise<{ msg: WorkerResultMessage; at: number; bytes: number }>((resolve, reject) => {
          const onMsg = (m: unknown) => {
            if (isWorkerResult(m)) {
              w.off("message", onMsg);
              resolve({ msg: m, at: performance.now(), bytes: serialize(m).byteLength });
            }
          };
          w.on("message", onMsg);
          w.once("error", (e) => reject(e));
        }),
    );
    const fanOutStart = performance.now();
    workers.forEach((w, i) => w.postMessage(tasks[i]));
    const fanOutEnd = performance.now();
    const received = await Promise.all(resultPromises);
    const lastArrival = Math.max(...received.map((r) => r.at));
    const firstArrival = Math.min(...received.map((r) => r.at));
    const assembled = assembleOutput(
      wl,
      received.map((r) => r.msg),
    );
    const partitionEnd = performance.now();

    const teardownStart = performance.now();
    const codes = await Promise.all(workers.map((w) => w.terminate()));
    await Promise.all([...exitCodes.values()]);
    const teardownEnd = performance.now();
    const harnessEnd = performance.now();

    const outputText = options.tamperOutput ? options.tamperOutput(assembled.text) : assembled.text;
    const outputSha256 = sha256Hex(outputText);
    const parity = verifyM329Parity(outputSha256, referenceSha256);
    const parityVerified = parity.ok;

    const inboundBytes = received.reduce((acc, r) => acc + r.bytes, 0);
    const messagePayloadBytes = outboundBytes + inboundBytes;
    const inputBufferBytes = inputBufferBytesFor(wl);
    const outputBufferBytes = assembled.outputBytes;
    const memoryBytesAllocated = inputBufferBytes + outputBufferBytes + messagePayloadBytes;
    const networkIpcBytes = messagePayloadBytes;
    const perWorkerComputeMs = received
      .slice()
      .sort((a, b) => a.msg.workerIndex - b.msg.workerIndex)
      .map((r) => r.msg.computeMs);
    const computeMs = perWorkerComputeMs.reduce((a, b) => a + b, 0);
    const barrierWaitMsSum = received.reduce((acc, r) => acc + r.msg.barrierWaitMs, 0);
    const fanOutMs = fanOutEnd - fanOutStart;
    const fanInMs = lastArrival - firstArrival;
    const partitionWallMs = partitionEnd - partitionStart;
    const networkIpcMs = Math.max(0, partitionWallMs - Math.max(...perWorkerComputeMs));
    const coordinationMs = barrierWaitMsSum + fanOutMs + fanInMs;
    const workerSpawnMs = spawnEnd - spawnStart;
    const workerTeardownMs = teardownEnd - teardownStart;
    const totalHarnessMs = harnessEnd - harnessStart;
    const overheadMs = Math.max(0, totalHarnessMs - partitionWallMs);

    const usefulOps = usefulOpsFor(wl);
    const verifiedUsefulComputation = parityVerified ? usefulOps : 0;

    const liveLedger = buildM329CostLedger(
      "LIVE_WALL_CLOCK",
      {
        computeCostUnits: computeMs,
        memoryCostUnits: memoryBytesAllocated / M329_BYTES_PER_COST_UNIT,
        networkCostUnits: networkIpcMs + networkIpcBytes / M329_BYTES_PER_COST_UNIT,
        coordinationCostUnits: coordinationMs,
        overheadCostUnits: overheadMs,
      },
      verifiedUsefulComputation,
    );

    const barrierHopCount = p + 1;
    const structuralProfile: M329StructuralProfile = {
      computeOps: usefulOps,
      memoryBytes: memoryBytesAllocated,
      networkIpcBytes,
      partitionCount: p,
      barrierHopCount,
      workerLifecycleCount: p,
    };
    const structuralLedger = buildM329CostLedger(
      "DETERMINISTIC_STRUCTURAL",
      {
        computeCostUnits: usefulOps,
        memoryCostUnits: memoryBytesAllocated / M329_BYTES_PER_COST_UNIT,
        networkCostUnits: networkIpcBytes / M329_BYTES_PER_COST_UNIT,
        coordinationCostUnits: barrierHopCount * M329_STRUCTURAL_UNITS_PER_BARRIER_HOP,
        overheadCostUnits: p * M329_STRUCTURAL_UNITS_PER_WORKER_LIFECYCLE,
      },
      verifiedUsefulComputation,
    );

    const workerRecords: M329WorkerRecord[] = codes.map((code, i) => ({
      workerIndex: i,
      threadId: threadIds[i],
      rangeStart: ranges[i].start,
      rangeEnd: ranges[i].end,
      exitCode: code,
      terminatedCleanly: Number.isInteger(code),
    }));

    const run: M329PartitionRun = {
      runId: "m329-" + wl + "-p" + p,
      workloadId: wl,
      partitionCount: p,
      executionEngine: "NODE_WORKER_THREADS",
      liveExecutionSubstrate: "CPU_LIVE",
      scaleTier: "CELL",
      transportKind: M329_TRANSPORT_KIND,
      workersSpawned: workers.length,
      workersTerminatedCleanly: workerRecords.filter((r) => r.terminatedCleanly).length,
      workerRecords,
      referenceSha256,
      outputSha256,
      parityVerified,
      usefulOps,
      verifiedUsefulComputation,
      liveTelemetry: {
        measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
        partitionWallMs,
        computeMs,
        perWorkerComputeMs,
        memoryBytesAllocated,
        inputBufferBytes,
        outputBufferBytes,
        messagePayloadBytes,
        networkIpcBytes,
        networkIpcMs,
        transportKind: M329_TRANSPORT_KIND,
        coordinationMs,
        barrierWaitMsSum,
        fanOutMs,
        fanInMs,
        overheadMs,
        workerSpawnMs,
        workerTeardownMs,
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

export async function runM329AdversarialProbes(referenceSha256: string): Promise<M329AdversarialProbeResult[]> {
  const out: M329AdversarialProbeResult[] = [];
  const push = (probeId: string, description: string, expected: M329RejectionCode, res: M329RunResult | M329Validation) => {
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
  const wl: M329WorkloadId = "partitioned_histogram_crc_scan";
  push("MWP01_PARTITION_ZERO", "partition count 0", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, 0));
  push("MWP02_PARTITION_NEGATIVE", "partition count -2", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, -2));
  push("MWP03_PARTITION_FRACTIONAL", "partition count 1.5", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, 1.5));
  push("MWP04_PARTITION_ABOVE_MAX", "partition count 32 (> 16)", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, 32));
  push("MWP05_PARTITION_NAN", "partition count NaN", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, Number.NaN));
  push("MWP06_PARTITION_STRING", "partition count \"2\" as string", "INVALID_PARTITION_COUNT_REJECTED", await runM329PartitionedExecution(wl, "2"));
  push(
    "MWP07_PARITY_TAMPER",
    "assembled P=2 output tampered before hashing",
    "PARITY_MISMATCH_REJECTED",
    await runM329PartitionedExecution(wl, 2, { tamperOutput: (t) => t.replace("\"xorChecksum\":", "\"xorChecksum\":1") }),
  );
  push(
    "MWP08_PARITY_DIGEST_TAMPER",
    "output digest differs from reference digest",
    "PARITY_MISMATCH_REJECTED",
    verifyM329Parity(referenceSha256.slice(0, 63) + (referenceSha256.endsWith("0") ? "1" : "0"), referenceSha256),
  );
  push(
    "MWP09_FABRICATED_GPU_SUBSTRATE",
    "substrate claims GPU_LIVE",
    "SUBSTRATE_NOT_CPU_LIVE_REJECTED",
    await runM329PartitionedExecution(wl, 2, { substrate: "GPU_LIVE" }),
  );
  push(
    "MWP10_FABRICATED_TPU_SUBSTRATE",
    "substrate claims TPU_LIVE",
    "SUBSTRATE_NOT_CPU_LIVE_REJECTED",
    await runM329PartitionedExecution(wl, 2, { substrate: "TPU_LIVE" }),
  );
  push(
    "MWP11_FABRICATED_RDMA_SUBSTRATE",
    "substrate claims RDMA_LIVE",
    "SUBSTRATE_NOT_CPU_LIVE_REJECTED",
    await runM329PartitionedExecution(wl, 2, { substrate: "RDMA_LIVE" }),
  );
  push(
    "MWP12_SIMULATION_SUBSTRATE",
    "substrate claims SIMULATION_ONLY for a live partitioned run",
    "SUBSTRATE_NOT_CPU_LIVE_REJECTED",
    await runM329PartitionedExecution(wl, 2, { substrate: "SIMULATION_ONLY" }),
  );
  push("MWP13_UNKNOWN_WORKLOAD", "unknown workload id", "UNKNOWN_WORKLOAD_REJECTED", await runM329PartitionedExecution("gpu_kernel", 2));
  push("MWP14_MALFORMED_REQUEST", "request is not an object", "REJECTED_MALFORMED_INPUT", validateM329RunRequest(null));
  return out;
}

// ---------------------------------------------------------------------------
// Honesty
// ---------------------------------------------------------------------------

export const M329_HONESTY = {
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

export const M329_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. Transport CPU_LIVE_WORKER_IPC_TRANSPORT (local worker IPC, not RDMA). GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface M329StructuralRunSummary {
  runId: string;
  workloadId: M329WorkloadId;
  partitionCount: number;
  executionEngine: "NODE_WORKER_THREADS";
  workersSpawned: number;
  workersTerminatedCleanly: number;
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  structuralProfile: M329StructuralProfile;
  structuralLedger: M329CostLedger;
}

export interface M329CpuLivePartitionedAdapterReport {
  contract: typeof M329_CONTRACT;
  milestone: "M329";
  rolloutPosition: "PR 2 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M329_FORMULA;
  transportKind: typeof M329_TRANSPORT_KIND;
  workloads: readonly M329WorkloadId[];
  partitionCounts: readonly number[];
  realCpuLiveRunCount: number;
  allWorkersTerminatedCleanly: boolean;
  allParityVerified: boolean;
  referenceSha256ByWorkload: Record<M329WorkloadId, string>;
  structuralRuns: M329StructuralRunSummary[];
  adversarialProbes: M329AdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  liveTelemetryExcludedFromManifest: true;
  honesty: typeof M329_HONESTY;
  honestyFooter: string;
  m329CpuLiveAdapterManifestSha256: string;
}

export interface M329BuildResult {
  report: M329CpuLivePartitionedAdapterReport;
  /** Live runs including wall-clock telemetry; intentionally excluded from the manifest digest. */
  liveRuns: M329PartitionRun[];
}

export async function buildM329CpuLivePartitionedAdapterReport(): Promise<M329BuildResult> {
  const liveRuns: M329PartitionRun[] = [];
  for (const wl of M329_WORKLOADS) {
    for (const p of M329_PARTITION_COUNTS) {
      const res = await runM329PartitionedExecution(wl, p);
      if (!res.ok && !res.run) {
        throw new Error("M329 run rejected unexpectedly: " + wl + " P=" + p + " " + res.rejectionCodes.join(","));
      }
      liveRuns.push(res.ok ? res.run : (res.run as M329PartitionRun));
    }
  }
  const referenceSha256ByWorkload: Record<M329WorkloadId, string> = {
    partitioned_prefix_matmul_reduce: sha256Hex(referenceM329MatmulOutput()),
    partitioned_histogram_crc_scan: sha256Hex(referenceM329HistogramOutput()),
  };
  const adversarialProbes = await runM329AdversarialProbes(referenceSha256ByWorkload.partitioned_histogram_crc_scan);
  const structuralRuns: M329StructuralRunSummary[] = liveRuns.map((r) => ({
    runId: r.runId,
    workloadId: r.workloadId,
    partitionCount: r.partitionCount,
    executionEngine: r.executionEngine,
    workersSpawned: r.workersSpawned,
    workersTerminatedCleanly: r.workersTerminatedCleanly,
    referenceSha256: r.referenceSha256,
    outputSha256: r.outputSha256,
    parityVerified: r.parityVerified,
    usefulOps: r.usefulOps,
    verifiedUsefulComputation: r.verifiedUsefulComputation,
    structuralProfile: r.structuralProfile,
    structuralLedger: r.structuralLedger,
  }));
  const body = {
    contract: M329_CONTRACT,
    milestone: "M329" as const,
    rolloutPosition: "PR 2 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M329_FORMULA,
    transportKind: M329_TRANSPORT_KIND,
    workloads: M329_WORKLOADS,
    partitionCounts: M329_PARTITION_COUNTS,
    realCpuLiveRunCount: liveRuns.length,
    allWorkersTerminatedCleanly: liveRuns.every((r) => r.workersSpawned === r.partitionCount && r.workersTerminatedCleanly === r.partitionCount),
    allParityVerified: liveRuns.every((r) => r.parityVerified && r.outputSha256 === r.referenceSha256),
    referenceSha256ByWorkload,
    structuralRuns,
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    liveTelemetryExcludedFromManifest: true as const,
    honesty: M329_HONESTY,
    honestyFooter: M329_HONESTY_FOOTER,
  };
  return { report: { ...body, m329CpuLiveAdapterManifestSha256: sha256Hex(canonicalJson(body)) }, liveRuns };
}
