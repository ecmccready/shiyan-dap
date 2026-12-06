/**
 * AR-5 Amendment A (AR-5a): does the AR-5 adaptive dispatch repay its calibration over a longer, pre-declared deployment?
 * AR-5 (NOT MET, kept unchanged as history) showed the adaptive arm's timed trials beating the best fixed allocation
 * (19.0644 vs 25.0091) while its calibration (14.6014) made the full total 33.6658. AR-5a runs the SAME policy, arms, price
 * proxy, bounds, measurement, noise rule and probes on the SAME 13 workloads, repeated for R measured rounds with fresh inputs
 * every round, where R is DERIVED from the recorded AR-5 rounds by a declared formula, and charges a FRESH calibration (same
 * protocol, fresh seeds) in full, once, to the adaptive total. No GPU is available (declared from a fresh inventory).
 * Real execution on a general-purpose CPU; not 4D-SCP hardware; Level 4 untouched.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text } from "../hash";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { ALLOCATIONS_AR5, BOUND_RULE_AR5, LOGICAL_CORES_AR5, PRICE_RULE_AR5, WORKER_HEAP_LIMIT_MB_AR5, PHASE_KEYS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, loadAverageAR5, machineBusySecondsAR5, peakRssBytesAR5, processCpuSecondsAR5, resetPeakRssAR5, spawnedWorkersAR5, wallOfPhasesAR5, type AllocationIdAR5, type PhasesAR5 } from "./dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, splitmix32 } from "./kernels-ar5";
import { MEMORY_BUDGET_RULE_AR5, OUTCOME_ENCODING_AR5, POLICY_RULE_AR5, WORK_RULE_AR5, boundNsAR5, decideAR5, type ConstantsAR5, type DecisionAR5 } from "./policy-ar5";
import { ARMS_AR5, FIXED_ARMS_AR5, CALIBRATION_RULE_AR5, MEASUREMENT_RULE_AR5, NOISE_RULE_AR5, PROBE_RULE_AR5, SEALED_FILES_AR5, machineInventoryAR5, memoryBudgetAR5, prepareJobsAR5, type ArmAR5, type RoundNoiseAR5, type TrialAR5, type VerdictAR5 } from "./demo-ar5";
import { INSTANCE_RECALL_RULE_AR5A, InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import type { JobAR5 } from "./suite-ar5";
import { TEST_SPECS_AR5 } from "./suite-ar5";
import { BOOTSTRAP_RESAMPLES_AR5A, BOOTSTRAP_SEED_AR5A, CALIBRATION_JOBS_AR5A, CALIBRATION_SEEDS_AR5A, CALIBRATION_TRIALS_AR5A, CALIBRATION_WARMUPS_AR5A, DERIVATION_SEED_AR5A, ORDER_SEED_AR5A, REPAYMENT_FACTOR_AR5A, ROUNDS_AR5A, SMOKE_CALIBRATION_JOBS_AR5A, SMOKE_ROUNDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A, TEST_SEED_BASE_AR5A, TEST_SEED_STEP_AR5A, WALL_BUDGET_SECONDS_AR5A, WARMUP_ROUNDS_AR5A, smokeJobsForRoundAR5A, testJobsForRoundAR5A } from "./suite-ar5a";

export const AR5A_PREREG_PATH = "fixtures/capability/ar-5a-prereg.json";
export const AR5A_CALIBRATION_PATH = "fixtures/capability/ar-5a-calibration.json";
export const AR5A_FIXTURE_PATH = "fixtures/capability/ar-5a.json";
export const AR5_FIXTURE_PATH_FOR_AR5A = "fixtures/capability/ar-5.json";
export const AR5A_NAME = "AR-5 Amendment A — Calibration repayment over a longer deployment";
export const AR5A_QUESTION = "On the same machine, with the same AR-5 adaptive policy, arms, price proxy, bounds, measurement, noise rule and probes, does the adaptive arm's total measured cost over R repeated rounds of the AR-5 workloads (fresh inputs every round), with a FRESH calibration charged in full and every orchestration and measurement cost counted, fall below the best fixed allocation's total over the same R rounds, with a paired per-round bootstrap 95% CI of the gap entirely above zero and every output bit-exact?";

/** AR-5 (NOT MET) is history: its fixture, preregistration and calibration must keep these hashes. */
export const AR5_PREREG_HASH_PIN = "6e805218c65f76a386a3ff6eccf60ababc71851fcbf9a68d045d9b29e024e097";
export const AR5_FIXTURE_SHA256_PIN = "b0bbde6fc0cb4676e6747a52fef95d9b3abfdb50b90d491e51d98acda0a96409";
export const AR5_CALIBRATION_SHA256_PIN = "122162b3d9fa4ffa7366080bf8ba89722466898e0a12fba82383ca7afba5d256";

