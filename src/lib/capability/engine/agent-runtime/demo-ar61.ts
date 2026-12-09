/**
 * AR-6.1: Autonomous Reasoning and Decision Evaluation. A four-condition ablation on previously unseen real CPU workloads,
 * built on the AR-6 recursive platform without changing it. Conditions (all interleaved in the same two OS processes, same
 * jobs, inputs, measurement and price): (1) baseline: the four fixed AR-5 allocations, no learning; (2) memory-only: durable
 * .self() loaded and used for recall, no in-run adaptation; (3) adaptation-only: AR-6's adaptive-nm (recalibrates in every
 * process, in-process memory, nothing durable); (4) complete: the multiscale routing option (Micro / Meso / Macro via the
 * unchanged tetrahedral depth chooser and a declared input adapter) + AR-6 recursion (A1/A2/A3, ROE retain / reject,
 * in-process recall) + durable .self(). P2 is a fresh OS process that loads only the durable files. Real execution on a
 * general-purpose CPU; no GPU; not 4D-SCP hardware. Level 4 is not modified (ROE imported read-only).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text } from "../hash";
import { selectInitialDepth } from "../tetrahedral/adaptive";
import { PersistentSelfStore } from "../virtual-silicon/persistent-memory-v10";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { ALLOCATIONS_AR5, BOUND_RULE_AR5, LOGICAL_CORES_AR5, PRICE_RULE_AR5, WORKER_HEAP_LIMIT_MB_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, loadAverageAR5, machineBusySecondsAR5, peakRssBytesAR5, priceAR5, processCpuSecondsAR5, resetPeakRssAR5, wallOfPhasesAR5, type AllocationIdAR5, type PhasesAR5 } from "./dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, JOB_KINDS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, splitmix32, unitsOf, type JobParamsAR5 } from "./kernels-ar5";
import { MEMORY_BUDGET_RULE_AR5, OUTCOME_ENCODING_AR5, POLICY_RULE_AR5, WORK_RULE_AR5, boundNsAR5, decideAR5, decodeOutcomeAR5, encodeOutcomeAR5, predictAR5, workAR5, type ConstantsAR5, type DecisionAR5, type OutcomeAR5 } from "./policy-ar5";
import { CALIBRATION_RULE_AR5, MEASUREMENT_RULE_AR5, NOISE_RULE_AR5, SEALED_FILES_AR5, memoryBudgetAR5, memoryEventsSummaryAR5, prepareJobsAR5, runCalibrationAR5, type RoundNoiseAR5, type TrialAR5 } from "./demo-ar5";
import { INSTANCE_RECALL_RULE_AR5A, InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import { SEALED_FILES_AR5A, machineInventoryAR5A } from "./demo-ar5a";
import type { JobAR5, JobSpecAR5 } from "./suite-ar5";
import { CALIBRATION_SPECS_AR5, SMOKE_CALIBRATION_SPECS_AR5, SMOKE_TEST_SPECS_AR5, TEST_SPECS_AR5 } from "./suite-ar5";
import { BOOTSTRAP_RESAMPLES_AR61, BOOTSTRAP_SEED_P2_ADAPT_AR61, BOOTSTRAP_SEED_P2_MEMORY_AR61, BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, CALIBRATION_JOBS_AR61, CALIBRATION_SEEDS_AR61, CALIBRATION_TRIALS_AR61, CALIBRATION_WARMUPS_AR61, ORDER_SEED_AR61, PROCESSES_AR61, ROUNDS_PER_PROCESS_AR61, SMOKE_CALIBRATION_JOBS_AR61, SMOKE_ORDER_SEED_AR61, SMOKE_ROUNDS_PER_PROCESS_AR61, SMOKE_SEEDS_AR61, TAKEN_NUMBERS_AR61, TEST_SEEDS_AR61, TEST_SEED_BASE_AR61, TEST_SEED_STEP_AR61, TEST_SPECS_AR61, WALL_BUDGET_SECONDS_AR61, WARMUP_ROUNDS_AR61, globalRoundAR61 } from "./suite-ar61";
import { MAPPING_AR6, MAPPING_DISCLOSURE_AR6, ROLE_SOURCE_AR6, MeterAR3, admittedRecordIdsAR6, assertV10SealRejectsPrivateRead, delegationGateAR6, experienceWriteGateAR6, recordIdAR6, EXPERIENCE_NAMESPACE_AR6, PLAN_NAMESPACE_AR6 } from "./agents-ar6";
import { ROE_DISCLOSURE_AR6, ROE_MAPPING_AR6, ROE_SOURCE_AR6, roeCompareAR6, type RoeDecisionAR6 } from "./roe-adapter-ar6";
import { DURABLE_RULE_AR6, DURABLE_SCHEMA_AR6, DURABLE_SCHEMA_VERSION_AR6, calibrationRecordAR6, loadDurableAR6, machineFingerprintAR6, persistDurableAR6, type DurableCalibrationAR6, type LoadRejectionAR6, type PersistResultAR6 } from "./durable-ar6";
import { LEVEL4_IMPORTED_AR6, SEALED_FILES_AR6, runProbesAR6, type ProcessRunAR6, type StartEvidenceAR6 } from "./demo-ar6";
import { ADAPTER_RULE_AR61, ALLOCATION_OF_DEPTH_AR61, AVAILABLE_RESOURCES_AR61, CHOOSER_SOURCE_AR61, COMBINE_RULE_AR61, MAPPING_RULE_AR61, SCALES_AR61, SCALE_ALLOCATIONS_AR61, adapterAR61, predictedInlineWallAR61, routeAR61, type AdapterAnchorsAR61, type RouteAR61, type ScaleAR61 } from "./routing-ar61";

export const AR61_PREREG_PATH = "fixtures/capability/ar-6.1-prereg.json";
export const AR61_CALIBRATION_PATH = "fixtures/capability/ar-6.1-calibration.json";
export const AR61_P1_PATH = "fixtures/capability/ar-6.1-p1.json";
export const AR61_DURABLE_COMPLETE_SNAPSHOT_PATH = "fixtures/capability/ar-6.1-durable-complete.json";
export const AR61_DURABLE_MEMORY_SNAPSHOT_PATH = "fixtures/capability/ar-6.1-durable-memory-only.json";
export const AR61_FIXTURE_PATH = "fixtures/capability/ar-6.1.json";
/** Sealed AR-6 data the round count and the adapter anchors are derived from (file sha256 pinned). */
export const AR6_SOURCES_AR61 = {
  calibration: { path: "fixtures/capability/ar-6-calibration.json", sha256: "c08389a9e7e35bbd2343c32236ca09e5c7f01e69c8bb0af4ab85fae42f1dfb4d" },
  p1: { path: "fixtures/capability/ar-6-p1.json", sha256: "55686aed725e2856d4066770563094170a67b976bac6ef386c2167a50a380b5d" },
  final: { path: "fixtures/capability/ar-6.json", sha256: "0ef2f9814201a047c011f7ae2bce89e986d5d178aec52122f7c9af117f7a921c" },
} as const;
export const AR61_BASE_COMMIT = "681d9cefa1419fa5f3f27fbcb8d45b94720a9aef";
export const AR61_NAME = "AR-6.1 — Autonomous Reasoning and Decision Evaluation";
export const AR61_QUESTION = "On a pre-declared suite of previously unseen real CPU workloads, run in two independent OS processes where P2 starts cold and loads only durable .self(), does the complete system (multiscale routing option + AR-6 recursion + durable .self()) have a lower total measured cost (every cost counted, every output bit-exact) than BOTH the memory-only and the adaptation-only conditions, on the total AND on P2 alone, with every paired bootstrap 95% CI of the gap entirely above zero?";

export const SEALED_FILES_AR61 = [
  "src/lib/capability/engine/agent-runtime/suite-ar61.ts",
  "src/lib/capability/engine/agent-runtime/routing-ar61.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar61.ts",
  "scripts/agent-runtime-ar61.ts",
] as const;
/** Existing files the AR-6.1 run calls unchanged; their hashes are recorded at the seal. */
export const REUSED_FILES_AR61 = [CHOOSER_SOURCE_AR61, ...SEALED_FILES_AR6, ...SEALED_FILES_AR5A, ...SEALED_FILES_AR5] as const;

export const SYSTEMS_AR61 = ["complete", "memory-only", "adaptation-only", "inline", "w1", "w4", "w8"] as const;
export type SystemAR61 = (typeof SYSTEMS_AR61)[number];
export const BASELINE_AR61 = ["inline", "w1", "w4", "w8"] as const;
export type BaselineAR61 = (typeof BASELINE_AR61)[number];
export const RIVALS_AR61 = ["memory-only", "adaptation-only"] as const;
export type RivalAR61 = (typeof RIVALS_AR61)[number];
const DURABLE_ARMS = ["complete", "memory-only"] as const;
type DurableArm = (typeof DURABLE_ARMS)[number];

// ---------------------------------------------------------------------------
// Unseen-suite verification (parameters and parameter hashes vs every earlier AR-5 / AR-5a / AR-6 suite and fixture)

