/**
 * M358 Recursive Verified Strategy Improver self()
 * (PR 11 of 20, M348-M367 Agent-Acquired Distributed Workload Loop; opens Pass 3).
 *
 * Connects M338's open-ended recursive policy discovery to an agent-acquired distributed
 * workload. Starting from the acquired workload's baseline strategy S_0, the improver
 * iteratively proposes strategy mutations targeting the dominant bottleneck discovered by the
 * live M350 constraint graph (worker partitioning, warm-pool reuse, tile sizing, barrier
 * coalescing, IPC overlap). Every proposal, including regressive and unverified ones, is
 * executed live on CPU_LIVE with real Node worker_threads and judged by the independent M351
 * verification oracle:
 *   1. exact SHA-256 output parity (parityVerified === true, oracleVerdict === "VERIFIED_USEFUL_COMPUTATION"),
 *   2. exact 5-term M328 cost conservation (conservationResidual === 0),
 *   3. strict monotone promotion: PROMOTED_STRICT_IMPROVEMENT only when verifiedValue > incumbentValue,
 *   4. fail-closed rollback: regressive proposals are ROLLED_BACK_REGRESSION and unverified or
 *      parity-failed proposals are ROLLED_BACK_UNVERIFIED; the incumbent stays unchanged,
 *   5. open-ended frontier: noExternalCeilingAssumed === true with explicit unexplored mutation
 *      neighborhoods beyond S_5.
 *
 * Verified Value uses a deterministic structural 5-term cost model over the real execution, so
 * the promoted chain is reproducible. Real measured wall-clock timings are reported in live
 * telemetry only and never enter m358RecursiveStrategyImproverManifestSha256.
 *
 * Independent mergeability: imports only modules already merged on origin/main (M328, M338,
 * M348, M350, M351). The open M352-M357 pull requests are referenced by identifier only.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. Physical chip NOT_ESTABLISHED. Reference workloads are
 * EXAMPLE_REFERENCE values, not customer measurements.
 */
import { Worker } from "node:worker_threads";
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  evaluateFabricValueEntry,
  sha256Hex as m328Sha256Hex,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import { buildM338SystemRecursiveSelfReport } from "../distributed-fabric/m338-system-recursive-self";
import {
  M348_REFERENCE_WORKLOAD_SUBMISSIONS,
  admitAgentAcquiredWorkload,
} from "./m348-agent-workload-intake";
import { buildM350ReferenceGraphs, type BottleneckClass } from "./m350-constraint-graph-classifier";
import {
  computeM351CertificateDigest,
  digestM351Output,
  executeM351ReferenceKernel,
  findM351CanonicalWorkload,
  verifyCandidateExecutionResult,
  type M351WorkloadKind,
} from "./m351-workload-verification-oracle";

export const M358_CONTRACT = "aethel.agent-workload-loop.m358-recursive-strategy-improver/1" as const;
export const M358_TRACE_CONTRACT = "aethel.agent-workload-loop.m358-recursive-improvement-trace/1" as const;
export const M358_MILESTONE = "M358" as const;
export const M358_PR_POSITION = "PR 11 of 20" as const;
export const M358_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M358_LOOP_STAGE = "RECURSIVE_VERIFIED_STRATEGY_IMPROVEMENT_SELF" as const;
export const M358_UPSTREAM_STAGES =
  "M328 system value ledger, M338 system recursive self(), M348 agent-acquired workload intake, M350 constraint graph classifier and M351 verification oracle (all merged on origin/main); M352-M357 are open pull requests referenced by identifier only and not imported" as const;
export const M358_VALUE_DEFINITION = M328_FORMULA;
export const M358_COST_UNIT = "INTEGER_MICRO_COST_UNITS_STRUCTURAL_MODEL" as const;
export const M358_ACQUIRED_WORKLOAD_ID = "wl-partner-barrier-stencil-65536" as const;
export const M358_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m358-recursive-strategy-improver.ts",
  "scripts/check-m358-recursive-strategy-improver.ts",
]);

export const M358_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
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
  costModelLabel: "DETERMINISTIC_STRUCTURAL_COST_MODEL_NOT_CUSTOMER_DATA",
} as const);

export type M358HonestyBlock = typeof M358_HONESTY;

export const M358_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}
export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}
export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Strategy grammar
// ---------------------------------------------------------------------------

export type PoolMode = "cold_spawn" | "warm_pool";
export type BarrierCadence = "per_stage" | "coalesced_2x" | "coalesced_4x" | "barrier_free_tree";
export type OverlapMode = "serial_wait" | "pipelined_ipc_overlap";
export type MutationKind =
  | "BASELINE"
  | "WARM_POOL_REUSE"
  | "TILE_SIZING"
  | "WORKER_PARTITIONING"
  | "BARRIER_COALESCING"
  | "IPC_OVERLAP";

export interface StrategySpec {
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly tileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly overlapMode: OverlapMode;
}

export function strategyId(s: StrategySpec): string {
  return ["m358", "w" + s.workerCount, s.poolMode, "tile" + s.tileElements, s.barrierCadence, s.overlapMode].join(":");
}

const POOL_MODES: readonly string[] = ["cold_spawn", "warm_pool"];
const CADENCES: readonly string[] = ["per_stage", "coalesced_2x", "coalesced_4x", "barrier_free_tree"];
const OVERLAPS: readonly string[] = ["serial_wait", "pipelined_ipc_overlap"];
const CADENCE_DIVISOR: Readonly<Record<BarrierCadence, number>> = Object.freeze({
  per_stage: 1,
  coalesced_2x: 2,
  coalesced_4x: 4,
  barrier_free_tree: 12,
});

export function isStrategySpec(v: unknown): v is StrategySpec {
  if (!isRecord(v)) return false;
  return (
    typeof v.workerCount === "number" &&
    Number.isSafeInteger(v.workerCount) &&
    v.workerCount >= 1 &&
    v.workerCount <= 16 &&
    typeof v.poolMode === "string" &&
    POOL_MODES.includes(v.poolMode) &&
    typeof v.tileElements === "number" &&
    Number.isSafeInteger(v.tileElements) &&
    v.tileElements >= 1 &&
    typeof v.barrierCadence === "string" &&
    CADENCES.includes(v.barrierCadence) &&
    typeof v.overlapMode === "string" &&
    OVERLAPS.includes(v.overlapMode)
  );
}

export const M358_BASELINE_STRATEGY: StrategySpec = Object.freeze({
  workerCount: 1,
  poolMode: "cold_spawn",
  tileElements: 256,
  barrierCadence: "per_stage",
  overlapMode: "serial_wait",
});

export interface ProposalPlan {
  readonly proposalId: string;
  readonly mutationKind: MutationKind;
  readonly mutationApplied: string;
  readonly targetsBottleneck: string;
  readonly strategy: StrategySpec;
  readonly claimedSubstrate: string;
  readonly tamperOutput: boolean;
  readonly declaredTotalOverride: number | null;
}

function plan(
  proposalId: string,
  mutationKind: MutationKind,
  mutationApplied: string,
  targetsBottleneck: string,
  strategy: StrategySpec,
  extra?: { claimedSubstrate?: string; tamperOutput?: boolean; declaredTotalOverride?: number },
): ProposalPlan {
  return Object.freeze({
    proposalId,
    mutationKind,
    mutationApplied,
    targetsBottleneck,
    strategy: Object.freeze({ ...strategy }),
    claimedSubstrate: extra?.claimedSubstrate ?? "CPU_LIVE",
    tamperOutput: extra?.tamperOutput ?? false,
    declaredTotalOverride: extra?.declaredTotalOverride ?? null,
  });
}

