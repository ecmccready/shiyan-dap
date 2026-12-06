/**
 * AR-5 — Real Resource Dispatch: Workbench B, the execution adapter. It dispatches one bounded job at a time to the declared
 * CPU allocation on this machine (the main thread inline, or 1, N/2, or N fresh worker threads that each run one part and
 * are terminated), enforces a wall-clock bound (overrun: the workers are killed, the attempt is counted and charged, and the
 * job is retried once at the declared fallback bound) and a V8 heap bound per worker, verifies the delivered output bytes
 * against the reference SHA-256, and measures every phase with process.hrtime.bigint. Real execution; no synthetic costs.
 */
import { Worker } from "node:worker_threads";
import { loadavg } from "node:os";
import { readFileSync, writeFileSync } from "node:fs";
import { WORKER_SOURCE_AR5, deliveredBytes, inlineKernelsAR5, outputBytesOf, partition, sha256Bytes, unitsOf, type JobParamsAR5 } from "./kernels-ar5";

export type AllocationIdAR5 = "inline" | "w1" | "w4" | "w8";
export type AllocationAR5 = { readonly id: AllocationIdAR5; readonly workers: number; readonly held: number; readonly label: string };
/** N = logical cores of the execution machine (declared before any run; the run refuses on a machine with another count). */
export const LOGICAL_CORES_AR5 = 8;
export const ALLOCATIONS_AR5: readonly AllocationAR5[] = [
  { id: "inline", workers: 0, held: 1, label: "inline: the main thread runs the job (1 core held)" },
  { id: "w1", workers: 1, held: 2, label: "1 worker thread (the worker plus the orchestrating main thread: 2 cores held)" },
  { id: "w4", workers: 4, held: 5, label: "N/2 = 4 worker threads (5 cores held, the main thread included)" },
  { id: "w8", workers: 8, held: 9, label: "N = 8 worker threads (9 cores held, the main thread included)" },
];
/** Price proxy per second of wall-clock while `held` cores are held: 1 for the machine's fixed share plus held / N. */
export function priceAR5(held: number): number {
  return 1 + held / LOGICAL_CORES_AR5;
}
export const PRICE_RULE_AR5 =
  "Price proxy (proxy, not market price): a phase of a trial that lasts s seconds while h cores are held costs s x (1 + h / N), N = 8 logical cores: a fixed share of 1 for occupying the machine plus the fraction of its cores held. Cores held: 1 while only the main thread is active (decision, memory, output allocation, combine, verification, and the whole inline execution); 1 + k from the first worker spawn until the last of the k workers is terminated. So inline costs 1.125 per second, 1 worker 1.25, 4 workers 1.625, 8 workers 2.125. Measured cost of a trial = the sum over its phases (every attempt included, a killed attempt too). Pure wall-clock and core-seconds are reported beside it as secondary figures with no verdict.";

export const WORKER_HEAP_LIMIT_MB_AR5 = 128;
export const FALLBACK_BOUND_FACTOR_AR5 = 4;
export const BOUND_RULE_AR5 =
  "Bounds (declared): every trial carries a wall-clock bound = 4 x the policy's calibrated wall-time prediction for that job and allocation + 0.25 s (calibration trials: 60 s); every worker runs with resourceLimits maxOldGenerationSizeMb 128, maxYoungGenerationSizeMb 16, stackSizeMb 4, execArgv [] and an empty env. Worker overrun (the bound passes before every part has reported) or worker error (a heap-limit kill included): every worker of the attempt is terminated, the attempt is counted and its whole wall-clock charged at the allocation's price, and the job is retried once at the same allocation with the fallback bound 4 x the first bound; a second failure records the trial as failed. The inline allocation cannot be pre-empted on the main thread: an inline overrun is detected after the fact, counted, and its result kept. Memory: a job is admitted to an allocation only if its predicted peak bytes fit the declared memory budget (policy rule); typed-array inputs and outputs live in SharedArrayBuffers allocated by the main thread with declared sizes (off the V8 heap).";

