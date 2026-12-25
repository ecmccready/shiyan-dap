/**
 * M349 CPU_LIVE Multi-Worker Constraint Discovery Probe (PR 2 of 20, M348-M367 Agent-Acquired
 * Distributed Workload Loop).
 *
 * Second stage of the loop: Intake (M348) -> Constraint Discovery (M349) -> Strategy Selection ->
 * Recursive Verified Improvement.
 *
 * Real CPU_LIVE micro-probes on Node.js worker_threads with SharedArrayBuffer / Atomics barriers and
 * MessageChannel IPC empirically discover the computational constraints of an agent-acquired
 * distributed workload:
 *   - Compute probe: deterministic integer partitioned reduction across P = 1, 2, 4 workers, exact
 *     SHA-256 output parity against the in-process single-threaded reference (fail-closed).
 *   - Memory-stride probe: sequential (stride-1) vs strided (stride-16) traversal inside a worker,
 *     exact SHA-256 parity, real measured time ratio (CPU cache/DRAM sensitivity only).
 *   - IPC / barrier probe: real multi-worker Atomics barrier rounds plus MessageChannel payload
 *     exchange across P = 2, 4 workers, real coordination and transport milliseconds.
 *   - Spawn-tax probe: cold worker spawn vs warm persistent worker pool round-trip latency.
 *
 * Two views are produced per profile:
 *   - Live CPU_LIVE measurements (real wall-clock ms; vary run to run; NEVER hashed).
 *   - Deterministic structural constraint fingerprint (profile, sizes, P, rounds, strides, output
 *     digests, worker-execution counts, honesty fields; zero wall-clock jitter). The published
 *     m349ConstraintDiscoveryManifestSha256 covers only the deterministic view.
 *
 * Honesty: CPU is the sole live customer execution substrate. Transport is local worker_threads
 * MessageChannel IPC (CPU_LIVE_WORKER_IPC_TRANSPORT), not RDMA or InfiniBand. No GPU/TPU/HBM is
 * claimed. Live timings are harness measurements on this host, not customer measurements.
 * Self-contained: imports only node builtins. Does not import the still-open M348 intake module.
 */
import { createHash } from "node:crypto";
import { MessageChannel, Worker, type MessagePort } from "node:worker_threads";

export const M349_CONTRACT = "aethel.agent-workload-loop.m349-constraint-discovery-probe/1" as const;
export const M349_MILESTONE = "M349" as const;
export const M349_PR_POSITION = "PR 2 of 20" as const;
export const M349_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M349_LOOP_STAGE = "CONSTRAINT_DISCOVERY" as const;
export const M349_UPSTREAM_INTAKE = "M348 Agent-Acquired Distributed Workload Intake (referenced by identifier only; not imported)" as const;
export const M349_UPSTREAM_FABRIC = "M328-M347 Distributed Compute Fabric" as const;
export const M349_TRANSPORT_KIND = "CPU_LIVE_WORKER_IPC_TRANSPORT" as const;
export const M349_COMPUTE_PARTITION_COUNTS: readonly number[] = Object.freeze([1, 2, 4]);
export const M349_COORDINATION_PARTITION_COUNTS: readonly number[] = Object.freeze([2, 4]);
export const M349_MEMORY_STRIDES: readonly number[] = Object.freeze([1, 16]);
export const M349_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m349-constraint-discovery-probe.ts",
  "scripts/check-m349-constraint-discovery-probe.ts",
]);
export const M349_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M349HonestyBlock {
  readonly substrate: "CPU_LIVE";
  readonly transport: "CPU_LIVE_WORKER_IPC_TRANSPORT";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA";
}

export const M349_HONESTY: M349HonestyBlock = Object.freeze({
  substrate: "CPU_LIVE",
  transport: "CPU_LIVE_WORKER_IPC_TRANSPORT",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
});

// ---------------------------------------------------------------------------
// Canonical workload profiles (identifiers mirror the M348 reference intake batch)
// ---------------------------------------------------------------------------

export type M349ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export type M349WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export interface M349WorkloadProfile {
  readonly profileId: M349ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M349WorkloadKind;
  readonly computeElements: number;
  readonly computeInnerRounds: number;
  readonly memoryElements: number;
  readonly memoryPasses: number;
  readonly barrierRounds: number;
  readonly ipcPayloadBytes: number;
  readonly ipcRounds: number;
  readonly poolWorkers: number;
}