export const PRIOR_FIXTURES_AR61 = ["fixtures/capability/ar-5-prereg.json", "fixtures/capability/ar-5-calibration.json", "fixtures/capability/ar-5.json", "fixtures/capability/ar-5a-prereg.json", "fixtures/capability/ar-5a-calibration.json", "fixtures/capability/ar-5a.json", "fixtures/capability/ar-6-prereg.json", "fixtures/capability/ar-6-calibration.json", "fixtures/capability/ar-6-p1.json", "fixtures/capability/ar-6-durable.json", "fixtures/capability/ar-6.json"] as const;
const PARAM_KEYS: Record<string, readonly string[]> = { matmul: ["n"], chain: ["chains", "length"], sort: ["n"], sieve: ["n"], cell: ["vectors"], gather: ["accesses", "log2Words"] };
export const paramsKeyAR61 = (p: JobParamsAR5) => sha256Text(`ar5-params|${p.kind}|${PARAM_KEYS[p.kind]!.map((k) => `${k}=${(p as unknown as Record<string, number>)[k]}`).join("|")}`);
function collectParams(value: unknown, out: Set<string>) {
  if (Array.isArray(value)) { for (const v of value) collectParams(v, out); return; }
  if (value === null || typeof value !== "object") return;
  const o = value as Record<string, unknown>;
  if (typeof o.kind === "string" && (JOB_KINDS_AR5 as readonly string[]).includes(o.kind) && PARAM_KEYS[o.kind]!.every((k) => typeof o[k] === "number")) out.add(paramsKeyAR61(o as unknown as JobParamsAR5));
  for (const v of Object.values(o)) collectParams(v, out);
}
export function unseenVerificationAR61(root: string) {
  const prior = new Set<string>();
  for (const s of [...TEST_SPECS_AR5, ...CALIBRATION_SPECS_AR5, ...SMOKE_CALIBRATION_SPECS_AR5, ...SMOKE_TEST_SPECS_AR5]) prior.add(paramsKeyAR61(s.params));
  const fixtures: Record<string, { sha256: string; paramSets: number }> = {};
  for (const rel of PRIOR_FIXTURES_AR61) { const text = readFileSync(join(root, rel), "utf8"); const set = new Set<string>(); collectParams(JSON.parse(text), set); for (const k of set) prior.add(k); fixtures[rel] = { sha256: sha256Text(text), paramSets: set.size }; }
  const tests = TEST_SPECS_AR61.map((s) => ({ id: s.id, params: s.params, paramsSha256: paramsKeyAR61(s.params), seenBefore: prior.has(paramsKeyAR61(s.params)) }));
  const calibrationOverlap = TEST_SPECS_AR61.filter((s) => CALIBRATION_SPECS_AR5.some((c) => paramsKeyAR61(c.params) === paramsKeyAR61(s.params))).length;
  return { priorParamSets: prior.size, fixtures, tests, allUnseen: tests.every((t) => !t.seenBefore) && calibrationOverlap === 0, distinct: new Set(tests.map((t) => t.paramsSha256)).size === tests.length, families: [...new Set(TEST_SPECS_AR61.map((s) => s.params.kind))] };
}
export const UNSEEN_RULE_AR61 =
  "Unseen (declared and verified). The 13 test workloads are new sizes of the six existing AR-5 families. A size is unseen if its parameter hash (sha256 of the family and its integer parameters) is not among the parameter sets of the AR-5 test, calibration and smoke suites, nor among any job-parameter object found anywhere in the AR-5, AR-5a and AR-6 preregistrations, calibrations, fixtures and durable snapshot (file sha256 recorded). Inputs are unseen because every job instance of every round of both processes has its own fresh seeds (3212 block). After the run the check verifies by reference-output hashes that no P2 instance equals a P1 instance, that no AR-6.1 instance equals any AR-5 / AR-5a / AR-6 recorded reference, and that the calibration sizes (the AR-5 calibration suite, which the policy constants are fitted to) do not overlap the test sizes. Generalization across sizes between P1 and P2 is NOT tested: P2 runs the same 13 unseen sizes as P1 on fresh inputs, so remembered costs (keyed by job) can carry over.";

// ---------------------------------------------------------------------------
// Round count and adapter anchors, derived from the sealed AR-6 data (pinned)

export const DERIVATION_RULE_AR61 =
  "Round count and adapter anchors (declared formulas, computed from the sealed AR-6 fixtures, file sha256 pinned; nothing is fitted to AR-6.1). Let K6 = the AR-6 P0 calibration constants (ar-6-calibration.json) and W(p, a) = max(alpha_t + beta_t x work(p, a), floor_t) under K6. (a) Adapter anchors: T_lo / T_hi = the smallest / largest W(p, inline) over the 13 AR-6 test jobs. (b) k_trial = (sum of AR-6 measured-round trial wall-clock over both processes) / (sum of W(job, allocation) over the same AR-6 measured trials). (c) k_prep = (sum of AR-6 measured-round preparation seconds) / (number of those rounds x sum over the 13 AR-6 jobs of W(job, inline)). (d) Predicted AR-6.1 round wall-clock = k_trial x sum over the 13 AR-6.1 jobs of sum over the 7 arms of W(job, the arm's allocation) + k_prep x sum over the jobs of W(job, inline), with the fixed arms on their allocations, memory-only and adaptation-only on decideAR5's choice with no memory, and complete on the routing option's first-round choice with no memory (K6, the AR-6 memory budget). (e) Per-process overhead O = mean over AR-6 P1 and P2 of (process elapsed - round wall-clock - preparation - adaptive calibration wall-clock); calibration wall-clock C_w = mean AR-6 adaptive-nm calibration wall-clock; P0 = the AR-6 P0 elapsed time. (f) Rounds per process R = floor((B - P0 - 2 (O + C_w + one warmup round)) / (2 x predicted round wall)), B = 2400 s (the brief's ~40 minute cap). The same R in P1 and P2.";

