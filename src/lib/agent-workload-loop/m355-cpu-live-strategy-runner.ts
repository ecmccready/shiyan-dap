/**
 * M355 CPU_LIVE Strategy Selector & Live Execution Runner
 * (PR 8 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * Loop stage: Intake (M348) -> Constraint Discovery (M349) -> Constraint Graph (M350) ->
 * Independent Verification Oracle (M351) -> Intake-to-Discovery Gate (M352) ->
 * Strategy Space (M353) -> Virtual Silicon Counterfactual Ranking (M354) ->
 * CPU_LIVE Strategy Selection & Live Execution (M355).
 *
 * For each of the four canonical agent-acquired workload profiles, a curated queue of three real
 * candidate execution strategies (1 deterministic baseline + 2 constraint-guided candidates) is
 * executed live on CPU_LIVE Node.js worker_threads. Strategies vary worker count (P = 1, 2, 4),
 * pool mode (warm_pool vs cold_spawn), chunk/tile size and barrier cadence.
 *
 * Every candidate execution is verified by:
 *   1. exact SHA-256 output parity against the independent single-threaded M351 reference kernel
 *      (live-imported from the merged M351 oracle), and
 *   2. exact 5-term M328 cost conservation (residual === 0, recomputed through the live M328 ledger),
 *      plus the M351 oracle verdict VERIFIED_USEFUL_COMPUTATION.
 * An unverified run is disqualified with verifiedUsefulComputationUnits = 0.
 *
 * Selection: selectVerifiedCpuLiveWinner(runs) chooses strictly by highest verified CPU_LIVE Value,
 * never by a SIMULATION_ONLY rank (selectedBy = CPU_LIVE_VERIFIED_VALUE_ONLY,
 * simulationRankCanOverride = false).
 *
 * Two views are reported:
 *   - Live view: real measured wall-clock ms, measured Value and the live measured winner. These
 *     vary run to run and are NEVER hashed.
 *   - Deterministic view: structural strategy fields, reference digests, parity booleans, the
 *     structural cost-model accounting and honesty flags. The published
 *     m355CpuLiveStrategyRunnerManifestSha256 covers only this deterministic view.
 *
 * Cost accounting: the 5-term cost breakdown is a deterministic structural cost model in integer
 * micro-cost units (work, memory traffic by tile, local worker IPC by P, coordination by barrier
 * cadence, overhead by pool mode). It is not a customer measurement.
 *
 * Independent mergeability: imports only merged origin/main modules (M328 ledger, M351 oracle).
 * M352, M353 and M354 are open PRs and are referenced by identifier only.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5).
 */
import { Worker } from "node:worker_threads";
import {
  M328_FORMULA,
  canonicalJson,
  evaluateFabricValueEntry,
  sha256Hex,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  computeM351CertificateDigest,
  digestM351Output,
  executeM351ReferenceKernel,
  findM351CanonicalWorkload,
  verifyCandidateExecutionResult,
  type M351WorkloadKind,
} from "./m351-workload-verification-oracle";

export const M355_CONTRACT = "aethel.agent-workload-loop.m355-cpu-live-strategy-runner/1" as const;
export const M355_SELECTION_CONTRACT = "aethel.agent-workload-loop.m355-cpu-live-strategy-selection/1" as const;
export const M355_MILESTONE = "M355" as const;
export const M355_PR_POSITION = "PR 8 of 20" as const;
export const M355_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M355_LOOP_STAGE = "CPU_LIVE_STRATEGY_SELECTION_AND_LIVE_EXECUTION" as const;
export const M355_UPSTREAM_STAGES =
  "M348 intake, M349 constraint discovery, M350 constraint graph and M351 verification oracle (merged); M352 intake-to-discovery gate, M353 strategy space and M354 Virtual Silicon ranker (open PRs, referenced by identifier only, not imported)" as const;
export const M355_VALUE_DEFINITION = M328_FORMULA;
export const M355_COST_UNIT = "INTEGER_MICRO_COST_UNITS_STRUCTURAL_MODEL" as const;
export const M355_SELECTED_BY = "CPU_LIVE_VERIFIED_VALUE_ONLY" as const;
export const M355_WORKER_COUNTS: readonly number[] = Object.freeze([1, 2, 4]);
export const M355_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m355-cpu-live-strategy-runner.ts",
  "scripts/check-m355-cpu-live-strategy-runner.ts",
]);

export const M355_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  simulationRankCanOverride: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  measurementLabel: "LIVE_HARNESS_MEASUREMENT_NOT_CUSTOMER_DATA",
  costModelLabel: "DETERMINISTIC_STRUCTURAL_COST_MODEL_NOT_CUSTOMER_DATA",
} as const);

