/**
 * AR-6.1 Amendment A: a controlled depth-selection experiment, stacked on AR-6.1 without changing it. Five conditions on
 * the AR-6.1 unseen task distribution (same 13 sizes, fresh inputs and seeds): (1) memory-only (AR-6.1's definition,
 * unchanged); (2) current chooser (AR-6.1's complete arm, unchanged: routing-ar61 adapter + tetrahedral chooser + AR-6
 * recursion + durable .self()); (3) forced depth (inline / w4 / w8 on every evaluation task: the oracle and a
 * diagnostic, never a candidate); (4) the adaptive chooser (depth-chooser-ar61a.ts, a new separate module) that learns
 * ONLY on a separate development task set and is frozen before evaluation; (5) the restart test: P2 is a fresh OS
 * process that loads only the durable .self() files. Real execution on a general-purpose CPU; no GPU; not 4D-SCP
 * hardware. Level 4 is not modified (ROE imported read-only).
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, sortKeys } from "../hash";
import { ALLOCATIONS_AR5, BOUND_RULE_AR5, LOGICAL_CORES_AR5, PRICE_RULE_AR5, WORKER_HEAP_LIMIT_MB_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, loadAverageAR5, machineBusySecondsAR5, peakRssBytesAR5, priceAR5, processCpuSecondsAR5, resetPeakRssAR5, wallOfPhasesAR5, type AllocationIdAR5, type PhasesAR5 } from "./dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, splitmix32, unitsOf } from "./kernels-ar5";
import { MEMORY_BUDGET_RULE_AR5, POLICY_RULE_AR5, WORK_RULE_AR5, boundNsAR5, decideAR5, encodeOutcomeAR5, type ConstantsAR5, type DecisionAR5, type OutcomeAR5 } from "./policy-ar5";
import { CALIBRATION_RULE_AR5, MEASUREMENT_RULE_AR5, NOISE_RULE_AR5, memoryBudgetAR5, memoryEventsSummaryAR5, prepareJobsAR5, runCalibrationAR5, type RoundNoiseAR5, type TrialAR5 } from "./demo-ar5";
import { INSTANCE_RECALL_RULE_AR5A, InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import type { JobAR5 } from "./suite-ar5";
import { MAPPING_AR6, MAPPING_DISCLOSURE_AR6, MeterAR3, admittedRecordIdsAR6, delegationGateAR6, experienceWriteGateAR6, recordIdAR6 } from "./agents-ar6";
import { ROE_MAPPING_AR6, ROE_SOURCE_AR6, roeCompareAR6, type RoeDecisionAR6 } from "./roe-adapter-ar6";
import { DURABLE_RULE_AR6, calibrationRecordAR6, loadDurableAR6, persistDurableAR6, type DurableCalibrationAR6, type PersistResultAR6 } from "./durable-ar6";
import { LEVEL4_IMPORTED_AR6, type StartEvidenceAR6 } from "./demo-ar6";
import { ADAPTER_RULE_AR61, CHOOSER_SOURCE_AR61, COMBINE_RULE_AR61, MAPPING_RULE_AR61, routeAR61, type AdapterAnchorsAR61, type RouteAR61 } from "./routing-ar61";
import { AR61_CALIBRATION_PATH, AR61_FIXTURE_PATH, AR61_P1_PATH, AR61_PREREG_PATH, REUSED_FILES_AR61, SEALED_FILES_AR61, STRATEGIC_FIELDS_AR61, bootstrapCIAR61, frozenRecallAR61, level4TreeAR61, machineInventoryAR61, runProbesAR61, unseenVerificationAR61, type ProcessRunAR61 } from "./demo-ar61";
import { ADAPTIVE_DURABLE_RULE_AR61A, ADAPTIVE_SCHEMA_AR61A, CELL_RULE_AR61A, CHOOSER_RULE_AR61A, CONFIDENCE_RULE_AR61A, DEPTHS_AR61A, DepthChooserAR61A, N_EXPLORE_AR61A, SD_FLOOR_FRACTION_AR61A, UNSEEN_CELL_CONFIDENCE_AR61A, cellKeyAR61A, loadAdaptiveAR61A, persistAdaptiveAR61A, policySha256AR61A, type AdaptivePersistAR61A, type DepthAR61A, type PickAR61A } from "./depth-chooser-ar61a";
import { BOOTSTRAP_RESAMPLES_AR61A, BOOTSTRAP_SEEDS_AR61A, CALIBRATION_JOBS_AR61A, CALIBRATION_SEEDS_AR61A, CALIBRATION_TRIALS_AR61A, CALIBRATION_WARMUPS_AR61A, DEV_ROUNDS_AR61A, DEV_SEEDS_AR61A, DEV_SEED_BASE_AR61A, EVAL_ROUNDS_AR61A, EVAL_SEEDS_AR61A, EVAL_SEED_BASE_AR61A, ORDER_SEED_AR61A, OTHER_SEEDS_AR61A, SMOKE_DEV_ROUNDS_AR61A, SMOKE_EVAL_ROUNDS_AR61A, SMOKE_SEEDS_AR61A, TAKEN_NUMBERS_AR61A, TASK_SEED_STEP_AR61A, TASK_SPECS_AR61A, WALL_BUDGET_SECONDS_AR61A, WARMUP_ROUNDS_AR61A, jobsForAR61A, type SuiteAR61A } from "./suite-ar61a";

export const AR61A_PREREG_PATH = "fixtures/capability/ar-6.1a-prereg.json";
export const AR61A_CALIBRATION_PATH = "fixtures/capability/ar-6.1a-calibration.json";
export const AR61A_P1_PATH = "fixtures/capability/ar-6.1a-p1.json";
export const AR61A_DURABLE_SNAPSHOT_PATHS = {
  current: "fixtures/capability/ar-6.1a-durable-current.json",
  "memory-only": "fixtures/capability/ar-6.1a-durable-memory-only.json",
  adaptive: "fixtures/capability/ar-6.1a-durable-adaptive.json",
} as const;
export const AR61A_FIXTURE_PATH = "fixtures/capability/ar-6.1a.json";
export const AR61A_BASE_COMMIT = "681d9cefa1419fa5f3f27fbcb8d45b94720a9aef";
/** The AR-6.1 head this amendment stacks on (every AR-6.1 file byte-identical to it). */
export const AR61_HEAD_AR61A = "bf933022fc4d33ed30804b39229d0d197a5273c3";
export const AR61A_NAME = "AR-6.1 Amendment A — Controlled depth-selection experiment";
export const AR61A_QUESTION =
  "On the AR-6.1 unseen task distribution (fresh inputs and seeds), with equal job sets, core cap and accounting for every arm, does an adaptive depth chooser that learns only on a separate development task set, is frozen before evaluation and survives a clean OS restart through durable .self() alone, cost less in total than memory-only and than the current (AR-6.1) chooser, overall and after restart, while staying shallow when shallow is cheapest, going deeper when deeper is cheapest, and keeping its confidence calibrated?";

export const SEALED_FILES_AR61A = [
  "src/lib/capability/engine/agent-runtime/suite-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/depth-chooser-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar61a.ts",
  "scripts/agent-runtime-ar61a.ts",
] as const;
export const REUSED_FILES_AR61A = [...SEALED_FILES_AR61, ...REUSED_FILES_AR61] as const;

export const SYSTEMS_AR61A = ["memory-only", "current", "adaptive", "inline", "w4", "w8"] as const;
export type SystemAR61A = (typeof SYSTEMS_AR61A)[number];
export const DEV_SYSTEMS_AR61A = ["memory-only", "current", "adaptive"] as const;
export const FORCED_AR61A = ["inline", "w4", "w8"] as const;
export const DURABLE_ARMS_AR61A = ["memory-only", "current", "adaptive"] as const;
export type DurableArmAR61A = (typeof DURABLE_ARMS_AR61A)[number];
type AR6Arm = "memory-only" | "current";
const AR6_ARMS = ["memory-only", "current"] as const;

// ---------------------------------------------------------------------------
// Sealed data the investigation and the derivation read (file sha256 pinned)

