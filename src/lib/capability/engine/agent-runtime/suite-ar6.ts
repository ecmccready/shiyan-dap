/**
 * AR-6 (Recursive Autonomous Platform): the declared suites and seeds. The TEST suite is the AR-5 test suite (the same 13
 * workloads at the same sizes, the suite AR-5a ran), run in TWO independent OS processes P1 and P2, each with one warmup
 * round and ROUNDS_PER_PROCESS_AR6 measured rounds, with FRESH input seeds for every job in every round of both processes
 * (global round index g = 0..2 x (1 + R) - 1; g = 0 is P1's warmup, g = 1 + R is P2's warmup). The CALIBRATION suite is the
 * AR-5 calibration suite (18 sizes, AR-5 protocol) on fresh calibration seeds, run three times with the same seeds: once in
 * P0 for the integrated system and once inside each of P1 and P2 for the non-recursive adaptive baseline. The SMOKE suites
 * are the AR-5 smoke sizes on fresh smoke seeds, used only for the disclosed pre-seal smoke test.
 * Prefixes 3208 (test), 3209 (calibration), 3210 (smoke), 3211 (order, bootstrap and derivation seeds). These four blocks
 * contain 16 numbers that occur elsewhere (mostly integer nanosecond timings in the AR-5a fixture). The seed formulas avoid
 * all 16, which the check verifies against the base tree and the full history.
 */
import { CALIBRATION_SPECS_AR5, SMOKE_CALIBRATION_SPECS_AR5, SMOKE_TEST_SPECS_AR5, TEST_SPECS_AR5, type JobAR5, type JobSpecAR5 } from "./suite-ar5";

export const TEST_SEED_BASE_AR6 = 32080002;
export const TEST_SEED_STEP_AR6 = 4;
export const CALIBRATION_SEED_BASE_AR6 = 32090007;
export const SMOKE_SEED_BASE_AR6 = 32100001;
export const SEED_STEP_AR6 = 10;
/** Seeded trial order inside every round, the two verdict bootstraps, and the derivation bootstrap on the AR-5a rounds. */
export const ORDER_SEED_AR6 = 32110903;
export const BOOTSTRAP_SEED_TOTAL_AR6 = 32110907;
export const DERIVATION_SEED_AR6 = 32110911;
export const BOOTSTRAP_SEED_P2_AR6 = 32110917;
export const SMOKE_ORDER_SEED_AR6 = 32100903;
export const BOOTSTRAP_RESAMPLES_AR6 = 10000;

/** f in R_total = ceil(f x C / s_lo) (declared; the AR-5a factor, unchanged). */
export const REPAYMENT_FACTOR_AR6 = 2;
/** Declared wall-clock budget for P0 + P1 + P2 (seconds), used as the cap on the round count. */
export const WALL_BUDGET_SECONDS_AR6 = 1800;
/** Measured rounds per process, DERIVED from the AR-5a fixture by deriveRoundsAR6. The seal refuses to run if they differ. */
export const ROUNDS_PER_PROCESS_AR6 = 47;
export const WARMUP_ROUNDS_AR6 = 1;
export const PROCESSES_AR6 = 2;

/** Calibration protocol: the AR-5 one (per (job, allocation) 1 warmup + 2 measured trials, seeded interleaved order). */
export const CALIBRATION_TRIALS_AR6 = 2;
export const CALIBRATION_WARMUPS_AR6 = 1;
export const SMOKE_ROUNDS_PER_PROCESS_AR6 = 3;
export const SMOKE_CALIBRATION_TRIALS_AR6 = 2;

/** Global round index of (process p in {1, 2}, round index r inside the process, r = 0 its warmup). */
export function globalRoundAR6(process: 1 | 2, r: number, roundsPerProcess: number = ROUNDS_PER_PROCESS_AR6): number {
  return (process - 1) * (WARMUP_ROUNDS_AR6 + roundsPerProcess) + r;
}

/** The test jobs of global round g: the AR-5 test workloads, each with two fresh seeds base + step x 2(13 g + j) and base + step x (2(13 g + j) + 1). */
export function testJobsForGlobalRoundAR6(g: number, specs: readonly JobSpecAR5[] = TEST_SPECS_AR5, base = TEST_SEED_BASE_AR6, step = TEST_SEED_STEP_AR6): JobAR5[] {
  return specs.map((spec, index) => {
    const k = 2 * (g * specs.length + index);
    return { ...spec, index, seeds: [base + step * k, base + step * (k + 1)] as const };
  });
}
function withSeedsAR6(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  return specs.map((spec, index) => ({ ...spec, index, seeds: [base + SEED_STEP_AR6 * (2 * index), base + SEED_STEP_AR6 * (2 * index + 1)] as const }));
}
export const CALIBRATION_JOBS_AR6 = withSeedsAR6(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR6);
export const SMOKE_CALIBRATION_JOBS_AR6 = withSeedsAR6(SMOKE_CALIBRATION_SPECS_AR5, SMOKE_SEED_BASE_AR6);
const SMOKE_TEST_BASE_AR6 = SMOKE_SEED_BASE_AR6 + SEED_STEP_AR6 * 2 * SMOKE_CALIBRATION_SPECS_AR5.length;
export const smokeJobsForGlobalRoundAR6 = (g: number) => testJobsForGlobalRoundAR6(g, SMOKE_TEST_SPECS_AR5, SMOKE_TEST_BASE_AR6, SEED_STEP_AR6);

const GLOBAL_ROUNDS_AR6 = PROCESSES_AR6 * (WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6);
const SMOKE_GLOBAL_ROUNDS_AR6 = PROCESSES_AR6 * (WARMUP_ROUNDS_AR6 + SMOKE_ROUNDS_PER_PROCESS_AR6);
export const TEST_SEEDS_AR6: readonly number[] = [
  ...Array.from({ length: GLOBAL_ROUNDS_AR6 }, (_, g) => testJobsForGlobalRoundAR6(g).flatMap((job) => job.seeds)).flat(),
  ORDER_SEED_AR6, BOOTSTRAP_SEED_TOTAL_AR6, DERIVATION_SEED_AR6, BOOTSTRAP_SEED_P2_AR6,
];
export const CALIBRATION_SEEDS_AR6: readonly number[] = CALIBRATION_JOBS_AR6.flatMap((job) => job.seeds);
export const SMOKE_SEEDS_AR6: readonly number[] = [
  ...SMOKE_CALIBRATION_JOBS_AR6.flatMap((job) => job.seeds),
  ...Array.from({ length: SMOKE_GLOBAL_ROUNDS_AR6 }, (_, g) => smokeJobsForGlobalRoundAR6(g).flatMap((job) => job.seeds)).flat(),
  SMOKE_ORDER_SEED_AR6,
];
/** Numbers in the 3208-3211 blocks that already occur in the repository or its history (found before the seal; avoided by the formulas). */
export const TAKEN_NUMBERS_AR6: readonly number[] = [32080375, 32085595, 32086125, 32093133, 32094958, 32095056, 32095642, 32099398, 32100005, 32100538, 32100630, 32102152, 32104440, 32110466, 32110734, 32113427];