const median = (values: readonly number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

export function deriveAR61(root: string) {
  const texts = Object.fromEntries(Object.entries(AR6_SOURCES_AR61).map(([k, v]) => { const text = readFileSync(join(root, v.path), "utf8"); if (sha256Text(text) !== v.sha256) throw new Error(`${v.path} does not carry the pinned sha256`); return [k, text]; })) as Record<keyof typeof AR6_SOURCES_AR61, string>;
  type Raw = { trials: { stage: string; job: string; allocation: AllocationIdAR5 }[]; rounds: { stage: string; wallSeconds: number; preparationSeconds: number }[]; adaptive_calibration: { learningWall: number }; memory_budget_bytes: number };
  const cal = JSON.parse(texts.calibration) as { calibration: { constants: ConstantsAR5 }; launch: { spawnedAt: string; exitedAt: string } };
  const p1 = JSON.parse(texts.p1) as Raw & { launch: { spawnedAt: string; exitedAt: string } };
  const fin = JSON.parse(texts.final) as { p2: Raw; launches: { p2: { spawnedAt: string; exitedAt: string } } };
  const K6 = cal.calibration.constants;
  const W = (p: JobParamsAR5, a: AllocationIdAR5) => predictAR5(K6.time[p.kind][a], workAR5(p, Math.max(1, ALLOCATIONS_AR5.find((x) => x.id === a)!.workers)));
  const inlineWalls = TEST_SPECS_AR5.map((s) => predictedInlineWallAR61(s.params, K6));
  const anchors: AdapterAnchorsAR61 = { tLo: Math.min(...inlineWalls), tHi: Math.max(...inlineWalls) };
  const specOf = new Map(TEST_SPECS_AR5.map((s) => [s.id, s.params]));
  let roundWall = 0, predicted = 0, prep = 0, rounds = 0;
  for (const pr of [p1, fin.p2]) {
    for (const r of pr.rounds) if (r.stage === "measured") { roundWall += r.wallSeconds; prep += r.preparationSeconds; rounds += 1; }
    for (const t of pr.trials) if (t.stage === "measured") predicted += W(specOf.get(t.job)!, t.allocation);
  }
  const kTrial = roundWall / predicted;
  const kPrep = prep / (rounds * TEST_SPECS_AR5.reduce((s, x) => s + W(x.params, "inline"), 0));
  const elapsed = (l: { spawnedAt: string; exitedAt: string }) => (Date.parse(l.exitedAt) - Date.parse(l.spawnedAt)) / 1000;
  const overheadOf = (pr: Raw, l: { spawnedAt: string; exitedAt: string }) => elapsed(l) - pr.rounds.reduce((s, r) => s + r.wallSeconds + r.preparationSeconds, 0) - pr.adaptive_calibration.learningWall;
  const overhead = (overheadOf(p1, p1.launch) + overheadOf(fin.p2, fin.launches.p2)) / 2;
  const calibrationWall = (p1.adaptive_calibration.learningWall + fin.p2.adaptive_calibration.learningWall) / 2;
  const p0Seconds = elapsed(cal.launch);
  const budget = p1.memory_budget_bytes;
  const perJob = TEST_SPECS_AR61.map((s) => {
    const decide = decideAR5(s.params, K6, budget, {}).choice;
    const route = routeAR61(s.params, K6, budget, {}, 0, anchors).choice;
    const arms: Record<SystemAR61, AllocationIdAR5> = { complete: route, "memory-only": decide, "adaptation-only": decide, inline: "inline", w1: "w1", w4: "w4", w8: "w8" };
    return { id: s.id, arms, trialWall: SYSTEMS_AR61.reduce((a, sys) => a + W(s.params, arms[sys]), 0), inlineWall: W(s.params, "inline") };
  });
  const predictedRoundWall = kTrial * perJob.reduce((a, j) => a + j.trialWall, 0) + kPrep * perJob.reduce((a, j) => a + j.inlineWall, 0);
  const roundsPerProcess = Math.floor((WALL_BUDGET_SECONDS_AR61 - p0Seconds - 2 * (overhead + calibrationWall + predictedRoundWall)) / (2 * predictedRoundWall));
  return { sources: AR6_SOURCES_AR61, anchors, kTrial, kPrep, ar6MeasuredRounds: rounds, overheadSeconds: overhead, calibrationWallSeconds: calibrationWall, p0Seconds, budgetSeconds: WALL_BUDGET_SECONDS_AR61, predictedRoundWallSeconds: predictedRoundWall, perJob, roundsPerProcess, predictedTotalSeconds: p0Seconds + 2 * (overhead + calibrationWall + (1 + roundsPerProcess) * predictedRoundWall) };
}
export type DerivationAR61 = ReturnType<typeof deriveAR61>;

// ---------------------------------------------------------------------------
// Declared rules

export const HYPOTHESIS_AR61 =
  "Routing hypothesis (recorded, NOT a claim). div X = 0 is a mathematical DESIGN HYPOTHESIS for adaptive information routing: work routed into a scale equals verified work leaving it (no source, no sink), so routing redistributes work across Micro / Meso / Macro without creating or losing it. AR-6.1 does not claim it is proven or that it confers an advantage. It is logged as a MEASURED PROPERTY: for every measured round, every arm and every allocation (for the complete arm, every scale), inflow = the work units (AR-5 unitsOf: matrix rows, chains, keys, sieve range, vectors, accesses) of the jobs dispatched there, outflow = the work units of the jobs whose delivered output was verified bit-exact; divergence = inflow - outflow. It is reported (max |divergence|, rounds with non-zero divergence) and is not a success criterion.";
export const CONDITIONS_AR61 = [
  { id: "baseline", systems: ["inline", "w1", "w4", "w8"], definition: "No recursive learning. The four fixed AR-5 allocations, each run on every job: no calibration, no memory, no routing. Their kill bound uses the adaptation-only arm's in-process calibration constants, uncharged to them (as in AR-6). Reported as the best of the four in hindsight (by total); not part of the success condition." },
  { id: "memory-only", systems: ["memory-only"], definition: "Durable .self() persistence without in-run adaptation. Calibration: the P0 calibration (charged once, P1), loaded from its own durable file (load charged per process). Plan: decideAR5 with the loaded constants and a FROZEN recall: the unchanged AR-5a instance-recall tests restricted to the receipts admitted when the durable file was loaded at process start, so outcomes written in the current process are never used in it. Delegation gate, dispatch, A3 verification, ROE compare, the AR-4 write gate and the .self() write as in AR-6 (the AR-6 durable file admits only ROE-retained verified records), the A3 record-id audit, and a durable persist after every measured round. In P1 nothing is loaded except the calibration, so it plans from calibration only; P2 plans from P1's records, frozen." },
  { id: "adaptation-only", systems: ["adaptation-only"], definition: "Adjustment without durable memory across restarts: AR-6's adaptive-nm, unchanged. It recalibrates in every process (AR-5 protocol, charged in each process), plans with decideAR5 from its own constants and its in-process instance memory (recall from the second measured round on), writes verified outcomes in process, and persists nothing." },
  { id: "complete", systems: ["complete"], definition: "Multiscale routing option + AR-6 recursion + durable .self(). The P0 calibration (charged once) loaded from its own durable file; A1 observe = the unchanged AR-5a instance recall over durable + in-process records; the A3 record-id audit; A1 plan = the routing option (adapter -> unchanged tetrahedral chooser -> Micro / Meso / Macro -> inline / w4 / w8; COMBINE_RULE); A2 delegate + dispatch; A3 verify; ROE retain / reject; AR-4 write gate; .self() write; durable persist after every measured round; P2 loads only the durable file." },
] as const;
export const COST_RULE_AR61 =
  "Cost accounting (identical across arms). Every trial costs its measured phases x (1 + held / 8) (AR-5 price proxy): decision (planning, incl. routing and the delegation gate), memory read (recall + audit), dispatch / execution / verification, failed attempts, and memory write (ROE, write gate, write). Fixed costs per process: complete and memory-only each pay the full P0 calibration cost and their own initial persist (in P1), their own durable load (each process), any fallback recalibration, and their own per-round persist; adaptation-only pays its calibration in each process; the fixed allocations pay none. Warmup rounds and probes are outside every total.";
export const MAIN_RISK_AR61 =
  "Main risk (stated before any run). Memory-only ALSO skips recalibration: like complete it pays the P0 calibration once and loads it in P2. So the structural advantage AR-6 had over adaptive-nm (one skipped calibration, which was the WHOLE of AR-6's margin; inside the rounds AR-6's integrated system was 3.03 cost units WORSE than adaptive-nm in P2) does not separate complete from memory-only. Beating memory-only needs a real in-round advantage of the routing option + in-process recursion over decideAR5 + frozen recall. The chooser does not minimise calibrated cost: it thresholds a fixed weighted score in which uncertainty (high when little is remembered) pushes toward larger scales. NOT MET is a likely outcome. The design does not work around this.";
export const RESTART_RULE_AR61 =
  "Restart (as in AR-6). P0, P1 and P2 are separate OS processes started by the launcher (spawnSync, cleared environment: PATH, HOME, a fresh TMPDIR, the tsx config path, the preregistration hash, and for P2 the path of P1's deleted TMPDIR for the private-state probe). P2 loads ONLY the two durable files (complete, memory-only), whose sha256 must equal P1's last persists and the committed snapshots. Restart survival: complete's P2 file and calibration are accepted, every first-round P2 complete decision used at least one loaded record id (A3 audit), and the P2-only gaps vs memory-only and vs adaptation-only are > 0 with CIs entirely above zero.";
export const MEASUREMENT_RULE_AR61 = `Measurement: the AR-5 / AR-6 rule, unchanged: within a round, all (job, arm) pairs are executed one at a time in a seeded shuffled order (Fisher-Yates on splitmix32, seed = order seed + global round). ${MEASUREMENT_RULE_AR5}`;
export const NOISE_RULE_AR61 = `Noise rule: the AR-5 rule, unchanged, over every measured round of both processes. ${NOISE_RULE_AR5}`;
export const STATISTICS_RULE_AR61 =
  "Statistics (declared). For rival X in {memory-only, adaptation-only}: per measured round r of process p, d_p,r = cost_X(p, r) - cost_complete(p, r) (trial costs, plus the per-round persist for durable arms). Total gap = total_X - total_complete (fixed costs included). Total CI: paired bootstrap, B = 10,000, resampling the R rounds of P1 and of P2 independently with replacement (splitmix32, index = next() mod R), statistic = sum of resampled d + the fixed-cost difference; 95% CI = [sorted[249], sorted[9749]]. P2 CI: the same over P2's rounds only + P2's fixed-cost difference. Seeds: 32150907 (total vs memory-only), 32150911 (P2 vs memory-only), 32150917 (total vs adaptation-only), 32150921 (P2 vs adaptation-only). The baseline (best fixed allocation by total, and by P2) is reported with the same statistics for information.";
export const SUCCESS_RULE_AR61 =
  "Success (MET) requires ALL of: (1) complete total < memory-only total AND complete total < adaptation-only total; (2) complete P2 < memory-only P2 AND complete P2 < adaptation-only P2 (P2 = after a clean restart that loads only durable .self()); (3) all four paired bootstrap 95% CIs entirely above zero; (4) every output of every trial and calibration bit-exact (SHA-256 equal to the independent reference); (5) every cost counted; (6) every probe refused as declared; (7) the noise rule passed; (8) P2's complete decisions demonstrably derived from loaded records.";
export const VERDICT_RULE_AR61 =
  "Verdict (declared order). NOT MET if an output is not bit-exact or a probe is not refused. INSUFFICIENT_EVIDENCE if a measured trial failed or the noise rule failed. NOT MET if P2's complete decisions are not derived from loaded records. NOT MET if any of the four CIs lies entirely at or below zero (upper bound <= 0). INSUFFICIENT_EVIDENCE if any of the four CIs straddles zero (lower <= 0 < upper). MET otherwise (all four lower bounds > 0). No tuning after results; any post-run change is disclosed.";
export const PROBE_RULE_AR61 =
  "Probes (P2, after the last measured round and persist; outside every total). The AR-6 durable probes D1-D9 and the AR-5a probes P1-P8, run unchanged by runProbesAR6 on the complete arm's durable file and memory. Routing-option probes: R1 an out-of-range chooser input (complexity 1.5) is refused by the unchanged chooser, and the adapter's inputs for every P2 job lie in [0, 1]; R2 private child state is not an input: a remembered-costs object carrying an extra private child field routes identically to one without it, and the chooser's input has exactly the four public fields; R3 an unverified outcome cannot reach the routing option: the write gate refuses it and the route is unchanged; R4 the routing option cannot read private child state: the V1.0 seal refuses private reads of a sealed child, and no worker thread is alive after the run. Each probe must be refused.";
export const ROUNDS_RULE_AR61 = "Rounds per process R are derived (DERIVATION_RULE), not a free parameter; one warmup round per process (excluded from every total).";

export const CAVEATS_AR61 = [
  "General-purpose CPU only (8 logical cores, shared box). No GPU. Not 4D-SCP hardware.",
  "The Micro / Meso / Macro substrate is a declared mapping of the existing tetrahedral depth chooser onto existing CPU allocations; Macro (16 cells) -> w8 (8 worker threads) is not one-to-one.",
  "The adapter is new code; its formulas and anchors were fixed before any AR-6.1 run (anchors from AR-6 data).",
  "div X = 0 is a recorded design hypothesis and a logged measured property, not a success criterion and not a claim.",
  "P2 runs the same 13 unseen sizes as P1 on fresh inputs; generalization across sizes between processes is not tested.",
  "Memory-only also skips recalibration (MAIN_RISK); NOT MET is a likely outcome.",
  "Price is a proxy (seconds x (1 + held / 8)), not a market price.",
] as const;
export const STRATEGIC_AR61 =
  "Pipeline-first. Not a customer-facing product; customer acquisition is later and not claimed. V1.5 hardware correspondence stays a separate PROPOSED track. Physical board power is unmeasured: power needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched (ROE imported read-only; no Level 4 file edited or written). Licensing unchanged; README untouched. No PHI. No clinical claims.";
/** Written before the seal, after the pre-seal smoke test. */
export const SMOKE_DISCLOSURE_AR61 =
  "Two pre-seal smoke chains were run on 2026-12-08 with `--smoke`: the AR-5 smoke sizes (s-* jobs, not the AR-6.1 test sizes) and smoke seeds only (3214 block, SMOKE_ORDER_SEED 32140903), 3 measured rounds + 1 warmup per process, under /workspace/ar61-run-data/smoke, no fixture produced. Both exercised P0 -> P1 -> P2 as separate OS processes (all exited, tmp dirs removed), both durable files (P2 loaded each with sha equal to P1's last persist; every first-round P2 complete job used loaded ids), and the probes. Smoke 1 (12:11-12:12 PT): routing probe R2 was NOT refused. Cause: the adapter counted remembered records as n = Object.values(remembered).reduce((s, v) => s + (v?.length ?? 0), 0), i.e. over EVERY array-valued field of the remembered-costs object, so an extra private field changed the uncertainty input. ADAPTER CHANGE (before -> after): n = sum over all fields -> n = sum over the four AR-5 allocations of remembered[a].length (ALLOCATIONS_AR5.reduce). For remembered objects produced by the recall (allocation keys only) the two are identical; no formula, constant, anchor, threshold, seed or round count changed. Smoke 2 (12:13-12:14 PT), after the fix: every probe refused (D1-D9, P1-P8, R1-R4). Smoke 2 totals (NOT AR-6.1 results): complete 14.33, memory-only 13.02, adaptation-only 20.72, best fixed inline 5.95; P2 only: complete 2.86, memory-only 2.42, adaptation-only 9.99; smoke verdict NOT MET (complete above memory-only, both CIs below zero). These smoke numbers were not used to change any parameter, rule, seed or round count. SECOND PRE-SEAL CHANGE (found by reading the recall events of the sealed AR-6 fixtures, not by any smoke result): the V1.0 L1 store holds 32 records per job and evicts the least recently used, and the AR-5a recall reports an evicted receipt as a refusal with detail 'store miss' (AR-6 P2 logged 19,939 of them). The complete arm's intermediate verification counted EVERY refusal as a gate error (before), which after 32 retained records would have forced an expand on every decision; it now counts only integrity refusals, i.e. a store witness rejection or a reference mismatch, not capacity misses (after: recall-refused events whose detail is not 'store miss'; COMBINE_RULE updated). Smoke 3 (12:15-12:17 PT) ran with both changes: every probe refused; totals complete 14.84, memory-only 13.56, adaptation-only 20.77, best fixed inline 5.87; P2 only complete 2.99, memory-only 2.62, adaptation-only 10.59; smoke verdict NOT MET (not AR-6.1 results; not used to change anything). The only code changes after smoke 1 are these two and this disclosure text; smoke 2 ran with the first change only.";

export function machineInventoryAR61() {
  return { ...machineInventoryAR5A(), fingerprint: machineFingerprintAR6() };
}
export type InventoryAR61 = ReturnType<typeof machineInventoryAR61>;

const LEVEL4_DIR_AR61 = ["src", "lib", "level4"].join("/");
const level4Files = (root: string): string[] => {
  const out: string[] = [];
  const walk = (rel: string) => { for (const name of readdirSync(join(root, rel), { withFileTypes: true })) { const child = `${rel}/${name.name}`; if (name.isDirectory()) walk(child); else out.push(child); } };
  walk(LEVEL4_DIR_AR61);
  return out.sort();
};
export function level4TreeAR61(root: string): { files: number; sha256: string } {
  const files = level4Files(root);
  return { files: files.length, sha256: sha256Text(files.map((rel) => `${rel}:${sha256Text(readFileSync(join(root, rel), "utf8"))}`).join("\n")) };
}
export function codeHashesAR61(root: string): Record<string, string> {
  return Object.fromEntries([...SEALED_FILES_AR61, ...REUSED_FILES_AR61, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function preregistrationCoreAR61(root: string) {
  const derivation = deriveAR61(root);
  if (derivation.roundsPerProcess !== ROUNDS_PER_PROCESS_AR61) throw new Error(`derived R = ${derivation.roundsPerProcess} but suite-ar61 declares ${ROUNDS_PER_PROCESS_AR61}`);
  const unseen = unseenVerificationAR61(root);
  if (!unseen.allUnseen || !unseen.distinct) throw new Error("a test size is not unseen");
  return {
    milestone: "AR-6.1", name: AR61_NAME, question: AR61_QUESTION, base_commit: AR61_BASE_COMMIT,
    hypothesis: HYPOTHESIS_AR61, conditions: CONDITIONS_AR61, main_risk: MAIN_RISK_AR61, likely_outcome: "NOT MET is a likely outcome (memory-only also skips recalibration; the chooser does not minimise calibrated cost).",
    routing_option: { mapping: MAPPING_RULE_AR61, adapter: ADAPTER_RULE_AR61, combine: COMBINE_RULE_AR61, chooser_source: CHOOSER_SOURCE_AR61, chooser_called_unchanged: true, scales: SCALES_AR61, scale_allocations: SCALE_ALLOCATIONS_AR61, available_resources: AVAILABLE_RESOURCES_AR61, anchors: derivation.anchors, not_one_to_one: "Macro (16-cell recursive cluster) -> w8 (8 worker threads): not one-to-one on N = 8 logical cores" },
    a1_a2_a3_mapping: { rows: MAPPING_AR6, disclosure: MAPPING_DISCLOSURE_AR6, role_source: ROLE_SOURCE_AR6, plan_step_complete_arm: "routeAR61 (routing-ar61.ts) replaces decideAR5 as A1's plan step in the complete arm only; every other row unchanged" },
    roe: { source: ROE_SOURCE_AR6, mapping: ROE_MAPPING_AR6, disclosure: ROE_DISCLOSURE_AR6, imported_read_only: LEVEL4_IMPORTED_AR6 },
    durable: { rule: DURABLE_RULE_AR6, schema: DURABLE_SCHEMA_AR6, version: DURABLE_SCHEMA_VERSION_AR6, namespace: EXPERIENCE_NAMESPACE_AR6, plan_namespace: PLAN_NAMESPACE_AR6, files: { complete: "/workspace/ar61-run-data/durable-self-complete.json", "memory-only": "/workspace/ar61-run-data/durable-self-memory-only.json" }, formation: "Each durable arm's file is created in P0 (calibration only), grows in P1 (ROE-retained verified outcomes; persisted after every measured round), and is the only thing that arm loads in P2." },
    level4_guard: { rule: `zero edits to ${LEVEL4_DIR_AR61}/**: every file byte-identical to the base commit at every AR-6.1 commit`, tree_at_seal: level4TreeAR61(root) },
    unseen: { rule: UNSEEN_RULE_AR61, verification_at_seal: unseen },
    derivation_rule: DERIVATION_RULE_AR61, derivation, rounds_rule: ROUNDS_RULE_AR61,
    rounds_per_process: ROUNDS_PER_PROCESS_AR61, warmup_rounds_per_process: WARMUP_ROUNDS_AR61, processes: PROCESSES_AR61,
    systems: SYSTEMS_AR61, cost_rule: COST_RULE_AR61, price_rule: PRICE_RULE_AR5, bound_rule: BOUND_RULE_AR5, worker_heap_limit_mb: WORKER_HEAP_LIMIT_MB_AR5, logical_cores: LOGICAL_CORES_AR5,
    measurement_rule: MEASUREMENT_RULE_AR61, noise_rule: NOISE_RULE_AR61, policy_rule: POLICY_RULE_AR5, work_rule: WORK_RULE_AR5, memory_budget_rule: MEMORY_BUDGET_RULE_AR5, outcome_memory: OUTCOME_ENCODING_AR5, instance_recall: INSTANCE_RECALL_RULE_AR5A, calibration_rule: CALIBRATION_RULE_AR5,
    restart_rule: RESTART_RULE_AR61, statistics_rule: STATISTICS_RULE_AR61, success: SUCCESS_RULE_AR61, verdict_rule: VERDICT_RULE_AR61, probes: PROBE_RULE_AR61,
    test_suite: TEST_SPECS_AR61.map((spec, index) => ({ id: spec.id, index, params: spec.params, regime: spec.regime })),
    test_seed_rule: { base: TEST_SEED_BASE_AR61, step: TEST_SEED_STEP_AR61, formula: "sequence = base + step x i (i = 0, 1, ...) skipping every taken number; global round g (P1: g = 0 warmup, 1..R; P2: g = R + 1 warmup, R + 2 .. 2R + 1), job j: seeds number 2(13 g + j) and 2(13 g + j) + 1 of the sequence" },
    calibration_suite: CALIBRATION_JOBS_AR61.map((job) => ({ id: job.id, params: job.params, seeds: job.seeds })),
    seeds: { test: TEST_SEEDS_AR61, calibration: CALIBRATION_SEEDS_AR61, smoke: SMOKE_SEEDS_AR61, order_seed: ORDER_SEED_AR61, bootstrap: { total_vs_memory_only: BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, p2_vs_memory_only: BOOTSTRAP_SEED_P2_MEMORY_AR61, total_vs_adaptation_only: BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, p2_vs_adaptation_only: BOOTSTRAP_SEED_P2_ADAPT_AR61 }, smoke_order_seed: SMOKE_ORDER_SEED_AR61, taken_numbers_skipped: TAKEN_NUMBERS_AR61, rule: "fresh prefixes 3212 (test), 3213 (calibration), 3214 (smoke), 3215 (order, bootstrap); never used as a seed prefix before (AR-6 3208-3211, AR-5a 3204-3207, AR-5 3107-3109); the 38 numbers of these blocks that already occur in the repository or its history are skipped" },
    calibration_trials: CALIBRATION_TRIALS_AR61, calibration_warmups: CALIBRATION_WARMUPS_AR61,
    smoke: { rounds_per_process: SMOKE_ROUNDS_PER_PROCESS_AR61, calibration_jobs: SMOKE_CALIBRATION_JOBS_AR61.map((job) => job.id), test_sizes: "the AR-5 smoke test sizes (not the AR-6.1 test sizes)" },
    bootstrap_resamples: BOOTSTRAP_RESAMPLES_AR61,
    kernel_source_sha256: sha256Text(KERNEL_SOURCE_AR5), worker_source_sha256: sha256Text(WORKER_SOURCE_AR5), forbidden_tokens: FORBIDDEN_TOKENS_AR5,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR61, caveats: CAVEATS_AR61, strategic_constraints: STRATEGIC_AR61,
    commit_order: "seal commit (this preregistration and the sealed code) -> calibration commit (ar-6.1-calibration.json; P0) -> P1 commit (ar-6.1-p1.json and the two durable snapshots) -> P2 + evaluation commit (ar-6.1.json) -> post-run commit (page, check, guards)",
    runtime: { code_sha256: codeHashesAR61(root) },
    results_of_this_milestone_forbidden_in_this_file: true,
  };
}

export function sealAR61(root: string, inventory: InventoryAR61): { text: string; hash: string } {
  if ((SMOKE_DISCLOSURE_AR61 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  return seal({ ...preregistrationCoreAR61(root), machine_inventory_at_seal: inventory }, "preregistrationHash");
}

// ---------------------------------------------------------------------------
// Trials: the AR-6 trial helpers, copied (they are module-private there)

type Prepared = ReturnType<typeof prepareJobsAR5>[number];

function shuffle<T>(items: T[], seed: number): T[] {
  const next = splitmix32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; }
  return out;
}
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

async function measured(stage: TrialAR5["stage"], round: number, prepared: Prepared, arm: TrialAR5["arm"], allocationId: AllocationIdAR5, boundNs: number, pre: { decision: number; memoryRead: number; decisionRecord: DecisionAR5 | null }, afterWrite: ((exec: { verified: boolean; sha: string | null; ok: boolean; cost: number }) => number) | null, probe: string | null = null): Promise<TrialAR5> {
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === allocationId)!;
  const exec = await executeAR5(prepared.job.params, prepared.job.seeds, prepared.inputs, allocation, boundNs, prepared.referenceSha256, probe);
  const phases: PhasesAR5 = { decision: pre.decision, memoryRead: pre.memoryRead, ...exec.phases, memoryWrite: 0 };
  if (afterWrite) phases.memoryWrite = afterWrite({ verified: exec.verified, sha: exec.outputSha256, ok: exec.ok, cost: costOfPhasesAR5(phases, allocation.held) });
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

/** Memory-only's frozen recall: the AR-5a instance-recall tests, unchanged, over the first `loaded` receipts of the job only (those admitted at load). */
export function frozenRecallAR61(memory: InstanceOutcomeMemoryAR5A, job: number, round: number, loaded: number): Partial<Record<AllocationIdAR5, number[]>> {
  const image = memory.images.get(job);
  const out: Partial<Record<AllocationIdAR5, number[]>> = {};
  if (!image || loaded === 0) return out;
  const store = new PersistentSelfStore({ cheapVerify: true }, image);
  const references = memory.receiptReferences.get(job) ?? [];
  const receipts = memory.receipts.get(job) ?? [];
  for (let i = 0; i < Math.min(loaded, receipts.length); i += 1) {
    const receipt = receipts[i]!;
    const found = store.lookup(receipt);
    const decoded = decodeOutcomeAR5(receipt);
    if (found.kind !== "hit" || !decoded.verified || decoded.hashPrefix !== references[i] || decoded.job !== job) {
      memory.events.push({ kind: "recall-refused", job, allocation: decoded.allocation, round, detail: found.kind !== "hit" ? `store ${found.kind}` : "record does not match the reference of the instance it was written for" });
      continue;
    }
    (out[decoded.allocation] ??= []).push(decoded.cost);
  }
  if (Object.keys(out).length > 0) memory.events.push({ kind: "recall", job, allocation: "inline", round, detail: Object.entries(out).map(([a, costs]) => `${a}: ${costs!.length}`).join(", ") });
  return out;
}

// ---------------------------------------------------------------------------
// One process (P1 or P2)

export type DurableInfoAR61 = {
  readonly remembered: Partial<Record<AllocationIdAR5, number[]>>;
  readonly admittedIds: readonly string[]; readonly loadedIdsUsed: number; readonly ownIdsUsed: number; readonly mirrorMatches: boolean; readonly recallRefused: number;
  readonly delegation: string | null; readonly roe: RoeDecisionAR6 | null; readonly recordId: string | null; readonly retained: boolean; readonly writeGate: string | null; readonly written: boolean;
  readonly subNs: { readonly observe: number; readonly audit: number; readonly plan: number; readonly delegate: number; readonly roe: number; readonly writeGate: number; readonly write: number };
  readonly route: Omit<RouteAR61, "decision"> | null;
};
export type TrialAR61 = TrialAR5 & { readonly system: SystemAR61; readonly process: 1 | 2; readonly globalRound: number; readonly remembered: Partial<Record<AllocationIdAR5, number[]>> | null; readonly durable: DurableInfoAR61 | null };
export type FlowAR61 = Record<SystemAR61, Partial<Record<AllocationIdAR5, { inflow: number; outflow: number }>>>;
export type RoundAR61 = RoundNoiseAR5 & { readonly process: 1 | 2; readonly globalRound: number; readonly preparationSeconds: number; readonly persist: Record<DurableArm, (PersistResultAR6 & { readonly ns: number; readonly cost: number }) | null>; readonly flow: FlowAR61 };
export type LoadSummaryAR61 = { readonly fileAccepted: boolean; readonly fileSha256: string | null; readonly bytes: number; readonly generation: number | null; readonly calibrationAccepted: boolean; readonly admittedIds: readonly string[]; readonly rejected: readonly LoadRejectionAR6[]; readonly ns: number; readonly cost: number; readonly recordsPerJob: Record<string, number> };

const hr = () => process.hrtime.bigint();
const nsBetween = (a: bigint, b: bigint) => Number(b - a);
const sameCosts = (a: Partial<Record<AllocationIdAR5, number[]>>, b: Partial<Record<AllocationIdAR5, number[]>>) =>
  ALLOCATIONS_AR5.every((x) => JSON.stringify([...(a[x.id] ?? [])].sort((p, q) => p - q)) === JSON.stringify([...(b[x.id] ?? [])].sort((p, q) => p - q)));

export type ProcessOptionsAR61 = {
  readonly process: 1 | 2; readonly phase: string; readonly rounds: number; readonly warmups: number;
  readonly jobsForGlobalRound: (g: number) => JobAR5[]; readonly orderSeed: number;
  readonly calibrationJobs: readonly JobAR5[]; readonly calibrationTrials: number; readonly calibrationWarmups: number;
  readonly durablePaths: Record<DurableArm, string>; readonly durableDir: string; readonly preregistrationHash: string; readonly anchors: AdapterAnchorsAR61;
  readonly log: (line: string) => void;
};

export async function runProcessAR61(o: ProcessOptionsAR61) {
  const budget = memoryBudgetAR5();
  const meter = new MeterAR3();
  const arms = {} as Record<DurableArm, { mem: InstanceOutcomeMemoryAR5A; roeById: Map<string, { roe: RoeDecisionAR6; round: number; writtenBy: string }>; constants: ConstantsAR5; calRecord: DurableCalibrationAR6; loadedIds: Set<string>; loadedCount: Map<number, number>; summary: LoadSummaryAR61; fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null; generation: number }>;
  for (const arm of DURABLE_ARMS) {
    const l0 = hr();
    const load = loadDurableAR6(o.durablePaths[arm], { preregistrationHash: o.preregistrationHash });
    const loadNs = nsBetween(l0, hr());
    let mem = load.memory;
    let constants = load.constants;
    let calRecord = load.calibration;
    let fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null = null;
    if (!load.fileAccepted || constants === null || calRecord === null) {
      o.log(`${arm}: durable calibration not accepted: recalibrates (charged)`);
      const cal = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
      constants = cal.constants;
      calRecord = calibrationRecordAR6(`${o.phase} ${arm} fallback recalibration`, "none", cal.medians, cal.constants, cal.allVerified);
      fallback = { cost: cal.learningCost, wall: cal.learningWall, coreSeconds: cal.learningCoreSeconds, verified: cal.allVerified };
      if (!load.fileAccepted) mem = new InstanceOutcomeMemoryAR5A();
    }
    const summary: LoadSummaryAR61 = {
      fileAccepted: load.fileAccepted, fileSha256: load.fileSha256, bytes: load.bytes, generation: load.generation, calibrationAccepted: load.constants !== null,
      admittedIds: load.admittedIds, rejected: load.rejected, ns: loadNs, cost: (loadNs * priceAR5(1)) / 1e9,
      recordsPerJob: Object.fromEntries([...load.memory.receipts.entries()].map(([job, r]) => [String(job), r.length])),
    };
    arms[arm] = { mem, roeById: load.roeById, constants, calRecord, loadedIds: new Set(load.admittedIds), loadedCount: new Map([...mem.receipts.entries()].map(([job, r]) => [job, r.length])), summary, fallback, generation: (load.generation ?? 0) + 1 };
    o.log(`P${o.process} ${arm} durable load: accepted ${load.fileAccepted}, calibration ${load.constants !== null}, ${load.admittedIds.length} records admitted, ${load.rejected.length} rejected, ${(loadNs / 1e6).toFixed(1)} ms`);
  }
  const calA = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
  const constA = calA.constants;
  const memA = new InstanceOutcomeMemoryAR5A();
  o.log(`P${o.process} adaptation-only calibration: cost ${calA.learningCost.toFixed(4)}, verified ${calA.allVerified}`);
  const trials: TrialAR61[] = [];
  const rounds: RoundAR61[] = [];
  const references: Record<string, string> = {};
  let prepared: Prepared[] = [];
  for (let r = 0; r < o.warmups + o.rounds; r += 1) {
    const stage = r < o.warmups ? "warmup" : "measured";
    const round = r - o.warmups + 1;
    const g = globalRoundAR61(o.process, r, o.rounds);
    const tp0 = hr();
    prepared = prepareJobsAR5(o.jobsForGlobalRound(g));
    const preparationSeconds = nsBetween(tp0, hr()) / 1e9;
    for (const p of prepared) references[`${g}|${p.job.id}`] = p.referenceSha256;
    const flow = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, {}])) as FlowAR61;
    const addFlow = (s: SystemAR61, t: TrialAR5, p: Prepared) => { const f = (flow[s][t.allocation] ??= { inflow: 0, outflow: 0 }); const u = unitsOf(p.job.params); f.inflow += u; if (t.ok && t.verified && t.outputSha256 === p.referenceSha256) f.outflow += u; };
    const pairs = shuffle(prepared.flatMap((p) => SYSTEMS_AR61.map((s) => [p, s] as const)), o.orderSeed + g);
    const busy0 = machineBusySecondsAR5(), cpu0 = processCpuSecondsAR5(), w0 = hr();
    for (const [p, system] of pairs) {
      const tag = { system, process: o.process, globalRound: g } as const;
      if (system === "inline" || system === "w1" || system === "w4" || system === "w8") {
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === system)!;
        const t = await instrumented(() => measured(stage, round, p, system, system, boundNsAR5(p.job.params, allocation, constA), { decision: 0, memoryRead: 0, decisionRecord: null }, null));
        trials.push({ ...t, ...tag, remembered: null, durable: null });
        addFlow(system, t, p);
        continue;
      }
      if (system === "adaptation-only") {
        let remembered: Partial<Record<AllocationIdAR5, number[]>> = {};
        const t = await instrumented(async () => {
          const a0 = hr();
          remembered = stage === "measured" && round >= 2 ? memA.recallInstances(p.job.index, g) : {};
          const a1 = hr();
          const decision = decideAR5(p.job.params, constA, budget, remembered);
          const a2 = hr();
          const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
          const write = stage === "measured" ? (exec: { verified: boolean; sha: string | null; ok: boolean; cost: number }) => {
            const w0n = hr();
            memA.write({ job: p.job.index, allocation: decision.choice, round: g, verified: exec.verified, cost: exec.cost, outputSha256: exec.sha ?? "0".repeat(64) }, p.referenceSha256, exec.ok);
            return Number(hr() - w0n);
          } : null;
          return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, constA), { decision: nsBetween(a1, a2), memoryRead: nsBetween(a0, a1), decisionRecord: decision }, write);
        });
        trials.push({ ...t, ...tag, remembered, durable: null });
        addFlow(system, t, p);
        continue;
      }
      // Durable arms: complete (routing option + in-process recursion) and memory-only (decideAR5 + frozen recall).
      const A = arms[system];
      let remembered: Partial<Record<AllocationIdAR5, number[]>> = {};
      let audit: { ids: string[]; costs: Partial<Record<AllocationIdAR5, number[]>> } = { ids: [], costs: {} };
      let delegation: string | null = null;
      let route: RouteAR61 | null = null;
      let recallRefused = 0;
      const sub = { observe: 0, audit: 0, plan: 0, delegate: 0, roe: 0, writeGate: 0, write: 0 };
      const t = await instrumented(async () => {
        const a0 = hr();
        const ev0 = A.mem.events.length;
        if (stage === "measured") remembered = system === "complete" ? A.mem.recallInstances(p.job.index, g) : frozenRecallAR61(A.mem, p.job.index, g, A.loadedCount.get(p.job.index) ?? 0);
        recallRefused = A.mem.events.slice(ev0).filter((e) => e.kind === "recall-refused" && e.detail !== "store miss").length;
        const a1 = hr();
        audit = stage === "measured" ? admittedRecordIdsAR6(A.mem, p.job.index) : { ids: [], costs: {} };
        const a2 = hr();
        let decision: DecisionAR5;
        if (system === "complete") { route = routeAR61(p.job.params, A.constants, budget, remembered, recallRefused, o.anchors); decision = route.decision; }
        else decision = decideAR5(p.job.params, A.constants, budget, remembered);
        const a3 = hr();
        delegation = delegationGateAR6(meter, `${o.phase} g${g} ${p.job.id} ${system}: agent-1 receives the plan`);
        const a4 = hr();
        if (delegation !== null) throw new Error(`delegation refused: ${delegation}`);
        sub.observe = nsBetween(a0, a1); sub.audit = nsBetween(a1, a2); sub.plan = nsBetween(a2, a3); sub.delegate = nsBetween(a3, a4);
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
        return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, A.constants), { decision: nsBetween(a2, a4), memoryRead: nsBetween(a0, a2), decisionRecord: decision }, null);
      });
      let roe: RoeDecisionAR6 | null = null, recordId: string | null = null, writeGate: string | null = null, written = false;
      let trial: TrialAR5 = t;
      if (stage === "measured") {
        const w0n = hr();
        const outcome: OutcomeAR5 = { job: p.job.index, allocation: t.allocation, round: g, verified: t.verified, cost: t.cost, outputSha256: t.outputSha256 ?? "0".repeat(64) };
        recordId = recordIdAR6(p.job.index, encodeOutcomeAR5(outcome), p.referenceSha256.slice(0, 16));
        roe = roeCompareAR6({ prior: t.decision!.predicted[t.allocation].cost, remembered: remembered[t.allocation] ?? [], measured: t.cost, verified: t.verified && t.outputSha256 === p.referenceSha256, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: A.roeById.has(recordId) });
        const w1n = hr();
        if (roe.retain) writeGate = experienceWriteGateAR6(meter, "workspace-A", `${o.phase} g${g} ${p.job.id} ${system}: retain`);
        const w2n = hr();
        if (roe.retain && writeGate === null) {
          written = A.mem.write(outcome, p.referenceSha256, t.ok);
          if (written) A.roeById.set(recordId, { roe, round: g, writtenBy: `${o.phase}:${system}` });
        }
        const w3n = hr();
        sub.roe = nsBetween(w0n, w1n); sub.writeGate = nsBetween(w1n, w2n); sub.write = nsBetween(w2n, w3n);
        const phases: PhasesAR5 = { ...t.phases, memoryWrite: nsBetween(w0n, w3n) };
        trial = { ...t, phases, cost: costOfPhasesAR5(phases, t.held), wall: wallOfPhasesAR5(phases), coreSeconds: coreSecondsOfPhasesAR5(phases, t.held) };
      }
      const loadedUsed = audit.ids.filter((id) => A.loadedIds.has(id)).length;
      const routeRecord = route === null ? null : (({ decision: _d, ...rest }: RouteAR61) => rest)(route);
      trials.push({ ...trial, ...tag, remembered, durable: { remembered, admittedIds: audit.ids, loadedIdsUsed: loadedUsed, ownIdsUsed: audit.ids.length - loadedUsed, mirrorMatches: system === "complete" ? sameCosts(audit.costs, remembered) : true, recallRefused, delegation, roe, recordId, retained: roe?.retain ?? false, writeGate, written, subNs: sub, route: routeRecord } });
      addFlow(system, trial, p);
    }
    const wallSeconds = nsBetween(w0, hr()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0, processCpuSeconds = processCpuSecondsAR5() - cpu0;
    const persist: RoundAR61["persist"] = { complete: null, "memory-only": null };
    if (stage === "measured") {
      for (const arm of DURABLE_ARMS) {
        const A = arms[arm];
        const pp0 = hr();
        const res = persistDurableAR6(o.durablePaths[arm], { memory: A.mem, roeById: A.roeById, calibration: A.calRecord, preregistrationHash: o.preregistrationHash, generation: A.generation, writer: { phase: `${o.phase}:${arm}`, pid: process.pid, round: g } }, o.durableDir);
        const ns = nsBetween(pp0, hr());
        if (!res.ok) throw new Error(`durable persist failed (${arm}): ${res.reason}`);
        A.generation += 1;
        persist[arm] = { ...res, ns, cost: (ns * priceAR5(1)) / 1e9 };
      }
    }
    rounds.push({ round, stage, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, process: o.process, globalRound: g, preparationSeconds, persist, flow });
    o.log(`P${o.process} round ${round} (g ${g}, ${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${rounds[rounds.length - 1]!.foreignCores.toFixed(2)}${persist.complete ? `, persisted ${persist.complete.records} / ${persist["memory-only"]!.records} records` : ""}`);
  }
  const lastPersist = (arm: DurableArm) => [...rounds].reverse().find((r) => r.persist[arm] !== null)?.persist[arm] ?? null;
  return {
    budget,
    load: { complete: arms.complete.summary, "memory-only": arms["memory-only"].summary },
    fallback: { complete: arms.complete.fallback, "memory-only": arms["memory-only"].fallback },
    constants: { complete: arms.complete.constants, "memory-only": arms["memory-only"].constants },
    adaptiveCalibration: { trials: calA.trials, medians: calA.medians, constants: calA.constants, fitNs: calA.fitNs, learningCost: calA.learningCost, learningWall: calA.learningWall, learningCoreSeconds: calA.learningCoreSeconds, references: calA.references, allVerified: calA.allVerified },
    trials, rounds, references, prepared, memComplete: arms.complete.mem, memMemoryOnly: arms["memory-only"].mem, memA, meterEntries: meter.entries.length,
    memoryEvents: { complete: memoryEventsSummaryAR5(arms.complete.mem.events), memoryOnly: memoryEventsSummaryAR5(arms["memory-only"].mem.events), adaptationOnly: memoryEventsSummaryAR5(memA.events) },
    lastPersist: { complete: lastPersist("complete"), "memory-only": lastPersist("memory-only") },
  };
}
export type ProcessRunAR61 = Awaited<ReturnType<typeof runProcessAR61>>;

