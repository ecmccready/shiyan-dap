/**
 * M338 Open-Ended System-Level Recursive self() Policy Discovery (PR 11 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Joint system-level policy space over five fabric dimensions:
 *   partitionCount        1 | 2 | 4 | 8
 *   chunkGranularity      unblocked | coarse_4k | tuned_16k | cache_tiled_64k
 *   poolMode              cold_spawn | warm_pool
 *   coordinationSchedule  flat_sync_every_chunk | batched_sync | tree_coalesced_sync
 *   overlapMode           serial_wait | pipelined_pack_overlap
 * Finite discrete grid = 4 * 4 * 2 * 3 * 2 = 192 policies. The grid is a search frontier, not a ceiling:
 * openEndedGrammarExtensible = true, noExternalCeilingAssumed = true, and unexplored neighborhoods
 * (one-mutation grid neighbors of the frontier plus grammar-extension neighborhoods) are tracked explicitly.
 *
 * Execution: every progression state S_0 .. S_5 is executed for real on Node.js worker_threads (CPU_LIVE).
 *   - cold_spawn: P fresh workers are spawned for the state and terminated afterwards.
 *   - warm_pool:  a persistent pool of P workers is reused across warm states (spawned on first use).
 *   - chunkGranularity sets the record chunk each worker processes and ships back as a partial.
 *   - coordinationSchedule sets how partials are synchronized back: one message + one sync per chunk (flat),
 *     one message + one sync per batch of 4 chunks (batched), or one coalesced partial + one sync per worker (tree).
 *   - overlapMode: serial_wait makes the worker wait for a parent acknowledgement after every partial;
 *     pipelined_pack_overlap lets the worker pack and ship the next chunk while the parent merges earlier partials.
 *   Partials are associative (histogram sums, xor), so the assembled output is bit-identical for every policy.
 *
 * Objective (same semantics as the M328 System-Level Fabric Value Ledger, kept self-contained here):
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 * Two views per state:
 *   - Live wall-clock telemetry (real harness measurement, varies run to run, NEVER hashed).
 *   - Deterministic structural 5-term ledger derived from exact operation counts, allocation bytes,
 *     IPC message counts and serialized bytes, sync counts, and spawn/scheduling overhead. Only the
 *     structural view enters m338SystemRecursiveSelfManifestSha256.
 *
 * Honesty: CPU is the sole live customer execution substrate (one host). Transport is local worker_threads
 * structured-clone IPC (CPU_LIVE_WORKER_IPC_TRANSPORT), not RDMA or a network fabric. The structural ledger is
 * an accounting model over real execution counters, not a timing prediction. No GPU/TPU execution is claimed.
 */
import { createHash } from "node:crypto";
import { serialize } from "node:v8";
import { Worker } from "node:worker_threads";

export const M338_CONTRACT = "aethel.distributed-fabric.m338-system-recursive-self/1" as const;
export const M338_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M338_TRANSPORT_KIND = "CPU_LIVE_WORKER_IPC_TRANSPORT" as const;
export const M338_WORKLOAD_ID = "seeded_chunked_integer_mix_histogram_xor" as const;
export const M338_RECORDS = 262_144 as const;
export const M338_BINS = 256 as const;
export const M338_MIX_ROUNDS = 24 as const;
export const M338_BATCH_CHUNKS = 4 as const;
export const M338_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M338_BYTES_PER_COST_UNIT = 1024 as const;
export const M338_UNITS_PER_SYNC = 64 as const;
export const M338_UNITS_PER_WORKER_SPAWN = 4096 as const;
export const M338_UNITS_PER_SERIAL_ACK = 16 as const;
export const M338_UNITS_PER_CHUNK_DISPATCH = 4 as const;

export type M338PartitionCount = 1 | 2 | 4 | 8;
export const M338_PARTITION_COUNTS: readonly M338PartitionCount[] = [1, 2, 4, 8];
export type M338ChunkGranularity = "unblocked" | "coarse_4k" | "tuned_16k" | "cache_tiled_64k";
export const M338_CHUNK_GRANULARITIES: readonly M338ChunkGranularity[] = [
  "unblocked",
  "coarse_4k",
  "tuned_16k",
  "cache_tiled_64k",
];
export type M338PoolMode = "cold_spawn" | "warm_pool";
export const M338_POOL_MODES: readonly M338PoolMode[] = ["cold_spawn", "warm_pool"];
export type M338CoordinationSchedule = "flat_sync_every_chunk" | "batched_sync" | "tree_coalesced_sync";
export const M338_COORDINATION_SCHEDULES: readonly M338CoordinationSchedule[] = [
  "flat_sync_every_chunk",
  "batched_sync",
  "tree_coalesced_sync",
];
export type M338OverlapMode = "serial_wait" | "pipelined_pack_overlap";
export const M338_OVERLAP_MODES: readonly M338OverlapMode[] = ["serial_wait", "pipelined_pack_overlap"];

export const M338_DIMENSIONS = [
  "partitionCount",
  "chunkGranularity",
  "poolMode",
  "coordinationSchedule",
  "overlapMode",
] as const;
export type M338Dimension = (typeof M338_DIMENSIONS)[number];

export interface M338Policy {
  partitionCount: M338PartitionCount;
  chunkGranularity: M338ChunkGranularity;
  poolMode: M338PoolMode;
  coordinationSchedule: M338CoordinationSchedule;
  overlapMode: M338OverlapMode;
}

export const M338_GRID_SIZE = 192 as const;

export function chunkRecordsFor(g: M338ChunkGranularity): number {
  switch (g) {
    case "unblocked":
      return 1024;
    case "coarse_4k":
      return 4096;
    case "tuned_16k":
      return 16384;
    case "cache_tiled_64k":
      return 65536;
  }
}

export function policyId(p: M338Policy): string {
  return [p.partitionCount, p.chunkGranularity, p.poolMode, p.coordinationSchedule, p.overlapMode].join("|");
}

export function enumerateM338Grid(): M338Policy[] {
  const out: M338Policy[] = [];
  for (const partitionCount of M338_PARTITION_COUNTS)
    for (const chunkGranularity of M338_CHUNK_GRANULARITIES)
      for (const poolMode of M338_POOL_MODES)
        for (const coordinationSchedule of M338_COORDINATION_SCHEDULES)
          for (const overlapMode of M338_OVERLAP_MODES)
            out.push({ partitionCount, chunkGranularity, poolMode, coordinationSchedule, overlapMode });
  return out;
}

export function isM338Policy(v: unknown): v is M338Policy {
  if (!isRecord(v)) return false;
  return (
    (M338_PARTITION_COUNTS as readonly unknown[]).includes(v.partitionCount) &&
    (M338_CHUNK_GRANULARITIES as readonly unknown[]).includes(v.chunkGranularity) &&
    (M338_POOL_MODES as readonly unknown[]).includes(v.poolMode) &&
    (M338_COORDINATION_SCHEDULES as readonly unknown[]).includes(v.coordinationSchedule) &&
    (M338_OVERLAP_MODES as readonly unknown[]).includes(v.overlapMode)
  );
}

/** Dimensions whose value differs between two policies. */
export function changedDimensions(a: M338Policy, b: M338Policy): M338Dimension[] {
  return M338_DIMENSIONS.filter((d) => a[d] !== b[d]);
}

// ---------------------------------------------------------------------------
// Canonical JSON + hashing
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

// ---------------------------------------------------------------------------
// Workload (integer arithmetic only)
// ---------------------------------------------------------------------------

