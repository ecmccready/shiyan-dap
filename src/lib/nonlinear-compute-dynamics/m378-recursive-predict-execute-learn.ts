/**
 * M378: Recursive Predict -> Execute -> Measure -> Learn closed-loop engine (E_0 -> E_5).
 *
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine, Pass 3, PR 11 of 20
 * (M368-M387). Purely additive and self-contained against origin/main.
 *
 *   Predict  : integrate dX/dt = F(X, U) + K(X) for the candidate control U (SIMULATION_ONLY).
 *   Execute  : run the candidate schedule on CPU_LIVE Node worker_threads (real Atomics barriers).
 *   Measure  : deterministic model-unit 5-term cost, exact SHA-256 parity, residual vs prediction.
 *   Learn    : Gauss-Newton update of the nonlinear coupling K(X) from measured residuals.
 *
 * Promotion requires exact parity AND a strictly higher verified Value on CPU_LIVE; every other
 * proposal is rolled back fail-closed and leaves the incumbent epoch unchanged. The frontier is
 * open-ended: noExternalCeilingAssumed = true.
 *
 * Honesty: CPU_LIVE is the sole live substrate. The dynamics model, its predictions and the
 * Schwarzschild-inspired quadratic coupling are SIMULATION_ONLY evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). No GPU/TPU execution, no hardware measurement, no customer savings.
 */
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import {
  BENCHMARK_CLASS_IDS,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
} from "../production-execution/blackwell-reference-suite";

export const M378_CONTRACT = "aethel.nonlinear-compute-dynamics.m378-recursive-predict-execute-learn/1" as const;
export const M378_MILESTONE = "M378" as const;
export const M378_PR_POSITION = "PR 11 of 20" as const;
export const M378_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M378_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M378_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m378-recursive-predict-execute-learn.ts",
  "scripts/check-m378-recursive-predict-execute-learn.ts",
]);
export const M378_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export interface DynamicsHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M378_HONESTY: DynamicsHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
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