/** Files whose sha256 is sealed in the AR-5a preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR5A = [
  "src/lib/capability/engine/agent-runtime/suite-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/memory-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar5a.ts",
  "scripts/agent-runtime-ar5a.ts",
] as const;

// ---------------------------------------------------------------------------
// R: derived from the recorded AR-5 rounds (no free parameter beyond the declared f and wall-clock budget)

export const DERIVATION_RULE_AR5A =
  "Round count (declared formula, computed from the committed AR-5 fixture, sha256-pinned): best = the AR-5 best fixed arm (w4); for each AR-5 measured round r = 1..10, s_r = sum over the 13 jobs of (cost of best in round r - cost of adaptive in round r) (timed trials only, every orchestration cost inside); s = mean of s_r; s_lo = the 2.5th percentile of the bootstrap distribution of the mean of 10 rounds resampled with replacement (B = 10,000, splitmix32 seeded with the derivation seed, index = next() mod 10, s_lo = sorted[249]); C = the AR-5 calibration cost 14.6014; break-even rounds at s_lo = C / s_lo; R_uncapped = ceil(f x C / s_lo) with f = 2; cap = floor(wall-clock budget 2700 s / predicted round wall) - 1 warmup round, where predicted round wall = the mean AR-5 measured-round wall-clock + 2 x the AR-5 inline arm's wall-clock per round (an allowance for preparing fresh inputs and computing the references every round, which AR-5 did once); R = min(R_uncapped, cap). If the cap binds, the preregistration says so.";
export const FACTOR_JUSTIFICATION_AR5A =
  "f = 2 is the smallest integer that leaves a positive expected gap at the pessimistic saving: at f = 1 the expected gap at s_lo is 0 (a coin flip on the sign and a CI that straddles 0); at f = 2 the expected gap at s_lo is one full calibration cost C, against an approximate CI half-width of 1.96 x sd(s_r) x sqrt(R) from the AR-5 rounds, so a CI entirely above 0 is possible if the AR-5 saving recurs on fresh data. Larger f would only lengthen the run. The round count was chosen FROM AR-5 DATA so that repayment is possible; AR-5a tests whether it actually happens on fresh inputs, a fresh calibration, and a longer run.";

export function deriveRoundsAR5A(ar5FixtureText: string) {
  const f = JSON.parse(ar5FixtureText) as { fixture_sha256: string; trials: TrialAR5[]; noise: RoundNoiseAR5[]; evaluation: { best: ArmAR5; calibrationCost: number; wallTotals: Record<string, number> } };
  const measuredTrials = f.trials.filter((t) => t.stage === "measured");
  const rounds = Math.max(...measuredTrials.map((t) => t.round));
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
  const next = splitmix32(DERIVATION_SEED_AR5A);
  const stats = new Float64Array(BOOTSTRAP_RESAMPLES_AR5A);
  for (let b = 0; b < BOOTSTRAP_RESAMPLES_AR5A; b += 1) { let sum = 0; for (let i = 0; i < rounds; i += 1) sum += perRound[next() % rounds]!; stats[b] = sum / rounds; }
  stats.sort();
  const sLo = stats[Math.floor(0.025 * BOOTSTRAP_RESAMPLES_AR5A) - 1]!;
  const sHi = stats[Math.floor(0.975 * BOOTSTRAP_RESAMPLES_AR5A) - 1]!;
  if (!(sLo > 0)) throw new Error("s_lo <= 0: no finite round count repays the calibration");
  const meanRoundWall = f.noise.filter((n) => n.stage === "measured").reduce((a, n) => a + n.wallSeconds, 0) / rounds;
  const inlineWallPerRound = f.evaluation.wallTotals.inline! / rounds;
  const predictedRoundWall = meanRoundWall + 2 * inlineWallPerRound;
  const uncapped = Math.ceil((REPAYMENT_FACTOR_AR5A * C) / sLo);
  const cap = Math.floor(WALL_BUDGET_SECONDS_AR5A / predictedRoundWall) - WARMUP_ROUNDS_AR5A;
  const R = Math.min(uncapped, cap);
  return {
    source_fixture_sha256: f.fixture_sha256, ar5_best_fixed: best, ar5_rounds: rounds, per_round_saving: perRound, s, sd, s_lo: sLo, s_hi: sHi, C,
    break_even_rounds_at_s: C / s, break_even_rounds_at_s_lo: C / sLo, f: REPAYMENT_FACTOR_AR5A, R_uncapped: uncapped,
    mean_round_wall_seconds: meanRoundWall, inline_wall_per_round_seconds: inlineWallPerRound, predicted_round_wall_seconds: predictedRoundWall,
    wall_budget_seconds: WALL_BUDGET_SECONDS_AR5A, cap, cap_binds: cap < uncapped, R,
    predicted: {
      timed_saving_at_s: R * s, gap_at_s: R * s - C, gap_at_s_lo: R * sLo - C, approx_ci_half_width: 1.96 * sd * Math.sqrt(R), amortized_share_per_round: C / R,
      statement: `If the AR-5 per-round saving recurs (s = ${s.toFixed(4)}), the expected gap after R = ${R} rounds is ${(R * s - C).toFixed(4)} (at s_lo ${(R * sLo - C).toFixed(4)}), assuming the fresh calibration costs about the AR-5 C; predicted verdict MET. Not a result: the fresh calibration, the longer memory, and fresh inputs can change every term.`,
    },
  };
}
export type DerivationAR5A = ReturnType<typeof deriveRoundsAR5A>;

// ---------------------------------------------------------------------------
// Declared rules

export const HONEST_STATEMENT_AR5A =
  "AR-5 is recorded as NOT MET and is not changed. AR-5a is a new, separately sealed test whose round count was chosen from AR-5's own measurements so that the calibration CAN be repaid; it tests whether it IS repaid on fresh inputs, a fresh calibration, and a longer run on the same shared, virtualized 8-core machine. The suite repeats the AR-5 workloads (constructed to span regimes where different allocations are cheapest); it does not show that real workloads have this mix. The price proxy is declared, not a market price; timings are machine-specific, noisy and not byte-reproducible. No GPU exists on this machine: adaptive CPU selection against fixed CPU allocations only; no GPU number is produced or implied.";
export const AMORTIZATION_RULE_AR5A =
  "Amortization (declared): this amendment runs its OWN fresh calibration (the AR-5 protocol on fresh calibration seeds; AR-5's calibration is NOT reused) and charges its full learning cost (every calibration trial, warmups included, plus fitting time) ONCE to the adaptive arm's total over the whole R-round suite (the suite is the deployment the calibration serves). Nothing is amortized across hypothetical future suites. Secondary figure: the per-round amortized share C / R and the per-round adaptive cost including it.";
export const SUITE_RULE_AR5A =
  "Suite (declared): the 13 AR-5 test workloads at the AR-5 sizes, run for 1 warmup round (excluded from every total, as in AR-5) and R measured rounds; in every round every workload gets two FRESH seeds (test prefix 3204: base 32040003 + 5 k), so no round repeats an input. Inputs are generated and references computed by the independent AR-5 references at the start of each round, before that round's trials, not charged to any arm (as in AR-5, every arm pays the same verification). Arm order inside each round: Fisher-Yates on splitmix32(order seed + round index).";
export const MEASUREMENT_RULE_AR5A =
  `Measurement: the AR-5 rule, unchanged, except for the per-round preparation in SUITE_RULE (AR-5 text follows). The trial functions (measured, instrumented) are byte-identical copies of the AR-5 ones (checked). ${MEASUREMENT_RULE_AR5}`;
export const CALIBRATION_RULE_AR5A =
  `Calibration: the AR-5 protocol, unchanged (runCalibrationAR5 itself), on the 18 AR-5 calibration sizes with FRESH seeds (prefix 3205: base 32050007 + 10 k); run after the AR-5a seal commit and committed before any test trial. AR-5 text: ${CALIBRATION_RULE_AR5}`;
export const POLICY_RULE_AR5A =
  `Policy: the AR-5 policy, unchanged (decideAR5, boundNsAR5, the constants derived by deriveConstantsAR5 from the fresh calibration). The AR-5 behaviour behind note N2 (a single noisy remembered trial can lock a job into one allocation, because a remembered cost replaces the prediction for that allocation only and other allocations are never re-tried) is NOT fixed and is expected to recur. Memory: ${INSTANCE_RECALL_RULE_AR5A} AR-5 policy text: ${POLICY_RULE_AR5}`;
export const NOISE_RULE_AR5A = `Noise rule: the AR-5 rule, unchanged. ${NOISE_RULE_AR5}`;
export const VERDICT_RULE_AR5A =
  "Verdict (declared before any run), applied in order: (1) any delivered output of any arm (calibration included) that does not match its reference SHA-256 -> NOT MET; (2) any probe not behaving as declared -> NOT MET; (3) any measured trial failed (two failed attempts) or the noise rule fails -> INSUFFICIENT_EVIDENCE; (4) adaptive total (R measured rounds + the fresh calibration cost) >= best fixed total over the same R rounds -> NOT MET; (5) paired bootstrap, unit = measured round (paired across arms): d_r = (sum over the 13 jobs of the best fixed arm's cost in round r) - (the adaptive arm's); statistic = sum of R rounds resampled with replacement - the calibration cost; B = 10,000, splitmix32 seeded with the bootstrap seed, index = next() mod R; 95% CI = [sorted[249], sorted[9749]]; MET if the lower bound > 0; NOT MET if the upper bound <= 0; otherwise INSUFFICIENT_EVIDENCE. Best fixed allocation = the fixed arm with the least total over the same R rounds (ties: fewer cores held).";
export const SUCCESS_RULE_AR5A =
  "Success condition: adaptive total (timed trials + the full fresh calibration + every orchestration and measurement cost: decision, `.self()` memory read and write, output allocation, spawn, dispatch, collect, terminate, combine, verification, timer calls, killed attempts) < best fixed allocation total over the same R rounds, AND the paired per-round bootstrap 95% CI of (best fixed - adaptive) entirely > 0, AND every output bit-exact, AND the noise rule passed (VERDICT_RULE).";
export const BREAK_EVEN_RULE_AR5A =
  "Observed break-even (reported, not part of the verdict): the first measured round r at which the cumulative adaptive cost including the full calibration cost (C + adaptive rounds 1..r) is <= the cumulative cost of the best fixed arm (rounds 1..r); also whether it stays <= through round R. Calibration repaid = the adaptive arm's summed per-round saving over R rounds exceeds C (equivalently adaptive total < best fixed total).";
export const PROBE_RULE_AR5A =
  `Probes: the AR-5 probes P1-P8 after the measured rounds, outside every total, with the instance recall: P1 tampers the first stored record, P2 alters the cost word of the most recent receipt (AR-5 altered the first receipt, which in AR-5a may already be evicted from the 32-record store). AR-5 text: ${PROBE_RULE_AR5}`;
export const CAVEATS_AR5A = [
  "AR-5 stays NOT MET: AR-5a is a different, longer test whose round count was chosen from AR-5 data so that repayment is possible.",
  "Shared box: other processes run on this machine; the noise rule bounds foreign load but cannot remove it, and timings will differ on re-measurement.",
  "Single machine, single virtualized 8-core Intel Xeon (KVM); no claim about other machines.",
  "The price proxy (1 + cores held / 8 per second) is declared, not a market price; pure wall-clock and core-second totals are reported too.",
  "No GPU on this machine: no GPU allocation exists and no GPU number is produced.",
  "The suite repeats constructed workloads; it does not show that real workloads have this mix or repeat this often.",
  "The adaptive policy is the AR-5 policy unchanged, including the AR-5 note N2 behaviour (lock-in after one noisy remembered trial).",
  "The `.self()` record check words are the V0/V1.0 witness chain, not a cryptographic signature.",
];
export const HARDWARE_NOTE_AR5A =
  "General-purpose CPU dispatch on the bot's own machine; this is not 4D-SCP hardware and involves no board. V1.5 Hardware correspondence stays PROPOSED and is a separate track. Physical board power: unmeasured — needs real board.";
export const STRATEGIC_AR5A =
  "Pipeline-first. Not a customer-facing product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED (separate track). Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";
/** Written before the seal, after the pre-seal smoke test (nothing else changed after it). */
export const SMOKE_DISCLOSURE_AR5A =
  "Everything run before the seal, none of it on the AR-5a test or calibration seeds: (a) the round-count derivation, computed from the committed AR-5 fixture only (R = 57; no AR-5a data exists); (b) a mechanism check of the instance recall with synthetic outcomes and no workload: 60 verified outcomes written for one job, the recall admitted 1, 2, ... up to 32 records and then stayed at 32 (least recently used eviction; evicted receipts refused), each memory write took about 1 ms; (c) ONE smoke run of the complete AR-5a pipeline on the SMOKE suites only (the AR-5 smoke sizes: 12 smoke calibration jobs, 9 smoke test jobs, sizes disjoint from the test and calibration suites; fresh smoke seeds 32060001 + 10 k, order seed 32060903, bootstrap seed 32060907; 2 calibration trials + 1 warmup; 4 measured rounds + 1 warmup, fresh seeds every round), run after every rule, suite, seed, and the round count were written and not changed afterwards. Smoke result (not an AR-5a result): every output verified; probes P1-P8 behaved as declared; noise rule passed (mean foreign load 0.18 cores); preparation of fresh inputs and references took about 2.1 s per round; the instance recall admitted earlier rounds' records (30 recalls); the adaptive arm's measured total 3.7051 was below every fixed arm (inline 4.0477, best; w4 4.7878; w1 6.3248; w8 6.8656), but over 4 rounds the smoke calibration cost 8.3048 was not repaid (adaptive total 12.0099), so the smoke verdict was NOT MET. Nothing was changed after the smoke run.";

