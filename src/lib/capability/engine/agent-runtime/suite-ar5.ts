/**
 * AR-5 — Real Resource Dispatch: the declared job suites. The TEST suite is fixed here, before any timing on it; the
 * CALIBRATION suite (different sizes, different seeds) is the only data the selection policy learns from; the SMOKE suites
 * (different sizes and seeds again) are used only for the disclosed pre-seal smoke test. Seeds are fresh: the prefixes
 * 3107 (test), 3108 (calibration), and 3109 (smoke) occur nowhere in the repository or its history before AR-5.
 */
import type { JobParamsAR5 } from "./kernels-ar5";

export type JobSpecAR5 = { readonly id: string; readonly params: JobParamsAR5; readonly regime: string };
export type JobAR5 = JobSpecAR5 & { readonly index: number; readonly seeds: readonly [number, number] };

export const SEED_STEP_AR5 = 10;
export const TEST_SEED_BASE_AR5 = 31070003;
export const CALIBRATION_SEED_BASE_AR5 = 31080007;
export const SMOKE_SEED_BASE_AR5 = 31090001;
/** Seeded arm order inside every round (Fisher-Yates on splitmix32) and the paired bootstrap; both in the test prefix. */
export const ORDER_SEED_AR5 = 31070903;
export const BOOTSTRAP_SEED_AR5 = 31070907;
export const BOOTSTRAP_RESAMPLES_AR5 = 10000;
/** Measured rounds per job per arm, after one warmup round (excluded from every total and disclosed). */
export const ROUNDS_AR5 = 10;
export const WARMUP_ROUNDS_AR5 = 1;

/** The AR-5 test suite: 13 real jobs spanning tiny (worker spawn dominates), large (parallelism can pay), inherently sequential, and memory-heavy cases. */
export const TEST_SPECS_AR5: readonly JobSpecAR5[] = [
  { id: "t-matmul-48", params: { kind: "matmul", n: 48 }, regime: "tiny" },
  { id: "t-matmul-200", params: { kind: "matmul", n: 200 }, regime: "medium" },
  { id: "t-matmul-520", params: { kind: "matmul", n: 520 }, regime: "large, parallel" },
  { id: "t-chain-8x300", params: { kind: "chain", chains: 8, length: 300 }, regime: "tiny" },
  { id: "t-chain-96x3000", params: { kind: "chain", chains: 96, length: 3000 }, regime: "large, parallel" },
  { id: "t-chain-1x250000", params: { kind: "chain", chains: 1, length: 250000 }, regime: "large, inherently sequential" },
  { id: "t-sort-6000", params: { kind: "sort", n: 6000 }, regime: "tiny" },
  { id: "t-sort-12m", params: { kind: "sort", n: 12000000 }, regime: "large, memory-heavy (48 MB input, merge buffer)" },
  { id: "t-sieve-150k", params: { kind: "sieve", n: 150000 }, regime: "tiny" },
  { id: "t-sieve-50m", params: { kind: "sieve", n: 50000000 }, regime: "large, parallel, memory-heavy segments" },
  { id: "t-cell-3000", params: { kind: "cell", vectors: 3000 }, regime: "tiny (V0 tetrahedral cell kernel)" },
  { id: "t-cell-1500k", params: { kind: "cell", vectors: 1500000 }, regime: "large, parallel (V0 tetrahedral cell kernel)" },
  { id: "t-gather-128mb", params: { kind: "gather", log2Words: 25, accesses: 12000000 }, regime: "memory-heavy, latency-bound (128 MB table)" },
];

/** Calibration suite: three sizes per kind, all different from the test sizes; the policy constants are fitted to these only. */
export const CALIBRATION_SPECS_AR5: readonly JobSpecAR5[] = [
  { id: "c-matmul-32", params: { kind: "matmul", n: 32 }, regime: "calibration" },
  { id: "c-matmul-96", params: { kind: "matmul", n: 96 }, regime: "calibration" },
  { id: "c-matmul-192", params: { kind: "matmul", n: 192 }, regime: "calibration" },
  { id: "c-chain-4x400", params: { kind: "chain", chains: 4, length: 400 }, regime: "calibration" },
  { id: "c-chain-24x1200", params: { kind: "chain", chains: 24, length: 1200 }, regime: "calibration" },
  { id: "c-chain-1x30000", params: { kind: "chain", chains: 1, length: 30000 }, regime: "calibration" },
  { id: "c-sort-4000", params: { kind: "sort", n: 4000 }, regime: "calibration" },
  { id: "c-sort-200k", params: { kind: "sort", n: 200000 }, regime: "calibration" },
  { id: "c-sort-1500k", params: { kind: "sort", n: 1500000 }, regime: "calibration" },
  { id: "c-sieve-100k", params: { kind: "sieve", n: 100000 }, regime: "calibration" },
  { id: "c-sieve-2m", params: { kind: "sieve", n: 2000000 }, regime: "calibration" },
  { id: "c-sieve-8m", params: { kind: "sieve", n: 8000000 }, regime: "calibration" },
  { id: "c-cell-2000", params: { kind: "cell", vectors: 2000 }, regime: "calibration" },
  { id: "c-cell-60k", params: { kind: "cell", vectors: 60000 }, regime: "calibration" },
  { id: "c-cell-300k", params: { kind: "cell", vectors: 300000 }, regime: "calibration" },
  { id: "c-gather-4mb", params: { kind: "gather", log2Words: 20, accesses: 500000 }, regime: "calibration" },
  { id: "c-gather-32mb", params: { kind: "gather", log2Words: 23, accesses: 2000000 }, regime: "calibration" },
  { id: "c-gather-64mb", params: { kind: "gather", log2Words: 24, accesses: 3000000 }, regime: "calibration" },
];
/** Calibration protocol: per (job, allocation) one warmup + this many measured trials, seeded interleaved order. */
export const CALIBRATION_TRIALS_AR5 = 2;
export const CALIBRATION_WARMUPS_AR5 = 1;

