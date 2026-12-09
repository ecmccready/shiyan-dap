/**
 * AR-6.1a Addendum 1 (redo on the current machine): fresh development AND evaluation seeds under ONE new prefix, 3220
 * (8-digit 3220xxxx numbers; never used by any milestone: not AR-6.1a's 3216-3219, AR-6.1's 3212-3215, AR-6's 3208-3211,
 * AR-5a's 3204-3207, AR-5's 3107-3109, nor 1406, 1506, 1853, 2207, 2311, 2419, 3213, 3218). Inside the block:
 *   evaluation  = ODD numbers from 32200001 (step 2), development = EVEN numbers from 32200000 (step 2, ends below 32202000),
 *   calibration = EVEN numbers from 32203000 (step 10), order + bootstrap = EVEN 32209990-32209998.
 * Parity keeps development and evaluation disjoint by construction. The 79 3220xxxx numbers that already occur in the
 * repository, its history or the working tree (float digits, timings) are listed as taken and skipped. Everything else
 * (task sizes, round counts, budgets, chooser, thresholds, rules) is the sealed suite-ar61a.ts / demo-ar61a.ts, unchanged.
 */
import { CALIBRATION_SPECS_AR5, type JobAR5, type JobSpecAR5 } from "./suite-ar5";
import { DEV_ROUNDS_AR61A, EVAL_ROUNDS_AR61A, TASK_SPECS_AR61A, type SuiteAR61A } from "./suite-ar61a";

export const SEED_PREFIX_AR61A_R1 = 3220;
export const EVAL_SEED_BASE_AR61A_R1 = 32200001;
export const DEV_SEED_BASE_AR61A_R1 = 32200000;
export const TASK_SEED_STEP_AR61A_R1 = 2;
export const CALIBRATION_SEED_BASE_AR61A_R1 = 32203000;
export const CALIBRATION_SEED_STEP_AR61A_R1 = 10;
export const ORDER_SEED_AR61A_R1 = 32209990;
export const BOOTSTRAP_SEEDS_AR61A_R1 = { overallVsMemoryOnly: 32209992, overallVsCurrent: 32209994, e2VsMemoryOnly: 32209996, e2VsCurrent: 32209998 } as const;

/** Numbers in the 3220 block that already occur in the repository, its history or the working tree before the addendum (skipped). */
export const TAKEN_NUMBERS_AR61A_R1: readonly number[] = [
  32200000, 32200002, 32200219, 32200704, 32200750, 32200902, 32201419, 32201525, 32201625, 32201634, 32201802, 32201897, 32201999,
  32202106, 32202148, 32202152, 32202251, 32202327, 32202631, 32202701, 32202730, 32202771, 32202855, 32202961, 32203000, 32203027,
  32203047, 32203085, 32203357, 32203413, 32203891, 32203933, 32204165, 32204300, 32204398, 32204519, 32204930, 32205000, 32205049,
  32205056, 32205071, 32205124, 32205232, 32205300, 32205365, 32205375, 32205970, 32205999, 32206205, 32206349, 32206526, 32206565,
  32206866, 32207186, 32207199, 32207571, 32207700, 32207713, 32207769, 32207800, 32207832, 32207849, 32208095, 32208374, 32208506,
  32208693, 32208769, 32208800, 32208840, 32209000, 32209249, 32209420, 32209615, 32209686, 32209734, 32209779, 32209795, 32209821,
  32209999,
];
const TAKEN = new Set(TAKEN_NUMBERS_AR61A_R1);
export function seedSequenceAR61A_R1(base: number, step: number, count: number): number[] {
  const out: number[] = [];
  for (let x = base; out.length < count; x += step) if (!TAKEN.has(x)) out.push(x);
  return out;
}

/** Same shape as the sealed suiteAR61A (two seeds per job per task-set index), on the 3220 sequences. */
export const RUN_SUITE_AR61A_R1: SuiteAR61A = {
  specs: TASK_SPECS_AR61A, devRounds: DEV_ROUNDS_AR61A, evalRounds: EVAL_ROUNDS_AR61A,
  dev: seedSequenceAR61A_R1(DEV_SEED_BASE_AR61A_R1, TASK_SEED_STEP_AR61A_R1, 2 * (DEV_ROUNDS_AR61A + 1) * TASK_SPECS_AR61A.length),
  eval: seedSequenceAR61A_R1(EVAL_SEED_BASE_AR61A_R1, TASK_SEED_STEP_AR61A_R1, 2 * (2 * EVAL_ROUNDS_AR61A + 1) * TASK_SPECS_AR61A.length),
};
function withSeeds(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  const seq = seedSequenceAR61A_R1(base, CALIBRATION_SEED_STEP_AR61A_R1, 2 * specs.length);
  return specs.map((spec, index) => ({ ...spec, index, seeds: [seq[2 * index]!, seq[2 * index + 1]!] as const }));
}
export const CALIBRATION_JOBS_AR61A_R1 = withSeeds(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR61A_R1);

export const EVAL_SEEDS_AR61A_R1: readonly number[] = RUN_SUITE_AR61A_R1.eval;
export const DEV_SEEDS_AR61A_R1: readonly number[] = RUN_SUITE_AR61A_R1.dev;
export const CALIBRATION_SEEDS_AR61A_R1: readonly number[] = CALIBRATION_JOBS_AR61A_R1.flatMap((j) => j.seeds);
export const OTHER_SEEDS_AR61A_R1: readonly number[] = [ORDER_SEED_AR61A_R1, ...Object.values(BOOTSTRAP_SEEDS_AR61A_R1)];