export type PhasesAR5 = {
  decision: number; memoryRead: number; prepare: number; spawn: number; dispatch: number; compute: number; collect: number; terminate: number; combine: number; verify: number; memoryWrite: number; failedAttempts: number;
};
export const PHASE_KEYS_AR5 = ["decision", "memoryRead", "prepare", "spawn", "dispatch", "compute", "collect", "terminate", "combine", "verify", "memoryWrite", "failedAttempts"] as const;
/** Phases during which the allocation's workers are alive (priced at 1 + (1 + k) / N); every other phase at 1 + 1 / N. */
export const ALIVE_PHASES_AR5 = ["spawn", "dispatch", "compute", "collect", "terminate"] as const;

export type AttemptAR5 = { readonly boundNs: number; readonly wallNs: number; readonly outcome: "ok" | "overrun" | "worker-error" | "inline-overrun"; readonly detail: string | null };

export type ExecutionAR5 = {
  readonly ok: boolean;
  readonly phases: Omit<PhasesAR5, "decision" | "memoryRead" | "memoryWrite">;
  readonly failedAttemptHeld: number;
  readonly attempts: readonly AttemptAR5[];
  readonly outputSha256: string | null;
  readonly verified: boolean;
  readonly workerComputeNs: readonly number[];
  readonly timerCalls: number;
};

const now = () => process.hrtime.bigint();
const ns = (a: bigint, b: bigint) => Number(b - a);

let liveWorkers = 0;
let spawnedWorkers = 0;
/** Workers alive right now (must be 0 between trials and at the end of every run). */
export function liveWorkersAR5(): number { return liveWorkers; }
export function spawnedWorkersAR5(): number { return spawnedWorkers; }

type PartResult = { result: Record<string, number> | null; t0: bigint; t1: bigint };

function spawnWorker(): Worker {
  spawnedWorkers += 1;
  liveWorkers += 1;
  const worker = new Worker(WORKER_SOURCE_AR5, { eval: true, execArgv: [], env: {}, resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_LIMIT_MB_AR5, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 } });
  worker.once("exit", () => { liveWorkers -= 1; });
  return worker;
}

type WorkerRun = { ok: true; tReady: bigint; tDispatched: bigint; tDone: bigint; tTerm: bigint; parts: PartResult[] } | { ok: false; reason: "overrun" | "worker-error"; detail: string; tTerm: bigint };

async function runOnWorkers(params: JobParamsAR5, seeds: readonly number[], inputs: readonly SharedArrayBuffer[], outputs: readonly SharedArrayBuffer[], k: number, boundNs: number, tSpawn: bigint, probe: string | null): Promise<WorkerRun> {
  const ranges = partition(unitsOf(params), k);
  const workers: Worker[] = [];
  let settled = false;
  return new Promise<WorkerRun>((resolve) => {
    let timer: NodeJS.Timeout | null = null;
    const finish = async (run: WorkerRun | { ok: false; reason: "overrun" | "worker-error"; detail: string }) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      await Promise.all(workers.map((worker) => worker.terminate()));
      const tTerm = now();
      resolve({ ...run, tTerm } as WorkerRun);
    };
    const remaining = boundNs - ns(tSpawn, now());
    timer = setTimeout(() => { void finish({ ok: false, reason: "overrun", detail: `bound ${boundNs} ns passed before every part reported` }); }, Math.max(0, Math.ceil(remaining / 1e6)));
    let ready = 0;
    let done = 0;
    let tReady = BigInt(0);
    let tDispatched = BigInt(0);
    const parts: PartResult[] = new Array(k);
    for (let i = 0; i < k; i += 1) {
      const worker = spawnWorker();
      workers.push(worker);
      worker.on("error", (error) => { void finish({ ok: false, reason: "worker-error", detail: String((error as { code?: string }).code ?? error) }); });
      worker.on("message", (message: { ready?: bigint } & Partial<PartResult>) => {
        if (settled) return;
        if (message.ready !== undefined) {
          ready += 1;
          if (ready === k) {
            tReady = now();
            workers.forEach((w, part) => w.postMessage(probe ? { probe } : { kind: params.kind, params, seeds, inputs, outputs, lo: ranges[part]![0], hi: ranges[part]![1] }));
            tDispatched = now();
          }
          return;
        }
        parts[i] = { result: message.result ?? null, t0: message.t0!, t1: message.t1! };
        done += 1;
        if (done === k) { const tDone = now(); void finish({ ok: true, tReady, tDispatched, tDone, parts } as unknown as WorkerRun); }
      });
    }
  });
}