export const M349_WORKLOAD_PROFILES: readonly M349WorkloadProfile[] = Object.freeze([
  Object.freeze({
    profileId: "compute_heavy_reduction",
    intakeWorkloadId: "wl-agent-reduction-bucket-262144",
    workloadKind: "partitioned_reduction",
    computeElements: 262_144,
    computeInnerRounds: 6,
    memoryElements: 262_144,
    memoryPasses: 4,
    barrierRounds: 16,
    ipcPayloadBytes: 4096,
    ipcRounds: 32,
    poolWorkers: 4,
  }),
  Object.freeze({
    profileId: "memory_stride_kernel",
    intakeWorkloadId: "wl-market-stride-gather-131072",
    workloadKind: "stride_memory_kernel",
    computeElements: 131_072,
    computeInnerRounds: 2,
    memoryElements: 1_048_576,
    memoryPasses: 6,
    barrierRounds: 16,
    ipcPayloadBytes: 16_384,
    ipcRounds: 32,
    poolWorkers: 4,
  }),
  Object.freeze({
    profileId: "barrier_heavy_stencil",
    intakeWorkloadId: "wl-partner-barrier-stencil-65536",
    workloadKind: "iterative_barrier_stencil",
    computeElements: 65_536,
    computeInnerRounds: 4,
    memoryElements: 262_144,
    memoryPasses: 4,
    barrierRounds: 128,
    ipcPayloadBytes: 1024,
    ipcRounds: 64,
    poolWorkers: 4,
  }),
  Object.freeze({
    profileId: "mixed_pipeline_transform",
    intakeWorkloadId: "wl-workspace-a-pipeline-transform-98304",
    workloadKind: "pipeline_transform",
    computeElements: 98_304,
    computeInnerRounds: 4,
    memoryElements: 524_288,
    memoryPasses: 4,
    barrierRounds: 48,
    ipcPayloadBytes: 65_536,
    ipcRounds: 32,
    poolWorkers: 4,
  }),
] as const);

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return "null";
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

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Deterministic inputs and references
// ---------------------------------------------------------------------------

function lcgNext(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

function generateWords(n: number, seed: number): Uint32Array {
  const out = new Uint32Array(n);
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = lcgNext(s);
    out[i] = s;
  }
  return out;
}

function seedFor(profile: M349WorkloadProfile, salt: number): number {
  let h = 0x811c9dc5 ^ salt;
  for (let i = 0; i < profile.profileId.length; i++) {
    h = Math.imul(h ^ profile.profileId.charCodeAt(i), 16777619) >>> 0;
  }
  return h >>> 0;
}

function mixWord(v: number, i: number, r: number): number {
  return Math.imul(((v ^ Math.imul(i + 1, 0x85ebca6b)) ^ Math.imul(r + 1, 0x27d4eb2f)) >>> 0, 0xc2b2ae35) >>> 0;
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

function computeOutputText(profile: M349WorkloadProfile, sum: number, xor: number): string {
  return ["m349-compute", profile.profileId, profile.computeElements, profile.computeInnerRounds, sum >>> 0, xor >>> 0].join("|");
}

/** Single-threaded in-process reference for the partitioned reduction. */
export function referenceComputeDigest(profile: M349WorkloadProfile): string {
  const data = generateWords(profile.computeElements, seedFor(profile, 1));
  let sum = 0;
  let xor = 0;
  for (let r = 0; r < profile.computeInnerRounds; r++) {
    for (let i = 0; i < data.length; i++) {
      const m = mixWord(data[i], i, r);
      sum = (sum + m) >>> 0;
      xor = (xor ^ m) >>> 0;
    }
  }
  return sha256Hex(computeOutputText(profile, sum, xor));
}

function memoryOutputText(profile: M349WorkloadProfile, sum: number, xor: number): string {
  return ["m349-memory", profile.profileId, profile.memoryElements, profile.memoryPasses, sum >>> 0, xor >>> 0].join("|");
}

/** Single-threaded reference traversal (stride 1) for the memory-stride probe. */
export function referenceMemoryDigest(profile: M349WorkloadProfile): string {
  const data = generateWords(profile.memoryElements, seedFor(profile, 2));
  let sum = 0;
  let xor = 0;
  for (let pass = 0; pass < profile.memoryPasses; pass++) {
    for (let i = 0; i < data.length; i++) {
      const m = mixWord(data[i], i, pass);
      sum = (sum + m) >>> 0;
      xor = (xor ^ m) >>> 0;
    }
  }
  return sha256Hex(memoryOutputText(profile, sum, xor));
}

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread)
// ---------------------------------------------------------------------------

export const M349_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { performance } = require("node:perf_hooks");

function mixWord(v, i, r) {
  return Math.imul(((v ^ Math.imul(i + 1, 0x85ebca6b)) ^ Math.imul(r + 1, 0x27d4eb2f)) >>> 0, 0xc2b2ae35) >>> 0;
}

function barrierArrive(barrier, P) {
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
      if (Date.now() > deadline) throw new Error("M349 barrier timeout");
    }
  }
}

parentPort.postMessage({ kind: "ready", threadId: workerData.threadSlot });