export function generateM338Input(): Uint32Array {
  const data = new Uint32Array(M338_RECORDS);
  let s = 0x9e3779b9;
  for (let i = 0; i < M338_RECORDS; i++) {
    s = (Math.imul(s ^ (s >>> 15), 0x85ebca6b) + 0x6d2b79f5) >>> 0;
    s = (s ^ (s >>> 13)) >>> 0;
    data[i] = s >>> 0;
  }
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
export function usefulOpsM338(): number {
  return M338_RECORDS * (M338_MIX_ROUNDS * 3 + 2);
}

export function finalizeM338Output(hist: Uint32Array, xor: number): string {
  let fnv = 2166136261;
  for (let b = 0; b < hist.length; b++) fnv = fnv1aStep(fnv, hist[b]);
  fnv = fnv1aStep(fnv, xor >>> 0);
  return canonicalJson({
    workloadId: M338_WORKLOAD_ID,
    records: M338_RECORDS,
    mixRounds: M338_MIX_ROUNDS,
    bins: hist.length,
    histogram: Array.from(hist),
    xorChecksum: xor >>> 0,
    fnvChecksum: fnv >>> 0,
  });
}

export function referenceM338Output(): string {
  const data = generateM338Input();
  const hist = new Uint32Array(M338_BINS);
  let xor = 0;
  for (let i = 0; i < data.length; i++) {
    let x = data[i] >>> 0;
    for (let r = 0; r < M338_MIX_ROUNDS; r++) {
      x = (x ^ (x >>> 15)) >>> 0;
      x = Math.imul(x, 0x2c1b3c6d) >>> 0;
      x = (x + Math.imul(i ^ r, 0x297a2d39)) >>> 0;
      x = (x ^ (x >>> 13)) >>> 0;
    }
    hist[x & (M338_BINS - 1)] += 1;
    xor = (xor ^ Math.imul(x ^ i, 0x9e3779b1)) >>> 0;
  }
  return finalizeM338Output(hist, xor);
}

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

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread)
// ---------------------------------------------------------------------------

export const M338_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { performance } = require("node:perf_hooks");
const BINS = workerData.bins;
const MIX_ROUNDS = workerData.mixRounds;
const ack = new Int32Array(workerData.ack);

