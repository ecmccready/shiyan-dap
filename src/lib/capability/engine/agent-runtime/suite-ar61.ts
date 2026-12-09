/**
 * AR-6.1 (Autonomous Reasoning and Decision Evaluation): the declared suites and seeds. The TEST suite is NEW: 13 sizes
 * of the six existing AR-5 job families (matmul, chain, sort, sieve, cell, gather), none of which occurs in the AR-5,
 * AR-5a or AR-6 test, calibration or smoke suites or fixtures (checked by parameters and parameter hashes). They are run
 * in TWO independent OS processes P1 and P2, each with one warmup round and ROUNDS_PER_PROCESS_AR61 measured rounds, with
 * FRESH input seeds for every job in every round of both processes, so every P2 input is unseen relative to P1 (checked by
 * reference-output hashes). The CALIBRATION suite is the AR-5 calibration suite (18 sizes, AR-5 protocol) on fresh
 * calibration seeds. The SMOKE suites are the AR-5 smoke sizes on fresh smoke seeds, for the disclosed pre-seal smoke only.
 * Prefixes 3212 (test), 3213 (calibration), 3214 (smoke), 3215 (order and bootstrap seeds); no prefix used before
 * (incl. AR-6's 3208-3211, AR-5a's 3204-3207, AR-5's 3107-3109). 38 numbers in these blocks already occur in the
 * repository or its history (float digits and timings in older fixtures); the seed rule skips every one of them.
 */
import { CALIBRATION_SPECS_AR5, SMOKE_CALIBRATION_SPECS_AR5, SMOKE_TEST_SPECS_AR5, type JobAR5, type JobSpecAR5 } from "./suite-ar5";

/** The AR-6.1 unseen test suite (declared before any AR-6.1 timing; sizes chosen to span the AR-5 regimes). */
export const TEST_SPECS_AR61: readonly JobSpecAR5[] = [
  { id: "u-matmul-64", params: { kind: "matmul", n: 64 }, regime: "tiny" },
  { id: "u-matmul-240", params: { kind: "matmul", n: 240 }, regime: "medium" },
  { id: "u-matmul-440", params: { kind: "matmul", n: 440 }, regime: "large, parallel" },
  { id: "u-chain-12x400", params: { kind: "chain", chains: 12, length: 400 }, regime: "tiny" },
  { id: "u-chain-80x2500", params: { kind: "chain", chains: 80, length: 2500 }, regime: "large, parallel" },
  { id: "u-chain-1x200000", params: { kind: "chain", chains: 1, length: 200000 }, regime: "large, inherently sequential" },
  { id: "u-sort-9000", params: { kind: "sort", n: 9000 }, regime: "tiny" },
  { id: "u-sort-9m", params: { kind: "sort", n: 9000000 }, regime: "large, memory-heavy (36 MB input, merge buffer)" },
  { id: "u-sieve-120k", params: { kind: "sieve", n: 120000 }, regime: "tiny" },
  { id: "u-sieve-40m", params: { kind: "sieve", n: 40000000 }, regime: "large, parallel, memory-heavy segments" },
  { id: "u-cell-4000", params: { kind: "cell", vectors: 4000 }, regime: "tiny (V0 tetrahedral cell kernel)" },
  { id: "u-cell-1200k", params: { kind: "cell", vectors: 1200000 }, regime: "large, parallel (V0 tetrahedral cell kernel)" },
  { id: "u-gather-64mb-9m", params: { kind: "gather", log2Words: 24, accesses: 9000000 }, regime: "memory-heavy, latency-bound (64 MB table)" },
];

export const TEST_SEED_BASE_AR61 = 32120003;
export const TEST_SEED_STEP_AR61 = 2;
export const CALIBRATION_SEED_BASE_AR61 = 32130007;
export const SMOKE_SEED_BASE_AR61 = 32140001;
export const SEED_STEP_AR61 = 10;
/** Seeded trial order inside every round and the four verdict bootstraps (3215 block). */
export const ORDER_SEED_AR61 = 32150903;
export const BOOTSTRAP_SEED_TOTAL_MEMORY_AR61 = 32150907;
export const BOOTSTRAP_SEED_P2_MEMORY_AR61 = 32150911;
export const BOOTSTRAP_SEED_TOTAL_ADAPT_AR61 = 32150917;
export const BOOTSTRAP_SEED_P2_ADAPT_AR61 = 32150921;
export const SMOKE_ORDER_SEED_AR61 = 32140903;
export const BOOTSTRAP_RESAMPLES_AR61 = 10000;

/** Declared wall-clock budget for P0 + P1 + P2 (seconds; the brief's ~40 min runtime cap), used to derive the round count. */
export const WALL_BUDGET_SECONDS_AR61 = 2400;
/** Measured rounds per process, DERIVED from the sealed AR-6 data by deriveRoundsAR61. The seal refuses to run if they differ. */
export const ROUNDS_PER_PROCESS_AR61 = 76;
export const WARMUP_ROUNDS_AR61 = 1;
export const PROCESSES_AR61 = 2;