export const SOURCES_AR61A = {
  ar61Prereg: { path: AR61_PREREG_PATH, sha256: "b03a151fdd15ab2467f5cfea00119f8707b4f8b0f591bec023a801b67d4c16a4" },
  ar61Calibration: { path: AR61_CALIBRATION_PATH, sha256: "8b82047d66b27fa5d18e041273cfde0e5711450b8d00c51562b62a734ab081e0" },
  ar61P1: { path: AR61_P1_PATH, sha256: "44b961b2d70402e87291535f2d5929daf6b1fec816156d9096bd9127516eb991" },
  ar61Final: { path: AR61_FIXTURE_PATH, sha256: "ff146bf5c7bc44ad01c527117f5ca690910528a73234670469d688f54912fa4d" },
  ar6P1: { path: "fixtures/capability/ar-6-p1.json", sha256: "55686aed725e2856d4066770563094170a67b976bac6ef386c2167a50a380b5d" },
  ar6Final: { path: "fixtures/capability/ar-6.json", sha256: "0ef2f9814201a047c011f7ae2bce89e986d5d178aec52122f7c9af117f7a921c" },
  ar5a: { path: "fixtures/capability/ar-5a.json", sha256: "591a206c9a917d855be2609eaa60d64c54df22814d0a1f29fd10138ff7e886c3" },
} as const;
type SourceKey = keyof typeof SOURCES_AR61A;
const cache = new Map<string, unknown>();
function source<T>(root: string, key: SourceKey): T {
  if (cache.has(key)) return cache.get(key) as T;
  const s = SOURCES_AR61A[key];
  const text = readFileSync(join(root, s.path), "utf8");
  if (sha256Text(text) !== s.sha256) throw new Error(`${s.path} does not carry the pinned sha256`);
  const v = JSON.parse(text) as T;
  cache.set(key, v);
  return v;
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const median = (xs: readonly number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length === 0 ? NaN : s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const quantile = (xs: readonly number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]!; };
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const countBy = <T,>(xs: readonly T[], f: (x: T) => string) => { const o: Record<string, number> = {}; for (const x of xs) { const k = f(x); o[k] = (o[k] ?? 0) + 1; } return o; };
/** Oracle = argmin of the three forced-depth costs of the same instance (ties: shallower). */
export const oracleOfAR61A = (c: Record<DepthAR61A, number>): DepthAR61A => DEPTHS_AR61A.reduce((b, d) => (c[d] < c[b] ? d : b), "inline" as DepthAR61A);

// ---------------------------------------------------------------------------
// Investigation (recorded in the preregistration; sealed fixtures only; numbers recomputed by the check)

type AnyTrial = { stage: string; job: string; system?: string; arm?: string; allocation: string; cost: number; process?: number; globalRound?: number; round: number; durable?: { route?: { problem: Record<string, number>; initialDepth: number; finalDepth: number; adjust: { action: string } | null; expected: Record<DepthAR61A, number>; n: number } | null } | null };
function oracleTable(trials: readonly AnyTrial[]) {
  const fx = new Map<string, Partial<Record<DepthAR61A, number>>>();
  for (const t of trials) {
    const sys = t.system ?? t.arm;
    if (t.stage !== "measured" || !(DEPTHS_AR61A as readonly string[]).includes(sys ?? "")) continue;
    const key = `${t.process ?? 0}|${t.globalRound ?? t.round}|${t.job}`;
    (fx.get(key) ?? fx.set(key, {}).get(key)!)[sys as DepthAR61A] = t.cost;
  }
  return fx;
}
function oracleSummary(trials: readonly AnyTrial[]) {
  const fx = oracleTable(trials);
  const perJob: Record<string, { oracle: Record<string, number>; mean: Record<DepthAR61A, number>; deeperGainVsInline: number; inline: number; oracleCost: number }> = {};
  const acc: Record<string, { o: Record<string, number>; c: Record<DepthAR61A, number[]>; gain: number; inline: number; best: number }> = {};
  for (const [key, c] of fx) {
    if (DEPTHS_AR61A.some((d) => c[d] === undefined)) continue;
    const job = key.split("|")[2]!;
    const cc = c as Record<DepthAR61A, number>;
    const o = oracleOfAR61A(cc);
    const a = (acc[job] ??= { o: {}, c: { inline: [], w4: [], w8: [] }, gain: 0, inline: 0, best: 0 });
    a.o[o] = (a.o[o] ?? 0) + 1;
    for (const d of DEPTHS_AR61A) a.c[d].push(cc[d]);
    a.gain += cc.inline - cc[o]; a.inline += cc.inline; a.best += cc[o];
  }
  for (const job of Object.keys(acc).sort()) { const a = acc[job]!; perJob[job] = { oracle: a.o, mean: { inline: r4(sum(a.c.inline) / a.c.inline.length), w4: r4(sum(a.c.w4) / a.c.w4.length), w8: r4(sum(a.c.w8) / a.c.w8.length) }, deeperGainVsInline: r4(a.gain), inline: r4(a.inline), oracleCost: r4(a.best) }; }
  const overall: Record<string, number> = {};
  for (const a of Object.values(acc)) for (const [k, v] of Object.entries(a.o)) overall[k] = (overall[k] ?? 0) + v;
  const bestFixedPerJob = sum(Object.values(acc).map((a) => Math.min(...DEPTHS_AR61A.map((d) => sum(a.c[d])))));
  return { instances: sum(Object.values(overall)), oracle: overall, perJob, sumInline: r4(sum(Object.values(acc).map((a) => a.inline))), sumOracle: r4(sum(Object.values(acc).map((a) => a.best))), sumBestFixedPerJob: r4(bestFixedPerJob), fx };
}

export function investigationAR61A(root: string) {
  type P = { trials: AnyTrial[] };
  const p1 = source<P>(root, "ar61P1"), fin = source<{ p2: P }>(root, "ar61Final");
  const trials = [...p1.trials, ...fin.p2.trials].filter((t) => t.stage === "measured");
  const comp = trials.filter((t) => t.system === "complete");
  const route = (t: AnyTrial) => t.durable!.route!;
  const score = (t: AnyTrial) => 0.45 * route(t).problem.complexity! + 0.35 * route(t).problem.uncertainty! + 0.2 * route(t).problem.expectedValue!;
  const scores = comp.map(score);
  const range = (k: string) => { const v = comp.map((t) => route(t).problem[k]!); return { min: r4(Math.min(...v)), max: r4(Math.max(...v)), median: r4(median(v)) }; };
  const jobs = [...new Set(comp.map((t) => t.job))].sort();
  const perJobChooser = Object.fromEntries(jobs.map((j) => { const rows = comp.filter((t) => t.job === j); const mode = (f: (t: AnyTrial) => number) => Number(Object.entries(countBy(rows, (t) => String(f(t)))).sort((a, b) => b[1] - a[1])[0]![0]); return [j, { medianScore: r4(median(rows.map(score))), modalInitialDepth: mode((t) => route(t).initialDepth), modalFinalDepth: mode((t) => route(t).finalDepth) }]; }));
  const os = oracleSummary(trials);
  let agree = 0, n = 0, completeAcc = 0, memAcc = 0, memN = 0;
  const rel: number[] = [];
  for (const t of comp) {
    const c = os.fx.get(`${t.process}|${t.globalRound}|${t.job}`);
    if (!c || DEPTHS_AR61A.some((d) => c[d] === undefined)) continue;
    const cc = c as Record<DepthAR61A, number>;
    const e = route(t).expected;
    const pa = DEPTHS_AR61A.reduce((b, d) => (e[d] < e[b] ? d : b), "inline" as DepthAR61A);
    const o = oracleOfAR61A(cc);
    n += 1; if (pa === o) agree += 1; if (t.allocation === o) completeAcc += 1;
    for (const d of DEPTHS_AR61A) rel.push(Math.abs(e[d] - cc[d]) / cc[d]);
  }
  for (const t of trials.filter((x) => x.system === "memory-only")) { const c = os.fx.get(`${t.process}|${t.globalRound}|${t.job}`); if (!c) continue; memN += 1; if (t.allocation === oracleOfAR61A(c as Record<DepthAR61A, number>)) memAcc += 1; }
  const ar6 = [...source<P>(root, "ar6P1").trials, ...source<{ p2: P }>(root, "ar6Final").p2.trials];
  const ar5a = source<P>(root, "ar5a").trials;
  const strip = (s: ReturnType<typeof oracleSummary>) => ({ instances: s.instances, oracle: s.oracle, sumInline: s.sumInline, sumOracle: s.sumOracle, sumBestFixedPerJob: s.sumBestFixedPerJob, deeperGainVsInlinePerJob: Object.fromEntries(Object.entries(s.perJob).map(([j, v]) => [j, v.deeperGainVsInline])) });
  return {
    sources: SOURCES_AR61A,
    microBias: {
      completeDecisions: comp.length,
      chooserScore: { min: r4(Math.min(...scores)), max: r4(Math.max(...scores)), median: r4(median(scores)), atLeast04: scores.filter((s) => s >= 0.4).length, atLeast07: scores.filter((s) => s >= 0.7).length },
      initialDepth: countBy(comp, (t) => String(route(t).initialDepth)), finalDepth: countBy(comp, (t) => String(route(t).finalDepth)),
      actions: countBy(comp, (t) => route(t).adjust?.action ?? "none"),
      contractedFromDeeper: comp.filter((t) => route(t).initialDepth >= 2 && route(t).adjust?.action === "contract").length,
      withMemory: comp.filter((t) => route(t).n >= 1).length,
      adapterInputRanges: { complexity: range("complexity"), uncertainty: range("uncertainty"), expectedValue: range("expectedValue") },
      perJob: perJobChooser,
      finding: "Weights 0.45 / 0.35 / 0.20 with thresholds 0.4 / 0.7: the adapter's complexity sits mostly below 0.65 and expectedValue at 0 (median), so most initial depths are 1; uncertainty = 1 / (1 + n) is about 0.03 once memory exists (n >= 1), below CONTRACT_UNCERTAINTY_BELOW = 0.5, so adjustDepth contracts every clean deeper start to depth 1. The Micro bias comes from the contraction rule meeting a memory-derived uncertainty that is always low, not from the cost data.",
    },
    predictionConfidence: { adapterArgminMatchesOracle: { agree, n, rate: r4(agree / n) }, expectedCostRelativeError: { median: r4(median(rel)), p90: r4(quantile(rel, 0.9)) }, completePickMatchesOracle: { hits: completeAcc, n }, memoryOnlyPickMatchesOracle: { hits: memAcc, n: memN } },
    deeperPaidOff: { ar61: { instances: os.instances, oracle: os.oracle, perJob: os.perJob, sumInline: os.sumInline, sumOracle: os.sumOracle, sumBestFixedPerJob: os.sumBestFixedPerJob }, ar6: strip(oracleSummary(ar6)), ar5a: strip(oracleSummary(ar5a)) },
    rule: "Oracle per instance = argmin of the inline / w4 / w8 costs measured on the same inputs in the same round (ties: shallower). Gains are inline cost minus oracle cost summed per job. AR-6.1: both processes' fixed arms (2 x 76 rounds x 13 jobs); AR-6: both processes; AR-5a: its single process (field `arm`).",
  };
}

// ---------------------------------------------------------------------------
// Round-count derivation (declared formula; AR-6.1 sealed data; nothing fitted to Amendment A)

export const DERIVATION_RULE_AR61A =
  "Evaluation rounds per segment R (declared formula, AR-6.1 sealed fixtures, sha256 pinned). w(j, s) = mean measured trial wall of job j under AR-6.1 system s (both processes); the adaptive arm's development trial wall = mean of w(j, inline), w(j, w4), w(j, w8) (exploration), its evaluation trial wall = w(j, a*) with a* the depth of lowest AR-6.1 mean cost; memory-only = w(j, memory-only), current = w(j, complete). k = mean over AR-6.1 measured rounds of (round wall / sum of its trial walls); prep = mean AR-6.1 round preparation seconds; dev round = prep + k x sum_j (memory-only + current + adaptive-dev); eval round = prep + k x sum_j (memory-only + current + adaptive-eval + inline + w4 + w8). Process overhead = AR-6.1 P1 and P2 elapsed minus their rounds and the adaptation-only calibration wall (summed over both); P0 = AR-6.1 P0 elapsed. R = floor((B - P0 - overheads - (1 + D) x dev round - eval round) / (2 x eval round)) with B = WALL_BUDGET_SECONDS (3000 s, inside the brief's ~60 min cap) and D = 24 development rounds (a priori).";

export function deriveAR61A(root: string) {
  type L = { spawnedAt: string; exitedAt: string };
  type Raw = { trials: { stage: string; job: string; system: string; wall: number; cost: number; round: number }[]; rounds: { stage: string; round: number; wallSeconds: number; preparationSeconds: number }[]; adaptive_calibration: { learningWall: number } };
  const p1 = source<Raw & { launch: L }>(root, "ar61P1"), fin = source<{ p2: Raw; launches: { p2: L } }>(root, "ar61Final"), cal = source<{ launch: L }>(root, "ar61Calibration");
  const walls = new Map<string, number[]>(), costs = new Map<string, number[]>();
  const ratios: number[] = [], preps: number[] = [];
  for (const pr of [p1, fin.p2]) {
    const byRound = new Map<number, number>();
    for (const t of pr.trials) if (t.stage === "measured") {
      const k = `${t.job}|${t.system}`;
      (walls.get(k) ?? walls.set(k, []).get(k)!).push(t.wall);
      (costs.get(k) ?? costs.set(k, []).get(k)!).push(t.cost);
      byRound.set(t.round, (byRound.get(t.round) ?? 0) + t.wall);
    }
    for (const r of pr.rounds) if (r.stage === "measured") { ratios.push(r.wallSeconds / byRound.get(r.round)!); preps.push(r.preparationSeconds); }
  }
  const w = (j: string, s: string) => { const v = walls.get(`${j}|${s}`); if (!v) throw new Error(`no AR-6.1 walls for ${j} ${s}`); return sum(v) / v.length; };
  const c = (j: string, s: string) => { const v = costs.get(`${j}|${s}`)!; return sum(v) / v.length; };
  const k = sum(ratios) / ratios.length, prep = sum(preps) / preps.length;
  const elapsed = (l: L) => (Date.parse(l.exitedAt) - Date.parse(l.spawnedAt)) / 1000;
  const overheadOf = (pr: Raw, l: L) => elapsed(l) - pr.rounds.reduce((s, r) => s + r.wallSeconds + r.preparationSeconds, 0) - pr.adaptive_calibration.learningWall;
  const overheads = [overheadOf(p1, p1.launch), overheadOf(fin.p2, fin.launches.p2)];
  const p0Seconds = elapsed(cal.launch);
  const perJob = TASK_SPECS_AR61A.map((s) => {
    const best = DEPTHS_AR61A.reduce((b, d) => (c(s.id, d) < c(s.id, b) ? d : b), "inline" as DepthAR61A);
    const dev = w(s.id, "memory-only") + w(s.id, "complete") + (w(s.id, "inline") + w(s.id, "w4") + w(s.id, "w8")) / 3;
    const ev = w(s.id, "memory-only") + w(s.id, "complete") + w(s.id, best) + w(s.id, "inline") + w(s.id, "w4") + w(s.id, "w8");
    return { id: s.id, bestDepthAR61: best, devTrialWall: dev, evalTrialWall: ev };
  });
  const devRound = prep + k * sum(perJob.map((j) => j.devTrialWall));
  const evalRound = prep + k * sum(perJob.map((j) => j.evalTrialWall));
  const evalRounds = Math.floor((WALL_BUDGET_SECONDS_AR61A - p0Seconds - sum(overheads) - (1 + DEV_ROUNDS_AR61A) * devRound - evalRound) / (2 * evalRound));
  const predictedSeconds = p0Seconds + sum(overheads) + (1 + DEV_ROUNDS_AR61A) * devRound + (1 + 2 * evalRounds) * evalRound;
  return { sources: { p1: SOURCES_AR61A.ar61P1, final: SOURCES_AR61A.ar61Final, calibration: SOURCES_AR61A.ar61Calibration }, k, prepSeconds: prep, overheadSeconds: overheads, p0Seconds, devRoundSeconds: devRound, evalRoundSeconds: evalRound, budgetSeconds: WALL_BUDGET_SECONDS_AR61A, devRounds: DEV_ROUNDS_AR61A, evalRounds, predictedSeconds, perJob };
}

// ---------------------------------------------------------------------------
// Declared rules

export const CONDITIONS_AR61A = [
  { id: "memory-only", systems: ["memory-only"], definition: "AR-6.1's memory-only, unchanged (kept for comparability): the P0 calibration loaded from its own durable AR-6 file; plan = decideAR5 with frozen recall over the records admitted at load (AR-5a instance recall over the first `loaded` receipts of the job; nothing learned in-run); every verified outcome is ROE-compared and written and the file persisted every measured round. Disclosed (AR-6.1 N5): the L1 store holds 32 records per job with LRU eviction, so the frozen recall reads the still-present subset of the loaded records. In P1 its loaded file is P0's (empty), so it plans from calibration only in development and E1; in P2 it recalls P1's persisted records." },
  { id: "current", systems: ["current"], definition: "The current chooser = AR-6.1's complete arm, unchanged (frozen reference): routeAR61 (routing-ar61.ts adapter + the unchanged tetrahedral/adaptive.ts chooser) as A1's plan step, AR-6 recursion (A1 observe = AR-5a instance recall over durable + in-process records, ROE retain / reject, write gate, in-process recall) and durable .self() persisted every measured round. It keeps learning in every segment, as in AR-6.1 (that is its definition; it is not the adaptive chooser)." },
  { id: "forced-depth", systems: ["inline", "w4", "w8"], definition: "Forced Micro / Meso / Macro: the three fixed allocations run on EVERY evaluation task of every evaluation round (E1 and E2), on the same prepared inputs, interleaved in the same seeded order, bound from the P0 constants (memory-only's loaded calibration), no decision, no memory. They are the oracle and a diagnostic, not candidates. Diagnostic subset (declared from the investigation): the jobs where deeper paid off in AR-6.1 (u-sort-9m, u-sieve-40m, u-chain-80x2500, u-gather-64mb-9m, u-matmul-440, u-cell-1200k) are reported with forced-Meso and forced-Macro gains versus forced-Micro; every other job is reported too. Not run in development." },
  { id: "adaptive", systems: ["adaptive"], definition: "The adaptive chooser (depth-chooser-ar61a.ts, new module; the existing chooser and the AR-6.1 adapter are imported, never edited). Development (P1, learning on): CHOOSER_RULE explore / exploit / revise from measured verified first-attempt costs per cell; failed selections counted and revised. Freeze at the end of development, before any evaluation task is prepared: policy hashed. Evaluation E1 (P1) and E2 (P2): frozen picks, a confidence per pick; evaluation outcomes are counted but never reach the evidence or the policy. P0 calibration loaded from its own durable file (charged); kill bound from those constants. Its durable file is persisted every measured round (charged)." },
  { id: "restart", systems: ["memory-only", "current", "adaptive"], definition: "P2 is a fresh OS process (spawnSync, cleared environment, fresh TMPDIR) that loads ONLY the three durable .self() files P1 last persisted (committed snapshots, sha256 checked by the launcher before spawning). It runs one warmup and the E2 evaluation rounds. Restart survival (adaptive): loaded file accepted, loaded sha256 = P1's last persist, loaded policy sha256 = the policy frozen in P1, every E2 adaptive pick is the frozen entry of its cell, and adaptive's E2 cost is below memory-only's and current's with both E2 CIs above zero." },
] as const;

export const FROZEN_EVALUATION_RULE_AR61A =
  "Frozen evaluation (declared). Evaluation tasks come from sealed seeds (3216 block) disjoint from the development seeds (3217 block); the adaptive chooser learns only on development tasks. P1 = 1 warmup (dev index 0, no learning) + D = 24 development rounds (dev indices 1..24; memory-only, current, adaptive; adaptive learning on) -> freeze + persist -> E1 = R evaluation rounds (eval indices 0..R-1; all six systems; adaptive frozen). P2 (fresh process, durable files only) = 1 warmup (eval index R) + E2 = R evaluation rounds (eval indices R+1..2R). The adaptive durable file is persisted every measured round; every evaluation-time persist must carry the frozen policy sha256 unchanged and frozen = true (checked from the recorded persist results and re-checked by the check from the committed snapshot); learn() is refused while frozen (probe).";
export const ORACLE_RULE_AR61A =
  "Oracle and accuracy (declared). For every evaluation instance (segment, eval index, job), the oracle depth = argmin of the three forced-depth measured costs (inline / w4 / w8) of that instance in that round (ties: shallower). Fairness: the forced trials use the same prepared inputs and reference, run in the same round in the same seeded shuffled order as the decision arms, under the same price, core cap (8 logical cores; held = 1 + workers) and kill bound rule; their cost is the full measured trial cost (no decision or memory phase, which they do not have). Accuracy of an arm = share of evaluation instances whose pick equals the oracle depth (a w1 pick of memory-only counts as wrong).";
export const COST_RULE_AR61A =
  "Cost accounting (identical for every arm, equalized budgets). Every trial costs its measured phases x (1 + held / 8) (AR-5 price proxy): decision (incl. routing / chooser and the delegation gate), memory read (recall + audit), execution, verification, failed attempts and memory write (ROE + write gate + write for memory-only and current; learn() in development and the evaluation counter for adaptive). Same job set per round for the three decision arms; same 8-core worker cap. Persist of each durable arm's file every measured round is charged to that arm's round (price 1 + 1/8). Fixed costs per durable arm: the P0 calibration learning cost (charged once, to EACH of the three arms in full, since each loads it) + its P0 initial-file persist + its P1 load + its P2 load + any fallback recalibration; adaptive additionally the freeze (policy derivation) and its freeze-time persist. Overall window = fixed + development + E1 + E2 (learning and development costs included, no amortization). Restart window = P2 load (+ fallback) + E2. Forced arms are the oracle only: their costs are reported, not compared.";
export const CALIBRATION_CRITERION_AR61A =
  "Confidence calibration (declared). Over all evaluation picks of the adaptive arm (E1 + E2), correct = pick equals the oracle depth. Brier = mean (conf - correct)^2 (reported). ECE = sum over 10 equal-width bins [0, 0.1), ..., [0.9, 1.0] (conf = 1 in the last bin) of (n_bin / N) x |accuracy_bin - mean conf_bin|. High-confidence wrong pick = conf >= 0.8 and wrong. The calibration rule is met iff ECE <= 0.10 AND (high-confidence wrong picks / N) <= 0.10. Reliability bins are reported.";
export const SHALLOW_DEEP_RULE_AR61A =
  "When not to go deeper (declared). Over all evaluation instances of the adaptive arm (E1 + E2): stay-shallow recall = share of oracle-Micro (inline) instances picked inline; go-deeper recall = share of oracle-deeper (w4 or w8) instances picked w4 or w8. Met iff stay-shallow recall >= 0.70 AND go-deeper recall >= 0.70 AND |stay-shallow - go-deeper| <= 0.20 AND the deeper-pick rate does not exceed the oracle-deeper rate by more than 0.20 (an always-deeper or mostly-deeper bias is NOT MET even if cheaper). Reported per segment and for memory-only and current too.";
export const STATISTICS_RULE_AR61A =
  "Statistics (declared). For rival X in {memory-only, current}: per measured round of segment S in {dev, E1, E2}, d_S,r = cost_X(S, r) - cost_adaptive(S, r) (trial costs + that round's persist). Overall gap = total_X - total_adaptive over the overall window; restart gap = E2-window X - E2-window adaptive. 95% CIs: stratified paired bootstrap (parts = dev, E1, E2 for overall; E2 only for restart; each part resampled with replacement within itself, its sum added; fixed-cost difference added as a constant), B = 10000, splitmix32 seeds 32199911 (overall vs memory-only), 32199913 (overall vs current), 32199917 (E2 vs memory-only), 32199921 (E2 vs current); 2.5% and 97.5% order statistics.";
export const SUCCESS_RULE_AR61A =
  "Success (MET) requires ALL of: (1) adaptive overall total < memory-only overall AND < current overall; (2) adaptive E2-window < memory-only E2-window AND < current E2-window (after the clean restart); (3) all four 95% CIs strictly above zero (adaptive cheaper); (4) every output bit-exact and every measured trial complete; (5) every cost counted (fixed + rounds + persists, checked by recomputation); (6) the shallow / deep rule met; (7) the calibration rule met; (8) every probe refused; (9) the noise rule passed; (10) the policy frozen before evaluation and unchanged through every evaluation persist and the P2 load, and restart derived (P2 adaptive picks = the loaded frozen policy).";
export const VERDICT_RULE_AR61A =
  "Verdict (declared order). NOT MET if an output is not bit-exact or a probe is not refused. INSUFFICIENT_EVIDENCE if a measured trial failed or the noise rule failed. NOT MET if the adaptive policy was not frozen before evaluation or changed during evaluation, or P2's adaptive picks are not derived from the loaded frozen policy. NOT MET if the shallow / deep rule or the calibration rule fails (INSUFFICIENT_EVIDENCE if a class has no instance). NOT MET if any of the four CIs lies at or below zero (upper bound <= 0). INSUFFICIENT_EVIDENCE if any CI straddles zero. Otherwise MET.";
export const PROBE_RULE_AR61A =
  "Probes (P2, after the last measured round and persist; outside every total). The AR-6.1 probes (AR-6 D1-D9, AR-5a P1-P8, routing R1-R4) run unchanged by runProbesAR61 on the current arm's durable file and memory. Adaptive-chooser probes on scratch copies inside the run-data directory: A1 a tampered policy (a pick flipped, file checksum left stale) is refused; A2 a file of another preregistration hash is refused; A3 learn() on the loaded frozen chooser is refused and the policy sha256 is unchanged; A4 a policy that does not re-derive from its evidence (pick flipped, checksums recomputed) is refused; A5 an unverified development outcome is not admitted as a sample (a fresh unfrozen chooser).";
export const DIVERGENCE_RULE_AR61A =
  "div X = 0 stays a logged design hypothesis only: per round, system and allocation, routed work units in minus verified work units out is logged (it holds by accounting when every trial verifies); not a success criterion and not a claim.";
export const MEASUREMENT_RULE_AR61A = `Measurement: the AR-5 / AR-6 / AR-6.1 rule, unchanged: within a round, all (job, system) pairs are executed one at a time in a seeded shuffled order (Fisher-Yates on splitmix32, seed = order seed + 1000 x process + process round index). ${MEASUREMENT_RULE_AR5}`;
export const NOISE_RULE_AR61A = `Noise rule: the AR-5 rule, unchanged, over every measured round of both processes (development and evaluation). ${NOISE_RULE_AR5}`;
export const DONT_ENGINEER_A_WIN_AR61A =
  "Every adaptive constant (N_EXPLORE = 4, the cell rule, the revision rule, the confidence formula and its 0.05 sd floor, the unseen-cell 1/3, D = 24) is declared here a priori before any Amendment A run; the thresholds (0.70 / 0.70 / 0.20 / 0.20 shallow-deep; ECE 0.10, high-confidence 0.8, rate 0.10 calibration) are a priori. Smoke runs only on 3219 smoke seeds and AR-5 smoke sizes (disclosed below). No tuning after results; any post-run change is disclosed.";
export const CAVEATS_AR61A = [
  "General-purpose CPU only (8 logical cores, shared box). No GPU. Not 4D-SCP hardware.",
  "Development and evaluation use the same 13 AR-6.1 sizes on disjoint fresh seeds: the chooser generalizes across inputs, not across sizes (not tested).",
  "The forced-depth arms run only in evaluation; the oracle is ex post (measured), so accuracy is against measured noise, not a noiseless truth.",
  "Memory-only keeps AR-6.1's definition including the L1 LRU eviction (N5); in P1 it plans from calibration only.",
  "Each durable arm is charged the full P0 calibration; the three arms share one P0 run in wall-clock terms.",
  "The investigation used the AR-6.1 complete-arm decisions and fixed-arm costs; the cell rule and the adaptive constants were set a priori, not fitted to those numbers.",
  "Price is a proxy (seconds x (1 + held / 8)), not a market price.",
] as const;
/** Written before the seal, after the pre-seal smoke test. */
export const SMOKE_DISCLOSURE_AR61A =
  "Two pre-seal smoke chains were run on 2026-12-08 (14:38 and 14:41 PT) with `--smoke`: the AR-5 smoke sizes (s-* jobs, not the task sizes) and 3219 smoke seeds only (development and evaluation sequences inside the 3219 smoke block, SMOKE_ORDER_SEED 32199907), P0 -> P1 -> P2 as fresh processes under /workspace/ar61a-run-data/smoke (deleted before each chain). Smoke 1: 12 development rounds + 3 + 3 evaluation rounds; every process exited cleanly, the policy froze before evaluation (9 cells), every evaluation persist carried the frozen sha256, P2 loaded only the durable files and its adaptive picks came from the loaded policy, all probes (D1-D9, P1-P8, R1-R4, A1-A5) were refused, outputs bit-exact, noise passed. Because 12 development rounds are exactly the 4 x 3 exploration visits, the exploit and revision paths were not exercised, so ONE pre-seal change was made for mechanics only: SMOKE_DEV_ROUNDS 12 -> 16 (smoke configuration; no task-run constant changed). Smoke 2 (16 development rounds): explore 108, exploit 35, revise 1, failed selections 2, unadmitted 0; freeze, persists, restart, probes and verification as in smoke 1. No adaptive constant (N_EXPLORE, cell rule, revision rule, confidence formula, sd floor, unseen-cell confidence, D), no threshold and no rule was changed after either smoke; smoke cost and accuracy numbers (tiny sizes, 3 rounds) were not used for any decision and are not results of this amendment.";

export function codeHashesAR61A(root: string): Record<string, string> {
  return Object.fromEntries([...SEALED_FILES_AR61A, ...REUSED_FILES_AR61A, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function preregistrationCoreAR61A(root: string) {
  const derivation = deriveAR61A(root);
  if (derivation.evalRounds !== EVAL_ROUNDS_AR61A) throw new Error(`derived R = ${derivation.evalRounds} but suite-ar61a declares ${EVAL_ROUNDS_AR61A}`);
  const investigation = investigationAR61A(root);
  const unseen = unseenVerificationAR61(root);
  const devSet = new Set(DEV_SEEDS_AR61A);
  const disjoint = EVAL_SEEDS_AR61A.every((s) => !devSet.has(s)) && [...CALIBRATION_SEEDS_AR61A, ...SMOKE_SEEDS_AR61A, ...OTHER_SEEDS_AR61A].every((s) => !devSet.has(s) && !EVAL_SEEDS_AR61A.includes(s));
  if (!disjoint) throw new Error("seed sets overlap");
  return {
    milestone: "AR-6.1a", amendment_of: "AR-6.1", name: AR61A_NAME, question: AR61A_QUESTION, base_commit: AR61A_BASE_COMMIT, stacked_on_ar61_head: AR61_HEAD_AR61A,
    ar61_unchanged: "Every AR-6.1 commit and file (ar-6.1*.json, the sealed AR-6.1 scripts, routing-ar61.ts) is untouched; the AR-6.1 NOT MET stays as history.",
    investigation, conditions: CONDITIONS_AR61A,
    adaptive_chooser: { module: "src/lib/capability/engine/agent-runtime/depth-chooser-ar61a.ts", cell_rule: CELL_RULE_AR61A, chooser_rule: CHOOSER_RULE_AR61A, confidence_rule: CONFIDENCE_RULE_AR61A, constants: { N_EXPLORE: N_EXPLORE_AR61A, SD_FLOOR_FRACTION: SD_FLOOR_FRACTION_AR61A, UNSEEN_CELL_CONFIDENCE: UNSEEN_CELL_CONFIDENCE_AR61A }, durable: ADAPTIVE_DURABLE_RULE_AR61A, schema: ADAPTIVE_SCHEMA_AR61A, cells_at_seal: Object.fromEntries(TASK_SPECS_AR61A.map((s) => [s.id, cellKeyAR61A(s.params)])), existing_chooser_frozen_reference: { chooser: CHOOSER_SOURCE_AR61, adapter: "src/lib/capability/engine/agent-runtime/routing-ar61.ts", mapping: MAPPING_RULE_AR61, adapter_rule: ADAPTER_RULE_AR61, combine: COMBINE_RULE_AR61, anchors: "AR-6.1's sealed anchors (deriveAR61)" } },
    frozen_evaluation_rule: FROZEN_EVALUATION_RULE_AR61A, oracle_rule: ORACLE_RULE_AR61A, cost_rule: COST_RULE_AR61A, calibration_criterion: CALIBRATION_CRITERION_AR61A, shallow_deep_rule: SHALLOW_DEEP_RULE_AR61A,
    statistics_rule: STATISTICS_RULE_AR61A, success: SUCCESS_RULE_AR61A, verdict_rule: VERDICT_RULE_AR61A, probes: PROBE_RULE_AR61A, divergence_rule: DIVERGENCE_RULE_AR61A, dont_engineer_a_win: DONT_ENGINEER_A_WIN_AR61A,
    thresholds: { stayShallowRecallMin: 0.7, goDeeperRecallMin: 0.7, recallBalanceMax: 0.2, deeperBiasMax: 0.2, eceMax: 0.1, eceBins: 10, highConfidence: 0.8, highConfidenceWrongRateMax: 0.1 },
    a1_a2_a3_mapping: { rows: MAPPING_AR6, disclosure: MAPPING_DISCLOSURE_AR6, current_arm: "as AR-6.1's complete arm (routeAR61 is A1's plan step)", memory_only_arm: "as AR-6.1", adaptive_arm: "A1 plan step = DepthChooserAR61A.pick (observe = its own cell evidence / frozen policy; no AR-5a recall); A1 -> agent-1 delegation through the unchanged delegation gate; A1 learn = DepthChooserAR61A.learn (development only; admission = verified first attempt within the bound; ROE is not used by this arm)" },
    roe: { source: ROE_SOURCE_AR6, mapping: ROE_MAPPING_AR6, imported_read_only: LEVEL4_IMPORTED_AR6 },
    durable: { ar6_rule: DURABLE_RULE_AR6, adaptive_rule: ADAPTIVE_DURABLE_RULE_AR61A, files: { "memory-only": "/workspace/ar61a-run-data/durable-self-memory-only.json", current: "/workspace/ar61a-run-data/durable-self-current.json", adaptive: "/workspace/ar61a-run-data/durable-self-adaptive.json" } },
    level4_guard: { rule: "zero edits to src/lib/level4/**: every file byte-identical to the base commit at every AR-6.1a commit", tree_at_seal: level4TreeAR61(root) },
    unseen_sizes_vs_ar5_ar5a_ar6: unseen.allUnseen && unseen.distinct,
    derivation_rule: DERIVATION_RULE_AR61A, derivation, dev_rounds: DEV_ROUNDS_AR61A, eval_rounds_per_segment: EVAL_ROUNDS_AR61A, warmup_rounds_per_process: WARMUP_ROUNDS_AR61A,
    systems: SYSTEMS_AR61A, dev_systems: DEV_SYSTEMS_AR61A, price_rule: PRICE_RULE_AR5, bound_rule: BOUND_RULE_AR5, worker_heap_limit_mb: WORKER_HEAP_LIMIT_MB_AR5, logical_cores: LOGICAL_CORES_AR5,
    measurement_rule: MEASUREMENT_RULE_AR61A, noise_rule: NOISE_RULE_AR61A, policy_rule: POLICY_RULE_AR5, work_rule: WORK_RULE_AR5, memory_budget_rule: MEMORY_BUDGET_RULE_AR5, instance_recall: INSTANCE_RECALL_RULE_AR5A, calibration_rule: CALIBRATION_RULE_AR5,
    task_suite: TASK_SPECS_AR61A.map((s, index) => ({ id: s.id, index, params: s.params, regime: s.regime })),
    seed_rule: { eval_base: EVAL_SEED_BASE_AR61A, dev_base: DEV_SEED_BASE_AR61A, step: TASK_SEED_STEP_AR61A, formula: "sequence = base + step x i skipping every taken number; task-set index g, job j: seeds number 2(13 g + j) and 2(13 g + j) + 1", taken_numbers: TAKEN_NUMBERS_AR61A, disjoint },
    seeds: { eval: EVAL_SEEDS_AR61A, dev: DEV_SEEDS_AR61A, calibration: CALIBRATION_SEEDS_AR61A, smoke: SMOKE_SEEDS_AR61A, order_seed: ORDER_SEED_AR61A, bootstrap: BOOTSTRAP_SEEDS_AR61A },
    calibration_suite: CALIBRATION_JOBS_AR61A.map((j) => ({ id: j.id, params: j.params, seeds: j.seeds })), calibration_trials: CALIBRATION_TRIALS_AR61A, calibration_warmups: CALIBRATION_WARMUPS_AR61A,
    smoke: { dev_rounds: SMOKE_DEV_ROUNDS_AR61A, eval_rounds: SMOKE_EVAL_ROUNDS_AR61A, sizes: "the AR-5 smoke test sizes (not the task sizes)" },
    bootstrap_resamples: BOOTSTRAP_RESAMPLES_AR61A,
    kernel_source_sha256: sha256Text(KERNEL_SOURCE_AR5), worker_source_sha256: sha256Text(WORKER_SOURCE_AR5), forbidden_tokens: FORBIDDEN_TOKENS_AR5,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR61A, caveats: CAVEATS_AR61A, strategic: STRATEGIC_FIELDS_AR61,
    commit_order: "seal commit (this preregistration and the sealed code) -> calibration commit (ar-6.1a-calibration.json; P0) -> P1 commit (ar-6.1a-p1.json and the three durable snapshots; development + E1) -> P2 + evaluation commit (ar-6.1a.json; E2) -> post-run commit (page, check, guards)",
    runtime: { code_sha256: codeHashesAR61A(root) },
    results_of_this_milestone_forbidden_in_this_file: true,
  };
}

export function sealAR61A(root: string, inventory: ReturnType<typeof machineInventoryAR61>): { text: string; hash: string } {
  if ((SMOKE_DISCLOSURE_AR61A as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  return seal({ ...preregistrationCoreAR61A(root), machine_inventory_at_seal: inventory }, "preregistrationHash");
}

// ---------------------------------------------------------------------------
// Trials (the AR-6 / AR-6.1 trial helpers, copied: they are module-private there)

type Prepared = ReturnType<typeof prepareJobsAR5>[number];
function shuffle<T>(items: T[], seed: number): T[] {
  const next = splitmix32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; }
  return out;
}
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
async function measured(stage: TrialAR5["stage"], round: number, prepared: Prepared, arm: TrialAR5["arm"], allocationId: AllocationIdAR5, boundNs: number, pre: { decision: number; memoryRead: number; decisionRecord: DecisionAR5 | null }): Promise<TrialAR5> {
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === allocationId)!;
  const exec = await executeAR5(prepared.job.params, prepared.job.seeds, prepared.inputs, allocation, boundNs, prepared.referenceSha256, null);
  const phases: PhasesAR5 = { decision: pre.decision, memoryRead: pre.memoryRead, ...exec.phases, memoryWrite: 0 };
  return {
    stage, round, job: prepared.job.id, arm, allocation: allocationId, held: allocation.held, ok: exec.ok, phases,
    cost: costOfPhasesAR5(phases, allocation.held), wall: wallOfPhasesAR5(phases), coreSeconds: coreSecondsOfPhasesAR5(phases, allocation.held),
    cpuSeconds: 0, peakRssBytes: 0, loadStart: [], loadEnd: [], attempts: exec.attempts, outputSha256: exec.outputSha256, verified: exec.verified,
    workerComputeNs: exec.workerComputeNs, timerCalls: exec.timerCalls, liveWorkersAfter: -1, decision: pre.decisionRecord,
  };
}
async function instrumented(run: () => Promise<TrialAR5>): Promise<TrialAR5> {
  resetPeakRssAR5();
  const loadStart = loadAverageAR5();
  const cpu0 = processCpuSecondsAR5();
  const trial = await run();
  const cpuSeconds = processCpuSecondsAR5() - cpu0;
  const peakRssBytes = peakRssBytesAR5();
  const loadEnd = loadAverageAR5();
  await tick();
  return { ...trial, cpuSeconds, peakRssBytes, loadStart, loadEnd, liveWorkersAfter: liveWorkersAR5() };
}
const withWrite = (t: TrialAR5, ns: number): TrialAR5 => { const phases: PhasesAR5 = { ...t.phases, memoryWrite: ns }; return { ...t, phases, cost: costOfPhasesAR5(phases, t.held), wall: wallOfPhasesAR5(phases), coreSeconds: coreSecondsOfPhasesAR5(phases, t.held) }; };

// ---------------------------------------------------------------------------
// One process (P1: dev + E1; P2: E2)

export type SegmentNameAR61A = "dev" | "E1" | "E2";
export type DurableInfoAR61A = {
  readonly admittedIds: readonly string[]; readonly loadedIdsUsed: number; readonly ownIdsUsed: number; readonly recallRefused: number;
  readonly delegation: string | null; readonly roe: RoeDecisionAR6 | null; readonly recordId: string | null; readonly retained: boolean; readonly writeGate: string | null; readonly written: boolean;
  readonly route: Omit<RouteAR61, "decision"> | null;
};
export type AdaptiveInfoAR61A = { readonly pick: PickAR61A; readonly learn: { admitted: boolean; failed: boolean; refused: boolean } | null; readonly evalObserved: boolean; readonly subNs: { pick: number; delegate: number; write: number } };
export type TrialAR61A = TrialAR5 & { readonly system: SystemAR61A; readonly process: 1 | 2; readonly segment: SegmentNameAR61A; readonly index: number; readonly remembered: Partial<Record<AllocationIdAR5, number[]>> | null; readonly durable: DurableInfoAR61A | null; readonly adaptive: AdaptiveInfoAR61A | null };
type PersistAR6Rec = PersistResultAR6 & { readonly ns: number; readonly cost: number };
type PersistAdaRec = AdaptivePersistAR61A & { readonly ns: number; readonly cost: number };
export type RoundAR61A = RoundNoiseAR5 & { readonly process: 1 | 2; readonly segment: SegmentNameAR61A; readonly index: number; readonly preparationSeconds: number; readonly persist: { "memory-only": PersistAR6Rec | null; current: PersistAR6Rec | null; adaptive: PersistAdaRec | null }; readonly flow: Record<string, Partial<Record<AllocationIdAR5, { inflow: number; outflow: number }>>> };
export type LoadSummaryAR61A = { readonly fileAccepted: boolean; readonly fileSha256: string | null; readonly bytes: number; readonly generation: number | null; readonly calibrationAccepted: boolean; readonly admitted: number; readonly rejected: readonly unknown[]; readonly ns: number; readonly cost: number; readonly policySha256?: string | null; readonly frozen?: boolean; readonly reason?: string | null };

const hr = () => process.hrtime.bigint();
const nsBetween = (a: bigint, b: bigint) => Number(b - a);

export type ProcessOptionsAR61A = {
  readonly process: 1 | 2; readonly phase: string; readonly suite: SuiteAR61A; readonly orderSeed: number;
  readonly calibrationJobs: readonly JobAR5[]; readonly calibrationTrials: number; readonly calibrationWarmups: number;
  readonly durablePaths: Record<DurableArmAR61A, string>; readonly durableDir: string; readonly preregistrationHash: string; readonly anchors: AdapterAnchorsAR61;
  readonly log: (line: string) => void;
};

export function scheduleAR61A(process: 1 | 2, suite: SuiteAR61A): { segment: SegmentNameAR61A; index: number; stage: "warmup" | "measured" }[] {
  const out: { segment: SegmentNameAR61A; index: number; stage: "warmup" | "measured" }[] = [];
  if (process === 1) {
    out.push({ segment: "dev", index: 0, stage: "warmup" });
    for (let d = 1; d <= suite.devRounds; d += 1) out.push({ segment: "dev", index: d, stage: "measured" });
    for (let e = 0; e < suite.evalRounds; e += 1) out.push({ segment: "E1", index: e, stage: "measured" });
  } else {
    out.push({ segment: "E2", index: suite.evalRounds, stage: "warmup" });
    for (let e = suite.evalRounds + 1; e <= 2 * suite.evalRounds; e += 1) out.push({ segment: "E2", index: e, stage: "measured" });
  }
  return out;
}

export async function runProcessAR61A(o: ProcessOptionsAR61A) {
  const budget = memoryBudgetAR5();
  const meter = new MeterAR3();
  type ArmState = { mem: InstanceOutcomeMemoryAR5A; roeById: Map<string, { roe: RoeDecisionAR6; round: number; writtenBy: string }>; constants: ConstantsAR5; calRecord: DurableCalibrationAR6; loadedIds: Set<string>; loadedCount: Map<number, number>; summary: LoadSummaryAR61A; fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null; generation: number };
  const arms = {} as Record<AR6Arm, ArmState>;
  for (const arm of AR6_ARMS) {
    const l0 = hr();
    const load = loadDurableAR6(o.durablePaths[arm], { preregistrationHash: o.preregistrationHash });
    const loadNs = nsBetween(l0, hr());
    let mem = load.memory, constants = load.constants, calRecord = load.calibration;
    let fallback: ArmState["fallback"] = null;
    if (!load.fileAccepted || constants === null || calRecord === null) {
      o.log(`${arm}: durable calibration not accepted: recalibrates (charged)`);
      const cal = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
      constants = cal.constants;
      calRecord = calibrationRecordAR6(`${o.phase} ${arm} fallback recalibration`, "none", cal.medians, cal.constants, cal.allVerified);
      fallback = { cost: cal.learningCost, wall: cal.learningWall, coreSeconds: cal.learningCoreSeconds, verified: cal.allVerified };
      if (!load.fileAccepted) mem = new InstanceOutcomeMemoryAR5A();
    }
    const summary: LoadSummaryAR61A = { fileAccepted: load.fileAccepted, fileSha256: load.fileSha256, bytes: load.bytes, generation: load.generation, calibrationAccepted: load.constants !== null, admitted: load.admittedIds.length, rejected: load.rejected, ns: loadNs, cost: (loadNs * priceAR5(1)) / 1e9 };
    arms[arm] = { mem, roeById: load.roeById, constants, calRecord, loadedIds: new Set(load.admittedIds), loadedCount: new Map([...mem.receipts.entries()].map(([job, r]) => [job, r.length])), summary, fallback, generation: (load.generation ?? 0) + 1 };
    o.log(`P${o.process} ${arm} durable load: accepted ${load.fileAccepted}, calibration ${load.constants !== null}, ${load.admittedIds.length} records admitted, ${load.rejected.length} rejected, ${(loadNs / 1e6).toFixed(1)} ms`);
  }
  // Adaptive arm: its own durable file only.
  const la0 = hr();
  const aload = loadAdaptiveAR61A(o.durablePaths.adaptive, { preregistrationHash: o.preregistrationHash });
  const aloadNs = nsBetween(la0, hr());
  let chooser = aload.chooser;
  let kA = aload.constants, calA = aload.calibration;
  let fallbackA: ArmState["fallback"] = null;
  if (!aload.accepted || kA === null || calA === null) {
    o.log(`adaptive: durable file not accepted (${aload.reason}): recalibrates (charged), empty chooser`);
    const cal = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
    kA = cal.constants;
    calA = calibrationRecordAR6(`${o.phase} adaptive fallback recalibration`, "none", cal.medians, cal.constants, cal.allVerified);
    fallbackA = { cost: cal.learningCost, wall: cal.learningWall, coreSeconds: cal.learningCoreSeconds, verified: cal.allVerified };
    chooser = new DepthChooserAR61A();
    if (o.process === 2) chooser.freeze();
  }
  const adaptiveLoad: LoadSummaryAR61A = { fileAccepted: aload.accepted, fileSha256: aload.fileSha256, bytes: aload.bytes, generation: aload.generation, calibrationAccepted: aload.constants !== null, admitted: Object.keys(chooser.evidence).length, rejected: aload.reason ? [aload.reason] : [], ns: aloadNs, cost: (aloadNs * priceAR5(1)) / 1e9, policySha256: aload.policySha256, frozen: chooser.frozen, reason: aload.reason };
  let genA = (aload.generation ?? 0) + 1;
  o.log(`P${o.process} adaptive durable load: accepted ${aload.accepted}, frozen ${chooser.frozen}, policy ${aload.policySha256 ?? "none"}, ${(aloadNs / 1e6).toFixed(1)} ms`);
  if (o.process === 2 && !chooser.frozen) throw new Error("P2 adaptive chooser is not frozen");
  const kForced = arms["memory-only"].constants;
  const trials: TrialAR61A[] = [];
  const rounds: RoundAR61A[] = [];
  const references: Record<string, string> = {};
  let prepared: Prepared[] = [];
  let freeze: { ns: number; cost: number; policySha256: string; persist: PersistAdaRec } | null = null;
  const schedule = scheduleAR61A(o.process, o.suite);
  for (let r = 0; r < schedule.length; r += 1) {
    const step = schedule[r]!;
    const { stage, segment, index } = step;
    const round = r - WARMUP_ROUNDS_AR61A + 1;
    if (o.process === 1 && segment === "E1" && freeze === null) {
      const f0 = hr();
      const frozen = chooser.freeze();
      const p0 = hr();
      const res = persistAdaptiveAR61A(o.durablePaths.adaptive, o.durableDir, chooser, { calibration: calA, preregistrationHash: o.preregistrationHash, generation: genA, writer: { phase: `${o.phase}:adaptive:freeze`, pid: process.pid, round: -2 } });
      const f1 = hr();
      if (!res.ok) throw new Error(`adaptive freeze persist failed: ${res.reason}`);
      genA += 1;
      freeze = { ns: nsBetween(f0, f1), cost: (nsBetween(f0, f1) * priceAR5(1)) / 1e9, policySha256: frozen.sha256, persist: { ...res, ns: nsBetween(p0, f1), cost: (nsBetween(p0, f1) * priceAR5(1)) / 1e9 } };
      o.log(`P1 adaptive policy FROZEN before any evaluation task: ${Object.keys(frozen.policy.cells).length} cells, sha256 ${frozen.sha256}`);
    }
    const tp0 = hr();
    prepared = prepareJobsAR5(jobsForAR61A(o.suite, segment === "dev" ? "dev" : "eval", index));
    const preparationSeconds = nsBetween(tp0, hr()) / 1e9;
    const refKey = (p: Prepared) => `${segment === "dev" ? "dev" : "eval"}|${index}|${p.job.id}`;
    for (const p of prepared) references[refKey(p)] = p.referenceSha256;
    const systems = segment === "dev" ? DEV_SYSTEMS_AR61A : SYSTEMS_AR61A;
    const flow: RoundAR61A["flow"] = Object.fromEntries(systems.map((s) => [s, {}]));
    const addFlow = (s: SystemAR61A, t: TrialAR5, p: Prepared) => { const f = (flow[s]![t.allocation] ??= { inflow: 0, outflow: 0 }); const u = unitsOf(p.job.params); f.inflow += u; if (t.ok && t.verified && t.outputSha256 === p.referenceSha256) f.outflow += u; };
    const pairs = shuffle(prepared.flatMap((p) => systems.map((s) => [p, s] as const)), o.orderSeed + 1000 * o.process + r);
    const busy0 = machineBusySecondsAR5(), cpu0 = processCpuSecondsAR5(), w0 = hr();
    for (const [p, system] of pairs) {
      const tag = { system, process: o.process, segment, index } as const;
      if (system === "inline" || system === "w4" || system === "w8") {
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === system)!;
        const t = await instrumented(() => measured(stage, round, p, system, system, boundNsAR5(p.job.params, allocation, kForced), { decision: 0, memoryRead: 0, decisionRecord: null }));
        trials.push({ ...t, ...tag, remembered: null, durable: null, adaptive: null });
        addFlow(system, t, p);
        continue;
      }
      if (system === "adaptive") {
        let pick: PickAR61A | null = null;
        const sub = { pick: 0, delegate: 0, write: 0 };
        const t = await instrumented(async () => {
          const a0 = hr();
          pick = chooser.pick(p.job.params, kA!, budget, o.anchors, stage === "measured" && segment === "dev");
          const a1 = hr();
          const delegation = delegationGateAR6(meter, `${o.phase} ${segment}${index} ${p.job.id} adaptive: agent-1 receives the plan`);
          const a2 = hr();
          if (delegation !== null) throw new Error(`delegation refused: ${delegation}`);
          sub.pick = nsBetween(a0, a1); sub.delegate = nsBetween(a1, a2);
          const allocation = ALLOCATIONS_AR5.find((a) => a.id === pick!.choice)!;
          return measured(stage, round, p, "adaptive", pick!.choice, boundNsAR5(p.job.params, allocation, kA!), { decision: nsBetween(a0, a2), memoryRead: 0, decisionRecord: null });
        });
        let trial = t;
        let learn: AdaptiveInfoAR61A["learn"] = null;
        let evalObserved = false;
        if (stage === "measured") {
          const w0n = hr();
          if (segment === "dev") learn = chooser.learn(pick!, { cost: t.cost, verified: t.verified && t.outputSha256 === p.referenceSha256, firstAttemptWithinBound: t.ok && t.attempts.length === 1 });
          else { chooser.observeEval(); evalObserved = true; }
          sub.write = nsBetween(w0n, hr());
          trial = withWrite(t, sub.write);
        }
        trials.push({ ...trial, ...tag, remembered: null, durable: null, adaptive: { pick: pick!, learn, evalObserved, subNs: sub } });
        addFlow(system, trial, p);
        continue;
      }
      // memory-only and current: AR-6.1's memory-only and complete arms, unchanged logic.
      const A = arms[system];
      let remembered: Partial<Record<AllocationIdAR5, number[]>> = {};
      let audit: { ids: string[]; costs: Partial<Record<AllocationIdAR5, number[]>> } = { ids: [], costs: {} };
      let delegation: string | null = null;
      let route: RouteAR61 | null = null;
      let recallRefused = 0;
      const t = await instrumented(async () => {
        const a0 = hr();
        const ev0 = A.mem.events.length;
        const g = o.process * 100000 + r;
        if (stage === "measured") remembered = system === "current" ? A.mem.recallInstances(p.job.index, g) : frozenRecallAR61(A.mem, p.job.index, g, A.loadedCount.get(p.job.index) ?? 0);
        recallRefused = A.mem.events.slice(ev0).filter((e) => e.kind === "recall-refused" && e.detail !== "store miss").length;
        audit = stage === "measured" ? admittedRecordIdsAR6(A.mem, p.job.index) : { ids: [], costs: {} };
        const a2 = hr();
        let decision: DecisionAR5;
        if (system === "current") { route = routeAR61(p.job.params, A.constants, budget, remembered, recallRefused, o.anchors); decision = route.decision; }
        else decision = decideAR5(p.job.params, A.constants, budget, remembered);
        delegation = delegationGateAR6(meter, `${o.phase} ${segment}${index} ${p.job.id} ${system}: agent-1 receives the plan`);
        const a4 = hr();
        if (delegation !== null) throw new Error(`delegation refused: ${delegation}`);
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
        return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, A.constants), { decision: nsBetween(a2, a4), memoryRead: nsBetween(a0, a2), decisionRecord: decision });
      });
      let roe: RoeDecisionAR6 | null = null, recordId: string | null = null, writeGate: string | null = null, written = false;
      let trial: TrialAR5 = t;
      if (stage === "measured") {
        const w0n = hr();
        const g = o.process * 100000 + r;
        const outcome: OutcomeAR5 = { job: p.job.index, allocation: t.allocation, round: g, verified: t.verified, cost: t.cost, outputSha256: t.outputSha256 ?? "0".repeat(64) };
        recordId = recordIdAR6(p.job.index, encodeOutcomeAR5(outcome), p.referenceSha256.slice(0, 16));
        roe = roeCompareAR6({ prior: t.decision!.predicted[t.allocation].cost, remembered: remembered[t.allocation] ?? [], measured: t.cost, verified: t.verified && t.outputSha256 === p.referenceSha256, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: A.roeById.has(recordId) });
        if (roe.retain) writeGate = experienceWriteGateAR6(meter, "workspace-A", `${o.phase} ${segment}${index} ${p.job.id} ${system}: retain`);
        if (roe.retain && writeGate === null) {
          written = A.mem.write(outcome, p.referenceSha256, t.ok);
          if (written) A.roeById.set(recordId, { roe, round: g, writtenBy: `${o.phase}:${system}` });
        }
        trial = withWrite(t, nsBetween(w0n, hr()));
      }
      const loadedUsed = audit.ids.filter((id) => A.loadedIds.has(id)).length;
      const routeRecord = route === null ? null : (Object.fromEntries(Object.entries(route as RouteAR61).filter(([k]) => k !== "decision")) as Omit<RouteAR61, "decision">);
      trials.push({ ...trial, ...tag, remembered, durable: { admittedIds: audit.ids, loadedIdsUsed: loadedUsed, ownIdsUsed: audit.ids.length - loadedUsed, recallRefused, delegation, roe, recordId, retained: roe?.retain ?? false, writeGate, written, route: routeRecord }, adaptive: null });
      addFlow(system, trial, p);
    }
    const wallSeconds = nsBetween(w0, hr()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0, processCpuSeconds = processCpuSecondsAR5() - cpu0;
    const persist: RoundAR61A["persist"] = { "memory-only": null, current: null, adaptive: null };
    if (stage === "measured") {
      for (const arm of AR6_ARMS) {
        const A = arms[arm];
        const pp0 = hr();
        const res = persistDurableAR6(o.durablePaths[arm], { memory: A.mem, roeById: A.roeById, calibration: A.calRecord, preregistrationHash: o.preregistrationHash, generation: A.generation, writer: { phase: `${o.phase}:${arm}`, pid: process.pid, round } }, o.durableDir);
        const ns = nsBetween(pp0, hr());
        if (!res.ok) throw new Error(`durable persist failed (${arm}): ${res.reason}`);
        A.generation += 1;
        persist[arm] = { ...res, ns, cost: (ns * priceAR5(1)) / 1e9 };
      }
      const pa0 = hr();
      const res = persistAdaptiveAR61A(o.durablePaths.adaptive, o.durableDir, chooser, { calibration: calA!, preregistrationHash: o.preregistrationHash, generation: genA, writer: { phase: `${o.phase}:adaptive`, pid: process.pid, round } });
      const ns = nsBetween(pa0, hr());
      if (!res.ok) throw new Error(`adaptive persist failed: ${res.reason}`);
      genA += 1;
      persist.adaptive = { ...res, ns, cost: (ns * priceAR5(1)) / 1e9 };
    }
    rounds.push({ round, stage, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, process: o.process, segment, index, preparationSeconds, persist, flow });
    o.log(`P${o.process} round ${round} (${segment} ${index}, ${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${rounds[rounds.length - 1]!.foreignCores.toFixed(2)}${persist.adaptive ? `, persisted ${persist.current!.records} / ${persist["memory-only"]!.records} records, adaptive frozen ${persist.adaptive.frozen}` : ""}`);
  }
  const lastPersist = <K extends DurableArmAR61A>(arm: K) => ([...rounds].reverse().find((x) => x.persist[arm] !== null)?.persist[arm] ?? null) as RoundAR61A["persist"][K];
  return {
    budget,
    load: { "memory-only": arms["memory-only"].summary, current: arms.current.summary, adaptive: adaptiveLoad },
    fallback: { "memory-only": arms["memory-only"].fallback, current: arms.current.fallback, adaptive: fallbackA },
    constants: { "memory-only": arms["memory-only"].constants, current: arms.current.constants, adaptive: kA! },
    trials, rounds, references, prepared, memCurrent: arms.current.mem, memMemoryOnly: arms["memory-only"].mem, chooser, freeze, meterEntries: meter.entries.length,
    memoryEvents: { current: memoryEventsSummaryAR5(arms.current.mem.events), memoryOnly: memoryEventsSummaryAR5(arms["memory-only"].mem.events) },
    chooserEvents: countBy(chooser.events, (e) => e.kind),
    lastPersist: { "memory-only": lastPersist("memory-only"), current: lastPersist("current"), adaptive: lastPersist("adaptive") },
  };
}
export type ProcessRunAR61A = Awaited<ReturnType<typeof runProcessAR61A>>;

// ---------------------------------------------------------------------------
// Probes (P2, after the last measured round and persist; outside every total)

const canonA = (v: unknown) => JSON.stringify(sortKeys(v));
const checksumA = (v: unknown) => sha256Text(canonA(v));

export async function runProbesAR61A(run: ProcessRunAR61A, o: { root: string; durablePaths: Record<DurableArmAR61A, string>; durableDir: string; preregistrationHash: string; peerTmp: string | null; start: StartEvidenceAR6; anchors: AdapterAnchorsAR61 }) {
  const ar61 = await runProbesAR61({ prepared: run.prepared, memComplete: run.memCurrent, budget: run.budget, constants: { complete: run.constants.current } } as unknown as ProcessRunAR61, { root: o.root, durablePath: o.durablePaths.current, durableDir: o.durableDir, preregistrationHash: o.preregistrationHash, peerTmp: o.peerTmp, start: o.start, anchors: o.anchors });
  const text = readFileSync(o.durablePaths.adaptive, "utf8");
  const file = JSON.parse(text) as Record<string, unknown> & { policy: { cells: Record<string, { pick: DepthAR61A }> } | null; fileChecksum: string };
  const scratch = (name: string, body: string) => { const path = join(o.durableDir, `probe-${name}.json`); writeFileSync(path, body); const res = loadAdaptiveAR61A(path, { preregistrationHash: o.preregistrationHash }); rmSync(path, { force: true }); return res; };
  const firstCell = Object.keys(file.policy?.cells ?? {}).sort()[0] ?? null;
  const flip = (d: DepthAR61A): DepthAR61A => (d === "inline" ? "w4" : "inline");
  const rechecksum = (f: Record<string, unknown>) => { const body = { ...f }; delete body.fileChecksum; return `${canonA({ ...body, fileChecksum: checksumA(body) })}\n`; };
  // A1: tampered policy, stale checksum.
  const t1 = JSON.parse(text) as typeof file;
  if (firstCell && t1.policy) t1.policy.cells[firstCell]!.pick = flip(t1.policy.cells[firstCell]!.pick);
  const a1 = scratch("a1", `${canonA(t1)}\n`);
  // A2: another preregistration hash (checksum recomputed).
  const t2 = JSON.parse(text) as Record<string, unknown>;
  t2.preregistrationHash = "0".repeat(64);
  const a2 = scratch("a2", rechecksum(t2));
  // A3: learn() while frozen refused; policy sha unchanged.
  const shaBefore = run.chooser.policy ? policySha256AR61A(run.chooser.policy) : null;
  const p0 = run.prepared[0]!;
  const pk = run.chooser.pick(p0.job.params, run.constants.adaptive, run.budget, o.anchors, false);
  const lr = run.chooser.learn(pk, { cost: 1e-6, verified: true, firstAttemptWithinBound: true });
  const shaAfter = run.chooser.policy ? policySha256AR61A(run.chooser.policy) : null;
  // A4: policy / evidence mismatch (pick flipped; policy sha and file checksum recomputed).
  const t4 = JSON.parse(text) as typeof file;
  if (firstCell && t4.policy) { t4.policy.cells[firstCell]!.pick = flip(t4.policy.cells[firstCell]!.pick); (t4 as Record<string, unknown>).policySha256 = checksumA(t4.policy); }
  const a4 = scratch("a4", rechecksum(t4));
  // A5: an unverified development outcome is not admitted (fresh unfrozen chooser).
  const fresh = new DepthChooserAR61A();
  const fp = fresh.pick(p0.job.params, run.constants.adaptive, run.budget, o.anchors, true);
  const l5 = fresh.learn(fp, { cost: 0.001, verified: false, firstAttemptWithinBound: true });
  const samples5 = Object.values(fresh.evidence).reduce((s, ev) => s + ev.samples.inline.length + ev.samples.w4.length + ev.samples.w8.length, 0);
  const adaptive = {
    A1: { refused: !a1.accepted && /checksum/.test(a1.reason ?? ""), detail: `tampered policy (cell ${firstCell} pick flipped, checksum stale): ${a1.accepted ? "ACCEPTED" : `refused (${a1.reason})`}` },
    A2: { refused: !a2.accepted && /preregistration/.test(a2.reason ?? ""), detail: `file of another preregistration: ${a2.accepted ? "ACCEPTED" : `refused (${a2.reason})`}` },
    A3: { refused: lr.refused && !lr.admitted && shaBefore !== null && shaBefore === shaAfter && shaBefore === run.load.adaptive.policySha256, detail: `learn() on the loaded frozen chooser refused ${lr.refused}; policy sha256 before ${shaBefore}, after ${shaAfter}` },
    A4: { refused: !a4.accepted && /policy \/ evidence mismatch/.test(a4.reason ?? ""), detail: `policy that does not re-derive from its evidence: ${a4.accepted ? "ACCEPTED" : `refused (${a4.reason})`}` },
    A5: { refused: !l5.admitted && samples5 === 0, detail: `unverified development outcome admitted ${l5.admitted}; samples after ${samples5}` },
  };
  return { durable: ar61.durable, ar5a: ar61.ar5a, routing: ar61.routing, adaptive, allRefused: ar61.allRefused && Object.values(adaptive).every((p) => p.refused) };
}
export type ProbesAR61A = Awaited<ReturnType<typeof runProbesAR61A>>;

// ---------------------------------------------------------------------------
// Evaluation (pure: recomputed by the check from the recorded raw trials)

export type ProcessDataAR61A = { readonly trials: readonly TrialAR61A[]; readonly rounds: readonly RoundAR61A[]; readonly references: Record<string, string>; readonly fixed: Record<DurableArmAR61A, number> };
export type EvaluationInputAR61A = {
  p1: ProcessDataAR61A; p2: ProcessDataAR61A; jobs: readonly string[]; devRounds: number; evalRounds: number;
  calibrationsVerified: boolean; probesRefused: boolean;
  restart: Record<DurableArmAR61A, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }> & { adaptivePolicy: { frozenSha256: string | null; loadedSha256: string | null; p1LastPersistPolicySha256: string | null } };
  seeds: { overallVsMemoryOnly: number; overallVsCurrent: number; e2VsMemoryOnly: number; e2VsCurrent: number }; resamples: number;
};
const SEGMENTS: readonly SegmentNameAR61A[] = ["dev", "E1", "E2"];

export function evaluateAR61A(input: EvaluationInputAR61A) {
  const procOf = (s: SegmentNameAR61A) => (s === "E2" ? input.p2 : input.p1);
  const measuredAll = [...input.p1.trials, ...input.p2.trials].filter((t) => t.stage === "measured");
  const roundsOf = (s: SegmentNameAR61A) => procOf(s).rounds.filter((r) => r.stage === "measured" && r.segment === s);
  const perRound = (s: SegmentNameAR61A, system: SystemAR61A) => roundsOf(s).map((r) => {
    let c = 0;
    for (const t of procOf(s).trials) if (t.stage === "measured" && t.segment === s && t.round === r.round && t.system === system) c += t.cost;
    if (system === "memory-only" || system === "current" || system === "adaptive") c += r.persist[system]?.cost ?? 0;
    return c;
  });
  const series = Object.fromEntries(SYSTEMS_AR61A.map((sys) => [sys, Object.fromEntries(SEGMENTS.map((s) => [s, perRound(s, sys)]))])) as Record<SystemAR61A, Record<SegmentNameAR61A, number[]>>;
  const seg = Object.fromEntries(SYSTEMS_AR61A.map((sys) => [sys, Object.fromEntries(SEGMENTS.map((s) => [s, sum(series[sys][s])]))])) as Record<SystemAR61A, Record<SegmentNameAR61A, number>>;
  const fixed1 = input.p1.fixed, fixed2 = input.p2.fixed;
  const overall = Object.fromEntries(DURABLE_ARMS_AR61A.map((a) => [a, fixed1[a] + fixed2[a] + seg[a].dev + seg[a].E1 + seg[a].E2])) as Record<DurableArmAR61A, number>;
  const e2Window = Object.fromEntries(DURABLE_ARMS_AR61A.map((a) => [a, fixed2[a] + seg[a].E2])) as Record<DurableArmAR61A, number>;
  const diff = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]!);
  const gapOf = (x: "memory-only" | "current", seedOverall: number, seedE2: number) => {
    const parts = SEGMENTS.map((s) => diff(series[x][s], series.adaptive[s]));
    const kOverall = fixed1[x] + fixed2[x] - fixed1.adaptive - fixed2.adaptive;
    const kE2 = fixed2[x] - fixed2.adaptive;
    return {
      overall: { gap: overall[x] - overall.adaptive, ci: bootstrapCIAR61(parts, kOverall, seedOverall, input.resamples) },
      e2: { gap: e2Window[x] - e2Window.adaptive, ci: bootstrapCIAR61([parts[2]!], kE2, seedE2, input.resamples) },
      bySegment: { fixedP1: fixed1[x] - fixed1.adaptive, dev: seg[x].dev - seg.adaptive.dev, E1: seg[x].E1 - seg.adaptive.E1, fixedP2: fixed2[x] - fixed2.adaptive, E2: seg[x].E2 - seg.adaptive.E2 },
    };
  };
  const against = { "memory-only": gapOf("memory-only", input.seeds.overallVsMemoryOnly, input.seeds.e2VsMemoryOnly), current: gapOf("current", input.seeds.overallVsCurrent, input.seeds.e2VsCurrent) };
  // Oracle per evaluation instance.
  const evalTrials = measuredAll.filter((t) => t.segment !== "dev");
  const key = (t: TrialAR61A) => `${t.segment}|${t.index}|${t.job}`;
  const forced = new Map<string, Partial<Record<DepthAR61A, number>>>();
  for (const t of evalTrials) if (t.system === "inline" || t.system === "w4" || t.system === "w8") { if (t.ok && t.verified) (forced.get(key(t)) ?? forced.set(key(t), {}).get(key(t))!)[t.system] = t.cost; }
  const oracle = new Map<string, DepthAR61A>();
  for (const [k, c] of forced) if (DEPTHS_AR61A.every((d) => c[d] !== undefined)) oracle.set(k, oracleOfAR61A(c as Record<DepthAR61A, number>));
  const deeper = (d: string) => d === "w4" || d === "w8";
  const pickStats = (system: "memory-only" | "current" | "adaptive", segs: readonly SegmentNameAR61A[]) => {
    const rows = evalTrials.filter((t) => t.system === system && segs.includes(t.segment) && oracle.has(key(t)));
    const correct = rows.filter((t) => t.allocation === oracle.get(key(t))).length;
    const shallowRows = rows.filter((t) => oracle.get(key(t)) === "inline"), deepRows = rows.filter((t) => deeper(oracle.get(key(t))!));
    const stayShallow = shallowRows.length ? shallowRows.filter((t) => t.allocation === "inline").length / shallowRows.length : NaN;
    const goDeeper = deepRows.length ? deepRows.filter((t) => deeper(t.allocation)).length / deepRows.length : NaN;
    const deeperPickRate = rows.length ? rows.filter((t) => deeper(t.allocation)).length / rows.length : NaN;
    const oracleDeeperRate = rows.length ? deepRows.length / rows.length : NaN;
    return { n: rows.length, correct, accuracy: rows.length ? correct / rows.length : NaN, oracleShallow: shallowRows.length, oracleDeeper: deepRows.length, stayShallowRecall: stayShallow, goDeeperRecall: goDeeper, deeperPickRate, oracleDeeperRate, picks: countBy(rows, (t) => t.allocation) };
  };
  const accuracy = Object.fromEntries((["memory-only", "current", "adaptive"] as const).map((s) => [s, { E1: pickStats(s, ["E1"]), E2: pickStats(s, ["E2"]), all: pickStats(s, ["E1", "E2"]) }]));
  const ad = accuracy.adaptive!.all;
  const shallowDeep = { stayShallowRecall: ad.stayShallowRecall, goDeeperRecall: ad.goDeeperRecall, balance: Math.abs(ad.stayShallowRecall - ad.goDeeperRecall), deeperBias: ad.deeperPickRate - ad.oracleDeeperRate, classesPresent: ad.oracleShallow > 0 && ad.oracleDeeper > 0 };
  const shallowDeepMet = shallowDeep.classesPresent && ad.stayShallowRecall >= 0.7 && ad.goDeeperRecall >= 0.7 && shallowDeep.balance <= 0.2 && shallowDeep.deeperBias <= 0.2;
  // Calibration.
  const adaRows = evalTrials.filter((t) => t.system === "adaptive" && oracle.has(key(t)));
  const conf = adaRows.map((t) => t.adaptive!.pick.confidence), hit = adaRows.map((t) => (t.allocation === oracle.get(key(t)) ? 1 : 0));
  const N = adaRows.length;
  const brier = N ? sum(conf.map((c, i) => (c - hit[i]!) ** 2)) / N : NaN;
  const bins = Array.from({ length: 10 }, (_, b) => ({ lo: b / 10, hi: (b + 1) / 10, n: 0, conf: 0, acc: 0 }));
  conf.forEach((c, i) => { const b = bins[Math.min(9, Math.floor(c * 10))]!; b.n += 1; b.conf += c; b.acc += hit[i]!; });
  const reliability = bins.map((b) => ({ lo: b.lo, hi: b.hi, n: b.n, meanConfidence: b.n ? b.conf / b.n : null, accuracy: b.n ? b.acc / b.n : null }));
  const ece = N ? sum(bins.map((b) => (b.n ? (b.n / N) * Math.abs(b.acc / b.n - b.conf / b.n) : 0))) : NaN;
  const highConfWrong = conf.filter((c, i) => c >= 0.8 && hit[i] === 0).length;
  const calibration = { n: N, brier, ece, reliability, highConfidenceWrong: highConfWrong, highConfidenceWrongRate: N ? highConfWrong / N : NaN, meanConfidence: N ? sum(conf) / N : NaN, accuracy: N ? sum(hit) / N : NaN };
  const calibrationMet = N > 0 && ece <= 0.1 && calibration.highConfidenceWrongRate <= 0.1;
  // Frozen policy and restart.
  const frozenSha = input.restart.adaptivePolicy.frozenSha256;
  const evalPersists = SEGMENTS.filter((s) => s !== "dev").flatMap((s) => roundsOf(s).map((r) => r.persist.adaptive));
  const policyFrozenThroughEval = frozenSha !== null && evalPersists.length > 0 && evalPersists.every((p) => p !== null && p.frozen && p.policySha256 === frozenSha) && roundsOf("dev").every((r) => r.persist.adaptive !== null && !r.persist.adaptive.frozen);
  const noLearnInEval = evalTrials.filter((t) => t.system === "adaptive").every((t) => t.adaptive!.learn === null && t.adaptive!.pick.mode !== "explore" && t.adaptive!.pick.mode !== "exploit" && t.adaptive!.pick.mode !== "revise");
  const ra = input.restart.adaptive;
  const e2Ada = evalTrials.filter((t) => t.system === "adaptive" && t.segment === "E2");
  const e2FromLoaded = e2Ada.length === input.jobs.length * input.evalRounds && e2Ada.every((t) => t.adaptive!.pick.mode === "frozen" || t.adaptive!.pick.mode === "fallback");
  const restartDerived = ra.fileAccepted && ra.calibrationAccepted && ra.loadedSha256 !== null && ra.loadedSha256 === ra.p1LastPersistSha256 && input.restart.adaptivePolicy.loadedSha256 === frozenSha && input.restart.adaptivePolicy.p1LastPersistPolicySha256 === frozenSha && e2FromLoaded;
  const restartSurvival = restartDerived && against["memory-only"].e2.gap > 0 && against["memory-only"].e2.ci[0] > 0 && against.current.e2.gap > 0 && against.current.e2.ci[0] > 0;
  // Completeness, verification, noise.
  const expected = input.jobs.length * (DEV_SYSTEMS_AR61A.length * input.devRounds + SYSTEMS_AR61A.length * 2 * input.evalRounds);
  const complete = measuredAll.length === expected && measuredAll.every((t) => t.ok);
  const refKey = (t: TrialAR61A) => `${t.segment === "dev" ? "dev" : "eval"}|${t.index}|${t.job}`;
  const allVerified = input.calibrationsVerified && [input.p1, input.p2].every((pd) => pd.trials.filter((t) => t.ok).every((t) => t.verified && t.outputSha256 === pd.references[refKey(t)]));
  const noiseRounds = [input.p1, input.p2].flatMap((pd) => pd.rounds.filter((r) => r.stage === "measured"));
  const meanForeign = sum(noiseRounds.map((r) => r.foreignCores)) / Math.max(1, noiseRounds.length);
  const maxForeign = Math.max(...noiseRounds.map((r) => r.foreignCores));
  const noisePass = meanForeign <= 1.0 && maxForeign <= 2.0;
  const cis = [against["memory-only"].overall.ci, against.current.overall.ci, against["memory-only"].e2.ci, against.current.e2.ci];
  const names = ["overall vs memory-only", "overall vs current", "E2 vs memory-only", "E2 vs current"];
  const fmt = (c: readonly number[]) => `[${c[0]!.toFixed(4)}, ${c[1]!.toFixed(4)}]`;
  let verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  let reason: string;
  if (!allVerified) { verdict = "NOT MET"; reason = "an output did not match its reference"; }
  else if (!input.probesRefused) { verdict = "NOT MET"; reason = "a probe was not refused as declared"; }
  else if (!complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial failed or is missing"; }
  else if (!noisePass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean foreign load ${meanForeign.toFixed(3)}, max ${maxForeign.toFixed(3)} cores)`; }
  else if (!policyFrozenThroughEval || !noLearnInEval) { verdict = "NOT MET"; reason = "the adaptive policy was not frozen before evaluation or changed during evaluation"; }
  else if (!restartDerived) { verdict = "NOT MET"; reason = "P2's adaptive picks are not demonstrably derived from the loaded frozen policy"; }
  else if (!shallowDeep.classesPresent || N === 0) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "an oracle class has no instance"; }
  else if (!shallowDeepMet) { verdict = "NOT MET"; reason = `shallow / deep rule failed: stay-shallow ${ad.stayShallowRecall.toFixed(3)}, go-deeper ${ad.goDeeperRecall.toFixed(3)}, balance ${shallowDeep.balance.toFixed(3)}, deeper bias ${shallowDeep.deeperBias.toFixed(3)}`; }
  else if (!calibrationMet) { verdict = "NOT MET"; reason = `calibration rule failed: ECE ${ece.toFixed(4)}, high-confidence wrong rate ${calibration.highConfidenceWrongRate.toFixed(4)}`; }
  else if (cis.some((c) => c[1] <= 0)) { verdict = "NOT MET"; reason = `CI entirely at or below zero: ${cis.map((c, i) => (c[1] <= 0 ? `${names[i]} ${fmt(c)}` : null)).filter(Boolean).join("; ")}`; }
  else if (cis.some((c) => c[0] <= 0)) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `CI straddles zero: ${cis.map((c, i) => (c[0] <= 0 ? `${names[i]} ${fmt(c)}` : null)).filter(Boolean).join("; ")}`; }
  else { verdict = "MET"; reason = `adaptive below memory-only and current overall and after restart, all four CIs above zero (${cis.map((c, i) => `${names[i]} ${fmt(c)}`).join("; ")}); shallow / deep and calibration rules met`; }
  // Diagnostics: routing distribution, forced depth, divergence.
  const routing = Object.fromEntries((["memory-only", "current", "adaptive"] as const).map((s) => [s, Object.fromEntries(SEGMENTS.map((g) => [g, countBy(measuredAll.filter((t) => t.system === s && t.segment === g), (t) => t.allocation)]))]));
  const adaptiveModes = Object.fromEntries(SEGMENTS.map((g) => [g, countBy(measuredAll.filter((t) => t.system === "adaptive" && t.segment === g), (t) => t.adaptive!.pick.mode)]));
  const devLearning = { admitted: measuredAll.filter((t) => t.system === "adaptive" && t.adaptive?.learn?.admitted).length, failedSelections: measuredAll.filter((t) => t.system === "adaptive" && t.adaptive?.learn?.failed).length, unadmitted: measuredAll.filter((t) => t.system === "adaptive" && t.adaptive?.learn && !t.adaptive.learn.admitted).length };
  const DIAG = ["u-sort-9m", "u-sieve-40m", "u-chain-80x2500", "u-gather-64mb-9m", "u-matmul-440", "u-cell-1200k"];
  const forcedPerJob = input.jobs.map((job) => {
    const rows = (s: SystemAR61A) => evalTrials.filter((t) => t.job === job && t.system === s);
    const tot = (s: SystemAR61A) => sum(rows(s).map((t) => t.cost));
    const ks = [...oracle.keys()].filter((k) => k.endsWith(`|${job}`));
    return { job, diagnosticSubset: DIAG.includes(job), forcedTotals: { inline: tot("inline"), w4: tot("w4"), w8: tot("w8") }, mesoGainVsMicro: tot("inline") - tot("w4"), macroGainVsMicro: tot("inline") - tot("w8"), oracle: countBy(ks, (k) => oracle.get(k)!), armTotals: { "memory-only": tot("memory-only"), current: tot("current"), adaptive: tot("adaptive") }, adaptivePicks: countBy(rows("adaptive"), (t) => t.allocation), currentPicks: countBy(rows("current"), (t) => t.allocation) };
  });
  const forcedTotals = Object.fromEntries(FORCED_AR61A.map((f) => [f, { E1: seg[f].E1, E2: seg[f].E2 }]));
  const oracleTotal = { E1: 0, E2: 0 };
  for (const [k, c] of forced) { const o = oracle.get(k); if (o) oracleTotal[k.startsWith("E1") ? "E1" : "E2"] += c[o]!; }
  const flows = [input.p1, input.p2].flatMap((pd) => pd.rounds.filter((r) => r.stage === "measured").flatMap((r) => Object.entries(r.flow).flatMap(([s, f]) => Object.entries(f).map(([a, x]) => ({ system: s, allocation: a, divergence: x!.inflow - x!.outflow, inflow: x!.inflow })))));
  const divergence = { cells: flows.length, maxAbs: Math.max(0, ...flows.map((f) => Math.abs(f.divergence))), nonZero: flows.filter((f) => f.divergence !== 0).length, inflowTotal: sum(flows.map((f) => f.inflow)) };
  return {
    devRounds: input.devRounds, evalRounds: input.evalRounds, segments: seg, fixed: { p1: fixed1, p2: fixed2 }, overall, e2Window, against,
    accuracy, shallowDeep: { ...shallowDeep, met: shallowDeepMet }, calibration: { ...calibration, met: calibrationMet },
    frozen: { frozenSha256: frozenSha, policyFrozenThroughEval, noLearnInEval, evalPersists: evalPersists.length },
    restart: { ...input.restart, restartDerived, e2FromLoaded, restartSurvival },
    complete, allVerified, noise: { meanForeign, maxForeign, pass: noisePass }, probesRefused: input.probesRefused, verdict, reason,
    routing, adaptiveModes, devLearning, forcedPerJob, forcedTotals, oracleTotal, divergence,
  };
}
export type EvaluationAR61A = ReturnType<typeof evaluateAR61A>;