export function round9(v: number): number {
  const r = Math.round(v * 1e9) / 1e9;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Five-scale state X = [C, M, B, L, P] and control U
// ---------------------------------------------------------------------------

export type StateComponentId = "C" | "M" | "B" | "L" | "P";
export const STATE_COMPONENTS: readonly StateComponentId[] = Object.freeze(["C", "M", "B", "L", "P"]);
export const STATE_COMPONENT_MEANING: Readonly<Record<StateComponentId, string>> = Object.freeze({
  C: "Compute pressure (kernel arithmetic work per CPU_LIVE worker)",
  M: "Memory pressure (tile and stride data movement plus memory contention)",
  B: "Interconnect / IPC bandwidth pressure (worker message transport)",
  L: "Coordination latency pressure (barrier rounds across CPU_LIVE workers)",
  P: "Autonomous optimization / overhead pressure (pool spawn and scheduling overhead)",
});
export const FIVE_SCALES: readonly string[] = Object.freeze([
  "WORKLOAD",
  "KERNEL",
  "VIRTUAL_GPU_SIMULATION_ONLY",
  "INTERCONNECT",
  "AUTONOMOUS_OPTIMIZATION",
]);

export type StateVector = readonly [number, number, number, number, number];
export type CouplingMatrix = readonly (readonly number[])[];

export interface ControlU {
  readonly workerCount: number;
  readonly tileElements: number;
  readonly poolMode: "cold_spawn" | "warm_pool";
  readonly barrierCadence: "per_tile" | "coalesced_4x";
  readonly overlapMode: "serial_wait" | "pipelined_ipc_overlap";
}

export const M378_PROBLEM_ELEMENTS = 65536 as const;
export const M378_SWEEPS = 8 as const;
export const M378_SEED = "m378-nonlinear-dynamics-stencil-0x5eed0378" as const;
export const M378_VERIFIED_USEFUL_UNITS = M378_PROBLEM_ELEMENTS * M378_SWEEPS;

export const M378_CONTROL_BOUNDS = Object.freeze({
  workerCountMin: 1,
  workerCountMax: 8,
  tileElementsMin: 64,
  tileElementsMax: 8192,
  poolModes: Object.freeze(["cold_spawn", "warm_pool"]),
  barrierCadences: Object.freeze(["per_tile", "coalesced_4x"]),
  overlapModes: Object.freeze(["serial_wait", "pipelined_ipc_overlap"]),
});

export function controlId(u: ControlU): string {
  return (
    "u:w" + u.workerCount + ":" + u.poolMode + ":tile" + u.tileElements + ":" + u.barrierCadence + ":" + u.overlapMode
  );
}

export function controlWithinBounds(u: ControlU): boolean {
  const b = M378_CONTROL_BOUNDS;
  return (
    Number.isInteger(u.workerCount) &&
    u.workerCount >= b.workerCountMin &&
    u.workerCount <= b.workerCountMax &&
    Number.isInteger(u.tileElements) &&
    u.tileElements >= b.tileElementsMin &&
    u.tileElements <= b.tileElementsMax &&
    (b.poolModes as readonly string[]).includes(u.poolMode) &&
    (b.barrierCadences as readonly string[]).includes(u.barrierCadence) &&
    (b.overlapModes as readonly string[]).includes(u.overlapMode)
  );
}

/**
 * Deterministic 5-term model-unit cost of a control U. The same accounting rules are applied to
 * the operation counters reported by the CPU_LIVE workers (see executeCpuLiveSchedule).
 */
export interface FiveTermUnits {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly total: number;
}

export interface ExecutionCounters {
  readonly computeOps: number;
  readonly tileVisits: number;
  readonly barrierEvents: number;
}

export function costFromCounters(u: ControlU, c: ExecutionCounters): FiveTermUnits {
  const P = u.workerCount;
  const compute = Math.ceil(c.computeOps / P) + (P - 1) * 64;
  const memory =
    Math.ceil((M378_PROBLEM_ELEMENTS * M378_SWEEPS) / 8) * 2 +
    c.tileVisits * 3 +
    (u.tileElements < 512 ? 600 : 0) +
    (P - 1) * (P - 1) * 9000;
  const network = (P - 1) * M378_SWEEPS * (u.overlapMode === "pipelined_ipc_overlap" ? 20 : 60) + (P - 1) * (P - 1) * 1500;
  const coordination = c.barrierEvents * 6 + (P - 1) * (P - 1) * (P - 1) * 2500;
  const overhead = (u.poolMode === "warm_pool" ? 30 : 300) * P + (u.overlapMode === "pipelined_ipc_overlap" ? 16 : 48);
  return { compute, memory, network, coordination, overhead, total: compute + memory + network + coordination + overhead };
}

/** Structural prediction of the counters for control U (used by the SIMULATION_ONLY predictor). */
export function structuralCounters(u: ControlU): ExecutionCounters {
  const P = u.workerCount;
  const perWorker = Math.ceil(M378_PROBLEM_ELEMENTS / P);
  const tilesPerWorker = Math.ceil(perWorker / u.tileElements);
  const coal = u.barrierCadence === "coalesced_4x" ? 4 : 1;
  return {
    computeOps: M378_PROBLEM_ELEMENTS * M378_SWEEPS * 6,
    tileVisits: tilesPerWorker * M378_SWEEPS * P,
    barrierEvents: P > 1 ? M378_SWEEPS * Math.ceil(tilesPerWorker / coal) * P : 0,
  };
}

export function structuralCost(u: ControlU): FiveTermUnits {
  return costFromCounters(u, structuralCounters(u));
}

export const M378_BASELINE_CONTROL: ControlU = Object.freeze({
  workerCount: 1,
  tileElements: 256,
  poolMode: "cold_spawn" as const,
  barrierCadence: "per_tile" as const,
  overlapMode: "serial_wait" as const,
});

export const M378_STATE_SCALE = structuralCost(M378_BASELINE_CONTROL).total;

export function unitsToState(c: FiveTermUnits): StateVector {
  const s = M378_STATE_SCALE;
  return [c.compute / s, c.memory / s, c.network / s, c.coordination / s, c.overhead / s];
}

// ---------------------------------------------------------------------------
// Nonlinear dynamics dX/dt = F(X, U) + K(X)
// ---------------------------------------------------------------------------

export const M378_INITIAL_COUPLING: CouplingMatrix = Object.freeze([
  Object.freeze([0, 0.02, 0, 0.03, 0]),
  Object.freeze([0, 0.02, 0.01, 0, 0]),
  Object.freeze([0, 0.01, 0.03, 0.02, 0.01]),
  Object.freeze([0.01, 0, 0.03, 0.02, 0.03]),
  Object.freeze([0, 0, 0, 0.01, 0.01]),
]);

export const M378_DYNAMICS = Object.freeze({
  equation: "dX/dt = F(X, U) + K(X)",
  drift: "F_i(X, U) = lambda * (T_i(U) - X_i)",
  coupling: "K_i(X) = sum_j kappa_ij * X_i * X_j (Schwarzschild-inspired quadratic/bilinear coupling, mathematical inspiration only)",
  inspiration:
    "The Schwarzschild light-ray orbit equation d^2u/dphi^2 + u = 3*M*u^2 contributes only the idea of a quadratic nonlinear term; no physical relativity claim is made.",
  integrator: "CLASSICAL_RK4_FIXED_STEP",
  horizon: 6,
  steps: 240,
  lambda: 1.2,
  mode: "SIMULATION_ONLY" as const,
});

function couplingTerm(x: readonly number[], K: CouplingMatrix): number[] {
  return x.map((xi, i) => {
    let s = 0;
    for (let j = 0; j < 5; j++) s += K[i][j] * xi * x[j];
    return s;
  });
}

export function derivative(x: readonly number[], target: readonly number[], K: CouplingMatrix): number[] {
  const k = couplingTerm(x, K);
  return x.map((xi, i) => M378_DYNAMICS.lambda * (target[i] - xi) + k[i]);
}

export interface TrajectoryPrediction {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly controlId: string;
  readonly targetState: StateVector;
  readonly terminalState: StateVector;
  readonly samples: readonly StateVector[];
  readonly maxAbsState: number;
  readonly finite: boolean;
}

export function predictTrajectory(x0: StateVector, u: ControlU, K: CouplingMatrix): TrajectoryPrediction {
  const target = unitsToState(structuralCost(u));
  const steps = M378_DYNAMICS.steps;
  const h = M378_DYNAMICS.horizon / steps;
  let x: number[] = [...x0];
  let maxAbs = 0;
  const samples: StateVector[] = [];
  const stride = steps / 6;
  for (let s = 0; s < steps; s++) {
    const k1 = derivative(x, target, K);
    const k2 = derivative(x.map((v, i) => v + (h / 2) * k1[i]), target, K);
    const k3 = derivative(x.map((v, i) => v + (h / 2) * k2[i]), target, K);
    const k4 = derivative(x.map((v, i) => v + h * k3[i]), target, K);
    x = x.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    for (const v of x) maxAbs = Math.max(maxAbs, Math.abs(v));
    if ((s + 1) % stride === 0) samples.push([x[0], x[1], x[2], x[3], x[4]].map(round9) as unknown as StateVector);
  }
  const terminal: StateVector = [round9(x[0]), round9(x[1]), round9(x[2]), round9(x[3]), round9(x[4])];
  return {
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    controlId: controlId(u),
    targetState: target.map(round9) as unknown as StateVector,
    terminalState: terminal,
    samples,
    maxAbsState: round9(maxAbs),
    finite: x.every((v) => Number.isFinite(v)),
  };
}

export function stateNorm(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < 5; i++) s += (a[i] - b[i]) * (a[i] - b[i]);
  return Math.sqrt(s);
}

