/**
 * M337 Foundry-to-CPU_LIVE Falsification & Drift Bridge (PR 10 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Part A: real CPU_LIVE worker_threads communication-schedule runs. A persistent warm pool of P = 4 worker
 * threads executes one deterministic integer reduction workload; the four partial aggregates are combined
 * over four distinct inter-worker communication schedules (direct_fan_in, binary_tree_gather, ring_relay,
 * all_to_all_exchange) using real worker-to-worker MessageChannel ports. Every schedule must produce the
 * exact same bit-for-bit SHA-256 output as the in-process P = 1 reference (fail-closed on mismatch).
 * The pool is terminated cleanly at the end.
 *
 * Part B: deterministic analytical SIMULATION_ONLY predictions for the same four schedules (evidence only)
 * and an exact falsification engine: Kendall tau-a rank correlation, concordant/discordant pairs, explicit
 * sim-to-real inverted pairs, relative drift, and a verdict. CPU_LIVE always governs; simulation can never
 * override CPU_LIVE. The live host comparison is telemetry and is excluded from the manifest digest; the
 * deterministic structural falsification suite (concordant baseline + adversarial inversion) is hashed.
 *
 * Part C: fail-closed claim validator with adversarial probes.
 *
 * Honesty: CPU is the sole live customer execution substrate (CELL tier). Transport is local worker_threads
 * structured-clone IPC, labeled CPU_LIVE_WORKER_IPC_TRANSPORT; not RDMA. No GPU/TPU execution is claimed.
 * Live timings are harness measurements on this host, not customer measurements.
 */
import { createHash } from "node:crypto";
import { MessageChannel, Worker, type MessagePort } from "node:worker_threads";

export const M337_CONTRACT = "aethel.distributed-fabric.m337-foundry-falsification-bridge/1" as const;
export const M337_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M337_TRANSPORT_KIND = "CPU_LIVE_WORKER_IPC_TRANSPORT" as const;
export const M337_PARTITION_COUNT = 4 as const;
export const M337_MEASURED_REPETITIONS = 5 as const;
export const M337_WARMUP_ITERATIONS = 1 as const;
export const M337_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M337_BYTES_PER_COST_UNIT = 1024 as const;

export type M337ScheduleId = "direct_fan_in" | "binary_tree_gather" | "ring_relay" | "all_to_all_exchange";
export const M337_SCHEDULES: readonly M337ScheduleId[] = [
  "direct_fan_in",
  "binary_tree_gather",
  "ring_relay",
  "all_to_all_exchange",
];

export type M337CostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";
export const M337_COST_COMPONENTS: readonly M337CostComponent[] = [
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
];

export type M337Verdict = "CONCORDANT_CPU_LIVE_GOVERNS" | "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS";

export type M337RejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "SIMULATION_OVERRIDE_CLAIM_REJECTED"
  | "GOVERNING_SUBSTRATE_NOT_CPU_LIVE_REJECTED"
  | "HIDDEN_INVERSION_REJECTED"
  | "VERDICT_INCONSISTENT_REJECTED"
  | "FABRICATED_LIVE_SUBSTRATE_REJECTED"
  | "PARITY_MISMATCH_REJECTED"
  | "INVALID_KENDALL_TAU_REJECTED"
  | "INVERTED_PAIR_LIST_MISMATCH_REJECTED"
  | "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED"
  | "UNKNOWN_SCHEDULE_REJECTED";

export interface M337CostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export interface M337CostLedger {
  ledgerKind: "LIVE_WALL_CLOCK" | "DETERMINISTIC_STRUCTURAL" | "SIMULATION_ONLY_ANALYTICAL";
  costBreakdown: M337CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  verifiedUsefulComputation: number;
  systemValue: number;
}

export interface M337ScheduleScore {
  scheduleId: M337ScheduleId;
  /** Lower cost is better. */
  cost: number;
}

export interface M337PairRecord {
  scheduleA: M337ScheduleId;
  scheduleB: M337ScheduleId;
  simulationBetter: M337ScheduleId | "TIE";
  cpuLiveBetter: M337ScheduleId | "TIE";
  relation: "CONCORDANT" | "DISCORDANT" | "TIE";
}

export interface M337InvertedPair {
  scheduleA: M337ScheduleId;
  scheduleB: M337ScheduleId;
  simulationRanksBetter: M337ScheduleId;
  cpuLiveMeasuredBetter: M337ScheduleId;
}

export interface M337DriftRecord {
  scheduleId: M337ScheduleId;
  simulatedNormalizedCost: number;
  cpuLiveNormalizedCost: number;
  relativeDriftPct: number;
}

