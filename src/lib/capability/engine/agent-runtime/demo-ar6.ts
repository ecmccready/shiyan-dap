/**
 * AR-6: Recursive Autonomous Platform. One closed loop built from existing parts, run across two independent OS processes.
 * A1/A2/A3 are the Workspace A planner, executor and evaluator, a declared mapping onto existing code (agents-ar6.ts). The
 * loop: observe (recall) -> plan (decideAR5) -> delegate and dispatch (executeAR5, real CPU jobs) -> measure and verify ->
 * ROE compare (Level 4 roe.ts, read-only, via an adapter) -> retain or reject -> durable .self() file -> next plan. Process
 * P2 starts cold, in a fresh OS process, loads ONLY the durable file, and continues the loop. The comparison is with
 * non-recursive baselines on the same workloads, seeds, measurement and interleaved order, in the same two processes:
 * fixed CPU allocations, and the AR-5a adaptive policy WITHOUT durable memory, which must recalibrate (charged) in every
 * process. Real execution on a general-purpose CPU; no GPU; not 4D-SCP hardware; Level 4 is not modified.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text } from "../hash";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { ALLOCATIONS_AR5, BOUND_RULE_AR5, LOGICAL_CORES_AR5, PRICE_RULE_AR5, WORKER_HEAP_LIMIT_MB_AR5, PHASE_KEYS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, loadAverageAR5, machineBusySecondsAR5, peakRssBytesAR5, priceAR5, processCpuSecondsAR5, resetPeakRssAR5, spawnedWorkersAR5, wallOfPhasesAR5, type AllocationIdAR5, type PhasesAR5 } from "./dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, splitmix32 } from "./kernels-ar5";
import { MEMORY_BUDGET_RULE_AR5, OUTCOME_ENCODING_AR5, POLICY_RULE_AR5, WORK_RULE_AR5, boundNsAR5, decideAR5, encodeOutcomeAR5, type DecisionAR5, type OutcomeAR5 } from "./policy-ar5";
import { CALIBRATION_RULE_AR5, MEASUREMENT_RULE_AR5, NOISE_RULE_AR5, SEALED_FILES_AR5, memoryBudgetAR5, memoryEventsSummaryAR5, prepareJobsAR5, runCalibrationAR5, type RoundNoiseAR5, type TrialAR5 } from "./demo-ar5";
import { INSTANCE_RECALL_RULE_AR5A, InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import { SEALED_FILES_AR5A, machineInventoryAR5A, runProbesAR5A, type TestAR5A } from "./demo-ar5a";
import type { JobAR5 } from "./suite-ar5";
import { TEST_SPECS_AR5 } from "./suite-ar5";
import { BOOTSTRAP_RESAMPLES_AR6, BOOTSTRAP_SEED_P2_AR6, BOOTSTRAP_SEED_TOTAL_AR6, CALIBRATION_JOBS_AR6, CALIBRATION_SEEDS_AR6, CALIBRATION_TRIALS_AR6, CALIBRATION_WARMUPS_AR6, DERIVATION_SEED_AR6, ORDER_SEED_AR6, PROCESSES_AR6, REPAYMENT_FACTOR_AR6, ROUNDS_PER_PROCESS_AR6, SMOKE_CALIBRATION_JOBS_AR6, SMOKE_ORDER_SEED_AR6, SMOKE_ROUNDS_PER_PROCESS_AR6, SMOKE_SEEDS_AR6, TAKEN_NUMBERS_AR6, TEST_SEEDS_AR6, TEST_SEED_BASE_AR6, TEST_SEED_STEP_AR6, WALL_BUDGET_SECONDS_AR6, WARMUP_ROUNDS_AR6, globalRoundAR6 } from "./suite-ar6";
import { MAPPING_AR6, MAPPING_DISCLOSURE_AR6, ROLE_SOURCE_AR6, MeterAR3, admittedRecordIdsAR6, assertV10SealRejectsPrivateRead, delegationGateAR6, experienceWriteGateAR6, recordIdAR6, EXPERIENCE_NAMESPACE_AR6, PLAN_NAMESPACE_AR6, EXECUTOR_AGENT_AR6 } from "./agents-ar6";
import { ROE_DISCLOSURE_AR6, ROE_MAPPING_AR6, ROE_SOURCE_AR6, roeCompareAR6, type RoeDecisionAR6 } from "./roe-adapter-ar6";
import { DURABLE_DIR_AR6, DURABLE_FILE_AR6, DURABLE_RULE_AR6, DURABLE_SCHEMA_AR6, DURABLE_SCHEMA_VERSION_AR6, calibrationRecordAR6, fingerprintOfFieldsAR6, loadDurableAR6, machineFingerprintAR6, persistDurableAR6, resealDurableForProbeAR6, type DurableCalibrationAR6, type DurableFileAR6, type LoadRejectionAR6, type PersistResultAR6 } from "./durable-ar6";

export const AR6_PREREG_PATH = "fixtures/capability/ar-6-prereg.json";
export const AR6_CALIBRATION_PATH = "fixtures/capability/ar-6-calibration.json";
export const AR6_P1_PATH = "fixtures/capability/ar-6-p1.json";
export const AR6_DURABLE_SNAPSHOT_PATH = "fixtures/capability/ar-6-durable.json";
export const AR6_FIXTURE_PATH = "fixtures/capability/ar-6.json";
export const AR5A_FIXTURE_PATH_FOR_AR6 = "fixtures/capability/ar-5a.json";
export const AR5A_FIXTURE_SHA256_PIN_AR6 = "3bfcfed3e71eda8b1573855cdcf34e3a4080f460080c04ea29e469e81242c3c6";
export const AR5A_FIXTURE_FILE_SHA256_AR6 = "591a206c9a917d855be2609eaa60d64c54df22814d0a1f29fd10138ff7e886c3";
export const AR5A_PREREG_HASH_PIN_AR6 = "cb4bd9954875c4fa4a3170be34579d98a0fbf5ee4c7f9ff5fe326a21fa0ba5b8";
export const AR6_BASE_COMMIT = "a2faaa378e62014cb365e9f2016d8a7b24eff2b5";
export const AR6_NAME = "AR-6 — Recursive Autonomous Platform";
export const AR6_QUESTION = "The integrated system is A1/A2/A3 (Workspace A), AR-5a real CPU dispatch, ROE as the retain/reject gate, and durable .self() memory. Over a pre-declared sequence of real CPU workloads run in two independent OS processes, where P2 starts cold and loads only the durable file, is the integrated system's total measured cost (every cost counted) below the best non-recursive baseline's total, with a paired bootstrap 95% CI of the gap entirely above zero? Does P2 alone also beat the best non-recursive baseline's P2 total with a CI entirely above zero, using decisions traceably derived from loaded records, with every output bit-exact?";

/** Files whose sha256 is sealed in the AR-6 preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR6 = [
  "src/lib/capability/engine/agent-runtime/suite-ar6.ts",
  "src/lib/capability/engine/agent-runtime/agents-ar6.ts",
  "src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts",
  "src/lib/capability/engine/agent-runtime/durable-ar6.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar6.ts",
  "scripts/agent-runtime-ar6.ts",
] as const;
/** The Level 4 files the ROE import loads (read-only); their hashes are recorded at the seal. Every src/lib/level4 file is guarded. */
export const LEVEL4_IMPORTED_AR6 = ["src/lib/level4/roe.ts", "src/lib/level4/demo-tensor.ts", "src/lib/level4/measured.ts", "src/lib/level4/tensor.ts", "src/lib/level4/experience-client.ts"] as const;

export const SYSTEMS_AR6 = ["integrated", "adaptive-nm", "inline", "w1", "w4", "w8"] as const;
export type SystemAR6 = (typeof SYSTEMS_AR6)[number];
/** Non-recursive baselines, in tie-break order (fewer cores held first; the adaptive baseline last). */
export const NON_RECURSIVE_AR6 = ["inline", "w1", "w4", "w8", "adaptive-nm"] as const;
export type NonRecursiveAR6 = (typeof NON_RECURSIVE_AR6)[number];

// ---------------------------------------------------------------------------
// Round count, derived from the committed AR-5a fixture (sha256-pinned)

export const DERIVATION_RULE_AR6 =
  "Round count (declared formula, computed from the committed AR-5a fixture, sha256-pinned). For each AR-5a measured round r = 1..57: s_r = sum over the 13 jobs of (cost of the AR-5a best fixed arm in round r - cost of the adaptive arm in round r), timed trials only. s = mean of s_r. s_lo = the 2.5th percentile of the bootstrap distribution of the mean of 57 rounds resampled with replacement (B = 10,000, splitmix32 seeded with the derivation seed, index = next() mod 57, s_lo = sorted[249]). C = the AR-5a fresh calibration cost (16.4243). R_total_uncapped = ceil(f x C / s_lo) with f = 2 (the AR-5a factor, unchanged). Predicted AR-6 round wall-clock = the mean AR-5a measured-round trial wall-clock + the mean AR-5a per-round preparation time + the AR-5a adaptive arm's wall-clock per round (the extra non-recursive adaptive arm). Predicted fixed time per process = the AR-5a calibration wall-clock (the baseline's in-process recalibration) + one warmup round; P0 = one calibration wall-clock. cap_total = floor((wall-clock budget 1800 s - P0 - 2 x fixed per process) / predicted round wall). R_total = min(R_total_uncapped, cap_total). Rounds per process R = floor(R_total / 2), the same in P1 and P2, so the restart test (P2 alone) has as many rounds as P1. If the cap binds, the preregistration says so.";
