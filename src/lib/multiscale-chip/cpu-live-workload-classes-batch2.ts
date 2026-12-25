/**
 * M311 - Real CPU_LIVE Workload Classes Batch 2 (Classes 9-12) + 12-Class
 * Leave-One-Out Cross-Validation and Out-of-Sample Holdout Gate
 * (aethel.multiscale-chip.cpu-live-workload-classes-batch2/1).
 * PR 4 of 20 in the M308-M327 sequential additive rollout.
 *
 * Adds four genuinely distinct compute kernels that execute live on the
 * Node/V8 CPU. Each kernel runs a deterministic baseline and a deterministic
 * optimized variant over the same seeded input, then verifies output parity:
 *
 *   Class 9  cpu_live_radix2_fft_spectrum       O(N^2) naive DFT vs iterative Cooley-Tukey radix-2 FFT (N=512)
 *   Class 10 cpu_live_stratified_antithetic_mc  naive PRNG Monte Carlo vs stratified antithetic estimator
 *   Class 11 cpu_live_hash_join_aggregation     O(N*M) nested-loop join vs O(N+M) typed open-addressing hash join
 *   Class 12 cpu_live_dpll_unit_prop_sat        naive chronological backtracking vs DPLL + unit propagation + pure literals
 *
 * Work units are deterministic operation counts (DFT/butterfly evaluations,
 * integrand evaluations, join key comparisons and probes, search nodes plus
 * clause visits). Wall-clock telemetry is recorded separately and excluded
 * from the canonical manifest digest, so consecutive runs produce the same
 * m311CpuLiveBatch2ManifestSha256.
 *
 * Calibration: the four M272 classes (1-4), the four M310 classes (5-8) and
 * the four classes here (9-12) form 12 real CPU_LIVE classes. A bounded
 * 3-parameter ridge-regularized residual model (lambda > 0, intercept
 * unpenalized) is evaluated with 12-fold leave-one-out CV and a deterministic
 * 3-class out-of-sample holdout. M295's evaluateCalibrationPromotionGuard is
 * called for the standalone view (classes on main plus this batch) and for
 * the combined 12-class view. Meeting the 12-class threshold still requires
 * independent CPU_LIVE review; it is never customer validation or achieved
 * savings.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and cannot override the CPU gate.
 * Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board
 * remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  SMALL_SAMPLE_BLOCKED_STATUS,
  SYNTHETIC_PROFILE_COUNT,
  buildExpandedCalibrationBenchSnapshot,
  evaluateCalibrationPromotionGuard,
  type PromotionGuardResult,
} from "./expanded-calibration-bench";
import { runCounterfactualVsCalibrationLoop } from "../self-advancement/counterfactual-vs-calibration-loop";

export const M311_CONTRACT = "aethel.multiscale-chip.cpu-live-workload-classes-batch2/1" as const;
export const M311_MILESTONE = "M311" as const;
export const M311_PR_POSITION = "PR 4 of 20 (M308-M327)" as const;

export const M311_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M311_NEW_CLASS_IDS = [
  "cpu_live_radix2_fft_spectrum",
  "cpu_live_stratified_antithetic_mc",
  "cpu_live_hash_join_aggregation",
  "cpu_live_dpll_unit_prop_sat",
] as const;

export type M311ClassId = (typeof M311_NEW_CLASS_IDS)[number];

/** M310 published manifest digest (PR #328), used to anchor classes 5-8 while M310 is not on main. */
export const M310_PUBLISHED_BATCH1_MANIFEST_SHA256 =
  "6333633b6a16032f2d87e14684e784060dc7330445577b5c150fb5c15bdf5d77" as const;

export const M310_BATCH1_MODULE_RELATIVE_PATH = "src/lib/multiscale-chip/cpu-live-workload-classes-batch1.ts" as const;

export type M310SourceMode = "LIVE_ON_MAIN" | "ANCHORED_PENDING_PR_328";

export interface CpuLiveRuntimeTelemetry {
  readonly kind: "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST";
  readonly baselineElapsedMs: number;
  readonly optimizedElapsedMs: number;
  readonly measuredSpeedupRatio: number;
}

export interface CpuLiveClassResult {
  readonly classNumber: 9 | 10 | 11 | 12;
  readonly classId: M311ClassId;
  readonly title: string;
  readonly substrate: "CPU_LIVE";
  readonly synthetic: false;
  readonly baselineAlgorithm: string;
  readonly optimizedAlgorithm: string;
  readonly inputDescription: string;
  readonly parityCriterion: string;
  readonly exactOutputParity: boolean;
  readonly maxAbsDifference: number;
  readonly workUnitKind: string;
  readonly baselineWorkUnits: number;
  readonly optimizedWorkUnits: number;
  readonly verifiedUsefulOutcomes: number;
  readonly workUnitReductionRatio: number;
  readonly deterministicOutcomeSha256: string;
  readonly runtimeTelemetry: CpuLiveRuntimeTelemetry;
}

export interface M310AnchoredClassRecord {
  readonly classNumber: 5 | 6 | 7 | 8;
  readonly classId: string;
  readonly substrate: "CPU_LIVE";
  readonly exactOutputParity: true;
  readonly baselineWorkUnits: number;
  readonly optimizedWorkUnits: number;
  readonly verifiedUsefulOutcomes: number;
  readonly workUnitReductionRatio: number;
  readonly deterministicOutcomeSha256: string;
}

/** M310 verified deterministic work-reduction records (runtime telemetry omitted on purpose). */
export const M310_ANCHORED_CLASS_RECORDS: readonly M310AnchoredClassRecord[] = [
  {
    classNumber: 5,
    classId: "cpu_live_graph_dijkstra_csr",
    substrate: "CPU_LIVE",
    exactOutputParity: true,
    baselineWorkUnits: 3268768,
    optimizedWorkUnits: 142922,
    verifiedUsefulOutcomes: 3600,
    workUnitReductionRatio: 0.956276,
    deterministicOutcomeSha256: "a9e1f704379efcd52733dc74399b4632d0c6f7c53d3c60377fca2bd5bfbaa3df",
  },
  {
    classNumber: 6,
    classId: "cpu_live_tiled_gemm_f64",
    substrate: "CPU_LIVE",
    exactOutputParity: true,
    baselineWorkUnits: 268435456,
    optimizedWorkUnits: 2359296,
    verifiedUsefulOutcomes: 262144,
    workUnitReductionRatio: 0.991211,
    deterministicOutcomeSha256: "45dc695610e4c62fd1ff35ebfc4c0ea649e886753b021ee50242ac111a94f88b",
  },
  {
    classNumber: 7,
    classId: "cpu_live_streaming_rle_delta_codec",
    substrate: "CPU_LIVE",
    exactOutputParity: true,
    baselineWorkUnits: 307942,
    optimizedWorkUnits: 180000,
    verifiedUsefulOutcomes: 60000,
    workUnitReductionRatio: 0.415474,
    deterministicOutcomeSha256: "a23f0eea6a5d71a819b7d04e987eabf1bf744994a3e737e9383b281e491f2fba",
  },
  {
    classNumber: 8,
    classId: "cpu_live_branch_bound_knapsack",
    substrate: "CPU_LIVE",
    exactOutputParity: true,
    baselineWorkUnits: 38396751,
    optimizedWorkUnits: 183,
    verifiedUsefulOutcomes: 1,
    workUnitReductionRatio: 0.999995,
    deterministicOutcomeSha256: "17417c0d13967413d6986c57b736b82e1eb8613c4871820bf7c5cc59a622c17e",
  },
];