/**
 * Execute one job on one allocation with its bound. Returns every phase in nanoseconds. The delivered bytes are hashed and
 * compared with `referenceSha256` (verification, charged). A failed first attempt is retried once with the fallback bound.
 */
export async function executeAR5(params: JobParamsAR5, seeds: readonly number[], inputs: readonly SharedArrayBuffer[], allocation: AllocationAR5, boundNs: number, referenceSha256: string, probe: string | null = null): Promise<ExecutionAR5> {
  const attempts: AttemptAR5[] = [];
  let failedAttempts = 0;
  let timerCalls = 0;
  let bound = boundNs;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const t0 = now(); timerCalls += 1;
    const outputBytes = outputBytesOf(params);
    const outputs = outputBytes > 0 ? [new SharedArrayBuffer(outputBytes)] : [];
    const tPrepared = now(); timerCalls += 1;
    const units = unitsOf(params);
    if (allocation.workers === 0) {
      const tc0 = now(); timerCalls += 1;
      const result = inlineKernelsAR5()[params.kind](params, seeds, inputs, outputs, 0, units);
      const tc1 = now(); timerCalls += 1;
      const bytes = deliveredBytes(params, outputs, [result], [0, units]);
      const tComb = now(); timerCalls += 1;
      const sha = sha256Bytes(bytes);
      const verified = sha === referenceSha256;
      const tVer = now(); timerCalls += 1;
      const wall = ns(t0, tVer);
      attempts.push({ boundNs: bound, wallNs: wall, outcome: ns(tc0, tc1) > bound ? "inline-overrun" : "ok", detail: null });
      return { ok: true, phases: { prepare: ns(t0, tPrepared), spawn: 0, dispatch: 0, compute: ns(tc0, tc1), collect: 0, terminate: 0, combine: ns(tc1, tComb), verify: ns(tComb, tVer), failedAttempts }, failedAttemptHeld: allocation.held, attempts, outputSha256: sha, verified, workerComputeNs: [ns(tc0, tc1)], timerCalls };
    }
    const tSpawn = now(); timerCalls += 1;
    const run = await runOnWorkers(params, seeds, inputs, outputs, allocation.workers, bound, tSpawn, probe);
    timerCalls += 4;
    if (!run.ok) {
      const wall = ns(t0, run.tTerm);
      attempts.push({ boundNs: bound, wallNs: wall, outcome: run.reason, detail: run.detail });
      failedAttempts += wall;
      bound *= FALLBACK_BOUND_FACTOR_AR5;
      probe = null;
      continue;
    }
    const cuts = [0, ...partition(units, allocation.workers).map((range) => range[1])];
    const bytes = deliveredBytes(params, outputs, run.parts.map((part) => part.result), cuts);
    const tComb = now(); timerCalls += 1;
    const sha = sha256Bytes(bytes);
    const verified = sha === referenceSha256;
    const tVer = now(); timerCalls += 1;
    const firstStart = run.parts.reduce((min, part) => (part.t0 < min ? part.t0 : min), run.parts[0]!.t0);
    const lastEnd = run.parts.reduce((max, part) => (part.t1 > max ? part.t1 : max), run.parts[0]!.t1);
    const computeStart = firstStart > run.tDispatched ? firstStart : run.tDispatched;
    attempts.push({ boundNs: bound, wallNs: ns(t0, tVer), outcome: "ok", detail: null });
    return {
      ok: true,
      phases: { prepare: ns(t0, tPrepared), spawn: ns(tSpawn, run.tReady), dispatch: ns(run.tReady, computeStart), compute: ns(computeStart, lastEnd > computeStart ? lastEnd : computeStart), collect: ns(lastEnd > computeStart ? lastEnd : computeStart, run.tDone), terminate: ns(run.tDone, run.tTerm), combine: ns(run.tTerm, tComb), verify: ns(tComb, tVer), failedAttempts },
      failedAttemptHeld: allocation.held, attempts, outputSha256: sha, verified, workerComputeNs: run.parts.map((part) => ns(part.t0, part.t1)), timerCalls,
    };
  }
  return { ok: false, phases: { prepare: 0, spawn: 0, dispatch: 0, compute: 0, collect: 0, terminate: 0, combine: 0, verify: 0, failedAttempts }, failedAttemptHeld: allocation.held, attempts, outputSha256: null, verified: false, workerComputeNs: [], timerCalls };
}