export type M355HonestyBlock = typeof M355_HONESTY;

export const M355_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Profiles and curated candidate queues
// ---------------------------------------------------------------------------

export type M355ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export type PoolMode = "warm_pool" | "cold_spawn";
export type BarrierCadence = "per_stage" | "coalesced_2x" | "coalesced_4x" | "barrier_free_tree";
export type CandidateRole = "DETERMINISTIC_BASELINE" | "CONSTRAINT_GUIDED_CANDIDATE";

export interface M355Profile {
  readonly profileId: M355ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M351WorkloadKind;
}

export const M355_PROFILES: readonly M355Profile[] = Object.freeze([
  Object.freeze({ profileId: "compute_heavy_reduction", intakeWorkloadId: "wl-agent-reduction-bucket-262144", workloadKind: "partitioned_reduction" }),
  Object.freeze({ profileId: "memory_stride_kernel", intakeWorkloadId: "wl-market-stride-gather-131072", workloadKind: "stride_memory_kernel" }),
  Object.freeze({ profileId: "barrier_heavy_stencil", intakeWorkloadId: "wl-partner-barrier-stencil-65536", workloadKind: "iterative_barrier_stencil" }),
  Object.freeze({ profileId: "mixed_pipeline_transform", intakeWorkloadId: "wl-workspace-a-pipeline-transform-98304", workloadKind: "pipeline_transform" }),
] as const);

export interface M355StrategySpec {
  readonly strategyId: string;
  readonly profileId: M355ProfileId;
  readonly candidateRole: CandidateRole;
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly constraintRationale: string;
}

function spec(
  profileId: M355ProfileId,
  role: CandidateRole,
  workerCount: number,
  poolMode: PoolMode,
  chunkTileElements: number,
  barrierCadence: BarrierCadence,
  constraintRationale: string,
): M355StrategySpec {
  const tag = role === "DETERMINISTIC_BASELINE" ? "baseline" : "guided";
  const strategyId = [
    "m355",
    profileId,
    tag,
    "w" + workerCount,
    poolMode,
    "tile" + chunkTileElements,
    barrierCadence,
  ].join(":");
  return Object.freeze({ strategyId, profileId, candidateRole: role, workerCount, poolMode, chunkTileElements, barrierCadence, constraintRationale });
}

/** Curated queue: 1 baseline + 2 constraint-guided candidates per profile (12 candidates total). */
export const M355_CANDIDATE_QUEUES: Readonly<Record<M355ProfileId, readonly M355StrategySpec[]>> = Object.freeze({
  compute_heavy_reduction: Object.freeze([
    spec("compute_heavy_reduction", "DETERMINISTIC_BASELINE", 1, "cold_spawn", 1024, "per_stage", "Single-worker cold-spawn baseline."),
    spec("compute_heavy_reduction", "CONSTRAINT_GUIDED_CANDIDATE", 4, "warm_pool", 4096, "barrier_free_tree", "Compute-bound: widen to P=4 on a warm pool with a barrier-free tree combine and large tiles."),
    spec("compute_heavy_reduction", "CONSTRAINT_GUIDED_CANDIDATE", 2, "warm_pool", 2048, "coalesced_2x", "Compute-bound: moderate P=2 warm pool with coalesced coordination."),
  ]),
  memory_stride_kernel: Object.freeze([
    spec("memory_stride_kernel", "DETERMINISTIC_BASELINE", 1, "cold_spawn", 1024, "per_stage", "Single-worker cold-spawn baseline."),
    spec("memory_stride_kernel", "CONSTRAINT_GUIDED_CANDIDATE", 2, "warm_pool", 4096, "per_stage", "Memory-bound: large tiles to amortize strided gather traffic on a warm pool."),
    spec("memory_stride_kernel", "CONSTRAINT_GUIDED_CANDIDATE", 4, "warm_pool", 512, "coalesced_2x", "Memory-bound: P=4 with small tiles (more tile traffic)."),
  ]),
  barrier_heavy_stencil: Object.freeze([
    spec("barrier_heavy_stencil", "DETERMINISTIC_BASELINE", 2, "cold_spawn", 1024, "per_stage", "Two-worker cold-spawn baseline with a barrier every sweep."),
    spec("barrier_heavy_stencil", "CONSTRAINT_GUIDED_CANDIDATE", 4, "warm_pool", 2048, "coalesced_4x", "Coordination-bound: halo-extended local sweeps coalesce barriers 4x on a warm pool."),
    spec("barrier_heavy_stencil", "CONSTRAINT_GUIDED_CANDIDATE", 4, "warm_pool", 1024, "coalesced_2x", "Coordination-bound: halo-extended local sweeps coalesce barriers 2x on a warm pool."),
  ]),
  mixed_pipeline_transform: Object.freeze([
    spec("mixed_pipeline_transform", "DETERMINISTIC_BASELINE", 1, "cold_spawn", 1024, "per_stage", "Single-worker cold-spawn baseline."),
    spec("mixed_pipeline_transform", "CONSTRAINT_GUIDED_CANDIDATE", 4, "warm_pool", 2048, "coalesced_2x", "Mixed pipeline: P=4 warm pool, stage-parallel element-wise stages."),
    spec("mixed_pipeline_transform", "CONSTRAINT_GUIDED_CANDIDATE", 2, "cold_spawn", 4096, "per_stage", "Mixed pipeline: P=2 cold spawn with large tiles."),
  ]),
});

