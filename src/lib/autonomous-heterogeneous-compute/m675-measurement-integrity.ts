import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { sha256Canonical } from "./m645-five-term-cpu-instrumentation";
import {
  M675_BOUNDARY,
  M675_EXCLUSION_RULES,
  M675_MILESTONE,
  M675_PAIRED_CONFIG,
  M675_PROTOCOL_SHA256,
  M675_SAMPLING_CONFIG,
  M675_VALIDATION_THRESHOLDS,
  type M675CacheState,
  type M675LifecyclePhase,
  type M675RetestVerdict,
  type M675Verdict,
} from "./m675-measurement-integrity-protocol";
import type {
  M676ConfigAggregate,
  M676ModelEvaluation,
  M676MultiscaleParams,
  M676Receipt,
} from "./m676-waste-model";

const CLK_TCK = 100; // Standard Linux USER_HZ (100 ticks/sec)

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function r4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function r6(v: number): number {
  return Math.round(v * 1000000) / 1000000;
}

export function median(values: ReadonlyArray<number>): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function mean(values: ReadonlyArray<number>): number {
  if (values.length === 0) return 0;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

export function quantile(values: ReadonlyArray<number>, q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, (sorted.length - 1) * q));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

/** Deterministic Mulberry32 PRNG for reproducible pairing and bootstrap intervals. */
export function seededPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generatePairedOrders(
  pairCount: number,
  seed: number
): ReadonlyArray<"AB" | "BA"> {
  const rng = seededPrng(seed);
  const orders: Array<"AB" | "BA"> = [];
  for (let i = 0; i < pairCount; i++) {
    orders.push(rng() < 0.5 ? "AB" : "BA");
  }
  return orders;
}

export interface CoreReservationPlan {
  readonly hostCores: number;
  readonly trialCores: ReadonlyArray<number>;
  readonly harnessCores: ReadonlyArray<number>;
  readonly tasksetAvailable: boolean;
  readonly trialCoresSpec: string;
  readonly harnessCoresSpec: string;
}