export function predictedValue(terminal: StateVector): number {
  const total = terminal.reduce((a, b) => a + b, 0) * M378_STATE_SCALE;
  return total > 0 ? M378_VERIFIED_USEFUL_UNITS / total : 0;
}

// ---------------------------------------------------------------------------
// CPU_LIVE execution (real Node worker_threads, real Atomics barriers)
// ---------------------------------------------------------------------------

export const M378_INLINE_WORKER_SCRIPT = `
"use strict";
const { parentPort } = require("node:worker_threads");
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
      if (Date.now() > deadline) throw new Error("M378 barrier timeout");
    }
  }
}
parentPort.postMessage({ kind: "ready" });
parentPort.on("message", (t) => {
  if (!t || t.kind !== "run") return;
  const n = t.n;
  let src = new Uint32Array(t.a);
  let dst = new Uint32Array(t.b);
  const barrier = t.barrier ? new Int32Array(t.barrier) : null;
  let computeOps = 0;
  let tileVisits = 0;
  let barrierEvents = 0;
  for (let sweep = 0; sweep < t.sweeps; sweep++) {
    let group = 0;
    let lastEnd = t.start;
    for (let b = t.start; b < t.end; b += t.tile) {
      const e = Math.min(t.end, b + t.tile);
      tileVisits++;
      for (let i = b; i < e; i++) {
        const left = src[i === 0 ? n - 1 : i - 1] >>> 0;
        const right = src[i + 1 === n ? 0 : i + 1] >>> 0;
        let z = (Math.imul((src[i] >>> 0) ^ left, 0x7feb352d) + right + sweep) >>> 0;
        z = Math.imul(z ^ (z >>> 16), 0x846ca68b) >>> 0;
        dst[i] = (z ^ (z >>> 15)) >>> 0;
        computeOps += 6;
      }
      group++;
      lastEnd = e;
      if (barrier && t.P > 1 && group >= t.coal && e < t.end) {
        barrierArrive(barrier, t.P);
        barrierEvents++;
        group = 0;
      }
    }
    if (barrier && t.P > 1) {
      barrierArrive(barrier, t.P);
      barrierEvents++;
    }
    void lastEnd;
    const tmp = src; src = dst; dst = tmp;
  }
  parentPort.postMessage({ kind: "done", computeOps, tileVisits, barrierEvents, start: t.start, end: t.end, threadId: t.slot });
});
`;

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
export function generateInput(n: number, seedText: string): Uint32Array {
  const out = new Uint32Array(n);
  let s = fnv1a32("m378-input|" + seedText);
  for (let i = 0; i < n; i++) {
    s = (s + 0x9e3779b9) >>> 0;
    out[i] = splitmix32(s ^ Math.imul(i + 1, 0x85ebca6b));
  }
  return out;
}

function referenceStencil(input: Uint32Array, sweeps: number): Uint32Array {
  const n = input.length;
  let src = new Uint32Array(input);
  let dst = new Uint32Array(n);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let i = 0; i < n; i++) {
      const left = src[i === 0 ? n - 1 : i - 1] >>> 0;
      const right = src[i + 1 === n ? 0 : i + 1] >>> 0;
      let z = (Math.imul((src[i] >>> 0) ^ left, 0x7feb352d) + right + sweep) >>> 0;
      z = Math.imul(z ^ (z >>> 16), 0x846ca68b) >>> 0;
      dst[i] = (z ^ (z >>> 15)) >>> 0;
    }
    const tmp = src; src = dst; dst = tmp;
  }
  return src;
}

function digestBytes(arr: Uint32Array): string {
  return createHash("sha256").update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength)).digest("hex");
}

interface PooledWorker {
  worker: Worker;
  ready: Promise<void>;
}

function spawnWorker(): PooledWorker {
  const worker = new Worker(M378_INLINE_WORKER_SCRIPT, { eval: true });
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

function nextDone(worker: Worker): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const onMsg = (m: unknown) => {
      if (isRecord(m) && m.kind === "done") {
        worker.off("message", onMsg);
        resolve(m);
      }
    };
    worker.on("message", onMsg);
    worker.once("error", (e: Error) => reject(e));
  });
}