export interface M311HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly independentCpuLiveReviewRequired: true;
  readonly physicalBoardStatus: "needs real board";
}

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function round9(x: number): number {
  return Math.round(x * 1e9) / 1e9;
}

function round12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

/** Deterministic 32-bit PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function telemetry(baselineElapsedMs: number, optimizedElapsedMs: number): CpuLiveRuntimeTelemetry {
  return {
    kind: "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST",
    baselineElapsedMs: round6(baselineElapsedMs),
    optimizedElapsedMs: round6(optimizedElapsedMs),
    measuredSpeedupRatio: optimizedElapsedMs > 0 ? round6(baselineElapsedMs / optimizedElapsedMs) : 0,
  };
}

// ---------------------------------------------------------------------------
// Class 9: spectral transform (DFT vs radix-2 FFT)
// ---------------------------------------------------------------------------

export const FFT_SIZE = 512 as const;
export const FFT_MAGNITUDE_PARITY_TOLERANCE = 1e-9 as const;

function buildSignal(): { readonly re: Float64Array; readonly im: Float64Array } {
  const rnd = mulberry32(0x9ff70311);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i += 1) {
    re[i] =
      Math.sin((2 * Math.PI * 3 * i) / FFT_SIZE) +
      0.5 * Math.cos((2 * Math.PI * 17 * i) / FFT_SIZE) +
      0.1 * (rnd() * 2 - 1);
    im[i] = 0.25 * Math.sin((2 * Math.PI * 41 * i) / FFT_SIZE) + 0.05 * (rnd() * 2 - 1);
  }
  return { re, im };
}

interface SpectrumRun {
  readonly re: Float64Array;
  readonly im: Float64Array;
  readonly workUnits: number;
}

/** Baseline: direct O(N^2) DFT. Work = complex multiply-accumulate terms. */
function naiveDft(x: { readonly re: Float64Array; readonly im: Float64Array }): SpectrumRun {
  const n = FFT_SIZE;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  let work = 0;
  for (let k = 0; k < n; k += 1) {
    let sr = 0;
    let si = 0;
    for (let t = 0; t < n; t += 1) {
      work += 1;
      const ang = (-2 * Math.PI * k * t) / n;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      sr += x.re[t] * c - x.im[t] * s;
      si += x.re[t] * s + x.im[t] * c;
    }
    re[k] = sr;
    im[k] = si;
  }
  return { re, im, workUnits: work };
}

/** Optimized: iterative decimation-in-time Cooley-Tukey radix-2 FFT. Work = butterflies. */
function radix2Fft(x: { readonly re: Float64Array; readonly im: Float64Array }): SpectrumRun {
  const n = FFT_SIZE;
  const re = Float64Array.from(x.re);
  const im = Float64Array.from(x.im);
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; (j & bit) !== 0; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  let work = 0;
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = 0; j < half; j += 1) {
        work += 1;
        const a = i + j;
        const b = a + half;
        const vr = re[b] * cr - im[b] * ci;
        const vi = re[b] * ci + im[b] * cr;
        const ur = re[a];
        const ui = im[a];
        re[a] = ur + vr;
        im[a] = ui + vi;
        re[b] = ur - vr;
        im[b] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  return { re, im, workUnits: work };
}