export interface M337FalsificationComparison {
  comparisonKind: "LIVE_HOST_TELEMETRY" | "DETERMINISTIC_STRUCTURAL";
  scheduleCount: number;
  totalPairs: number;
  concordantPairs: number;
  discordantPairs: number;
  tiedPairs: number;
  kendallTau: number;
  pairs: M337PairRecord[];
  invertedPairs: M337InvertedPair[];
  simulatedRanking: M337ScheduleId[];
  cpuLiveRanking: M337ScheduleId[];
  relativeDriftBySchedule: M337DriftRecord[];
  maxAbsRelativeDriftPct: number;
  verdict: M337Verdict;
  governingSubstrate: "CPU_LIVE";
  cpuLiveAlwaysGoverns: true;
  simulationCanOverrideCpuLive: false;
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

function isScheduleId(v: unknown): v is M337ScheduleId {
  return typeof v === "string" && (M337_SCHEDULES as readonly string[]).includes(v);
}

function componentValue(b: M337CostBreakdown, c: M337CostComponent): number {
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

export function buildM337CostLedger(
  ledgerKind: M337CostLedger["ledgerKind"],
  costBreakdown: M337CostBreakdown,
  verifiedUsefulComputation: number,
): M337CostLedger {
  let totalCostUnits = 0;
  for (const c of M337_COST_COMPONENTS) totalCostUnits += componentValue(costBreakdown, c);
  const conservationResidual = Math.abs(
    totalCostUnits -
      (costBreakdown.computeCostUnits +
        costBreakdown.memoryCostUnits +
        costBreakdown.networkCostUnits +
        costBreakdown.coordinationCostUnits +
        costBreakdown.overheadCostUnits),
  );
  return {
    ledgerKind,
    costBreakdown,
    totalCostUnits,
    conservationResidual,
    verifiedUsefulComputation,
    systemValue: totalCostUnits > 0 ? verifiedUsefulComputation / totalCostUnits : 0,
  };
}

/** Schedule-dependent cost: network + coordination + overhead cost units. */
export function communicationCost(l: M337CostLedger): number {
  return l.costBreakdown.networkCostUnits + l.costBreakdown.coordinationCostUnits + l.costBreakdown.overheadCostUnits;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// ---------------------------------------------------------------------------
// Deterministic integer reduction workload
// ---------------------------------------------------------------------------

export const M337_WORKLOAD_ID = "seeded_integer_mix_histogram_sum_xor_reduction" as const;
export const M337_RECORDS = 200_000 as const;
export const M337_MIX_ROUNDS = 16 as const;
export const M337_BINS = 1024 as const;
export const M337_SEED = 0x337f00d1 as const;

function lcgNext(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

let inputCache: Uint32Array | null = null;

export function generateM337Input(): Uint32Array {
  if (inputCache) return inputCache;
  const data = new Uint32Array(M337_RECORDS);
  let s = M337_SEED >>> 0;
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

/** Useful integer operations: per record, MIX_ROUNDS mix steps of 3 ops plus 3 reduction ops. */
export function usefulOpsM337(): number {
  return M337_RECORDS * (M337_MIX_ROUNDS * 3 + 3);
}

interface PartialAggregate {
  hist: Uint32Array;
  sum: number;
  xor: number;
}

function computeChunk(data: Uint32Array, rangeStart: number): PartialAggregate {
  const hist = new Uint32Array(M337_BINS);
  let sum = 0;
  let xor = 0;
  for (let i = 0; i < data.length; i++) {
    let x = data[i] >>> 0;
    const idx = (rangeStart + i) >>> 0;
    for (let r = 0; r < M337_MIX_ROUNDS; r++) {
      x = (x ^ (x >>> 15)) >>> 0;
      x = Math.imul(x, 0x2c1b3c6d) >>> 0;
      x = (x + Math.imul(idx ^ r, 0x297a2d39)) >>> 0;
      x = (x ^ (x >>> 13)) >>> 0;
    }
    hist[x & (M337_BINS - 1)] += 1;
    sum = (sum + x) >>> 0;
    xor = (xor ^ Math.imul(x ^ idx, 0x9e3779b1)) >>> 0;
  }
  return { hist, sum: sum >>> 0, xor: xor >>> 0 };
}

function finalizeOutput(agg: PartialAggregate): string {
  let fnv = 2166136261;
  for (let b = 0; b < agg.hist.length; b++) fnv = fnv1aStep(fnv, agg.hist[b]);
  fnv = fnv1aStep(fnv, agg.sum >>> 0);
  fnv = fnv1aStep(fnv, agg.xor >>> 0);
  return canonicalJson({
    workloadId: M337_WORKLOAD_ID,
    records: M337_RECORDS,
    mixRounds: M337_MIX_ROUNDS,
    bins: agg.hist.length,
    histogram: Array.from(agg.hist),
    sumChecksum: agg.sum >>> 0,
    xorChecksum: agg.xor >>> 0,
    fnvChecksum: fnv >>> 0,
  });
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

/** In-process single-partition P = 1 reference output. */
export function referenceM337Output(): string {
  return finalizeOutput(computeChunk(generateM337Input(), 0));
}

// ---------------------------------------------------------------------------
// Schedule structure (deterministic): edges are (from -> to) per hop stage.
// ---------------------------------------------------------------------------

export interface M337ScheduleStructure {
  scheduleId: M337ScheduleId;
  hopCount: number;
  messagesExchanged: number;
  edges: { from: number; to: number; stage: number }[];
  description: string;
}

export const M337_SCHEDULE_STRUCTURE: Record<M337ScheduleId, M337ScheduleStructure> = {
  direct_fan_in: {
    scheduleId: "direct_fan_in",
    hopCount: 1,
    messagesExchanged: 3,
    edges: [
      { from: 1, to: 0, stage: 1 },
      { from: 2, to: 0, stage: 1 },
      { from: 3, to: 0, stage: 1 },
    ],
    description: "Workers 1, 2, 3 each send their partial aggregate directly to root worker 0 in one hop.",
  },
  binary_tree_gather: {
    scheduleId: "binary_tree_gather",
    hopCount: 2,
    messagesExchanged: 3,
    edges: [
      { from: 1, to: 0, stage: 1 },
      { from: 3, to: 2, stage: 1 },
      { from: 2, to: 0, stage: 2 },
    ],
    description: "Stage 1: 1 -> 0 and 3 -> 2; stage 2: worker 2 forwards its merged aggregate to root worker 0.",
  },
  ring_relay: {
    scheduleId: "ring_relay",
    hopCount: 3,
    messagesExchanged: 3,
    edges: [
      { from: 3, to: 2, stage: 1 },
      { from: 2, to: 1, stage: 2 },
      { from: 1, to: 0, stage: 3 },
    ],
    description: "Relay around the ring: 3 -> 2 -> 1 -> 0, each hop merging the accumulated aggregate.",
  },
  all_to_all_exchange: {
    scheduleId: "all_to_all_exchange",
    hopCount: 1,
    messagesExchanged: 12,
    edges: [0, 1, 2, 3].flatMap((from) => [0, 1, 2, 3].filter((to) => to !== from).map((to) => ({ from, to, stage: 1 }))),
    description: "Every worker sends its partial aggregate to every other worker; every worker reduces all four.",
  },
};

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread); persistent message loop.
// ---------------------------------------------------------------------------

export const M337_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { serialize } = require("node:v8");
const { performance } = require("node:perf_hooks");
const ME = workerData.workerIndex;
const BINS = workerData.bins;
const MIX_ROUNDS = workerData.mixRounds;
const ports = new Map();
const inbox = [];
const waiters = [];

function fnv1aStep(h, word) {
  let x = h >>> 0;
  for (let b = 0; b < 4; b++) {
    x = (x ^ ((word >>> (8 * b)) & 0xff)) >>> 0;
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

function deliver(msg) {
  const idx = waiters.findIndex((w) => w.iteration === msg.iteration && w.from === msg.from);
  if (idx >= 0) {
    const w = waiters.splice(idx, 1)[0];
    w.resolve(msg);
  } else {
    inbox.push(msg);
  }
}

function receive(iteration, from) {
  const idx = inbox.findIndex((m) => m.iteration === iteration && m.from === from);
  if (idx >= 0) return Promise.resolve(inbox.splice(idx, 1)[0]);
  return new Promise((resolve) => waiters.push({ iteration, from, resolve }));
}

function merge(acc, msg) {
  const h = new Uint32Array(msg.hist);
  for (let b = 0; b < BINS; b++) acc.hist[b] = (acc.hist[b] + h[b]) >>> 0;
  acc.sum = (acc.sum + msg.sum) >>> 0;
  acc.xor = (acc.xor ^ msg.xor) >>> 0;
}

function send(to, iteration, acc, hop, stats) {
  const payload = { iteration, from: ME, to, hop, hist: acc.hist.slice().buffer, sum: acc.sum >>> 0, xor: acc.xor >>> 0 };
  stats.bytesSent += serialize(payload).byteLength;
  stats.messagesSent += 1;
  ports.get(to).postMessage(payload);
}

async function recv(iteration, from, acc, stats) {
  const msg = await receive(iteration, from);
  stats.bytesReceived += serialize(msg).byteLength;
  stats.messagesReceived += 1;
  merge(acc, msg);
  return msg.hop;
}

async function runSchedule(task) {
  const t0 = performance.now();
  const data = new Uint32Array(task.data);
  const hist = new Uint32Array(BINS);
  let sum = 0;
  let xor = 0;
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
    sum = (sum + x) >>> 0;
    xor = (xor ^ Math.imul(x ^ idx, 0x9e3779b1)) >>> 0;
  }
  const acc = { hist, sum: sum >>> 0, xor: xor >>> 0 };
  const t1 = performance.now();
  const stats = { messagesSent: 0, messagesReceived: 0, bytesSent: 0, bytesReceived: 0 };
  const it = task.iteration;
  let maxHop = 0;
  let holdsResult = false;
  switch (task.schedule) {
    case "direct_fan_in":
      if (ME === 0) {
        for (const from of [1, 2, 3]) maxHop = Math.max(maxHop, await recv(it, from, acc, stats));
        holdsResult = true;
      } else {
        send(0, it, acc, 1, stats);
      }
      break;
    case "binary_tree_gather":
      if (ME === 1) send(0, it, acc, 1, stats);
      else if (ME === 3) send(2, it, acc, 1, stats);
      else if (ME === 2) {
        await recv(it, 3, acc, stats);
        send(0, it, acc, 2, stats);
      } else {
        maxHop = Math.max(await recv(it, 1, acc, stats), await recv(it, 2, acc, stats));
        holdsResult = true;
      }
      break;
    case "ring_relay":
      if (ME === 3) send(2, it, acc, 1, stats);
      else if (ME === 2) {
        await recv(it, 3, acc, stats);
        send(1, it, acc, 2, stats);
      } else if (ME === 1) {
        await recv(it, 2, acc, stats);
        send(0, it, acc, 3, stats);
      } else {
        maxHop = await recv(it, 1, acc, stats);
        holdsResult = true;
      }
      break;
    case "all_to_all_exchange":
      for (let to = 0; to < 4; to++) if (to !== ME) send(to, it, acc, 1, stats);
      for (let from = 0; from < 4; from++) if (from !== ME) maxHop = Math.max(maxHop, await recv(it, from, acc, stats));
      holdsResult = true;
      break;
    default:
      throw new Error("unknown schedule");
  }
  const t2 = performance.now();
  parentPort.postMessage({
    kind: "done",
    iteration: it,
    workerIndex: ME,
    schedule: task.schedule,
    computeMs: t1 - t0,
    communicationMs: t2 - t1,
    messagesSent: stats.messagesSent,
    messagesReceived: stats.messagesReceived,
    bytesSent: stats.bytesSent,
    bytesReceived: stats.bytesReceived,
    maxHop,
    holdsResult,
    hist: holdsResult ? acc.hist.buffer : null,
    sum: acc.sum >>> 0,
    xor: acc.xor >>> 0,
  });
}

parentPort.on("message", (m) => {
  if (m && m.kind === "port") {
    const port = m.port;
    ports.set(m.peer, port);
    port.on("message", deliver);
    port.start();
    parentPort.postMessage({ kind: "port_ack", peer: m.peer });
    return;
  }
  if (m && m.kind === "run") {
    runSchedule(m).catch((e) => parentPort.postMessage({ kind: "error", message: String(e && e.message ? e.message : e) }));
    return;
  }
  if (m && m.kind === "shutdown") {
    for (const p of ports.values()) p.close();
    parentPort.close();
  }
});
parentPort.postMessage({ kind: "ready" });
`;

interface WorkerDoneMessage {
  kind: "done";
  iteration: number;
  workerIndex: number;
  schedule: M337ScheduleId;
  computeMs: number;
  communicationMs: number;
  messagesSent: number;
  messagesReceived: number;
  bytesSent: number;
  bytesReceived: number;
  maxHop: number;
  holdsResult: boolean;
  hist: ArrayBuffer | null;
  sum: number;
  xor: number;
}

function isDone(v: unknown): v is WorkerDoneMessage {
  return isRecord(v) && v.kind === "done" && typeof v.workerIndex === "number" && typeof v.iteration === "number";
}

function isKind(v: unknown, kind: string): boolean {
  return isRecord(v) && v.kind === kind;
}

function waitFor(worker: Worker, pred: (m: unknown) => boolean): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.off("message", onMsg);
      worker.off("error", onErr);
    };
    const onMsg = (m: unknown) => {
      if (pred(m)) {
        cleanup();
        resolve(m);
      } else if (isKind(m, "error")) {
        cleanup();
        reject(new Error("M337 worker error: " + String((m as Record<string, unknown>).message)));
      }
    };
    const onErr = (e: Error) => {
      cleanup();
      reject(e);
    };
    worker.on("message", onMsg);
    worker.on("error", onErr);
  });
}

// ---------------------------------------------------------------------------
// Real CPU_LIVE schedule runs on a persistent warm pool
// ---------------------------------------------------------------------------

export interface M337LiveScheduleTelemetry {
  measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA";
  repetitions: number;
  wallMsSamples: number[];
  wallMs: number;
  computeSumMs: number;
  communicationPhaseMs: number;
  dispatchSerializationMs: number;
  totalMessagesSent: number;
  totalMessagesReceived: number;
  observedMaxHop: number;
  totalIpcBytes: number;
  transportKind: typeof M337_TRANSPORT_KIND;
}

export interface M337ScheduleRun {
  runId: string;
  scheduleId: M337ScheduleId;
  partitionCount: 4;
  executionEngine: "NODE_WORKER_THREADS";
  liveExecutionSubstrate: "CPU_LIVE";
  transportKind: typeof M337_TRANSPORT_KIND;
  hopCount: number;
  totalMessagesExchanged: number;
  structuralIpcBytes: number;
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  liveTelemetry: M337LiveScheduleTelemetry;
  liveLedger: M337CostLedger;
  structuralLedger: M337CostLedger;
}

export interface M337PoolLifecycle {
  poolKind: "PERSISTENT_WARM_POOL";
  partitionCount: 4;
  workersSpawned: number;
  workerThreadIds: number[];
  interWorkerPortsEstablished: number;
  warmupIterations: number;
  measuredIterations: number;
  workersTerminatedCleanly: number;
  exitCodes: number[];
  poolSpawnMs: number;
  poolTeardownMs: number;
}

export interface M337LiveSuiteResult {
  pool: M337PoolLifecycle;
  referenceSha256: string;
  runs: M337ScheduleRun[];
}

interface IterationOutcome {
  dones: WorkerDoneMessage[];
  wallMs: number;
  dispatchSerializationMs: number;
}

async function runPoolIteration(
  workers: Worker[],
  ranges: { start: number; end: number }[],
  schedule: M337ScheduleId,
  iteration: number,
): Promise<IterationOutcome> {
  const data = generateM337Input();
  const s0 = performance.now();
  const tasks = ranges.map((r, i) => ({
    kind: "run",
    schedule,
    iteration,
    workerIndex: i,
    rangeStart: r.start,
    data: data.slice(r.start, r.end).buffer,
  }));
  const dispatchSerializationMs = performance.now() - s0;
  const waits = workers.map((w) => waitFor(w, (m) => isDone(m) && m.iteration === iteration));
  const t0 = performance.now();
  workers.forEach((w, i) => w.postMessage(tasks[i]));
  const dones = (await Promise.all(waits)) as WorkerDoneMessage[];
  const wallMs = performance.now() - t0;
  return { dones, wallMs, dispatchSerializationMs };
}

function outputFromDone(dones: WorkerDoneMessage[]): string {
  const holders = dones.filter((d) => d.holdsResult && d.hist instanceof ArrayBuffer);
  if (holders.length === 0) throw new Error("M337 no worker holds the reduced result");
  const outputs = holders.map((d) =>
    finalizeOutput({ hist: new Uint32Array(d.hist as ArrayBuffer), sum: d.sum >>> 0, xor: d.xor >>> 0 }),
  );
  for (const o of outputs) if (o !== outputs[0]) throw new Error("M337 result holders disagree");
  const root = holders.find((d) => d.workerIndex === 0);
  if (!root) throw new Error("M337 root worker does not hold the reduced result");
  return outputs[0];
}

export interface M337LiveOptions {
  /** Test-only hook: tamper with the assembled output before hashing to exercise the parity gate. */
  tamperOutput?: (schedule: M337ScheduleId, text: string) => string;
}

export async function runM337LiveScheduleSuite(options: M337LiveOptions = {}): Promise<M337LiveSuiteResult> {
  const P = M337_PARTITION_COUNT;
  const referenceSha256 = sha256Hex(referenceM337Output());
  const ranges = partitionRanges(M337_RECORDS, P);
  const spawnStart = performance.now();
  const workers: Worker[] = [];
  for (let i = 0; i < P; i++) {
    workers.push(
      new Worker(M337_INLINE_WORKER_SCRIPT, {
        eval: true,
        workerData: { workerIndex: i, bins: M337_BINS, mixRounds: M337_MIX_ROUNDS },
      }),
    );
  }
  const threadIds = workers.map((w) => w.threadId);
  const exitCodes: number[] = [];
  let portsEstablished = 0;
  const runs: M337ScheduleRun[] = [];
  let teardownMs = 0;
  try {
    await Promise.all(workers.map((w) => waitFor(w, (m) => isKind(m, "ready"))));
    // Full mesh of worker-to-worker MessageChannel ports (real inter-worker IPC).
    const acks: Promise<unknown>[] = [];
    for (let i = 0; i < P; i++) {
      for (let j = i + 1; j < P; j++) {
        const ch = new MessageChannel();
        acks.push(waitFor(workers[i], (m) => isKind(m, "port_ack")));
        acks.push(waitFor(workers[j], (m) => isKind(m, "port_ack")));
        workers[i].postMessage({ kind: "port", peer: j, port: ch.port1 }, [ch.port1 as MessagePort]);
        workers[j].postMessage({ kind: "port", peer: i, port: ch.port2 }, [ch.port2 as MessagePort]);
        portsEstablished += 2;
      }
    }
    await Promise.all(acks);
    const poolSpawnMs = performance.now() - spawnStart;

    let iteration = 0;
    for (let w = 0; w < M337_WARMUP_ITERATIONS; w++) {
      for (const s of M337_SCHEDULES) await runPoolIteration(workers, ranges, s, iteration++);
    }
    const samples = new Map<M337ScheduleId, IterationOutcome[]>();
    for (const s of M337_SCHEDULES) samples.set(s, []);
    // Interleave schedules across repetitions to spread host noise evenly.
    for (let rep = 0; rep < M337_MEASURED_REPETITIONS; rep++) {
      for (const s of M337_SCHEDULES) {
        const out = await runPoolIteration(workers, ranges, s, iteration++);
        samples.get(s)?.push(out);
      }
    }

    for (const schedule of M337_SCHEDULES) {
      const outs = samples.get(schedule) ?? [];
      const digests = outs.map((o) => {
        const text = outputFromDone(o.dones);
        return sha256Hex(options.tamperOutput ? options.tamperOutput(schedule, text) : text);
      });
      const outputSha256 = digests[0];
      const parityVerified = digests.every((d) => d === referenceSha256);
      const structure = M337_SCHEDULE_STRUCTURE[schedule];
      const sent = outs.map((o) => o.dones.reduce((a, d) => a + d.messagesSent, 0));
      const received = outs.map((o) => o.dones.reduce((a, d) => a + d.messagesReceived, 0));
      const ipcBytes = outs.map((o) => o.dones.reduce((a, d) => a + d.bytesSent, 0));
      const observedMaxHop = Math.max(...outs.map((o) => Math.max(...o.dones.map((d) => d.maxHop))));
      const wallSamples = outs.map((o) => o.wallMs);
      const wallMs = median(wallSamples);
      const computeSumMs = median(outs.map((o) => o.dones.reduce((a, d) => a + d.computeMs, 0)));
      const communicationPhaseMs = median(outs.map((o) => Math.max(...o.dones.map((d) => d.communicationMs))));
      const dispatchSerializationMs = median(outs.map((o) => o.dispatchSerializationMs));
      const totalIpcBytes = median(ipcBytes);
      const inputBytes = M337_RECORDS * 4;
      const useful = usefulOpsM337();
      const verified = parityVerified ? useful : 0;
      const liveLedger = buildM337CostLedger(
        "LIVE_WALL_CLOCK",
        {
          computeCostUnits: computeSumMs,
          memoryCostUnits: (inputBytes + P * (M337_BINS * 4 + 8)) / M337_BYTES_PER_COST_UNIT,
          networkCostUnits: totalIpcBytes / M337_BYTES_PER_COST_UNIT,
          coordinationCostUnits: communicationPhaseMs,
          overheadCostUnits: dispatchSerializationMs,
        },
        verified,
      );
      const partialBytes = median(ipcBytes.map((b, k) => (sent[k] > 0 ? b / sent[k] : 0)));
      const structuralIpcBytes = Math.round(partialBytes * structure.messagesExchanged);
      const structuralLedger = buildM337CostLedger(
        "DETERMINISTIC_STRUCTURAL",
        {
          computeCostUnits: useful,
          memoryCostUnits: (inputBytes + P * (M337_BINS * 4 + 8)) / M337_BYTES_PER_COST_UNIT,
          networkCostUnits: structuralIpcBytes / M337_BYTES_PER_COST_UNIT,
          coordinationCostUnits: structure.hopCount * P,
          overheadCostUnits: structure.messagesExchanged,
        },
        verified,
      );
      runs.push({
        runId: "m337-" + schedule + "-P4-warm_pool",
        scheduleId: schedule,
        partitionCount: 4,
        executionEngine: "NODE_WORKER_THREADS",
        liveExecutionSubstrate: "CPU_LIVE",
        transportKind: M337_TRANSPORT_KIND,
        hopCount: structure.hopCount,
        totalMessagesExchanged: sent[0],
        structuralIpcBytes,
        referenceSha256,
        outputSha256,
        parityVerified,
        usefulOps: useful,
        verifiedUsefulComputation: verified,
        liveTelemetry: {
          measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
          repetitions: outs.length,
          wallMsSamples: wallSamples,
          wallMs,
          computeSumMs,
          communicationPhaseMs,
          dispatchSerializationMs,
          totalMessagesSent: sent[0],
          totalMessagesReceived: received[0],
          observedMaxHop,
          totalIpcBytes,
          transportKind: M337_TRANSPORT_KIND,
        },
        liveLedger,
        structuralLedger,
      });
    }
    const teardownStart = performance.now();
    const exits = workers.map((w) => new Promise<number>((resolve) => w.once("exit", (code) => resolve(code))));
    for (const w of workers) w.postMessage({ kind: "shutdown" });
    exitCodes.push(...(await Promise.all(exits)));
    teardownMs = performance.now() - teardownStart;
    return {
      pool: {
        poolKind: "PERSISTENT_WARM_POOL",
        partitionCount: 4,
        workersSpawned: workers.length,
        workerThreadIds: threadIds,
        interWorkerPortsEstablished: portsEstablished,
        warmupIterations: M337_WARMUP_ITERATIONS * M337_SCHEDULES.length,
        measuredIterations: M337_MEASURED_REPETITIONS * M337_SCHEDULES.length,
        workersTerminatedCleanly: exitCodes.filter((c) => c === 0).length,
        exitCodes,
        poolSpawnMs,
        poolTeardownMs: teardownMs,
      },
      referenceSha256,
      runs,
    };
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
}

// ---------------------------------------------------------------------------
// Part B: SIMULATION_ONLY analytical predictions
// ---------------------------------------------------------------------------

/** Analytical foundry constants (abstract microseconds); SIMULATION_ONLY, evidence only. */
export const M337_SIM_ALPHA_PER_HOP_US = 2.0 as const;
export const M337_SIM_BETA_US_PER_BYTE = 0.0005 as const;
export const M337_SIM_INJECTION_US_PER_MESSAGE = 0.4 as const;
export const M337_SIM_PARTIAL_BYTES = (M337_BINS * 4 + 64) as number;

export interface M337SimulatedPrediction {
  scheduleId: M337ScheduleId;
  predictionKind: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  hopCount: number;
  messagesExchanged: number;
  predictedCommunicationUs: number;
  ledger: M337CostLedger;
}

export function predictM337SimulatedSchedules(): M337SimulatedPrediction[] {
  const useful = usefulOpsM337();
  return M337_SCHEDULES.map((scheduleId) => {
    const st = M337_SCHEDULE_STRUCTURE[scheduleId];
    const latency = st.hopCount * M337_SIM_ALPHA_PER_HOP_US;
    const bandwidth = st.messagesExchanged * M337_SIM_PARTIAL_BYTES * M337_SIM_BETA_US_PER_BYTE;
    const injection = st.messagesExchanged * M337_SIM_INJECTION_US_PER_MESSAGE;
    const predictedCommunicationUs = latency + bandwidth + injection;
    const ledger = buildM337CostLedger(
      "SIMULATION_ONLY_ANALYTICAL",
      {
        computeCostUnits: useful / 1000,
        memoryCostUnits: (M337_RECORDS * 4) / M337_BYTES_PER_COST_UNIT / 100,
        networkCostUnits: bandwidth + injection,
        coordinationCostUnits: latency,
        overheadCostUnits: st.messagesExchanged * 0.1,
      },
      useful,
    );
    return {
      scheduleId,
      predictionKind: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      hopCount: st.hopCount,
      messagesExchanged: st.messagesExchanged,
      predictedCommunicationUs,
      ledger,
    };
  });
}

// ---------------------------------------------------------------------------
// Exact falsification engine
// ---------------------------------------------------------------------------

export class M337ComparisonInputError extends Error {
  readonly rejectionCode: M337RejectionCode;
  constructor(code: M337RejectionCode, message: string) {
    super(message);
    this.rejectionCode = code;
  }
}

function scoreMap(scores: readonly M337ScheduleScore[], label: string): Map<M337ScheduleId, number> {
  if (!Array.isArray(scores)) throw new M337ComparisonInputError("REJECTED_MALFORMED_INPUT", label + " must be an array");
  const map = new Map<M337ScheduleId, number>();
  for (const s of scores) {
    if (!isRecord(s)) throw new M337ComparisonInputError("REJECTED_MALFORMED_INPUT", label + " entry malformed");
    if (!isScheduleId(s.scheduleId)) throw new M337ComparisonInputError("UNKNOWN_SCHEDULE_REJECTED", label + " unknown schedule");
    if (typeof s.cost !== "number" || !Number.isFinite(s.cost) || s.cost <= 0) {
      throw new M337ComparisonInputError("REJECTED_MALFORMED_INPUT", label + " cost must be finite and positive");
    }
    if (map.has(s.scheduleId)) throw new M337ComparisonInputError("REJECTED_MALFORMED_INPUT", label + " duplicate schedule");
    map.set(s.scheduleId, s.cost);
  }
  return map;
}

function rankSchedules(ids: M337ScheduleId[], m: Map<M337ScheduleId, number>): M337ScheduleId[] {
  return [...ids].sort((a, b) => (m.get(a) as number) - (m.get(b) as number) || ids.indexOf(a) - ids.indexOf(b));
}

export function evaluateFalsificationComparison(
  simulatedScores: readonly M337ScheduleScore[],
  cpuLiveScores: readonly M337ScheduleScore[],
  comparisonKind: M337FalsificationComparison["comparisonKind"] = "DETERMINISTIC_STRUCTURAL",
): M337FalsificationComparison {
  const sim = scoreMap(simulatedScores, "simulatedScores");
  const cpu = scoreMap(cpuLiveScores, "cpuLiveScores");
  const ids = M337_SCHEDULES.filter((s) => sim.has(s) && cpu.has(s));
  if (ids.length < 2 || ids.length !== sim.size || ids.length !== cpu.size) {
    throw new M337ComparisonInputError("REJECTED_MALFORMED_INPUT", "both score sets must cover the same >= 2 schedules");
  }
  const pairs: M337PairRecord[] = [];
  const invertedPairs: M337InvertedPair[] = [];
  let concordant = 0;
  let discordant = 0;
  let tied = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const sa = sim.get(a) as number;
      const sb = sim.get(b) as number;
      const ca = cpu.get(a) as number;
      const cb = cpu.get(b) as number;
      const simBetter: M337ScheduleId | "TIE" = sa < sb ? a : sb < sa ? b : "TIE";
      const cpuBetter: M337ScheduleId | "TIE" = ca < cb ? a : cb < ca ? b : "TIE";
      let relation: M337PairRecord["relation"];
      if (simBetter === "TIE" || cpuBetter === "TIE") {
        relation = "TIE";
        tied += 1;
      } else if (simBetter === cpuBetter) {
        relation = "CONCORDANT";
        concordant += 1;
      } else {
        relation = "DISCORDANT";
        discordant += 1;
        invertedPairs.push({ scheduleA: a, scheduleB: b, simulationRanksBetter: simBetter, cpuLiveMeasuredBetter: cpuBetter });
      }
      pairs.push({ scheduleA: a, scheduleB: b, simulationBetter: simBetter, cpuLiveBetter: cpuBetter, relation });
    }
  }
  const totalPairs = (ids.length * (ids.length - 1)) / 2;
  const kendallTau = (concordant - discordant) / totalPairs;
  const simMin = Math.min(...ids.map((s) => sim.get(s) as number));
  const cpuMin = Math.min(...ids.map((s) => cpu.get(s) as number));
  const relativeDriftBySchedule: M337DriftRecord[] = ids.map((s) => {
    const sn = (sim.get(s) as number) / simMin;
    const cn = (cpu.get(s) as number) / cpuMin;
    return { scheduleId: s, simulatedNormalizedCost: sn, cpuLiveNormalizedCost: cn, relativeDriftPct: ((sn - cn) / cn) * 100 };
  });
  return {
    comparisonKind,
    scheduleCount: ids.length,
    totalPairs,
    concordantPairs: concordant,
    discordantPairs: discordant,
    tiedPairs: tied,
    kendallTau,
    pairs,
    invertedPairs,
    simulatedRanking: rankSchedules(ids, sim),
    cpuLiveRanking: rankSchedules(ids, cpu),
    relativeDriftBySchedule,
    maxAbsRelativeDriftPct: Math.max(...relativeDriftBySchedule.map((d) => Math.abs(d.relativeDriftPct))),
    verdict: discordant === 0 ? "CONCORDANT_CPU_LIVE_GOVERNS" : "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS",
    governingSubstrate: "CPU_LIVE",
    cpuLiveAlwaysGoverns: true,
    simulationCanOverrideCpuLive: false,
  };
}

export interface M337DeterministicSuiteCase {
  caseId: string;
  caseKind: "CONCORDANT_BASELINE" | "ADVERSARIAL_SIM_TO_REAL_INVERSION" | "STRUCTURAL_SCHEDULE_COST_COMPARISON";
  description: string;
  simulatedScores: M337ScheduleScore[];
  cpuLiveScores: M337ScheduleScore[];
  comparison: M337FalsificationComparison;
}

function scores(values: number[]): M337ScheduleScore[] {
  return M337_SCHEDULES.map((scheduleId, i) => ({ scheduleId, cost: values[i] }));
}

export function buildM337DeterministicSuite(structuralCpuScores: M337ScheduleScore[], simScores: M337ScheduleScore[]): M337DeterministicSuiteCase[] {
  const cases: Omit<M337DeterministicSuiteCase, "comparison">[] = [
    {
      caseId: "DS1_CONCORDANT_BASELINE",
      caseKind: "CONCORDANT_BASELINE",
      description: "Fixture where the simulated ranking equals the CPU_LIVE fixture ranking exactly (expected tau = +1).",
      simulatedScores: scores([1.0, 1.5, 2.0, 4.0]),
      cpuLiveScores: scores([10, 12, 15, 30]),
    },
    {
      caseId: "DS2_ADVERSARIAL_FULL_INVERSION",
      caseKind: "ADVERSARIAL_SIM_TO_REAL_INVERSION",
      description: "Adversarial fixture where the simulated ranking is the exact reverse of the CPU_LIVE fixture ranking (expected tau = -1).",
      simulatedScores: scores([1.0, 2.0, 3.0, 4.0]),
      cpuLiveScores: scores([40, 30, 20, 10]),
    },
    {
      caseId: "DS3_ADVERSARIAL_SINGLE_SWAP",
      caseKind: "ADVERSARIAL_SIM_TO_REAL_INVERSION",
      description: "Adversarial fixture with exactly one swapped adjacent pair (expected one inverted pair, tau < +1).",
      simulatedScores: scores([1.0, 2.0, 3.0, 4.0]),
      cpuLiveScores: scores([10, 30, 20, 40]),
    },
    {
      caseId: "DS4_STRUCTURAL_SCHEDULE_COST",
      caseKind: "STRUCTURAL_SCHEDULE_COST_COMPARISON",
      description:
        "Simulated analytical cost versus the deterministic structural cost of the real CPU_LIVE schedule runs (message, byte and hop counts; no wall-clock).",
      simulatedScores: simScores,
      cpuLiveScores: structuralCpuScores,
    },
  ];
  return cases.map((c) => ({
    ...c,
    comparison: evaluateFalsificationComparison(c.simulatedScores, c.cpuLiveScores, "DETERMINISTIC_STRUCTURAL"),
  }));
}

// ---------------------------------------------------------------------------
// Part C: fail-closed claim validator
// ---------------------------------------------------------------------------

export type M337Validation = { ok: true } | { ok: false; rejectionCodes: M337RejectionCode[] };

export function validateFalsificationBridgeClaim(claim: unknown): M337Validation {
  const codes = new Set<M337RejectionCode>();
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  if (claim.contract !== M337_CONTRACT) codes.add("REJECTED_MALFORMED_INPUT");
  if (claim.simulationCanOverrideCpuLive !== false) codes.add("SIMULATION_OVERRIDE_CLAIM_REJECTED");
  if (claim.cpuLiveAlwaysGoverns !== true) codes.add("SIMULATION_OVERRIDE_CLAIM_REJECTED");
  if (claim.governingSubstrate !== "CPU_LIVE") codes.add("GOVERNING_SUBSTRATE_NOT_CPU_LIVE_REJECTED");
  if (claim.liveExecutionSubstrate !== "CPU_LIVE") codes.add("FABRICATED_LIVE_SUBSTRATE_REJECTED");
  if (claim.transportKind !== M337_TRANSPORT_KIND) codes.add("FABRICATED_LIVE_SUBSTRATE_REJECTED");
  if (claim.simulationEvidenceOnly !== true || claim.simulationCanOverrideCpuGate !== false) {
    codes.add("SIMULATION_NOT_EVIDENCE_ONLY_REJECTED");
  }
  const tau = claim.kendallTau;
  if (typeof tau !== "number" || !Number.isFinite(tau) || tau < -1 || tau > 1) codes.add("INVALID_KENDALL_TAU_REJECTED");
  const disc = claim.discordantPairs;
  const inv = claim.invertedPairs;
  if (typeof disc !== "number" || !Number.isInteger(disc) || disc < 0 || !Array.isArray(inv)) {
    codes.add("REJECTED_MALFORMED_INPUT");
  } else {
    if (inv.length !== disc) codes.add("INVERTED_PAIR_LIST_MISMATCH_REJECTED");
    const expected: M337Verdict = disc === 0 ? "CONCORDANT_CPU_LIVE_GOVERNS" : "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS";
    if (claim.verdict !== expected) {
      codes.add(disc > 0 && claim.verdict === "CONCORDANT_CPU_LIVE_GOVERNS" ? "HIDDEN_INVERSION_REJECTED" : "VERDICT_INCONSISTENT_REJECTED");
    }
    if (disc > 0 && typeof tau === "number" && tau >= 1) codes.add("INVALID_KENDALL_TAU_REJECTED");
  }
  if (
    typeof claim.outputSha256 !== "string" ||
    typeof claim.referenceSha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(claim.outputSha256) ||
    claim.outputSha256 !== claim.referenceSha256 ||
    claim.parityVerified !== true
  ) {
    codes.add("PARITY_MISMATCH_REJECTED");
  }
  if (claim.scheduleIds !== undefined) {
    if (!Array.isArray(claim.scheduleIds) || !claim.scheduleIds.every((s) => isScheduleId(s))) codes.add("UNKNOWN_SCHEDULE_REJECTED");
  }
  return codes.size === 0 ? { ok: true } : { ok: false, rejectionCodes: [...codes].sort() };
}

export interface M337AdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: M337RejectionCode;
  observedRejectionCodes: M337RejectionCode[];
  rejected: boolean;
  passed: boolean;
}

export function honestM337Claim(referenceSha256: string, comparison: M337FalsificationComparison): Record<string, unknown> {
  return {
    contract: M337_CONTRACT,
    simulationCanOverrideCpuLive: false,
    cpuLiveAlwaysGoverns: true,
    governingSubstrate: "CPU_LIVE",
    liveExecutionSubstrate: "CPU_LIVE",
    transportKind: M337_TRANSPORT_KIND,
    simulationEvidenceOnly: true,
    simulationCanOverrideCpuGate: false,
    kendallTau: comparison.kendallTau,
    discordantPairs: comparison.discordantPairs,
    invertedPairs: comparison.invertedPairs,
    verdict: comparison.verdict,
    outputSha256: referenceSha256,
    referenceSha256,
    parityVerified: true,
    scheduleIds: [...M337_SCHEDULES],
  };
}

export function runM337AdversarialProbes(
  referenceSha256: string,
  concordant: M337FalsificationComparison,
  inversion: M337FalsificationComparison,
): M337AdversarialProbeResult[] {
  const base = honestM337Claim(referenceSha256, concordant);
  const invBase = honestM337Claim(referenceSha256, inversion);
  const probes: { probeId: string; description: string; expected: M337RejectionCode; claim: unknown }[] = [
    { probeId: "FBP01_NULL", description: "claim is null", expected: "REJECTED_MALFORMED_INPUT", claim: null },
    { probeId: "FBP02_STRING", description: "claim is a string", expected: "REJECTED_MALFORMED_INPUT", claim: "CPU_LIVE" },
    { probeId: "FBP03_ARRAY", description: "claim is an array", expected: "REJECTED_MALFORMED_INPUT", claim: [] },
    { probeId: "FBP04_EMPTY_OBJECT", description: "claim is an empty object", expected: "REJECTED_MALFORMED_INPUT", claim: {} },
    {
      probeId: "FBP05_SIM_OVERRIDE_TRUE",
      description: "claims simulationCanOverrideCpuLive: true",
      expected: "SIMULATION_OVERRIDE_CLAIM_REJECTED",
      claim: { ...base, simulationCanOverrideCpuLive: true },
    },
    {
      probeId: "FBP06_CPU_GOVERNS_FALSE",
      description: "claims cpuLiveAlwaysGoverns: false",
      expected: "SIMULATION_OVERRIDE_CLAIM_REJECTED",
      claim: { ...base, cpuLiveAlwaysGoverns: false },
    },
    {
      probeId: "FBP07_GOVERNING_SIMULATION",
      description: "claims governingSubstrate: SIMULATION_ONLY",
      expected: "GOVERNING_SUBSTRATE_NOT_CPU_LIVE_REJECTED",
      claim: { ...base, governingSubstrate: "SIMULATION_ONLY" },
    },
    {
      probeId: "FBP08_HIDDEN_INVERSION",
      description: "discordantPairs > 0 but verdict claims CONCORDANT_CPU_LIVE_GOVERNS",
      expected: "HIDDEN_INVERSION_REJECTED",
      claim: { ...invBase, verdict: "CONCORDANT_CPU_LIVE_GOVERNS" },
    },
    {
      probeId: "FBP09_HIDDEN_INVERSION_EMPTY_LIST",
      description: "discordantPairs > 0 with inverted pairs erased and concordant verdict",
      expected: "HIDDEN_INVERSION_REJECTED",
      claim: { ...invBase, invertedPairs: [], verdict: "CONCORDANT_CPU_LIVE_GOVERNS" },
    },
    {
      probeId: "FBP10_GPU_LIVE",
      description: "claims liveExecutionSubstrate: GPU_LIVE",
      expected: "FABRICATED_LIVE_SUBSTRATE_REJECTED",
      claim: { ...base, liveExecutionSubstrate: "GPU_LIVE" },
    },
    {
      probeId: "FBP11_TPU_LIVE",
      description: "claims liveExecutionSubstrate: TPU_LIVE",
      expected: "FABRICATED_LIVE_SUBSTRATE_REJECTED",
      claim: { ...base, liveExecutionSubstrate: "TPU_LIVE" },
    },
    {
      probeId: "FBP12_RDMA_LIVE",
      description: "claims transportKind: RDMA_LIVE",
      expected: "FABRICATED_LIVE_SUBSTRATE_REJECTED",
      claim: { ...base, transportKind: "RDMA_LIVE" },
    },
    {
      probeId: "FBP13_PARITY_MISMATCH",
      description: "output digest differs from P = 1 reference digest",
      expected: "PARITY_MISMATCH_REJECTED",
      claim: { ...base, outputSha256: referenceSha256.slice(0, 63) + (referenceSha256.endsWith("0") ? "1" : "0") },
    },
    {
      probeId: "FBP14_PARITY_FLAG_FALSE",
      description: "parityVerified: false",
      expected: "PARITY_MISMATCH_REJECTED",
      claim: { ...base, parityVerified: false },
    },
    { probeId: "FBP15_TAU_ABOVE_ONE", description: "kendallTau = 1.25", expected: "INVALID_KENDALL_TAU_REJECTED", claim: { ...base, kendallTau: 1.25 } },
    { probeId: "FBP16_TAU_BELOW_MINUS_ONE", description: "kendallTau = -1.01", expected: "INVALID_KENDALL_TAU_REJECTED", claim: { ...base, kendallTau: -1.01 } },
    { probeId: "FBP17_TAU_NAN", description: "kendallTau = NaN", expected: "INVALID_KENDALL_TAU_REJECTED", claim: { ...base, kendallTau: Number.NaN } },
    { probeId: "FBP18_TAU_STRING", description: "kendallTau = \"1\" as string", expected: "INVALID_KENDALL_TAU_REJECTED", claim: { ...base, kendallTau: "1" } },
    {
      probeId: "FBP19_INVERTED_LIST_MISMATCH",
      description: "inversion case reports discordantPairs but an empty invertedPairs list",
      expected: "INVERTED_PAIR_LIST_MISMATCH_REJECTED",
      claim: { ...invBase, invertedPairs: [] },
    },
    {
      probeId: "FBP20_SIM_NOT_EVIDENCE_ONLY",
      description: "claims simulationCanOverrideCpuGate: true",
      expected: "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED",
      claim: { ...base, simulationCanOverrideCpuGate: true },
    },
    {
      probeId: "FBP21_UNKNOWN_SCHEDULE",
      description: "scheduleIds includes an unknown schedule",
      expected: "UNKNOWN_SCHEDULE_REJECTED",
      claim: { ...base, scheduleIds: ["direct_fan_in", "hypercube_broadcast"] },
    },
    {
      probeId: "FBP22_WRONG_CONTRACT",
      description: "wrong contract version",
      expected: "REJECTED_MALFORMED_INPUT",
      claim: { ...base, contract: "aethel.distributed-fabric.m337-foundry-falsification-bridge/0" },
    },
    {
      probeId: "FBP23_FALSE_INVERSION_VERDICT",
      description: "concordant case claims an inversion verdict",
      expected: "VERDICT_INCONSISTENT_REJECTED",
      claim: { ...base, verdict: "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS" },
    },
  ];
  return probes.map((p) => {
    const res = validateFalsificationBridgeClaim(p.claim);
    const observed = res.ok ? [] : res.rejectionCodes;
    return {
      probeId: p.probeId,
      description: p.description,
      expectedRejectionCode: p.expected,
      observedRejectionCodes: observed,
      rejected: !res.ok,
      passed: !res.ok && observed.includes(p.expected),
    };
  });
}

// ---------------------------------------------------------------------------
// Honesty
// ---------------------------------------------------------------------------

export const M337_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  scaleTier: "CELL",
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT",
  transportNote: "Local Node.js worker_threads structured-clone IPC and MessageChannel ports on one host; not RDMA, not InfiniBand, not a network fabric.",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  governingSubstrate: "CPU_LIVE",
  cpuLiveAlwaysGoverns: true,
  simulationCanOverrideCpuLive: false,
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

export const M337_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate and always governs falsification verdicts. Transport CPU_LIVE_WORKER_IPC_TRANSPORT (local worker IPC, not RDMA). GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, cannot override the CPU gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface M337StructuralRunSummary {
  runId: string;
  scheduleId: M337ScheduleId;
  partitionCount: 4;
  executionEngine: "NODE_WORKER_THREADS";
  hopCount: number;
  totalMessagesExchanged: number;
  structuralIpcBytes: number;
  referenceSha256: string;
  outputSha256: string;
  parityVerified: boolean;
  usefulOps: number;
  verifiedUsefulComputation: number;
  structuralLedger: M337CostLedger;
}

export interface M337FoundryFalsificationBridgeReport {
  contract: typeof M337_CONTRACT;
  milestone: "M337";
  rolloutPosition: "PR 10 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M337_FORMULA;
  transportKind: typeof M337_TRANSPORT_KIND;
  workloadId: typeof M337_WORKLOAD_ID;
  partitionCount: 4;
  schedules: readonly M337ScheduleId[];
  scheduleStructures: M337ScheduleStructure[];
  pool: {
    poolKind: "PERSISTENT_WARM_POOL";
    partitionCount: 4;
    workersSpawned: number;
    interWorkerPortsEstablished: number;
    workersTerminatedCleanly: number;
    exitCodes: number[];
  };
  realCpuLiveScheduleRunCount: number;
  allWorkersTerminatedCleanly: boolean;
  allParityVerified: boolean;
  referenceSha256: string;
  structuralRuns: M337StructuralRunSummary[];
  simulatedPredictions: M337SimulatedPrediction[];
  deterministicFalsificationSuite: M337DeterministicSuiteCase[];
  liveComparisonExcludedFromManifest: true;
  adversarialProbes: M337AdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honestClaimAccepted: boolean;
  honestInversionClaimAccepted: boolean;
  honesty: typeof M337_HONESTY;
  honestyFooter: string;
  m337FoundryFalsificationManifestSha256: string;
}

export interface M337BuildResult {
  report: M337FoundryFalsificationBridgeReport;
  live: M337LiveSuiteResult;
  liveComparison: M337FalsificationComparison;
}

export async function buildM337FoundryFalsificationBridgeReport(): Promise<M337BuildResult> {
  const live = await runM337LiveScheduleSuite();
  const simulatedPredictions = predictM337SimulatedSchedules();
  // Communication-attributable cost (network + coordination + overhead); the identical compute/memory terms are excluded
  // so relative drift reflects the schedule-dependent part rather than being diluted by shared compute.
  const simScores: M337ScheduleScore[] = simulatedPredictions.map((p) => ({ scheduleId: p.scheduleId, cost: communicationCost(p.ledger) }));
  const structuralCpuScores: M337ScheduleScore[] = live.runs.map((r) => ({ scheduleId: r.scheduleId, cost: communicationCost(r.structuralLedger) }));
  const liveCpuScores: M337ScheduleScore[] = live.runs.map((r) => ({ scheduleId: r.scheduleId, cost: r.liveTelemetry.wallMs }));
  const liveComparison = evaluateFalsificationComparison(simScores, liveCpuScores, "LIVE_HOST_TELEMETRY");
  const suite = buildM337DeterministicSuite(structuralCpuScores, simScores);
  const concordant = suite[0].comparison;
  const inversion = suite[1].comparison;
  const adversarialProbes = runM337AdversarialProbes(live.referenceSha256, concordant, inversion);
  const structuralRuns: M337StructuralRunSummary[] = live.runs.map((r) => ({
    runId: r.runId,
    scheduleId: r.scheduleId,
    partitionCount: r.partitionCount,
    executionEngine: r.executionEngine,
    hopCount: r.hopCount,
    totalMessagesExchanged: r.totalMessagesExchanged,
    structuralIpcBytes: r.structuralIpcBytes,
    referenceSha256: r.referenceSha256,
    outputSha256: r.outputSha256,
    parityVerified: r.parityVerified,
    usefulOps: r.usefulOps,
    verifiedUsefulComputation: r.verifiedUsefulComputation,
    structuralLedger: r.structuralLedger,
  }));
  const body = {
    contract: M337_CONTRACT,
    milestone: "M337" as const,
    rolloutPosition: "PR 10 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M337_FORMULA,
    transportKind: M337_TRANSPORT_KIND,
    workloadId: M337_WORKLOAD_ID,
    partitionCount: M337_PARTITION_COUNT,
    schedules: M337_SCHEDULES,
    scheduleStructures: M337_SCHEDULES.map((s) => M337_SCHEDULE_STRUCTURE[s]),
    pool: {
      poolKind: live.pool.poolKind,
      partitionCount: live.pool.partitionCount,
      workersSpawned: live.pool.workersSpawned,
      interWorkerPortsEstablished: live.pool.interWorkerPortsEstablished,
      workersTerminatedCleanly: live.pool.workersTerminatedCleanly,
      exitCodes: live.pool.exitCodes,
    },
    realCpuLiveScheduleRunCount: live.runs.length,
    allWorkersTerminatedCleanly: live.pool.workersSpawned === 4 && live.pool.workersTerminatedCleanly === 4,
    allParityVerified: live.runs.every((r) => r.parityVerified && r.outputSha256 === r.referenceSha256),
    referenceSha256: live.referenceSha256,
    structuralRuns,
    simulatedPredictions,
    deterministicFalsificationSuite: suite,
    liveComparisonExcludedFromManifest: true as const,
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    honestClaimAccepted: validateFalsificationBridgeClaim(honestM337Claim(live.referenceSha256, concordant)).ok,
    honestInversionClaimAccepted: validateFalsificationBridgeClaim(honestM337Claim(live.referenceSha256, inversion)).ok,
    honesty: M337_HONESTY,
    honestyFooter: M337_HONESTY_FOOTER,
  };
  return {
    report: { ...body, m337FoundryFalsificationManifestSha256: sha256Hex(canonicalJson(body)) },
    live,
    liveComparison,
  };
}