// ---------------------------------------------------------------------------
// Deterministic structural cost model (integer micro-cost units)
// ---------------------------------------------------------------------------

const CADENCE_DIVISOR: Readonly<Record<BarrierCadence, number>> = Object.freeze({
  per_stage: 1,
  coalesced_2x: 2,
  coalesced_4x: 4,
  barrier_free_tree: 4,
});

export interface M355StructuralCost {
  readonly costBreakdown: FabricCostBreakdown;
  readonly totalCostUnits: number;
}

export function structuralCostModel(profile: M355Profile, s: M355StrategySpec): M355StructuralCost {
  const w = findM351CanonicalWorkload(profile.intakeWorkloadId);
  if (!w) throw new Error("M355 unknown workload " + profile.intakeWorkloadId);
  const base = w.referenceCostBreakdown;
  const n = w.problemSize;
  const P = s.workerCount;
  const tiles = Math.ceil(n / s.chunkTileElements);
  const div = CADENCE_DIVISOR[s.barrierCadence];
  const sweeps = profile.workloadKind === "iterative_barrier_stencil" ? w.parameter : profile.workloadKind === "pipeline_transform" ? w.parameter : 1;
  const barrierEvents = P > 1 ? Math.ceil(sweeps / div) : 0;
  const costBreakdown: FabricCostBreakdown = {
    computeCostUnits: base.computeCostUnits,
    memoryCostUnits: base.memoryCostUnits + tiles * 4,
    networkCostUnits: base.networkCostUnits + (P - 1) * 64,
    coordinationCostUnits: base.coordinationCostUnits + barrierEvents * P * 16,
    overheadCostUnits: base.overheadCostUnits + (s.poolMode === "cold_spawn" ? 400 * P : 40 * P),
  };
  return { costBreakdown, totalCostUnits: sumFabricCostBreakdown(costBreakdown) };
}

// ---------------------------------------------------------------------------
// Inline worker (plain CommonJS evaluated inside each worker thread).
// Kernels are exact integer re-implementations of the M351 reference kernels, partitioned
// across workers; the main thread re-digests the assembled output with digestM351Output.
// ---------------------------------------------------------------------------