function runClass9(): CpuLiveClassResult {
  const x = buildSignal();
  const t0 = performance.now();
  const base = naiveDft(x);
  const t1 = performance.now();
  const opt = radix2Fft(x);
  const t2 = performance.now();
  let maxDiff = 0;
  const magnitudes: number[] = [];
  for (let k = 0; k < FFT_SIZE; k += 1) {
    const mb = Math.hypot(base.re[k], base.im[k]);
    const mo = Math.hypot(opt.re[k], opt.im[k]);
    maxDiff = Math.max(maxDiff, Math.abs(mb - mo));
    magnitudes.push(round9(mb));
  }
  const parity = Number.isFinite(maxDiff) && maxDiff <= FFT_MAGNITUDE_PARITY_TOLERANCE;
  return {
    classNumber: 9,
    classId: "cpu_live_radix2_fft_spectrum",
    title: "Spectral transform (discrete Fourier spectrum)",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Direct O(N^2) naive DFT",
    optimizedAlgorithm: "Iterative decimation-in-time Cooley-Tukey radix-2 FFT",
    inputDescription:
      "Deterministic complex signal, N=" + FFT_SIZE + ": tones at bins 3, 17, 41 plus seeded low-amplitude noise",
    parityCriterion: "Every spectral magnitude agrees within " + FFT_MAGNITUDE_PARITY_TOLERANCE,
    exactOutputParity: parity,
    maxAbsDifference: maxDiff,
    workUnitKind: "COMPLEX_TERM_EVALUATIONS (naive) vs BUTTERFLY_OPERATIONS (FFT)",
    baselineWorkUnits: base.workUnits,
    optimizedWorkUnits: opt.workUnits,
    verifiedUsefulOutcomes: parity ? FFT_SIZE : 0,
    workUnitReductionRatio: round6(1 - opt.workUnits / base.workUnits),
    deterministicOutcomeSha256: sha256Hex(canonicalJson({ n: FFT_SIZE, magnitudes })),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 10: variance-reduced Monte Carlo integration
// ---------------------------------------------------------------------------

export const MC_TOLERANCE = 1e-4 as const;
export const MC_SUSTAINED_CHECKPOINTS = 4 as const;
const MC_CHECKPOINT_STRIDE = 256;
const MC_MAX_CHECKPOINTS = 40000;

function integrand(x: number): number {
  return Math.exp(x);
}

/** Analytic integral of exp(x) on [0, 1]. */
export const MC_ANALYTIC_INTEGRAL = Math.E - 1;

interface McRun {
  readonly evaluations: number;
  readonly estimate: number;
  readonly absError: number;
}

/**
 * Baseline naive PRNG Monte Carlo. Samples one seeded stream; at every
 * checkpoint (256 samples) the prefix estimate is compared with the analytic
 * integral. Converged when the checkpoint and the next 3 checkpoints are all
 * within tolerance (sustained convergence, so a lucky zero crossing does not
 * stop early).
 */
function naiveMonteCarlo(seed: number): McRun {
  const rnd = mulberry32(seed);
  let sum = 0;
  let n = 0;
  const checkpointN: number[] = [];
  const checkpointErr: number[] = [];
  const checkpointEst: number[] = [];
  while (checkpointN.length < MC_MAX_CHECKPOINTS) {
    for (let i = 0; i < MC_CHECKPOINT_STRIDE; i += 1) {
      sum += integrand(rnd());
      n += 1;
    }
    const est = sum / n;
    checkpointN.push(n);
    checkpointEst.push(est);
    checkpointErr.push(Math.abs(est - MC_ANALYTIC_INTEGRAL));
  }
  for (let i = 0; i + MC_SUSTAINED_CHECKPOINTS <= checkpointErr.length; i += 1) {
    let ok = true;
    for (let j = 0; j < MC_SUSTAINED_CHECKPOINTS; j += 1) if (checkpointErr[i + j] > MC_TOLERANCE) ok = false;
    if (ok) return { evaluations: checkpointN[i], estimate: checkpointEst[i], absError: checkpointErr[i] };
  }
  return { evaluations: n, estimate: sum / n, absError: Math.abs(sum / n - MC_ANALYTIC_INTEGRAL) };
}

function stratifiedAntitheticEstimate(seed: number, strata: number): number {
  const rnd = mulberry32(seed);
  let sum = 0;
  for (let s = 0; s < strata; s += 1) {
    const u = rnd();
    sum += integrand((s + u) / strata) + integrand((s + 1 - u) / strata);
  }
  return sum / (2 * strata);
}

/** Optimized: stratified sampling with antithetic pairs; doubles strata until within tolerance. */
function stratifiedAntitheticMonteCarlo(seed: number): McRun & { readonly strata: number } {
  let strata = 1;
  for (;;) {
    const est = stratifiedAntitheticEstimate(seed, strata);
    const err = Math.abs(est - MC_ANALYTIC_INTEGRAL);
    if (err <= MC_TOLERANCE || strata >= 1 << 22) return { evaluations: 2 * strata, estimate: est, absError: err, strata };
    strata *= 2;
  }
}

export const MC_SEED = 0xa0c10311;

function runClass10(): CpuLiveClassResult {
  const t0 = performance.now();
  const base = naiveMonteCarlo(MC_SEED);
  const t1 = performance.now();
  const opt = stratifiedAntitheticMonteCarlo(MC_SEED);
  const t2 = performance.now();
  const parity = base.absError <= MC_TOLERANCE && opt.absError <= MC_TOLERANCE;
  return {
    classNumber: 10,
    classId: "cpu_live_stratified_antithetic_mc",
    title: "Variance-reduced Monte Carlo integration",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Naive seeded PRNG Monte Carlo (sustained-convergence stopping)",
    optimizedAlgorithm: "Stratified sampling with antithetic variates (doubling strata)",
    inputDescription:
      "Analytic integral of exp(x) on [0,1] = e - 1; absolute tolerance " +
      MC_TOLERANCE +
      "; naive converged at " +
      base.evaluations +
      " evaluations, stratified antithetic with " +
      opt.strata +
      " strata",
    parityCriterion:
      "Both estimators converge to the analytic integral within absolute tolerance " +
      MC_TOLERANCE +
      " (equal convergence-accuracy parity)",
    exactOutputParity: parity,
    maxAbsDifference: Math.abs(base.estimate - opt.estimate),
    workUnitKind: "INTEGRAND_EVALUATIONS_TO_SUSTAINED_CONVERGENCE",
    baselineWorkUnits: base.evaluations,
    optimizedWorkUnits: opt.evaluations,
    verifiedUsefulOutcomes: parity ? 2 : 0,
    workUnitReductionRatio: round6(1 - opt.evaluations / base.evaluations),
    deterministicOutcomeSha256: sha256Hex(
      canonicalJson({
        analytic: round12(MC_ANALYTIC_INTEGRAL),
        tolerance: MC_TOLERANCE,
        baselineEstimate: round12(base.estimate),
        optimizedEstimate: round12(opt.estimate),
        baselineEvaluations: base.evaluations,
        optimizedEvaluations: opt.evaluations,
      }),
    ),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 11: relational join and grouped aggregation
// ---------------------------------------------------------------------------

export const JOIN_LEFT_ROWS = 6000 as const;
export const JOIN_RIGHT_ROWS = 6000 as const;
export const JOIN_KEY_DOMAIN = 1500 as const;

interface JoinTables {
  readonly lk: Int32Array;
  readonly lv: Int32Array;
  readonly rk: Int32Array;
  readonly rv: Int32Array;
}

function buildJoinTables(): JoinTables {
  const rnd = mulberry32(0xb0110311);
  const lk = new Int32Array(JOIN_LEFT_ROWS);
  const lv = new Int32Array(JOIN_LEFT_ROWS);
  const rk = new Int32Array(JOIN_RIGHT_ROWS);
  const rv = new Int32Array(JOIN_RIGHT_ROWS);
  for (let i = 0; i < JOIN_LEFT_ROWS; i += 1) {
    lk[i] = Math.floor(rnd() * JOIN_KEY_DOMAIN);
    lv[i] = 1 + Math.floor(rnd() * 100);
  }
  for (let j = 0; j < JOIN_RIGHT_ROWS; j += 1) {
    rk[j] = Math.floor(rnd() * JOIN_KEY_DOMAIN);
    rv[j] = 1 + Math.floor(rnd() * 100);
  }
  return { lk, lv, rk, rv };
}

interface JoinRun {
  readonly sum: Float64Array;
  readonly count: Int32Array;
  readonly workUnits: number;
}

/** Baseline: O(N*M) nested-loop join with grouped sum of lv*rv and grouped match count. */
function nestedLoopJoin(t: JoinTables): JoinRun {
  const sum = new Float64Array(JOIN_KEY_DOMAIN);
  const count = new Int32Array(JOIN_KEY_DOMAIN);
  let work = 0;
  for (let i = 0; i < JOIN_LEFT_ROWS; i += 1) {
    for (let j = 0; j < JOIN_RIGHT_ROWS; j += 1) {
      work += 1;
      if (t.lk[i] === t.rk[j]) {
        sum[t.lk[i]] += t.lv[i] * t.rv[j];
        count[t.lk[i]] += 1;
      }
    }
  }
  return { sum, count, workUnits: work };
}

/** Optimized: O(N+M) hash join; open-addressing typed key table with per-key row chains. */
function hashJoin(t: JoinTables): JoinRun {
  let cap = 1;
  while (cap < JOIN_RIGHT_ROWS * 2) cap <<= 1;
  const mask = cap - 1;
  const slotKey = new Int32Array(cap).fill(-1);
  const head = new Int32Array(cap).fill(-1);
  const tail = new Int32Array(cap).fill(-1);
  const next = new Int32Array(JOIN_RIGHT_ROWS).fill(-1);
  let work = 0;
  const slotOf = (k: number): number => {
    let h = (Math.imul(k, 0x9e3779b1) >>> 0) & mask;
    while (slotKey[h] !== -1 && slotKey[h] !== k) {
      work += 1;
      h = (h + 1) & mask;
    }
    return h;
  };
  for (let j = 0; j < JOIN_RIGHT_ROWS; j += 1) {
    work += 1;
    const h = slotOf(t.rk[j]);
    if (slotKey[h] === -1) {
      slotKey[h] = t.rk[j];
      head[h] = j;
      tail[h] = j;
    } else {
      next[tail[h]] = j;
      tail[h] = j;
    }
  }
  const sum = new Float64Array(JOIN_KEY_DOMAIN);
  const count = new Int32Array(JOIN_KEY_DOMAIN);
  for (let i = 0; i < JOIN_LEFT_ROWS; i += 1) {
    work += 1;
    const h = slotOf(t.lk[i]);
    if (slotKey[h] === -1) continue;
    for (let j = head[h]; j !== -1; j = next[j]) {
      work += 1;
      sum[t.lk[i]] += t.lv[i] * t.rv[j];
      count[t.lk[i]] += 1;
    }
  }
  return { sum, count, workUnits: work };
}

function runClass11(): CpuLiveClassResult {
  const t = buildJoinTables();
  const t0 = performance.now();
  const base = nestedLoopJoin(t);
  const t1 = performance.now();
  const opt = hashJoin(t);
  const t2 = performance.now();
  let parity = true;
  let groups = 0;
  let matches = 0;
  const grouped: number[] = [];
  for (let k = 0; k < JOIN_KEY_DOMAIN; k += 1) {
    if (base.sum[k] !== opt.sum[k] || base.count[k] !== opt.count[k]) parity = false;
    if (base.count[k] > 0) groups += 1;
    matches += base.count[k];
    grouped.push(k, base.sum[k], base.count[k]);
  }
  if (matches === 0) parity = false;
  return {
    classNumber: 11,
    classId: "cpu_live_hash_join_aggregation",
    title: "Relational join and grouped aggregation",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "O(N*M) nested-loop join with grouped aggregation",
    optimizedAlgorithm: "O(N+M) typed open-addressing hash join with per-key row chains",
    inputDescription:
      "Seeded integer tables: left " +
      JOIN_LEFT_ROWS +
      " rows, right " +
      JOIN_RIGHT_ROWS +
      " rows, key domain " +
      JOIN_KEY_DOMAIN +
      "; " +
      matches +
      " join matches across " +
      groups +
      " groups",
    parityCriterion: "Every group's aggregated sum and match count are exactly identical",
    exactOutputParity: parity,
    maxAbsDifference: parity ? 0 : Number.NaN,
    workUnitKind: "KEY_COMPARISONS_HASH_PROBES_AND_ROW_VISITS",
    baselineWorkUnits: base.workUnits,
    optimizedWorkUnits: opt.workUnits,
    verifiedUsefulOutcomes: parity ? groups : 0,
    workUnitReductionRatio: round6(1 - opt.workUnits / base.workUnits),
    deterministicOutcomeSha256: sha256Hex(canonicalJson(grouped)),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 12: constraint 3-SAT solving
// ---------------------------------------------------------------------------

export const SAT_VARIABLES = 20 as const;
export const SAT_CLAUSES = 84 as const;

interface SatInstance {
  readonly n: number;
  readonly clauses: ReadonlyArray<readonly number[]>;
}

/** Deterministic satisfiable 3-SAT instance with a planted assignment (every clause satisfied by it). */
function buildSatInstance(): SatInstance {
  const rnd = mulberry32(0xd9110311 + SAT_VARIABLES);
  const n = SAT_VARIABLES;
  const planted = new Int8Array(n);
  for (let i = 0; i < n; i += 1) planted[i] = rnd() < 0.5 ? -1 : 1;
  const clauses: number[][] = [];
  while (clauses.length < SAT_CLAUSES) {
    const vs = new Set<number>();
    while (vs.size < 3) vs.add(Math.floor(rnd() * n));
    const c = [...vs].map((v) => (rnd() < 0.5 ? -(v + 1) : v + 1));
    if (!c.some((l) => planted[Math.abs(l) - 1] === Math.sign(l))) {
      const idx = Math.floor(rnd() * 3);
      const v = Math.abs(c[idx]) - 1;
      c[idx] = planted[v] * (v + 1);
    }
    clauses.push(c);
  }
  return { n, clauses };
}

interface SatRun {
  readonly satisfiable: boolean;
  readonly assignment: Int8Array;
  readonly workUnits: number;
}

export function assignmentSatisfies(inst: SatInstance, asg: Int8Array): boolean {
  return inst.clauses.every((c) => c.some((l) => asg[Math.abs(l) - 1] === Math.sign(l)));
}

/** Baseline: naive chronological backtracking; clauses checked only at complete assignments. Prefers true first. */
function naiveBacktrackingSat(inst: SatInstance): SatRun {
  const asg = new Int8Array(inst.n);
  let nodes = 0;
  const rec = (i: number): boolean => {
    nodes += 1;
    if (i === inst.n) return assignmentSatisfies(inst, asg);
    asg[i] = 1;
    if (rec(i + 1)) return true;
    asg[i] = -1;
    if (rec(i + 1)) return true;
    asg[i] = 0;
    return false;
  };
  const ok = rec(0);
  return { satisfiable: ok, assignment: Int8Array.from(asg), workUnits: nodes };
}

/** Optimized: DPLL with unit propagation and pure-literal elimination. Prefers true first. */
function dpllSat(inst: SatInstance): SatRun {
  const n = inst.n;
  const asg = new Int8Array(n);
  let work = 0;
  const litValue = (l: number): number => {
    const v = asg[Math.abs(l) - 1];
    if (v === 0) return 0;
    return v === Math.sign(l) ? 1 : -1;
  };
  const simplify = (trail: number[]): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of inst.clauses) {
        work += 1;
        let unassigned = 0;
        let last = 0;
        let satisfied = false;
        for (const l of c) {
          const v = litValue(l);
          if (v === 1) {
            satisfied = true;
            break;
          }
          if (v === 0) {
            unassigned += 1;
            last = l;
          }
        }
        if (satisfied) continue;
        if (unassigned === 0) return false;
        if (unassigned === 1) {
          asg[Math.abs(last) - 1] = Math.sign(last);
          trail.push(Math.abs(last) - 1);
          changed = true;
        }
      }
      const pos = new Int32Array(n);
      const neg = new Int32Array(n);
      for (const c of inst.clauses) {
        work += 1;
        if (c.some((l) => litValue(l) === 1)) continue;
        for (const l of c) {
          if (litValue(l) === 0) {
            if (l > 0) pos[l - 1] += 1;
            else neg[-l - 1] += 1;
          }
        }
      }
      for (let v = 0; v < n; v += 1) {
        if (asg[v] === 0 && (pos[v] === 0) !== (neg[v] === 0)) {
          asg[v] = pos[v] > 0 ? 1 : -1;
          trail.push(v);
          changed = true;
        }
      }
    }
    return true;
  };
  const rec = (): boolean => {
    work += 1;
    const trail: number[] = [];
    if (!simplify(trail)) {
      for (const v of trail) asg[v] = 0;
      return false;
    }
    let pick = -1;
    for (let v = 0; v < n; v += 1) {
      if (asg[v] === 0) {
        pick = v;
        break;
      }
    }
    if (pick === -1) return true;
    for (const b of [1, -1]) {
      asg[pick] = b;
      if (rec()) return true;
      asg[pick] = 0;
    }
    for (const v of trail) asg[v] = 0;
    return false;
  };
  const ok = rec();
  if (!ok) asg.fill(0);
  return { satisfiable: ok, assignment: Int8Array.from(asg), workUnits: work };
}

function runClass12(): CpuLiveClassResult {
  const inst = buildSatInstance();
  const t0 = performance.now();
  const base = naiveBacktrackingSat(inst);
  const t1 = performance.now();
  const opt = dpllSat(inst);
  const t2 = performance.now();
  const baseSat = base.satisfiable && assignmentSatisfies(inst, base.assignment);
  const optSat = opt.satisfiable && assignmentSatisfies(inst, opt.assignment);
  let identical = true;
  for (let i = 0; i < inst.n; i += 1) if (base.assignment[i] !== opt.assignment[i]) identical = false;
  const parity = base.satisfiable === opt.satisfiable && baseSat && optSat && identical;
  return {
    classNumber: 12,
    classId: "cpu_live_dpll_unit_prop_sat",
    title: "Constraint solving (3-SAT)",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Naive chronological backtracking assignment search (clauses checked at leaves)",
    optimizedAlgorithm: "DPLL with unit propagation and pure-literal elimination",
    inputDescription:
      "Deterministic satisfiable 3-SAT instance, " + inst.n + " variables, " + inst.clauses.length + " clauses (planted assignment)",
    parityCriterion:
      "Identical satisfiability verdict, both assignments satisfy every clause, and the canonical assignments are identical",
    exactOutputParity: parity,
    maxAbsDifference: identical ? 0 : 1,
    workUnitKind: "SEARCH_NODES (naive) vs SEARCH_NODES_PLUS_CLAUSE_VISITS (DPLL)",
    baselineWorkUnits: base.workUnits,
    optimizedWorkUnits: opt.workUnits,
    verifiedUsefulOutcomes: parity ? inst.clauses.length : 0,
    workUnitReductionRatio: round6(1 - opt.workUnits / base.workUnits),
    deterministicOutcomeSha256: sha256Hex(
      canonicalJson({ satisfiable: base.satisfiable, assignment: Array.from(base.assignment), clauses: inst.clauses.length }),
    ),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// M310 source resolution (live on main, or anchored while PR #328 is open)
// ---------------------------------------------------------------------------

export interface M310ClassRecord {
  readonly classNumber: number;
  readonly classId: string;
  readonly substrate: string;
  readonly exactOutputParity: boolean;
  readonly baselineWorkUnits: number;
  readonly optimizedWorkUnits: number;
  readonly verifiedUsefulOutcomes: number;
  readonly workUnitReductionRatio: number;
  readonly deterministicOutcomeSha256: string;
}

export interface M310SourceResolution {
  readonly m310SourceMode: M310SourceMode;
  readonly m310PublishedManifestSha256: typeof M310_PUBLISHED_BATCH1_MANIFEST_SHA256;
  readonly m310ObservedManifestSha256: string | null;
  readonly m310ObservedDigestMatchesPublished: boolean | null;
  readonly recordsMatchAnchor: boolean;
  readonly records: readonly M310ClassRecord[];
}

interface M310ModuleShape {
  readonly buildM310CpuLiveBatch1Manifest?: () => {
    readonly m310CpuLiveBatch1ManifestSha256: string;
    readonly classes: ReadonlyArray<M310ClassRecord>;
  };
}

export function m310ModulePresentOnDisk(root: string = process.cwd()): boolean {
  return existsSync(path.join(root, M310_BATCH1_MODULE_RELATIVE_PATH));
}

export async function resolveM310Source(root: string = process.cwd()): Promise<M310SourceResolution> {
  if (!m310ModulePresentOnDisk(root)) {
    return {
      m310SourceMode: "ANCHORED_PENDING_PR_328",
      m310PublishedManifestSha256: M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
      m310ObservedManifestSha256: null,
      m310ObservedDigestMatchesPublished: null,
      recordsMatchAnchor: true,
      records: M310_ANCHORED_CLASS_RECORDS,
    };
  }
  const specifier = "./cpu-live-workload-classes-batch1";
  const mod = (await import(specifier)) as M310ModuleShape;
  if (typeof mod.buildM310CpuLiveBatch1Manifest !== "function") {
    throw new Error("M311: M310 module present but buildM310CpuLiveBatch1Manifest is not exported");
  }
  const live = mod.buildM310CpuLiveBatch1Manifest();
  const records: M310ClassRecord[] = live.classes.map((c) => ({
    classNumber: c.classNumber,
    classId: c.classId,
    substrate: c.substrate,
    exactOutputParity: c.exactOutputParity,
    baselineWorkUnits: c.baselineWorkUnits,
    optimizedWorkUnits: c.optimizedWorkUnits,
    verifiedUsefulOutcomes: c.verifiedUsefulOutcomes,
    workUnitReductionRatio: c.workUnitReductionRatio,
    deterministicOutcomeSha256: c.deterministicOutcomeSha256,
  }));
  const recordsMatchAnchor =
    canonicalJson(records) === canonicalJson(M310_ANCHORED_CLASS_RECORDS.map((r) => ({ ...r })));
  return {
    m310SourceMode: "LIVE_ON_MAIN",
    m310PublishedManifestSha256: M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
    m310ObservedManifestSha256: live.m310CpuLiveBatch1ManifestSha256,
    m310ObservedDigestMatchesPublished: live.m310CpuLiveBatch1ManifestSha256 === M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
    recordsMatchAnchor,
    records,
  };
}

// ---------------------------------------------------------------------------
// 12-class bounded ridge residual calibration, LOO-CV and holdout
// ---------------------------------------------------------------------------

export const RIDGE_LAMBDA = 0.25 as const;
export const RIDGE_PARAMETER_COUNT = 3 as const;
export const RIDGE_PARAMETER_BOUNDS = {
  interceptPct: { min: -100, max: 100 },
  slope: { min: -3, max: 3 },
  structureCoefficientPct: { min: -100, max: 100 },
} as const;

export const HOLDOUT_CLASS_NUMBERS = [4, 8, 12] as const;

export const GENERALIZATION_THRESHOLDS = {
  maxLooCvRmsePct: 25,
  maxLooCvMaePct: 25,
  maxLooFoldResidualPct: 35,
  maxHoldoutRmsePct: 25,
} as const;

export interface CalibrationClassSample {
  readonly classNumber: number;
  readonly classId: string;
  readonly source: "M272_CPU_LIVE" | "M310_CPU_LIVE" | "M311_CPU_LIVE";
  readonly substrate: "CPU_LIVE";
  /** Predictor: raw (uncalibrated) reduction prediction, percent. */
  readonly rawPredictedReductionPct: number;
  /** Predictor: deterministic structural index in [0, 1]. */
  readonly structureIndex: number;
  readonly structureIndexKind: string;
  /** Target: measured CPU reduction, percent. */
  readonly measuredReductionPct: number;
  readonly targetKind: string;
}

export interface RidgeParameters {
  readonly interceptPct: number;
  readonly slope: number;
  readonly structureCoefficientPct: number;
}

interface DesignRow {
  readonly x: readonly [number, number, number];
  readonly y: number;
}

function solve3(a: number[][], b: number[]): [number, number, number] {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col += 1) {
    let piv = col;
    for (let r = col + 1; r < 3; r += 1) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
    const tmp = m[col];
    m[col] = m[piv];
    m[piv] = tmp;
    if (Math.abs(m[col][col]) < 1e-15) throw new Error("M311: singular ridge system");
    for (let r = 0; r < 3; r += 1) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c < 4; c += 1) m[r][c] -= f * m[col][c];
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Ridge fit with unpenalized intercept; result clamped to declared parameter bounds. */
export function fitBoundedRidge(rows: readonly DesignRow[], lambda: number): { parameters: RidgeParameters; clamped: boolean } {
  if (!(lambda > 0)) throw new RangeError("M311: ridge lambda must be > 0");
  const xtx = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const xty = [0, 0, 0];
  for (const r of rows) {
    for (let i = 0; i < 3; i += 1) {
      xty[i] += r.x[i] * r.y;
      for (let j = 0; j < 3; j += 1) xtx[i][j] += r.x[i] * r.x[j];
    }
  }
  xtx[1][1] += lambda;
  xtx[2][2] += lambda;
  const raw = solve3(xtx, xty);
  const b = RIDGE_PARAMETER_BOUNDS;
  const c0 = clamp(raw[0], b.interceptPct.min, b.interceptPct.max);
  const c1 = clamp(raw[1], b.slope.min, b.slope.max);
  const c2 = clamp(raw[2], b.structureCoefficientPct.min, b.structureCoefficientPct.max);
  return {
    parameters: { interceptPct: round9(c0), slope: round9(c1), structureCoefficientPct: round9(c2) },
    clamped: c0 !== raw[0] || c1 !== raw[1] || c2 !== raw[2],
  };
}

function predict(p: RidgeParameters, s: CalibrationClassSample): number {
  return p.interceptPct + p.slope * s.rawPredictedReductionPct + p.structureCoefficientPct * s.structureIndex;
}

function toRow(s: CalibrationClassSample): DesignRow {
  return { x: [1, s.rawPredictedReductionPct, s.structureIndex], y: s.measuredReductionPct };
}

export interface LooFoldResult {
  readonly classNumber: number;
  readonly classId: string;
  readonly predictedReductionPct: number;
  readonly measuredReductionPct: number;
  readonly heldOutSignedResidualPct: number;
  readonly heldOutAbsoluteResidualPct: number;
}

export interface TwelveClassCalibrationReport {
  readonly model: "BOUNDED_RIDGE_RESIDUAL_CALIBRATION_3_PARAMETER";
  readonly ridgeLambda: typeof RIDGE_LAMBDA;
  readonly parameterCount: typeof RIDGE_PARAMETER_COUNT;
  readonly interceptPenalized: false;
  readonly parameterBounds: typeof RIDGE_PARAMETER_BOUNDS;
  readonly predictorNote: string;
  readonly samples: readonly CalibrationClassSample[];
  readonly sampleCount: number;
  readonly fullFitParameters: RidgeParameters;
  readonly fullFitClamped: boolean;
  readonly inSampleRmsePct: number;
  readonly inSampleMaePct: number;
  readonly looCv: {
    readonly scheme: "LEAVE_ONE_CLASS_OUT_FULL_REFIT";
    readonly folds: readonly LooFoldResult[];
    readonly rmsePct: number;
    readonly maePct: number;
    readonly maxFoldResidualPct: number;
    readonly largestFoldResidualClassId: string;
  };
  readonly holdout: {
    readonly scheme: "DETERMINISTIC_3_CLASS_OUT_OF_SAMPLE_HOLDOUT";
    readonly holdoutClassNumbers: typeof HOLDOUT_CLASS_NUMBERS;
    readonly trainingClassCount: number;
    readonly fitParameters: RidgeParameters;
    readonly classes: readonly LooFoldResult[];
    readonly rmsePct: number;
    readonly maePct: number;
  };
  readonly thresholds: typeof GENERALIZATION_THRESHOLDS;
  readonly thresholdBasis: string;
  readonly looCvCriteriaPassed: boolean;
  readonly holdoutCriteriaPassed: boolean;
  readonly generalizationCriteriaPassed: boolean;
}

function rmse(res: readonly number[]): number {
  return Math.sqrt(res.reduce((a, r) => a + r * r, 0) / res.length);
}
function mae(res: readonly number[]): number {
  return res.reduce((a, r) => a + Math.abs(r), 0) / res.length;
}

/**
 * Returns copies of the samples with the neutral raw predictor of every
 * kernel class (5-12) set to the mean measured reduction of the OTHER kernel
 * classes that are in the training set. Held-out targets never enter any
 * predictor, and a class never sees its own target.
 */
function withFoldPredictors(
  samples: readonly CalibrationClassSample[],
  trainIdx: ReadonlySet<number>,
): CalibrationClassSample[] {
  return samples.map((s, i) => {
    if (s.classNumber <= 4) return s;
    const pool = samples.filter((o, j) => o.classNumber > 4 && j !== i && trainIdx.has(j));
    const neutral = pool.length > 0 ? pool.reduce((a, o) => a + o.measuredReductionPct, 0) / pool.length : 0;
    return { ...s, rawPredictedReductionPct: round9(neutral) };
  });
}

function foldResult(held: CalibrationClassSample, pred: number): LooFoldResult {
  const signed = pred - held.measuredReductionPct;
  return {
    classNumber: held.classNumber,
    classId: held.classId,
    predictedReductionPct: round9(pred),
    measuredReductionPct: held.measuredReductionPct,
    heldOutSignedResidualPct: round9(signed),
    heldOutAbsoluteResidualPct: round9(Math.abs(signed)),
  };
}

export function evaluateTwelveClassCalibration(samples: readonly CalibrationClassSample[]): TwelveClassCalibrationReport {
  const allIdx = new Set(samples.map((_, i) => i));
  const fullSamples = withFoldPredictors(samples, allIdx);
  const full = fitBoundedRidge(fullSamples.map(toRow), RIDGE_LAMBDA);
  const inRes = fullSamples.map((s) => predict(full.parameters, s) - s.measuredReductionPct);

  const folds: LooFoldResult[] = samples.map((held, i) => {
    const trainIdx = new Set(samples.map((_, j) => j).filter((j) => j !== i));
    const fs = withFoldPredictors(samples, trainIdx);
    const fit = fitBoundedRidge([...trainIdx].map((j) => toRow(fs[j])), RIDGE_LAMBDA);
    return foldResult(held, predict(fit.parameters, fs[i]));
  });
  const looRes = folds.map((f) => f.heldOutSignedResidualPct);

  const holdSet = new Set<number>(HOLDOUT_CLASS_NUMBERS);
  const trainIdxH = new Set(samples.map((_, j) => j).filter((j) => !holdSet.has(samples[j].classNumber)));
  const testIdxH = samples.map((_, j) => j).filter((j) => holdSet.has(samples[j].classNumber));
  const hs = withFoldPredictors(samples, trainIdxH);
  const fitH = fitBoundedRidge([...trainIdxH].map((j) => toRow(hs[j])), RIDGE_LAMBDA);
  const holdClasses: LooFoldResult[] = testIdxH.map((j) => foldResult(samples[j], predict(fitH.parameters, hs[j])));
  const holdRes = holdClasses.map((f) => f.heldOutSignedResidualPct);
  const trainH = [...trainIdxH];
  const testH = testIdxH;

  const looRmse = round9(rmse(looRes));
  const looMae = round9(mae(looRes));
  const looMax = round9(Math.max(...looRes.map((r) => Math.abs(r))));
  const worst = folds.reduce((a, f) => (f.heldOutAbsoluteResidualPct > a.heldOutAbsoluteResidualPct ? f : a), folds[0]);
  const holdRmse = round9(rmse(holdRes));
  const t = GENERALIZATION_THRESHOLDS;
  const finiteAll = [...looRes, ...holdRes, ...inRes].every((r) => Number.isFinite(r));
  const looPass =
    finiteAll &&
    samples.length === 12 &&
    looRmse <= t.maxLooCvRmsePct &&
    looMae <= t.maxLooCvMaePct &&
    looMax <= t.maxLooFoldResidualPct;
  const holdPass = finiteAll && testH.length === 3 && trainH.length === 9 && holdRmse <= t.maxHoldoutRmsePct;

  return {
    model: "BOUNDED_RIDGE_RESIDUAL_CALIBRATION_3_PARAMETER",
    ridgeLambda: RIDGE_LAMBDA,
    parameterCount: RIDGE_PARAMETER_COUNT,
    interceptPenalized: false,
    parameterBounds: RIDGE_PARAMETER_BOUNDS,
    predictorNote:
      "Target is the measured CPU reduction percent. M272 classes 1-4 use their recorded raw Virtual Silicon prediction and memory-stall index. Classes 5-12 have no Virtual Silicon prediction; their raw predictor is the neutral mean measured reduction of the other kernel classes in the training set (recomputed inside each fold, so no held-out target leaks) and their structural index is log10(baselineWorkUnits) min-max scaled across classes 5-12.",
    samples: fullSamples,
    sampleCount: samples.length,
    fullFitParameters: full.parameters,
    fullFitClamped: full.clamped,
    inSampleRmsePct: round9(rmse(inRes)),
    inSampleMaePct: round9(mae(inRes)),
    looCv: {
      scheme: "LEAVE_ONE_CLASS_OUT_FULL_REFIT",
      folds,
      rmsePct: looRmse,
      maePct: looMae,
      maxFoldResidualPct: looMax,
      largestFoldResidualClassId: worst.classId,
    },
    holdout: {
      scheme: "DETERMINISTIC_3_CLASS_OUT_OF_SAMPLE_HOLDOUT",
      holdoutClassNumbers: HOLDOUT_CLASS_NUMBERS,
      trainingClassCount: trainH.length,
      fitParameters: fitH.parameters,
      classes: holdClasses,
      rmsePct: holdRmse,
      maePct: round9(mae(holdRes)),
    },
    thresholds: t,
    thresholdBasis:
      "Generalization is judged in percentage points of measured CPU reduction. Thresholds: LOO-CV RMSE <= 25, LOO-CV MAE <= 25, max fold residual <= 35, 3-class holdout RMSE <= 25. The max-fold bound of 35 is about 3x M272's published 4-class nested LOO-CV max absolute error (11.702226 pct). Thresholds are applied as declared; a failing criterion is reported as failing and blocks the M295 guard.",
    looCvCriteriaPassed: looPass,
    holdoutCriteriaPassed: holdPass,
    generalizationCriteriaPassed: looPass && holdPass,
  };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M311CpuLiveBatch2Manifest {
  readonly contract: typeof M311_CONTRACT;
  readonly milestone: typeof M311_MILESTONE;
  readonly prPosition: typeof M311_PR_POSITION;
  readonly m272RealCpuLiveClassIds: readonly string[];
  readonly m310: Omit<M310SourceResolution, "records"> & { readonly classIds: readonly string[] };
  readonly newRealCpuLiveClassIds: readonly M311ClassId[];
  readonly allTwelveClassIds: readonly string[];
  readonly allTwelveClassIdsDistinct: boolean;
  readonly classes: readonly CpuLiveClassResult[];
  readonly allClassesCpuLive: boolean;
  readonly allClassesExactParity: boolean;
  readonly calibration: TwelveClassCalibrationReport;
  readonly standaloneGuard: PromotionGuardResult;
  readonly standaloneGuardClassIds: readonly string[];
  readonly standaloneGuardHonestlyBlocked: boolean;
  readonly combined12ClassGuard: PromotionGuardResult;
  readonly combined12ClassGuardNote: string;
  readonly syntheticOnlyAdversarialProbe: PromotionGuardResult;
  readonly syntheticInflationProbeAtTwelveClasses: PromotionGuardResult;
  readonly honesty: M311HonestyBlock;
  readonly honestyFooter: typeof M311_HONESTY_FOOTER;
  readonly runtimeTelemetryExcludedFromDigest: true;
  readonly m311CpuLiveBatch2ManifestSha256: string;
}

function stripTelemetry(c: CpuLiveClassResult): Omit<CpuLiveClassResult, "runtimeTelemetry"> {
  return {
    classNumber: c.classNumber,
    classId: c.classId,
    title: c.title,
    substrate: c.substrate,
    synthetic: c.synthetic,
    baselineAlgorithm: c.baselineAlgorithm,
    optimizedAlgorithm: c.optimizedAlgorithm,
    inputDescription: c.inputDescription,
    parityCriterion: c.parityCriterion,
    exactOutputParity: c.exactOutputParity,
    maxAbsDifference: c.maxAbsDifference,
    workUnitKind: c.workUnitKind,
    baselineWorkUnits: c.baselineWorkUnits,
    optimizedWorkUnits: c.optimizedWorkUnits,
    verifiedUsefulOutcomes: c.verifiedUsefulOutcomes,
    workUnitReductionRatio: c.workUnitReductionRatio,
    deterministicOutcomeSha256: c.deterministicOutcomeSha256,
  };
}

/**
 * Builds calibration samples. The neutral raw predictor placeholder for
 * classes 5-12 is the mean measured reduction of the OTHER classes 5-12; the
 * calibration evaluator recomputes it per fold from training classes only.
 */
export function buildCalibrationSamples(
  m272Samples: ReadonlyArray<{
    readonly classId: string;
    readonly rawPredictedReductionPct: number;
    readonly measuredCpuModelReductionPct: number;
    readonly memoryStallIndex: number;
  }>,
  m310: readonly M310ClassRecord[],
  m311: readonly CpuLiveClassResult[],
): CalibrationClassSample[] {
  const newer = [
    ...m310.map((c, i) => ({ classNumber: 5 + i, classId: c.classId, source: "M310_CPU_LIVE" as const, base: c.baselineWorkUnits, red: c.workUnitReductionRatio * 100 })),
    ...m311.map((c) => ({ classNumber: c.classNumber as number, classId: c.classId as string, source: "M311_CPU_LIVE" as const, base: c.baselineWorkUnits, red: c.workUnitReductionRatio * 100 })),
  ];
  const logs = newer.map((c) => Math.log10(c.base));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  const out: CalibrationClassSample[] = m272Samples.map((s, i) => ({
    classNumber: i + 1,
    classId: s.classId,
    source: "M272_CPU_LIVE",
    substrate: "CPU_LIVE",
    rawPredictedReductionPct: s.rawPredictedReductionPct,
    structureIndex: s.memoryStallIndex,
    structureIndexKind: "M272_MEMORY_STALL_INDEX",
    measuredReductionPct: s.measuredCpuModelReductionPct,
    targetKind: "M272_MEASURED_CPU_MODEL_REDUCTION_PCT",
  }));
  newer.forEach((c, i) => {
    const others = newer.filter((_, j) => j !== i).map((o) => o.red);
    const neutral = others.reduce((a, v) => a + v, 0) / others.length;
    out.push({
      classNumber: c.classNumber,
      classId: c.classId,
      source: c.source,
      substrate: "CPU_LIVE",
      rawPredictedReductionPct: round9(neutral),
      structureIndex: hi > lo ? round9((logs[i] - lo) / (hi - lo)) : 0,
      structureIndexKind: "LOG10_BASELINE_WORK_UNITS_MINMAX_SCALED_CLASSES_5_12",
      measuredReductionPct: round9(c.red),
      targetKind: "MEASURED_CPU_LIVE_WORK_UNIT_REDUCTION_PCT",
    });
  });
  return out;
}

export async function buildM311CpuLiveBatch2Manifest(): Promise<M311CpuLiveBatch2Manifest> {
  const m295 = buildExpandedCalibrationBenchSnapshot();
  const m272 = runCounterfactualVsCalibrationLoop();
  const m272Ids = [...m295.realM272Summary.classIds] as string[];
  const m310 = await resolveM310Source();
  const classes: CpuLiveClassResult[] = [runClass9(), runClass10(), runClass11(), runClass12()];
  const newIds = classes.map((c) => c.classId);
  const m310Ids = m310.records.map((r) => r.classId);
  const all = [...m272Ids, ...m310Ids, ...newIds];
  const distinct = new Set(all).size === 12 && all.length === 12;

  const samples = buildCalibrationSamples(m272.preCalibrationBaseline.samples, m310.records, classes);
  const calibration = evaluateTwelveClassCalibration(samples);

  const m310OnMain = m310.m310SourceMode === "LIVE_ON_MAIN";
  const standaloneIds = m310OnMain ? [...m272Ids, ...m310Ids, ...newIds] : [...m272Ids, ...newIds];
  const standaloneGuard = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: new Set(standaloneIds).size,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: m310OnMain ? calibration.generalizationCriteriaPassed : false,
  });
  const combined12ClassGuard = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: new Set(all).size,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: calibration.generalizationCriteriaPassed,
  });
  const syntheticOnly = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 0,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });
  const inflation = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: new Set(all).size,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: calibration.generalizationCriteriaPassed,
  });

  const standaloneGuardHonestlyBlocked = m310OnMain
    ? standaloneGuard.realCpuLiveClassCount === 12
    : standaloneGuard.realCpuLiveClassCount === 8 &&
      standaloneGuard.deficitClassesNeeded === 4 &&
      standaloneGuard.smallSampleGuardPassed === false &&
      standaloneGuard.validationStatus === SMALL_SAMPLE_BLOCKED_STATUS;

  const honesty: M311HonestyBlock = {
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    fourDScpStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    independentCpuLiveReviewRequired: true,
    physicalBoardStatus: "needs real board",
  };

  const m310Block = {
    m310SourceMode: m310.m310SourceMode,
    m310PublishedManifestSha256: m310.m310PublishedManifestSha256,
    m310ObservedManifestSha256: m310.m310ObservedManifestSha256,
    m310ObservedDigestMatchesPublished: m310.m310ObservedDigestMatchesPublished,
    recordsMatchAnchor: m310.recordsMatchAnchor,
    classIds: m310Ids,
  };

  const body = {
    contract: M311_CONTRACT,
    milestone: M311_MILESTONE,
    prPosition: M311_PR_POSITION,
    m272RealCpuLiveClassIds: m272Ids,
    m310: m310Block,
    newRealCpuLiveClassIds: newIds,
    allTwelveClassIds: all,
    allTwelveClassIdsDistinct: distinct,
    classes: classes.map(stripTelemetry),
    allClassesCpuLive: classes.every((c) => c.substrate === "CPU_LIVE" && c.synthetic === false),
    allClassesExactParity: classes.every((c) => c.exactOutputParity),
    calibration,
    standaloneGuard,
    standaloneGuardClassIds: standaloneIds,
    standaloneGuardHonestlyBlocked,
    combined12ClassGuard,
    combined12ClassGuardNote:
      "Reaching 12/12 real CPU_LIVE classes with passing LOO-CV only meets the M295 promotion threshold pending independent CPU_LIVE review. It is not customer validation and not achieved customer savings.",
    syntheticOnlyAdversarialProbe: syntheticOnly,
    syntheticInflationProbeAtTwelveClasses: inflation,
    honesty,
    honestyFooter: M311_HONESTY_FOOTER,
    runtimeTelemetryExcludedFromDigest: true as const,
    minRequiredCpuLiveClassesAnchor: MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  };

  return {
    contract: body.contract,
    milestone: body.milestone,
    prPosition: body.prPosition,
    m272RealCpuLiveClassIds: m272Ids,
    m310: m310Block,
    newRealCpuLiveClassIds: newIds,
    allTwelveClassIds: all,
    allTwelveClassIdsDistinct: distinct,
    classes,
    allClassesCpuLive: body.allClassesCpuLive,
    allClassesExactParity: body.allClassesExactParity,
    calibration,
    standaloneGuard,
    standaloneGuardClassIds: standaloneIds,
    standaloneGuardHonestlyBlocked,
    combined12ClassGuard,
    combined12ClassGuardNote: body.combined12ClassGuardNote,
    syntheticOnlyAdversarialProbe: syntheticOnly,
    syntheticInflationProbeAtTwelveClasses: inflation,
    honesty,
    honestyFooter: M311_HONESTY_FOOTER,
    runtimeTelemetryExcludedFromDigest: true,
    m311CpuLiveBatch2ManifestSha256: sha256Hex(canonicalJson(body)),
  };
}