parentPort.on("message", (task) => {
  if (!task || typeof task !== "object") return;
  if (task.kind === "compute") {
    const data = new Uint32Array(task.data);
    const t0 = performance.now();
    let sum = 0;
    let xor = 0;
    for (let r = 0; r < task.innerRounds; r++) {
      for (let i = task.rangeStart; i < task.rangeEnd; i++) {
        const m = mixWord(data[i], i, r);
        sum = (sum + m) >>> 0;
        xor = (xor ^ m) >>> 0;
      }
    }
    const t1 = performance.now();
    parentPort.postMessage({ kind: "compute_result", workerIndex: task.workerIndex, sum: sum >>> 0, xor: xor >>> 0, computeMs: t1 - t0 });
    return;
  }
  if (task.kind === "memory") {
    const data = new Uint32Array(task.data);
    const n = data.length;
    const stride = task.stride;
    const t0 = performance.now();
    let sum = 0;
    let xor = 0;
    for (let pass = 0; pass < task.passes; pass++) {
      if (stride === 1) {
        for (let i = 0; i < n; i++) {
          const m = mixWord(data[i], i, pass);
          sum = (sum + m) >>> 0;
          xor = (xor ^ m) >>> 0;
        }
      } else {
        for (let off = 0; off < stride; off++) {
          for (let i = off; i < n; i += stride) {
            const m = mixWord(data[i], i, pass);
            sum = (sum + m) >>> 0;
            xor = (xor ^ m) >>> 0;
          }
        }
      }
    }
    const t1 = performance.now();
    parentPort.postMessage({ kind: "memory_result", stride: stride, sum: sum >>> 0, xor: xor >>> 0, traverseMs: t1 - t0 });
    return;
  }
  if (task.kind === "barrier") {
    const barrier = new Int32Array(task.barrier);
    const P = task.partitionCount;
    barrierArrive(barrier, P); // start gate: all workers begin rounds together
    const t0 = performance.now();
    for (let r = 0; r < task.rounds; r++) barrierArrive(barrier, P);
    const t1 = performance.now();
    parentPort.postMessage({ kind: "barrier_result", workerIndex: task.workerIndex, rounds: task.rounds, barrierMs: t1 - t0 });
    return;
  }
  if (task.kind === "attach_port") {
    const port = task.port;
    port.on("message", (payload) => {
      port.postMessage(payload);
    });
    if (typeof port.start === "function") port.start();
    parentPort.postMessage({ kind: "port_attached", workerIndex: task.workerIndex });
    return;
  }
  if (task.kind === "ping") {
    parentPort.postMessage({ kind: "pong", seq: task.seq });
    return;
  }
  if (task.kind === "shutdown") {
    parentPort.close();
  }
});
`;

// ---------------------------------------------------------------------------
// Worker helpers
// ---------------------------------------------------------------------------

interface SpawnedWorker {
  worker: Worker;
  ready: Promise<void>;
  exited: Promise<number>;
}

function spawnWorker(slot: number): SpawnedWorker {
  const worker = new Worker(M349_INLINE_WORKER_SCRIPT, { eval: true, workerData: { threadSlot: slot } });
  worker.setMaxListeners(0);
  const ready = new Promise<void>((resolve, reject) => {
    const onMsg = (m: unknown) => {
      if (isRecord(m) && m.kind === "ready") {
        worker.off("message", onMsg);
        resolve();
      }
    };
    worker.on("message", onMsg);
    worker.once("error", (e) => reject(e));
  });
  const exited = new Promise<number>((resolve) => {
    worker.once("exit", (code) => resolve(code));
  });
  return { worker, ready, exited };
}

function nextMessage(worker: Worker, kind: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const onMsg = (m: unknown) => {
      if (isRecord(m) && m.kind === kind) {
        worker.off("message", onMsg);
        resolve(m);
      }
    };
    worker.on("message", onMsg);
    worker.once("error", (e) => reject(e));
  });
}

async function terminateAll(spawned: SpawnedWorker[]): Promise<void> {
  await Promise.all(spawned.map((s) => s.worker.terminate()));
  await Promise.all(spawned.map((s) => s.exited));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function num(v: unknown): number {
  return typeof v === "number" ? v : Number.NaN;
}

// ---------------------------------------------------------------------------
// Probe results
// ---------------------------------------------------------------------------

export interface M349ComputeRun {
  partitionCount: number;
  workersExecuted: number;
  workerThreadIds: number[];
  referenceDigestSha256: string;
  partitionedDigestSha256: string;
  parityVerified: boolean;
  wallMs: number;
  workerComputeMsSum: number;
  maxWorkerComputeMs: number;
}

export interface M349MemoryRun {
  stride: number;
  digestSha256: string;
  traverseMs: number;
}

export interface M349CoordinationRun {
  partitionCount: number;
  workersExecuted: number;
  workerThreadIds: number[];
  barrierRounds: number;
  barrierMs: number;
  ipcRounds: number;
  ipcPayloadBytes: number;
  ipcMessagesExchanged: number;
  ipcTransportMs: number;
}

export interface M349SpawnRun {
  coldTrials: number;
  coldSpawnTaxMs: number;
  coldSpawnTrialsMs: number[];
  warmTrials: number;
  warmPoolOverheadMs: number;
  warmPoolTrialsMs: number[];
  poolWorkers: number;
  poolThreadIds: number[];
}

export interface CpuLiveConstraintDiscoveryReport extends M349HonestyBlock {
  readonly contract: typeof M349_CONTRACT;
  readonly milestone: "M349";
  readonly loopStage: "CONSTRAINT_DISCOVERY";
  readonly profileId: M349ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M349WorkloadKind;
  readonly workersExecuted: number;
  readonly workerExecutionObserved: boolean;
  readonly parityVerified: boolean;
  readonly referenceDigestSha256: string;
  readonly partitionedDigestSha256: string;
  readonly computeMs: number;
  readonly memoryProbeRatio: number;
  readonly coordinationBarrierMs: number;
  readonly ipcTransportMs: number;
  readonly coldSpawnTaxMs: number;
  readonly warmPoolOverheadMs: number;
  readonly liveMeasurements: {
    readonly measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA";
    readonly computeRuns: readonly M349ComputeRun[];
    readonly memoryRuns: readonly M349MemoryRun[];
    readonly memorySequentialMs: number;
    readonly memoryStridedMs: number;
    readonly coordinationRuns: readonly M349CoordinationRun[];
    readonly spawn: M349SpawnRun;
  };
  readonly structuralFingerprint: M349StructuralFingerprint;
  readonly structuralFingerprintSha256: string;
}

export interface M349StructuralFingerprint {
  readonly contract: typeof M349_CONTRACT;
  readonly profileId: M349ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M349WorkloadKind;
  readonly computeElements: number;
  readonly computeInnerRounds: number;
  readonly computePartitionCounts: readonly number[];
  readonly computeReferenceDigestSha256: string;
  readonly computePartitionedDigestsSha256: readonly string[];
  readonly computeWorkersExecuted: readonly number[];
  readonly memoryElements: number;
  readonly memoryPasses: number;
  readonly memoryStrides: readonly number[];
  readonly memoryReferenceDigestSha256: string;
  readonly memoryStrideDigestsSha256: readonly string[];
  readonly coordinationPartitionCounts: readonly number[];
  readonly barrierRounds: number;
  readonly coordinationWorkersExecuted: readonly number[];
  readonly ipcRounds: number;
  readonly ipcPayloadBytes: number;
  readonly ipcMessagesExchanged: readonly number[];
  readonly poolWorkers: number;
  readonly poolWorkersExecuted: number;
  readonly parityVerified: boolean;
  readonly honesty: M349HonestyBlock;
}

// ---------------------------------------------------------------------------
// Individual probes
// ---------------------------------------------------------------------------

async function runComputeProbe(profile: M349WorkloadProfile, p: number): Promise<M349ComputeRun> {
  const reference = referenceComputeDigest(profile);
  const data = generateWords(profile.computeElements, seedFor(profile, 1));
  const ranges = partitionRanges(profile.computeElements, p);
  const t0 = performance.now();
  const spawned = Array.from({ length: p }, (_, i) => spawnWorker(i));
  try {
    await Promise.all(spawned.map((s) => s.ready));
    const results = spawned.map((s) => nextMessage(s.worker, "compute_result"));
    spawned.forEach((s, i) => {
      s.worker.postMessage({
        kind: "compute",
        workerIndex: i,
        rangeStart: ranges[i].start,
        rangeEnd: ranges[i].end,
        innerRounds: profile.computeInnerRounds,
        data: data.buffer,
      });
    });
    const msgs = await Promise.all(results);
    const t1 = performance.now();
    const ordered = msgs.slice().sort((a, b) => num(a.workerIndex) - num(b.workerIndex));
    let sum = 0;
    let xor = 0;
    let workerComputeMsSum = 0;
    let maxWorkerComputeMs = 0;
    for (const m of ordered) {
      sum = (sum + num(m.sum)) >>> 0;
      xor = (xor ^ num(m.xor)) >>> 0;
      workerComputeMsSum += num(m.computeMs);
      maxWorkerComputeMs = Math.max(maxWorkerComputeMs, num(m.computeMs));
    }
    const partitioned = sha256Hex(computeOutputText(profile, sum, xor));
    return {
      partitionCount: p,
      workersExecuted: spawned.filter((s) => s.worker.threadId > 0).length,
      workerThreadIds: spawned.map((s) => s.worker.threadId),
      referenceDigestSha256: reference,
      partitionedDigestSha256: partitioned,
      parityVerified: partitioned === reference,
      wallMs: t1 - t0,
      workerComputeMsSum,
      maxWorkerComputeMs,
    };
  } finally {
    await terminateAll(spawned);
  }
}

async function runMemoryProbe(profile: M349WorkloadProfile): Promise<{ runs: M349MemoryRun[]; workerThreadId: number }> {
  const data = generateWords(profile.memoryElements, seedFor(profile, 2));
  const spawned = [spawnWorker(0)];
  try {
    await spawned[0].ready;
    const runs: M349MemoryRun[] = [];
    // Warm-up traversal (not recorded) to reduce first-touch allocation effects.
    const warm = nextMessage(spawned[0].worker, "memory_result");
    spawned[0].worker.postMessage({ kind: "memory", stride: 1, passes: 1, data: data.buffer });
    await warm;
    for (const stride of M349_MEMORY_STRIDES) {
      const pending = nextMessage(spawned[0].worker, "memory_result");
      spawned[0].worker.postMessage({ kind: "memory", stride, passes: profile.memoryPasses, data: data.buffer });
      const m = await pending;
      runs.push({
        stride,
        digestSha256: sha256Hex(memoryOutputText(profile, num(m.sum), num(m.xor))),
        traverseMs: num(m.traverseMs),
      });
    }
    return { runs, workerThreadId: spawned[0].worker.threadId };
  } finally {
    await terminateAll(spawned);
  }
}

function roundTrip(port: MessagePort, payload: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const onMsg = () => {
      port.off("message", onMsg);
      resolve();
    };
    port.on("message", onMsg);
    try {
      port.postMessage(payload);
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

async function runCoordinationProbe(profile: M349WorkloadProfile, p: number): Promise<M349CoordinationRun> {
  const spawned = Array.from({ length: p }, (_, i) => spawnWorker(i));
  const channels: MessageChannel[] = [];
  try {
    await Promise.all(spawned.map((s) => s.ready));
    const barrierSab = new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT);
    const barrierResults = spawned.map((s) => nextMessage(s.worker, "barrier_result"));
    spawned.forEach((s, i) => {
      s.worker.postMessage({
        kind: "barrier",
        workerIndex: i,
        partitionCount: p,
        rounds: profile.barrierRounds,
        barrier: barrierSab,
      });
    });
    const bmsgs = await Promise.all(barrierResults);
    const barrierMs = Math.max(...bmsgs.map((m) => num(m.barrierMs)));

    const attached = spawned.map((s) => nextMessage(s.worker, "port_attached"));
    spawned.forEach((s, i) => {
      const ch = new MessageChannel();
      channels.push(ch);
      s.worker.postMessage({ kind: "attach_port", workerIndex: i, port: ch.port2 }, [ch.port2]);
    });
    await Promise.all(attached);
    const payload = new Uint8Array(profile.ipcPayloadBytes);
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + 7) & 0xff;
    let exchanged = 0;
    const t0 = performance.now();
    for (let r = 0; r < profile.ipcRounds; r++) {
      await Promise.all(
        channels.map(async (ch) => {
          await roundTrip(ch.port1, payload);
          exchanged += 2;
        }),
      );
    }
    const t1 = performance.now();
    return {
      partitionCount: p,
      workersExecuted: spawned.filter((s) => s.worker.threadId > 0).length,
      workerThreadIds: spawned.map((s) => s.worker.threadId),
      barrierRounds: profile.barrierRounds,
      barrierMs,
      ipcRounds: profile.ipcRounds,
      ipcPayloadBytes: profile.ipcPayloadBytes,
      ipcMessagesExchanged: exchanged,
      ipcTransportMs: t1 - t0,
    };
  } finally {
    for (const ch of channels) {
      ch.port1.close();
    }
    await terminateAll(spawned);
  }
}

async function runSpawnProbe(profile: M349WorkloadProfile): Promise<M349SpawnRun> {
  const coldTrials = 3;
  const cold: number[] = [];
  for (let t = 0; t < coldTrials; t++) {
    const t0 = performance.now();
    const spawned = Array.from({ length: profile.poolWorkers }, (_, i) => spawnWorker(i));
    await Promise.all(spawned.map((s) => s.ready));
    const t1 = performance.now();
    cold.push(t1 - t0);
    await terminateAll(spawned);
  }
  const pool = Array.from({ length: profile.poolWorkers }, (_, i) => spawnWorker(i));
  const warmTrials = 20;
  const warm: number[] = [];
  let poolThreadIds: number[] = [];
  try {
    await Promise.all(pool.map((s) => s.ready));
    poolThreadIds = pool.map((s) => s.worker.threadId);
    for (let t = 0; t < warmTrials + 2; t++) {
      const pending = pool.map((s, i) => nextMessage(s.worker, "pong").then(() => i));
      const t0 = performance.now();
      pool.forEach((s, i) => s.worker.postMessage({ kind: "ping", seq: t * 10 + i }));
      await Promise.all(pending);
      const t1 = performance.now();
      if (t >= 2) warm.push(t1 - t0);
    }
  } finally {
    await terminateAll(pool);
  }
  return {
    coldTrials,
    coldSpawnTaxMs: median(cold),
    coldSpawnTrialsMs: cold,
    warmTrials,
    warmPoolOverheadMs: median(warm),
    warmPoolTrialsMs: warm,
    poolWorkers: profile.poolWorkers,
    poolThreadIds,
  };
}

// ---------------------------------------------------------------------------
// Per-profile discovery
// ---------------------------------------------------------------------------

export async function discoverConstraintsForProfile(profile: M349WorkloadProfile): Promise<CpuLiveConstraintDiscoveryReport> {
  const computeRuns: M349ComputeRun[] = [];
  for (const p of M349_COMPUTE_PARTITION_COUNTS) computeRuns.push(await runComputeProbe(profile, p));
  const memory = await runMemoryProbe(profile);
  const coordinationRuns: M349CoordinationRun[] = [];
  for (const p of M349_COORDINATION_PARTITION_COUNTS) coordinationRuns.push(await runCoordinationProbe(profile, p));
  const spawn = await runSpawnProbe(profile);

  const memoryReference = referenceMemoryDigest(profile);
  const seq = memory.runs.find((r) => r.stride === 1);
  const strided = memory.runs.find((r) => r.stride === 16);
  const memorySequentialMs = seq ? seq.traverseMs : Number.NaN;
  const memoryStridedMs = strided ? strided.traverseMs : Number.NaN;

  const parityVerified =
    computeRuns.every((r) => r.parityVerified && r.referenceDigestSha256 === r.partitionedDigestSha256) &&
    memory.runs.every((r) => r.digestSha256 === memoryReference);

  const workersExecuted =
    computeRuns.reduce((a, r) => a + r.workersExecuted, 0) +
    (memory.workerThreadId > 0 ? 1 : 0) +
    coordinationRuns.reduce((a, r) => a + r.workersExecuted, 0) +
    spawn.poolThreadIds.filter((id) => id > 0).length;

  const p4 = computeRuns.find((r) => r.partitionCount === 4) ?? computeRuns[computeRuns.length - 1];
  const c4 = coordinationRuns.find((r) => r.partitionCount === 4) ?? coordinationRuns[coordinationRuns.length - 1];

  const structuralFingerprint: M349StructuralFingerprint = {
    contract: M349_CONTRACT,
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    workloadKind: profile.workloadKind,
    computeElements: profile.computeElements,
    computeInnerRounds: profile.computeInnerRounds,
    computePartitionCounts: computeRuns.map((r) => r.partitionCount),
    computeReferenceDigestSha256: computeRuns[0].referenceDigestSha256,
    computePartitionedDigestsSha256: computeRuns.map((r) => r.partitionedDigestSha256),
    computeWorkersExecuted: computeRuns.map((r) => r.workersExecuted),
    memoryElements: profile.memoryElements,
    memoryPasses: profile.memoryPasses,
    memoryStrides: memory.runs.map((r) => r.stride),
    memoryReferenceDigestSha256: memoryReference,
    memoryStrideDigestsSha256: memory.runs.map((r) => r.digestSha256),
    coordinationPartitionCounts: coordinationRuns.map((r) => r.partitionCount),
    barrierRounds: profile.barrierRounds,
    coordinationWorkersExecuted: coordinationRuns.map((r) => r.workersExecuted),
    ipcRounds: profile.ipcRounds,
    ipcPayloadBytes: profile.ipcPayloadBytes,
    ipcMessagesExchanged: coordinationRuns.map((r) => r.ipcMessagesExchanged),
    poolWorkers: spawn.poolWorkers,
    poolWorkersExecuted: spawn.poolThreadIds.filter((id) => id > 0).length,
    parityVerified,
    honesty: M349_HONESTY,
  };

  return {
    ...M349_HONESTY,
    contract: M349_CONTRACT,
    milestone: "M349",
    loopStage: "CONSTRAINT_DISCOVERY",
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    workloadKind: profile.workloadKind,
    workersExecuted,
    workerExecutionObserved: workersExecuted > 0,
    parityVerified,
    referenceDigestSha256: computeRuns[0].referenceDigestSha256,
    partitionedDigestSha256: p4.partitionedDigestSha256,
    computeMs: p4.maxWorkerComputeMs,
    memoryProbeRatio: memoryStridedMs / memorySequentialMs,
    coordinationBarrierMs: c4.barrierMs,
    ipcTransportMs: c4.ipcTransportMs,
    coldSpawnTaxMs: spawn.coldSpawnTaxMs,
    warmPoolOverheadMs: spawn.warmPoolOverheadMs,
    liveMeasurements: {
      measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
      computeRuns,
      memoryRuns: memory.runs,
      memorySequentialMs,
      memoryStridedMs,
      coordinationRuns,
      spawn,
    },
    structuralFingerprint,
    structuralFingerprintSha256: canonicalSha256(structuralFingerprint),
  };
}

// ---------------------------------------------------------------------------
// Fail-closed probe validator
// ---------------------------------------------------------------------------

export type M349RejectionCode =
  | "REJECTED_MALFORMED_REPORT"
  | "PARITY_MISMATCH_REJECTED"
  | "SUBSTRATE_NOT_CPU_LIVE_REJECTED"
  | "MISSING_WORKER_EXECUTION_REJECTED"
  | "INVALID_TIMING_REJECTED"
  | "FORGED_ACCELERATOR_OR_FABRIC_CLAIM_REJECTED"
  | "CPU_GATE_OVERRIDE_REJECTED"
  | "DISHONEST_STATUS_REJECTED"
  | "FINGERPRINT_MISMATCH_REJECTED";

export interface M349ProbeValidation {
  readonly accepted: boolean;
  readonly decision: "ACCEPTED_CPU_LIVE_CONSTRAINT_DISCOVERY" | "REJECTED_FAIL_CLOSED";
  readonly rejectionCodes: readonly M349RejectionCode[];
}

const TIMING_FIELDS = [
  "computeMs",
  "memoryProbeRatio",
  "coordinationBarrierMs",
  "ipcTransportMs",
  "coldSpawnTaxMs",
  "warmPoolOverheadMs",
] as const;

const HONEST_STATUS: ReadonlyArray<readonly [string, string | boolean]> = [
  ["transport", "CPU_LIVE_WORKER_IPC_TRANSPORT"],
  ["gpuTpuStatus", "NOT_AVAILABLE"],
  ["hbmStatus", "NOT_AVAILABLE"],
  ["rdmaStatus", "NOT_AVAILABLE"],
  ["virtualSiliconStatus", "SIMULATION_ONLY"],
  ["physicalChipStatus", "NOT_ESTABLISHED"],
  ["acquisitionGateStatus", "LOCKED_0_OF_5"],
  ["customerSavingsStatus", "UNMEASURED_UNTIL_CUSTOMER_RUN"],
  ["physicalBoardStatus", "needs real board"],
  ["claimedAchievedSavings", false],
  ["cpuLiveAlwaysGoverns", true],
];

const FORGED_CLAIM_PATTERN = /\b(GPU|TPU|HBM|RDMA|INFINIBAND|CUDA|FPGA|ASIC)\b/i;
const HEX64 = /^[0-9a-f]{64}$/;

function positiveFinite(v: unknown): boolean {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function scanForgedClaims(v: unknown, depth: number, found: { hit: boolean }): void {
  if (depth > 8 || found.hit) return;
  if (typeof v === "string") {
    if (FORGED_CLAIM_PATTERN.test(v) && v !== "NOT_AVAILABLE") found.hit = true;
    return;
  }
  if (Array.isArray(v)) {
    for (const x of v) scanForgedClaims(x, depth + 1, found);
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      const val = v[k];
      if (/^(gpu|tpu|hbm|rdma|cuda|fpga|asic)/i.test(k) && val !== "NOT_AVAILABLE" && val !== false && val !== undefined) {
        found.hit = true;
      }
      scanForgedClaims(val, depth + 1, found);
    }
  }
}

function collectNestedTimings(live: unknown, out: unknown[]): void {
  if (!isRecord(live)) return;
  for (const key of ["memorySequentialMs", "memoryStridedMs"]) if (key in live) out.push(live[key]);
  if (Array.isArray(live.computeRuns)) {
    for (const r of live.computeRuns) if (isRecord(r)) out.push(r.wallMs, r.workerComputeMsSum, r.maxWorkerComputeMs);
  }
  if (Array.isArray(live.memoryRuns)) {
    for (const r of live.memoryRuns) if (isRecord(r)) out.push(r.traverseMs);
  }
  if (Array.isArray(live.coordinationRuns)) {
    for (const r of live.coordinationRuns) if (isRecord(r)) out.push(r.barrierMs, r.ipcTransportMs);
  }
  if (isRecord(live.spawn)) out.push(live.spawn.coldSpawnTaxMs, live.spawn.warmPoolOverheadMs);
}

export function validateConstraintDiscoveryProbe(report: unknown): M349ProbeValidation {
  const codes = new Set<M349RejectionCode>();
  const done = (): M349ProbeValidation => ({
    accepted: codes.size === 0,
    decision: codes.size === 0 ? "ACCEPTED_CPU_LIVE_CONSTRAINT_DISCOVERY" : "REJECTED_FAIL_CLOSED",
    rejectionCodes: [...codes].sort(),
  });
  if (!isRecord(report)) {
    codes.add("REJECTED_MALFORMED_REPORT");
    return done();
  }
  if (report.contract !== M349_CONTRACT || report.milestone !== "M349") codes.add("REJECTED_MALFORMED_REPORT");
  if (typeof report.profileId !== "string" || !M349_WORKLOAD_PROFILES.some((p) => p.profileId === report.profileId)) {
    codes.add("REJECTED_MALFORMED_REPORT");
  }

  if (report.substrate !== "CPU_LIVE") codes.add("SUBSTRATE_NOT_CPU_LIVE_REJECTED");

  if (
    typeof report.workersExecuted !== "number" ||
    !Number.isInteger(report.workersExecuted) ||
    report.workersExecuted <= 0 ||
    report.workerExecutionObserved !== true
  ) {
    codes.add("MISSING_WORKER_EXECUTION_REJECTED");
  }

  for (const f of TIMING_FIELDS) if (!positiveFinite(report[f])) codes.add("INVALID_TIMING_REJECTED");
  const nested: unknown[] = [];
  collectNestedTimings(report.liveMeasurements, nested);
  if (!isRecord(report.liveMeasurements)) codes.add("REJECTED_MALFORMED_REPORT");
  for (const t of nested) if (!positiveFinite(t)) codes.add("INVALID_TIMING_REJECTED");

  // Parity: top-level and every nested compute / memory run.
  const ref = report.referenceDigestSha256;
  const part = report.partitionedDigestSha256;
  if (
    report.parityVerified !== true ||
    typeof ref !== "string" ||
    typeof part !== "string" ||
    !HEX64.test(ref) ||
    ref !== part
  ) {
    codes.add("PARITY_MISMATCH_REJECTED");
  }
  const live = report.liveMeasurements;
  if (isRecord(live)) {
    if (!Array.isArray(live.computeRuns) || live.computeRuns.length !== M349_COMPUTE_PARTITION_COUNTS.length) {
      codes.add("REJECTED_MALFORMED_REPORT");
    } else {
      const seenP = live.computeRuns.map((r) => (isRecord(r) ? r.partitionCount : undefined));
      if (canonicalJson(seenP) !== canonicalJson([...M349_COMPUTE_PARTITION_COUNTS])) codes.add("REJECTED_MALFORMED_REPORT");
      for (const r of live.computeRuns) {
        if (!isRecord(r)) {
          codes.add("REJECTED_MALFORMED_REPORT");
          continue;
        }
        if (r.parityVerified !== true || r.referenceDigestSha256 !== r.partitionedDigestSha256 || r.referenceDigestSha256 !== ref) {
          codes.add("PARITY_MISMATCH_REJECTED");
        }
        if (typeof r.workersExecuted !== "number" || r.workersExecuted !== r.partitionCount) {
          codes.add("MISSING_WORKER_EXECUTION_REJECTED");
        }
      }
    }
    if (!Array.isArray(live.memoryRuns) || live.memoryRuns.length !== M349_MEMORY_STRIDES.length) {
      codes.add("REJECTED_MALFORMED_REPORT");
    } else {
      const digests = live.memoryRuns.map((r) => (isRecord(r) ? r.digestSha256 : undefined));
      if (digests.some((d) => typeof d !== "string" || !HEX64.test(d)) || new Set(digests).size !== 1) {
        codes.add("PARITY_MISMATCH_REJECTED");
      }
    }
    if (!Array.isArray(live.coordinationRuns) || live.coordinationRuns.length !== M349_COORDINATION_PARTITION_COUNTS.length) {
      codes.add("REJECTED_MALFORMED_REPORT");
    } else {
      for (const r of live.coordinationRuns) {
        if (!isRecord(r) || typeof r.workersExecuted !== "number" || r.workersExecuted !== r.partitionCount) {
          codes.add("MISSING_WORKER_EXECUTION_REJECTED");
        }
      }
    }
  }

  if (report.canOverrideCpuGate !== false || report.virtualSiliconEvidenceOnly !== true) codes.add("CPU_GATE_OVERRIDE_REJECTED");
  for (const [k, expected] of HONEST_STATUS) {
    if (report[k] !== expected) codes.add("DISHONEST_STATUS_REJECTED");
  }
  const forged = { hit: false };
  scanForgedClaims(report, 0, forged);
  if (forged.hit) codes.add("FORGED_ACCELERATOR_OR_FABRIC_CLAIM_REJECTED");

  if (!isRecord(report.structuralFingerprint)) {
    codes.add("REJECTED_MALFORMED_REPORT");
  } else {
    if (canonicalSha256(report.structuralFingerprint) !== report.structuralFingerprintSha256) {
      codes.add("FINGERPRINT_MISMATCH_REJECTED");
    }
    if (report.structuralFingerprint.parityVerified !== true) codes.add("PARITY_MISMATCH_REJECTED");
    if (canonicalJson(report.structuralFingerprint).match(/Ms\"|Ratio\"/)) codes.add("FINGERPRINT_MISMATCH_REJECTED");
  }
  return done();
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M349ConstraintDiscoveryManifest {
  readonly contract: typeof M349_CONTRACT;
  readonly milestone: "M349";
  readonly prPosition: "PR 2 of 20";
  readonly sequence: typeof M349_SEQUENCE;
  readonly loopStage: "CONSTRAINT_DISCOVERY";
  readonly upstreamIntake: typeof M349_UPSTREAM_INTAKE;
  readonly upstreamFabric: typeof M349_UPSTREAM_FABRIC;
  readonly newFiles: readonly string[];
  readonly profileCount: number;
  readonly probes: readonly string[];
  readonly profiles: readonly M349StructuralFingerprint[];
  readonly structuralFingerprintsSha256: readonly string[];
  readonly allParityVerified: boolean;
  readonly liveTelemetryExcludedFromManifest: true;
  readonly honesty: M349HonestyBlock;
  readonly honestyFooter: typeof M349_HONESTY_FOOTER;
}

export interface M349DiscoveryRun {
  readonly reports: readonly CpuLiveConstraintDiscoveryReport[];
  readonly manifest: M349ConstraintDiscoveryManifest;
  readonly m349ConstraintDiscoveryManifestSha256: string;
}

export function buildM349Manifest(reports: readonly CpuLiveConstraintDiscoveryReport[]): {
  manifest: M349ConstraintDiscoveryManifest;
  m349ConstraintDiscoveryManifestSha256: string;
} {
  const manifest: M349ConstraintDiscoveryManifest = {
    contract: M349_CONTRACT,
    milestone: "M349",
    prPosition: "PR 2 of 20",
    sequence: M349_SEQUENCE,
    loopStage: "CONSTRAINT_DISCOVERY",
    upstreamIntake: M349_UPSTREAM_INTAKE,
    upstreamFabric: M349_UPSTREAM_FABRIC,
    newFiles: M349_NEW_FILES,
    profileCount: reports.length,
    probes: ["compute_partitioned_reduction", "memory_stride", "ipc_barrier_coordination", "spawn_tax"],
    profiles: reports.map((r) => r.structuralFingerprint),
    structuralFingerprintsSha256: reports.map((r) => r.structuralFingerprintSha256),
    allParityVerified: reports.every((r) => r.parityVerified),
    liveTelemetryExcludedFromManifest: true,
    honesty: M349_HONESTY,
    honestyFooter: M349_HONESTY_FOOTER,
  };
  return { manifest, m349ConstraintDiscoveryManifestSha256: canonicalSha256(manifest) };
}

export async function runM349ConstraintDiscovery(): Promise<M349DiscoveryRun> {
  const reports: CpuLiveConstraintDiscoveryReport[] = [];
  for (const profile of M349_WORKLOAD_PROFILES) reports.push(await discoverConstraintsForProfile(profile));
  const { manifest, m349ConstraintDiscoveryManifestSha256 } = buildM349Manifest(reports);
  return { reports, manifest, m349ConstraintDiscoveryManifestSha256 };
}