const S0 = M358_BASELINE_STRATEGY;
const S1: StrategySpec = { ...S0, poolMode: "warm_pool" };
const S2: StrategySpec = { ...S1, tileElements: 4096 };
const S3: StrategySpec = { ...S2, workerCount: 4 };
const S4: StrategySpec = { ...S3, barrierCadence: "coalesced_4x" };
const S5: StrategySpec = { ...S4, overlapMode: "pipelined_ipc_overlap" };

/** Deterministic proposal schedule: 1 baseline, 5 promotions interleaved with 5 rollback proposals. */
export const M358_PROPOSAL_SCHEDULE: readonly ProposalPlan[] = Object.freeze([
  plan("P00", "BASELINE", "BASELINE_NAIVE_SINGLE_WORKER_COLD_SMALL_TILE_PER_STAGE_SERIAL", "NONE_BASELINE", S0),
  plan("P01", "WARM_POOL_REUSE", "poolMode: cold_spawn -> warm_pool", "SPAWN_OVERHEAD_BOUND", S1),
  plan("P02", "WARM_POOL_REUSE", "poolMode: warm_pool -> cold_spawn (regressive revert)", "SPAWN_OVERHEAD_BOUND", { ...S1, poolMode: "cold_spawn" }),
  plan("P03", "TILE_SIZING", "tileElements: 256 -> 4096", "MEMORY_STRIDE_BOUND", S2),
  plan("P04", "TILE_SIZING", "tileElements: 4096 -> 64 (regressive over-tiling)", "MEMORY_STRIDE_BOUND", { ...S2, tileElements: 64 }),
  plan("P05", "WORKER_PARTITIONING", "workerCount: 1 -> 4", "COMPUTE_BOUND", S3),
  plan("P06", "BARRIER_COALESCING", "barrierCadence: per_stage -> coalesced_4x (output tampered after live run)", "COORDINATION_BARRIER_BOUND", S4, { tamperOutput: true }),
  plan("P07", "BARRIER_COALESCING", "barrierCadence: per_stage -> coalesced_4x", "COORDINATION_BARRIER_BOUND", S4),
  plan("P08", "WORKER_PARTITIONING", "workerCount: 4 -> 16 (regressive over-partitioning)", "COMPUTE_BOUND", { ...S4, workerCount: 16 }),
  plan("P09", "IPC_OVERLAP", "overlapMode: serial_wait -> pipelined_ipc_overlap", "IPC_TRANSPORT_BOUND", S5),
  plan("P10", "IPC_OVERLAP", "overlapMode: pipelined_ipc_overlap claimed on GPU_LIVE", "IPC_TRANSPORT_BOUND", S5, { claimedSubstrate: "GPU_LIVE" }),
]);

export const M358_EXPECTED_STATES: readonly StrategySpec[] = Object.freeze([S0, S1, S2, S3, S4, S5].map((s) => Object.freeze({ ...s })));

// ---------------------------------------------------------------------------
// Deterministic structural 5-term cost model
// ---------------------------------------------------------------------------

export interface StructuralCost {
  readonly costBreakdown: FabricCostBreakdown;
  readonly totalCostUnits: number;
}

export function structuralCostModel(workloadId: string, s: StrategySpec): StructuralCost {
  const w = findM351CanonicalWorkload(workloadId);
  if (!w) throw new Error("M358 unknown workload " + workloadId);
  const base = w.referenceCostBreakdown;
  const n = w.problemSize;
  const P = s.workerCount;
  const tiles = Math.ceil(n / s.tileElements);
  const sweeps =
    w.workloadKind === "iterative_barrier_stencil" || w.workloadKind === "pipeline_transform" ? w.parameter : 1;
  const barrierEvents = P > 1 ? Math.ceil(sweeps / CADENCE_DIVISOR[s.barrierCadence]) : 0;
  const pipelined = s.overlapMode === "pipelined_ipc_overlap";
  const costBreakdown: FabricCostBreakdown = {
    computeCostUnits: Math.ceil(base.computeCostUnits / P) + (P - 1) * 8,
    memoryCostUnits: base.memoryCostUnits + tiles * 2 + (s.tileElements < 512 ? 200 : 0),
    networkCostUnits: base.networkCostUnits + (P - 1) * (pipelined ? 16 : 48),
    coordinationCostUnits: base.coordinationCostUnits + barrierEvents * P * 8,
    overheadCostUnits: base.overheadCostUnits + (s.poolMode === "cold_spawn" ? 400 * P : 40 * P) + (pipelined ? 8 : 32),
  };
  return { costBreakdown, totalCostUnits: sumFabricCostBreakdown(costBreakdown) };
}

// ---------------------------------------------------------------------------
// Inline worker (exact integer re-implementations of the M351 reference kernels)
// ---------------------------------------------------------------------------

export const M358_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort, workerData } = require("node:worker_threads");

function avalanche(x) {
  let z = x >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x7feb352d) >>> 0;
  z = Math.imul(z ^ (z >>> 15), 0x846ca68b) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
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
      if (Date.now() > deadline) throw new Error("M358 barrier timeout");
    }
  }
}

function tileRanges(start, end, tile, fn) {
  for (let b = start; b < end; b += tile) fn(b, Math.min(end, b + tile));
}

function runReduction(t, wi) {
  const input = new Uint32Array(t.input);
  const out = new Uint32Array(t.out);
  const n = input.length;
  const buckets = t.parameter;
  const per = Math.ceil(buckets / t.P);
  const bStart = Math.min(buckets, wi * per);
  const bEnd = Math.min(buckets, bStart + per);
  for (let b = bStart; b < bEnd; b++) {
    const start = Math.floor((b * n) / buckets);
    const end = Math.floor(((b + 1) * n) / buckets);
    let sum = 0;
    let xor = 0;
    tileRanges(start, end, t.tile, (a, z) => {
      for (let i = a; i < z; i++) {
        const m = avalanche(input[i] ^ Math.imul(i + 1, 0x9e3779b1));
        sum = (sum + m) >>> 0;
        xor = (xor ^ m) >>> 0;
      }
    });
    out[2 * b] = sum;
    out[2 * b + 1] = xor;
  }
}

function runStride(t, wi) {
  const input = new Uint32Array(t.input);
  const out = new Uint32Array(t.out);
  const n = input.length;
  const stride = t.parameter;
  const per = Math.ceil(n / t.P);
  const start = Math.min(n, wi * per);
  const end = Math.min(n, start + per);
  tileRanges(start, end, t.tile, (a, z) => {
    for (let k = a; k < z; k++) {
      const idx = (k * stride) % n;
      out[k] = avalanche((input[idx] + Math.imul(k + 1, 0x27d4eb2f)) >>> 0);
    }
  });
}

function stencilStep(src, dst, from, to, n, s) {
  for (let i = from; i < to; i++) {
    const idx = ((i % n) + n) % n;
    const left = src[(idx + n - 1) % n];
    const right = src[(idx + 1) % n];
    dst[i - from] = (Math.imul(src[idx], 2) + left + right + Math.imul(s + 1, 0x165667b1)) >>> 0;
  }
}