// ---------------------------------------------------------------------------
// Machine inventory (fresh, at seal and at run)

export function machineInventoryAR5A() {
  const base = machineInventoryAR5();
  const entries = (dir: string) => (existsSync(dir) ? readdirSync(dir) : null);
  return {
    ...base,
    gpu: {
      ...base.gpu,
      vulkan_icd_dir_entries: { "/usr/share/vulkan/icd.d": entries("/usr/share/vulkan/icd.d"), "/etc/vulkan/icd.d": entries("/etc/vulkan/icd.d") },
      vulkan_icd_note: "vulkan_icd (from the AR-5 inventory code) is true when an ICD directory exists, even if it is empty; the directory entries are listed here (AR-5 note N5).",
    },
  };
}
export type InventoryAR5A = ReturnType<typeof machineInventoryAR5A>;

// ---------------------------------------------------------------------------
// Preregistration

export function codeHashesAR5A(root: string): Record<string, string> {
  return Object.fromEntries([...SEALED_FILES_AR5A, ...SEALED_FILES_AR5].map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function preregistrationCoreAR5A(root: string) {
  const ar5Text = readFileSync(join(root, AR5_FIXTURE_PATH_FOR_AR5A), "utf8");
  const derivation = deriveRoundsAR5A(ar5Text);
  if (derivation.R !== ROUNDS_AR5A) throw new Error(`declared ROUNDS_AR5A ${ROUNDS_AR5A} differs from the derived R ${derivation.R}`);
  return {
    milestone: "AR-5a",
    name: AR5A_NAME,
    question: AR5A_QUESTION,
    amends: { ar5: { verdict: "NOT MET", preregistrationHash: AR5_PREREG_HASH_PIN, fixture_sha256: AR5_FIXTURE_SHA256_PIN, calibration_sha256: AR5_CALIBRATION_SHA256_PIN, preserved: "the AR-5 fixture, preregistration, calibration, numbers, engines and section are not modified; AR-5 stays NOT MET" } },
    honest_statement: HONEST_STATEMENT_AR5A,
    gpu_declaration: "No usable GPU on the execution machine (fresh Step 0 inventory below). AR-5a therefore compares adaptive CPU selection against fixed CPU allocations only. No GPU allocation, GPU timing, or GPU price is produced, simulated, or implied.",
    derivation_rule: DERIVATION_RULE_AR5A,
    factor_justification: FACTOR_JUSTIFICATION_AR5A,
    derivation,
    rounds: ROUNDS_AR5A,
    warmup_rounds: WARMUP_ROUNDS_AR5A,
    amortization_rule: AMORTIZATION_RULE_AR5A,
    suite_rule: SUITE_RULE_AR5A,
    allocations: ALLOCATIONS_AR5,
    logical_cores_declared: LOGICAL_CORES_AR5,
    price_rule: PRICE_RULE_AR5,
    bound_rule: BOUND_RULE_AR5,
    worker_heap_limit_mb: WORKER_HEAP_LIMIT_MB_AR5,
    measurement_rule: MEASUREMENT_RULE_AR5A,
    noise_rule: NOISE_RULE_AR5A,
    policy_rule: POLICY_RULE_AR5A,
    work_rule: WORK_RULE_AR5,
    memory_budget_rule: MEMORY_BUDGET_RULE_AR5,
    outcome_memory: OUTCOME_ENCODING_AR5,
    instance_recall_rule: INSTANCE_RECALL_RULE_AR5A,
    calibration_rule: CALIBRATION_RULE_AR5A,
    verdict_rule: VERDICT_RULE_AR5A,
    success: SUCCESS_RULE_AR5A,
    break_even_rule: BREAK_EVEN_RULE_AR5A,
    probes: PROBE_RULE_AR5A,
    test_suite: TEST_SPECS_AR5.map((spec, index) => ({ id: spec.id, index, params: spec.params, regime: spec.regime })),
    test_seed_rule: { base: TEST_SEED_BASE_AR5A, step: TEST_SEED_STEP_AR5A, formula: "round r (0 = warmup), job j: seeds base + step x 2(13 r + j) and base + step x (2(13 r + j) + 1)" },
    calibration_suite: CALIBRATION_JOBS_AR5A.map((job) => ({ id: job.id, params: job.params, seeds: job.seeds })),
    seeds: { test: TEST_SEEDS_AR5A, calibration: CALIBRATION_SEEDS_AR5A, smoke: SMOKE_SEEDS_AR5A, order_seed: ORDER_SEED_AR5A, bootstrap_seed: BOOTSTRAP_SEED_AR5A, derivation_seed: DERIVATION_SEED_AR5A, rule: "fresh: no number with prefix 3204 (test), 3205 (calibration), 3206 (smoke) or 3207 (order, bootstrap, derivation) occurs in the repository or its history before AR-5a; none starts 1406, 1506, 1853, 2207, 2311, 2419, 3107, 3108 or 3109" },
    calibration_trials: CALIBRATION_TRIALS_AR5A,
    calibration_warmups: CALIBRATION_WARMUPS_AR5A,
    smoke: { rounds: SMOKE_ROUNDS_AR5A, calibration_jobs: SMOKE_CALIBRATION_JOBS_AR5A.map((job) => job.id), test_sizes: "the AR-5 smoke test sizes" },
    bootstrap_resamples: BOOTSTRAP_RESAMPLES_AR5A,
    kernel_source_sha256: sha256Text(KERNEL_SOURCE_AR5),
    worker_source_sha256: sha256Text(WORKER_SOURCE_AR5),
    forbidden_tokens: FORBIDDEN_TOKENS_AR5,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR5A,
    caveats: CAVEATS_AR5A,
    hardware_note: HARDWARE_NOTE_AR5A,
    strategic_constraints: STRATEGIC_AR5A,
    commit_order: "seal commit (this preregistration and the sealed code) -> calibration commit (ar-5a-calibration.json only) -> run commit (ar-5a.json only) -> post-run commit (page, check, guards)",
    runtime: { code_sha256: codeHashesAR5A(root) },
    results_of_this_milestone_forbidden_in_this_file: true,
  };
}

export function sealAR5A(root: string, inventory: InventoryAR5A): { text: string; hash: string } {
  return seal({ ...preregistrationCoreAR5A(root), machine_inventory_at_seal: inventory }, "preregistrationHash");
}

// ---------------------------------------------------------------------------
// Trials: the AR-5 trial functions, byte-identical copies (checked by check:agent-runtime-ar5a)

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

export async function runTestAR5A(constants: ConstantsAR5, rounds: number, warmups: number, orderSeed: number, jobsForRound: (r: number) => JobAR5[], log: (line: string) => void = () => {}) {
  const budget = memoryBudgetAR5();
  const memory = new InstanceOutcomeMemoryAR5A();
  const trials: TrialAR5[] = [];
  const noise: RoundNoiseAR5[] = [];
  const references: Record<string, string> = {};
  const preparationSeconds: number[] = [];
  let prepared: Prepared[] = [];
  for (let r = 0; r < warmups + rounds; r += 1) {
    const stage = r < warmups ? "warmup" : "measured";
    const round = r - warmups + 1; // measured rounds are 1..rounds; warmup rounds are <= 0
    const tp0 = process.hrtime.bigint();
    prepared = prepareJobsAR5(jobsForRound(r));
    preparationSeconds.push(Number(process.hrtime.bigint() - tp0) / 1e9);
    for (const p of prepared) references[`${round}|${p.job.id}`] = p.referenceSha256;
    const pairs = shuffle(prepared.flatMap((p) => ARMS_AR5.map((arm) => [p, arm] as const)), orderSeed + r);
    const busy0 = machineBusySecondsAR5(), cpu0 = processCpuSecondsAR5(), w0 = process.hrtime.bigint();
    for (const [p, arm] of pairs) {
      if (arm !== "adaptive") {
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === arm)!;
        trials.push(await instrumented(() => measured(stage, round, p, arm, arm, boundNsAR5(p.job.params, allocation, constants), { decision: 0, memoryRead: 0, decisionRecord: null }, null)));
        continue;
      }
      trials.push(await instrumented(async () => {
        const a0 = process.hrtime.bigint();
        const remembered = stage === "measured" && round >= 2 ? memory.recallInstances(p.job.index, round) : {};
        const a1 = process.hrtime.bigint();
        const decision = decideAR5(p.job.params, constants, budget, remembered);
        const a2 = process.hrtime.bigint();
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
        const write = stage === "measured" ? (exec: { verified: boolean; sha: string | null; ok: boolean; cost: number }) => {
          const w0n = process.hrtime.bigint();
          memory.write({ job: p.job.index, allocation: decision.choice, round, verified: exec.verified, cost: exec.cost, outputSha256: exec.sha ?? "0".repeat(64) }, p.referenceSha256, exec.ok);
          return Number(process.hrtime.bigint() - w0n);
        } : null;
        return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, constants), { decision: Number(a2 - a1), memoryRead: Number(a1 - a0), decisionRecord: decision }, write);
      }));
    }
    const wallSeconds = Number(process.hrtime.bigint() - w0) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0, processCpuSeconds = processCpuSecondsAR5() - cpu0;
    noise.push({ round, stage, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds });
    log(`round ${round} (${stage}) prep ${preparationSeconds[preparationSeconds.length - 1]!.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign load ${noise[noise.length - 1]!.foreignCores.toFixed(2)} cores`);
  }
  return { prepared, trials, noise, memory, budget, references, preparationSeconds };
}
export type TestAR5A = Awaited<ReturnType<typeof runTestAR5A>>;