export const CALIBRATION_TRIALS_AR61 = 2;
export const CALIBRATION_WARMUPS_AR61 = 1;
export const SMOKE_ROUNDS_PER_PROCESS_AR61 = 3;
export const SMOKE_CALIBRATION_TRIALS_AR61 = 2;

/** Numbers in the 3212-3215 blocks that already occur in the repository or its history before AR-6.1 (skipped by the seed rule). */
export const TAKEN_NUMBERS_AR61: readonly number[] = [
  32120051, 32120216, 32120771, 32122449, 32122542, 32124406, 32128315, 32128361, 32128486, 32129323, 32129396, 32131199, 32132104,
  32135120, 32135937, 32137792, 32140867, 32142142, 32142514, 32143203, 32146166, 32146514, 32147650, 32147691, 32148238, 32148783,
  32153302, 32154221, 32154518, 32154642, 32155247, 32156877, 32157031, 32157758, 32159086, 32159617, 32159862, 32159979,
];
const TAKEN = new Set(TAKEN_NUMBERS_AR61);

/** The k-th seed (k = 0, 1, ...) of the arithmetic sequence base + step x i, skipping every taken number. */
export function seedSequenceAR61(base: number, step: number, count: number): number[] {
  const out: number[] = [];
  for (let x = base; out.length < count; x += step) if (!TAKEN.has(x)) out.push(x);
  return out;
}

export function globalRoundAR61(process: 1 | 2, r: number, roundsPerProcess: number = ROUNDS_PER_PROCESS_AR61): number {
  return (process - 1) * (WARMUP_ROUNDS_AR61 + roundsPerProcess) + r;
}

const GLOBAL_ROUNDS_AR61 = PROCESSES_AR61 * (WARMUP_ROUNDS_AR61 + ROUNDS_PER_PROCESS_AR61);
const TEST_SEQUENCE_AR61 = seedSequenceAR61(TEST_SEED_BASE_AR61, TEST_SEED_STEP_AR61, 2 * GLOBAL_ROUNDS_AR61 * TEST_SPECS_AR61.length);

/** Jobs of global round g: seeds number 2(13 g + j) and 2(13 g + j) + 1 of the sequence. */
export function jobsForGlobalRoundAR61(g: number, specs: readonly JobSpecAR5[], sequence: readonly number[]): JobAR5[] {
  return specs.map((spec, index) => {
    const k = 2 * (g * specs.length + index);
    if (k + 1 >= sequence.length) throw new Error("seed sequence exhausted");
    return { ...spec, index, seeds: [sequence[k]!, sequence[k + 1]!] as const };
  });
}
export const testJobsForGlobalRoundAR61 = (g: number) => jobsForGlobalRoundAR61(g, TEST_SPECS_AR61, TEST_SEQUENCE_AR61);

function withSeedsAR61(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  const seq = seedSequenceAR61(base, SEED_STEP_AR61, 2 * specs.length);
  return specs.map((spec, index) => ({ ...spec, index, seeds: [seq[2 * index]!, seq[2 * index + 1]!] as const }));
}
export const CALIBRATION_JOBS_AR61 = withSeedsAR61(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR61);
export const SMOKE_CALIBRATION_JOBS_AR61 = withSeedsAR61(SMOKE_CALIBRATION_SPECS_AR5, SMOKE_SEED_BASE_AR61);
const SMOKE_GLOBAL_ROUNDS_AR61 = PROCESSES_AR61 * (WARMUP_ROUNDS_AR61 + SMOKE_ROUNDS_PER_PROCESS_AR61);
const SMOKE_TEST_SEQUENCE_AR61 = seedSequenceAR61(SMOKE_SEED_BASE_AR61 + SEED_STEP_AR61 * 2 * SMOKE_CALIBRATION_SPECS_AR5.length, SEED_STEP_AR61, 2 * SMOKE_GLOBAL_ROUNDS_AR61 * SMOKE_TEST_SPECS_AR5.length);
export const smokeJobsForGlobalRoundAR61 = (g: number) => jobsForGlobalRoundAR61(g, SMOKE_TEST_SPECS_AR5, SMOKE_TEST_SEQUENCE_AR61);

export const TEST_SEEDS_AR61: readonly number[] = [
  ...TEST_SEQUENCE_AR61,
  ORDER_SEED_AR61, BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, BOOTSTRAP_SEED_P2_MEMORY_AR61, BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, BOOTSTRAP_SEED_P2_ADAPT_AR61,
];
export const CALIBRATION_SEEDS_AR61: readonly number[] = CALIBRATION_JOBS_AR61.flatMap((job) => job.seeds);
export const SMOKE_SEEDS_AR61: readonly number[] = [...SMOKE_CALIBRATION_JOBS_AR61.flatMap((job) => job.seeds), ...SMOKE_TEST_SEQUENCE_AR61, SMOKE_ORDER_SEED_AR61];