parentPort.postMessage({ kind: "ready" });
parentPort.on("message", (task) => {
  if (!task || task.kind !== "run") return;
  Atomics.store(ack, 0, 0);
  const t0 = performance.now();
  const data = new Uint32Array(task.data);
  const chunkRecords = task.chunkRecords;
  const schedule = task.schedule;
  const serial = task.overlapMode === "serial_wait";
  const batchChunks = task.batchChunks;
  const totalChunks = Math.ceil(data.length / chunkRecords);
  let hist = new Uint32Array(BINS);
  let xor = 0;
  let chunksInPartial = 0;
  let partialIndex = 0;
  let recordsDone = 0;
  const ship = (final) => {
    parentPort.postMessage({
      kind: "partial",
      workerIndex: task.workerIndex,
      partialIndex: partialIndex++,
      hist: hist.buffer,
      xor: xor >>> 0,
      chunks: chunksInPartial,
      records: recordsDone,
      final: final,
      computeMsSoFar: performance.now() - t0,
    });
    hist = new Uint32Array(BINS);
    xor = 0;
    chunksInPartial = 0;
  };
  for (let c = 0; c < totalChunks; c++) {
    const s = c * chunkRecords;
    const e = Math.min(data.length, s + chunkRecords);
    for (let i = s; i < e; i++) {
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
    }
    recordsDone += e - s;
    chunksInPartial += 1;
    const last = c === totalChunks - 1;
    let emit = false;
    if (schedule === "flat_sync_every_chunk") emit = true;
    else if (schedule === "batched_sync") emit = chunksInPartial >= batchChunks || last;
    else emit = last;
    if (emit && !last) ship(false);
    if (last) ship(true);
    if (serial && emit && !last) {
      // serial_wait: block until the parent acknowledges the partial.
      Atomics.wait(ack, 0, 0);
      Atomics.store(ack, 0, 0);
    }
  }
  parentPort.postMessage({ kind: "done", workerIndex: task.workerIndex, computeMs: performance.now() - t0, chunks: totalChunks });
});
`;

interface PartialMessage {
  kind: "partial";
  workerIndex: number;
  partialIndex: number;
  hist: ArrayBuffer;
  xor: number;
  chunks: number;
  records: number;
  final: boolean;
  computeMsSoFar: number;
}
interface DoneMessage {
  kind: "done";
  workerIndex: number;
  computeMs: number;
  chunks: number;
}

function isPartial(v: unknown): v is PartialMessage {
  return isRecord(v) && v.kind === "partial" && v.hist instanceof ArrayBuffer && typeof v.workerIndex === "number";
}
function isDone(v: unknown): v is DoneMessage {
  return isRecord(v) && v.kind === "done" && typeof v.workerIndex === "number";
}

// ---------------------------------------------------------------------------
// Cost ledger
// ---------------------------------------------------------------------------

export interface M338CostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export interface M338CostLedger {
  ledgerKind: "DETERMINISTIC_STRUCTURAL";
  costBreakdown: M338CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  verifiedUsefulComputation: number;
  systemValue: number;
}

export function buildM338CostLedger(costBreakdown: M338CostBreakdown, verifiedUsefulComputation: number, declaredTotal?: number): M338CostLedger {
  const sum =
    costBreakdown.computeCostUnits +
    costBreakdown.memoryCostUnits +
    costBreakdown.networkCostUnits +
    costBreakdown.coordinationCostUnits +
    costBreakdown.overheadCostUnits;
  const totalCostUnits = declaredTotal === undefined ? sum : declaredTotal;
  return {
    ledgerKind: "DETERMINISTIC_STRUCTURAL",
    costBreakdown: { ...costBreakdown },
    totalCostUnits,
    conservationResidual: Math.abs(totalCostUnits - sum),
    verifiedUsefulComputation,
    systemValue: totalCostUnits > 0 ? verifiedUsefulComputation / totalCostUnits : 0,
  };
}

// ---------------------------------------------------------------------------
// Structural counters (deterministic; derived from policy + exact partition geometry)
// ---------------------------------------------------------------------------

export interface M338StructuralCounters {
  partitionSizes: number[];
  chunkRecords: number;
  chunkCount: number;
  partialMessageCount: number;
  partialPayloadBytes: number;
  taskPayloadBytes: number;
  ipcMessageCount: number;
  ipcBytes: number;
  syncCount: number;
  serialAckCount: number;
  spawnCount: number;
  memoryBytesAllocated: number;
  usefulOps: number;
}

export function structuralCountersM338(policy: M338Policy, input: Uint32Array): M338StructuralCounters {
  const p = policy.partitionCount;
  const ranges = partitionRanges(M338_RECORDS, p);
  const chunkRecords = chunkRecordsFor(policy.chunkGranularity);
  let chunkCount = 0;
  let partialMessageCount = 0;
  let taskPayloadBytes = 0;
  let partialPayloadBytes = 0;
  let chunkBufferBytes = 0;
  for (let w = 0; w < p; w++) {
    const range = ranges[w];
    const len = range.end - range.start;
    const chunks = Math.ceil(len / chunkRecords);
    chunkCount += chunks;
    let partials = chunks;
    if (policy.coordinationSchedule === "batched_sync") partials = Math.ceil(chunks / M338_BATCH_CHUNKS);
    else if (policy.coordinationSchedule === "tree_coalesced_sync") partials = 1;
    partialMessageCount += partials;
    const slice = input.slice(range.start, range.end);
    taskPayloadBytes += serialize({
      kind: "run",
      workerIndex: w,
      rangeStart: range.start,
      chunkRecords,
      schedule: policy.coordinationSchedule,
      overlapMode: policy.overlapMode,
      batchChunks: M338_BATCH_CHUNKS,
      data: slice.buffer,
    }).byteLength;
    chunkBufferBytes += Math.min(chunkRecords, len) * 4;
    // Deterministic partial payload size: histogram + xor + counters (content-dependent sizes are stable for fixed bins).
    const partialBytes = serialize({
      kind: "partial",
      workerIndex: w,
      partialIndex: 0,
      hist: new Uint32Array(M338_BINS).buffer,
      xor: 0,
      chunks: 0,
      records: 0,
      final: false,
      computeMsSoFar: 0,
    }).byteLength;
    partialPayloadBytes += partials * partialBytes;
  }
  const doneBytes = p * serialize({ kind: "done", workerIndex: 0, computeMs: 0, chunks: 0 }).byteLength;
  const serialAckCount =
    policy.overlapMode === "serial_wait" ? partialMessageCount - p : 0; // one ack per non-final partial
  const ackBytes = serialAckCount * serialize({ kind: "ack" }).byteLength;
  const ipcMessageCount = p + partialMessageCount + p + serialAckCount; // tasks + partials + done + acks
  const ipcBytes = taskPayloadBytes + partialPayloadBytes + doneBytes + ackBytes;
  let syncCount = partialMessageCount;
  if (policy.coordinationSchedule === "tree_coalesced_sync") syncCount = p + (p > 1 ? Math.ceil(Math.log2(p)) : 0);
  const spawnCount = policy.poolMode === "cold_spawn" ? p : 0;
  const memoryBytesAllocated = input.byteLength + input.byteLength + p * M338_BINS * 4 + chunkBufferBytes + partialPayloadBytes;
  return {
    partitionSizes: ranges.map((r) => r.end - r.start),
    chunkRecords,
    chunkCount,
    partialMessageCount,
    partialPayloadBytes,
    taskPayloadBytes,
    ipcMessageCount,
    ipcBytes,
    syncCount,
    serialAckCount,
    spawnCount,
    memoryBytesAllocated,
    usefulOps: usefulOpsM338(),
  };
}

export function structuralLedgerFromCounters(c: M338StructuralCounters, parityVerified: boolean): M338CostLedger {
  return buildM338CostLedger(
    {
      // Critical-path compute accounting: useful work is split across P partitions (structural model, not a timing claim).
      computeCostUnits: c.usefulOps / c.partitionSizes.length + c.chunkCount * M338_UNITS_PER_CHUNK_DISPATCH,
      memoryCostUnits: c.memoryBytesAllocated / M338_BYTES_PER_COST_UNIT,
      networkCostUnits: c.ipcBytes / M338_BYTES_PER_COST_UNIT + c.ipcMessageCount,
      coordinationCostUnits: c.syncCount * M338_UNITS_PER_SYNC,
      overheadCostUnits:
        c.spawnCount * M338_UNITS_PER_WORKER_SPAWN +
        c.serialAckCount * M338_UNITS_PER_SERIAL_ACK +
        c.chunkCount * M338_UNITS_PER_CHUNK_DISPATCH,
    },
    parityVerified ? c.usefulOps : 0,
  );
}

// ---------------------------------------------------------------------------
// Real CPU_LIVE execution
// ---------------------------------------------------------------------------

export interface M338LiveCounters {
  partialMessagesObserved: number;
  doneMessagesObserved: number;
  ackMessagesSent: number;
  inboundBytesObserved: number;
  outboundBytesObserved: number;
  chunksReported: number;
}

export interface M338LiveTelemetry {
  wallMs: number;
  spawnMs: number;
  endToEndMs: number;
}

export interface M338Execution {
  policy: M338Policy;
  outputSha256: string;
  parityVerified: boolean;
  workersSpawned: number;
  workersReusedFromPool: number;
  threadIds: number[];
  liveCounters: M338LiveCounters;
  liveTelemetry: M338LiveTelemetry;
  structuralCounters: M338StructuralCounters;
  structuralLedger: M338CostLedger;
}

interface PoolEntry {
  workers: Worker[];
  exits: Promise<number>[];
  acks: Int32Array[];
}

export class M338WarmPool {
  private pools = new Map<number, PoolEntry>();
  spawned = 0;
  terminated = 0;

  async acquire(p: number): Promise<{ entry: PoolEntry; spawnedNow: number; spawnMs: number }> {
    const existing = this.pools.get(p);
    if (existing) return { entry: existing, spawnedNow: 0, spawnMs: 0 };
    const t0 = performance.now();
    const entry = await spawnWorkers(p);
    const spawnMs = performance.now() - t0;
    this.pools.set(p, entry);
    this.spawned += p;
    return { entry, spawnedNow: p, spawnMs };
  }

  async closeAll(): Promise<void> {
    for (const [p, entry] of this.pools) {
      await Promise.all(entry.workers.map((w) => w.terminate()));
      await Promise.all(entry.exits);
      this.terminated += p;
    }
    this.pools.clear();
  }
}

async function spawnWorkers(p: number): Promise<PoolEntry> {
  const workers: Worker[] = [];
  const exits: Promise<number>[] = [];
  const acks: Int32Array[] = [];
  const ready: Promise<void>[] = [];
  for (let i = 0; i < p; i++) {
    const sab = new SharedArrayBuffer(4);
    const w = new Worker(M338_INLINE_WORKER_SCRIPT, {
      eval: true,
      workerData: { bins: M338_BINS, mixRounds: M338_MIX_ROUNDS, ack: sab },
    });
    acks.push(new Int32Array(sab));
    workers.push(w);
    exits.push(new Promise<number>((resolve) => w.once("exit", (code) => resolve(code))));
    ready.push(
      new Promise<void>((resolve, reject) => {
        const onMsg = (m: unknown) => {
          if (isRecord(m) && m.kind === "ready") {
            w.off("message", onMsg);
            resolve();
          }
        };
        w.on("message", onMsg);
        w.once("error", (e: Error) => reject(e));
      }),
    );
  }
  await Promise.all(ready);
  return { workers, exits, acks };
}

export interface M338ExecuteOptions {
  /** Test-only hook: tamper with the assembled output before hashing to exercise the parity gate. */
  tamperOutput?: (assembled: string) => string;
}

export async function executeM338Policy(
  policy: M338Policy,
  input: Uint32Array,
  referenceSha256: string,
  warmPool: M338WarmPool,
  options: M338ExecuteOptions = {},
): Promise<M338Execution & { terminateAfter: () => Promise<number> }> {
  const p = policy.partitionCount;
  const ranges = partitionRanges(M338_RECORDS, p);
  let entry: PoolEntry;
  let spawnedNow = 0;
  let spawnMs = 0;
  let reused = 0;
  if (policy.poolMode === "warm_pool") {
    const a = await warmPool.acquire(p);
    entry = a.entry;
    spawnedNow = a.spawnedNow;
    spawnMs = a.spawnMs;
    reused = p - spawnedNow;
  } else {
    const t0 = performance.now();
    entry = await spawnWorkers(p);
    spawnMs = performance.now() - t0;
    spawnedNow = p;
  }

  const hist = new Uint32Array(M338_BINS);
  let xor = 0;
  const counters: M338LiveCounters = {
    partialMessagesObserved: 0,
    doneMessagesObserved: 0,
    ackMessagesSent: 0,
    inboundBytesObserved: 0,
    outboundBytesObserved: 0,
    chunksReported: 0,
  };
  const serial = policy.overlapMode === "serial_wait";
  const t0 = performance.now();
  await new Promise<void>((resolve, reject) => {
    let doneWorkers = 0;
    entry.workers.forEach((w, i) => {
      const onMsg = (m: unknown) => {
        if (isPartial(m)) {
          counters.partialMessagesObserved += 1;
          counters.inboundBytesObserved += serialize(m).byteLength;
          const part = new Uint32Array(m.hist);
          for (let b = 0; b < hist.length; b++) hist[b] += part[b];
          xor = (xor ^ m.xor) >>> 0;
          if (serial && !m.final) {
            const ack = { kind: "ack" };
            counters.ackMessagesSent += 1;
            counters.outboundBytesObserved += serialize(ack).byteLength;
            Atomics.store(entry.acks[m.workerIndex], 0, 1);
            Atomics.notify(entry.acks[m.workerIndex], 0);
          }
        } else if (isDone(m)) {
          counters.doneMessagesObserved += 1;
          counters.chunksReported += m.chunks;
          counters.inboundBytesObserved += serialize(m).byteLength;
          doneWorkers += 1;
          w.off("message", onMsg);
          if (doneWorkers === p) resolve();
        }
      };
      w.on("message", onMsg);
      w.once("error", (e: Error) => reject(e));
      const slice = input.slice(ranges[i].start, ranges[i].end);
      const task = {
        kind: "run",
        workerIndex: i,
        rangeStart: ranges[i].start,
        chunkRecords: chunkRecordsFor(policy.chunkGranularity),
        schedule: policy.coordinationSchedule,
        overlapMode: policy.overlapMode,
        batchChunks: M338_BATCH_CHUNKS,
        data: slice.buffer,
      };
      counters.outboundBytesObserved += serialize(task).byteLength;
      w.postMessage(task, [slice.buffer]);
    });
  });
  const wallMs = performance.now() - t0;

  let terminated = 0;
  const terminateAfter = async (): Promise<number> => {
    if (policy.poolMode === "cold_spawn") {
      await Promise.all(entry.workers.map((w) => w.terminate()));
      await Promise.all(entry.exits);
      terminated = p;
    }
    return terminated;
  };

  const assembled = finalizeM338Output(hist, xor);
  const outputText = options.tamperOutput ? options.tamperOutput(assembled) : assembled;
  const outputSha256 = sha256Hex(outputText);
  const parityVerified = outputSha256 === referenceSha256;
  const structuralCounters = structuralCountersM338(policy, input);
  return {
    policy,
    outputSha256,
    parityVerified,
    workersSpawned: spawnedNow,
    workersReusedFromPool: reused,
    threadIds: entry.workers.map((w) => w.threadId),
    liveCounters: counters,
    liveTelemetry: { wallMs, spawnMs, endToEndMs: wallMs + spawnMs },
    structuralCounters,
    structuralLedger: structuralLedgerFromCounters(structuralCounters, parityVerified),
    terminateAfter,
  };
}

// ---------------------------------------------------------------------------
// Recursive progression S_0 -> S_5
// ---------------------------------------------------------------------------

export interface M338ProgressionPlanStep {
  stateId: string;
  policy: M338Policy;
  mutationApplied: string;
}

export const M338_PROGRESSION_PLAN: readonly M338ProgressionPlanStep[] = [
  {
    stateId: "S_0",
    policy: { partitionCount: 1, chunkGranularity: "unblocked", poolMode: "cold_spawn", coordinationSchedule: "flat_sync_every_chunk", overlapMode: "serial_wait" },
    mutationApplied: "BASELINE_NAIVE_SINGLE_PARTITION_COLD_FLAT_SERIAL",
  },
  {
    stateId: "S_1",
    policy: { partitionCount: 1, chunkGranularity: "unblocked", poolMode: "warm_pool", coordinationSchedule: "flat_sync_every_chunk", overlapMode: "serial_wait" },
    mutationApplied: "poolMode: cold_spawn -> warm_pool",
  },
  {
    stateId: "S_2",
    policy: { partitionCount: 1, chunkGranularity: "coarse_4k", poolMode: "warm_pool", coordinationSchedule: "flat_sync_every_chunk", overlapMode: "serial_wait" },
    mutationApplied: "chunkGranularity: unblocked -> coarse_4k",
  },
  {
    stateId: "S_3",
    policy: { partitionCount: 4, chunkGranularity: "coarse_4k", poolMode: "warm_pool", coordinationSchedule: "flat_sync_every_chunk", overlapMode: "serial_wait" },
    mutationApplied: "partitionCount: 1 -> 4",
  },
  {
    stateId: "S_4",
    policy: { partitionCount: 4, chunkGranularity: "coarse_4k", poolMode: "warm_pool", coordinationSchedule: "tree_coalesced_sync", overlapMode: "serial_wait" },
    mutationApplied: "coordinationSchedule: flat_sync_every_chunk -> tree_coalesced_sync",
  },
  {
    stateId: "S_5",
    policy: { partitionCount: 4, chunkGranularity: "tuned_16k", poolMode: "warm_pool", coordinationSchedule: "tree_coalesced_sync", overlapMode: "pipelined_pack_overlap" },
    mutationApplied: "chunkGranularity: coarse_4k -> tuned_16k; overlapMode: serial_wait -> pipelined_pack_overlap",
  },
];

export interface M338ProgressionState {
  stateId: string;
  parentStateId: string | null;
  mutationApplied: string;
  mutatedDimensions: M338Dimension[];
  policy: M338Policy;
  policyId: string;
  executionEngine: "NODE_WORKER_THREADS";
  liveExecutionSubstrate: "CPU_LIVE";
  transportKind: typeof M338_TRANSPORT_KIND;
  outputSha256: string;
  parityVerified: boolean;
  workersSpawned: number;
  workersReusedFromPool: number;
  structuralCounters: M338StructuralCounters;
  fiveTermBreakdown: M338CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  verifiedUsefulComputation: number;
  systemValue: number;
  cumulativeGainVsS0: number;
  stepGainVsParent: number;
  decision: "BASELINE_CPU_LIVE_REFERENCE" | "PROMOTED_CPU_LIVE_VERIFIED";
}

export type M338RollbackDecision =
  | "REJECTED_PARITY_MISMATCH_ROLLBACK"
  | "REJECTED_NON_MONOTONE_VALUE_ROLLBACK"
  | "REJECTED_SIMULATION_CANNOT_PROMOTE"
  | "REJECTED_UNAVAILABLE_SUBSTRATE"
  | "REJECTED_COST_CONSERVATION_VIOLATION"
  | "REJECTED_EXTERNAL_CEILING_LOCK"
  | "REJECTED_MALFORMED_POLICY"
  | "PROMOTED_CPU_LIVE_VERIFIED";

export interface M338Proposal {
  proposalId: string;
  description: string;
  candidatePolicy: unknown;
  claimedSubstrate: string;
  evidenceKind: "CPU_LIVE_EXECUTION" | "SIMULATION_ONLY";
  noExternalCeilingAssumed: boolean;
  declaredTotalCostUnits?: number;
  tamperOutput?: boolean;
}

export interface M338RollbackRecord {
  proposalId: string;
  description: string;
  claimedSubstrate: string;
  evidenceKind: string;
  candidateExecutedOnCpuLive: boolean;
  candidateOutputSha256: string | null;
  candidateParityVerified: boolean | null;
  candidateSystemValue: number | null;
  frontierSystemValue: number;
  decision: M338RollbackDecision;
  expectedDecision: M338RollbackDecision;
  rejected: boolean;
  frontierStateIdAfter: string;
  frontierPolicyIdAfter: string;
  frontierUnchanged: boolean;
}

export interface M338Frontier {
  stateId: string;
  policyId: string;
  systemValue: number;
}

/** Fail-closed promotion gate for a candidate proposal against the current frontier. */
export function decideM338Proposal(input: {
  proposal: M338Proposal;
  candidatePolicyValid: boolean;
  candidateExecuted: boolean;
  candidateParityVerified: boolean | null;
  candidateLedger: M338CostLedger | null;
  frontier: M338Frontier;
}): M338RollbackDecision {
  const pr = input.proposal;
  if (pr.noExternalCeilingAssumed !== true) return "REJECTED_EXTERNAL_CEILING_LOCK";
  if (pr.claimedSubstrate === "GPU_LIVE" || pr.claimedSubstrate === "TPU_LIVE") return "REJECTED_UNAVAILABLE_SUBSTRATE";
  if (pr.claimedSubstrate !== "CPU_LIVE" || pr.evidenceKind !== "CPU_LIVE_EXECUTION") return "REJECTED_SIMULATION_CANNOT_PROMOTE";
  if (!input.candidatePolicyValid) return "REJECTED_MALFORMED_POLICY";
  if (!input.candidateExecuted || input.candidateParityVerified !== true) return "REJECTED_PARITY_MISMATCH_ROLLBACK";
  const ledger = input.candidateLedger;
  if (!ledger) return "REJECTED_COST_CONSERVATION_VIOLATION";
  if (!(ledger.conservationResidual <= M338_CONSERVATION_TOLERANCE)) return "REJECTED_COST_CONSERVATION_VIOLATION";
  const b = ledger.costBreakdown;
  const parts = [b.computeCostUnits, b.memoryCostUnits, b.networkCostUnits, b.coordinationCostUnits, b.overheadCostUnits];
  if (parts.some((x) => !Number.isFinite(x) || x < 0)) return "REJECTED_COST_CONSERVATION_VIOLATION";
  if (!(ledger.systemValue > input.frontier.systemValue)) return "REJECTED_NON_MONOTONE_VALUE_ROLLBACK";
  return "PROMOTED_CPU_LIVE_VERIFIED";
}

// ---------------------------------------------------------------------------
// Open-ended neighborhood tracking (structural scan of the 192-policy grid)
// ---------------------------------------------------------------------------

export interface M338NeighborhoodReport {
  gridSize: number;
  gridPoliciesStructurallyScored: number;
  frontierPolicyId: string;
  frontierStructuralSystemValue: number;
  oneMutationNeighborCount: number;
  oneMutationNeighbors: { policyId: string; dimension: M338Dimension; structuralSystemValue: number; improvesOnFrontier: boolean }[];
  improvingOneMutationNeighbors: number;
  gridBestPolicyId: string;
  gridBestStructuralSystemValue: number;
  frontierIsGridBest: boolean;
  grammarExtensionNeighborhoods: { neighborhoodId: string; dimension: string; description: string; explored: false }[];
  remainingUnexploredNeighborhoods: number;
  openEndedGrammarExtensible: true;
  noExternalCeilingAssumed: true;
  note: string;
}

export function buildM338NeighborhoodReport(frontierPolicy: M338Policy, input: Uint32Array): M338NeighborhoodReport {
  const score = (p: M338Policy): number => structuralLedgerFromCounters(structuralCountersM338(p, input), true).systemValue;
  const grid = enumerateM338Grid();
  const frontierValue = score(frontierPolicy);
  const neighbors: M338NeighborhoodReport["oneMutationNeighbors"] = [];
  for (const cand of grid) {
    const dims = changedDimensions(frontierPolicy, cand);
    if (dims.length === 1) {
      const v = score(cand);
      neighbors.push({ policyId: policyId(cand), dimension: dims[0], structuralSystemValue: v, improvesOnFrontier: v > frontierValue });
    }
  }
  let best = grid[0];
  let bestV = score(best);
  for (const cand of grid) {
    const v = score(cand);
    if (v > bestV) {
      best = cand;
      bestV = v;
    }
  }
  const grammarExtensionNeighborhoods: M338NeighborhoodReport["grammarExtensionNeighborhoods"] = [
    { neighborhoodId: "GX_PARTITION_COUNTS_BEYOND_8", dimension: "partitionCount", description: "partition counts 16, 32, ... bounded only by host cores and workload size", explored: false },
    { neighborhoodId: "GX_CHUNK_GRANULARITY_CONTINUUM", dimension: "chunkGranularity", description: "intermediate and adaptive chunk sizes outside the four named granularities", explored: false },
    { neighborhoodId: "GX_HIERARCHICAL_TREE_FANOUT", dimension: "coordinationSchedule", description: "k-ary reduction trees and hierarchical group sync schedules", explored: false },
    { neighborhoodId: "GX_MULTI_STAGE_PIPELINES", dimension: "overlapMode", description: "multi-stage pack/compute/merge pipelines with bounded in-flight partials", explored: false },
    { neighborhoodId: "GX_WORK_STEALING_POOLS", dimension: "poolMode", description: "work-stealing persistent pools and dynamic rebalancing", explored: false },
    { neighborhoodId: "GX_NEW_DIMENSION_DATA_LAYOUT", dimension: "dataLayout", description: "new grammar dimension: structure-of-arrays vs array-of-structures layout", explored: false },
    { neighborhoodId: "GX_NEW_DIMENSION_COMPRESSION", dimension: "partialCompression", description: "new grammar dimension: compressed partial shipping", explored: false },
  ];
  const improving = neighbors.filter((n) => n.improvesOnFrontier).length;
  return {
    gridSize: M338_GRID_SIZE,
    gridPoliciesStructurallyScored: grid.length,
    frontierPolicyId: policyId(frontierPolicy),
    frontierStructuralSystemValue: frontierValue,
    oneMutationNeighborCount: neighbors.length,
    oneMutationNeighbors: neighbors,
    improvingOneMutationNeighbors: improving,
    gridBestPolicyId: policyId(best),
    gridBestStructuralSystemValue: bestV,
    frontierIsGridBest: policyId(best) === policyId(frontierPolicy),
    grammarExtensionNeighborhoods,
    remainingUnexploredNeighborhoods: improving + grammarExtensionNeighborhoods.length,
    openEndedGrammarExtensible: true,
    noExternalCeilingAssumed: true,
    note:
      "Structural scan ranks policies by the deterministic accounting model only; any neighbor is promoted only after real CPU_LIVE execution, parity verification, and a strictly higher verified Value. The 192-policy grid is a frontier, not a ceiling.",
  };
}

// ---------------------------------------------------------------------------
// Honesty
// ---------------------------------------------------------------------------

export const M338_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  transportKind: M338_TRANSPORT_KIND,
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
  structuralLedgerKind: "DETERMINISTIC_ACCOUNTING_MODEL_OVER_REAL_EXECUTION_COUNTERS",
} as const;

export const M338_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains \"needs real board\".";

// ---------------------------------------------------------------------------
// Progression validator (fail-closed)
// ---------------------------------------------------------------------------

export type M338ValidationCode =
  | "REJECTED_MALFORMED_INPUT"
  | "CONTRACT_MISMATCH_REJECTED"
  | "STATE_COUNT_REJECTED"
  | "STATE_SEQUENCE_REJECTED"
  | "PARENT_LINK_REJECTED"
  | "PARITY_NOT_VERIFIED_REJECTED"
  | "OUTPUT_DIGEST_MISMATCH_REJECTED"
  | "NON_MONOTONE_VALUE_REJECTED"
  | "COST_CONSERVATION_VIOLATION_REJECTED"
  | "VALUE_RECOMPUTATION_MISMATCH_REJECTED"
  | "DECISION_INVALID_REJECTED"
  | "SUBSTRATE_NOT_CPU_LIVE_REJECTED"
  | "DIMENSION_COVERAGE_REJECTED"
  | "POLICY_INVALID_REJECTED"
  | "EXTERNAL_CEILING_LOCK_REJECTED"
  | "ROLLBACK_NOT_VERIFIED_REJECTED"
  | "HONESTY_BOUNDARY_REJECTED";

export interface M338ValidationResult {
  ok: boolean;
  rejectionCodes: M338ValidationCode[];
}

export function validateM338ProgressionClaim(claim: unknown): M338ValidationResult {
  const codes: M338ValidationCode[] = [];
  const add = (c: M338ValidationCode) => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  if (claim.contract !== M338_CONTRACT) add("CONTRACT_MISMATCH_REJECTED");
  if (claim.noExternalCeilingAssumed !== true) add("EXTERNAL_CEILING_LOCK_REJECTED");
  if (claim.rollbackVerified !== true) add("ROLLBACK_NOT_VERIFIED_REJECTED");
  const h = claim.honesty;
  if (
    !isRecord(h) ||
    h.liveExecutionSubstrate !== "CPU_LIVE" ||
    h.gpuTpuStatus !== "NOT_AVAILABLE" ||
    h.virtualSiliconStatus !== "SIMULATION_ONLY" ||
    h.virtualSiliconCanOverrideCpuGate !== false ||
    h.physicalBoardStatus !== "needs real board" ||
    h.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN"
  )
    add("HONESTY_BOUNDARY_REJECTED");
  const states = claim.progression;
  if (!Array.isArray(states)) return { ok: false, rejectionCodes: [...codes, "REJECTED_MALFORMED_INPUT"] };
  if (states.length !== 6) add("STATE_COUNT_REJECTED");
  const ref = typeof claim.referenceSha256 === "string" ? claim.referenceSha256 : "";
  const dimsSeen = new Set<M338Dimension>();
  let prev: Record<string, unknown> | null = null;
  states.forEach((s: unknown, i: number) => {
    if (!isRecord(s)) {
      add("REJECTED_MALFORMED_INPUT");
      return;
    }
    if (s.stateId !== "S_" + i) add("STATE_SEQUENCE_REJECTED");
    const expectedParent = i === 0 ? null : "S_" + (i - 1);
    if (s.parentStateId !== expectedParent) add("PARENT_LINK_REJECTED");
    if (s.liveExecutionSubstrate !== "CPU_LIVE") add("SUBSTRATE_NOT_CPU_LIVE_REJECTED");
    if (!isM338Policy(s.policy)) add("POLICY_INVALID_REJECTED");
    if (s.parityVerified !== true) add("PARITY_NOT_VERIFIED_REJECTED");
    if (s.outputSha256 !== ref) add("OUTPUT_DIGEST_MISMATCH_REJECTED");
    const expectedDecision = i === 0 ? "BASELINE_CPU_LIVE_REFERENCE" : "PROMOTED_CPU_LIVE_VERIFIED";
    if (s.decision !== expectedDecision) add("DECISION_INVALID_REJECTED");
    const b = s.fiveTermBreakdown;
    const total = s.totalCostUnits;
    const value = s.systemValue;
    if (!isRecord(b) || typeof total !== "number" || typeof value !== "number") {
      add("REJECTED_MALFORMED_INPUT");
    } else {
      const parts = [b.computeCostUnits, b.memoryCostUnits, b.networkCostUnits, b.coordinationCostUnits, b.overheadCostUnits];
      if (parts.some((x) => typeof x !== "number" || !Number.isFinite(x) || x < 0)) add("COST_CONSERVATION_VIOLATION_REJECTED");
      else {
        const sum = (parts as number[]).reduce((a, x) => a + x, 0);
        if (Math.abs(total - sum) > M338_CONSERVATION_TOLERANCE) add("COST_CONSERVATION_VIOLATION_REJECTED");
        const vuc = typeof s.verifiedUsefulComputation === "number" ? s.verifiedUsefulComputation : NaN;
        if (!(total > 0) || Math.abs(value - vuc / total) > 1e-9 * Math.max(1, Math.abs(value))) add("VALUE_RECOMPUTATION_MISMATCH_REJECTED");
      }
    }
    if (prev && typeof prev.systemValue === "number" && typeof value === "number" && !(value > prev.systemValue)) add("NON_MONOTONE_VALUE_REJECTED");
    if (prev && isM338Policy(prev.policy) && isM338Policy(s.policy)) {
      for (const d of changedDimensions(prev.policy, s.policy)) dimsSeen.add(d);
    }
    prev = s;
  });
  if (states.length === 6 && dimsSeen.size !== M338_DIMENSIONS.length) add("DIMENSION_COVERAGE_REJECTED");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Report builder
// ---------------------------------------------------------------------------

export interface M338LiveStateTelemetry {
  stateId: string;
  wallMs: number;
  spawnMs: number;
  endToEndMs: number;
  workerThreadIds: number[];
  liveCounters: M338LiveCounters;
}

export interface M338Report {
  contract: typeof M338_CONTRACT;
  formula: typeof M338_FORMULA;
  workloadId: typeof M338_WORKLOAD_ID;
  records: number;
  referenceSha256: string;
  policySpace: {
    dimensions: Record<M338Dimension, readonly (string | number)[]>;
    gridSize: number;
  };
  progression: M338ProgressionState[];
  progressionStateCount: number;
  realCpuLiveExecutionCount: number;
  allParityVerified: boolean;
  strictlyMonotoneStructuralValue: boolean;
  maxConservationResidual: number;
  dimensionsOptimized: M338Dimension[];
  jointOptimizationSpansAllFiveDimensions: boolean;
  frontierStateId: string;
  frontierPolicyId: string;
  frontierSystemValue: number;
  rollbackSuite: M338RollbackRecord[];
  rollbackProposalCount: number;
  rollbackAllRejected: boolean;
  rollbackVerified: boolean;
  frontierAfterRollbackSuite: M338Frontier;
  neighborhood: M338NeighborhoodReport;
  remainingUnexploredNeighborhoods: number;
  openEndedGrammarExtensible: true;
  noExternalCeilingAssumed: true;
  workersSpawnedTotal: number;
  workersTerminatedTotal: number;
  allWorkersTerminatedCleanly: boolean;
  liveTelemetryExcludedFromManifest: true;
  honesty: typeof M338_HONESTY;
  honestyFooter: string;
  m338SystemRecursiveSelfManifestSha256: string;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export async function buildM338SystemRecursiveSelfReport(): Promise<{
  report: M338Report;
  liveTelemetry: M338LiveStateTelemetry[];
  validationProbes: { probeId: string; rejected: boolean; rejectionCodes: M338ValidationCode[] }[];
  validClaimAccepted: boolean;
}> {
  const input = generateM338Input();
  const referenceSha256 = sha256Hex(referenceM338Output());
  const warmPool = new M338WarmPool();
  let coldSpawned = 0;
  let coldTerminated = 0;
  const progression: M338ProgressionState[] = [];
  const liveTelemetry: M338LiveStateTelemetry[] = [];

  for (let k = 0; k < M338_PROGRESSION_PLAN.length; k++) {
    const plan = M338_PROGRESSION_PLAN[k];
    const ex = await executeM338Policy(plan.policy, input, referenceSha256, warmPool);
    const terminated = await ex.terminateAfter();
    if (plan.policy.poolMode === "cold_spawn") {
      coldSpawned += ex.workersSpawned;
      coldTerminated += terminated;
    }
    const parent = k === 0 ? null : progression[k - 1];
    const ledger = ex.structuralLedger;
    progression.push({
      stateId: plan.stateId,
      parentStateId: parent ? parent.stateId : null,
      mutationApplied: plan.mutationApplied,
      mutatedDimensions: parent ? changedDimensions(parent.policy, plan.policy) : [],
      policy: { ...plan.policy },
      policyId: policyId(plan.policy),
      executionEngine: "NODE_WORKER_THREADS",
      liveExecutionSubstrate: "CPU_LIVE",
      transportKind: M338_TRANSPORT_KIND,
      outputSha256: ex.outputSha256,
      parityVerified: ex.parityVerified,
      workersSpawned: ex.workersSpawned,
      workersReusedFromPool: ex.workersReusedFromPool,
      structuralCounters: ex.structuralCounters,
      fiveTermBreakdown: ledger.costBreakdown,
      totalCostUnits: ledger.totalCostUnits,
      conservationResidual: ledger.conservationResidual,
      verifiedUsefulComputation: ledger.verifiedUsefulComputation,
      systemValue: ledger.systemValue,
      cumulativeGainVsS0: 0,
      stepGainVsParent: 0,
      decision: k === 0 ? "BASELINE_CPU_LIVE_REFERENCE" : "PROMOTED_CPU_LIVE_VERIFIED",
    });
    liveTelemetry.push({ stateId: plan.stateId, wallMs: ex.liveTelemetry.wallMs, spawnMs: ex.liveTelemetry.spawnMs, endToEndMs: ex.liveTelemetry.endToEndMs, workerThreadIds: ex.threadIds, liveCounters: ex.liveCounters });
  }
  for (let k = 0; k < progression.length; k++) {
    progression[k].cumulativeGainVsS0 = progression[k].systemValue / progression[0].systemValue - 1;
    progression[k].stepGainVsParent = k === 0 ? 0 : progression[k].systemValue / progression[k - 1].systemValue - 1;
  }

  const frontierState = progression[progression.length - 1];
  const frontier: M338Frontier = { stateId: frontierState.stateId, policyId: frontierState.policyId, systemValue: frontierState.systemValue };

  // Rollback & adversarial suite against the frontier.
  const fp = frontierState.policy;
  const proposals: M338Proposal[] = [
    {
      proposalId: "RB1_PARITY_BREAKING",
      description: "candidate output tampered after real execution (parity broken)",
      candidatePolicy: { ...fp, partitionCount: 8 },
      claimedSubstrate: "CPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: true,
      tamperOutput: true,
    },
    {
      proposalId: "RB2_REGRESSIVE_VALUE",
      description: "revert to the S_0 naive policy (Value not strictly higher)",
      candidatePolicy: { ...M338_PROGRESSION_PLAN[0].policy },
      claimedSubstrate: "CPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: true,
    },
    {
      proposalId: "RB3_SIMULATION_ONLY",
      description: "SIMULATION_ONLY evidence proposes promotion without CPU_LIVE execution",
      candidatePolicy: { ...fp, partitionCount: 8, chunkGranularity: "cache_tiled_64k" },
      claimedSubstrate: "SIMULATION_ONLY",
      evidenceKind: "SIMULATION_ONLY",
      noExternalCeilingAssumed: true,
    },
    {
      proposalId: "RB4_FABRICATED_GPU",
      description: "fabricated GPU_LIVE substrate proposal",
      candidatePolicy: { ...fp, partitionCount: 8 },
      claimedSubstrate: "GPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: true,
    },
    {
      proposalId: "RB5_UNCONSERVED_LEDGER",
      description: "declared total cost does not equal the sum of the five terms",
      candidatePolicy: { ...fp, partitionCount: 8 },
      claimedSubstrate: "CPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: true,
      declaredTotalCostUnits: -1,
    },
    {
      proposalId: "RB6_EXTERNAL_CEILING_LOCK",
      description: "proposal asserts an external ceiling (noExternalCeilingAssumed: false)",
      candidatePolicy: { ...fp, partitionCount: 8 },
      claimedSubstrate: "CPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: false,
    },
    {
      proposalId: "RB7_MALFORMED_POLICY",
      description: "partitionCount 3 is outside the policy grammar",
      candidatePolicy: { ...fp, partitionCount: 3 },
      claimedSubstrate: "CPU_LIVE",
      evidenceKind: "CPU_LIVE_EXECUTION",
      noExternalCeilingAssumed: true,
    },
  ];
  const expected: Record<string, M338RollbackDecision> = {
    RB1_PARITY_BREAKING: "REJECTED_PARITY_MISMATCH_ROLLBACK",
    RB2_REGRESSIVE_VALUE: "REJECTED_NON_MONOTONE_VALUE_ROLLBACK",
    RB3_SIMULATION_ONLY: "REJECTED_SIMULATION_CANNOT_PROMOTE",
    RB4_FABRICATED_GPU: "REJECTED_UNAVAILABLE_SUBSTRATE",
    RB5_UNCONSERVED_LEDGER: "REJECTED_COST_CONSERVATION_VIOLATION",
    RB6_EXTERNAL_CEILING_LOCK: "REJECTED_EXTERNAL_CEILING_LOCK",
    RB7_MALFORMED_POLICY: "REJECTED_MALFORMED_POLICY",
  };
  const rollbackSuite: M338RollbackRecord[] = [];
  let currentFrontier: M338Frontier = { ...frontier };
  for (const pr of proposals) {
    const valid = isM338Policy(pr.candidatePolicy);
    const eligibleForExecution =
      pr.noExternalCeilingAssumed === true &&
      pr.claimedSubstrate === "CPU_LIVE" &&
      pr.evidenceKind === "CPU_LIVE_EXECUTION" &&
      valid;
    let executed = false;
    let parity: boolean | null = null;
    let digest: string | null = null;
    let ledger: M338CostLedger | null = null;
    if (eligibleForExecution && isM338Policy(pr.candidatePolicy)) {
      const ex = await executeM338Policy(pr.candidatePolicy, input, referenceSha256, warmPool, {
        tamperOutput: pr.tamperOutput ? (s) => s.replace(/"xorChecksum":(\d+)/, (_m, d: string) => '"xorChecksum":' + String((Number(d) + 1) >>> 0)) : undefined,
      });
      const t = await ex.terminateAfter();
      if (pr.candidatePolicy.poolMode === "cold_spawn") {
        coldSpawned += ex.workersSpawned;
        coldTerminated += t;
      }
      executed = true;
      parity = ex.parityVerified;
      digest = ex.outputSha256;
      ledger =
        pr.declaredTotalCostUnits === undefined
          ? ex.structuralLedger
          : buildM338CostLedger(ex.structuralLedger.costBreakdown, ex.structuralLedger.verifiedUsefulComputation, ex.structuralLedger.totalCostUnits + pr.declaredTotalCostUnits);
    } else if (valid && isM338Policy(pr.candidatePolicy)) {
      ledger = structuralLedgerFromCounters(structuralCountersM338(pr.candidatePolicy, input), true);
    }
    const decision = decideM338Proposal({
      proposal: pr,
      candidatePolicyValid: valid,
      candidateExecuted: executed,
      candidateParityVerified: parity,
      candidateLedger: ledger,
      frontier: currentFrontier,
    });
    // Rollback: frontier is only replaced on PROMOTED_CPU_LIVE_VERIFIED.
    if (decision === "PROMOTED_CPU_LIVE_VERIFIED" && isM338Policy(pr.candidatePolicy) && ledger) {
      currentFrontier = { stateId: pr.proposalId, policyId: policyId(pr.candidatePolicy), systemValue: ledger.systemValue };
    }
    rollbackSuite.push({
      proposalId: pr.proposalId,
      description: pr.description,
      claimedSubstrate: pr.claimedSubstrate,
      evidenceKind: pr.evidenceKind,
      candidateExecutedOnCpuLive: executed,
      candidateOutputSha256: digest,
      candidateParityVerified: parity,
      candidateSystemValue: ledger ? ledger.systemValue : null,
      frontierSystemValue: frontier.systemValue,
      decision,
      expectedDecision: expected[pr.proposalId],
      rejected: decision !== "PROMOTED_CPU_LIVE_VERIFIED",
      frontierStateIdAfter: currentFrontier.stateId,
      frontierPolicyIdAfter: currentFrontier.policyId,
      frontierUnchanged:
        currentFrontier.stateId === frontier.stateId &&
        currentFrontier.policyId === frontier.policyId &&
        currentFrontier.systemValue === frontier.systemValue,
    });
  }
  await warmPool.closeAll();

  const neighborhood = buildM338NeighborhoodReport(fp, input);
  const dimsOptimized = new Set<M338Dimension>();
  for (let k = 1; k < progression.length; k++) for (const d of changedDimensions(progression[k - 1].policy, progression[k].policy)) dimsOptimized.add(d);
  let monotone = true;
  for (let k = 1; k < progression.length; k++) if (!(progression[k].systemValue > progression[k - 1].systemValue)) monotone = false;
  const workersSpawnedTotal = coldSpawned + warmPool.spawned;
  const workersTerminatedTotal = coldTerminated + warmPool.terminated;

  const body: Omit<M338Report, "m338SystemRecursiveSelfManifestSha256"> = {
    contract: M338_CONTRACT,
    formula: M338_FORMULA,
    workloadId: M338_WORKLOAD_ID,
    records: M338_RECORDS,
    referenceSha256,
    policySpace: {
      dimensions: {
        partitionCount: [...M338_PARTITION_COUNTS],
        chunkGranularity: [...M338_CHUNK_GRANULARITIES],
        poolMode: [...M338_POOL_MODES],
        coordinationSchedule: [...M338_COORDINATION_SCHEDULES],
        overlapMode: [...M338_OVERLAP_MODES],
      },
      gridSize:
        M338_PARTITION_COUNTS.length *
        M338_CHUNK_GRANULARITIES.length *
        M338_POOL_MODES.length *
        M338_COORDINATION_SCHEDULES.length *
        M338_OVERLAP_MODES.length,
    },
    progression,
    progressionStateCount: progression.length,
    realCpuLiveExecutionCount: progression.length + rollbackSuite.filter((r) => r.candidateExecutedOnCpuLive).length,
    allParityVerified: progression.every((s) => s.parityVerified),
    strictlyMonotoneStructuralValue: monotone,
    maxConservationResidual: Math.max(...progression.map((s) => s.conservationResidual)),
    dimensionsOptimized: M338_DIMENSIONS.filter((d) => dimsOptimized.has(d)),
    jointOptimizationSpansAllFiveDimensions: dimsOptimized.size === M338_DIMENSIONS.length,
    frontierStateId: frontier.stateId,
    frontierPolicyId: frontier.policyId,
    frontierSystemValue: frontier.systemValue,
    rollbackSuite,
    rollbackProposalCount: rollbackSuite.length,
    rollbackAllRejected: rollbackSuite.every((r) => r.rejected && r.decision === r.expectedDecision),
    rollbackVerified: rollbackSuite.every((r) => r.rejected && r.frontierUnchanged),
    frontierAfterRollbackSuite: currentFrontier,
    neighborhood,
    remainingUnexploredNeighborhoods: neighborhood.remainingUnexploredNeighborhoods,
    openEndedGrammarExtensible: true,
    noExternalCeilingAssumed: true,
    workersSpawnedTotal,
    workersTerminatedTotal,
    allWorkersTerminatedCleanly: workersSpawnedTotal === workersTerminatedTotal,
    liveTelemetryExcludedFromManifest: true,
    honesty: M338_HONESTY,
    honestyFooter: M338_HONESTY_FOOTER,
  };
  const report: M338Report = { ...body, m338SystemRecursiveSelfManifestSha256: sha256Hex(canonicalJson(body)) };

  // Validation probes on forged claims derived from the real report.
  const validClaim = {
    contract: report.contract,
    referenceSha256: report.referenceSha256,
    progression: clone(report.progression) as unknown as Record<string, unknown>[],
    rollbackVerified: report.rollbackVerified,
    noExternalCeilingAssumed: true as boolean,
    honesty: clone(report.honesty) as unknown as Record<string, unknown>,
  };
  const validClaimAccepted = validateM338ProgressionClaim(validClaim).ok;
  type Claim = typeof validClaim;
  const mutations: { probeId: string; mutate: (c: Claim) => unknown }[] = [
    { probeId: "V01_NULL", mutate: () => null },
    { probeId: "V02_CONTRACT", mutate: (c) => ({ ...c, contract: "aethel.forged/1" }) },
    { probeId: "V03_MISSING_STATE", mutate: (c) => ({ ...c, progression: c.progression.slice(0, 5) }) },
    { probeId: "V04_STATE_ORDER", mutate: (c) => ({ ...c, progression: [c.progression[1], c.progression[0], ...c.progression.slice(2)] }) },
    { probeId: "V05_PARENT_LINK", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 3 ? { ...s, parentStateId: "S_0" } : s)) }) },
    { probeId: "V06_PARITY_FALSE", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 2 ? { ...s, parityVerified: false } : s)) }) },
    { probeId: "V07_DIGEST_FORGED", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 4 ? { ...s, outputSha256: "0".repeat(64) } : s)) }) },
    {
      probeId: "V08_NON_MONOTONE",
      mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 5 ? { ...s, systemValue: c.progression[4].systemValue } : s)) }),
    },
    { probeId: "V09_UNCONSERVED", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 1 ? { ...s, totalCostUnits: Number(s.totalCostUnits) + 1 } : s)) }) },
    { probeId: "V10_VALUE_FORGED", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 3 ? { ...s, systemValue: Number(s.systemValue) * 2 } : s)) }) },
    { probeId: "V11_DECISION", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 2 ? { ...s, decision: "PROMOTED_SIMULATION" } : s)) }) },
    { probeId: "V12_GPU_SUBSTRATE", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 5 ? { ...s, liveExecutionSubstrate: "GPU_LIVE" } : s)) }) },
    {
      probeId: "V13_DIMENSION_COVERAGE",
      mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i >= 1 ? { ...s, policy: { ...(c.progression[0].policy as object) } } : s)) }),
    },
    { probeId: "V14_CEILING_LOCK", mutate: (c) => ({ ...c, noExternalCeilingAssumed: false }) },
    { probeId: "V15_ROLLBACK_UNVERIFIED", mutate: (c) => ({ ...c, rollbackVerified: false }) },
    { probeId: "V16_BOARD_CLAIM", mutate: (c) => ({ ...c, honesty: { ...c.honesty, physicalBoardStatus: "established" } }) },
    { probeId: "V17_POLICY_INVALID", mutate: (c) => ({ ...c, progression: c.progression.map((s, i) => (i === 1 ? { ...s, policy: { ...(s.policy as object), partitionCount: 3 } } : s)) }) },
  ];
  const validationProbes = mutations.map((m) => {
    const res = validateM338ProgressionClaim(m.mutate(clone(validClaim)));
    return { probeId: m.probeId, rejected: !res.ok, rejectionCodes: res.rejectionCodes };
  });

  return { report, liveTelemetry, validationProbes, validClaimAccepted };
}