// ---------------------------------------------------------------------------
// Probes (after the measured rounds; outside every total)

export async function runProbesAR5A(test: TestAR5A, constants: ConstantsAR5) {
  const memory = test.memory;
  const p0 = test.prepared[0]!;
  const job = p0.job.index;
  const count = (r: Partial<Record<AllocationIdAR5, number[]>>) => Object.values(r).reduce((s, v) => s + v!.length, 0);
  const countBefore = count(memory.recallInstances(job, 99));
  // P1: alter a stored cell state in the persisted image.
  const savedImage = memory.images.get(job)!;
  const tampered = JSON.parse(JSON.stringify(savedImage)) as typeof savedImage;
  const slot = tampered.slots.find((s) => s.record !== null)!;
  (slot.record!.cells[0]!.state as unknown as number[])[0] = ((slot.record!.cells[0]!.state[0]! + 1) & 65535);
  memory.images.set(job, tampered);
  const eventsBefore = memory.events.length;
  const p1Count = count(memory.recallInstances(job, 99));
  const p1Refused = memory.events.slice(eventsBefore).some((e) => e.kind === "recall-refused" && /rejected/.test(e.detail));
  memory.images.set(job, savedImage);
  // P2: alter the cost word of the most recent receipt.
  const savedReceipts = memory.receipts.get(job)!;
  const last = savedReceipts.length - 1;
  memory.receipts.set(job, savedReceipts.map((r, i) => (i === last ? r.map((w, k) => (k === 7 ? (w % 128) + 1 : w)) : r)));
  const e2 = memory.events.length;
  const p2Count = count(memory.recallInstances(job, 99));
  const p2Refused = memory.events.slice(e2).some((e) => e.kind === "recall-refused");
  memory.receipts.set(job, savedReceipts);
  // P3, P4: write gate.
  const imagesBefore = JSON.stringify(memory.images.get(job));
  const wrongSha = `${(parseInt(p0.referenceSha256[0]!, 16) ^ 1).toString(16)}${p0.referenceSha256.slice(1)}`;
  const p3 = memory.write({ job, allocation: "inline", round: 99, verified: true, cost: 0.001, outputSha256: wrongSha }, p0.referenceSha256, true);
  const p4 = memory.write({ job, allocation: "w8", round: 99, verified: false, cost: 0.001, outputSha256: "0".repeat(64) }, p0.referenceSha256, false);
  const unchanged = JSON.stringify(memory.images.get(job)) === imagesBefore;
  // P5: overrun kill and fallback retry.
  const p5Job = test.prepared.find((p) => p.job.params.kind === "chain" && p.job.params.chains > 1) ?? p0;
  const p5 = await executeAR5(p5Job.job.params, p5Job.job.seeds, p5Job.inputs, ALLOCATIONS_AR5.find((a) => a.id === "w4")!, 1e6, p5Job.referenceSha256);
  await tick();
  const liveAfterP5 = liveWorkersAR5();
  // P6: worker heap limit.
  const w1 = ALLOCATIONS_AR5.find((a) => a.id === "w1")!;
  const p6 = await executeAR5(p0.job.params, p0.job.seeds, p0.inputs, w1, boundNsAR5(p0.job.params, w1, constants) + 20e9, p0.referenceSha256, "allocate");
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 200));
  const live = liveWorkersAR5();
  const scan = FORBIDDEN_TOKENS_AR5.filter((token) => KERNEL_SOURCE_AR5.includes(token) || WORKER_SOURCE_AR5.includes(token));
  return {
    P1: { refused: p1Refused && p1Count === countBefore - 1, detail: `tampered cell state: recall refused by the store (${p1Count} of ${countBefore} records admitted; the tampered one dropped)` },
    P2: { refused: p2Refused && p2Count === countBefore - 1, detail: `altered cost word of the most recent receipt: no admitted record (${p2Count} of ${countBefore} admitted)` },
    P3: { refused: p3 === false && unchanged, detail: "output hash differs from the reference: write refused, store image unchanged" },
    P4: { refused: p4 === false && unchanged, detail: "attempt did not complete: write refused, store image unchanged" },
    P5: { refused: p5.attempts[0]?.outcome === "overrun" && p5.attempts.length === 2 && liveAfterP5 === 0, detail: `1 ms bound on ${p5Job.job.id} at w4: first attempt ${p5.attempts[0]?.outcome}, killed; retried at ${p5.attempts[1]?.boundNs ?? 0} ns: ${p5.attempts[1]?.outcome ?? "none"}; live workers after: ${liveAfterP5}`, attempts: p5.attempts },
    P6: { refused: p6.attempts[0]?.outcome === "worker-error" && p6.attempts.length === 2 && p6.verified, detail: `worker allocating without limit: ${p6.attempts[0]?.outcome} (${p6.attempts[0]?.detail}); retry ${p6.attempts[1]?.outcome}, verified ${p6.verified}`, attempts: p6.attempts },
    P7: { refused: live === 0, detail: `live workers after the run: ${live}; workers spawned in total: ${spawnedWorkersAR5()}` },
    P8: { refused: scan.length === 0, detail: scan.length === 0 ? "no forbidden token in the kernel or worker source" : `forbidden tokens: ${scan.join(", ")}` },
  };
}
export type ProbesAR5A = Awaited<ReturnType<typeof runProbesAR5A>>;

