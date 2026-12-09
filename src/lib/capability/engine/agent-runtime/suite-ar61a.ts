/**
 * AR-6.1 Amendment A (controlled depth-selection experiment): the declared suites and seeds. The EVALUATION and the
 * DEVELOPMENT task sets are the AR-6.1 unseen distribution (the same 13 sizes of the six AR-5 families, TEST_SPECS_AR61)
 * on FRESH input seeds: development seeds (3217 block) and evaluation seeds (3216 block) are disjoint, and both are
 * disjoint from every earlier seed (AR-6.1's 3212-3215, AR-6's 3208-3211, AR-5a's 3204-3207, AR-5's 3107-3109). The
 * CALIBRATION suite is the AR-5 calibration suite on fresh 3218 seeds; the SMOKE suites are the AR-5 smoke sizes on 3219
 * seeds (the disclosed pre-seal smoke only). Order and bootstrap seeds are in the 3219 9xxx range. 274 numbers in these
 * blocks already occur in the repository or its history (float digits, timings); the seed rule skips every one of them.
 */
import { CALIBRATION_SPECS_AR5, SMOKE_CALIBRATION_SPECS_AR5, SMOKE_TEST_SPECS_AR5, type JobAR5, type JobSpecAR5 } from "./suite-ar5";
import { TEST_SPECS_AR61 } from "./suite-ar61";

/** Evaluation and development use the AR-6.1 sizes (same families and size ranges), fresh inputs. */
export const TASK_SPECS_AR61A: readonly JobSpecAR5[] = TEST_SPECS_AR61;

export const EVAL_SEED_BASE_AR61A = 32160003;
export const DEV_SEED_BASE_AR61A = 32170003;
export const TASK_SEED_STEP_AR61A = 2;
export const CALIBRATION_SEED_BASE_AR61A = 32180007;
export const SMOKE_SEED_BASE_AR61A = 32190001;
export const SEED_STEP_AR61A = 10;
export const ORDER_SEED_AR61A = 32199903;
export const SMOKE_ORDER_SEED_AR61A = 32199907;
export const BOOTSTRAP_SEEDS_AR61A = { overallVsMemoryOnly: 32199911, overallVsCurrent: 32199913, e2VsMemoryOnly: 32199917, e2VsCurrent: 32199921 } as const;
export const BOOTSTRAP_RESAMPLES_AR61A = 10000;

/** Declared wall-clock budget (seconds) for P0 + P1 + P2 used to derive the evaluation round count (brief: ~60 min cap). */
export const WALL_BUDGET_SECONDS_AR61A = 3000;
/** Development rounds in P1 (a priori: 2 x the 12 exploration visits per cell needed by N_EXPLORE = 4 at three depths). */
export const DEV_ROUNDS_AR61A = 24;
/** Evaluation rounds per segment (E1 in P1, E2 in P2), DERIVED by deriveAR61A; the seal refuses to run if they differ. */
export const EVAL_ROUNDS_AR61A = 88;
export const WARMUP_ROUNDS_AR61A = 1;

export const CALIBRATION_TRIALS_AR61A = 2;
export const CALIBRATION_WARMUPS_AR61A = 1;
export const SMOKE_DEV_ROUNDS_AR61A = 16;
export const SMOKE_EVAL_ROUNDS_AR61A = 3;
export const SMOKE_CALIBRATION_TRIALS_AR61A = 2;

/** Numbers in the 3216-3219 blocks that already occur in the repository or its history before AR-6.1a (skipped). */
export const TAKEN_NUMBERS_AR61A: readonly number[] = [
  32160122, 32160765, 32160899, 32161020, 32161048, 32161100, 32161108, 32161199, 32161238, 32161349, 32161375, 32161487, 32161637,
  32161866, 32161970, 32162000, 32162033, 32162125, 32162175, 32162247, 32162500, 32162767, 32162999, 32163220, 32163254, 32163623,
  32163644, 32163718, 32164000, 32164143, 32164200, 32164284, 32164382, 32164411, 32164416, 32164563, 32164699, 32164703, 32164930,
  32165000, 32165112, 32165222, 32165351, 32165653, 32165708, 32165823, 32165887, 32165914, 32166000, 32166039, 32166348, 32166409,
  32166873, 32167052, 32167253, 32167375, 32167680, 32167868, 32168285, 32168835, 32168951, 32169022, 32169366, 32169482, 32169712,
  32169999, 32170031, 32170061, 32170221, 32170556, 32170700, 32170799, 32171358, 32171577, 32171592, 32171835, 32171936, 32172000,
  32172024, 32172029, 32172288, 32172471, 32172503, 32172511, 32172544, 32172625, 32172800, 32172875, 32172892, 32173056, 32173217,
  32173345, 32173863, 32173918, 32173929, 32173937, 32174008, 32174068, 32174375, 32174384, 32174419, 32174475, 32174916, 32174999,
  32175000, 32175159, 32175231, 32175422, 32175578, 32175718, 32175742, 32176080, 32176241, 32176303, 32176467, 32176581, 32176693,
  32176754, 32176875, 32176878, 32177030, 32177069, 32177315, 32177688, 32177699, 32177812, 32177999, 32178000, 32178043, 32178068,
  32178105, 32178291, 32178585, 32178626, 32178956, 32179033, 32179395, 32179459, 32179483, 32179901, 32179999, 32180000, 32180352,
  32180400, 32180442, 32180751, 32180800, 32180824, 32180899, 32181290, 32181446, 32181564, 32181791, 32181855, 32181900, 32181999,
  32182000, 32182199, 32182329, 32182407, 32182480, 32182481, 32182516, 32182776, 32182804, 32182818, 32182916, 32183000, 32183351,
  32183535, 32183634, 32183773, 32183820, 32183864, 32183907, 32184041, 32184100, 32184108, 32184443, 32184839, 32184862, 32184913,
  32184999, 32185460, 32185556, 32186250, 32186375, 32186555, 32186987, 32186990, 32187000, 32187100, 32187169, 32187428, 32187452,
  32187499, 32187543, 32187602, 32187628, 32188007, 32188074, 32188188, 32188538, 32188672, 32188957, 32189208, 32189406, 32189419,
  32189775, 32189890, 32189941, 32189999, 32190000, 32190144, 32190300, 32190375, 32190961, 32191000, 32191043, 32191075, 32191157,
  32191282, 32191487, 32191738, 32192000, 32192026, 32192512, 32192768, 32192779, 32193093, 32193100, 32193259, 32193280, 32193341,
  32193375, 32193405, 32193408, 32193414, 32193475, 32193499, 32193799, 32193800, 32193919, 32194021, 32194329, 32194468, 32194502,
  32195000, 32195137, 32195838, 32195852, 32195999, 32196000, 32196040, 32196099, 32196200, 32196249, 32196465, 32196700, 32196797,
  32196999, 32197252, 32197375, 32197847, 32197999, 32198026, 32198043, 32198092, 32198234, 32198400, 32198517, 32198672, 32199487,
  32199999,
];
const TAKEN = new Set(TAKEN_NUMBERS_AR61A);