export interface CpuLiveExecution {
  readonly substrate: "CPU_LIVE";
  readonly executionEngine: "NODE_WORKER_THREADS";
  readonly controlId: string;
  readonly workersExecuted: number;
  readonly counters: ExecutionCounters;
  readonly costUnits: FiveTermUnits;
  readonly conservationResidual: number;
  readonly referenceOutputSha256: string;
  readonly outputSha256: string;
  readonly parityVerified: boolean;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedValue: number;
  readonly measuredState: StateVector;
  readonly outputTamperedAfterRun: boolean;
  readonly claimedSubstrate: string;
  readonly threadIds: readonly number[];
}

export class CpuLiveExecutor {
  private warm: PooledWorker[] = [];
  private readonly input = generateInput(M378_PROBLEM_ELEMENTS, M378_SEED);
  readonly referenceOutputSha256: string;

  constructor() {
    this.referenceOutputSha256 = digestBytes(referenceStencil(this.input, M378_SWEEPS));
  }

  async execute(
    u: ControlU,
    opts: { tamperOutput?: boolean; claimedSubstrate?: string } = {},
  ): Promise<CpuLiveExecution> {
    const P = u.workerCount;
    let pool: PooledWorker[];
    const warm = u.poolMode === "warm_pool";
    if (warm) {
      while (this.warm.length < P) this.warm.push(spawnWorker());
      pool = this.warm.slice(0, P);
    } else {
      pool = Array.from({ length: P }, () => spawnWorker());
    }
    await Promise.all(pool.map((w) => w.ready));
    const bytes = M378_PROBLEM_ELEMENTS * 4;
    const a = new SharedArrayBuffer(bytes);
    const b = new SharedArrayBuffer(bytes);
    new Uint32Array(a).set(this.input);
    const barrier = P > 1 ? new SharedArrayBuffer(8) : null;
    const per = Math.ceil(M378_PROBLEM_ELEMENTS / P);
    const pending = pool.map((w) => nextDone(w.worker));
    pool.forEach((w, slot) => {
      const start = Math.min(M378_PROBLEM_ELEMENTS, slot * per);
      const end = Math.min(M378_PROBLEM_ELEMENTS, start + per);
      w.worker.postMessage({
        kind: "run",
        n: M378_PROBLEM_ELEMENTS,
        a,
        b,
        barrier,
        P,
        start,
        end,
        tile: u.tileElements,
        sweeps: M378_SWEEPS,
        coal: u.barrierCadence === "coalesced_4x" ? 4 : 1,
        slot,
      });
    });
    const results = await Promise.all(pending);
    if (!warm) await Promise.all(pool.map((w) => w.worker.terminate()));
    const counters: ExecutionCounters = {
      computeOps: results.reduce((s, r) => s + Number(r.computeOps), 0),
      tileVisits: results.reduce((s, r) => s + Number(r.tileVisits), 0),
      barrierEvents: results.reduce((s, r) => s + Number(r.barrierEvents), 0),
    };
    const finalBuf = M378_SWEEPS % 2 === 1 ? b : a;
    const output = new Uint32Array(finalBuf.slice(0));
    if (opts.tamperOutput) output[0] = (output[0] + 1) >>> 0;
    const outputSha256 = digestBytes(output);
    const parityVerified = outputSha256 === this.referenceOutputSha256;
    const costUnits = costFromCounters(u, counters);
    const sum = costUnits.compute + costUnits.memory + costUnits.network + costUnits.coordination + costUnits.overhead;
    const useful = parityVerified ? M378_VERIFIED_USEFUL_UNITS : 0;
    return {
      substrate: "CPU_LIVE",
      executionEngine: "NODE_WORKER_THREADS",
      controlId: controlId(u),
      workersExecuted: results.length,
      counters,
      costUnits,
      conservationResidual: costUnits.total - sum,
      referenceOutputSha256: this.referenceOutputSha256,
      outputSha256,
      parityVerified,
      verifiedUsefulComputationUnits: useful,
      verifiedValue: costUnits.total > 0 ? useful / costUnits.total : 0,
      measuredState: unitsToState(costUnits).map(round9) as unknown as StateVector,
      outputTamperedAfterRun: opts.tamperOutput === true,
      claimedSubstrate: opts.claimedSubstrate ?? "CPU_LIVE",
      threadIds: results.map((r) => Number(r.threadId)).sort((x, y) => x - y),
    };
  }

  async close(): Promise<void> {
    await Promise.all(this.warm.map((w) => w.worker.terminate()));
    this.warm = [];
  }
}

// ---------------------------------------------------------------------------
// Learn: Gauss-Newton update of K(X) from measured residuals
// ---------------------------------------------------------------------------

export interface LearnResult {
  readonly coupling: CouplingMatrix;
  readonly residualNormBefore: number;
  readonly residualNormAfter: number;
  readonly accepted: boolean;
  readonly iterations: number;
}

function cloneK(K: CouplingMatrix): number[][] {
  return K.map((row) => [...row]);
}

function freeEntries(K: CouplingMatrix): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (K[i][j] !== 0 || M378_INITIAL_COUPLING[i][j] !== 0) out.push([i, j]);
  return out;
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    if (Math.abs(M[col][col]) < 1e-18) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-18 ? 0 : row[n] / row[i]));
}