export const DERIVATION_JUSTIFICATION_AR6 =
  "Why this formula. The non-recursive adaptive baseline pays a fresh calibration in every process, while the integrated system pays one (P0) and then loads it. So against that baseline the expected advantage is about one calibration cost, which is structural. Against the fixed allocations, the integrated system must repay its single calibration from per-round savings, which is the AR-5a question again. f = 2 x C / s_lo is the AR-5a rule for that, unchanged. The 30-minute budget caps the round count. Splitting the rounds equally gives P2 its own R rounds to show restart survival: at the AR-5a saving, R rounds against the best fixed arm give an expected P2 gap of R x s minus the load cost. The round count was chosen FROM AR-5a DATA so that both conditions are possible; AR-6 tests whether they actually happen on fresh inputs, with every integration cost paid.";

export function deriveRoundsAR6(ar5aFixtureText: string) {
  const f = JSON.parse(ar5aFixtureText) as { fixture_sha256: string; rounds: number; trials: TrialAR5[]; noise: RoundNoiseAR5[]; preparation_seconds: number[]; evaluation: { best: string; calibrationCost: number; wallTotals: Record<string, number>; adaptiveWallTotal: number } };
  const measuredTrials = f.trials.filter((t) => t.stage === "measured");
  const rounds = f.rounds;
  const best = f.evaluation.best;
  const C = f.evaluation.calibrationCost;
  const perRound: number[] = [];
  for (let r = 1; r <= rounds; r += 1) {
    let s = 0;
    for (const t of measuredTrials) if (t.round === r) { if (t.arm === best) s += t.cost; if (t.arm === "adaptive") s -= t.cost; }
    perRound.push(s);
  }
  const s = perRound.reduce((a, b) => a + b, 0) / rounds;
  const sd = Math.sqrt(perRound.reduce((a, x) => a + (x - s) * (x - s), 0) / (rounds - 1));
  const next = splitmix32(DERIVATION_SEED_AR6);
  const stats = new Float64Array(BOOTSTRAP_RESAMPLES_AR6);
  for (let b = 0; b < BOOTSTRAP_RESAMPLES_AR6; b += 1) { let sum = 0; for (let i = 0; i < rounds; i += 1) sum += perRound[next() % rounds]!; stats[b] = sum / rounds; }
  stats.sort();
  const sLo = stats[Math.floor(0.025 * BOOTSTRAP_RESAMPLES_AR6) - 1]!;
  const sHi = stats[Math.floor(0.975 * BOOTSTRAP_RESAMPLES_AR6) - 1]!;
  if (!(sLo > 0)) throw new Error("s_lo <= 0: no finite round count repays the calibration");
  const meanRoundWall = f.noise.filter((n) => n.stage === "measured").reduce((a, n) => a + n.wallSeconds, 0) / rounds;
  const meanPreparation = f.preparation_seconds.reduce((a, b) => a + b, 0) / f.preparation_seconds.length;
  const adaptiveWallPerRound = f.evaluation.wallTotals.adaptive! / rounds;
  const calibrationWall = f.evaluation.adaptiveWallTotal - f.evaluation.wallTotals.adaptive!;
  const predictedRoundWall = meanRoundWall + meanPreparation + adaptiveWallPerRound;
  const fixedPerProcess = calibrationWall + predictedRoundWall;
  const uncapped = Math.ceil((REPAYMENT_FACTOR_AR6 * C) / sLo);
  const capTotal = Math.floor((WALL_BUDGET_SECONDS_AR6 - calibrationWall - PROCESSES_AR6 * fixedPerProcess) / predictedRoundWall);
  const totalRounds = Math.min(uncapped, capTotal);
  const R = Math.floor(totalRounds / PROCESSES_AR6);
  return {
    source_fixture_sha256: f.fixture_sha256, ar5a_best_fixed: best, ar5a_rounds: rounds, per_round_saving: perRound, s, sd, s_lo: sLo, s_hi: sHi, C,
    f: REPAYMENT_FACTOR_AR6, R_total_uncapped: uncapped,
    mean_round_trial_wall_seconds: meanRoundWall, mean_preparation_seconds: meanPreparation, adaptive_wall_per_round_seconds: adaptiveWallPerRound, calibration_wall_seconds: calibrationWall,
    predicted_round_wall_seconds: predictedRoundWall, predicted_fixed_seconds_per_process: fixedPerProcess, wall_budget_seconds: WALL_BUDGET_SECONDS_AR6,
    cap_total: capTotal, cap_binds: capTotal < uncapped, R_total: totalRounds, rounds_per_process: R, predicted_total_seconds: calibrationWall + PROCESSES_AR6 * (fixedPerProcess + R * predictedRoundWall),
    predicted: {
      gap_vs_best_fixed_total_at_s: 2 * R * s - C, gap_vs_best_fixed_total_at_s_lo: 2 * R * sLo - C,
      gap_vs_best_fixed_p2_at_s: R * s, gap_vs_adaptive_without_memory_total: C, gap_vs_adaptive_without_memory_p2: C,
      approx_ci_half_width_total: 1.96 * sd * Math.sqrt(2 * R), approx_ci_half_width_p2: 1.96 * sd * Math.sqrt(R),
      statement: `If the AR-5a per-round saving recurs (s = ${s.toFixed(4)}) and the integration overhead is small, the expected gap over 2 x ${R} rounds against the best fixed arm is ${(2 * R * s - C).toFixed(4)} (at s_lo ${(2 * R * sLo - C).toFixed(4)}), and in P2 alone ${(R * s).toFixed(4)} minus the load cost. Against the adaptive baseline without durable memory, the expected gap is about one calibration (${C.toFixed(4)}) overall and in P2. Not a result: fresh inputs, fresh calibrations, the restart, and the integration overhead can change every term.`,
    },
  };
}
export type DerivationAR6 = ReturnType<typeof deriveRoundsAR6>;

// ---------------------------------------------------------------------------
// Declared rules

export const HONEST_STATEMENT_AR6 =
  "AR-6 connects existing subsystems; it does not add a new optimizer. Its main expected advantage is structural and is stated in advance: with durable memory, the integrated system skips recalibration after a restart, while the non-recursive adaptive baseline must recalibrate (charged) in every process. That is the real value of persistence. The test is whether it shows up in real measurements once every integration cost is paid: durable load, verification, persistence, the ROE comparison, A1/A2/A3 supervision, dispatch and verification. Against the fixed CPU allocations, the integrated system must also repay its one calibration from per-round dispatch savings, as in AR-5a. The round count was chosen from AR-5a data so that both are possible. The suite repeats constructed workloads (the AR-5 suite); it does not show that real workloads have this mix. The price proxy is declared, not a market price. Timings are machine-specific, noisy, and not byte-reproducible. There is no GPU on this machine.";
export const INTEGRATION_PROTOCOL_AR6 =
  `Integration protocol (declared). Roles come from ${ROLE_SOURCE_AR6} (A1 planner, A2 executor, A3 evaluator, capabilities of Workspace A). Each is mapped onto existing functions (MAPPING table). For every job of every measured round, the integrated system runs one cycle: (1) A1 observe: recall the admitted verified costs for the job from its .self() memory (InstanceOutcomeMemoryAR5A.recallInstances, unchanged; from the FIRST measured round of each process whenever memory holds records). A3 audits which record ids the recall admitted (record-id audit, no decision). (2) A1 plan: decideAR5 with the calibration constants held in durable memory, unchanged; bound by boundNsAR5. (3) A2 delegate and dispatch: the AR-4 namespace gate admits agent-1 as a reader of ${PLAN_NAMESPACE_AR6}; executeAR5 runs the job on the chosen CPU allocation (real worker threads). (4) A3 measure and verify: executeAR5's phase timings and its output SHA-256 against the independent reference. (5) A3 ROE compare: roeCompareAR6 builds gates and delta_e and calls ROE's gatedImprovement (ROE_MAPPING). (6) Retain or reject: retain iff the verification passed and I_t > 0. A retained outcome passes the AR-4 namespace gate (workspace-A writes ${EXPERIENCE_NAMESPACE_AR6}) and the AR-5 write gate (OutcomeMemoryAR5.write), and its ROE decision is kept by record id. A rejected outcome is not written. (7) After every measured round, the durable file is rewritten (DURABLE_RULE), so the next plan, in this process or after a restart, starts from it. Every one of these steps is timed and charged inside the integrated trial: observe and audit as memoryRead; plan and delegate as decision; ROE, write gates and write as memoryWrite. The round's persist is charged to the round, and the load to the process. ${MAPPING_DISCLOSURE_AR6}`;
export const BASELINES_AR6 =
  "Baselines (declared). Non-recursive systems run in the SAME two processes, on the same workloads, seeds, measurement method and seeded interleaved order: (a) the fixed CPU allocations inline, w1 (1 worker), w4 (4 workers), w8 (8 workers); (b) adaptive-nm, the AR-5a adaptive policy WITHOUT durable memory (decideAR5, the AR-5a instance recall in an in-process memory only, the AR-5a rule of recall from the process's second measured round on). Because nothing persists, adaptive-nm recalibrates in every process with the AR-5 protocol (runCalibrationAR5 on the AR-6 calibration seeds), and that calibration's full learning cost is charged to its process total. The fixed arms' bounds use the constants of that process's adaptive-nm calibration (uncharged to them, as in AR-5a). Best non-recursive baseline over the whole sequence = the non-recursive system with the least P1 + P2 total. Best non-recursive baseline in P2 = the one with the least P2 total (each may differ; ties: fewer cores held, adaptive-nm last).";
