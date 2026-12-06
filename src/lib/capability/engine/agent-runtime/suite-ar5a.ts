/**
 * AR-5 Amendment A (AR-5a): the declared suites. The TEST suite is the AR-5 test suite (same 13 workloads, same sizes),
 * repeated for ROUNDS_AR5A measured rounds after one warmup round, with FRESH input seeds for every job in every round.
 * The CALIBRATION suite is the AR-5 calibration suite (same 18 sizes, same protocol) on fresh calibration seeds. The SMOKE
 * suites are the AR-5 smoke sizes (different from both) on fresh smoke seeds, used only for the disclosed pre-seal smoke test.
 * Seed prefixes 3204 (test), 3205 (calibration), 3206 (smoke), 3207 (order and bootstrap seeds) occur nowhere as a number
 * in the repository or its history before AR-5a (checked with git log -G over every ref, and over the AR-5a base tree).
 */
import { CALIBRATION_SPECS_AR5, SMOKE_CALIBRATION_SPECS_AR5, SMOKE_TEST_SPECS_AR5, TEST_SPECS_AR5, type JobAR5, type JobSpecAR5 } from "./suite-ar5";

export const TEST_SEED_BASE_AR5A = 32040003;
export const TEST_SEED_STEP_AR5A = 5;
export const CALIBRATION_SEED_BASE_AR5A = 32050007;
export const SMOKE_SEED_BASE_AR5A = 32060001;
export const SEED_STEP_AR5A = 10;
/** Seeded arm order inside every round, the AR-5a verdict bootstrap, and the derivation bootstrap of s_lo on AR-5 rounds. */
export const ORDER_SEED_AR5A = 32070903;
export const BOOTSTRAP_SEED_AR5A = 32070907;
export const DERIVATION_SEED_AR5A = 32070911;
export const BOOTSTRAP_RESAMPLES_AR5A = 10000;

/** f in R = ceil(f x C / s_lo) (declared and justified in the preregistration). */
export const REPAYMENT_FACTOR_AR5A = 2;
/** Declared wall-clock budget for the AR-5a test run (warmup + measured rounds), used only as the cap on R. */
export const WALL_BUDGET_SECONDS_AR5A = 2700;
/** The measured round count: DERIVED from the AR-5 fixture by deriveRoundsAR5A (the seal refuses to run if they differ). */
export const ROUNDS_AR5A = 57;
export const WARMUP_ROUNDS_AR5A = 1;

/** Calibration protocol: the AR-5 one (per (job, allocation) one warmup + 2 measured trials, seeded interleaved order). */
export const CALIBRATION_TRIALS_AR5A = 2;
export const CALIBRATION_WARMUPS_AR5A = 1;
export const SMOKE_ROUNDS_AR5A = 4;
export const SMOKE_CALIBRATION_TRIALS_AR5A = 2;

/**
 * The test jobs of round r (r = 0 is the warmup round, 1..ROUNDS the measured rounds): the AR-5 test workloads, each with
 * two fresh seeds base + step x (2 (r x 13 + j)) and base + step x (2 (r x 13 + j) + 1). The job index (the `.self()` memory
 * key) is the workload's AR-5 index, so the memory follows the workload across rounds.
 */
export function testJobsForRoundAR5A(r: number, specs: readonly JobSpecAR5[] = TEST_SPECS_AR5, base = TEST_SEED_BASE_AR5A, step = TEST_SEED_STEP_AR5A): JobAR5[] {
  return specs.map((spec, index) => {
    const k = 2 * (r * specs.length + index);
    return { ...spec, index, seeds: [base + step * k, base + step * (k + 1)] as const };
  });
}
function withSeedsAR5A(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  return specs.map((spec, index) => ({ ...spec, index, seeds: [base + SEED_STEP_AR5A * (2 * index), base + SEED_STEP_AR5A * (2 * index + 1)] as const }));
}
export const CALIBRATION_JOBS_AR5A = withSeedsAR5A(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR5A);
export const SMOKE_CALIBRATION_JOBS_AR5A = withSeedsAR5A(SMOKE_CALIBRATION_SPECS_AR5, SMOKE_SEED_BASE_AR5A);
const SMOKE_TEST_BASE_AR5A = SMOKE_SEED_BASE_AR5A + SEED_STEP_AR5A * 2 * SMOKE_CALIBRATION_SPECS_AR5.length;
export const smokeJobsForRoundAR5A = (r: number) => testJobsForRoundAR5A(r, SMOKE_TEST_SPECS_AR5, SMOKE_TEST_BASE_AR5A, SEED_STEP_AR5A);
export const SMOKE_ORDER_SEED_AR5A = 32060903;

export const TEST_SEEDS_AR5A: readonly number[] = [
  ...Array.from({ length: WARMUP_ROUNDS_AR5A + ROUNDS_AR5A }, (_, r) => testJobsForRoundAR5A(r).flatMap((job) => job.seeds)).flat(),
  ORDER_SEED_AR5A, BOOTSTRAP_SEED_AR5A, DERIVATION_SEED_AR5A,
];
export const CALIBRATION_SEEDS_AR5A: readonly number[] = CALIBRATION_JOBS_AR5A.flatMap((job) => job.seeds);
export const SMOKE_SEEDS_AR5A: readonly number[] = [
  ...SMOKE_CALIBRATION_JOBS_AR5A.flatMap((job) => job.seeds),
  ...Array.from({ length: 1 + SMOKE_ROUNDS_AR5A }, (_, r) => smokeJobsForRoundAR5A(r).flatMap((job) => job.seeds)).flat(),
  SMOKE_ORDER_SEED_AR5A,
];