// ---------------------------------------------------------------------------
// Evaluation (pure: recomputed by the check from the recorded raw trials)

export function evaluateAR5A(input: { trials: readonly TrialAR5[]; noise: readonly RoundNoiseAR5[]; calibrationCost: number; calibrationWall: number; calibrationCoreSeconds: number; calibrationVerified: boolean; probesRefused: boolean; jobs: readonly string[]; rounds: number; bootstrapSeed: number; resamples: number; references: Record<string, string> }) {
  const measuredTrials = input.trials.filter((t) => t.stage === "measured");
  const byKey = new Map(measuredTrials.map((t) => [`${t.round}|${t.job}|${t.arm}`, t]));
  const roundSum = (arm: string, r: number, f: (t: TrialAR5) => number) => { let s = 0; for (const job of input.jobs) { const t = byKey.get(`${r}|${job}|${arm}`); if (t) s += f(t); } return s; };
  const sumOf = (arm: string, f: (t: TrialAR5) => number) => { let s = 0; for (let r = 1; r <= input.rounds; r += 1) s += roundSum(arm, r, f); return s; };
  const totals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.cost)])) as Record<ArmAR5, number>;
  const wallTotals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.wall)])) as Record<ArmAR5, number>;
  const coreSecondTotals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.coreSeconds)])) as Record<ArmAR5, number>;
  const C = input.calibrationCost;
  const adaptiveTotal = totals.adaptive + C;
  let best: (typeof FIXED_ARMS_AR5)[number] = "inline";
  for (const arm of FIXED_ARMS_AR5) if (totals[arm] < totals[best]) best = arm;
  const margin = totals[best] - adaptiveTotal;
  const perRound = Array.from({ length: input.rounds }, (_, k) => {
    const r = k + 1;
    return Object.fromEntries(ARMS_AR5.map((arm) => [arm, roundSum(arm, r, (t) => t.cost)])) as Record<ArmAR5, number>;
  });
  const d = perRound.map((row) => row[best] - row.adaptive);
  const next = splitmix32(input.bootstrapSeed);
  const stats = new Float64Array(input.resamples);
  for (let b = 0; b < input.resamples; b += 1) { let s = 0; for (let i = 0; i < d.length; i += 1) s += d[next() % d.length]!; stats[b] = s - C; }
  stats.sort();
  const ci: [number, number] = [stats[Math.floor(0.025 * input.resamples) - 1]!, stats[Math.floor(0.975 * input.resamples) - 1]!];
  const cumulative: { round: number; adaptive: number; inline: number; w1: number; w4: number; w8: number }[] = [];
  const run = { adaptive: C, inline: 0, w1: 0, w4: 0, w8: 0 };
  for (let k = 0; k < perRound.length; k += 1) { for (const arm of ARMS_AR5) run[arm] += perRound[k]![arm]; cumulative.push({ round: k + 1, ...run }); }
  const crossing = cumulative.find((row) => row.adaptive <= row[best]);
  const breakEvenRound = crossing ? crossing.round : null;
  const holdsThereafter = breakEvenRound !== null && cumulative.filter((row) => row.round >= breakEvenRound).every((row) => row.adaptive <= row[best]);
  const timedSaving = d.reduce((s, x) => s + x, 0);
  const expected = input.rounds * input.jobs.length * ARMS_AR5.length;
  const complete = measuredTrials.length === expected && measuredTrials.every((t) => t.ok);
  const allVerified = input.calibrationVerified && input.trials.filter((t) => t.stage !== "probe" && t.ok).every((t) => t.verified && t.outputSha256 === input.references[`${t.round}|${t.job}`]);
  const measuredNoise = input.noise.filter((n) => n.stage === "measured");
  const meanForeign = measuredNoise.reduce((s, n) => s + n.foreignCores, 0) / Math.max(1, measuredNoise.length);
  const maxForeign = Math.max(...measuredNoise.map((n) => n.foreignCores));
  const noisePass = meanForeign <= 1.0 && maxForeign <= 2.0;
  let verdict: VerdictAR5;
  let reason: string;
  if (!allVerified) { verdict = "NOT MET"; reason = "an output did not match its reference"; }
  else if (!input.probesRefused) { verdict = "NOT MET"; reason = "a memory or bound probe did not behave as declared"; }
  else if (!complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial failed"; }
  else if (!noisePass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean foreign load ${meanForeign.toFixed(3)}, max ${maxForeign.toFixed(3)} cores)`; }
  else if (adaptiveTotal >= totals[best]) { verdict = "NOT MET"; reason = `adaptive total ${adaptiveTotal.toFixed(4)} >= best fixed (${best}) ${totals[best].toFixed(4)}`; }
  else if (ci[0] > 0) { verdict = "MET"; reason = `adaptive total ${adaptiveTotal.toFixed(4)} below best fixed (${best}) ${totals[best].toFixed(4)} and the per-round bootstrap 95% CI [${ci[0].toFixed(4)}, ${ci[1].toFixed(4)}] excludes 0`; }
  else if (ci[1] <= 0) { verdict = "NOT MET"; reason = "bootstrap CI entirely <= 0"; }
  else { verdict = "INSUFFICIENT_EVIDENCE"; reason = `adaptive total below best fixed but the per-round bootstrap 95% CI [${ci[0].toFixed(4)}, ${ci[1].toFixed(4)}] straddles 0`; }
  const overhead = Object.fromEntries(ARMS_AR5.map((arm) => [arm, Object.fromEntries(PHASE_KEYS_AR5.map((k) => [k, sumOf(arm, (t) => t.phases[k]) / 1e9]))]));
  const perJob = input.jobs.map((job) => {
    const rows = (arm: string) => measuredTrials.filter((t) => t.job === job && t.arm === arm);
    const choices = rows("adaptive").sort((x, y) => x.round - y.round).map((t) => t.allocation);
    return {
      job,
      totals: Object.fromEntries(ARMS_AR5.map((arm) => [arm, rows(arm).reduce((s, t) => s + t.cost, 0)])),
      medianCost: Object.fromEntries(ARMS_AR5.map((arm) => [arm, median(rows(arm).map((t) => t.cost))])),
      adaptiveChoices: choices,
      adaptiveChoiceCounts: Object.fromEntries(ALLOCATIONS_AR5.map((a) => [a.id, choices.filter((c) => c === a.id).length])),
    };
  });
  return {
    totals, wallTotals, coreSecondTotals, adaptiveTotal, adaptiveWallTotal: wallTotals.adaptive + input.calibrationWall, adaptiveCoreSecondTotal: coreSecondTotals.adaptive + input.calibrationCoreSeconds,
    calibrationCost: C, amortizedSharePerRound: C / input.rounds, best, bestTotal: totals[best], margin, timedSaving, calibrationRepaid: timedSaving > C,
    meanRoundSaving: timedSaving / input.rounds, ci, rounds: input.rounds, perRound, perRoundGap: d, cumulative, breakEvenRound, breakEvenHolds: holdsThereafter,
    complete, allVerified, noise: { meanForeign, maxForeign, pass: noisePass }, probesRefused: input.probesRefused, verdict, reason, overhead, perJob,
  };
}
export type EvaluationAR5A = ReturnType<typeof evaluateAR5A>;

export const STRATEGIC_FIELDS_AR5A = {
  hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; AR-5a is general-purpose CPU dispatch on the bot's machine, not 4D-SCP hardware",
  power: "needs real board",
  acquisition_gate: "LOCKED (0 of 5)",
  customer_acquisition: "later (not claimed)",
  customer_feedback_gate: false,
  customer_facing_product: false,
  phi: false,
  clinical_claims: false,
  level4_writes: false,
  scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
} as const;

export { smokeJobsForRoundAR5A, testJobsForRoundAR5A };