export interface CalibrationSample {
  readonly x0: StateVector;
  readonly control: ControlU;
  readonly measuredState: StateVector;
}

export function calibrationResidualNorm(samples: readonly CalibrationSample[], K: CouplingMatrix): number {
  let s = 0;
  for (const smp of samples) {
    const p = predictTrajectory(smp.x0, smp.control, K).terminalState;
    for (let i = 0; i < 5; i++) s += (p[i] - smp.measuredState[i]) ** 2;
  }
  return Math.sqrt(s / Math.max(1, samples.length));
}

/** Damped Gauss-Newton on the free coupling entries; accepted only if the calibration residual decreases. */
export function learnCoupling(samples: readonly CalibrationSample[], K: CouplingMatrix, iterations = 3): LearnResult {
  const before = calibrationResidualNorm(samples, K);
  let current = cloneK(K);
  const entries = freeEntries(K);
  const eps = 1e-4;
  const damping = 1e-6;
  const residuals = (KK: number[][]): number[] => {
    const r: number[] = [];
    for (const smp of samples) {
      const p = predictTrajectory(smp.x0, smp.control, KK).terminalState;
      for (let i = 0; i < 5; i++) r.push(p[i] - smp.measuredState[i]);
    }
    return r;
  };
  let done = 0;
  for (let it = 0; it < iterations; it++) {
    const r0 = residuals(current);
    const J: number[][] = entries.map(([i, j]) => {
      const Kp = cloneK(current);
      Kp[i][j] += eps;
      const rp = residuals(Kp);
      return rp.map((v, idx) => (v - r0[idx]) / eps);
    });
    const m = entries.length;
    const A: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    const g: number[] = new Array<number>(m).fill(0);
    for (let a = 0; a < m; a++) {
      for (let b = 0; b < m; b++) {
        let s = 0;
        for (let k = 0; k < r0.length; k++) s += J[a][k] * J[b][k];
        A[a][b] = s + (a === b ? damping : 0);
      }
      let s = 0;
      for (let k = 0; k < r0.length; k++) s += J[a][k] * r0[k];
      g[a] = -s;
    }
    const delta = solveLinear(A, g);
    const next = cloneK(current);
    entries.forEach(([i, j], idx) => {
      next[i][j] = Math.max(-1, Math.min(1, next[i][j] + delta[idx]));
    });
    done++;
    if (calibrationResidualNorm(samples, next) < calibrationResidualNorm(samples, current)) current = next;
    else break;
  }
  const after = calibrationResidualNorm(samples, current);
  const accepted = after < before;
  return {
    coupling: (accepted ? current : cloneK(K)).map((row) => row.map(round9)),
    residualNormBefore: round9(before),
    residualNormAfter: round9(accepted ? after : before),
    accepted,
    iterations: done,
  };
}

// ---------------------------------------------------------------------------
// Recursive loop E_0 -> E_5
// ---------------------------------------------------------------------------

export interface ProposalSpec {
  readonly proposalId: string;
  readonly mutation: string;
  readonly control: ControlU;
  readonly tamperOutput: boolean;
  readonly claimedSubstrate: string;
}

const U0 = M378_BASELINE_CONTROL;
const U1: ControlU = { ...U0, poolMode: "warm_pool" };
const U2: ControlU = { ...U1, tileElements: 4096 };
const U3: ControlU = { ...U2, workerCount: 2 };
const U4: ControlU = { ...U3, workerCount: 4 };
const U5: ControlU = { ...U4, barrierCadence: "coalesced_4x", overlapMode: "pipelined_ipc_overlap" };

function prop(proposalId: string, mutation: string, control: ControlU, extra?: { tamperOutput?: boolean; claimedSubstrate?: string }): ProposalSpec {
  return Object.freeze({
    proposalId,
    mutation,
    control: Object.freeze({ ...control }),
    tamperOutput: extra?.tamperOutput ?? false,
    claimedSubstrate: extra?.claimedSubstrate ?? "CPU_LIVE",
  });
}

export const M378_PROPOSAL_SCHEDULE: readonly ProposalSpec[] = Object.freeze([
  prop("Q00", "BASELINE_SINGLE_WORKER_COLD_TILE256_PER_TILE_SERIAL", U0),
  prop("Q01", "poolMode: cold_spawn -> warm_pool", U1),
  prop("Q02", "poolMode: warm_pool -> cold_spawn (regressive revert)", { ...U1, poolMode: "cold_spawn" }),
  prop("Q03", "tileElements: 256 -> 4096", U2),
  prop("Q04", "tileElements: 4096 -> 64 (regressive over-tiling)", { ...U2, tileElements: 64 }),
  prop("Q05", "workerCount: 1 -> 2", U3),
  prop("Q06", "workerCount: 2 -> 4 (output tampered after live run)", U4, { tamperOutput: true }),
  prop("Q07", "workerCount: 2 -> 4", U4),
  prop("Q08", "workerCount: 4 -> 8 (regressive over-partitioning past the contention cliff)", { ...U4, workerCount: 8 }),
  prop("Q09", "barrierCadence: per_tile -> coalesced_4x; overlapMode: serial_wait -> pipelined_ipc_overlap", U5),
  prop("Q10", "pipelined_ipc_overlap claimed on GPU_LIVE", U5, { claimedSubstrate: "GPU_LIVE" }),
]);