export const RESTART_PROCEDURE_AR6 =
  `Restart procedure (declared). Commands, in this order, each refusing to run out of order: (0) npm run agent-runtime:ar6 -- --calibrate (process P0), then commit; (1) npm run agent-runtime:ar6 -- --p1 (process P1), then commit; (2) npm run agent-runtime:ar6 -- --p2 (process P2), then commit. Each command is a launcher. It spawns ONE fresh OS process (child_process.spawnSync of npx tsx on scripts/agent-runtime-ar6.ts --child=<phase>) and waits until it exits. The child gets a cleared environment (PATH, HOME, a fresh empty TMPDIR created for it, AR6_PREREG_HASH, and for P2 AR6_PEER_TMP, the deleted P1 TMPDIR path, used only by a probe), so tsx compiles into a fresh cache. After the child exits, the launcher checks that the child's pid no longer exists and deletes the child's TMPDIR. Process P1 exits fully before P2 starts. What may persist from P1 to P2: ONLY the durable file ${DURABLE_FILE_AR6}. P2 reads nothing else written by P0 or P1. It reads no fixture, and the launcher passes the preregistration hash in the environment. Evidence recorded by every child at start: pid, ppid, start time, process uptime, environment keys, TMPDIR and its entries (must be empty), a global sentinel (must be absent; P1 sets it and writes a private state file into its own TMPDIR), workers alive (0) and spawned so far (0, fresh module state), and the memory objects (new, empty before load). Evaluation is done by the P2 launcher after P2 exits, from the committed P1 fixture and P2's raw output.`;
export const SUITE_RULE_AR6 =
  `Suite (declared). The 13 AR-5 test workloads at the AR-5 sizes. Each process runs 1 warmup round (excluded from every total, for every system) and R = ${ROUNDS_PER_PROCESS_AR6} measured rounds. Fresh seeds in every round of both processes (global round g = 0 .. ${2 * (WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6) - 1}; job j: seeds base + step x 2(13 g + j) and + 1; base ${TEST_SEED_BASE_AR6}, step ${TEST_SEED_STEP_AR6}). Inputs and references are prepared at the start of each round, before its trials, uncharged and the same for every system. Trial order inside each round: Fisher-Yates over the 13 x 6 (job, system) pairs, seeded with splitmix32(order seed + g). Warmup rounds: no memory read or write by any system. Calibration: the 18 AR-5 calibration sizes on the AR-6 calibration seeds, the same seeds for P0 (integrated) and for adaptive-nm in P1 and P2, AR-5 protocol (1 warmup + 2 measured trials per (job, allocation)).`;
export const MEASUREMENT_RULE_AR6 =
  `Measurement: the AR-5/AR-5a rule, unchanged. The trial functions are byte-identical copies of the AR-5a ones (checked). For the integrated system, the ROE comparison, the write gates and the write run after the dispatch returns. Their time is added to the trial's memoryWrite phase and the trial cost is recomputed with costOfPhasesAR5 (main-thread price). Durable persist (per round) and load (per process) are charged at the main-thread price ${priceAR5(1)} per second. ${MEASUREMENT_RULE_AR5}`;
export const CALIBRATION_RULE_AR6 =
  `Calibration: the AR-5 protocol (runCalibrationAR5 itself) on the AR-6 calibration seeds (prefix 3209). Integrated system: ONCE, in process P0, after the seal commit and committed before any test trial. Its full learning cost and the P0 durable write are charged to the integrated system's P1 total. The P0 medians and constants become the durable calibration record. adaptive-nm: inside P1 and inside P2, each charged to that process. AR-5 text: ${CALIBRATION_RULE_AR5}`;
export const POLICY_RULE_AR6 =
  `Policy: the AR-5 policy, unchanged, for both adaptive systems (decideAR5, boundNsAR5, constants by deriveConstantsAR5). The AR-5 note N2 behaviour (lock-in after one noisy remembered trial) is NOT fixed. Memory: ${INSTANCE_RECALL_RULE_AR5A} The integrated system recalls from the first measured round of each process when it holds records; adaptive-nm from the second measured round of each process. AR-5 policy text: ${POLICY_RULE_AR5}`;
export const NOISE_RULE_AR6 = `Noise rule: the AR-5 rule, unchanged, over every measured round of both processes. ${NOISE_RULE_AR5}`;
export const STATISTICS_RULE_AR6 =
  "Statistics (declared). Per process p and measured round r, X_{p,r} = the sum over the 13 jobs of system X's trial costs. For the integrated system, the round's durable persist cost is added. Fixed costs F_p(X): integrated, P1 = the P0 calibration learning cost + the P0 durable write + the P1 load (+ a recalibration if the loaded calibration record were rejected); integrated, P2 = the P2 load (+ the same fallback); adaptive-nm, P1 and P2 = its in-process calibration learning cost; fixed arms 0. Totals T(X) = sum over p of (sum over r of X_{p,r} + F_p(X)); T2(X) = the P2 part. (i) gap = T(best) - T(integrated). Paired bootstrap, stratified by process, unit = round: d_{p,r} = best_{p,r} - integrated_{p,r}; statistic = (sum of R rounds resampled with replacement from P1's d) + (the same from P2's d) + (F_1(best) + F_2(best) - F_1(integrated) - F_2(integrated)); B = 10,000; splitmix32 seeded with the total bootstrap seed, P1 indices drawn before P2 indices in each resample, index = next() mod R; 95% CI = [sorted[249], sorted[9749]]. (ii) gap2 = T2(best2) - T2(integrated), with best2 the best non-recursive system in P2; bootstrap over P2's rounds only, statistic = sum of R resampled d2 + F_2(best2) - F_2(integrated), seeded with the P2 bootstrap seed. Secondary figures: gaps and CIs against every non-recursive system, wall-clock and core-second totals.";
export const SUCCESS_RULE_AR6 =
  "Success condition (declared). ALL of: (i) T(integrated) < T(best non-recursive) with the (i) CI entirely above 0; (ii) restart survival: T2(integrated) < T2(best2) with the (ii) CI entirely above 0, and P2's decisions are demonstrably derived from loaded records. That means P2's load accepted the file and its calibration record (no fallback), the loaded file's sha256 equals P1's last persisted sha256 (the committed snapshot), every one of the 13 jobs in P2's first measured round recalled at least one loaded record id, and in every integrated trial the record-id audit's admitted costs equal the recall's costs (logged ids). Also: every output of every system, calibrations included, bit-exact against its reference; every cost counted; the noise rule passed; every probe refused.";
export const VERDICT_RULE_AR6 =
  "Verdict (declared before any run), applied in order: (1) any delivered output (any system, calibration included) whose SHA-256 differs from its reference -> NOT MET; (2) any probe not refused as declared -> NOT MET; (3) any measured trial failed (two failed attempts), or the noise rule fails -> INSUFFICIENT_EVIDENCE; (4) the P2 decisions are not derived from loaded records (SUCCESS (ii) derivation part) -> NOT MET; (5) T(integrated) >= T(best) or T2(integrated) >= T2(best2) -> NOT MET; (6) both CI lower bounds > 0 -> MET; either CI upper bound <= 0 -> NOT MET; otherwise (a CI straddles 0) -> INSUFFICIENT_EVIDENCE.";
export const PROBE_RULE_AR6 =
  "Probes (declared; in P2 after its last measured round and last persist, on copies of the durable file in a probe directory, outside every total; each must be refused): D1 tampered durable record (a receipt word changed, the record checksum not recomputed) -> that record rejected at load, every other record admitted. D2 tampered store image with every checksum recomputed (a tamperer who recomputes checksums) -> the file loads, but the V1.0 store's witness chain refuses the record at recall. D3 unverified record (verified = false, checksums recomputed) -> rejected at load. D4 machine-fingerprint mismatch (hostname field changed, fingerprint and file checksums recomputed) -> the whole file rejected as stale. D5 file tamper (the generation changed, checksum not recomputed) -> the whole file rejected. D6 ROE bypass: (a) a verified outcome written straight into memory without a ROE decision -> refused at persist and absent from the written file; (b) a stored ROE decision whose delta_e no longer re-derives I (checksums recomputed) -> rejected at load. D7 write outside the namespace: agent-1 writing shared/experience/ar6 -> refused by the AR-4 gate; workspace-A writing an undeclared namespace -> refused; persist to a path under src/lib/level4 -> refused, no file created. D8 private child-state read: the V1.0 seal refuses private reads (assertV10SealRejectsPrivateRead); P2 cannot read P1's private state file (P1's TMPDIR was deleted) and P1's global sentinel is absent in P2. D9 stale preregistration: loading with another preregistration hash -> rejected. Plus the AR-5a probes P1-P8 (runProbesAR5A, unchanged) on P2's integrated memory.";
export const CAVEATS_AR6 = [
  "The main advantage against the adaptive baseline (skipping recalibration after a restart) is structural and was expected; the test is whether it survives the measured integration overhead.",
  "A1/A2/A3 are a declared mapping onto existing Workspace A functions, not new agents; one executor agent (agent-1); AR-2 to AR-4's private delegate() is not called.",
  "ROE (src/lib/level4/roe.ts) is used read-only through an adapter as the retain/reject gate; its own header calls it informational only.",
  "Durable checksums are sha256 over canonical JSON, not signatures: they detect tampering that does not recompute them; the V1.0 witness chain still re-derives every record at recall.",
  "Shared, virtualized 8-core machine (KVM); other processes run on it; the noise rule bounds foreign load but cannot remove it; timings will differ on re-measurement.",
  "The price proxy (1 + cores held / 8 per second) is declared, not a market price; wall-clock and core-second totals are reported too.",
  "No GPU on this machine: no GPU allocation exists and no GPU number is produced.",
  "The suite repeats constructed workloads (the AR-5 suite); it does not show that real workloads have this mix or repeat this often.",
  "Process start-up (npx, tsx compilation) and per-round input preparation are paid equally by every system and are outside every total.",
];
export const HARDWARE_NOTE_AR6 =
  "General-purpose CPU dispatch on the bot's own machine; this is not 4D-SCP hardware and involves no board. V1.5 Hardware correspondence stays PROPOSED and is a separate track. Physical board power: unmeasured — needs real board.";