/** Cost of a trial from its phases (ns) and the allocation's cores held (declared formula; recomputed by the check). */
export function costOfPhasesAR5(phases: PhasesAR5, held: number): number {
  const alive = ALIVE_PHASES_AR5.reduce((sum, key) => sum + phases[key], 0);
  const mainOnly = phases.decision + phases.memoryRead + phases.prepare + phases.combine + phases.verify + phases.memoryWrite;
  return (alive * priceAR5(held) + mainOnly * priceAR5(1) + phases.failedAttempts * priceAR5(held)) / 1e9;
}
export function wallOfPhasesAR5(phases: PhasesAR5): number {
  return PHASE_KEYS_AR5.reduce((sum, key) => sum + phases[key], 0) / 1e9;
}
export function coreSecondsOfPhasesAR5(phases: PhasesAR5, held: number): number {
  const alive = ALIVE_PHASES_AR5.reduce((sum, key) => sum + phases[key], 0);
  const mainOnly = phases.decision + phases.memoryRead + phases.prepare + phases.combine + phases.verify + phases.memoryWrite;
  return (alive * held + mainOnly + phases.failedAttempts * held) / 1e9;
}

// ---------------------------------------------------------------------------
// Measurement helpers

/** Reset the process peak RSS (Linux /proc/self/clear_refs "5") so the next VmHWM read is this trial's peak. */
export function resetPeakRssAR5(): boolean {
  try { writeFileSync("/proc/self/clear_refs", "5"); return true; } catch { return false; }
}
export function peakRssBytesAR5(): number {
  const match = /VmHWM:\s+(\d+)\s+kB/.exec(readFileSync("/proc/self/status", "utf8"));
  return match ? Number(match[1]) * 1024 : -1;
}
export function loadAverageAR5(): [number, number, number] {
  const [a, b, c] = loadavg();
  return [a!, b!, c!];
}
/** Machine-wide busy CPU seconds from /proc/stat (user + nice + system + irq + softirq + steal), for the foreign-load noise rule. */
export function machineBusySecondsAR5(): number {
  const line = readFileSync("/proc/stat", "utf8").split("\n")[0]!.trim().split(/\s+/).slice(1).map(Number);
  const [user, nice, system, , , irq, softirq, steal] = line;
  return (user! + nice! + system! + irq! + softirq! + steal!) / 100;
}
export function processCpuSecondsAR5(): number {
  const usage = process.cpuUsage();
  return (usage.user + usage.system) / 1e6;
}
/** Median cost of one process.hrtime.bigint() call, measured over 100,000 calls (reported; already inside every wall-clock). */
export function timerCostNsAR5(): number {
  const samples: number[] = [];
  for (let block = 0; block < 100; block += 1) {
    const a = now();
    for (let i = 0; i < 1000; i += 1) now();
    samples.push(ns(a, now()) / 1001);
  }
  samples.sort((x, y) => x - y);
  return samples[50]!;
}