export const M378_EXPECTED_EPOCH_CONTROLS: readonly ControlU[] = Object.freeze([U0, U1, U2, U3, U4, U5].map((u) => Object.freeze({ ...u })));

export type ProposalDecision =
  | "BASELINE_ACCEPTED_E0"
  | "PROMOTED_VERIFIED_IMPROVEMENT"
  | "ROLLED_BACK_NO_STRICT_IMPROVEMENT"
  | "ROLLED_BACK_PARITY_FAILED"
  | "ROLLED_BACK_UNSUPPORTED_CLAIMED_SUBSTRATE"
  | "ROLLED_BACK_CONTROL_OUT_OF_BOUNDS";

export interface EpochRecord {
  readonly epochId: string;
  readonly controlId: string;
  readonly control: ControlU;
  readonly verifiedValue: number;
  readonly measuredState: StateVector;
  readonly couplingSha256: string;
}

export interface ProposalRecord {
  readonly proposalId: string;
  readonly mutation: string;
  readonly controlId: string;
  readonly incumbentEpochBefore: string;
  readonly prediction: {
    readonly mode: "SIMULATION_ONLY";
    readonly terminalState: StateVector;
    readonly predictedValue: number;
    readonly couplingSha256: string;
  };
  readonly execution: {
    readonly substrate: "CPU_LIVE";
    readonly executionEngine: "NODE_WORKER_THREADS";
    readonly workersExecuted: number;
    readonly counters: ExecutionCounters;
    readonly costUnits: FiveTermUnits;
    readonly conservationResidual: number;
    readonly parityVerified: boolean;
    readonly outputSha256: string;
    readonly referenceOutputSha256: string;
    readonly outputTamperedAfterRun: boolean;
    readonly claimedSubstrate: string;
    readonly verifiedValue: number;
  };
  readonly measuredState: StateVector;
  readonly predictionResidual: StateVector;
  readonly predictionResidualNorm: number;
  readonly incumbentVerifiedValue: number;
  readonly decision: ProposalDecision;
  readonly promotedEpochId: string | null;
  readonly incumbentEpochAfter: string;
  readonly learn: {
    readonly attempted: boolean;
    readonly accepted: boolean;
    readonly residualNormBefore: number | null;
    readonly residualNormAfter: number | null;
    readonly couplingSha256After: string;
  };
}

export interface RecursiveLoopTrace {
  readonly contract: typeof M378_CONTRACT;
  readonly milestone: typeof M378_MILESTONE;
  readonly loop: "PREDICT_EXECUTE_MEASURE_LEARN";
  readonly referenceOutputSha256: string;
  readonly proposals: readonly ProposalRecord[];
  readonly epochs: readonly EpochRecord[];
  readonly epochCount: number;
  readonly promotionCount: number;
  readonly rollbackCount: number;
  readonly rollbackNoImprovementCount: number;
  readonly rollbackParityCount: number;
  readonly rollbackUnsupportedSubstrateCount: number;
  readonly allRollbacksLeftIncumbentUnchanged: boolean;
  readonly strictlyMonotoneEpochValue: boolean;
  readonly allPromotedParityVerified: boolean;
  readonly allConservationResidualsZero: boolean;
  readonly baselineVerifiedValue: number;
  readonly frontierEpochId: string;
  readonly frontierControlId: string;
  readonly frontierVerifiedValue: number;
  readonly frontierGainVsE0: number;
  readonly initialCoupling: CouplingMatrix;
  readonly finalCoupling: CouplingMatrix;
  readonly couplingUpdatesAccepted: number;
  readonly calibrationResidualInitial: number;
  readonly calibrationResidualFinal: number;
  readonly calibrationImproved: boolean;
  readonly noExternalCeilingAssumed: true;
  readonly openEndedFrontier: true;
  readonly unexploredControlNeighborhoods: readonly string[];
  readonly blackwellReferenceAnchor: BlackwellReferenceAnchor;
  readonly honesty: DynamicsHonestyBoundary;
  readonly traceSha256: string;
}

export interface BlackwellReferenceAnchor {
  readonly milestone: "M254";
  readonly suiteManifestSha256: string;
  readonly classIds: readonly BenchmarkClassId[];
  readonly allExactnessVerified: boolean;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
}

export function liveM254Anchor(): BlackwellReferenceAnchor {
  const suite = runBlackwellReferenceSuite();
  return {
    milestone: "M254",
    suiteManifestSha256: suite.suiteManifestSha256,
    classIds: BENCHMARK_CLASS_IDS,
    allExactnessVerified: suite.allExactnessVerified,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
    comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY",
  };
}