export function isTasksetAvailable(): boolean {
  try {
    execFileSync("which", ["taskset"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function planCoreReservation(
  hostCores: number = os.cpus().length,
  requestedTrialCoreCount?: number
): CoreReservationPlan {
  const total = Math.max(1, Math.floor(hostCores));
  const tasksetAvailable = isTasksetAvailable();
  if (total <= 1) {
    return {
      hostCores: total,
      trialCores: [0],
      harnessCores: [0],
      tasksetAvailable,
      trialCoresSpec: "0",
      harnessCoresSpec: "0",
    };
  }
  const harnessCount = total >= 4 ? 2 : 1;
  const maxTrial = total - harnessCount;
  const trialCount =
    requestedTrialCoreCount !== undefined
      ? Math.max(1, Math.min(maxTrial, Math.floor(requestedTrialCoreCount)))
      : maxTrial;
  const trialCores: number[] = [];
  for (let c = 0; c < trialCount; c++) trialCores.push(c);
  const harnessCores: number[] = [];
  for (let c = total - harnessCount; c < total; c++) harnessCores.push(c);
  return {
    hostCores: total,
    trialCores,
    harnessCores,
    tasksetAvailable,
    trialCoresSpec: trialCores.join(","),
    harnessCoresSpec: harnessCores.join(","),
  };
}

/** Pins ONLY this harness's own process (never any external process). */
export function pinCurrentHarnessToCores(plan: CoreReservationPlan): boolean {
  if (!plan.tasksetAvailable || plan.harnessCores.length === 0) return false;
  try {
    execFileSync("taskset", ["-cp", plan.harnessCoresSpec, String(process.pid)], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

export interface ExclusionRules {
  readonly maxExternalCpuPct: number;
  readonly meanExternalCpuPct: number;
  readonly maxStealPct: number;
  readonly maxPsiCpuSomePct: number;
  readonly unexplainedSlowOutlierMultiplierOfMedian: number;
}

export interface InterferenceSample {
  readonly tMs: number;
  readonly externalCpuPct: number;
  readonly stealPct: number | null;
  readonly psiCpuSomePct: number | null;
  readonly psiCpuFullPct: number | null;
  readonly voluntaryCtxtSwitchesDelta: number | null;
  readonly involuntaryCtxtSwitchesDelta: number | null;
  readonly samplerTickCpuMs: number;
}

export interface InterferenceSummary {
  readonly sampleCount: number;
  readonly intervalMs: number;
  readonly maxExternalCpuPct: number;
  readonly meanExternalCpuPct: number;
  readonly p95ExternalCpuPct: number;
  readonly maxStealPct: number | null;
  readonly stealAvailable: boolean;
  readonly maxPsiCpuSomePct: number | null;
  readonly maxPsiCpuFullPct: number | null;
  readonly psiAvailable: boolean;
  readonly totalVoluntaryCtxtSwitches: number | null;
  readonly totalInvoluntaryCtxtSwitches: number | null;
  readonly contextSwitchesAvailable: boolean;
  readonly samplerCpuMs: number;
  readonly samplerOverheadPct: number;
  readonly disturbed: boolean;
  readonly disturbanceReasons: ReadonlyArray<string>;
}

/**
 * Pure exclusion evaluation strictly from interference signals.
 * NEVER reads or depends on measured trial wall time.
 */
export function evaluateInterference(
  samples: ReadonlyArray<InterferenceSample>,
  trialWallMs: number,
  intervalMs: number,
  rules: ExclusionRules = M675_EXCLUSION_RULES
): InterferenceSummary {
  const extVals = samples.map((s) => s.externalCpuPct);
  const stealVals = samples
    .map((s) => s.stealPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const psiSomeVals = samples
    .map((s) => s.psiCpuSomePct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const psiFullVals = samples
    .map((s) => s.psiCpuFullPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const vcswVals = samples
    .map((s) => s.voluntaryCtxtSwitchesDelta)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const nvcswVals = samples
    .map((s) => s.involuntaryCtxtSwitchesDelta)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const maxExternalCpuPct = extVals.length > 0 ? Math.max(...extVals) : 0;
  const meanExternalCpuPct = extVals.length > 0 ? mean(extVals) : 0;
  const p95ExternalCpuPct = extVals.length > 0 ? quantile(extVals, 0.95) : 0;
  const stealAvailable = stealVals.length > 0;
  const maxStealPct = stealAvailable ? Math.max(...stealVals) : null;
  const psiAvailable = psiSomeVals.length > 0;
  const maxPsiCpuSomePct = psiAvailable ? Math.max(...psiSomeVals) : null;
  const maxPsiCpuFullPct = psiFullVals.length > 0 ? Math.max(...psiFullVals) : null;
  const contextSwitchesAvailable = vcswVals.length > 0 || nvcswVals.length > 0;
  const totalVoluntaryCtxtSwitches =
    vcswVals.length > 0 ? vcswVals.reduce((a, b) => a + b, 0) : null;
  const totalInvoluntaryCtxtSwitches =
    nvcswVals.length > 0 ? nvcswVals.reduce((a, b) => a + b, 0) : null;

  const samplerCpuMs = samples.reduce((a, b) => a + b.samplerTickCpuMs, 0);
  const samplerOverheadPct =
    trialWallMs > 0 ? (samplerCpuMs / trialWallMs) * 100 : 0;

  const reasons: string[] = [];
  if (maxExternalCpuPct > rules.maxExternalCpuPct) {
    reasons.push(
      `EXTERNAL_CPU_SPIKE (${r2(maxExternalCpuPct)}% > ${rules.maxExternalCpuPct}%)`
    );
  }
  if (meanExternalCpuPct > rules.meanExternalCpuPct) {
    reasons.push(
      `EXTERNAL_CPU_SUSTAINED (${r2(meanExternalCpuPct)}% > ${rules.meanExternalCpuPct}%)`
    );
  }
  if (maxStealPct !== null && maxStealPct > rules.maxStealPct) {
    reasons.push(`CPU_STEAL_EXCEEDED (${r2(maxStealPct)}% > ${rules.maxStealPct}%)`);
  }
  if (maxPsiCpuSomePct !== null && maxPsiCpuSomePct > rules.maxPsiCpuSomePct) {
    reasons.push(
      `PSI_CPU_PRESSURE_EXCEEDED (${r2(maxPsiCpuSomePct)}% > ${rules.maxPsiCpuSomePct}%)`
    );
  }

  return {
    sampleCount: samples.length,
    intervalMs,
    maxExternalCpuPct: r2(maxExternalCpuPct),
    meanExternalCpuPct: r2(meanExternalCpuPct),
    p95ExternalCpuPct: r2(p95ExternalCpuPct),
    maxStealPct: maxStealPct !== null ? r2(maxStealPct) : null,
    stealAvailable,
    maxPsiCpuSomePct: maxPsiCpuSomePct !== null ? r2(maxPsiCpuSomePct) : null,
    maxPsiCpuFullPct: maxPsiCpuFullPct !== null ? r2(maxPsiCpuFullPct) : null,
    psiAvailable,
    totalVoluntaryCtxtSwitches,
    totalInvoluntaryCtxtSwitches,
    contextSwitchesAvailable,
    samplerCpuMs: r4(samplerCpuMs),
    samplerOverheadPct: r4(samplerOverheadPct),
    disturbed: reasons.length > 0,
    disturbanceReasons: reasons,
  };
}

// --- Linux /proc readers (all degrade honestly to null when unavailable) ---

interface ProcPidEntry {
  readonly pid: number;
  readonly ppid: number;
  readonly comm: string;
  readonly utimeTicks: number;
  readonly stimeTicks: number;
}

function readAllProcPids(): Map<number, ProcPidEntry> {
  const out = new Map<number, ProcPidEntry>();
  let entries: string[];
  try {
    entries = readdirSync("/proc");
  } catch {
    return out;
  }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    try {
      const text = readFileSync(`/proc/${pid}/stat`, "utf8");
      const lpar = text.indexOf("(");
      const rpar = text.lastIndexOf(")");
      if (lpar < 0 || rpar < 0) continue;
      const comm = text.slice(lpar + 1, rpar);
      const rest = text.slice(rpar + 2).split(" ");
      if (rest.length < 13) continue;
      const ppid = Number(rest[1]);
      const utimeTicks = Number(rest[11]);
      const stimeTicks = Number(rest[12]);
      if (!Number.isFinite(utimeTicks) || !Number.isFinite(stimeTicks)) continue;
      out.set(pid, { pid, ppid, comm, utimeTicks, stimeTicks });
    } catch {
      // Process exited between readdir and readFile
    }
  }
  return out;
}

function collectProcessTree(
  snapshot: Map<number, ProcPidEntry>,
  rootPids: ReadonlySet<number>
): Set<number> {
  const tree = new Set<number>(rootPids);
  let changed = true;
  while (changed) {
    changed = false;
    for (const entry of snapshot.values()) {
      if (!tree.has(entry.pid) && tree.has(entry.ppid)) {
        tree.add(entry.pid);
        changed = true;
      }
    }
  }
  return tree;
}

interface ProcStatCpu {
  readonly totalTicks: number;
  readonly stealTicks: number;
}

function readProcStatSteal(): ProcStatCpu | null {
  try {
    const text = readFileSync("/proc/stat", "utf8");
    const firstLine = text.split("\n")[0];
    if (!firstLine || !firstLine.startsWith("cpu ")) return null;
    const cols = firstLine.trim().split(/\s+/).slice(1).map(Number);
    if (cols.length < 8 || cols.some((c) => !Number.isFinite(c))) return null;
    let total = 0;
    for (const c of cols) total += c;
    return { totalTicks: total, stealTicks: cols[7]! };
  } catch {
    return null;
  }
}

interface ProcPressureCpu {
  readonly someAvg10: number;
  readonly someTotalUs: number;
  readonly fullTotalUs: number | null;
}

function readProcPressureCpu(): ProcPressureCpu | null {
  try {
    if (!existsSync("/proc/pressure/cpu")) return null;
    const text = readFileSync("/proc/pressure/cpu", "utf8");
    let someAvg10 = 0;
    let someTotalUs: number | null = null;
    let fullTotalUs: number | null = null;
    for (const line of text.split("\n")) {
      if (line.startsWith("some ")) {
        const mAvg = line.match(/avg10=([0-9.]+)/);
        const mTot = line.match(/total=(\d+)/);
        if (mAvg) someAvg10 = Number(mAvg[1]);
        if (mTot) someTotalUs = Number(mTot[1]);
      } else if (line.startsWith("full ")) {
        const mTot = line.match(/total=(\d+)/);
        if (mTot) fullTotalUs = Number(mTot[1]);
      }
    }
    if (someTotalUs === null) return null;
    return { someAvg10, someTotalUs, fullTotalUs };
  } catch {
    return null;
  }
}

interface ProcStatusCounters {
  readonly vcsw: number;
  readonly nvcsw: number;
  readonly vmHwmKb: number;
}

function readProcStatusCounters(pids: ReadonlySet<number>): ProcStatusCounters | null {
  let vcsw = 0;
  let nvcsw = 0;
  let vmHwmKb = 0;
  let anyRead = false;
  for (const pid of pids) {
    try {
      const text = readFileSync(`/proc/${pid}/status`, "utf8");
      anyRead = true;
      for (const line of text.split("\n")) {
        if (line.startsWith("voluntary_ctxt_switches:")) {
          vcsw += Number(line.split(/\s+/)[1]) || 0;
        } else if (line.startsWith("nonvoluntary_ctxt_switches:")) {
          nvcsw += Number(line.split(/\s+/)[1]) || 0;
        } else if (line.startsWith("VmHWM:")) {
          vmHwmKb += Number(line.split(/\s+/)[1]) || 0;
        }
      }
    } catch {
      // Process may have exited
    }
  }
  return anyRead ? { vcsw, nvcsw, vmHwmKb } : null;
}

export interface ContinuousSamplerHandle {
  readonly addTrialPid: (pid: number) => void;
  readonly stopAndSummarize: (trialWallMs: number) => {
    readonly interference: InterferenceSummary;
    readonly trialCpuUserMs: number;
    readonly trialCpuSysMs: number;
    readonly trialPeakRssKb: number;
    readonly samples: ReadonlyArray<InterferenceSample>;
  };
}

/**
 * Starts a continuous Linux /proc interference sampler at intervalMs (default 75 ms).
 * Tracks external CPU% outside the trial's own process tree, /proc/stat steal,
 * /proc/pressure/cpu, context switches, and the sampler's own CPU overhead.
 */
export function startContinuousSampler(
  initialTrialPids: ReadonlyArray<number>,
  options?: {
    readonly intervalMs?: number;
    readonly rules?: ExclusionRules;
  }
): ContinuousSamplerHandle {
  const intervalMs = options?.intervalMs ?? M675_SAMPLING_CONFIG.intervalMs;
  const rules = options?.rules ?? M675_EXCLUSION_RULES;
  const rootPids = new Set<number>(initialTrialPids);
  const harnessPid = process.pid;

  const samples: InterferenceSample[] = [];
  const startTime = performance.now();

  let prevTime = startTime;
  let prevProcs = readAllProcPids();
  let prevSteal = readProcStatSteal();
  let prevPsi = readProcPressureCpu();
  const initialTree = collectProcessTree(prevProcs, rootPids);
  let prevStatus = readProcStatusCounters(initialTree);

  // Track max seen user/sys ticks per trial PID (so exited children still count)
  const trialUtimeByPid = new Map<number, number>();
  const trialStimeByPid = new Map<number, number>();
  const baselineUtimeByPid = new Map<number, number>();
  const baselineStimeByPid = new Map<number, number>();
  let peakRssKb = prevStatus?.vmHwmKb ?? 0;

  for (const pid of initialTree) {
    const e = prevProcs.get(pid);
    if (e) {
      baselineUtimeByPid.set(pid, e.utimeTicks);
      baselineStimeByPid.set(pid, e.stimeTicks);
      trialUtimeByPid.set(pid, e.utimeTicks);
      trialStimeByPid.set(pid, e.stimeTicks);
    }
  }

  const takeSample = (): void => {
    const cpuBefore = process.cpuUsage();
    const now = performance.now();
    const dtSec = Math.max((now - prevTime) / 1000, 1e-4);

    const curProcs = readAllProcPids();
    const curSteal = readProcStatSteal();
    const curPsi = readProcPressureCpu();
    const trialTree = collectProcessTree(curProcs, rootPids);
    const curStatus = readProcStatusCounters(trialTree);

    if (curStatus && curStatus.vmHwmKb > peakRssKb) {
      peakRssKb = curStatus.vmHwmKb;
    }

    // Record trial CPU ticks
    for (const pid of trialTree) {
      const e = curProcs.get(pid);
      if (!e) continue;
      if (!baselineUtimeByPid.has(pid)) {
        baselineUtimeByPid.set(pid, 0);
        baselineStimeByPid.set(pid, 0);
      }
      trialUtimeByPid.set(pid, Math.max(trialUtimeByPid.get(pid) ?? 0, e.utimeTicks));
      trialStimeByPid.set(pid, Math.max(trialStimeByPid.get(pid) ?? 0, e.stimeTicks));
    }

    // External CPU% strictly outside the trial's own process tree and this harness
    let externalTicks = 0;
    for (const [pid, cur] of curProcs.entries()) {
      if (pid === harnessPid || trialTree.has(pid)) continue;
      const prev = prevProcs.get(pid);
      if (!prev) continue;
      const d = cur.utimeTicks + cur.stimeTicks - (prev.utimeTicks + prev.stimeTicks);
      if (d > 0) externalTicks += d;
    }
    const externalCpuPct = ((externalTicks / CLK_TCK) / dtSec) * 100;

    let stealPct: number | null = null;
    if (curSteal && prevSteal) {
      const dTotal = curSteal.totalTicks - prevSteal.totalTicks;
      const dSteal = curSteal.stealTicks - prevSteal.stealTicks;
      if (dTotal > 0 && dSteal >= 0) {
        stealPct = (dSteal / dTotal) * 100;
      }
    }

    let psiCpuSomePct: number | null = null;
    let psiCpuFullPct: number | null = null;
    if (curPsi && prevPsi) {
      const dtUs = dtSec * 1_000_000;
      const dSome = curPsi.someTotalUs - prevPsi.someTotalUs;
      if (dSome >= 0) psiCpuSomePct = Math.min(100, (dSome / dtUs) * 100);
      if (curPsi.fullTotalUs !== null && prevPsi.fullTotalUs !== null) {
        const dFull = curPsi.fullTotalUs - prevPsi.fullTotalUs;
        if (dFull >= 0) psiCpuFullPct = Math.min(100, (dFull / dtUs) * 100);
      }
    }

    let vcswDelta: number | null = null;
    let nvcswDelta: number | null = null;
    if (curStatus && prevStatus) {
      vcswDelta = Math.max(0, curStatus.vcsw - prevStatus.vcsw);
      nvcswDelta = Math.max(0, curStatus.nvcsw - prevStatus.nvcsw);
    }

    const cpuAfter = process.cpuUsage(cpuBefore);
    const samplerTickCpuMs = (cpuAfter.user + cpuAfter.system) / 1000;

    samples.push({
      tMs: r2(now - startTime),
      externalCpuPct: r2(externalCpuPct),
      stealPct: stealPct !== null ? r2(stealPct) : null,
      psiCpuSomePct: psiCpuSomePct !== null ? r2(psiCpuSomePct) : null,
      psiCpuFullPct: psiCpuFullPct !== null ? r2(psiCpuFullPct) : null,
      voluntaryCtxtSwitchesDelta: vcswDelta,
      involuntaryCtxtSwitchesDelta: nvcswDelta,
      samplerTickCpuMs: r4(samplerTickCpuMs),
    });

    prevTime = now;
    prevProcs = curProcs;
    prevSteal = curSteal;
    prevPsi = curPsi;
    if (curStatus) prevStatus = curStatus;
  };

  const timer = setInterval(takeSample, intervalMs);
  timer.unref();

  return {
    addTrialPid: (pid: number) => {
      rootPids.add(pid);
    },
    stopAndSummarize: (trialWallMs: number) => {
      clearInterval(timer);
      takeSample();
      let uTicks = 0;
      let sTicks = 0;
      for (const [pid, u] of trialUtimeByPid.entries()) {
        uTicks += Math.max(0, u - (baselineUtimeByPid.get(pid) ?? 0));
      }
      for (const [pid, s] of trialStimeByPid.entries()) {
        sTicks += Math.max(0, s - (baselineStimeByPid.get(pid) ?? 0));
      }
      const trialCpuUserMs = r4((uTicks / CLK_TCK) * 1000);
      const trialCpuSysMs = r4((sTicks / CLK_TCK) * 1000);
      const interference = evaluateInterference(samples, trialWallMs, intervalMs, rules);
      return {
        interference,
        trialCpuUserMs,
        trialCpuSysMs,
        trialPeakRssKb: peakRssKb,
        samples,
      };
    },
  };
}

export interface QuietGateResult {
  readonly quietAchieved: boolean;
  readonly waitedSec: number;
  readonly externalCpuPct: number;
  readonly stealPct: number | null;
  readonly psiCpuSomeAvg10: number | null;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Pre-trial quiet gate with bounded wait. Never kills, pauses, or re-pins
 * any external process.
 */
export async function waitForQuietHost(
  ignorePids: ReadonlyArray<number> = [],
  gateConfig = M675_SAMPLING_CONFIG.preTrialQuietGate
): Promise<QuietGateResult> {
  const t0 = performance.now();
  const ignore = new Set<number>([process.pid, ...ignorePids]);

  while (true) {
    const p0 = readAllProcPids();
    const s0 = readProcStatSteal();
    const tSample0 = performance.now();
    await sleepMs(200);
    const p1 = readAllProcPids();
    const s1 = readProcStatSteal();
    const psi = readProcPressureCpu();
    const dtSec = Math.max((performance.now() - tSample0) / 1000, 1e-4);

    const ignoreTree = collectProcessTree(p1, ignore);
    let extTicks = 0;
    for (const [pid, cur] of p1.entries()) {
      if (ignoreTree.has(pid)) continue;
      const prev = p0.get(pid);
      if (!prev) continue;
      const d = cur.utimeTicks + cur.stimeTicks - (prev.utimeTicks + prev.stimeTicks);
      if (d > 0) extTicks += d;
    }
    const externalCpuPct = ((extTicks / CLK_TCK) / dtSec) * 100;
    let stealPct: number | null = null;
    if (s0 && s1) {
      const dTotal = s1.totalTicks - s0.totalTicks;
      const dSteal = s1.stealTicks - s0.stealTicks;
      if (dTotal > 0 && dSteal >= 0) stealPct = (dSteal / dTotal) * 100;
    }
    const psiAvg10 = psi ? psi.someAvg10 : null;
    const waitedSec = (performance.now() - t0) / 1000;

    const ok =
      externalCpuPct <= gateConfig.maxExternalCpuPct &&
      (stealPct === null || stealPct <= gateConfig.maxStealPct) &&
      (psiAvg10 === null || psiAvg10 <= gateConfig.maxPsiCpuSomeAvg10);

    if (ok || waitedSec >= gateConfig.maxWaitSec) {
      return {
        quietAchieved: ok,
        waitedSec: r2(waitedSec),
        externalCpuPct: r2(externalCpuPct),
        stealPct: stealPct !== null ? r2(stealPct) : null,
        psiCpuSomeAvg10: psiAvg10 !== null ? r2(psiAvg10) : null,
      };
    }
    await sleepMs(gateConfig.pollIntervalMs);
  }
}

// --- Statistical core: A/A noise floor, bootstrap CI, outlier flagging, paired verdicts ---

export interface BootstrapCi {
  readonly median: number;
  readonly ciLow: number;
  readonly ciHigh: number;
  readonly resamples: number;
  readonly alpha: number;
}

export function bootstrapMedianCi(
  values: ReadonlyArray<number>,
  seed: number,
  resamples: number = M675_PAIRED_CONFIG.bootstrapResamples,
  alpha: number = M675_PAIRED_CONFIG.bootstrapAlpha
): BootstrapCi {
  if (values.length === 0) {
    return { median: 0, ciLow: 0, ciHigh: 0, resamples, alpha };
  }
  const med = median(values);
  if (values.length === 1) {
    return { median: r4(med), ciLow: r4(med), ciHigh: r4(med), resamples, alpha };
  }
  const rng = seededPrng(seed);
  const n = values.length;
  const bootMedians: number[] = [];
  const sample = new Array<number>(n);
  for (let r = 0; r < resamples; r++) {
    for (let i = 0; i < n; i++) {
      sample[i] = values[Math.floor(rng() * n)]!;
    }
    bootMedians.push(median(sample));
  }
  bootMedians.sort((a, b) => a - b);
  const ciLow = quantile(bootMedians, alpha / 2);
  const ciHigh = quantile(bootMedians, 1 - alpha / 2);
  return {
    median: r4(med),
    ciLow: r4(ciLow),
    ciHigh: r4(ciHigh),
    resamples,
    alpha,
  };
}

export function calibrateNoiseFloorFromAA(
  aaPairedDiffPcts: ReadonlyArray<number>,
  seed: number
): {
  readonly noiseFloorPct: number;
  readonly aaBootstrapCi: BootstrapCi;
  readonly ciHalfWidthPct: number;
} {
  const ci = bootstrapMedianCi(aaPairedDiffPcts, seed);
  const ciHalfWidthPct = r4((ci.ciHigh - ci.ciLow) / 2);
  const noiseFloorPct = r4(
    Math.max(
      M675_VALIDATION_THRESHOLDS.minNoiseFloorPct,
      ciHalfWidthPct * M675_VALIDATION_THRESHOLDS.noiseFloorCiHalfWidthMultiplier
    )
  );
  return { noiseFloorPct, aaBootstrapCi: ci, ciHalfWidthPct };
}

/**
 * Flags unexplained slow outliers (wallMs > multiplier * median(wallMs)) on clean trials
 * while ALWAYS keeping them in the dataset (never excluding on measured time).
 */
export function flagUnexplainedSlowOutliers(
  cleanWallMs: ReadonlyArray<number>,
  multiplier: number = M675_EXCLUSION_RULES.unexplainedSlowOutlierMultiplierOfMedian
): ReadonlyArray<boolean> {
  if (cleanWallMs.length < 3) return cleanWallMs.map(() => false);
  const med = median(cleanWallMs);
  if (med <= 0) return cleanWallMs.map(() => false);
  return cleanWallMs.map((w) => w > med * multiplier);
}

// --- M683-ready Workload-Agnostic Command Runner & Paired Comparison API ---

export interface CommandRunOutput {
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export type OutputCheckerSpec =
  | { readonly type: "exit_zero" }
  | { readonly type: "stdout_contains"; readonly substrings: ReadonlyArray<string> }
  | {
      readonly type: "command";
      readonly command: string;
      readonly args: ReadonlyArray<string>;
      readonly cwd?: string;
    }
  | {
      readonly type: "custom_fn";
      readonly check: (out: CommandRunOutput) => boolean | Promise<boolean>;
    };

export interface ArbitraryCommandSpec {
  readonly id: string;
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
  readonly allocatedCores: number;
  readonly cacheState: M675CacheState;
  readonly lifecyclePhase: M675LifecyclePhase;
  readonly outputChecker?: OutputCheckerSpec;
}

export interface TrialMetrics {
  readonly specId: string;
  readonly wallMs: number;
  readonly cpuUserMs: number;
  readonly cpuSysMs: number;
  readonly totalCpuMs: number;
  readonly peakRssKb: number;
  readonly allocatedCores: number;
  readonly totalCostCoreMs: number;
  readonly exitCode: number | null;
  readonly outputCheckPassed: boolean;
  readonly cacheState: M675CacheState;
  readonly lifecyclePhase: M675LifecyclePhase;
  readonly unexplainedSlowOutlier: boolean;
  readonly interference: InterferenceSummary;
}

export interface PairedAttempt {
  readonly pairIndex: number;
  readonly attemptIndex: number;
  readonly order: "AB" | "BA";
  readonly trialA: TrialMetrics;
  readonly trialB: TrialMetrics;
  readonly excluded: boolean;
  readonly exclusionReasons: ReadonlyArray<string>;
}

export interface MetricChannelSummary {
  readonly medianA: number;
  readonly medianB: number;
  readonly medianPairedDiff: number;
  readonly medianPairedDiffPct: number;
}

export interface FullCostAccounting {
  readonly searchOverheadCoreMs: number;
  readonly cleanTrialsCoreMs: number;
  readonly excludedRerunCoreMs: number;
  readonly totalFullCostCoreMs: number;
  readonly cleanAttemptsCount: number;
  readonly excludedAttemptsCount: number;
}

export interface PairedComparisonResult {
  readonly comparisonId: string;
  readonly seed: number;
  readonly cacheState: M675CacheState;
  readonly lifecyclePhase: M675LifecyclePhase;
  readonly pairsRequested: number;
  readonly cleanPairs: number;
  readonly excludedAttempts: number;
  readonly rerunAttempts: number;
  readonly noiseFloorPct: number;
  readonly allOutputChecksPassed: boolean;
  readonly unexplainedOutlierCountA: number;
  readonly unexplainedOutlierCountB: number;
  readonly latencyBootstrap: BootstrapCi;
  readonly latency: MetricChannelSummary;
  readonly cpuTime: MetricChannelSummary;
  readonly peakMemoryKb: MetricChannelSummary;
  readonly fullCost: FullCostAccounting;
  readonly verdict: M675Verdict;
  readonly verdictReasons: ReadonlyArray<string>;
  readonly attempts: ReadonlyArray<PairedAttempt>;
}

export async function evaluateOutputChecker(
  checker: OutputCheckerSpec | undefined,
  out: CommandRunOutput
): Promise<boolean> {
  if (!checker || checker.type === "exit_zero") {
    return out.exitCode === 0;
  }
  if (checker.type === "stdout_contains") {
    if (out.exitCode !== 0) return false;
    const low = out.stdout.toLowerCase();
    return checker.substrings.every((s) => low.includes(s.toLowerCase()));
  }
  if (checker.type === "command") {
    if (out.exitCode !== 0) return false;
    return await new Promise<boolean>((resolve) => {
      const child = spawn(checker.command, [...checker.args], {
        cwd: checker.cwd,
        stdio: ["pipe", "ignore", "ignore"],
      });
      child.stdin.write(out.stdout);
      child.stdin.end();
      child.on("close", (code) => resolve(code === 0));
      child.on("error", () => resolve(false));
    });
  }
  return await checker.check(out);
}

/**
 * Runs one arbitrary customer/workload command under M675 measurement integrity:
 * core pinning via taskset (when available), continuous /proc interference sampling,
 * explicit cacheState and lifecyclePhase tagging, and customer output verification.
 */
export async function runArbitraryCommandTrial(
  spec: ArbitraryCommandSpec,
  options?: {
    readonly corePlan?: CoreReservationPlan;
    readonly intervalMs?: number;
    readonly rules?: ExclusionRules;
    readonly waitForQuiet?: boolean;
  }
): Promise<TrialMetrics> {
  const corePlan = options?.corePlan ?? planCoreReservation(os.cpus().length, spec.allocatedCores);
  if (options?.waitForQuiet) {
    await waitForQuietHost();
  }

  const spawnCmd = corePlan.tasksetAvailable ? "taskset" : spec.command;
  const spawnArgs = corePlan.tasksetAvailable
    ? ["-c", corePlan.trialCoresSpec, spec.command, ...spec.args]
    : [...spec.args];

  const t0 = performance.now();
  const child = spawn(spawnCmd, spawnArgs, {
    cwd: spec.cwd,
    env: spec.env ? { ...process.env, ...spec.env } : process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  const sampler = startContinuousSampler(child.pid ? [child.pid] : [], {
    intervalMs: options?.intervalMs,
    rules: options?.rules,
  });

  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];
  child.stdout.on("data", (d: Buffer) => stdoutChunks.push(d));
  child.stderr.on("data", (d: Buffer) => stderrChunks.push(d));

  let timedOut = false;
  let timer: NodeJS.Timeout | null = null;
  if (spec.timeoutMs && spec.timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, spec.timeoutMs);
  }

  const exitCode = await new Promise<number | null>((resolve) => {
    child.on("close", (code) => resolve(code));
    child.on("error", () => resolve(-1));
  });
  if (timer) clearTimeout(timer);

  const wallMs = r4(performance.now() - t0);
  const sampled = sampler.stopAndSummarize(wallMs);

  const stdout = Buffer.concat(stdoutChunks).toString("utf8");
  const stderr = Buffer.concat(stderrChunks).toString("utf8");
  const outputCheckPassed =
    !timedOut && (await evaluateOutputChecker(spec.outputChecker, { exitCode, stdout, stderr }));

  const totalCpuMs = r4(sampled.trialCpuUserMs + sampled.trialCpuSysMs);
  const totalCostCoreMs = r4(wallMs * spec.allocatedCores);

  return {
    specId: spec.id,
    wallMs,
    cpuUserMs: sampled.trialCpuUserMs,
    cpuSysMs: sampled.trialCpuSysMs,
    totalCpuMs,
    peakRssKb: sampled.trialPeakRssKb,
    allocatedCores: spec.allocatedCores,
    totalCostCoreMs,
    exitCode,
    outputCheckPassed,
    cacheState: spec.cacheState,
    lifecyclePhase: spec.lifecyclePhase,
    unexplainedSlowOutlier: false,
    interference: sampled.interference,
  };
}

/**
 * Pure verdict computation from paired attempts.
 * Enforces:
 * - Never pools different cache states or lifecycle phases.
 * - Exclusion strictly from interference signals, never wallMs.
 * - BETTER requires whole bootstrap CI strictly beyond -noiseFloorPct AND every output check passing.
 * - Latency, CPU time, peak memory, and full cost (including search + reruns) kept separate.
 */
export function computePairedVerdict(input: {
  readonly comparisonId: string;
  readonly seed: number;
  readonly pairsRequested: number;
  readonly noiseFloorPct: number;
  readonly attempts: ReadonlyArray<PairedAttempt>;
  readonly searchOverheadCoreMs?: number;
  readonly minCleanPairs?: number;
}): PairedComparisonResult {
  if (input.attempts.length === 0) {
    throw new Error("computePairedVerdict requires at least one paired attempt");
  }
  const cacheState = input.attempts[0]!.trialA.cacheState;
  const lifecyclePhase = input.attempts[0]!.trialA.lifecyclePhase;

  for (const att of input.attempts) {
    if (att.trialA.cacheState !== cacheState || att.trialB.cacheState !== cacheState) {
      throw new Error(
        `M675_PROTOCOL_VIOLATION: mixed cache states (${cacheState} vs ${att.trialA.cacheState}/${att.trialB.cacheState}) cannot be pooled`
      );
    }
    if (
      att.trialA.lifecyclePhase !== lifecyclePhase ||
      att.trialB.lifecyclePhase !== lifecyclePhase
    ) {
      throw new Error(
        `M675_PROTOCOL_VIOLATION: mixed lifecycle phases (${lifecyclePhase} vs ${att.trialA.lifecyclePhase}/${att.trialB.lifecyclePhase}) cannot be pooled`
      );
    }
  }

  const clean = input.attempts.filter((a) => !a.excluded);
  const excluded = input.attempts.filter((a) => a.excluded);
  const rerunAttempts = input.attempts.filter((a) => a.attemptIndex > 0).length;

  // Flag unexplained slow outliers on clean trials while keeping them
  const outFlagsA = flagUnexplainedSlowOutliers(clean.map((c) => c.trialA.wallMs));
  const outFlagsB = flagUnexplainedSlowOutliers(clean.map((c) => c.trialB.wallMs));
  const cleanSet = new Map<PairedAttempt, { flagA: boolean; flagB: boolean }>();
  clean.forEach((c, idx) => {
    cleanSet.set(c, { flagA: outFlagsA[idx] ?? false, flagB: outFlagsB[idx] ?? false });
  });

  const annotatedAttempts: PairedAttempt[] = input.attempts.map((att) => {
    const flags = cleanSet.get(att);
    if (!flags) return att;
    return {
      ...att,
      trialA: { ...att.trialA, unexplainedSlowOutlier: flags.flagA },
      trialB: { ...att.trialB, unexplainedSlowOutlier: flags.flagB },
    };
  });

  const minCleanPairs = input.minCleanPairs ?? M675_PAIRED_CONFIG.minCleanPairsForVerdict;

  const cleanWallDiffPcts = clean.map(
    (c) => ((c.trialB.wallMs - c.trialA.wallMs) / Math.max(1e-6, c.trialA.wallMs)) * 100
  );
  const latencyBootstrap = bootstrapMedianCi(cleanWallDiffPcts, input.seed + 7919);

  const summarizeChannel = (getVal: (t: TrialMetrics) => number): MetricChannelSummary => {
    const aVals = clean.map((c) => getVal(c.trialA));
    const bVals = clean.map((c) => getVal(c.trialB));
    const diffs = clean.map((c) => getVal(c.trialB) - getVal(c.trialA));
    const diffPcts = clean.map((c) => {
      const av = getVal(c.trialA);
      const bv = getVal(c.trialB);
      return av > 0 ? ((bv - av) / av) * 100 : 0;
    });
    return {
      medianA: r4(median(aVals)),
      medianB: r4(median(bVals)),
      medianPairedDiff: r4(median(diffs)),
      medianPairedDiffPct: r4(median(diffPcts)),
    };
  };

  const latency = summarizeChannel((t) => t.wallMs);
  const cpuTime = summarizeChannel((t) => t.totalCpuMs);
  const peakMemoryKb = summarizeChannel((t) => t.peakRssKb);

  const searchOverheadCoreMs = r4(input.searchOverheadCoreMs ?? 0);
  const cleanTrialsCoreMs = r4(
    clean.reduce((s, c) => s + c.trialA.totalCostCoreMs + c.trialB.totalCostCoreMs, 0)
  );
  const excludedRerunCoreMs = r4(
    excluded.reduce((s, c) => s + c.trialA.totalCostCoreMs + c.trialB.totalCostCoreMs, 0)
  );
  const fullCost: FullCostAccounting = {
    searchOverheadCoreMs,
    cleanTrialsCoreMs,
    excludedRerunCoreMs,
    totalFullCostCoreMs: r4(searchOverheadCoreMs + cleanTrialsCoreMs + excludedRerunCoreMs),
    cleanAttemptsCount: clean.length,
    excludedAttemptsCount: excluded.length,
  };

  const allOutputChecksPassed =
    clean.length > 0 &&
    clean.every((c) => c.trialA.outputCheckPassed && c.trialB.outputCheckPassed);

  const verdictReasons: string[] = [];
  let verdict: M675Verdict;

  if (clean.length < minCleanPairs) {
    verdict = "INCONCLUSIVE";
    verdictReasons.push(
      `INSUFFICIENT_CLEAN_PAIRS (${clean.length} < ${minCleanPairs})`
    );
  } else if (!allOutputChecksPassed) {
    verdict = "INCONCLUSIVE";
    verdictReasons.push("OUTPUT_CHECK_FAILED_ON_CLEAN_PAIR");
  } else if (latencyBootstrap.ciHigh < -input.noiseFloorPct) {
    verdict = "BETTER";
    verdictReasons.push(
      `CI_ENTIRELY_BELOW_NEG_NOISE_FLOOR ([${latencyBootstrap.ciLow}%, ${latencyBootstrap.ciHigh}%] < -${input.noiseFloorPct}%)`
    );
  } else if (latencyBootstrap.ciLow > input.noiseFloorPct) {
    verdict = "WORSE";
    verdictReasons.push(
      `CI_ENTIRELY_ABOVE_POS_NOISE_FLOOR ([${latencyBootstrap.ciLow}%, ${latencyBootstrap.ciHigh}%] > +${input.noiseFloorPct}%)`
    );
  } else {
    verdict = "NO_CLEAR_DIFFERENCE";
    verdictReasons.push(
      `CI_OVERLAPS_NOISE_FLOOR ([${latencyBootstrap.ciLow}%, ${latencyBootstrap.ciHigh}%] vs +/-${input.noiseFloorPct}%)`
    );
  }

  return {
    comparisonId: input.comparisonId,
    seed: input.seed,
    cacheState,
    lifecyclePhase,
    pairsRequested: input.pairsRequested,
    cleanPairs: clean.length,
    excludedAttempts: excluded.length,
    rerunAttempts,
    noiseFloorPct: input.noiseFloorPct,
    allOutputChecksPassed,
    unexplainedOutlierCountA: outFlagsA.filter(Boolean).length,
    unexplainedOutlierCountB: outFlagsB.filter(Boolean).length,
    latencyBootstrap,
    latency,
    cpuTime,
    peakMemoryKb,
    fullCost,
    verdict,
    verdictReasons,
    attempts: annotatedAttempts,
  };
}

/**
 * Primary M683 entry point: runs a paired, interleaved, seeded-random A/B comparison
 * of two arbitrary customer commands under M675 measurement integrity rules.
 */
export async function runPairedCommandComparison(
  specA: ArbitraryCommandSpec,
  specB: ArbitraryCommandSpec,
  options: {
    readonly comparisonId: string;
    readonly pairs: number;
    readonly seed: number;
    readonly noiseFloorPct: number;
    readonly maxRerunsPerPair?: number;
    readonly searchOverheadCoreMs?: number;
    readonly corePlan?: CoreReservationPlan;
    readonly intervalMs?: number;
    readonly rules?: ExclusionRules;
    readonly waitForQuiet?: boolean;
  }
): Promise<PairedComparisonResult> {
  if (specA.cacheState !== specB.cacheState) {
    throw new Error("M675_PROTOCOL_VIOLATION: specA and specB must share the same cacheState");
  }
  if (specA.lifecyclePhase !== specB.lifecyclePhase) {
    throw new Error("M675_PROTOCOL_VIOLATION: specA and specB must share the same lifecyclePhase");
  }
  const corePlan =
    options.corePlan ??
    planCoreReservation(os.cpus().length, Math.max(specA.allocatedCores, specB.allocatedCores));
  const maxReruns = options.maxRerunsPerPair ?? M675_PAIRED_CONFIG.maxRerunsPerPair;
  const orders = generatePairedOrders(options.pairs, options.seed);
  const attempts: PairedAttempt[] = [];

  for (let p = 0; p < options.pairs; p++) {
    const order = orders[p]!;
    for (let attempt = 0; attempt <= maxReruns; attempt++) {
      if (options.waitForQuiet) {
        await waitForQuietHost();
      }
      const first = order === "AB" ? specA : specB;
      const second = order === "AB" ? specB : specA;

      const tFirst = await runArbitraryCommandTrial(first, {
        corePlan,
        intervalMs: options.intervalMs,
        rules: options.rules,
        waitForQuiet: false,
      });
      const tSecond = await runArbitraryCommandTrial(second, {
        corePlan,
        intervalMs: options.intervalMs,
        rules: options.rules,
        waitForQuiet: false,
      });

      const trialA = order === "AB" ? tFirst : tSecond;
      const trialB = order === "AB" ? tSecond : tFirst;

      const exclusionReasons: string[] = [];
      for (const r of trialA.interference.disturbanceReasons) {
        exclusionReasons.push(`A:${r}`);
      }
      for (const r of trialB.interference.disturbanceReasons) {
        exclusionReasons.push(`B:${r}`);
      }
      const excluded = exclusionReasons.length > 0;

      attempts.push({
        pairIndex: p,
        attemptIndex: attempt,
        order,
        trialA,
        trialB,
        excluded,
        exclusionReasons,
      });

      // Only rerun the disturbed PAIR (never one side); stop once clean
      if (!excluded) break;
    }
  }

  return computePairedVerdict({
    comparisonId: options.comparisonId,
    seed: options.seed,
    pairsRequested: options.pairs,
    noiseFloorPct: options.noiseFloorPct,
    attempts,
    searchOverheadCoreMs: options.searchOverheadCoreMs,
  });
}

// --- Offline re-analysis of M670 and M676 using only recorded data ---

export interface M675OfflineReanalysis {
  readonly m670: {
    readonly totalHeldOutCases: number;
    readonly contaminatedBlocksRecorded: number;
    readonly casesWithMixedCacheStatePromptReuse: number;
    readonly casesLostToNoiseInOriginalReceipt: number;
    readonly note: string;
  };
  readonly m676: {
    readonly totalRawPartBTrials: number;
    readonly originallyExcludedTrials: number;
    readonly additionallyFlaggedByM675PostTrialExtCpuRule: number;
    readonly additionallyFlaggedTrialIds: ReadonlyArray<string>;
    readonly unexplainedSlowOutliersFlaggedInCleanHeldOut: ReadonlyArray<{
      readonly configId: string;
      readonly repeatIndex: number;
      readonly wallMs: number;
      readonly configMedianWallMs: number;
      readonly ratioToMedian: number;
    }>;
    readonly missingDuringTrialSignalsNote: string;
  };
}

interface M670ReceiptMinimal {
  readonly contaminatedBlocks?: ReadonlyArray<unknown>;
  readonly heldOutCases?: ReadonlyArray<{
    readonly modelId: string;
    readonly status?: string;
    readonly verdict?: string;
    readonly contaminated?: boolean;
  }>;
}

export function reanalyzeM670AndM676Offline(
  m670Receipt: M670ReceiptMinimal,
  m676Receipt: M676Receipt
): M675OfflineReanalysis {
  const m670Cases = m670Receipt.heldOutCases ?? [];
  const contaminatedBlocks = m670Receipt.contaminatedBlocks?.length ?? 0;
  const noisyCases = m670Cases.filter(
    (c) => c.contaminated === true || /NOIS|CONTAM|INCONCL/i.test(String(c.status ?? c.verdict ?? ""))
  ).length;

  const rawPartB = m676Receipt.cpuLiveScaleBreakdown.rawPartBTrials ?? [];
  const originallyExcluded = rawPartB.filter((t) => t.excluded).length;

  // Check what M675's stricter external CPU threshold (> 150% vs M676's > 300%)
  // would flag on M676's recorded post-trial externalCpuPctAfter (only recorded data!)
  const additionallyFlagged: string[] = [];
  for (const t of rawPartB) {
    if (
      !t.excluded &&
      (t.externalCpuPctAfter > M675_EXCLUSION_RULES.maxExternalCpuPct ||
        t.externalCpuPctBefore > M675_EXCLUSION_RULES.maxExternalCpuPct)
    ) {
      additionallyFlagged.push(
        `${t.configId}#r${t.repeatIndex} (before=${t.externalCpuPctBefore}%, after=${t.externalCpuPctAfter}%)`
      );
    }
  }

  // Flag unexplained slow outliers among M676's clean held-out trials (kept, never excluded)
  const cleanHeldOutByConfig = new Map<string, Array<{ repeatIndex: number; wallMs: number }>>();
  for (const t of rawPartB) {
    if (t.split === "held_out" && !t.excluded) {
      const arr = cleanHeldOutByConfig.get(t.configId) ?? [];
      arr.push({ repeatIndex: t.repeatIndex, wallMs: t.wallMs });
      cleanHeldOutByConfig.set(t.configId, arr);
    }
  }
  const outliers: Array<{
    readonly configId: string;
    readonly repeatIndex: number;
    readonly wallMs: number;
    readonly configMedianWallMs: number;
    readonly ratioToMedian: number;
  }> = [];
  for (const [configId, trials] of cleanHeldOutByConfig.entries()) {
    const walls = trials.map((t) => t.wallMs);
    const med = median(walls);
    const flags = flagUnexplainedSlowOutliers(walls);
    trials.forEach((t, idx) => {
      if (flags[idx]) {
        outliers.push({
          configId,
          repeatIndex: t.repeatIndex,
          wallMs: r2(t.wallMs),
          configMedianWallMs: r2(med),
          ratioToMedian: r2(t.wallMs / Math.max(1e-6, med)),
        });
      }
    });
  }

  return {
    m670: {
      totalHeldOutCases: m670Cases.length,
      contaminatedBlocksRecorded: contaminatedBlocks,
      casesWithMixedCacheStatePromptReuse: m670Cases.length,
      casesLostToNoiseInOriginalReceipt: noisyCases,
      note: "M670 recorded 1-minute loadavg and post-block offender snapshots but did not record continuous 50-100 ms external CPU, steal, or PSI during trials; M675 would have rejected pooling repeat 0 (NEW_INPUT) with repeats 1-2 (REPEATED_INPUT) in all held-out cases.",
    },
    m676: {
      totalRawPartBTrials: rawPartB.length,
      originallyExcludedTrials: originallyExcluded,
      additionallyFlaggedByM675PostTrialExtCpuRule: additionallyFlagged.length,
      additionallyFlaggedTrialIds: additionallyFlagged,
      unexplainedSlowOutliersFlaggedInCleanHeldOut: outliers,
      missingDuringTrialSignalsNote:
        "M676 recorded only before/after externalCpuPct and load1, not continuous during-trial samples, steal, or PSI; therefore mid-trial interference bursts (such as ho_qwen05_t8_b512_w1_med repeat 1 at 5289 ms) cannot be proven external retroactively and appear only as unexplained slow outliers or post-trial threshold flags where recorded data exists.",
    },
  };
}

// --- M675 Receipt Schema & Verification ---

export interface M675Part1ValidationReceipt {
  readonly calibrationNoiseFloorPct: number;
  readonly calibrationCiHalfWidthPct: number;
  readonly aaComparisonsRun: number;
  readonly aaFalseWins: number;
  readonly aaFalseWinRate: number;
  readonly aaCleanSurvivalRate: number;
  readonly aaPassed: boolean;
  readonly injectedSlowdownComparisonsRun: number;
  readonly injectedSlowdownDetected: number;
  readonly injectedSlowdownDetectionRate: number;
  readonly injectedSpeedupVerdict: M675Verdict;
  readonly injectedSlowdownPassed: boolean;
  readonly injectedLoadTrialsRun: number;
  readonly injectedLoadFlagged: number;
  readonly injectedLoadFlagRate: number;
  readonly cleanControlTrialsRun: number;
  readonly cleanControlFalseFlagged: number;
  readonly cleanControlFalseFlagRate: number;
  readonly injectedLoadPassed: boolean;
  readonly medianSamplerOverheadPct: number;
  readonly p95SamplerOverheadPct: number;
  readonly samplerOverheadPassed: boolean;
  readonly overallValidationPassed: boolean;
  readonly aaSummaryRows: ReadonlyArray<{
    readonly comparisonId: string;
    readonly seed: number;
    readonly cleanPairs: number;
    readonly excludedAttempts: number;
    readonly rerunAttempts: number;
    readonly medianDiffPct: number;
    readonly ciLowPct: number;
    readonly ciHighPct: number;
    readonly verdict: M675Verdict;
  }>;
  readonly slowdownSummaryRows: ReadonlyArray<{
    readonly comparisonId: string;
    readonly seed: number;
    readonly cleanPairs: number;
    readonly excludedAttempts: number;
    readonly rerunAttempts: number;
    readonly medianDiffPct: number;
    readonly ciLowPct: number;
    readonly ciHighPct: number;
    readonly allOutputChecksPassed: boolean;
    readonly verdict: M675Verdict;
  }>;
}

export interface M675RetestTrialRecord {
  readonly configId: string;
  readonly modelId: string;
  readonly task: string;
  readonly threads: number;
  readonly batch: number;
  readonly workers: number;
  readonly repeatIndex: number;
  readonly attemptIndex: number;
  readonly cacheState: M675CacheState;
  readonly lifecyclePhase: M675LifecyclePhase;
  readonly wallMs: number;
  readonly promptMs: number;
  readonly generationMs: number;
  readonly coordinationSyncMs: number;
  readonly promptTokens: number;
  readonly genTokens: number;
  readonly cacheTokens: number;
  readonly totalCpuMs: number;
  readonly peakRssKbTotal: number;
  readonly qualityPassAllWorkers: boolean;
  readonly excluded: boolean;
  readonly exclusionReasons: ReadonlyArray<string>;
  readonly unexplainedSlowOutlier: boolean;
  readonly interference: InterferenceSummary;
}

export interface M675Part2RetestReceipt {
  readonly modelCodeUnchangedFromM676: true;
  readonly parametersUnchangedFromM676: M676MultiscaleParams;
  readonly cacheState: "NEW_INPUT";
  readonly lifecyclePhase: "STEADY_STATE";
  readonly configsRequested: number;
  readonly cleanConfigs: number;
  readonly cleanConfigSurvivalRate: number;
  readonly totalAttempts: number;
  readonly excludedAttempts: number;
  readonly rerunAttempts: number;
  readonly excludedAttemptDetails: ReadonlyArray<{
    readonly configId: string;
    readonly repeatIndex: number;
    readonly attemptIndex: number;
    readonly reasons: ReadonlyArray<string>;
  }>;
  readonly heldOutAggregates: ReadonlyArray<M676ConfigAggregate>;
  readonly rawTrials: ReadonlyArray<M675RetestTrialRecord>;
  readonly evaluation: {
    readonly multiscale: M676ModelEvaluation;
    readonly constantShareBaseline: M676ModelEvaluation;
    readonly plainRooflineBaseline: M676ModelEvaluation;
  };
  readonly thresholdVerdicts: {
    readonly cleanSurvivalPassed: boolean;
    readonly heldOutWallMapePassed: boolean;
    readonly beatsPlainRooflineBy5PtsPassed: boolean;
    readonly beatsConstantShareBy5PtsPassed: boolean;
    readonly heldOutPhaseMeanMapePassed: boolean;
    readonly dominantPhaseAccuracyPassed: boolean;
    readonly improvementOverPlainRooflinePctPts: number;
    readonly improvementOverConstantSharePctPts: number;
    readonly overallRetestVerdict: M675RetestVerdict;
    readonly m677DefaultModel: "M676_MULTISCALE_WASTE_MODEL" | "PLAIN_ROOFLINE";
  };
}

export interface M675Receipt {
  readonly receiptKind: "SHIYAN_M675_MEASUREMENT_INTEGRITY_RECEIPT_V1";
  readonly milestone: typeof M675_MILESTONE;
  readonly protocolFreezeCommit: string;
  readonly protocolSha256: typeof M675_PROTOCOL_SHA256;
  readonly substrate: typeof M675_BOUNDARY.substrate;
  readonly gpuTpuStatus: typeof M675_BOUNDARY.gpuTpuStatus;
  readonly virtualSiliconStatus: typeof M675_BOUNDARY.virtualSiliconStatus;
  readonly customerSavingsStatus: typeof M675_BOUNDARY.customerSavingsStatus;
  readonly physicalBoardStatus: typeof M675_BOUNDARY.physicalBoardStatus;
  readonly honestyFooter: typeof M675_BOUNDARY.honestyFooter;
  readonly host: {
    readonly hostname: string;
    readonly platform: string;
    readonly release: string;
    readonly arch: string;
    readonly cpuModel: string;
    readonly cpuCount: number;
    readonly coreReservation: CoreReservationPlan;
    readonly harnessPinned: boolean;
    readonly psiCpuAvailable: boolean;
    readonly procStatStealAvailable: boolean;
    readonly dateIso: string;
  };
  readonly elapsedMeasurementSec: number;
  readonly part1Validation: M675Part1ValidationReceipt;
  readonly part2M676Retest: M675Part2RetestReceipt;
  readonly offlineReanalysis: M675OfflineReanalysis;
  readonly receiptSha256: string;
}

export function loadM675Receipt(rootDir = process.cwd()): M675Receipt {
  const p = path.join(
    rootDir,
    "src/lib/autonomous-heterogeneous-compute/receipts/m675-measurement-integrity-receipt.json"
  );
  return JSON.parse(readFileSync(p, "utf8")) as M675Receipt;
}

export function verifyM675ReceiptSeal(receipt: M675Receipt): boolean {
  const { receiptSha256, ...body } = receipt;
  return sha256Canonical(body) === receiptSha256;
}