// ---------------------------------------------------------------------------
// Probes (P2, after the last measured round and persist; outside every total)

export async function runProbesAR61(run: ProcessRunAR61, o: { root: string; durablePath: string; durableDir: string; preregistrationHash: string; peerTmp: string | null; start: StartEvidenceAR6; anchors: AdapterAnchorsAR61 }) {
  // The AR-6 probes D1-D9 + AR-5a P1-P8, unchanged, on the complete arm's durable file and memory.
  const ar6 = await runProbesAR6({ prepared: run.prepared, memI: run.memComplete, budget: run.budget, constantsIntegrated: run.constants.complete } as unknown as ProcessRunAR6, { root: o.root, durablePath: o.durablePath, durableDir: o.durableDir, preregistrationHash: o.preregistrationHash, peerTmp: o.peerTmp, start: o.start });
  const k = run.constants.complete;
  const p0 = run.prepared[0]!;
  // R1: out-of-range chooser input refused; adapter inputs in [0, 1] for every P2 job.
  let r1Refused = false;
  try { selectInitialDepth({ complexity: 1.5, uncertainty: 0.5, expectedValue: 0.5, availableResources: 1 }); } catch (error) { r1Refused = /complexity must be inside \[0, 1\]/.test((error as Error).message); }
  const inRange = run.prepared.every((p) => { const a = adapterAR61(p.job.params, k, run.memComplete.recallInstances(p.job.index, 999), o.anchors).problem; return [a.complexity, a.uncertainty, a.expectedValue, a.availableResources].every((x) => x >= 0 && x <= 1); });
  // R2: an extra private child field in the remembered costs does not change the route; the chooser input has exactly four public fields.
  const rem = run.memComplete.recallInstances(p0.job.index, 999);
  const withPrivate = { ...rem, childState: [0.000001], __private_child_witness: [999] } as unknown as Partial<Record<AllocationIdAR5, number[]>>;
  const ra = routeAR61(p0.job.params, k, run.budget, rem, 0, o.anchors), rb = routeAR61(p0.job.params, k, run.budget, withPrivate, 0, o.anchors);
  const r2ok = ra.choice === rb.choice && JSON.stringify(ra.problem) === JSON.stringify(rb.problem) && Object.keys(ra.problem).sort().join(",") === "availableResources,complexity,expectedValue,uncertainty";
  // R3: an unverified outcome is refused by the write gate and cannot change the route (scratch copy of the durable file).
  const scratch = loadDurableAR6(o.durablePath, { preregistrationHash: o.preregistrationHash });
  const before = routeAR61(p0.job.params, k, run.budget, scratch.memory.recallInstances(p0.job.index, 999), 0, o.anchors);
  const wrote = scratch.memory.write({ job: p0.job.index, allocation: "w8", round: 14, verified: false, cost: 0.000123, outputSha256: p0.referenceSha256 }, p0.referenceSha256, true);
  const after = routeAR61(p0.job.params, k, run.budget, scratch.memory.recallInstances(p0.job.index, 999), 0, o.anchors);
  const r3ok = !wrote && before.choice === after.choice && JSON.stringify(before.problem) === JSON.stringify(after.problem);
  // R4: private child state is not readable: V1.0 seal refuses private reads; no worker thread alive after the run.
  const v10 = assertV10SealRejectsPrivateRead();
  const r4ok = v10.attempts > 0 && liveWorkersAR5() === 0;
  const routing = {
    R1: { refused: r1Refused && inRange, detail: `chooser input complexity 1.5 refused by the unchanged chooser: ${r1Refused}; adapter inputs of all ${run.prepared.length} P2 jobs inside [0, 1]: ${inRange}` },
    R2: { refused: r2ok, detail: `remembered costs with extra private child fields route to ${rb.choice} (${rb.scale}) vs ${ra.choice} (${ra.scale}) without them; chooser input fields: ${Object.keys(ra.problem).sort().join(", ")}` },
    R3: { refused: r3ok, detail: `unverified outcome write ${wrote ? "ACCEPTED" : "refused"} by the write gate; route before ${before.choice}, after ${after.choice}` },
    R4: { refused: r4ok, detail: `V1.0 seal refused ${v10.attempts} private child reads from the routing context; live worker threads after the run: ${liveWorkersAR5()}` },
  };
  return { durable: ar6.durable, ar5a: ar6.ar5a, routing, allRefused: ar6.allRefused && Object.values(routing).every((p) => p.refused) };
}
export type ProbesAR61 = Awaited<ReturnType<typeof runProbesAR61>>;