export async function runRecursivePredictExecuteLearn(): Promise<RecursiveLoopTrace> {
  const executor = new CpuLiveExecutor();
  try {
    let K: CouplingMatrix = M378_INITIAL_COUPLING;
    const initialCalibration = { samples: [] as CalibrationSample[] };
    const proposals: ProposalRecord[] = [];
    const epochs: EpochRecord[] = [];
    const samples: CalibrationSample[] = [];
    let incumbentValue = 0;
    let incumbentEpoch = "";
    let x0: StateVector = unitsToState(structuralCost(M378_BASELINE_CONTROL));
    let couplingUpdatesAccepted = 0;
    let calibrationInitial = 0;
    let rollbackNoImprovement = 0;
    let rollbackParity = 0;
    let rollbackSubstrate = 0;
    let rollbacksClean = true;

    for (const p of M378_PROPOSAL_SCHEDULE) {
      const incumbentBefore = incumbentEpoch;
      const prediction = predictTrajectory(x0, p.control, K);
      const exec = await executor.execute(p.control, { tamperOutput: p.tamperOutput, claimedSubstrate: p.claimedSubstrate });
      const residual = prediction.terminalState.map((v, i) => round9(exec.measuredState[i] - v)) as unknown as StateVector;
      const residualNorm = round9(stateNorm(exec.measuredState, prediction.terminalState));
      let decision: ProposalDecision;
      if (!controlWithinBounds(p.control)) decision = "ROLLED_BACK_CONTROL_OUT_OF_BOUNDS";
      else if (p.claimedSubstrate !== "CPU_LIVE") decision = "ROLLED_BACK_UNSUPPORTED_CLAIMED_SUBSTRATE";
      else if (!exec.parityVerified) decision = "ROLLED_BACK_PARITY_FAILED";
      else if (epochs.length === 0) decision = "BASELINE_ACCEPTED_E0";
      else if (exec.verifiedValue > incumbentValue) decision = "PROMOTED_VERIFIED_IMPROVEMENT";
      else decision = "ROLLED_BACK_NO_STRICT_IMPROVEMENT";

      const promoted = decision === "BASELINE_ACCEPTED_E0" || decision === "PROMOTED_VERIFIED_IMPROVEMENT";
      let learn: ProposalRecord["learn"];
      if (promoted) {
        samples.push({ x0, control: p.control, measuredState: exec.measuredState });
        if (samples.length === 1) calibrationInitial = calibrationResidualNorm(samples, M378_INITIAL_COUPLING);
        const learned = learnCoupling(samples, K);
        if (learned.accepted) {
          K = learned.coupling;
          couplingUpdatesAccepted++;
        }
        const epochId = "E_" + epochs.length;
        incumbentValue = exec.verifiedValue;
        incumbentEpoch = epochId;
        x0 = exec.measuredState;
        epochs.push({
          epochId,
          controlId: controlId(p.control),
          control: p.control,
          verifiedValue: round9(exec.verifiedValue),
          measuredState: exec.measuredState,
          couplingSha256: canonicalSha256(K),
        });
        learn = {
          attempted: true,
          accepted: learned.accepted,
          residualNormBefore: learned.residualNormBefore,
          residualNormAfter: learned.residualNormAfter,
          couplingSha256After: canonicalSha256(K),
        };
      } else {
        if (decision === "ROLLED_BACK_NO_STRICT_IMPROVEMENT") rollbackNoImprovement++;
        if (decision === "ROLLED_BACK_PARITY_FAILED") rollbackParity++;
        if (decision === "ROLLED_BACK_UNSUPPORTED_CLAIMED_SUBSTRATE") rollbackSubstrate++;
        if (incumbentEpoch !== incumbentBefore) rollbacksClean = false;
        learn = {
          attempted: false,
          accepted: false,
          residualNormBefore: null,
          residualNormAfter: null,
          couplingSha256After: canonicalSha256(K),
        };
      }
      proposals.push({
        proposalId: p.proposalId,
        mutation: p.mutation,
        controlId: controlId(p.control),
        incumbentEpochBefore: incumbentBefore === "" ? "NONE" : incumbentBefore,
        prediction: {
          mode: "SIMULATION_ONLY",
          terminalState: prediction.terminalState,
          predictedValue: round9(predictedValue(prediction.terminalState)),
          couplingSha256: canonicalSha256(p.proposalId === "Q00" ? M378_INITIAL_COUPLING : K),
        },
        execution: {
          substrate: "CPU_LIVE",
          executionEngine: "NODE_WORKER_THREADS",
          workersExecuted: exec.workersExecuted,
          counters: exec.counters,
          costUnits: exec.costUnits,
          conservationResidual: exec.conservationResidual,
          parityVerified: exec.parityVerified,
          outputSha256: exec.outputSha256,
          referenceOutputSha256: exec.referenceOutputSha256,
          outputTamperedAfterRun: exec.outputTamperedAfterRun,
          claimedSubstrate: exec.claimedSubstrate,
          verifiedValue: round9(exec.verifiedValue),
        },
        measuredState: exec.measuredState,
        predictionResidual: residual,
        predictionResidualNorm: residualNorm,
        incumbentVerifiedValue: round9(promoted && epochs.length > 1 ? epochs[epochs.length - 2].verifiedValue : incumbentValue),
        decision,
        promotedEpochId: promoted ? incumbentEpoch : null,
        incumbentEpochAfter: incumbentEpoch,
        learn,
      });
    }
    void initialCalibration;
    const frontier = epochs[epochs.length - 1];
    const calibrationFinal = calibrationResidualNorm(samples, K);
    const monotone = epochs.every((e, i) => i === 0 || e.verifiedValue > epochs[i - 1].verifiedValue);
    const body = {
      contract: M378_CONTRACT,
      milestone: M378_MILESTONE,
      loop: "PREDICT_EXECUTE_MEASURE_LEARN" as const,
      referenceOutputSha256: executor.referenceOutputSha256,
      proposals,
      epochs,
      epochCount: epochs.length,
      promotionCount: epochs.length - 1,
      rollbackCount: rollbackNoImprovement + rollbackParity + rollbackSubstrate,
      rollbackNoImprovementCount: rollbackNoImprovement,
      rollbackParityCount: rollbackParity,
      rollbackUnsupportedSubstrateCount: rollbackSubstrate,
      allRollbacksLeftIncumbentUnchanged: rollbacksClean,
      strictlyMonotoneEpochValue: monotone,
      allPromotedParityVerified: proposals
        .filter((r) => r.promotedEpochId !== null)
        .every((r) => r.execution.parityVerified),
      allConservationResidualsZero: proposals.every((r) => r.execution.conservationResidual === 0),
      baselineVerifiedValue: epochs[0].verifiedValue,
      frontierEpochId: frontier.epochId,
      frontierControlId: frontier.controlId,
      frontierVerifiedValue: frontier.verifiedValue,
      frontierGainVsE0: round9(frontier.verifiedValue - epochs[0].verifiedValue),
      initialCoupling: M378_INITIAL_COUPLING,
      finalCoupling: K,
      couplingUpdatesAccepted,
      calibrationResidualInitial: round9(calibrationInitial),
      calibrationResidualFinal: round9(calibrationFinal),
      calibrationImproved: calibrationFinal <= calibrationInitial,
      noExternalCeilingAssumed: true as const,
      openEndedFrontier: true as const,
      unexploredControlNeighborhoods: Object.freeze([
        "workerCount in {3, 5, 6, 7} between the verified frontier and the contention cliff",
        "tileElements in {512, 1024, 2048, 8192}",
        "barrierCadence coalesced_2x / coalesced_8x",
        "warm-pool size tuned independently of workerCount",
        "cross-workload transfer of the learned K(X) to the M254 4-class suite",
        "alternative nonlinear coupling bases beyond quadratic X_i*X_j",
      ]),
      blackwellReferenceAnchor: liveM254Anchor(),
      honesty: M378_HONESTY,
    };
    return { ...body, traceSha256: canonicalSha256(body) };
  } finally {
    await executor.close();
  }
}