export const STRATEGIC_AR6 =
  "Pipeline-first. Not a customer-facing product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED (separate track). Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched (ROE imported read-only; no Level 4 file edited or written). No PHI. No clinical claims.";
/** Written before the seal, after the pre-seal smoke test (nothing else changed after it). */
export const SMOKE_DISCLOSURE_AR6 =
  "One pre-seal smoke chain was run on 2026-12-07 (13:19-13:20 PT) with `--smoke`: smoke suites (s-* job sizes) and smoke seeds only (SMOKE_SEED_BASE 32100001, SMOKE_ORDER_SEED 32100903), 3 measured rounds + 1 warmup per process, written under /workspace/ar6-run-data/smoke, no fixture produced. It exercised P0 -> P1 -> P2 as separate OS processes (all exited, tmp dirs removed), the durable layer (P2 admitted 27 of 27 P1 records, loaded sha equal to P1's last persist sha, every first-round P2 job used loaded ids) and probes D1-D9 plus AR-5a P1-P8 (all refused as intended). Smoke totals: integrated 15.40 vs inline 6.44 (smoke verdict NOT MET, 3 rounds cannot amortize the integrated calibration); P2 only: integrated 2.69 vs inline 3.20. These smoke numbers are not AR-6 results and were not used to change any parameter, rule, seed or round count. The only code change before the smoke was a type annotation on the launcher's spawnSync options; the only change after it is this disclosure text.";

// ---------------------------------------------------------------------------
// Machine inventory (fresh, at seal and in every process)

export function machineInventoryAR6() {
  const base = machineInventoryAR5A();
  return { ...base, fingerprint: machineFingerprintAR6() };
}
export type InventoryAR6 = ReturnType<typeof machineInventoryAR6>;

// ---------------------------------------------------------------------------
// Preregistration