// ---------------------------------------------------------------------------
// Evaluation (pure: recomputed by the check from the recorded raw trials)

export type ProcessDataAR61 = {
  readonly trials: readonly TrialAR61[]; readonly rounds: readonly RoundAR61[];
  readonly fixed: Record<"complete" | "memory-only" | "adaptation-only", number>;
  readonly references: Record<string, string>;
};

export function bootstrapCIAR61(parts: readonly (readonly number[])[], constant: number, seed: number, resamples: number): [number, number] {
  const next = splitmix32(seed);
  const stats = new Float64Array(resamples);
  for (let b = 0; b < resamples; b += 1) {
    let s = constant;
    for (const d of parts) for (let i = 0; i < d.length; i += 1) s += d[next() % d.length]!;
    stats[b] = s;
  }
  stats.sort();
  return [stats[Math.floor(0.025 * resamples) - 1]!, stats[Math.floor(0.975 * resamples) - 1]!];
}

export function evaluateAR61(input: { p1: ProcessDataAR61; p2: ProcessDataAR61; jobs: readonly string[]; rounds: number; calibrationsVerified: boolean; probesRefused: boolean; restart: Record<DurableArm, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }>; seeds: { totalMemory: number; p2Memory: number; totalAdapt: number; p2Adapt: number }; resamples: number }) {
  const procs = [input.p1, input.p2] as const;
  const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  const perRound = (pd: ProcessDataAR61, system: SystemAR61) => {
    const out: number[] = [];
    for (let r = 1; r <= input.rounds; r += 1) {
      let s = 0;
      for (const t of pd.trials) if (t.stage === "measured" && t.round === r && t.system === system) s += t.cost;
      if (system === "complete" || system === "memory-only") s += pd.rounds.find((x) => x.stage === "measured" && x.round === r)?.persist[system]?.cost ?? 0;
      out.push(s);
    }
    return out;
  };
  const fixedOf = (pd: ProcessDataAR61, system: SystemAR61) => (system === "complete" || system === "memory-only" || system === "adaptation-only" ? pd.fixed[system] : 0);
  const series = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, procs.map((pd) => perRound(pd, s))])) as Record<SystemAR61, number[][]>;
  const roundsOnly = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, procs.map((_, i) => sum(series[s][i]!))])) as Record<SystemAR61, number[]>;
  const processTotals = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, procs.map((pd, i) => roundsOnly[s][i]! + fixedOf(pd, s))])) as Record<SystemAR61, number[]>;
  const totals = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, sum(processTotals[s])])) as Record<SystemAR61, number>;
  const p2Totals = Object.fromEntries(SYSTEMS_AR61.map((s) => [s, processTotals[s][1]!])) as Record<SystemAR61, number>;
  const diff = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]!);
  const vs = (x: SystemAR61, seedTotal: number, seedP2: number) => {
    const d1 = diff(series[x][0]!, series.complete[0]!), d2 = diff(series[x][1]!, series.complete[1]!);
    const kTotal = fixedOf(input.p1, x) + fixedOf(input.p2, x) - fixedOf(input.p1, "complete") - fixedOf(input.p2, "complete");
    const kP2 = fixedOf(input.p2, x) - fixedOf(input.p2, "complete");
    return {
      gapTotal: totals[x] - totals.complete, ciTotal: bootstrapCIAR61([d1, d2], kTotal, seedTotal, input.resamples),
      gapP2: p2Totals[x] - p2Totals.complete, ciP2: bootstrapCIAR61([d2], kP2, seedP2, input.resamples),
      gapP1: processTotals[x][0]! - processTotals.complete[0]!,
      inRound: { p1: roundsOnly[x][0]! - roundsOnly.complete[0]!, p2: roundsOnly[x][1]! - roundsOnly.complete[1]! },
      fixed: { p1: fixedOf(input.p1, x) - fixedOf(input.p1, "complete"), p2: fixedOf(input.p2, x) - fixedOf(input.p2, "complete") },
    };
  };
  const against = {
    "memory-only": vs("memory-only", input.seeds.totalMemory, input.seeds.p2Memory),
    "adaptation-only": vs("adaptation-only", input.seeds.totalAdapt, input.seeds.p2Adapt),
  };
  const bestBaseline = BASELINE_AR61.reduce((b, s) => (totals[s] < totals[b] ? s : b), BASELINE_AR61[0] as BaselineAR61);
  const bestBaselineP2 = BASELINE_AR61.reduce((b, s) => (p2Totals[s] < p2Totals[b] ? s : b), BASELINE_AR61[0] as BaselineAR61);
  const baseline = { best: bestBaseline, bestP2: bestBaselineP2, ...vs(bestBaseline, input.seeds.totalMemory + 100, input.seeds.p2Memory + 100), gapP2Best: p2Totals[bestBaselineP2] - p2Totals.complete };
  // Restart derivation (complete).
  const p2Complete = input.p2.trials.filter((t) => t.system === "complete" && t.stage === "measured");
  const firstRound = p2Complete.filter((t) => t.round === 1);
  const jobsUsingLoaded = firstRound.filter((t) => (t.durable?.loadedIdsUsed ?? 0) >= 1).map((t) => t.job);
  const mirrorAll = [...input.p1.trials, ...input.p2.trials].filter((t) => t.system === "complete" && t.stage === "measured").every((t) => t.durable?.mirrorMatches === true);
  const rc = input.restart.complete;
  const derivedFromLoaded = rc.fileAccepted && rc.calibrationAccepted && rc.loadedSha256 !== null && rc.loadedSha256 === rc.p1LastPersistSha256 && firstRound.length === input.jobs.length && jobsUsingLoaded.length === input.jobs.length && mirrorAll;
  const rm = input.restart["memory-only"];
  const memoryOnlyLoaded = rm.fileAccepted && rm.calibrationAccepted && rm.loadedSha256 !== null && rm.loadedSha256 === rm.p1LastPersistSha256;
  // Completeness, verification, noise.
  const measuredAll = [...input.p1.trials, ...input.p2.trials].filter((t) => t.stage === "measured");
  const expected = PROCESSES_AR61 * input.rounds * input.jobs.length * SYSTEMS_AR61.length;
  const complete = measuredAll.length === expected && measuredAll.every((t) => t.ok);
  const allVerified = input.calibrationsVerified && procs.every((pd) => pd.trials.filter((t) => t.ok).every((t) => t.verified && t.outputSha256 === pd.references[`${t.globalRound}|${t.job}`]));
  const measuredNoise = procs.flatMap((pd) => pd.rounds.filter((n) => n.stage === "measured"));
  const meanForeign = measuredNoise.reduce((s, n) => s + n.foreignCores, 0) / Math.max(1, measuredNoise.length);
  const maxForeign = Math.max(...measuredNoise.map((n) => n.foreignCores));
  const noisePass = meanForeign <= 1.0 && maxForeign <= 2.0;
  const cis = [against["memory-only"].ciTotal, against["memory-only"].ciP2, against["adaptation-only"].ciTotal, against["adaptation-only"].ciP2];
  const restartSurvival = derivedFromLoaded && against["memory-only"].gapP2 > 0 && against["memory-only"].ciP2[0] > 0 && against["adaptation-only"].gapP2 > 0 && against["adaptation-only"].ciP2[0] > 0;
  let verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  let reason: string;
  const fmt = (c: readonly number[]) => `[${c[0]!.toFixed(4)}, ${c[1]!.toFixed(4)}]`;
  const names = ["total vs memory-only", "P2 vs memory-only", "total vs adaptation-only", "P2 vs adaptation-only"];
  if (!allVerified) { verdict = "NOT MET"; reason = "an output did not match its reference"; }
  else if (!input.probesRefused) { verdict = "NOT MET"; reason = "a probe was not refused as declared"; }
  else if (!complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial failed"; }
  else if (!noisePass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean foreign load ${meanForeign.toFixed(3)}, max ${maxForeign.toFixed(3)} cores)`; }
  else if (!derivedFromLoaded) { verdict = "NOT MET"; reason = "P2's complete decisions are not demonstrably derived from loaded durable records"; }
  else if (cis.some((c) => c[1] <= 0)) { verdict = "NOT MET"; reason = `CI entirely at or below zero: ${cis.map((c, i) => (c[1] <= 0 ? `${names[i]} ${fmt(c)}` : null)).filter(Boolean).join("; ")}`; }
  else if (cis.some((c) => c[0] <= 0)) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `CI straddles zero: ${cis.map((c, i) => (c[0] <= 0 ? `${names[i]} ${fmt(c)}` : null)).filter(Boolean).join("; ")}`; }
  else { verdict = "MET"; reason = `complete below memory-only and adaptation-only on the total and on P2, all four CIs above zero: ${cis.map((c, i) => `${names[i]} ${fmt(c)}`).join("; ")}`; }
  // Routing-option breakdown, divergence, ROE.
  const completeAll = measuredAll.filter((t) => t.system === "complete");
  const scaleCounts = (p: 1 | 2) => Object.fromEntries(SCALES_AR61.map((s) => [s, completeAll.filter((t) => t.process === p && t.durable?.route?.scale === s).length])) as Record<ScaleAR61, number>;
  const actions = (p: 1 | 2) => { const out: Record<string, number> = { none: 0, hold: 0, expand: 0, contract: 0 }; for (const t of completeAll) if (t.process === p) out[t.durable?.route?.adjust?.action ?? "none"]! += 1; return out; };
  const flows = procs.flatMap((pd) => pd.rounds.filter((r) => r.stage === "measured").flatMap((r) => SYSTEMS_AR61.flatMap((s) => Object.entries(r.flow[s]).map(([a, f]) => ({ process: r.process, round: r.round, system: s, allocation: a, divergence: f!.inflow - f!.outflow, inflow: f!.inflow })))));
  const divergence = { cells: flows.length, maxAbs: Math.max(0, ...flows.map((f) => Math.abs(f.divergence))), nonZero: flows.filter((f) => f.divergence !== 0).length, inflowTotal: sum(flows.map((f) => f.inflow)), completeByScale: Object.fromEntries(SCALE_ALLOCATIONS_AR61.map((a, i) => [SCALES_AR61[i]!, { inflow: sum(flows.filter((f) => f.system === "complete" && f.allocation === a).map((f) => f.inflow)), maxAbs: Math.max(0, ...flows.filter((f) => f.system === "complete" && f.allocation === a).map((f) => Math.abs(f.divergence))) }])) };
  const choiceCounts = (s: SystemAR61, p: 1 | 2) => Object.fromEntries(ALLOCATIONS_AR5.map((a) => [a.id, measuredAll.filter((t) => t.system === s && t.process === p && t.allocation === a.id).length]));
  const roeOf = (s: DurableArm) => { const rows = measuredAll.filter((t) => t.system === s).map((t) => t.durable!.roe!).filter(Boolean); return { decisions: rows.length, retained: rows.filter((d) => d.retain).length, written: measuredAll.filter((t) => t.system === s && t.durable?.written).length }; };
  const subTotals = (s: DurableArm) => Object.fromEntries((["observe", "audit", "plan", "delegate", "roe", "writeGate", "write"] as const).map((k) => [k, measuredAll.filter((t) => t.system === s).reduce((a, t) => a + (t.durable?.subNs[k] ?? 0), 0) / 1e9]));
  const perJob = input.jobs.map((job) => {
    const rows = (s: SystemAR61, p: 1 | 2) => (p === 1 ? input.p1 : input.p2).trials.filter((t) => t.stage === "measured" && t.job === job && t.system === s);
    return { job, p1: Object.fromEntries(SYSTEMS_AR61.map((s) => [s, sum(rows(s, 1).map((t) => t.cost))])), p2: Object.fromEntries(SYSTEMS_AR61.map((s) => [s, sum(rows(s, 2).map((t) => t.cost))])), completeScales: { p1: Object.fromEntries(SCALES_AR61.map((sc) => [sc, rows("complete", 1).filter((t) => t.durable?.route?.scale === sc).length])), p2: Object.fromEntries(SCALES_AR61.map((sc) => [sc, rows("complete", 2).filter((t) => t.durable?.route?.scale === sc).length])) } };
  });
  return {
    rounds: input.rounds, totals, p2Totals, processTotals, roundsOnly, fixed: { p1: input.p1.fixed, p2: input.p2.fixed }, against, baseline,
    restart: { ...input.restart, derivedFromLoaded, jobsUsingLoadedInFirstP2Round: jobsUsingLoaded.length, mirrorAll, memoryOnlyLoaded, restartSurvival },
    complete, allVerified, noise: { meanForeign, maxForeign, pass: noisePass }, probesRefused: input.probesRefused, verdict, reason,
    routing: { scales: { p1: scaleCounts(1), p2: scaleCounts(2) }, actions: { p1: actions(1), p2: actions(2) }, memoryFallbacks: completeAll.filter((t) => t.durable?.route?.memoryFallback).length },
    choices: Object.fromEntries((["complete", "memory-only", "adaptation-only"] as const).map((s) => [s, { p1: choiceCounts(s, 1), p2: choiceCounts(s, 2) }])),
    divergence, roe: { complete: roeOf("complete"), "memory-only": roeOf("memory-only") }, subSeconds: { complete: subTotals("complete"), "memory-only": subTotals("memory-only") }, perJob,
  };
}
export type EvaluationAR61 = ReturnType<typeof evaluateAR61>;

export const STRATEGIC_FIELDS_AR61 = {
  hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; AR-6.1 is general-purpose CPU dispatch on the bot's machine, not 4D-SCP hardware",
  power: "needs real board",
  acquisition_gate: "LOCKED (0 of 5)",
  customer_acquisition: "later (not claimed)",
  customer_feedback_gate: false,
  customer_facing_product: false,
  phi: false,
  clinical_claims: false,
  level4_writes: false,
  level4_imports: `${["src", "lib", "level4"].join("/")}/roe.ts (read-only; gatedImprovement)`,
  scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
  divergence_free_routing: "design hypothesis (recorded); measured property logged; not a success criterion",
} as const;

export type { JobSpecAR5 };
export { existsSync };