export interface M378Manifest {
  readonly contract: typeof M378_CONTRACT;
  readonly milestone: typeof M378_MILESTONE;
  readonly prPosition: typeof M378_PR_POSITION;
  readonly sequence: typeof M378_SEQUENCE;
  readonly valueDefinition: typeof M378_VALUE_DEFINITION;
  readonly newFiles: readonly string[];
  readonly stateComponents: readonly StateComponentId[];
  readonly stateComponentMeaning: Readonly<Record<StateComponentId, string>>;
  readonly fiveScales: readonly string[];
  readonly dynamics: typeof M378_DYNAMICS;
  readonly controlBounds: typeof M378_CONTROL_BOUNDS;
  readonly stateScaleBaselineTotalUnits: number;
  readonly proposalSchedule: readonly ProposalSpec[];
  readonly trace: RecursiveLoopTrace;
  readonly honesty: DynamicsHonestyBoundary;
  readonly honestyFooter: typeof M378_HONESTY_FOOTER;
  readonly m378RecursivePredictExecuteLearnManifestSha256: string;
}

export async function buildM378RecursivePredictExecuteLearnManifest(): Promise<M378Manifest> {
  const trace = await runRecursivePredictExecuteLearn();
  const body = {
    contract: M378_CONTRACT,
    milestone: M378_MILESTONE,
    prPosition: M378_PR_POSITION,
    sequence: M378_SEQUENCE,
    valueDefinition: M378_VALUE_DEFINITION,
    newFiles: M378_NEW_FILES,
    stateComponents: STATE_COMPONENTS,
    stateComponentMeaning: STATE_COMPONENT_MEANING,
    fiveScales: FIVE_SCALES,
    dynamics: M378_DYNAMICS,
    controlBounds: M378_CONTROL_BOUNDS,
    stateScaleBaselineTotalUnits: M378_STATE_SCALE,
    proposalSchedule: M378_PROPOSAL_SCHEDULE,
    trace,
    honesty: M378_HONESTY,
    honestyFooter: M378_HONESTY_FOOTER,
  };
  return { ...body, m378RecursivePredictExecuteLearnManifestSha256: canonicalSha256(body) };
}

function stripM378Seal(m: M378Manifest): Omit<M378Manifest, "m378RecursivePredictExecuteLearnManifestSha256"> {
  const { m378RecursivePredictExecuteLearnManifestSha256, ...body } = m;
  void m378RecursivePredictExecuteLearnManifestSha256;
  return body;
}

export interface M378TraceValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

/** Fail-closed validator: recomputes the live loop and compares the sealed trace. */
export async function verifyM378Manifest(candidate: unknown): Promise<M378TraceValidation> {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m378RecursivePredictExecuteLearnManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM378RecursivePredictExecuteLearnManifest();
  if (canonicalJson(rest) !== canonicalJson(stripM378Seal(live))) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  if (h.acquisitionGateStatus !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_NOT_LOCKED");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