/** Smoke suites (pre-seal smoke test only; disclosed): different sizes and seeds from both the test and calibration suites. */
export const SMOKE_CALIBRATION_SPECS_AR5: readonly JobSpecAR5[] = [
  { id: "s-c-matmul-40", params: { kind: "matmul", n: 40 }, regime: "smoke calibration" },
  { id: "s-c-matmul-120", params: { kind: "matmul", n: 120 }, regime: "smoke calibration" },
  { id: "s-c-chain-6x300", params: { kind: "chain", chains: 6, length: 300 }, regime: "smoke calibration" },
  { id: "s-c-chain-1x20000", params: { kind: "chain", chains: 1, length: 20000 }, regime: "smoke calibration" },
  { id: "s-c-sort-5000", params: { kind: "sort", n: 5000 }, regime: "smoke calibration" },
  { id: "s-c-sort-800k", params: { kind: "sort", n: 800000 }, regime: "smoke calibration" },
  { id: "s-c-sieve-90k", params: { kind: "sieve", n: 90000 }, regime: "smoke calibration" },
  { id: "s-c-sieve-4m", params: { kind: "sieve", n: 4000000 }, regime: "smoke calibration" },
  { id: "s-c-cell-1500", params: { kind: "cell", vectors: 1500 }, regime: "smoke calibration" },
  { id: "s-c-cell-150k", params: { kind: "cell", vectors: 150000 }, regime: "smoke calibration" },
  { id: "s-c-gather-2mb", params: { kind: "gather", log2Words: 19, accesses: 300000 }, regime: "smoke calibration" },
  { id: "s-c-gather-16mb", params: { kind: "gather", log2Words: 22, accesses: 1500000 }, regime: "smoke calibration" },
];
export const SMOKE_TEST_SPECS_AR5: readonly JobSpecAR5[] = [
  { id: "s-matmul-56", params: { kind: "matmul", n: 56 }, regime: "smoke" },
  { id: "s-matmul-360", params: { kind: "matmul", n: 360 }, regime: "smoke" },
  { id: "s-chain-64x1500", params: { kind: "chain", chains: 64, length: 1500 }, regime: "smoke" },
  { id: "s-chain-1x100000", params: { kind: "chain", chains: 1, length: 100000 }, regime: "smoke" },
  { id: "s-sort-7000", params: { kind: "sort", n: 7000 }, regime: "smoke" },
  { id: "s-sort-5m", params: { kind: "sort", n: 5000000 }, regime: "smoke" },
  { id: "s-sieve-20m", params: { kind: "sieve", n: 20000000 }, regime: "smoke" },
  { id: "s-cell-600k", params: { kind: "cell", vectors: 600000 }, regime: "smoke" },
  { id: "s-gather-64mb", params: { kind: "gather", log2Words: 24, accesses: 5000000 }, regime: "smoke" },
];
export const SMOKE_ROUNDS_AR5 = 3;
export const SMOKE_CALIBRATION_TRIALS_AR5 = 2;

/** Two seeds per job, consecutive in the suite's arithmetic sequence (base + 10 k). */
export function withSeeds(specs: readonly JobSpecAR5[], base: number): JobAR5[] {
  return specs.map((spec, index) => ({ ...spec, index, seeds: [base + SEED_STEP_AR5 * (2 * index), base + SEED_STEP_AR5 * (2 * index + 1)] as const }));
}
export const TEST_JOBS_AR5 = withSeeds(TEST_SPECS_AR5, TEST_SEED_BASE_AR5);
export const CALIBRATION_JOBS_AR5 = withSeeds(CALIBRATION_SPECS_AR5, CALIBRATION_SEED_BASE_AR5);
export const SMOKE_CALIBRATION_JOBS_AR5 = withSeeds(SMOKE_CALIBRATION_SPECS_AR5, SMOKE_SEED_BASE_AR5);
export const SMOKE_TEST_JOBS_AR5 = withSeeds(SMOKE_TEST_SPECS_AR5, SMOKE_SEED_BASE_AR5 + SEED_STEP_AR5 * 2 * SMOKE_CALIBRATION_SPECS_AR5.length);

export const TEST_SEEDS_AR5: readonly number[] = [...TEST_JOBS_AR5.flatMap((job) => job.seeds), ORDER_SEED_AR5, BOOTSTRAP_SEED_AR5];
export const CALIBRATION_SEEDS_AR5: readonly number[] = CALIBRATION_JOBS_AR5.flatMap((job) => job.seeds);
export const SMOKE_SEEDS_AR5: readonly number[] = [...SMOKE_CALIBRATION_JOBS_AR5, ...SMOKE_TEST_JOBS_AR5].flatMap((job) => job.seeds);