export function seedSequenceAR61A(base: number, step: number, count: number): number[] {
  const out: number[] = [];
  for (let x = base; out.length < count; x += step) if (!TAKEN.has(x)) out.push(x);
  return out;
}

function jobsFor(g: number, specs: readonly JobSpecAR5[], sequence: readonly number[]): JobAR5[] {
  return specs.map((spec, index) => {
    const k = 2 * (g * specs.length + index);
    if (k + 1 >= sequence.length) throw new Error("seed sequence exhausted");
    return { ...spec, index, seeds: [sequence[k]!, sequence[k + 1]!] as const };
  });
}

/** Task-set index plan. Development: d = 0 (P1 warmup), 1..D (dev rounds). Evaluation: e = 0..R-1 (E1), R (P2 warmup), R+1..2R (E2). */
export type SegmentAR61A = "dev" | "eval";
export type SuiteAR61A = { readonly specs: readonly JobSpecAR5[]; readonly devRounds: number; readonly evalRounds: number; readonly dev: readonly number[]; readonly eval: readonly number[] };
export function suiteAR61A(specs: readonly JobSpecAR5[], devBase: number, evalBase: number, step: number, devRounds: number, evalRounds: number): SuiteAR61A {
  return { specs, devRounds, evalRounds, dev: seedSequenceAR61A(devBase, step, 2 * (devRounds + 1) * specs.length), eval: seedSequenceAR61A(evalBase, step, 2 * (2 * evalRounds + 1) * specs.length) };
}
export const jobsForAR61A = (s: SuiteAR61A, segment: SegmentAR61A, index: number) => jobsFor(index, s.specs, segment === "dev" ? s.dev : s.eval);

export const RUN_SUITE_AR61A = suiteAR61A(TASK_SPECS_AR61A, DEV_SEED_BASE_AR61A, EVAL_SEED_BASE_AR61A, TASK_SEED_STEP_AR61A, DEV_ROUNDS_AR61A, EVAL_ROUNDS_AR61A);

function withSeeds(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  const seq = seedSequenceAR61A(base, SEED_STEP_AR61A, 2 * specs.length);
  return specs.map((spec, index) => ({ ...spec, index, seeds: [seq[2 * index]!, seq[2 * index + 1]!] as const }));
}
export const CALIBRATION_JOBS_AR61A = withSeeds(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR61A);
export const SMOKE_CALIBRATION_JOBS_AR61A = withSeeds(SMOKE_CALIBRATION_SPECS_AR5, SMOKE_SEED_BASE_AR61A);
const SMOKE_TASK_BASE = SMOKE_SEED_BASE_AR61A + SEED_STEP_AR61A * 2 * SMOKE_CALIBRATION_SPECS_AR5.length;
/** Smoke: development and evaluation sequences interleave inside the 3219 smoke block (offset 5 apart). */
export const SMOKE_SUITE_AR61A = suiteAR61A(SMOKE_TEST_SPECS_AR5, SMOKE_TASK_BASE, SMOKE_TASK_BASE + 5, SEED_STEP_AR61A, SMOKE_DEV_ROUNDS_AR61A, SMOKE_EVAL_ROUNDS_AR61A);

export const EVAL_SEEDS_AR61A: readonly number[] = RUN_SUITE_AR61A.eval;
export const DEV_SEEDS_AR61A: readonly number[] = RUN_SUITE_AR61A.dev;
export const CALIBRATION_SEEDS_AR61A: readonly number[] = CALIBRATION_JOBS_AR61A.flatMap((j) => j.seeds);
export const SMOKE_SEEDS_AR61A: readonly number[] = [...SMOKE_CALIBRATION_JOBS_AR61A.flatMap((j) => j.seeds), ...SMOKE_SUITE_AR61A.dev, ...SMOKE_SUITE_AR61A.eval, SMOKE_ORDER_SEED_AR61A];
export const OTHER_SEEDS_AR61A: readonly number[] = [ORDER_SEED_AR61A, ...Object.values(BOOTSTRAP_SEEDS_AR61A)];