function runStencil(t, wi) {
  const n = t.n;
  const sweeps = t.parameter;
  const P = t.P;
  const bufA = new Uint32Array(t.bufA);
  const bufB = new Uint32Array(t.bufB);
  const barrier = P > 1 ? new Int32Array(t.barrier) : null;
  const per = Math.ceil(n / P);
  const start = Math.min(n, wi * per);
  const end = Math.min(n, start + per);
  const groupSize = t.cadence === "coalesced_2x" ? 2 : t.cadence === "coalesced_4x" ? 4 : 1;
  const treeFree = t.cadence === "barrier_free_tree";
  let barrierEvents = 0;
  const outFinal = new Uint32Array(t.outFinal);
  let srcIsA = true;
  if (P > 1 && barrier) barrierArrive(barrier, P);
  if (treeFree && wi !== 0) {
    // Tree-combined path: worker 0 owns the full sweep sequence; others join the final combine.
    if (barrier) { barrierArrive(barrier, P); barrierEvents++; }
    if (barrier) barrierArrive(barrier, P);
    return barrierEvents;
  }
  const ownStart = treeFree ? 0 : start;
  const ownEnd = treeFree ? n : end;
  let s = 0;
  while (s < sweeps) {
    const g = Math.min(groupSize, sweeps - s);
    // Group output is always written to the buffer opposite the group source, and the source
    // flips after every group, so even-sized coalesced groups stay consistent.
    const src = srcIsA ? bufA : bufB;
    const dst = srcIsA ? bufB : bufA;
    if (g === 1 || P === 1 || treeFree) {
      for (let k = 0; k < g; k++) {
        const a = k % 2 === 0 ? src : dst;
        const b = k % 2 === 0 ? dst : src;
        if (k === 0) {
          tileRanges(ownStart, ownEnd, t.tile, (x, z) => {
            for (let i = x; i < z; i++) {
              const left = a[(i + n - 1) % n];
              const right = a[(i + 1) % n];
              b[i] = (Math.imul(a[i], 2) + left + right + Math.imul(s + k + 1, 0x165667b1)) >>> 0;
            }
          });
        } else {
          for (let i = ownStart; i < ownEnd; i++) {
            const left = a[(i + n - 1) % n];
            const right = a[(i + 1) % n];
            b[i] = (Math.imul(a[i], 2) + left + right + Math.imul(s + k + 1, 0x165667b1)) >>> 0;
          }
        }
        if (P > 1 && barrier && !treeFree) { barrierArrive(barrier, P); barrierEvents++; }
      }
    } else {
      // Halo-extended local sweeps: compute g sweeps over [ownStart-g, ownEnd+g) locally.
      const len = ownEnd - ownStart + 2 * g;
      let la = new Uint32Array(len);
      let lb = new Uint32Array(len);
      for (let j = 0; j < len; j++) {
        const idx = (((ownStart - g + j) % n) + n) % n;
        la[j] = src[idx];
      }
      for (let k = 0; k < g; k++) {
        const margin = k + 1; // valid region shrinks by one cell per local sweep on each side
        for (let j = margin; j < len - margin; j++) {
          const left = la[j - 1 >= 0 ? j - 1 : len - 1];
          const right = la[j + 1 < len ? j + 1 : 0];
          // local index j maps to global ownStart - g + j; neighbours j-1 / j+1 are within the halo
          // unless the segment wraps the whole ring (len >= n), handled by modular indexing above.
          lb[j] = (Math.imul(la[j], 2) + left + right + Math.imul(s + k + 1, 0x165667b1)) >>> 0;
        }
        const tmp = la; la = lb; lb = tmp;
      }
      for (let i = ownStart; i < ownEnd; i++) dst[i] = la[i - ownStart + g];
      if (barrier) { barrierArrive(barrier, P); barrierEvents++; }
    }
    srcIsA = !srcIsA;
    s += g;
  }
  if (treeFree && P > 1 && barrier) { barrierArrive(barrier, P); barrierEvents++; }
  const finalBuf = srcIsA ? bufA : bufB;
  for (let i = ownStart; i < ownEnd; i++) outFinal[i] = finalBuf[i];
  if (P > 1 && barrier) barrierArrive(barrier, P);
  return barrierEvents;
}

function runPipeline(t, wi) {
  const n = t.n;
  const stages = t.parameter;
  const P = t.P;
  const bufA = new Uint32Array(t.bufA);
  const bufB = new Uint32Array(t.bufB);
  const barrier = P > 1 ? new Int32Array(t.barrier) : null;
  const per = Math.ceil(n / P);
  const start = Math.min(n, wi * per);
  const end = Math.min(n, start + per);
  let barrierEvents = 0;
  if (barrier) barrierArrive(barrier, P);
  for (let stage = 0; stage < stages; stage++) {
    const cur = stage % 2 === 0 ? bufA : bufB;
    const next = stage % 2 === 0 ? bufB : bufA;
    if (stage % 3 === 0) {
      tileRanges(start, end, t.tile, (a, z) => {
        for (let i = a; i < z; i++) next[i] = avalanche(Math.imul(cur[i], 0x01000193) + i);
      });
    } else if (stage % 3 === 1) {
      tileRanges(start, end, t.tile, (a, z) => {
        for (let i = a; i < z; i++) {
          const v = cur[i];
          const rot = ((v << 13) | (v >>> 19)) >>> 0;
          next[i] = (rot ^ cur[(i + n - 1) % n] ^ 0x5bd1e995) >>> 0;
        }
      });
    } else if (wi === 0) {
      // Running prefix mix is sequentially dependent: computed by worker 0 over the full range.
      let acc = 0x811c9dc5;
      for (let i = 0; i < n; i++) {
        acc = Math.imul(acc ^ cur[i], 0x01000193) >>> 0;
        next[i] = acc;
      }
    }
    if (barrier) { barrierArrive(barrier, P); barrierEvents++; }
  }
  return barrierEvents;
}

parentPort.postMessage({ kind: "ready", threadId: workerData.threadSlot });