export const M355_INLINE_WORKER_SCRIPT = `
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
      if (Date.now() > deadline) throw new Error("M355 barrier timeout");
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

interface SpawnedWorker {
  worker: Worker;
  ready: Promise<void>;
}

function spawnWorker(slot: number): SpawnedWorker {
  const worker = new Worker(M355_INLINE_WORKER_SCRIPT, { eval: true, workerData: { threadSlot: slot } });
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
    worker.once("error", (e) => reject(e));
  });
}

// ---------------------------------------------------------------------------
// Live execution of one candidate
// ---------------------------------------------------------------------------

export interface M355CandidateRun {
  readonly strategyId: string;
  readonly profileId: M355ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly candidateRole: CandidateRole;
  readonly substrate: "CPU_LIVE";
  readonly executionMode: "CPU_LIVE_WORKER_THREADS";
  readonly workerCount: number;
  readonly workersExecuted: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly constraintRationale: string;
  readonly referenceOutputDigestSha256: string;
  readonly outputDigestSha256: string;
  readonly outputElementCount: number;
  readonly parityVerified: boolean;
  readonly oracleVerdict: string;
  readonly oracleReasonCodes: readonly string[];
  readonly costBreakdown: FabricCostBreakdown;
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly m328LedgerAccepted: boolean;
  readonly verified: boolean;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedValue: number;
  readonly disqualificationReasons: readonly string[];
  // Live view (never hashed)
  readonly measuredWallMs: number;
  readonly measuredValue: number;
  readonly workerThreadIds: readonly number[];
  readonly barrierEventsObserved: number;
}

interface WarmPool {
  workers: SpawnedWorker[];
}

async function createWarmPool(size: number): Promise<WarmPool> {
  const workers = Array.from({ length: size }, (_, i) => spawnWorker(i));
  await Promise.all(workers.map((w) => w.ready));
  return { workers };
}

async function destroyPool(pool: WarmPool): Promise<void> {
  await Promise.all(pool.workers.map((w) => w.worker.terminate()));
}

function sharedCopy(src: Uint32Array): SharedArrayBuffer {
  const sab = new SharedArrayBuffer(src.byteLength);
  new Uint32Array(sab).set(src);
  return sab;
}

async function executeCandidate(
  profile: M355Profile,
  s: M355StrategySpec,
  warmPool: WarmPool,
): Promise<M355CandidateRun> {
  const w = findM351CanonicalWorkload(profile.intakeWorkloadId);
  if (!w) throw new Error("M355 unknown workload " + profile.intakeWorkloadId);
  const reference = executeM351ReferenceKernel(profile.intakeWorkloadId);
  const n = w.problemSize;
  const P = s.workerCount;
  const kind = profile.workloadKind;

  // Reconstruct the canonical input: the reference output is not the input, so regenerate input by
  // re-running the oracle's input generator indirectly is impossible; instead the workers receive
  // the input generated identically below.
  const input = generateM351Input(n, w.referenceSeed + "|" + w.workloadId);

  const t0 = performance.now();
  let spawned: SpawnedWorker[];
  let owned = false;
  if (s.poolMode === "warm_pool") {
    spawned = warmPool.workers.slice(0, P);
  } else {
    spawned = Array.from({ length: P }, (_, i) => spawnWorker(i));
    owned = true;
    await Promise.all(spawned.map((x) => x.ready));
  }

  const task: Record<string, unknown> = {
    kind: "run",
    workloadKind: kind,
    P,
    n,
    parameter: w.parameter,
    tile: s.chunkTileElements,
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
  const measuredWallMs = t1 - t0;
  if (owned) await destroyPool({ workers: spawned });

  let output: Uint32Array;
  if (outSab) {
    output = new Uint32Array(outSab.slice(0));
  } else if (bufA && bufB) {
    const steps = w.parameter;
    const finalBuf = steps % 2 === 1 ? bufB : bufA;
    output = new Uint32Array(finalBuf.slice(0));
  } else {
    output = new Uint32Array(0);
  }
  const outputDigestSha256 = digestM351Output(kind, w.workloadId, output);
  const referenceDigest = reference.referenceOutputDigestSha256;
  const parityVerified =
    outputDigestSha256 === referenceDigest && output.length === reference.referenceOutputElementCount;

  const cost = structuralCostModel(profile, s);
  const candidateUnits = parityVerified ? reference.referenceOutputElementCount : 0;
  const ledger = evaluateFabricValueEntry({
    entryId: "m355-" + s.strategyId,
    workloadId: w.workloadId,
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: Math.max(candidateUnits, 1),
    costBreakdown: { ...cost.costBreakdown },
    totalCostUnits: cost.totalCostUnits,
  });
  const conservationResidual = ledger.ok
    ? ledger.entry.conservationResidual
    : Math.abs(sumFabricCostBreakdown(cost.costBreakdown) - cost.totalCostUnits);

  const oracleBody: Record<string, unknown> = {
    candidateId: "m355-candidate-" + s.strategyId,
    workloadId: w.workloadId,
    workloadKind: kind,
    strategyId: s.strategyId,
    substrate: "CPU_LIVE",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    candidateOutputDigestSha256: outputDigestSha256,
    candidateOutputElementCount: output.length,
    costBreakdown: { ...cost.costBreakdown },
    declaredTotalCostUnits: cost.totalCostUnits,
  };
  const oracle = verifyCandidateExecutionResult({
    ...oracleBody,
    certificateDigestSha256: computeM351CertificateDigest(oracleBody),
    candidateOutputValues: Array.from(output),
  });

  const workersExecuted = results.filter((r) => typeof r.workerIndex === "number").length;
  const reasons: string[] = [];
  if (!parityVerified) reasons.push("DISQUALIFIED_OUTPUT_PARITY_MISMATCH");
  if (conservationResidual !== 0) reasons.push("DISQUALIFIED_NONZERO_CONSERVATION_RESIDUAL");
  if (!ledger.ok) reasons.push("DISQUALIFIED_M328_LEDGER_REJECTED");
  if (oracle.verdict !== "VERIFIED_USEFUL_COMPUTATION") reasons.push("DISQUALIFIED_ORACLE_REJECTED");
  if (workersExecuted !== P) reasons.push("DISQUALIFIED_WORKER_EXECUTION_COUNT_MISMATCH");
  const verified = reasons.length === 0;
  const units = verified ? oracle.verifiedUsefulComputationUnits : 0;
  const verifiedValue = verified && cost.totalCostUnits > 0 ? units / cost.totalCostUnits : 0;
  const measuredValue = verified && measuredWallMs > 0 ? units / measuredWallMs : 0;

  return {
    strategyId: s.strategyId,
    profileId: profile.profileId,
    intakeWorkloadId: w.workloadId,
    workloadKind: kind,
    candidateRole: s.candidateRole,
    substrate: "CPU_LIVE",
    executionMode: "CPU_LIVE_WORKER_THREADS",
    workerCount: P,
    workersExecuted,
    poolMode: s.poolMode,
    chunkTileElements: s.chunkTileElements,
    barrierCadence: s.barrierCadence,
    constraintRationale: s.constraintRationale,
    referenceOutputDigestSha256: referenceDigest,
    outputDigestSha256,
    outputElementCount: output.length,
    parityVerified,
    oracleVerdict: oracle.verdict,
    oracleReasonCodes: [...oracle.reasonCodes],
    costBreakdown: { ...cost.costBreakdown },
    totalCostUnits: cost.totalCostUnits,
    conservationResidual,
    m328LedgerAccepted: ledger.ok,
    verified,
    verifiedUsefulComputationUnits: units,
    verifiedValue,
    disqualificationReasons: reasons,
    measuredWallMs,
    measuredValue,
    workerThreadIds: threadIds,
    barrierEventsObserved: results.reduce((acc, r) => acc + (typeof r.barrierEvents === "number" ? r.barrierEvents : 0), 0),
  };
}

// Identical to the M351 oracle input generator (not exported by M351), so workers receive the
// exact canonical input the independent reference kernel consumes.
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

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

export interface SelectableRun {
  readonly strategyId: string;
  readonly verified: boolean;
  readonly parityVerified: boolean;
  readonly conservationResidual: number;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedValue: number;
  readonly substrate?: string;
}

export interface VerifiedCpuLiveWinner {
  readonly selectedBy: typeof M355_SELECTED_BY;
  readonly simulationRankCanOverride: false;
  readonly winnerStrategyId: string | null;
  readonly winnerVerifiedValue: number;
  readonly verifiedRunCount: number;
  readonly disqualifiedStrategyIds: readonly string[];
  readonly tieBreak: "LEXICOGRAPHIC_STRATEGY_ID";
}

function isVerifiedRun(r: SelectableRun): boolean {
  return (
    r.verified === true &&
    r.parityVerified === true &&
    r.conservationResidual === 0 &&
    Number.isFinite(r.verifiedValue) &&
    r.verifiedValue > 0 &&
    Number.isFinite(r.verifiedUsefulComputationUnits) &&
    r.verifiedUsefulComputationUnits > 0 &&
    (r.substrate === undefined || r.substrate === "CPU_LIVE")
  );
}

/** Chooses the winner strictly by highest verified CPU_LIVE Value; unverified runs are never eligible. */
export function selectVerifiedCpuLiveWinner(runs: readonly SelectableRun[]): VerifiedCpuLiveWinner {
  const eligible = runs.filter(isVerifiedRun);
  let best: SelectableRun | null = null;
  for (const r of eligible) {
    if (
      best === null ||
      r.verifiedValue > best.verifiedValue ||
      (r.verifiedValue === best.verifiedValue && r.strategyId < best.strategyId)
    ) {
      best = r;
    }
  }
  return {
    selectedBy: M355_SELECTED_BY,
    simulationRankCanOverride: false,
    winnerStrategyId: best ? best.strategyId : null,
    winnerVerifiedValue: best ? best.verifiedValue : 0,
    verifiedRunCount: eligible.length,
    disqualifiedStrategyIds: runs.filter((r) => !isVerifiedRun(r)).map((r) => r.strategyId),
    tieBreak: "LEXICOGRAPHIC_STRATEGY_ID",
  };
}

// ---------------------------------------------------------------------------
// Fail-closed selection validator
// ---------------------------------------------------------------------------

export type M355SelectionRejectionCode =
  | "REJECTED_MALFORMED_SELECTION"
  | "REJECTED_NO_WINNER"
  | "REJECTED_UNKNOWN_WINNER"
  | "REJECTED_UNVERIFIED_WINNER"
  | "REJECTED_PARITY_MISMATCH"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_SIMULATION_RANK_OVERRIDE"
  | "REJECTED_SELECTION_RULE_MISMATCH"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_FABRICATED_ACCELERATOR_CLAIM"
  | "REJECTED_WINNER_NOT_MAX_VERIFIED_VALUE"
  | "REJECTED_NON_FINITE_OR_NEGATIVE_VALUE"
  | "REJECTED_UNVERIFIED_RUN_NONZERO_UNITS"
  | "REJECTED_FORGED_DIGEST"
  | "REJECTED_HONESTY_FLAG_MISMATCH";

export interface M355SelectionValidation {
  readonly ok: boolean;
  readonly rejectionCodes: readonly M355SelectionRejectionCode[];
}

const FABRICATED = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|ACCELERATOR|PHYSICAL_CHIP|SILICON_LIVE)/i;
const HEX64 = /^[0-9a-f]{64}$/;

export function computeSelectionDigest(selection: Record<string, unknown>): string {
  const { selectionDigestSha256: _omit, ...body } = selection;
  void _omit;
  return canonicalSha256(body);
}

function finiteNonNegative(v: unknown): boolean {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

export function validateCpuLiveStrategySelection(selection: unknown): M355SelectionValidation {
  const codes: M355SelectionRejectionCode[] = [];
  const add = (c: M355SelectionRejectionCode) => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(selection)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_SELECTION"] };
  const s = selection;
  if (s.selectionContract !== M355_SELECTION_CONTRACT) add("REJECTED_MALFORMED_SELECTION");
  if (s.simulationRankCanOverride !== false) add("REJECTED_SIMULATION_RANK_OVERRIDE");
  if (s.selectedBy !== M355_SELECTED_BY) add("REJECTED_SELECTION_RULE_MISMATCH");
  if (s.substrate !== "CPU_LIVE") {
    add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
    if (typeof s.substrate === "string" && FABRICATED.test(s.substrate)) add("REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  }
  for (const key of ["gpuLive", "tpuLive", "hbmLive", "rdmaLive"]) {
    if (s[key] !== undefined && s[key] !== false) add("REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  }
  if (s.canOverrideCpuGate !== undefined && s.canOverrideCpuGate !== false) add("REJECTED_SIMULATION_RANK_OVERRIDE");
  if (!Array.isArray(s.runs) || s.runs.length === 0) {
    add("REJECTED_MALFORMED_SELECTION");
    return { ok: false, rejectionCodes: codes };
  }
  const runs: Record<string, unknown>[] = [];
  for (const r of s.runs) {
    if (!isRecord(r)) {
      add("REJECTED_MALFORMED_SELECTION");
      continue;
    }
    runs.push(r);
    if (r.substrate !== "CPU_LIVE") {
      add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
      if (typeof r.substrate === "string" && FABRICATED.test(r.substrate)) add("REJECTED_FABRICATED_ACCELERATOR_CLAIM");
    }
    for (const key of ["verifiedValue", "verifiedUsefulComputationUnits", "totalCostUnits", "conservationResidual"]) {
      if (!finiteNonNegative(r[key])) add("REJECTED_NON_FINITE_OR_NEGATIVE_VALUE");
    }
    const runVerified = r.verified === true && r.parityVerified === true && r.conservationResidual === 0;
    if (!runVerified && r.verifiedUsefulComputationUnits !== 0) add("REJECTED_UNVERIFIED_RUN_NONZERO_UNITS");
    if (typeof r.outputDigestSha256 !== "string" || !HEX64.test(r.outputDigestSha256)) add("REJECTED_MALFORMED_SELECTION");
  }
  for (const key of ["winnerVerifiedValue"]) {
    if (!finiteNonNegative(s[key])) add("REJECTED_NON_FINITE_OR_NEGATIVE_VALUE");
  }

  const winnerId = s.winnerStrategyId;
  if (typeof winnerId !== "string" || winnerId.length === 0) {
    add("REJECTED_NO_WINNER");
  } else {
    const winner = runs.find((r) => r.strategyId === winnerId);
    if (!winner) {
      add("REJECTED_UNKNOWN_WINNER");
    } else {
      if (winner.verified !== true) add("REJECTED_UNVERIFIED_WINNER");
      if (winner.parityVerified !== true || winner.outputDigestSha256 !== winner.referenceOutputDigestSha256) {
        add("REJECTED_PARITY_MISMATCH");
      }
      if (winner.conservationResidual !== 0) add("REJECTED_NONZERO_CONSERVATION_RESIDUAL");
      if (winner.substrate !== "CPU_LIVE") add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
      const eligible = runs.filter(
        (r) =>
          r.verified === true &&
          r.parityVerified === true &&
          r.conservationResidual === 0 &&
          r.substrate === "CPU_LIVE" &&
          typeof r.verifiedValue === "number" &&
          Number.isFinite(r.verifiedValue),
      );
      let max = -Infinity;
      for (const r of eligible) if (typeof r.verifiedValue === "number" && r.verifiedValue > max) max = r.verifiedValue;
      if (typeof winner.verifiedValue !== "number" || !(winner.verifiedValue >= max)) {
        add("REJECTED_WINNER_NOT_MAX_VERIFIED_VALUE");
      }
      if (s.winnerVerifiedValue !== winner.verifiedValue) add("REJECTED_WINNER_NOT_MAX_VERIFIED_VALUE");
    }
  }

  const honesty = s.honesty;
  if (honesty !== undefined) {
    if (!isRecord(honesty)) add("REJECTED_HONESTY_FLAG_MISMATCH");
    else {
      for (const [k, v] of Object.entries(M355_HONESTY)) {
        if (honesty[k] !== v) add("REJECTED_HONESTY_FLAG_MISMATCH");
      }
    }
  }

  const digest = s.selectionDigestSha256;
  if (typeof digest !== "string" || !HEX64.test(digest) || digest !== computeSelectionDigest(s)) {
    add("REJECTED_FORGED_DIGEST");
  }
  return { ok: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Report + manifest
// ---------------------------------------------------------------------------

export interface M355SelectionRecord {
  readonly selectionContract: typeof M355_SELECTION_CONTRACT;
  readonly profileId: M355ProfileId;
  readonly intakeWorkloadId: string;
  readonly substrate: "CPU_LIVE";
  readonly selectedBy: typeof M355_SELECTED_BY;
  readonly simulationRankCanOverride: false;
  readonly canOverrideCpuGate: false;
  readonly winnerStrategyId: string | null;
  readonly winnerVerifiedValue: number;
  readonly verifiedRunCount: number;
  readonly candidateCount: number;
  readonly runs: readonly Record<string, unknown>[];
  readonly honesty: M355HonestyBlock;
  readonly selectionDigestSha256: string;
}

export interface M355ProfileResult {
  readonly profileId: M355ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly runs: readonly M355CandidateRun[];
  readonly selection: M355SelectionRecord;
  readonly selectionValidation: M355SelectionValidation;
  readonly liveWinnerStrategyId: string | null;
  readonly liveWinnerMeasuredValue: number;
}

export interface M355CpuLiveStrategyRunnerReport {
  readonly contract: typeof M355_CONTRACT;
  readonly milestone: typeof M355_MILESTONE;
  readonly prPosition: typeof M355_PR_POSITION;
  readonly profiles: readonly M355ProfileResult[];
  readonly liveRunCount: number;
  readonly parityVerifiedCount: number;
  readonly conservationZeroCount: number;
  readonly verifiedRunCount: number;
  readonly manifest: M355Manifest;
  readonly m355CpuLiveStrategyRunnerManifestSha256: string;
  readonly honesty: M355HonestyBlock;
  readonly honestyFooter: typeof M355_HONESTY_FOOTER;
}

function structuralRun(r: M355CandidateRun): Record<string, unknown> {
  return {
    strategyId: r.strategyId,
    profileId: r.profileId,
    intakeWorkloadId: r.intakeWorkloadId,
    workloadKind: r.workloadKind,
    candidateRole: r.candidateRole,
    substrate: r.substrate,
    executionMode: r.executionMode,
    workerCount: r.workerCount,
    workersExecuted: r.workersExecuted,
    poolMode: r.poolMode,
    chunkTileElements: r.chunkTileElements,
    barrierCadence: r.barrierCadence,
    referenceOutputDigestSha256: r.referenceOutputDigestSha256,
    outputDigestSha256: r.outputDigestSha256,
    outputElementCount: r.outputElementCount,
    parityVerified: r.parityVerified,
    oracleVerdict: r.oracleVerdict,
    costBreakdown: r.costBreakdown,
    totalCostUnits: r.totalCostUnits,
    conservationResidual: r.conservationResidual,
    m328LedgerAccepted: r.m328LedgerAccepted,
    verified: r.verified,
    verifiedUsefulComputationUnits: r.verifiedUsefulComputationUnits,
    verifiedValue: r.verifiedValue,
    disqualificationReasons: r.disqualificationReasons,
  };
}

export async function runM355Profile(profile: M355Profile): Promise<M355ProfileResult> {
  const queue = M355_CANDIDATE_QUEUES[profile.profileId];
  const warmPool = await createWarmPool(4);
  const runs: M355CandidateRun[] = [];
  try {
    for (const s of queue) runs.push(await executeCandidate(profile, s, warmPool));
  } finally {
    await destroyPool(warmPool);
  }
  const winner = selectVerifiedCpuLiveWinner(runs);
  const body = {
    selectionContract: M355_SELECTION_CONTRACT,
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    substrate: "CPU_LIVE" as const,
    selectedBy: M355_SELECTED_BY,
    simulationRankCanOverride: false as const,
    canOverrideCpuGate: false as const,
    winnerStrategyId: winner.winnerStrategyId,
    winnerVerifiedValue: winner.winnerVerifiedValue,
    verifiedRunCount: winner.verifiedRunCount,
    candidateCount: runs.length,
    runs: runs.map(structuralRun),
    honesty: M355_HONESTY,
  };
  const selection: M355SelectionRecord = { ...body, selectionDigestSha256: canonicalSha256(body) };

  let liveWinner: M355CandidateRun | null = null;
  for (const r of runs) {
    if (!r.verified) continue;
    if (liveWinner === null || r.measuredValue > liveWinner.measuredValue) liveWinner = r;
  }
  return {
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    workloadKind: profile.workloadKind,
    runs,
    selection,
    selectionValidation: validateCpuLiveStrategySelection(selection),
    liveWinnerStrategyId: liveWinner ? liveWinner.strategyId : null,
    liveWinnerMeasuredValue: liveWinner ? liveWinner.measuredValue : 0,
  };
}

export interface M355Manifest {
  readonly contract: typeof M355_CONTRACT;
  readonly milestone: typeof M355_MILESTONE;
  readonly prPosition: typeof M355_PR_POSITION;
  readonly sequence: typeof M355_SEQUENCE;
  readonly loopStage: typeof M355_LOOP_STAGE;
  readonly upstreamStages: typeof M355_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: typeof M355_VALUE_DEFINITION;
  readonly costUnit: typeof M355_COST_UNIT;
  readonly selectionRule: typeof M355_SELECTED_BY;
  readonly workerCounts: readonly number[];
  readonly profileSelections: readonly M355SelectionRecord[];
  readonly profileCount: number;
  readonly candidateRunCount: number;
  readonly allParityVerified: boolean;
  readonly allConservationResidualsZero: boolean;
  readonly allRunsVerified: boolean;
  readonly allSelectionsValid: boolean;
  readonly honesty: M355HonestyBlock;
  readonly honestyFooter: typeof M355_HONESTY_FOOTER;
  readonly m355CpuLiveStrategyRunnerManifestSha256: string;
}

export async function runM355CpuLiveStrategyRunner(): Promise<M355CpuLiveStrategyRunnerReport> {
  const profiles: M355ProfileResult[] = [];
  for (const p of M355_PROFILES) profiles.push(await runM355Profile(p));
  const allRuns = profiles.flatMap((p) => [...p.runs]);
  const body = {
    contract: M355_CONTRACT,
    milestone: M355_MILESTONE,
    prPosition: M355_PR_POSITION,
    sequence: M355_SEQUENCE,
    loopStage: M355_LOOP_STAGE,
    upstreamStages: M355_UPSTREAM_STAGES,
    newFiles: M355_NEW_FILES,
    formula: M355_VALUE_DEFINITION,
    costUnit: M355_COST_UNIT,
    selectionRule: M355_SELECTED_BY,
    workerCounts: M355_WORKER_COUNTS,
    profileSelections: profiles.map((p) => p.selection),
    profileCount: profiles.length,
    candidateRunCount: allRuns.length,
    allParityVerified: allRuns.every((r) => r.parityVerified),
    allConservationResidualsZero: allRuns.every((r) => r.conservationResidual === 0),
    allRunsVerified: allRuns.every((r) => r.verified),
    allSelectionsValid: profiles.every((p) => p.selectionValidation.ok),
    honesty: M355_HONESTY,
    honestyFooter: M355_HONESTY_FOOTER,
  };
  const digest = canonicalSha256(body);
  return {
    contract: M355_CONTRACT,
    milestone: M355_MILESTONE,
    prPosition: M355_PR_POSITION,
    profiles,
    liveRunCount: allRuns.length,
    parityVerifiedCount: allRuns.filter((r) => r.parityVerified).length,
    conservationZeroCount: allRuns.filter((r) => r.conservationResidual === 0).length,
    verifiedRunCount: allRuns.filter((r) => r.verified).length,
    manifest: { ...body, m355CpuLiveStrategyRunnerManifestSha256: digest },
    m355CpuLiveStrategyRunnerManifestSha256: digest,
    honesty: M355_HONESTY,
    honestyFooter: M355_HONESTY_FOOTER,
  };
}
