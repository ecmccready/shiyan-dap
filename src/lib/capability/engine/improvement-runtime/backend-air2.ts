/**
 * AIR-2 backends: WHERE and HOW a strategy executes. The engine names a contract candidate (inline / w1 / w4 / w8 with
 * AR-5's semantics: main thread, one worker, N/2 workers, N workers); a backend resolves it against its own logical CPU
 * count, prices it with its own N, measures it with AR-5's real dispatch (executeAR5, imported read-only) and reports
 * its own environment fingerprint. No backend reads another backend's numbers.
 */
import { availableParallelism } from "node:os";
import { readFileSync } from "node:fs";
import { sha256Text, stableJson } from "../hash";
import { ALIVE_PHASES_AR5, PHASE_KEYS_AR5, type AllocationAR5, type AllocationIdAR5, type PhasesAR5 } from "../agent-runtime/dispatch-ar5";
import { machineFingerprintAR6 } from "../agent-runtime/durable-ar6";
import { ENV_A_CPUS_AIR2, ENV_B_CPUS_AIR2, ENV_B_TASKSET_AIR2 } from "./protocol-air2";

export type EnvIdAIR2 = "A" | "B";
export type BackendAIR2 = {
  readonly env: EnvIdAIR2;
  readonly id: string;
  readonly description: string;
  /** Declared logical CPUs N of this backend (the price proxy and the N/2, N allocations use it). */
  readonly cpus: number;
  /** Declared CPU affinity list of the backend's process. */
  readonly affinity: string;
  /** Concrete allocation (worker count, cores held) for a contract candidate; null if the backend cannot express it. */
  allocationOf(strategy: string): AllocationAR5 | null;
  price(held: number): number;
};

/** AR-5's semantics for the contract candidates: workers as a function of the backend's N. */
export function workersFor(strategy: string, n: number): number | null {
  switch (strategy) {
    case "inline": return 0;
    case "w1": return n >= 1 ? 1 : null;
    case "w4": return Math.floor(n / 2) >= 1 ? Math.floor(n / 2) : null;
    case "w8": return n >= 1 ? n : null;
    default: return null;
  }
}
export const STRATEGY_SEMANTICS_AIR2: Readonly<Record<string, string>> = { inline: "main thread", w1: "1 worker thread", w4: "N/2 worker threads", w8: "N worker threads" };

export function makeBackendAIR2(env: EnvIdAIR2, cpus: number, affinity: string, id: string, description: string): BackendAIR2 {
  return {
    env, id, description, cpus, affinity,
    allocationOf(strategy) {
      const k = workersFor(strategy, cpus);
      if (k === null || k > cpus) return null;
      return { id: strategy as AllocationIdAR5, workers: k, held: k === 0 ? 1 : 1 + k, label: k === 0 ? `inline: the main thread (1 core held)` : `${STRATEGY_SEMANTICS_AIR2[strategy]} = ${k} on N = ${cpus} (${1 + k} cores held)` };
    },
    price(held) { return 1 + held / cpus; },
  };
}

export const BACKEND_A_AIR2 = makeBackendAIR2("A", ENV_A_CPUS_AIR2, `0-${ENV_A_CPUS_AIR2 - 1}`, "env-a-cpu8-whole-machine", "Environment A: AIR-1A's CPU runtime, the whole shared 8-logical-CPU virtual machine (affinity 0-7), AR-5 dispatch: inline, 1, 4, 8 worker threads; price 1 + held/8.");
export const BACKEND_B_AIR2 = makeBackendAIR2("B", ENV_B_CPUS_AIR2, ENV_B_TASKSET_AIR2, "env-b-cpu4-affinity-0-3", "Environment B: a separate process launched with taskset -c 0-3 (4 logical CPUs; every worker thread inherits the mask), AR-5 dispatch resolved against N = 4: inline, 1, 2, 4 worker threads; price 1 + held/4. Same virtual machine, different CPU configuration; not an accelerator.");
export const backendOfAIR2 = (env: EnvIdAIR2) => (env === "A" ? BACKEND_A_AIR2 : BACKEND_B_AIR2);

/** The running process's CPU affinity list (Linux /proc/self/status Cpus_allowed_list). */
export function cpusAllowedAIR2(): string {
  const m = /Cpus_allowed_list:\s*(\S+)/.exec(readFileSync("/proc/self/status", "utf8"));
  return m ? m[1]! : "unknown";
}

/** Environment fingerprint: AR-6's machine fingerprint (imported read-only) plus what AR-6 does not capture. */
export function envFingerprintAIR2(backend: BackendAIR2): { sha256: string; fields: Record<string, unknown> } {
  const base = machineFingerprintAR6();
  const fields = {
    machine: base.fields, machineSha256: base.sha256, backend: backend.id, declaredCpus: backend.cpus, declaredAffinity: backend.affinity,
    cpusAllowedList: cpusAllowedAIR2(), availableParallelism: availableParallelism(),
    allocations: Object.fromEntries(["inline", "w1", "w4", "w8"].map((s) => [s, backend.allocationOf(s)?.workers ?? null])),
  };
  return { sha256: sha256Text(stableJson(fields)), fields };
}

/** Refuse to measure unless the process really is in the backend's declared CPU configuration. */
export function assertEnvironmentAIR2(backend: BackendAIR2): { cpusAllowedList: string; availableParallelism: number } {
  const allowed = cpusAllowedAIR2();
  const ap = availableParallelism();
  if (allowed !== backend.affinity || ap !== backend.cpus) throw new Error(`backend ${backend.id} declares affinity ${backend.affinity} / N ${backend.cpus}; this process has ${allowed} / ${ap}`);
  return { cpusAllowedList: allowed, availableParallelism: ap };
}

/** AR-5's cost formula with the backend's own N (alive phases at the allocation's held cores, every other phase at 1 core). */
export function costOfPhasesAIR2(backend: BackendAIR2, phases: PhasesAR5, held: number): number {
  const alive = ALIVE_PHASES_AR5.reduce((sum, key) => sum + phases[key], 0);
  const mainOnly = phases.decision + phases.memoryRead + phases.prepare + phases.combine + phases.verify + phases.memoryWrite;
  return (alive * backend.price(held) + mainOnly * backend.price(1) + phases.failedAttempts * backend.price(held)) / 1e9;
}
export function coreSecondsAIR2(phases: PhasesAR5, held: number): number {
  const alive = ALIVE_PHASES_AR5.reduce((sum, key) => sum + phases[key], 0);
  const mainOnly = phases.decision + phases.memoryRead + phases.prepare + phases.combine + phases.verify + phases.memoryWrite;
  return (alive * held + mainOnly + phases.failedAttempts * held) / 1e9;
}
export const wallOfPhasesAIR2 = (phases: PhasesAR5) => PHASE_KEYS_AR5.reduce((sum, key) => sum + phases[key], 0) / 1e9;
export type CostsAIR2 = { readonly execution: number; readonly planning: number; readonly verification: number; readonly memory: number; readonly total: number };
export function costsOfAIR2(backend: BackendAIR2, phases: PhasesAR5, held: number): CostsAIR2 {
  const total = costOfPhasesAIR2(backend, phases, held);
  const p1 = backend.price(1);
  const planning = (phases.decision * p1) / 1e9;
  const verification = (phases.verify * p1) / 1e9;
  const memory = ((phases.memoryRead + phases.memoryWrite) * p1) / 1e9;
  return { execution: total - planning - verification - memory, planning, verification, memory, total };
}