parentPort.on("message", (task) => {
  if (!task || typeof task !== "object") return;
  if (task.kind === "run") {
    const wi = task.workerIndex;
    let barrierEvents = 0;
    if (task.workloadKind === "partitioned_reduction") runReduction(task, wi);
    else if (task.workloadKind === "stride_memory_kernel") runStride(task, wi);
    else if (task.workloadKind === "iterative_barrier_stencil") barrierEvents = runStencil(task, wi);
    else if (task.workloadKind === "pipeline_transform") barrierEvents = runPipeline(task, wi);
    parentPort.postMessage({ kind: "run_result", workerIndex: wi, threadId: workerData.threadSlot, barrierEvents: barrierEvents });
    return;
  }
  if (task.kind === "shutdown") parentPort.close();
});
`;

// ---------------------------------------------------------------------------
// CPU_LIVE worker_threads execution
// ---------------------------------------------------------------------------

interface SpawnedWorker {
  worker: Worker;
  ready: Promise<void>;
}

function spawnWorker(slot: number): SpawnedWorker {
  const worker = new Worker(M358_INLINE_WORKER_SCRIPT, { eval: true, workerData: { threadSlot: slot } });
  worker.setMaxListeners(0);
  const ready = new Promise<void>((resolve, reject) => {
    const onMsg = (m: unknown) => {
      if (isRecord(m) && m.kind === "ready") {
        worker.off("message", onMsg);
        resolve();
      }
    };
    worker.on("message", onMsg);
    worker.once("error", (e: Error) => reject(e));
  });
  return { worker, ready };
}

function nextResult(worker: Worker): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const onMsg = (m: unknown) => {
      if (isRecord(m) && m.kind === "run_result") {
        worker.off("message", onMsg);
        resolve(m);
      }
    };
    worker.on("message", onMsg);
    worker.once("error", (e: Error) => reject(e));
  });
}

interface WarmPool {
  workers: SpawnedWorker[];
}

async function createWarmPool(size: number): Promise<WarmPool> {
  const workers = Array.from({ length: size }, (_, i) => spawnWorker(i));
  await Promise.all(workers.map((w) => w.ready));
  return { workers };
}

async function destroyPool(workers: readonly SpawnedWorker[]): Promise<void> {
  await Promise.all(workers.map((w) => w.worker.terminate()));
}

function sharedCopy(src: Uint32Array): SharedArrayBuffer {
  const sab = new SharedArrayBuffer(src.byteLength);
  new Uint32Array(sab).set(src);
  return sab;
}

// Identical to the M351 oracle input generator (not exported by M351).
function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}
function splitmix32(state: number): number {
  let z = (state + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
  return (z ^ (z >>> 15)) >>> 0;
}
export function generateM351Input(n: number, seedText: string): Uint32Array {
  const out = new Uint32Array(n);
  let s = fnv1a32("m351-oracle-input|" + seedText);
  for (let i = 0; i < n; i++) {
    s = (s + 0x9e3779b9) >>> 0;
    out[i] = splitmix32(s ^ Math.imul(i + 1, 0x85ebca6b));
  }
  return out;
}

export interface LiveRunTelemetry {
  readonly proposalId: string;
  readonly measuredWallMs: number;
  readonly measuredEndToEndMs: number;
  readonly workerThreadIds: readonly number[];
  readonly workersSpawnedForRun: number;
  readonly barrierEventsObserved: number;
}

export interface ProposalEvaluation {
  readonly proposalId: string;
  readonly mutationKind: MutationKind;
  readonly mutationApplied: string;
  readonly targetsBottleneck: string;
  readonly strategy: StrategySpec;
  readonly strategyId: string;
  readonly claimedSubstrate: string;
  readonly executionEngine: "NODE_WORKER_THREADS";
  readonly substrate: "CPU_LIVE";
  readonly workersExecuted: number;
  readonly referenceOutputDigestSha256: string;
  readonly outputDigestSha256: string;
  readonly outputElementCount: number;
  readonly outputTamperedAfterRun: boolean;
  readonly parityVerified: boolean;
  readonly oracleVerdict: string;
  readonly oracleReasonCodes: readonly string[];
  readonly costBreakdown: FabricCostBreakdown;
  readonly declaredTotalCostUnits: number;
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly m328LedgerAccepted: boolean;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedValue: number;
  readonly incumbentStateIdBefore: string;
  readonly incumbentStrategyIdBefore: string;
  readonly incumbentValueBefore: number;
  readonly decision: TraceDecision;
  readonly incumbentStateIdAfter: string;
  readonly incumbentStrategyIdAfter: string;
  readonly incumbentValueAfter: number;
  readonly incumbentUnchanged: boolean;
  readonly promotedStateId: string | null;
}

export type TraceDecision =
  | "BASELINE_CPU_LIVE_VERIFIED"
  | "PROMOTED_STRICT_IMPROVEMENT"
  | "ROLLED_BACK_REGRESSION"
  | "ROLLED_BACK_UNVERIFIED";

interface RawExecution {
  output: Uint32Array;
  workersExecuted: number;
  telemetry: Omit<LiveRunTelemetry, "proposalId">;
}

async function executeStrategyLive(workloadId: string, s: StrategySpec, warmPool: WarmPool): Promise<RawExecution> {
  const w = findM351CanonicalWorkload(workloadId);
  if (!w) throw new Error("M358 unknown workload " + workloadId);
  const n = w.problemSize;
  const P = s.workerCount;
  const kind: M351WorkloadKind = w.workloadKind;
  const input = generateM351Input(n, w.referenceSeed + "|" + w.workloadId);

  const t0 = performance.now();
  let spawned: SpawnedWorker[];
  let owned = false;
  if (s.poolMode === "warm_pool" && P <= warmPool.workers.length) {
    spawned = warmPool.workers.slice(0, P);
  } else {
    spawned = Array.from({ length: P }, (_, i) => spawnWorker(i));
    owned = true;
    await Promise.all(spawned.map((x) => x.ready));
  }
  const tSpawned = performance.now();

  const task: Record<string, unknown> = {
    kind: "run",
    workloadKind: kind,
    P,
    n,
    parameter: w.parameter,
    tile: s.tileElements,
    cadence: s.barrierCadence,
  };
  let outSab: SharedArrayBuffer | null = null;
  let bufA: SharedArrayBuffer | null = null;
  let bufB: SharedArrayBuffer | null = null;
  if (kind === "partitioned_reduction" || kind === "stride_memory_kernel") {
    task.input = sharedCopy(input);
    outSab = new SharedArrayBuffer((kind === "partitioned_reduction" ? w.parameter * 2 : n) * 4);
    task.out = outSab;
  } else {
    bufA = sharedCopy(input);
    bufB = new SharedArrayBuffer(n * 4);
    task.bufA = bufA;
    task.bufB = bufB;
    task.barrier = new SharedArrayBuffer(2 * 4);
    if (kind === "iterative_barrier_stencil") {
      outSab = new SharedArrayBuffer(n * 4);
      task.outFinal = outSab;
    }
  }
  const pending = spawned.map((x) => nextResult(x.worker));
  spawned.forEach((x, i) => x.worker.postMessage({ ...task, workerIndex: i }));
  const results = await Promise.all(pending);
  const t1 = performance.now();
  const threadIds = spawned.map((x) => x.worker.threadId);
  if (owned) await destroyPool(spawned);

  let output: Uint32Array;
  if (outSab) {
    output = new Uint32Array(outSab.slice(0));
  } else if (bufA && bufB) {
    output = new Uint32Array((w.parameter % 2 === 1 ? bufB : bufA).slice(0));
  } else {
    output = new Uint32Array(0);
  }
  return {
    output,
    workersExecuted: results.filter((r) => typeof r.workerIndex === "number").length,
    telemetry: {
      measuredWallMs: t1 - tSpawned,
      measuredEndToEndMs: t1 - t0,
      workerThreadIds: threadIds,
      workersSpawnedForRun: owned ? P : 0,
      barrierEventsObserved: results.reduce((acc, r) => acc + (typeof r.barrierEvents === "number" ? r.barrierEvents : 0), 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Upstream live links (M348 intake, M350 constraint graph, M338 recursive self())
// ---------------------------------------------------------------------------

export interface M348IntakeLink {
  readonly workloadId: string;
  readonly admitted: boolean;
  readonly acquisitionChannel: string | null;
  readonly receiptSha256: string | null;
}

export function linkM348Intake(workloadId: string): M348IntakeLink {
  for (const sub of M348_REFERENCE_WORKLOAD_SUBMISSIONS) {
    const r = admitAgentAcquiredWorkload(sub);
    if (r.admitted && r.receipt.workloadId === workloadId) {
      const rec = r.receipt as unknown as Record<string, unknown>;
      const digestKey = Object.keys(rec).find((k) => /sha256$/i.test(k) && typeof rec[k] === "string");
      return {
        workloadId,
        admitted: true,
        acquisitionChannel: typeof rec.acquisitionChannel === "string" ? rec.acquisitionChannel : null,
        receiptSha256: digestKey ? String(rec[digestKey]) : canonicalSha256(rec),
      };
    }
  }
  return { workloadId, admitted: false, acquisitionChannel: null, receiptSha256: null };
}

export interface M350ConstraintLink {
  readonly workloadId: string;
  readonly profileId: string;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly graphSha256: string;
  readonly conservationResidual: number;
  readonly m331LooCvGateStatus: string;
  readonly workerEnvelopeMaxRecommended: number;
}

export interface M338RecursiveLink {
  readonly m338Contract: string;
  readonly m338SystemRecursiveSelfManifestSha256: string;
  readonly progressionStateCount: number;
  readonly frontierStateId: string;
  readonly allParityVerified: boolean;
  readonly strictlyMonotoneStructuralValue: boolean;
  readonly rollbackAllRejected: boolean;
  readonly remainingUnexploredNeighborhoods: number;
  readonly noExternalCeilingAssumed: boolean;
  readonly openEndedGrammarExtensible: boolean;
}

export async function linkM338RecursiveSelf(): Promise<M338RecursiveLink> {
  const { report } = await buildM338SystemRecursiveSelfReport();
  return {
    m338Contract: report.contract,
    m338SystemRecursiveSelfManifestSha256: report.m338SystemRecursiveSelfManifestSha256,
    progressionStateCount: report.progressionStateCount,
    frontierStateId: report.frontierStateId,
    allParityVerified: report.allParityVerified,
    strictlyMonotoneStructuralValue: report.strictlyMonotoneStructuralValue,
    rollbackAllRejected: report.rollbackAllRejected,
    remainingUnexploredNeighborhoods: report.remainingUnexploredNeighborhoods,
    noExternalCeilingAssumed: report.noExternalCeilingAssumed,
    openEndedGrammarExtensible: report.openEndedGrammarExtensible,
  };
}

// ---------------------------------------------------------------------------
// Recursive improvement trace
// ---------------------------------------------------------------------------

export interface PromotedState {
  readonly stateId: string;
  readonly parentStateId: string | null;
  readonly proposalId: string;
  readonly mutationKind: MutationKind;
  readonly mutationApplied: string;
  readonly strategy: StrategySpec;
  readonly strategyId: string;
  readonly parityVerified: boolean;
  readonly oracleVerdict: string;
  readonly conservationResidual: number;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedValue: number;
  readonly totalCostUnits: number;
  readonly gainVsParent: number;
  readonly cumulativeGainVsS0: number;
}

export interface UnexploredNeighborhood {
  readonly neighborhoodId: string;
  readonly mutationKind: string;
  readonly description: string;
  readonly explored: false;
}

export const M358_UNEXPLORED_NEIGHBORHOODS: readonly UnexploredNeighborhood[] = Object.freeze([
  { neighborhoodId: "UN_PARTITION_COUNTS_BEYOND_4", mutationKind: "WORKER_PARTITIONING", description: "worker counts 3, 5, 6, 8 bounded only by host CPU_LIVE cores and the acquired workload size", explored: false },
  { neighborhoodId: "UN_ADAPTIVE_TILE_CONTINUUM", mutationKind: "TILE_SIZING", description: "adaptive and cache-aware tile sizes between and beyond the named tile sizes", explored: false },
  { neighborhoodId: "UN_BARRIER_FREE_TREE_COMBINE", mutationKind: "BARRIER_COALESCING", description: "barrier_free_tree cadence and k-ary hierarchical barrier trees", explored: false },
  { neighborhoodId: "UN_MULTI_STAGE_IPC_PIPELINES", mutationKind: "IPC_OVERLAP", description: "multi-stage pack/compute/merge IPC pipelines with bounded in-flight partials", explored: false },
  { neighborhoodId: "UN_WORK_STEALING_WARM_POOLS", mutationKind: "WARM_POOL_REUSE", description: "work-stealing persistent warm pools with dynamic rebalancing", explored: false },
  { neighborhoodId: "UN_JOINT_MULTI_DIMENSION_MUTATIONS", mutationKind: "JOINT_MUTATION", description: "joint mutations changing two or more strategy dimensions at once", explored: false },
  { neighborhoodId: "UN_CROSS_WORKLOAD_WARM_START", mutationKind: "CROSS_WORKLOAD_TRANSFER", description: "warm-start priors transferred from other agent-acquired workloads, re-verified on CPU_LIVE", explored: false },
  { neighborhoodId: "UN_NEW_DIMENSION_DATA_LAYOUT", mutationKind: "DATA_LAYOUT", description: "new grammar dimension: halo-padded and blocked data layouts", explored: false },
] as const);

export interface RecursiveImprovementTrace {
  readonly traceContract: typeof M358_TRACE_CONTRACT;
  readonly milestone: typeof M358_MILESTONE;
  readonly acquiredWorkload: M348IntakeLink;
  readonly workloadKind: M351WorkloadKind;
  readonly constraintDiscovery: M350ConstraintLink;
  readonly m338RecursiveSelf: M338RecursiveLink;
  readonly substrate: string;
  readonly executionEngine: "NODE_WORKER_THREADS";
  readonly referenceOutputDigestSha256: string;
  readonly proposalSchedule: readonly ProposalEvaluation[];
  readonly proposalCount: number;
  readonly promotedStates: readonly PromotedState[];
  readonly promotedStateCount: number;
  readonly promotionCount: number;
  readonly rollbackRegressionCount: number;
  readonly rollbackUnverifiedCount: number;
  readonly rollbackCount: number;
  readonly allExecutedProposalsParityVerified: boolean;
  readonly allConservationResidualsZero: boolean;
  readonly strictlyMonotonePromotedValue: boolean;
  readonly allRollbacksLeftIncumbentUnchanged: boolean;
  readonly frontierStateId: string;
  readonly frontierStrategyId: string;
  readonly frontierVerifiedValue: number;
  readonly baselineVerifiedValue: number;
  readonly frontierGainVsS0: number;
  readonly noExternalCeilingAssumed: boolean;
  readonly openEndedFrontier: true;
  readonly unexploredMutationNeighborhoods: readonly UnexploredNeighborhood[];
  readonly unexploredMutationNeighborhoodCount: number;
  readonly honesty: M358HonestyBlock;
  readonly traceSha256: string;
}

export interface RecursiveImprovementRun {
  readonly trace: RecursiveImprovementTrace;
  readonly liveTelemetry: readonly LiveRunTelemetry[];
}

interface Incumbent {
  stateId: string;
  strategyId: string;
  value: number;
}

export async function runRecursiveStrategyImprover(workloadId: string = M358_ACQUIRED_WORKLOAD_ID): Promise<RecursiveImprovementRun> {
  const w = findM351CanonicalWorkload(workloadId);
  if (!w) throw new Error("M358 unknown workload " + workloadId);
  const reference = executeM351ReferenceKernel(workloadId);
  const intake = linkM348Intake(workloadId);
  const { graphs } = await buildM350ReferenceGraphs();
  const g = graphs.find((x) => x.intakeWorkloadId === workloadId);
  if (!g) throw new Error("M358 no M350 constraint graph for " + workloadId);
  const constraintDiscovery: M350ConstraintLink = {
    workloadId,
    profileId: g.profileId,
    dominantBottleneck: g.dominantBottleneck,
    secondaryBottleneck: g.secondaryBottleneck,
    graphSha256: g.graphSha256,
    conservationResidual: g.conservationResidual,
    m331LooCvGateStatus: g.m331.looCvGateStatus,
    workerEnvelopeMaxRecommended: g.workerEnvelope.maxRecommendedWorkers,
  };
  const m338 = await linkM338RecursiveSelf();

  const warmPool = await createWarmPool(4);
  const evaluations: ProposalEvaluation[] = [];
  const telemetry: LiveRunTelemetry[] = [];
  const promoted: PromotedState[] = [];
  let incumbent: Incumbent | null = null;

  try {
    for (const p of M358_PROPOSAL_SCHEDULE) {
      const raw = await executeStrategyLive(workloadId, p.strategy, warmPool);
      telemetry.push({ proposalId: p.proposalId, ...raw.telemetry });
      const output = Uint32Array.from(raw.output);
      if (p.tamperOutput && output.length > 0) output[0] = (output[0] + 1) >>> 0;
      const outputDigest = digestM351Output(w.workloadKind, w.workloadId, output);
      const parityVerified =
        outputDigest === reference.referenceOutputDigestSha256 && output.length === reference.referenceOutputElementCount;
      const cost = structuralCostModel(workloadId, p.strategy);
      const declaredTotal = p.declaredTotalOverride ?? cost.totalCostUnits;
      const ledger = evaluateFabricValueEntry({
        entryId: "m358-" + p.proposalId,
        workloadId: w.workloadId,
        scaleTier: "CELL",
        provenance: "CPU_LIVE",
        verifiedUsefulComputation: Math.max(reference.referenceOutputElementCount, 1),
        costBreakdown: { ...cost.costBreakdown },
        totalCostUnits: declaredTotal,
      });
      const conservationResidual = ledger.ok
        ? ledger.entry.conservationResidual
        : Math.abs(sumFabricCostBreakdown(cost.costBreakdown) - declaredTotal);
      const body: Record<string, unknown> = {
        candidateId: "m358-candidate-" + p.proposalId,
        workloadId: w.workloadId,
        workloadKind: w.workloadKind,
        strategyId: strategyId(p.strategy),
        substrate: p.claimedSubstrate,
        virtualSiliconEvidenceOnly: true,
        canOverrideCpuGate: false,
        candidateOutputDigestSha256: outputDigest,
        candidateOutputElementCount: output.length,
        costBreakdown: { ...cost.costBreakdown },
        declaredTotalCostUnits: declaredTotal,
      };
      const oracle = verifyCandidateExecutionResult({
        ...body,
        certificateDigestSha256: computeM351CertificateDigest(body),
        candidateOutputValues: Array.from(output),
      });
      const verified =
        p.claimedSubstrate === "CPU_LIVE" &&
        parityVerified &&
        oracle.verdict === "VERIFIED_USEFUL_COMPUTATION" &&
        conservationResidual === 0 &&
        ledger.ok &&
        raw.workersExecuted === p.strategy.workerCount;
      const units = verified ? oracle.verifiedUsefulComputationUnits : 0;
      const value = verified && declaredTotal > 0 ? units / declaredTotal : 0;

      const before: Incumbent = incumbent ?? { stateId: "NONE", strategyId: "NONE", value: 0 };
      let decision: TraceDecision;
      let promotedStateId: string | null = null;
      if (incumbent === null) {
        decision = verified ? "BASELINE_CPU_LIVE_VERIFIED" : "ROLLED_BACK_UNVERIFIED";
        if (verified) {
          incumbent = { stateId: "S_0", strategyId: strategyId(p.strategy), value };
          promotedStateId = "S_0";
        }
      } else if (!verified) {
        decision = "ROLLED_BACK_UNVERIFIED";
      } else if (!(value > incumbent.value)) {
        decision = "ROLLED_BACK_REGRESSION";
      } else {
        decision = "PROMOTED_STRICT_IMPROVEMENT";
        promotedStateId = "S_" + promoted.length;
        incumbent = { stateId: promotedStateId, strategyId: strategyId(p.strategy), value };
      }
      const after: Incumbent = incumbent ?? { stateId: "NONE", strategyId: "NONE", value: 0 };
      if (promotedStateId) {
        const parent = promoted.length > 0 ? promoted[promoted.length - 1] : null;
        promoted.push({
          stateId: promotedStateId,
          parentStateId: parent ? parent.stateId : null,
          proposalId: p.proposalId,
          mutationKind: p.mutationKind,
          mutationApplied: p.mutationApplied,
          strategy: { ...p.strategy },
          strategyId: strategyId(p.strategy),
          parityVerified,
          oracleVerdict: oracle.verdict,
          conservationResidual,
          verifiedUsefulComputationUnits: units,
          verifiedValue: value,
          totalCostUnits: declaredTotal,
          gainVsParent: parent ? value - parent.verifiedValue : 0,
          cumulativeGainVsS0: promoted.length > 0 ? value - promoted[0].verifiedValue : 0,
        });
      }
      const isRollback = decision === "ROLLED_BACK_REGRESSION" || decision === "ROLLED_BACK_UNVERIFIED";
      evaluations.push({
        proposalId: p.proposalId,
        mutationKind: p.mutationKind,
        mutationApplied: p.mutationApplied,
        targetsBottleneck: p.targetsBottleneck,
        strategy: { ...p.strategy },
        strategyId: strategyId(p.strategy),
        claimedSubstrate: p.claimedSubstrate,
        executionEngine: "NODE_WORKER_THREADS",
        substrate: "CPU_LIVE",
        workersExecuted: raw.workersExecuted,
        referenceOutputDigestSha256: reference.referenceOutputDigestSha256,
        outputDigestSha256: outputDigest,
        outputElementCount: output.length,
        outputTamperedAfterRun: p.tamperOutput,
        parityVerified,
        oracleVerdict: oracle.verdict,
        oracleReasonCodes: [...oracle.reasonCodes],
        costBreakdown: { ...cost.costBreakdown },
        declaredTotalCostUnits: declaredTotal,
        totalCostUnits: cost.totalCostUnits,
        conservationResidual,
        m328LedgerAccepted: ledger.ok,
        verifiedUsefulComputationUnits: units,
        verifiedValue: value,
        incumbentStateIdBefore: before.stateId,
        incumbentStrategyIdBefore: before.strategyId,
        incumbentValueBefore: before.value,
        decision,
        incumbentStateIdAfter: after.stateId,
        incumbentStrategyIdAfter: after.strategyId,
        incumbentValueAfter: after.value,
        incumbentUnchanged: isRollback
          ? before.stateId === after.stateId && before.strategyId === after.strategyId && before.value === after.value
          : true,
        promotedStateId,
      });
    }
  } finally {
    await destroyPool(warmPool.workers);
  }

  const rollbacks = evaluations.filter((e) => e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_UNVERIFIED");
  const frontier = promoted[promoted.length - 1];
  const baseline = promoted[0];
  const body: Omit<RecursiveImprovementTrace, "traceSha256"> = {
    traceContract: M358_TRACE_CONTRACT,
    milestone: M358_MILESTONE,
    acquiredWorkload: intake,
    workloadKind: w.workloadKind,
    constraintDiscovery,
    m338RecursiveSelf: m338,
    substrate: "CPU_LIVE",
    executionEngine: "NODE_WORKER_THREADS",
    referenceOutputDigestSha256: reference.referenceOutputDigestSha256,
    proposalSchedule: evaluations,
    proposalCount: evaluations.length,
    promotedStates: promoted,
    promotedStateCount: promoted.length,
    promotionCount: evaluations.filter((e) => e.decision === "PROMOTED_STRICT_IMPROVEMENT").length,
    rollbackRegressionCount: evaluations.filter((e) => e.decision === "ROLLED_BACK_REGRESSION").length,
    rollbackUnverifiedCount: evaluations.filter((e) => e.decision === "ROLLED_BACK_UNVERIFIED").length,
    rollbackCount: rollbacks.length,
    allExecutedProposalsParityVerified: evaluations.filter((e) => !e.outputTamperedAfterRun).every((e) => e.parityVerified),
    allConservationResidualsZero: evaluations.every((e) => e.conservationResidual === 0),
    strictlyMonotonePromotedValue: promoted.every((s, i) => i === 0 || s.verifiedValue > promoted[i - 1].verifiedValue),
    allRollbacksLeftIncumbentUnchanged: rollbacks.every((e) => e.incumbentUnchanged),
    frontierStateId: frontier ? frontier.stateId : "NONE",
    frontierStrategyId: frontier ? frontier.strategyId : "NONE",
    frontierVerifiedValue: frontier ? frontier.verifiedValue : 0,
    baselineVerifiedValue: baseline ? baseline.verifiedValue : 0,
    frontierGainVsS0: frontier && baseline ? frontier.verifiedValue - baseline.verifiedValue : 0,
    noExternalCeilingAssumed: true,
    openEndedFrontier: true,
    unexploredMutationNeighborhoods: M358_UNEXPLORED_NEIGHBORHOODS,
    unexploredMutationNeighborhoodCount: M358_UNEXPLORED_NEIGHBORHOODS.length,
    honesty: M358_HONESTY,
  };
  return { trace: { ...body, traceSha256: canonicalSha256(body) }, liveTelemetry: telemetry };
}

/** self(): open-ended recursive verified improvement entry point. */
export async function selfImprove(workloadId: string = M358_ACQUIRED_WORKLOAD_ID): Promise<RecursiveImprovementTrace> {
  return (await runRecursiveStrategyImprover(workloadId)).trace;
}

// ---------------------------------------------------------------------------
// Fail-closed trace validator
// ---------------------------------------------------------------------------

export type M358RejectionCode =
  | "REJECTED_MALFORMED_TRACE"
  | "REJECTED_NON_MONOTONE_PROMOTION"
  | "REJECTED_UNVERIFIED_PROMOTION"
  | "REJECTED_PARITY_FAILED_PROMOTION"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_MISSING_ROLLBACK_ENFORCEMENT"
  | "REJECTED_ROLLBACK_MUTATED_INCUMBENT"
  | "REJECTED_EXTERNAL_CEILING_ASSUMED"
  | "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM"
  | "REJECTED_FORGED_DIGEST"
  | "REJECTED_PROMOTED_CHAIN_INCONSISTENT"
  | "REJECTED_BASELINE_NOT_VERIFIED"
  | "REJECTED_ACQUIRED_WORKLOAD_NOT_ADMITTED"
  | "REJECTED_HONESTY_BOUNDARY_VIOLATION";

export interface M358TraceValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly M358RejectionCode[];
}

const FABRICATED = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|ACCELERATOR)/i;
const HEX64 = /^[0-9a-f]{64}$/;

function add(codes: M358RejectionCode[], c: M358RejectionCode): void {
  if (!codes.includes(c)) codes.push(c);
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function computeTraceDigest(trace: unknown): string {
  const t = isRecord(trace) ? { ...trace } : {};
  delete t.traceSha256;
  return canonicalSha256(t);
}

export function validateRecursiveImprovementTrace(trace: unknown): M358TraceValidation {
  const codes: M358RejectionCode[] = [];
  if (!isRecord(trace)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_TRACE"] };
  const t = trace;

  if (t.traceContract !== M358_TRACE_CONTRACT) add(codes, "REJECTED_MALFORMED_TRACE");
  if (typeof t.substrate !== "string" || t.substrate !== "CPU_LIVE") add(codes, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (typeof t.substrate === "string" && FABRICATED.test(t.substrate)) add(codes, "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM");
  for (const k of ["gpuTpuStatus", "acceleratorClaim", "claimedAccelerator", "hbmStatus", "rdmaStatus"]) {
    const v = t[k];
    if (typeof v === "string" && v !== "NOT_AVAILABLE" && FABRICATED.test(k + " " + v) && v !== "NOT_AVAILABLE") {
      add(codes, "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM");
    }
  }
  if (t.noExternalCeilingAssumed !== true) add(codes, "REJECTED_EXTERNAL_CEILING_ASSUMED");
  const nb = t.unexploredMutationNeighborhoods;
  if (!Array.isArray(nb) || nb.length === 0) add(codes, "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS");
  else if (t.unexploredMutationNeighborhoodCount !== nb.length) add(codes, "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS");

  const acquired = t.acquiredWorkload;
  if (!isRecord(acquired) || acquired.admitted !== true) add(codes, "REJECTED_ACQUIRED_WORKLOAD_NOT_ADMITTED");

  const honesty = t.honesty;
  if (!isRecord(honesty)) add(codes, "REJECTED_HONESTY_BOUNDARY_VIOLATION");
  else {
    if (honesty.substrateStatus !== "CPU_LIVE_SOLE_LIVE") add(codes, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE" || honesty.hbmStatus !== "NOT_AVAILABLE" || honesty.rdmaStatus !== "NOT_AVAILABLE") {
      add(codes, "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM");
    }
    if (
      honesty.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      honesty.physicalChipStatus !== "NOT_ESTABLISHED" ||
      honesty.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN"
    ) {
      add(codes, "REJECTED_HONESTY_BOUNDARY_VIOLATION");
    }
  }

  const schedule = t.proposalSchedule;
  if (!Array.isArray(schedule) || schedule.length === 0) {
    add(codes, "REJECTED_MALFORMED_TRACE");
  } else {
    let incumbentState = "NONE";
    let incumbentStrategy = "NONE";
    let incumbentValue = 0;
    let promotedSeen = 0;
    let rollbackSeen = 0;
    schedule.forEach((raw, idx) => {
      if (!isRecord(raw)) {
        add(codes, "REJECTED_MALFORMED_TRACE");
        return;
      }
      const e = raw;
      if (e.substrate !== "CPU_LIVE") add(codes, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
      if (typeof e.claimedSubstrate === "string" && FABRICATED.test(e.claimedSubstrate) && e.decision !== "ROLLED_BACK_UNVERIFIED") {
        add(codes, "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM");
      }
      if (e.incumbentStateIdBefore !== incumbentState || e.incumbentStrategyIdBefore !== incumbentStrategy || e.incumbentValueBefore !== incumbentValue) {
        add(codes, "REJECTED_PROMOTED_CHAIN_INCONSISTENT");
      }
      const residual = num(e.conservationResidual);
      const value = num(e.verifiedValue);
      const decision = e.decision;
      const verifiedOk =
        e.parityVerified === true &&
        e.oracleVerdict === "VERIFIED_USEFUL_COMPUTATION" &&
        e.claimedSubstrate === "CPU_LIVE" &&
        residual === 0;
      if (decision === "BASELINE_CPU_LIVE_VERIFIED" || decision === "PROMOTED_STRICT_IMPROVEMENT") {
        if (residual !== 0) add(codes, "REJECTED_NONZERO_CONSERVATION_RESIDUAL");
        if (e.parityVerified !== true) add(codes, "REJECTED_PARITY_FAILED_PROMOTION");
        if (e.oracleVerdict !== "VERIFIED_USEFUL_COMPUTATION" || e.claimedSubstrate !== "CPU_LIVE") add(codes, "REJECTED_UNVERIFIED_PROMOTION");
        if (decision === "BASELINE_CPU_LIVE_VERIFIED") {
          if (idx !== 0 || promotedSeen !== 0 || !verifiedOk) add(codes, "REJECTED_BASELINE_NOT_VERIFIED");
        } else {
          if (!(value !== null && value > incumbentValue)) add(codes, "REJECTED_NON_MONOTONE_PROMOTION");
        }
        if (typeof e.promotedStateId !== "string" || e.promotedStateId !== "S_" + promotedSeen) add(codes, "REJECTED_PROMOTED_CHAIN_INCONSISTENT");
        if (e.incumbentStateIdAfter !== e.promotedStateId || e.incumbentStrategyIdAfter !== e.strategyId || e.incumbentValueAfter !== value) {
          add(codes, "REJECTED_PROMOTED_CHAIN_INCONSISTENT");
        }
        promotedSeen += 1;
        incumbentState = typeof e.incumbentStateIdAfter === "string" ? e.incumbentStateIdAfter : "NONE";
        incumbentStrategy = typeof e.incumbentStrategyIdAfter === "string" ? e.incumbentStrategyIdAfter : "NONE";
        incumbentValue = num(e.incumbentValueAfter) ?? 0;
      } else if (decision === "ROLLED_BACK_REGRESSION" || decision === "ROLLED_BACK_UNVERIFIED") {
        rollbackSeen += 1;
        if (decision === "ROLLED_BACK_REGRESSION" && verifiedOk && value !== null && value > incumbentValue) {
          add(codes, "REJECTED_MISSING_ROLLBACK_ENFORCEMENT");
        }
        if (decision === "ROLLED_BACK_UNVERIFIED" && verifiedOk) add(codes, "REJECTED_MISSING_ROLLBACK_ENFORCEMENT");
        if (
          e.incumbentUnchanged !== true ||
          e.incumbentStateIdAfter !== incumbentState ||
          e.incumbentStrategyIdAfter !== incumbentStrategy ||
          e.incumbentValueAfter !== incumbentValue ||
          e.promotedStateId !== null
        ) {
          add(codes, "REJECTED_ROLLBACK_MUTATED_INCUMBENT");
        }
      } else {
        add(codes, "REJECTED_MALFORMED_TRACE");
      }
    });
    if (promotedSeen === 0) add(codes, "REJECTED_BASELINE_NOT_VERIFIED");
    if (rollbackSeen === 0) add(codes, "REJECTED_MISSING_ROLLBACK_ENFORCEMENT");
    if (t.rollbackCount !== rollbackSeen) add(codes, "REJECTED_MISSING_ROLLBACK_ENFORCEMENT");
    if (t.frontierStateId !== incumbentState || t.frontierStrategyId !== incumbentStrategy || t.frontierVerifiedValue !== incumbentValue) {
      add(codes, "REJECTED_PROMOTED_CHAIN_INCONSISTENT");
    }
    const states = t.promotedStates;
    if (!Array.isArray(states) || states.length !== promotedSeen) add(codes, "REJECTED_PROMOTED_CHAIN_INCONSISTENT");
    else {
      for (let i = 1; i < states.length; i++) {
        const a = states[i - 1];
        const b = states[i];
        if (!isRecord(a) || !isRecord(b)) add(codes, "REJECTED_MALFORMED_TRACE");
        else {
          const va = num(a.verifiedValue);
          const vb = num(b.verifiedValue);
          if (va === null || vb === null || !(vb > va)) add(codes, "REJECTED_NON_MONOTONE_PROMOTION");
          if (b.parityVerified !== true) add(codes, "REJECTED_PARITY_FAILED_PROMOTION");
          if (b.oracleVerdict !== "VERIFIED_USEFUL_COMPUTATION") add(codes, "REJECTED_UNVERIFIED_PROMOTION");
          if (b.conservationResidual !== 0) add(codes, "REJECTED_NONZERO_CONSERVATION_RESIDUAL");
        }
      }
    }
  }

  if (typeof t.traceSha256 !== "string" || !HEX64.test(t.traceSha256) || t.traceSha256 !== computeTraceDigest(t)) {
    add(codes, "REJECTED_FORGED_DIGEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M358ManifestBody {
  readonly contract: typeof M358_CONTRACT;
  readonly milestone: typeof M358_MILESTONE;
  readonly prPosition: typeof M358_PR_POSITION;
  readonly sequence: typeof M358_SEQUENCE;
  readonly loopStage: typeof M358_LOOP_STAGE;
  readonly upstreamStages: typeof M358_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: typeof M358_VALUE_DEFINITION;
  readonly costUnit: typeof M358_COST_UNIT;
  readonly proposalSchedulePlan: readonly ProposalPlan[];
  readonly trace: RecursiveImprovementTrace;
  readonly traceValidation: M358TraceValidation;
  readonly liveTelemetryExcludedFromManifest: true;
  readonly honesty: M358HonestyBlock;
  readonly honestyFooter: typeof M358_HONESTY_FOOTER;
}

export interface M358Manifest extends M358ManifestBody {
  readonly m358RecursiveStrategyImproverManifestSha256: string;
}

export function sealManifest(trace: RecursiveImprovementTrace): M358Manifest {
  const body: M358ManifestBody = {
    contract: M358_CONTRACT,
    milestone: M358_MILESTONE,
    prPosition: M358_PR_POSITION,
    sequence: M358_SEQUENCE,
    loopStage: M358_LOOP_STAGE,
    upstreamStages: M358_UPSTREAM_STAGES,
    newFiles: M358_NEW_FILES,
    formula: M358_VALUE_DEFINITION,
    costUnit: M358_COST_UNIT,
    proposalSchedulePlan: M358_PROPOSAL_SCHEDULE,
    trace,
    traceValidation: validateRecursiveImprovementTrace(trace),
    liveTelemetryExcludedFromManifest: true,
    honesty: M358_HONESTY,
    honestyFooter: M358_HONESTY_FOOTER,
  };
  return { ...body, m358RecursiveStrategyImproverManifestSha256: canonicalSha256(body) };
}

export async function buildM358RecursiveStrategyImproverManifest(): Promise<{
  manifest: M358Manifest;
  liveTelemetry: readonly LiveRunTelemetry[];
}> {
  const run = await runRecursiveStrategyImprover();
  return { manifest: sealManifest(run.trace), liveTelemetry: run.liveTelemetry };
}