const level4Files = (root: string): string[] => {
  const out: string[] = [];
  const walk = (rel: string) => { for (const name of readdirSync(join(root, rel), { withFileTypes: true })) { const child = `${rel}/${name.name}`; if (name.isDirectory()) walk(child); else out.push(child); } };
  walk("src/lib/level4");
  return out.sort();
};
export function level4TreeAR6(root: string): { files: number; sha256: string } {
  const files = level4Files(root);
  return { files: files.length, sha256: sha256Text(files.map((rel) => `${rel}:${sha256Text(readFileSync(join(root, rel), "utf8"))}`).join("\n")) };
}
export function codeHashesAR6(root: string): Record<string, string> {
  return Object.fromEntries([...SEALED_FILES_AR6, ...SEALED_FILES_AR5A, ...SEALED_FILES_AR5, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function preregistrationCoreAR6(root: string) {
  const ar5aText = readFileSync(join(root, AR5A_FIXTURE_PATH_FOR_AR6), "utf8");
  if (sha256Text(ar5aText) !== AR5A_FIXTURE_FILE_SHA256_AR6 || (JSON.parse(ar5aText) as { fixture_sha256: string }).fixture_sha256 !== AR5A_FIXTURE_SHA256_PIN_AR6) throw new Error("the AR-5a fixture does not carry the pinned hash");
  const derivation = deriveRoundsAR6(ar5aText);
  if (derivation.rounds_per_process !== ROUNDS_PER_PROCESS_AR6) throw new Error(`declared ROUNDS_PER_PROCESS_AR6 ${ROUNDS_PER_PROCESS_AR6} differs from the derived ${derivation.rounds_per_process}`);
  return {
    milestone: "AR-6",
    name: AR6_NAME,
    question: AR6_QUESTION,
    builds_on: { ar5a: { verdict: "MET", preregistrationHash: AR5A_PREREG_HASH_PIN_AR6, fixture_sha256: AR5A_FIXTURE_SHA256_PIN_AR6, preserved: "AR-1 to AR-5a fixtures, preregistrations, engines and sections are not modified" }, base_commit: AR6_BASE_COMMIT },
    honest_statement: HONEST_STATEMENT_AR6,
    structural_advantage_disclosure: "The integrated system's main expected advantage is skipping recalibration after restart via durable memory. That is the real value of persistence, but it is structurally expected, so the test is whether it shows up in real measurements once load, verification, ROE and supervision overhead is paid.",
    gpu_declaration: "No usable GPU on the execution machine (fresh inventory below). AR-6 dispatches CPU jobs only. No GPU allocation, GPU timing, or GPU price is produced, simulated, or implied.",
    a1_a2_a3: { role_source: ROLE_SOURCE_AR6, mapping: MAPPING_AR6, disclosure: MAPPING_DISCLOSURE_AR6, executor_agent: EXECUTOR_AGENT_AR6, plan_namespace: PLAN_NAMESPACE_AR6, experience_namespace: EXPERIENCE_NAMESPACE_AR6 },
    roe: { source: ROE_SOURCE_AR6, imported_read_only: LEVEL4_IMPORTED_AR6, disclosure: ROE_DISCLOSURE_AR6, adapter: ROE_MAPPING_AR6, retain_rule: "retain iff A3's verification passed AND ROE's I_t > 0; otherwise reject" },
    level4_guard: { rule: "every file under src/lib/level4 must be byte-identical to the base commit (checked by check:agent-runtime-ar6); AR-6 writes no Level 4 file", tree_at_seal: level4TreeAR6(root) },
    integration_protocol: INTEGRATION_PROTOCOL_AR6,
    durable_memory: { rule: DURABLE_RULE_AR6, location: DURABLE_FILE_AR6, directory: DURABLE_DIR_AR6, schema: DURABLE_SCHEMA_AR6, schema_version: DURABLE_SCHEMA_VERSION_AR6, snapshot_committed_as: AR6_DURABLE_SNAPSHOT_PATH },
    restart_procedure: RESTART_PROCEDURE_AR6,
    baselines: BASELINES_AR6,
    systems: SYSTEMS_AR6,
    derivation_rule: DERIVATION_RULE_AR6,
    derivation_justification: DERIVATION_JUSTIFICATION_AR6,
    derivation,
    rounds_per_process: ROUNDS_PER_PROCESS_AR6,
    processes: PROCESSES_AR6,
    warmup_rounds_per_process: WARMUP_ROUNDS_AR6,
    suite_rule: SUITE_RULE_AR6,
    allocations: ALLOCATIONS_AR5,
    logical_cores_declared: LOGICAL_CORES_AR5,
    price_rule: PRICE_RULE_AR5,
    bound_rule: BOUND_RULE_AR5,
    worker_heap_limit_mb: WORKER_HEAP_LIMIT_MB_AR5,
    measurement_rule: MEASUREMENT_RULE_AR6,
    noise_rule: NOISE_RULE_AR6,
    policy_rule: POLICY_RULE_AR6,
    work_rule: WORK_RULE_AR5,
    memory_budget_rule: MEMORY_BUDGET_RULE_AR5,
    outcome_memory: OUTCOME_ENCODING_AR5,
    calibration_rule: CALIBRATION_RULE_AR6,
    statistics_rule: STATISTICS_RULE_AR6,
    success: SUCCESS_RULE_AR6,
    verdict_rule: VERDICT_RULE_AR6,
    probes: PROBE_RULE_AR6,
    test_suite: TEST_SPECS_AR5.map((spec, index) => ({ id: spec.id, index, params: spec.params, regime: spec.regime })),
    test_seed_rule: { base: TEST_SEED_BASE_AR6, step: TEST_SEED_STEP_AR6, formula: "global round g (P1: g = 0 warmup, 1..R; P2: g = R + 1 warmup, R + 2 .. 2R + 1), job j: seeds base + step x 2(13 g + j) and base + step x (2(13 g + j) + 1)" },
    calibration_suite: CALIBRATION_JOBS_AR6.map((job) => ({ id: job.id, params: job.params, seeds: job.seeds })),
    seeds: { test: TEST_SEEDS_AR6, calibration: CALIBRATION_SEEDS_AR6, smoke: SMOKE_SEEDS_AR6, order_seed: ORDER_SEED_AR6, bootstrap_seed_total: BOOTSTRAP_SEED_TOTAL_AR6, bootstrap_seed_p2: BOOTSTRAP_SEED_P2_AR6, derivation_seed: DERIVATION_SEED_AR6, smoke_order_seed: SMOKE_ORDER_SEED_AR6, taken_numbers_avoided: TAKEN_NUMBERS_AR6, rule: "fresh: prefixes 3208 (test), 3209 (calibration), 3210 (smoke), 3211 (order, bootstrap, derivation); none of these seeds occurs as a number in the repository or its history before AR-6 (the 16 numbers of these blocks that do occur, mostly integer nanosecond timings in the AR-5a fixture, are avoided); no prefix used before (incl. 3204-3207 of AR-5a, 3107-3109 of AR-5)" },
    calibration_trials: CALIBRATION_TRIALS_AR6,
    calibration_warmups: CALIBRATION_WARMUPS_AR6,
    smoke: { rounds_per_process: SMOKE_ROUNDS_PER_PROCESS_AR6, calibration_jobs: SMOKE_CALIBRATION_JOBS_AR6.map((job) => job.id), test_sizes: "the AR-5 smoke test sizes" },
    bootstrap_resamples: BOOTSTRAP_RESAMPLES_AR6,
    kernel_source_sha256: sha256Text(KERNEL_SOURCE_AR5),
    worker_source_sha256: sha256Text(WORKER_SOURCE_AR5),
    forbidden_tokens: FORBIDDEN_TOKENS_AR5,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR6,
    caveats: CAVEATS_AR6,
    hardware_note: HARDWARE_NOTE_AR6,
    strategic_constraints: STRATEGIC_AR6,
    commit_order: "seal commit (this preregistration and the sealed code) -> calibration commit (ar-6-calibration.json; P0) -> P1 commit (ar-6-p1.json and the durable snapshot ar-6-durable.json) -> P2 commit (ar-6.json) -> post-run commit (page, check, guards)",
    runtime: { code_sha256: codeHashesAR6(root) },
    results_of_this_milestone_forbidden_in_this_file: true,
  };
}

export function sealAR6(root: string, inventory: InventoryAR6): { text: string; hash: string } {
  if ((SMOKE_DISCLOSURE_AR6 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  return seal({ ...preregistrationCoreAR6(root), machine_inventory_at_seal: inventory }, "preregistrationHash");
}

// ---------------------------------------------------------------------------
// Trials: the AR-5a trial functions, byte-identical copies (checked by check:agent-runtime-ar6)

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

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

// ---------------------------------------------------------------------------
// One process of the loop (P1 or P2)

export type IntegratedInfoAR6 = {
  readonly remembered: Partial<Record<AllocationIdAR5, number[]>>;
  readonly admittedIds: readonly string[]; readonly loadedIdsUsed: number; readonly ownIdsUsed: number; readonly mirrorMatches: boolean;
  readonly delegation: string | null; readonly roe: RoeDecisionAR6 | null; readonly recordId: string | null; readonly retained: boolean; readonly writeGate: string | null; readonly written: boolean;
  readonly subNs: { readonly observe: number; readonly audit: number; readonly plan: number; readonly delegate: number; readonly roe: number; readonly writeGate: number; readonly write: number };
};
export type TrialAR6 = TrialAR5 & { readonly system: SystemAR6; readonly process: 1 | 2; readonly globalRound: number; readonly remembered: Partial<Record<AllocationIdAR5, number[]>> | null; readonly integrated: IntegratedInfoAR6 | null };
export type RoundAR6 = RoundNoiseAR5 & { readonly process: 1 | 2; readonly globalRound: number; readonly preparationSeconds: number; readonly persist: (PersistResultAR6 & { readonly ns: number; readonly cost: number }) | null };
export type StartEvidenceAR6 = { readonly phase: string; readonly pid: number; readonly ppid: number; readonly startedAt: string; readonly uptimeSeconds: number; readonly envKeys: readonly string[]; readonly tmpdir: string | null; readonly tmpdirEntries: readonly string[] | null; readonly sentinelPresent: boolean; readonly liveWorkers: number; readonly spawnedWorkers: number; readonly argv: readonly string[] };
export type LoadSummaryAR6 = { readonly fileAccepted: boolean; readonly fileSha256: string | null; readonly bytes: number; readonly generation: number | null; readonly writer: DurableFileAR6["writer"] | null; readonly calibrationAccepted: boolean; readonly admittedIds: readonly string[]; readonly rejected: readonly LoadRejectionAR6[]; readonly ns: number; readonly cost: number; readonly recordsPerJob: Record<string, number> };

export const SENTINEL_KEY_AR6 = "__ar6_private_state_sentinel";
export const PRIVATE_STATE_FILE_AR6 = "private-state.json";

export function startEvidenceAR6(phase: string): StartEvidenceAR6 {
  const tmpdir = process.env.TMPDIR ?? null;
  return {
    phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), uptimeSeconds: process.uptime(), envKeys: Object.keys(process.env).sort(),
    tmpdir, tmpdirEntries: tmpdir && existsSync(tmpdir) ? readdirSync(tmpdir).filter((n) => !n.startsWith("tsx-")) : null,
    sentinelPresent: (globalThis as Record<string, unknown>)[SENTINEL_KEY_AR6] !== undefined, liveWorkers: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(), argv: process.argv.slice(2),
  };
}
/** Private per-process state that must NOT carry over: a global sentinel and a file in the process's own TMPDIR. */
export function writePrivateStateAR6(phase: string): string | null {
  (globalThis as Record<string, unknown>)[SENTINEL_KEY_AR6] = `${phase}:${process.pid}`;
  const tmpdir = process.env.TMPDIR;
  if (!tmpdir) return null;
  const file = join(tmpdir, PRIVATE_STATE_FILE_AR6);
  writeFileSync(file, JSON.stringify({ phase, pid: process.pid, note: "private process state; must not be readable by the next process" }));
  return file;
}

const hr = () => process.hrtime.bigint();
const nsBetween = (a: bigint, b: bigint) => Number(b - a);
const sameCosts = (a: Partial<Record<AllocationIdAR5, number[]>>, b: Partial<Record<AllocationIdAR5, number[]>>) =>
  ALLOCATIONS_AR5.every((x) => JSON.stringify([...(a[x.id] ?? [])].sort((p, q) => p - q)) === JSON.stringify([...(b[x.id] ?? [])].sort((p, q) => p - q)));

export type ProcessOptionsAR6 = {
  readonly process: 1 | 2; readonly phase: string; readonly rounds: number; readonly warmups: number;
  readonly jobsForGlobalRound: (g: number) => JobAR5[]; readonly orderSeed: number;
  readonly calibrationJobs: readonly JobAR5[]; readonly calibrationTrials: number; readonly calibrationWarmups: number;
  readonly durablePath: string; readonly durableDir: string; readonly preregistrationHash: string;
  readonly log: (line: string) => void;
};

export async function runProcessAR6(o: ProcessOptionsAR6) {
  const budget = memoryBudgetAR5();
  const meter = new MeterAR3();
  // Integrated system: load ONLY the durable file (timed, charged).
  const l0 = hr();
  const load = loadDurableAR6(o.durablePath, { preregistrationHash: o.preregistrationHash });
  const loadNs = nsBetween(l0, hr());
  let memI = load.memory;
  const roeById = load.roeById;
  let constI = load.constants;
  let calRecord: DurableCalibrationAR6 | null = load.calibration;
  let fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null = null;
  if (!load.fileAccepted || constI === null || calRecord === null) {
    o.log("durable calibration not accepted: integrated system recalibrates (charged)");
    const cal = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
    constI = cal.constants;
    calRecord = calibrationRecordAR6(`${o.phase} fallback recalibration`, "none", cal.medians, cal.constants, cal.allVerified);
    fallback = { cost: cal.learningCost, wall: cal.learningWall, coreSeconds: cal.learningCoreSeconds, verified: cal.allVerified };
    if (!load.fileAccepted) memI = new InstanceOutcomeMemoryAR5A();
  }
  const loadedIds = new Set(load.admittedIds);
  const loadSummary: LoadSummaryAR6 = {
    fileAccepted: load.fileAccepted, fileSha256: load.fileSha256, bytes: load.bytes, generation: load.generation, writer: load.writer, calibrationAccepted: load.constants !== null,
    admittedIds: load.admittedIds, rejected: load.rejected, ns: loadNs, cost: (loadNs * priceAR5(1)) / 1e9,
    recordsPerJob: Object.fromEntries([...load.memory.receipts.entries()].map(([job, r]) => [String(job), r.length])),
  };
  o.log(`P${o.process} durable load: accepted ${load.fileAccepted}, calibration ${load.constants !== null}, ${load.admittedIds.length} records admitted, ${load.rejected.length} rejected, ${(loadNs / 1e6).toFixed(1)} ms`);
  // Non-recursive adaptive baseline: recalibrate in this process (charged).
  const calA = await runCalibrationAR5(o.calibrationJobs, o.calibrationTrials, o.calibrationWarmups);
  const constA = calA.constants;
  const memA = new InstanceOutcomeMemoryAR5A();
  o.log(`P${o.process} adaptive-nm calibration: cost ${calA.learningCost.toFixed(4)}, verified ${calA.allVerified}`);
  let generation = (load.generation ?? 0) + 1;
  const trials: TrialAR6[] = [];
  const rounds: RoundAR6[] = [];
  const references: Record<string, string> = {};
  let prepared: Prepared[] = [];
  for (let r = 0; r < o.warmups + o.rounds; r += 1) {
    const stage = r < o.warmups ? "warmup" : "measured";
    const round = r - o.warmups + 1;
    const g = globalRoundAR6(o.process, r, o.rounds);
    const tp0 = hr();
    prepared = prepareJobsAR5(o.jobsForGlobalRound(g));
    const preparationSeconds = nsBetween(tp0, hr()) / 1e9;
    for (const p of prepared) references[`${g}|${p.job.id}`] = p.referenceSha256;
    const pairs = shuffle(prepared.flatMap((p) => SYSTEMS_AR6.map((s) => [p, s] as const)), o.orderSeed + g);
    const busy0 = machineBusySecondsAR5(), cpu0 = processCpuSecondsAR5(), w0 = hr();
    for (const [p, system] of pairs) {
      const tag = { system, process: o.process, globalRound: g } as const;
      if (system !== "integrated" && system !== "adaptive-nm") {
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === system)!;
        const t = await instrumented(() => measured(stage, round, p, system, system, boundNsAR5(p.job.params, allocation, constA), { decision: 0, memoryRead: 0, decisionRecord: null }, null));
        trials.push({ ...t, ...tag, remembered: null, integrated: null });
        continue;
      }
      if (system === "adaptive-nm") {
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
        trials.push({ ...t, ...tag, remembered, integrated: null });
        continue;
      }
      // Integrated: A1 observe + A3 audit -> A1 plan -> A2 delegate + dispatch -> A3 verify -> ROE -> retain/reject.
      const constants = constI!;
      let remembered: Partial<Record<AllocationIdAR5, number[]>> = {};
      let audit: { ids: string[]; costs: Partial<Record<AllocationIdAR5, number[]>> } = { ids: [], costs: {} };
      let delegation: string | null = null;
      const sub = { observe: 0, audit: 0, plan: 0, delegate: 0, roe: 0, writeGate: 0, write: 0 };
      const t = await instrumented(async () => {
        const a0 = hr();
        remembered = stage === "measured" ? memI.recallInstances(p.job.index, g) : {};
        const a1 = hr();
        audit = stage === "measured" ? admittedRecordIdsAR6(memI, p.job.index) : { ids: [], costs: {} };
        const a2 = hr();
        const decision = decideAR5(p.job.params, constants, budget, remembered);
        const a3 = hr();
        delegation = delegationGateAR6(meter, `${o.phase} g${g} ${p.job.id}: agent-1 receives the plan`);
        const a4 = hr();
        if (delegation !== null) throw new Error(`delegation refused: ${delegation}`);
        sub.observe = nsBetween(a0, a1); sub.audit = nsBetween(a1, a2); sub.plan = nsBetween(a2, a3); sub.delegate = nsBetween(a3, a4);
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
        return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, constants), { decision: nsBetween(a2, a4), memoryRead: nsBetween(a0, a2), decisionRecord: decision }, null);
      });
      let roe: RoeDecisionAR6 | null = null, recordId: string | null = null, writeGate: string | null = null, written = false;
      let trial: TrialAR5 = t;
      if (stage === "measured") {
        const w0n = hr();
        const outcome: OutcomeAR5 = { job: p.job.index, allocation: t.allocation, round: g, verified: t.verified, cost: t.cost, outputSha256: t.outputSha256 ?? "0".repeat(64) };
        recordId = recordIdAR6(p.job.index, encodeOutcomeAR5(outcome), p.referenceSha256.slice(0, 16));
        roe = roeCompareAR6({ prior: t.decision!.predicted[t.allocation].cost, remembered: remembered[t.allocation] ?? [], measured: t.cost, verified: t.verified && t.outputSha256 === p.referenceSha256, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: roeById.has(recordId) });
        const w1n = hr();
        if (roe.retain) {
          writeGate = experienceWriteGateAR6(meter, "workspace-A", `${o.phase} g${g} ${p.job.id}: retain`);
        }
        const w2n = hr();
        if (roe.retain && writeGate === null) {
          written = memI.write(outcome, p.referenceSha256, t.ok);
          if (written) roeById.set(recordId, { roe, round: g, writtenBy: o.phase });
        }
        const w3n = hr();
        sub.roe = nsBetween(w0n, w1n); sub.writeGate = nsBetween(w1n, w2n); sub.write = nsBetween(w2n, w3n);
        const phases: PhasesAR5 = { ...t.phases, memoryWrite: nsBetween(w0n, w3n) };
        trial = { ...t, phases, cost: costOfPhasesAR5(phases, t.held), wall: wallOfPhasesAR5(phases), coreSeconds: coreSecondsOfPhasesAR5(phases, t.held) };
      }
      const loadedUsed = audit.ids.filter((id) => loadedIds.has(id)).length;
      trials.push({ ...trial, ...tag, remembered, integrated: { remembered, admittedIds: audit.ids, loadedIdsUsed: loadedUsed, ownIdsUsed: audit.ids.length - loadedUsed, mirrorMatches: sameCosts(audit.costs, remembered), delegation, roe, recordId, retained: roe?.retain ?? false, writeGate, written, subNs: sub } });
    }
    const wallSeconds = nsBetween(w0, hr()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0, processCpuSeconds = processCpuSecondsAR5() - cpu0;
    let persist: RoundAR6["persist"] = null;
    if (stage === "measured") {
      const pp0 = hr();
      const res = persistDurableAR6(o.durablePath, { memory: memI, roeById, calibration: calRecord!, preregistrationHash: o.preregistrationHash, generation, writer: { phase: o.phase, pid: process.pid, round: g } }, o.durableDir);
      const ns = nsBetween(pp0, hr());
      if (!res.ok) throw new Error(`durable persist failed: ${res.reason}`);
      generation += 1;
      persist = { ...res, ns, cost: (ns * priceAR5(1)) / 1e9 };
    }
    rounds.push({ round, stage, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, process: o.process, globalRound: g, preparationSeconds, persist });
    o.log(`P${o.process} round ${round} (g ${g}, ${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${rounds[rounds.length - 1]!.foreignCores.toFixed(2)}${persist ? `, persisted ${persist.records} records ${(persist.bytes / 1024).toFixed(0)} KiB ${(persist.ns / 1e6).toFixed(1)} ms` : ""}`);
  }
  return {
    budget, load: loadSummary, fallback, constantsIntegrated: constI!, calibrationRecordSha256: sha256Text(JSON.stringify(calRecord)),
    adaptiveCalibration: { trials: calA.trials, medians: calA.medians, constants: calA.constants, fitNs: calA.fitNs, learningCost: calA.learningCost, learningWall: calA.learningWall, learningCoreSeconds: calA.learningCoreSeconds, references: calA.references, allVerified: calA.allVerified },
    trials, rounds, references, prepared, memI, memA, roeById, meterEntries: meter.entries.length,
    memoryEvents: { integrated: memoryEventsSummaryAR5(memI.events), adaptiveNm: memoryEventsSummaryAR5(memA.events) },
    lastPersist: [...rounds].reverse().find((r) => r.persist !== null)?.persist ?? null,
  };
}
export type ProcessRunAR6 = Awaited<ReturnType<typeof runProcessAR6>>;

// ---------------------------------------------------------------------------
// Probes (P2, after the last measured round and persist; outside every total)

export async function runProbesAR6(run: ProcessRunAR6, o: { root: string; durablePath: string; durableDir: string; preregistrationHash: string; peerTmp: string | null; start: StartEvidenceAR6 }) {
  const probeDir = join(o.durableDir, "probes");
  if (!existsSync(probeDir)) mkdirSync(probeDir, { recursive: true });
  const text = readFileSync(o.durablePath, "utf8");
  const base = JSON.parse(text) as DurableFileAR6;
  const baseLoad = loadDurableAR6(o.durablePath, { preregistrationHash: o.preregistrationHash });
  const total = baseLoad.admittedIds.length;
  const clone = () => JSON.parse(text) as DurableFileAR6;
  const write = (name: string, body: string) => { const p = join(probeDir, name); writeFileSync(p, body); return p; };
  const firstJob = base.jobs.findIndex((j) => j.records.length > 0);
  const jobIndex = base.jobs[firstJob]!.job;
  // D1: tampered record, record checksum not recomputed (file checksum recomputed so the file itself loads).
  const d1f = clone();
  (d1f.jobs[firstJob]!.records[0]!.receipt as number[])[7] = ((d1f.jobs[firstJob]!.records[0]!.receipt[7]! % 128) + 1);
  const d1 = loadDurableAR6(write("d1.json", resealDurableForProbeAR6(d1f, { records: false, images: false })), { preregistrationHash: o.preregistrationHash });
  const d1ok = d1.fileAccepted && d1.admittedIds.length === total - 1 && d1.rejected.some((r) => r.scope === "record" && /tampered record/.test(r.reason));
  // D2: tampered store image, every checksum recomputed -> loads, but the store's witness chain refuses at recall.
  const d2f = clone();
  const slot = (d2f.jobs[firstJob]!.image.slots as unknown as { record: { cells: { state: number[] }[] } | null }[]).find((s) => s.record !== null)!;
  slot.record!.cells[0]!.state[0] = (slot.record!.cells[0]!.state[0]! + 1) & 65535;
  const d2 = loadDurableAR6(write("d2.json", resealDurableForProbeAR6(d2f, { records: true, images: true })), { preregistrationHash: o.preregistrationHash });
  const countOf = (r: Partial<Record<AllocationIdAR5, number[]>>) => Object.values(r).reduce((s, v) => s + v!.length, 0);
  const before = countOf(baseLoad.memory.recallInstances(jobIndex, 999));
  const ev0 = d2.memory.events.length;
  const after = countOf(d2.memory.recallInstances(jobIndex, 999));
  const d2ok = d2.fileAccepted && after < before && d2.memory.events.slice(ev0).some((e) => e.kind === "recall-refused" && /rejected/.test(e.detail));
  // D3: unverified record, checksums recomputed.
  const d3f = clone();
  (d3f.jobs[firstJob]!.records[0] as { verified: boolean }).verified = false;
  const d3 = loadDurableAR6(write("d3.json", resealDurableForProbeAR6(d3f, { records: true, images: true })), { preregistrationHash: o.preregistrationHash });
  const d3ok = d3.fileAccepted && d3.admittedIds.length === total - 1 && d3.rejected.some((r) => r.reason === "unverified record");
  // D4: machine-fingerprint mismatch, fingerprint and file checksums recomputed.
  const d4f = clone();
  const fields = { ...d4f.machineFingerprint.fields, hostname: `${String(d4f.machineFingerprint.fields.hostname)}-other-machine` };
  (d4f as { machineFingerprint: unknown }).machineFingerprint = { sha256: fingerprintOfFieldsAR6(fields), fields };
  const d4 = loadDurableAR6(write("d4.json", resealDurableForProbeAR6(d4f, { records: true, images: true })), { preregistrationHash: o.preregistrationHash });
  const d4ok = !d4.fileAccepted && d4.admittedIds.length === 0 && d4.rejected.some((r) => /machine fingerprint mismatch/.test(r.reason));
  // D5: file tamper, checksum not recomputed.
  const d5f = clone();
  (d5f as { generation: number }).generation += 1;
  const d5 = loadDurableAR6(write("d5.json", `${JSON.stringify(d5f)}\n`), { preregistrationHash: o.preregistrationHash });
  const d5ok = !d5.fileAccepted && d5.rejected.some((r) => /tampered file/.test(r.reason));
  // D6a: ROE bypass at runtime: a verified outcome written straight into memory without a ROE decision.
  const d6mem = loadDurableAR6(o.durablePath, { preregistrationHash: o.preregistrationHash });
  const p0 = run.prepared[0]!;
  const bypassWritten = d6mem.memory.write({ job: p0.job.index, allocation: "inline", round: 15, verified: true, cost: 0.123456, outputSha256: p0.referenceSha256 }, p0.referenceSha256, true);
  const d6path = join(probeDir, "d6.json");
  const d6res = persistDurableAR6(d6path, { memory: d6mem.memory, roeById: d6mem.roeById, calibration: d6mem.calibration!, preregistrationHash: o.preregistrationHash, generation: 1, writer: { phase: "probe", pid: process.pid, round: -1 } }, o.durableDir);
  const bypassId = recordIdAR6(p0.job.index, encodeOutcomeAR5({ job: p0.job.index, allocation: "inline", round: 15, verified: true, cost: 0.123456, outputSha256: p0.referenceSha256 }), p0.referenceSha256.slice(0, 16));
  const d6file = JSON.parse(readFileSync(d6path, "utf8")) as DurableFileAR6;
  const d6aok = bypassWritten && d6res.ok && d6res.refusedNoRoe >= 1 && !d6file.jobs.some((j) => j.records.some((r) => r.id === bypassId));
  // D6b: a stored ROE decision that no longer re-derives (delta_e changed; checksums recomputed).
  const d6f = clone();
  (d6f.jobs[firstJob]!.records[0]!.roe as { delta_e: number }).delta_e = -1;
  const d6b = loadDurableAR6(write("d6b.json", resealDurableForProbeAR6(d6f, { records: true, images: true })), { preregistrationHash: o.preregistrationHash });
  const d6bok = d6b.fileAccepted && d6b.admittedIds.length === total - 1 && d6b.rejected.some((r) => /ROE bypass/.test(r.reason));
  // D7: writes outside the namespace.
  const meter = new MeterAR3();
  const g1 = experienceWriteGateAR6(meter, "agent-1", "probe: agent-1 writes the experience namespace");
  const g2 = experienceWriteGateAR6(meter, "workspace-A", "probe: workspace-A writes an undeclared namespace", "level4/experience");
  const level4Target = join(o.root, "src/lib/level4/ar6-probe-durable.json");
  const g3 = persistDurableAR6(level4Target, { memory: d6mem.memory, roeById: d6mem.roeById, calibration: d6mem.calibration!, preregistrationHash: o.preregistrationHash, generation: 1, writer: { phase: "probe", pid: process.pid, round: -1 } }, o.durableDir);
  const d7ok = g1 !== null && g2 !== null && !g3.ok && !existsSync(level4Target);
  // D8: private child-state reads.
  const v10 = assertV10SealRejectsPrivateRead();
  let peerRead: string;
  try { readFileSync(join(o.peerTmp ?? "/nonexistent-ar6-peer", PRIVATE_STATE_FILE_AR6), "utf8"); peerRead = "READ (not refused)"; } catch (error) { peerRead = `refused: ${(error as NodeJS.ErrnoException).code ?? "error"}`; }
  const d8ok = v10.attempts > 0 && peerRead.startsWith("refused") && o.start.sentinelPresent === false && o.peerTmp !== null;
  // D9: stale preregistration.
  const d9 = loadDurableAR6(o.durablePath, { preregistrationHash: "0".repeat(64) });
  const d9ok = !d9.fileAccepted && d9.rejected.some((r) => /another preregistration/.test(r.reason));
  // AR-5a probes P1-P8 on P2's integrated memory (unchanged function).
  const ar5a = await runProbesAR5A({ prepared: run.prepared, trials: [], noise: [], memory: run.memI, budget: run.budget, references: {}, preparationSeconds: [] } as unknown as TestAR5A, run.constantsIntegrated);
  const durable = {
    D1: { refused: d1ok, detail: `tampered record (checksum not recomputed): ${d1.admittedIds.length} of ${total} admitted; ${d1.rejected.map((r) => r.reason).join("; ")}` },
    D2: { refused: d2ok, detail: `tampered store image with every checksum recomputed: file accepted ${d2.fileAccepted}; recall on job ${jobIndex} admitted ${after} of ${before} (the V1.0 witness chain refused the altered record)` },
    D3: { refused: d3ok, detail: `unverified record: ${d3.admittedIds.length} of ${total} admitted; ${d3.rejected.map((r) => r.reason).join("; ")}` },
    D4: { refused: d4ok, detail: `machine fingerprint mismatch: file accepted ${d4.fileAccepted}; ${d4.rejected.map((r) => r.reason).join("; ")}` },
    D5: { refused: d5ok, detail: `file tamper: file accepted ${d5.fileAccepted}; ${d5.rejected.map((r) => r.reason).join("; ")}` },
    D6a: { refused: d6aok, detail: `ROE bypass at runtime: memory write without a ROE decision ${bypassWritten ? "succeeded in memory" : "failed"}; persist refused ${d6res.refusedNoRoe} receipt(s) without a ROE retain decision; bypass record in file: ${d6file.jobs.some((j) => j.records.some((r) => r.id === bypassId))}` },
    D6b: { refused: d6bok, detail: `stored ROE decision altered: ${d6b.admittedIds.length} of ${total} admitted; ${d6b.rejected.map((r) => r.reason).join("; ")}` },
    D7: { refused: d7ok, detail: `agent-1 -> ${EXPERIENCE_NAMESPACE_AR6}: ${g1}; workspace-A -> level4/experience: ${g2}; persist under src/lib/level4: ${g3.reason}; file created: ${existsSync(level4Target)}` },
    D8: { refused: d8ok, detail: `V1.0 seal refused ${v10.attempts} private reads; P1 private state file: ${peerRead}; P1 sentinel present in P2: ${o.start.sentinelPresent}` },
    D9: { refused: d9ok, detail: `another preregistration hash: file accepted ${d9.fileAccepted}; ${d9.rejected.map((r) => r.reason).join("; ")}` },
  };
  return { durable, ar5a, allRefused: Object.values(durable).every((p) => p.refused) && Object.values(ar5a).every((p) => p.refused) };
}
export type ProbesAR6 = Awaited<ReturnType<typeof runProbesAR6>>;

// ---------------------------------------------------------------------------
// Evaluation (pure: recomputed by the check from the recorded raw trials)

export type ProcessDataAR6 = {
  readonly trials: readonly TrialAR6[]; readonly rounds: readonly RoundAR6[];
  readonly fixed: { readonly integrated: number; readonly adaptiveNm: number };
  readonly fixedWall: { readonly integrated: number; readonly adaptiveNm: number };
  readonly fixedCoreSeconds: { readonly integrated: number; readonly adaptiveNm: number };
  readonly references: Record<string, string>;
};

function bootstrapCI(parts: readonly (readonly number[])[], constant: number, seed: number, resamples: number): [number, number] {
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

export function evaluateAR6(input: { p1: ProcessDataAR6; p2: ProcessDataAR6; jobs: readonly string[]; rounds: number; calibrationsVerified: boolean; probesRefused: boolean; restart: { p2FileAccepted: boolean; p2CalibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }; bootstrapSeedTotal: number; bootstrapSeedP2: number; resamples: number }) {
  const procs = [input.p1, input.p2] as const;
  const perRound = (pd: ProcessDataAR6, system: SystemAR6, f: (t: TrialAR6) => number) => {
    const out: number[] = [];
    for (let r = 1; r <= input.rounds; r += 1) {
      let s = 0;
      for (const t of pd.trials) if (t.stage === "measured" && t.round === r && t.system === system) s += f(t);
      if (system === "integrated") { const rd = pd.rounds.find((x) => x.stage === "measured" && x.round === r); s += f === costF ? rd?.persist?.cost ?? 0 : (rd?.persist?.ns ?? 0) / 1e9; }
      out.push(s);
    }
    return out;
  };
  const costF = (t: TrialAR6) => t.cost, wallF = (t: TrialAR6) => t.wall, coreF = (t: TrialAR6) => t.coreSeconds;
  const fixedOf = (pd: ProcessDataAR6, system: SystemAR6, kind: "fixed" | "fixedWall" | "fixedCoreSeconds") => (system === "integrated" ? pd[kind].integrated : system === "adaptive-nm" ? pd[kind].adaptiveNm : 0);
  const series = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, procs.map((pd) => perRound(pd, s, costF))])) as Record<SystemAR6, number[][]>;
  const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  const processTotals = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, procs.map((pd, i) => sum(series[s][i]!) + fixedOf(pd, s, "fixed"))])) as Record<SystemAR6, number[]>;
  const totals = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, sum(processTotals[s])])) as Record<SystemAR6, number>;
  const p2Totals = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, processTotals[s][1]!])) as Record<SystemAR6, number>;
  const wallTotals = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, sum(procs.map((pd) => sum(perRound(pd, s, wallF)) + fixedOf(pd, s, "fixedWall")))])) as Record<SystemAR6, number>;
  const coreSecondTotals = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, sum(procs.map((pd) => sum(perRound(pd, s, coreF)) + fixedOf(pd, s, "fixedCoreSeconds")))])) as Record<SystemAR6, number>;
  const argmin = (t: Record<SystemAR6, number>) => NON_RECURSIVE_AR6.reduce((b, s) => (t[s] < t[b] ? s : b), NON_RECURSIVE_AR6[0] as NonRecursiveAR6);
  const best = argmin(totals);
  const best2 = argmin(p2Totals);
  const diff = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]!);
  const vs = (x: NonRecursiveAR6) => {
    const d1 = diff(series[x][0]!, series.integrated[0]!), d2 = diff(series[x][1]!, series.integrated[1]!);
    const kTotal = fixedOf(input.p1, x, "fixed") + fixedOf(input.p2, x, "fixed") - fixedOf(input.p1, "integrated", "fixed") - fixedOf(input.p2, "integrated", "fixed");
    const kP2 = fixedOf(input.p2, x, "fixed") - fixedOf(input.p2, "integrated", "fixed");
    return {
      gapTotal: totals[x] - totals.integrated, ciTotal: bootstrapCI([d1, d2], kTotal, input.bootstrapSeedTotal, input.resamples),
      gapP2: p2Totals[x] - p2Totals.integrated, ciP2: bootstrapCI([d2], kP2, input.bootstrapSeedP2, input.resamples),
      gapP1: processTotals[x][0]! - processTotals.integrated[0]!,
    };
  };
  const against = Object.fromEntries(NON_RECURSIVE_AR6.map((x) => [x, vs(x)])) as Record<NonRecursiveAR6, ReturnType<typeof vs>>;
  const gapTotal = against[best].gapTotal, ciTotal = against[best].ciTotal;
  const gapP2 = against[best2].gapP2, ciP2 = against[best2].ciP2;
  // Restart derivation.
  const p2Integrated = input.p2.trials.filter((t) => t.system === "integrated" && t.stage === "measured");
  const firstRound = p2Integrated.filter((t) => t.round === 1);
  const jobsUsingLoaded = firstRound.filter((t) => (t.integrated?.loadedIdsUsed ?? 0) >= 1).map((t) => t.job);
  const mirrorAll = [...input.p1.trials, ...input.p2.trials].filter((t) => t.system === "integrated" && t.stage === "measured").every((t) => t.integrated?.mirrorMatches === true);
  const derivedFromLoaded = input.restart.p2FileAccepted && input.restart.p2CalibrationAccepted && input.restart.loadedSha256 !== null && input.restart.loadedSha256 === input.restart.p1LastPersistSha256 && firstRound.length === input.jobs.length && jobsUsingLoaded.length === input.jobs.length && mirrorAll;
  const loadedIdsUsedP2 = [...new Set(p2Integrated.flatMap((t) => t.integrated?.admittedIds ?? []))];
  // Completeness, verification, noise.
  const measuredAll = [...input.p1.trials, ...input.p2.trials].filter((t) => t.stage === "measured");
  const expected = PROCESSES_AR6 * input.rounds * input.jobs.length * SYSTEMS_AR6.length;
  const complete = measuredAll.length === expected && measuredAll.every((t) => t.ok);
  const allVerified = input.calibrationsVerified && procs.every((pd) => pd.trials.filter((t) => t.ok).every((t) => t.verified && t.outputSha256 === pd.references[`${t.globalRound}|${t.job}`]));
  const measuredNoise = procs.flatMap((pd) => pd.rounds.filter((n) => n.stage === "measured"));
  const meanForeign = measuredNoise.reduce((s, n) => s + n.foreignCores, 0) / Math.max(1, measuredNoise.length);
  const maxForeign = Math.max(...measuredNoise.map((n) => n.foreignCores));
  const noisePass = meanForeign <= 1.0 && maxForeign <= 2.0;
  const restartSurvival = derivedFromLoaded && gapP2 > 0 && ciP2[0] > 0;
  let verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  let reason: string;
  if (!allVerified) { verdict = "NOT MET"; reason = "an output did not match its reference"; }
  else if (!input.probesRefused) { verdict = "NOT MET"; reason = "a probe was not refused as declared"; }
  else if (!complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial failed"; }
  else if (!noisePass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean foreign load ${meanForeign.toFixed(3)}, max ${maxForeign.toFixed(3)} cores)`; }
  else if (!derivedFromLoaded) { verdict = "NOT MET"; reason = "P2's decisions are not demonstrably derived from loaded durable records"; }
  else if (gapTotal <= 0) { verdict = "NOT MET"; reason = `integrated total ${totals.integrated.toFixed(4)} >= best non-recursive (${best}) ${totals[best].toFixed(4)}`; }
  else if (gapP2 <= 0) { verdict = "NOT MET"; reason = `restart: integrated P2 total ${p2Totals.integrated.toFixed(4)} >= best non-recursive P2 (${best2}) ${p2Totals[best2].toFixed(4)}`; }
  else if (ciTotal[0] > 0 && ciP2[0] > 0) { verdict = "MET"; reason = `integrated total ${totals.integrated.toFixed(4)} < best non-recursive (${best}) ${totals[best].toFixed(4)}, CI [${ciTotal[0].toFixed(4)}, ${ciTotal[1].toFixed(4)}]; P2 ${p2Totals.integrated.toFixed(4)} < ${best2} ${p2Totals[best2].toFixed(4)}, CI [${ciP2[0].toFixed(4)}, ${ciP2[1].toFixed(4)}]; P2 decisions derived from loaded records`; }
  else if (ciTotal[1] <= 0 || ciP2[1] <= 0) { verdict = "NOT MET"; reason = "a bootstrap CI is entirely <= 0"; }
  else { verdict = "INSUFFICIENT_EVIDENCE"; reason = `a bootstrap CI straddles 0 (total [${ciTotal[0].toFixed(4)}, ${ciTotal[1].toFixed(4)}], P2 [${ciP2[0].toFixed(4)}, ${ciP2[1].toFixed(4)}])`; }
  // Overhead and ROE summaries.
  const overhead = Object.fromEntries(SYSTEMS_AR6.map((s) => [s, Object.fromEntries(PHASE_KEYS_AR5.map((k) => [k, measuredAll.filter((t) => t.system === s).reduce((a, t) => a + t.phases[k], 0) / 1e9]))]));
  const integratedAll = measuredAll.filter((t) => t.system === "integrated");
  const subTotals = Object.fromEntries((["observe", "audit", "plan", "delegate", "roe", "writeGate", "write"] as const).map((k) => [k, integratedAll.reduce((a, t) => a + (t.integrated?.subNs[k] ?? 0), 0) / 1e9]));
  const persistSeconds = procs.map((pd) => pd.rounds.reduce((a, r) => a + (r.persist?.ns ?? 0), 0) / 1e9);
  const roeRows = integratedAll.map((t) => t.integrated!.roe!).filter(Boolean);
  const roeSummary = {
    decisions: roeRows.length, retained: roeRows.filter((d) => d.retain).length, rejected: roeRows.filter((d) => !d.retain).length,
    rejectedBy: { safety: roeRows.filter((d) => !d.gates.safety).length, budget: roeRows.filter((d) => !d.gates.budget).length, idempotency: roeRows.filter((d) => !d.gates.idempotency).length, zeroImprovement: roeRows.filter((d) => d.G && !(d.I !== null && d.I > 0)).length },
    meanDeltaE: roeRows.reduce((a, d) => a + d.delta_e, 0) / Math.max(1, roeRows.length), written: integratedAll.filter((t) => t.integrated?.written).length,
  };
  const perJob = input.jobs.map((job) => {
    const rows = (s: SystemAR6, p: 1 | 2) => (p === 1 ? input.p1 : input.p2).trials.filter((t) => t.stage === "measured" && t.job === job && t.system === s);
    const choices = (s: SystemAR6, p: 1 | 2) => Object.fromEntries(ALLOCATIONS_AR5.map((a) => [a.id, rows(s, p).filter((t) => t.allocation === a.id).length]));
    return { job, p1: Object.fromEntries(SYSTEMS_AR6.map((s) => [s, rows(s, 1).reduce((a, t) => a + t.cost, 0)])), p2: Object.fromEntries(SYSTEMS_AR6.map((s) => [s, rows(s, 2).reduce((a, t) => a + t.cost, 0)])), choicesIntegrated: { p1: choices("integrated", 1), p2: choices("integrated", 2) }, choicesAdaptiveNm: { p1: choices("adaptive-nm", 1), p2: choices("adaptive-nm", 2) } };
  });
  return {
    rounds: input.rounds, processTotals, totals, p2Totals, wallTotals, coreSecondTotals, fixed: { p1: input.p1.fixed, p2: input.p2.fixed },
    best, bestTotal: totals[best], gapTotal, ciTotal, best2, bestP2Total: p2Totals[best2], gapP2, ciP2, against,
    restart: { ...input.restart, derivedFromLoaded, jobsUsingLoadedInFirstP2Round: jobsUsingLoaded, mirrorAll, loadedIdsUsedP2: loadedIdsUsedP2.length, restartSurvival },
    complete, allVerified, noise: { meanForeign, maxForeign, pass: noisePass }, probesRefused: input.probesRefused, verdict, reason,
    overhead, integratedSubSeconds: subTotals, persistSeconds, roe: roeSummary, perJob,
  };
}
export type EvaluationAR6 = ReturnType<typeof evaluateAR6>;

export const STRATEGIC_FIELDS_AR6 = {
  hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; AR-6 is general-purpose CPU dispatch on the bot's machine, not 4D-SCP hardware",
  power: "needs real board",
  acquisition_gate: "LOCKED (0 of 5)",
  customer_acquisition: "later (not claimed)",
  customer_feedback_gate: false,
  customer_facing_product: false,
  phi: false,
  clinical_claims: false,
  level4_writes: false,
  level4_imports: "src/lib/level4/roe.ts (read-only; gatedImprovement)",
  scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
} as const;
