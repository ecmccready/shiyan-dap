import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  NOISE_FLOOR_RELATIVE,
  mad,
  round6,
  sha256Hex,
  summarizeSamples,
  type SampleStats,
  type Verdict,
} from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";
import {
  GENOME_SPACE,
  compileAndVerifyKernel,
  compilerFlagsForGenome,
  detectHostIsa,
  emitKernelFunctionC,
  genomeHash,
  type HostIsaInfo,
  type KernelFamily,
  type KernelGenome,
  type KernelWorkloadShape,
} from "@/lib/autonomous-heterogeneous-compute/m666-kernel-generator";

/**
 * M667 - Real Measured Kernel Search Engine, Strongest Baselines (OpenBLAS, LIBXSMM,
 * Fixed-Size Plain C), Interleaved Timing Harness & A/A Noise Calibration.
 *
 * No outcome is specified or required. Wins, ties, and losses are recorded verbatim.
 */

export const M667_MILESTONE = "M667" as const;

export const M667_SEARCH_BUDGET = 12 as const;
export const M667_WARMUP_TRIALS = 3 as const;
export const M667_MEASURED_TRIALS = 15 as const;
export const M667_NOISE_FLOOR_RELATIVE = NOISE_FLOOR_RELATIVE; // 0.03 (3%)
export const M667_PINNED_CORE = 0 as const;

export type BaselineId = "openblas_batched" | "libxsmm_jit" | "plain_c_o3_native";

export interface BaselineLibraryInfo {
  readonly openblasAvailable: boolean;
  readonly openblasVersion: string;
  readonly libxsmmAvailable: boolean;
  readonly libxsmmVersion: string;
  readonly tasksetAvailable: boolean;
  readonly pinnedCore: number | null;
}

export interface SearchCandidateRecord {
  readonly evalIndex: number;
  readonly genome: KernelGenome;
  readonly genomeSha256: string;
  readonly sourceSha256: string;
  readonly binarySha256: string | null;
  readonly compileOk: boolean;
  readonly oraclePassed: boolean;
  readonly rejectionReason: string | null;
  readonly compileMs: number;
  readonly oracleTestMs: number;
  readonly searchTimingMs: number;
  readonly medianRunMs: number | null;
}

export interface SearchArmResult {
  readonly armName: "SHIYAN_EVOLUTIONARY_SEARCH" | "RANDOM_SEARCH_CONTROL";
  readonly budget: number;
  readonly evaluatedCount: number;
  readonly oraclePassedCount: number;
  readonly rejectedCount: number;
  readonly generationMs: number;
  readonly compileMsTotal: number;
  readonly oracleTestMsTotal: number;
  readonly searchTimingMsTotal: number;
  readonly totalSearchCostMs: number;
  readonly bestGenome: KernelGenome;
  readonly bestGenomeSha256: string;
  readonly bestSourceSha256: string;
  readonly bestBinarySha256: string;
  readonly bestSearchMedianMs: number;
  readonly candidates: readonly SearchCandidateRecord[];
}

export interface InterleavedSweepResult {
  readonly armSamplesMs: Readonly<Record<string, readonly number[]>>;
  readonly armStats: Readonly<Record<string, SampleStats>>;
  readonly oracleChecksumsMatch: boolean;
  readonly maxOracleDiffVsBaseline: number;
}

export interface PromotionEvaluation {
  readonly verdict: Verdict;
  readonly reason: string;
  readonly primaryDeltaPct: number;
  readonly confirmDeltaPct: number;
  readonly primaryExceedsFloor: boolean;
  readonly primaryExceedsMad: boolean;
  readonly primaryCiDisjoint: boolean;
  readonly confirmAgreed: boolean;
}

export interface WorkloadMeasuredComparison {
  readonly workload: KernelWorkloadShape;
  readonly bestBaselineId: BaselineId;
  readonly allBaselinesPrimary: Readonly<Record<string, SampleStats>>;
  readonly bestBaselinePrimary: SampleStats;
  readonly bestBaselineConfirm: SampleStats;
  readonly aaTestPrimary: {
    readonly left: SampleStats;
    readonly right: SampleStats;
    readonly deltaPct: number;
    readonly falsePositivePromoted: boolean;
  };
  readonly evolutionaryArm: SearchArmResult;
  readonly randomArm: SearchArmResult;
  readonly evolutionaryPrimary: SampleStats;
  readonly evolutionaryConfirm: SampleStats;
  readonly randomPrimary: SampleStats;
  readonly randomConfirm: SampleStats;
  readonly evolutionaryVsBestBaseline: PromotionEvaluation;
  readonly randomVsBestBaseline: PromotionEvaluation;
  readonly evolutionaryVsRandom: PromotionEvaluation;
  readonly evolutionaryBreakEvenRuns: number | "NEVER";
  readonly randomBreakEvenRuns: number | "NEVER";
  readonly rawSamples: {
    readonly primary: Readonly<Record<string, readonly number[]>>;
    readonly confirm: Readonly<Record<string, readonly number[]>>;
  };
}

export function detectBaselineLibraries(): BaselineLibraryInfo {
  let openblasAvailable = false;
  let openblasVersion = "UNAVAILABLE";
  try {
    const out = execFileSync("dpkg-query", ["-W", "-f=${Version}", "libopenblas-dev"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (out) {
      openblasAvailable = true;
      openblasVersion = `Debian libopenblas-dev ${out}`;
    }
  } catch {
    // not installed
  }

  let libxsmmAvailable = false;
  let libxsmmVersion = "UNAVAILABLE";
  try {
    const out = execFileSync("dpkg-query", ["-W", "-f=${Version}", "libxsmm-dev"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (out) {
      libxsmmAvailable = true;
      libxsmmVersion = `Debian libxsmm-dev ${out}`;
    }
  } catch {
    // not installed
  }

  let tasksetAvailable = false;
  try {
    execFileSync("which", ["taskset"], { stdio: ["ignore", "pipe", "ignore"] });
    tasksetAvailable = true;
  } catch {
    tasksetAvailable = false;
  }

  return {
    openblasAvailable,
    openblasVersion,
    libxsmmAvailable,
    libxsmmVersion,
    tasksetAvailable,
    pinnedCore: tasksetAvailable ? M667_PINNED_CORE : null,
  };
}

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function sampleRandomGenome(family: KernelFamily, rng: () => number): KernelGenome {
  return {
    family,
    regBlockM: pick(GENOME_SPACE.regBlockM, rng),
    regBlockN: pick(GENOME_SPACE.regBlockN, rng),
    kUnroll: pick(GENOME_SPACE.kUnroll, rng),
    loopOrder: pick(GENOME_SPACE.loopOrder, rng),
    packB: pick(GENOME_SPACE.packB, rng),
    vectorWidth: pick(GENOME_SPACE.vectorWidth, rng),
    useFma: pick(GENOME_SPACE.useFma, rng),
    prefetchDist: pick(GENOME_SPACE.prefetchDist, rng),
    fuseEpilogue: family === "fused_gemm_bias_relu" ? pick(GENOME_SPACE.fuseEpilogue, rng) : false,
    restrictPtrs: pick(GENOME_SPACE.restrictPtrs, rng),
    compileMode: pick(GENOME_SPACE.compileMode, rng),
  };
}

function mutateGenome(parent: KernelGenome, rng: () => number): KernelGenome {
  const fields = [
    "regBlockM",
    "regBlockN",
    "kUnroll",
    "loopOrder",
    "packB",
    "vectorWidth",
    "useFma",
    "prefetchDist",
    "fuseEpilogue",
    "restrictPtrs",
    "compileMode",
  ] as const;
  const g: Record<string, unknown> = { ...parent };
  const numMutations = rng() < 0.5 ? 1 : 2;
  for (let m = 0; m < numMutations; m += 1) {
    const f = pick(fields, rng);
    if (f === "fuseEpilogue" && parent.family !== "fused_gemm_bias_relu") {
      continue;
    }
    g[f] = pick(GENOME_SPACE[f] as readonly unknown[], rng);
  }
  return g as unknown as KernelGenome;
}

function crossoverGenomes(a: KernelGenome, b: KernelGenome, rng: () => number): KernelGenome {
  return {
    family: a.family,
    regBlockM: rng() < 0.5 ? a.regBlockM : b.regBlockM,
    regBlockN: rng() < 0.5 ? a.regBlockN : b.regBlockN,
    kUnroll: rng() < 0.5 ? a.kUnroll : b.kUnroll,
    loopOrder: rng() < 0.5 ? a.loopOrder : b.loopOrder,
    packB: rng() < 0.5 ? a.packB : b.packB,
    vectorWidth: rng() < 0.5 ? a.vectorWidth : b.vectorWidth,
    useFma: rng() < 0.5 ? a.useFma : b.useFma,
    prefetchDist: rng() < 0.5 ? a.prefetchDist : b.prefetchDist,
    fuseEpilogue:
      a.family === "fused_gemm_bias_relu"
        ? rng() < 0.5
          ? a.fuseEpilogue
          : b.fuseEpilogue
        : false,
    restrictPtrs: rng() < 0.5 ? a.restrictPtrs : b.restrictPtrs,
    compileMode: rng() < 0.5 ? a.compileMode : b.compileMode,
  };
}

function emitSingleCandidateTimerC(genome: KernelGenome, shape: KernelWorkloadShape): string {
  const kernelFn = emitKernelFunctionC(genome, shape, false);
  return `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

${kernelFn}

static double now_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC_RAW, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec * 1e-6;
}

int main(int argc, char **argv) {
  int batch = argc > 1 ? atoi(argv[1]) : ${shape.batchCount};
  int warmup = argc > 2 ? atoi(argv[2]) : 2;
  int trials = argc > 3 ? atoi(argv[3]) : 5;
  size_t nA = (size_t)batch * KM * KK;
  size_t nB = (size_t)batch * KK * KN;
  size_t nC = (size_t)batch * KM * KN;
  double *A = (double *)aligned_alloc(64, ((nA * sizeof(double) + 63) / 64) * 64);
  double *B = (double *)aligned_alloc(64, ((nB * sizeof(double) + 63) / 64) * 64);
  double *C = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);
  double *bias = (double *)aligned_alloc(64, ((KN * sizeof(double) + 63) / 64) * 64);
  for (size_t i = 0; i < nA; ++i) A[i] = ((double)((i * 17 + 3) % 97) - 48.0) * 0.01;
  for (size_t i = 0; i < nB; ++i) B[i] = ((double)((i * 31 + 7) % 89) - 44.0) * 0.01;
  for (int i = 0; i < KN; ++i) bias[i] = ((double)((i * 13 + 1) % 23) - 11.0) * 0.05;

  for (int w = 0; w < warmup; ++w) shiyan_generated_kernel(A, B, C, bias, batch);
  double sink = 0.0;
  for (int t = 0; t < trials; ++t) {
    double t0 = now_ms();
    shiyan_generated_kernel(A, B, C, bias, batch);
    double dt = now_ms() - t0;
    sink += C[t % nC];
    printf("%.6f\\n", dt);
  }
  fprintf(stderr, "sink=%.6f\\n", sink);
  free(A); free(B); free(C); free(bias);
  return 0;
}
`;
}

function runPinned(binPath: string, args: string[], libs: BaselineLibraryInfo): string {
  const env = {
    ...process.env,
    OPENBLAS_NUM_THREADS: "1",
    OMP_NUM_THREADS: "1",
    MKL_NUM_THREADS: "1",
  };
  if (libs.tasksetAvailable && libs.pinnedCore !== null) {
    return execFileSync("taskset", ["-c", String(libs.pinnedCore), binPath, ...args], {
      encoding: "utf8",
      env,
      stdio: ["ignore", "pipe", "ignore"],
    });
  }
  return execFileSync(binPath, args, {
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function evaluateCandidateDuringSearch(
  evalIndex: number,
  genome: KernelGenome,
  shape: KernelWorkloadShape,
  isa: HostIsaInfo,
  libs: BaselineLibraryInfo,
): SearchCandidateRecord {
  const tOracle0 = performance.now();
  const art = compileAndVerifyKernel(genome, shape, false);
  const oracleTotalMs = performance.now() - tOracle0;
  const oracleTestMs = Math.max(0, round6(oracleTotalMs - art.compileMs));

  if (!art.compileOk || !art.oraclePassed || !art.binarySha256) {
    return {
      evalIndex,
      genome,
      genomeSha256: art.genomeSha256,
      sourceSha256: art.sourceSha256,
      binarySha256: art.binarySha256,
      compileOk: art.compileOk,
      oraclePassed: art.oraclePassed,
      rejectionReason: art.rejectionReason ?? "UNKNOWN",
      compileMs: round6(art.compileMs),
      oracleTestMs,
      searchTimingMs: 0,
      medianRunMs: null,
    };
  }

  const workDir = mkdtempSync(path.join(tmpdir(), "shiyan-m667-cand-"));
  try {
    const cPath = path.join(workDir, "timer.c");
    const binPath = path.join(workDir, "timer_bin");
    writeFileSync(cPath, emitSingleCandidateTimerC(genome, shape), "utf8");
    const flags = compilerFlagsForGenome(genome, isa);
    const tComp2 = performance.now();
    execFileSync("gcc", [...flags, cPath, "-o", binPath, "-lm"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const comp2Ms = performance.now() - tComp2;

    const tRun0 = performance.now();
    const out = runPinned(binPath, [String(shape.batchCount), "2", "5"], libs);
    const searchTimingMs = round6(performance.now() - tRun0);
    const samples = out
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((x) => Number.isFinite(x));
    const stats = summarizeSamples(samples, 667 + evalIndex);
    return {
      evalIndex,
      genome,
      genomeSha256: art.genomeSha256,
      sourceSha256: art.sourceSha256,
      binarySha256: art.binarySha256,
      compileOk: true,
      oraclePassed: true,
      rejectionReason: null,
      compileMs: round6(art.compileMs + comp2Ms),
      oracleTestMs,
      searchTimingMs,
      medianRunMs: stats.median,
    };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

export function runRandomSearchArm(
  shape: KernelWorkloadShape,
  seed: number,
  budget: number,
  isa: HostIsaInfo,
  libs: BaselineLibraryInfo,
): SearchArmResult {
  const rng = makeRng(seed ^ 0x51a7);
  const tGen0 = performance.now();
  const seen = new Set<string>();
  const genomes: KernelGenome[] = [];
  while (genomes.length < budget) {
    const g = sampleRandomGenome(shape.family, rng);
    const h = genomeHash(g);
    if (!seen.has(h)) {
      seen.add(h);
      genomes.push(g);
    }
  }
  const generationMs = round6(performance.now() - tGen0);

  const candidates: SearchCandidateRecord[] = [];
  for (let i = 0; i < genomes.length; i += 1) {
    candidates.push(evaluateCandidateDuringSearch(i, genomes[i], shape, isa, libs));
  }
  return summarizeSearchArm("RANDOM_SEARCH_CONTROL", budget, generationMs, candidates);
}

export function runEvolutionarySearchArm(
  shape: KernelWorkloadShape,
  seed: number,
  budget: number,
  isa: HostIsaInfo,
  libs: BaselineLibraryInfo,
): SearchArmResult {
  const rng = makeRng(seed ^ 0x9e37);
  const seen = new Set<string>();
  const candidates: SearchCandidateRecord[] = [];
  let generationMs = 0;

  const initialSeeds: KernelGenome[] = [
    {
      family: shape.family,
      regBlockM: 4,
      regBlockN: 8,
      kUnroll: 4,
      loopOrder: "ikj",
      packB: false,
      vectorWidth: "avx512_512",
      useFma: true,
      prefetchDist: 2,
      fuseEpilogue: shape.family === "fused_gemm_bias_relu",
      restrictPtrs: true,
      compileMode: "o3_native_unroll",
    },
    {
      family: shape.family,
      regBlockM: 6,
      regBlockN: 8,
      kUnroll: 2,
      loopOrder: "ikj",
      packB: false,
      vectorWidth: "avx2_256",
      useFma: true,
      prefetchDist: 1,
      fuseEpilogue: shape.family === "fused_gemm_bias_relu",
      restrictPtrs: true,
      compileMode: "o3_native_unroll",
    },
    {
      family: shape.family,
      regBlockM: 4,
      regBlockN: 4,
      kUnroll: 4,
      loopOrder: "ijk",
      packB: true,
      vectorWidth: "avx512_512",
      useFma: true,
      prefetchDist: 0,
      fuseEpilogue: shape.family === "fused_gemm_bias_relu",
      restrictPtrs: true,
      compileMode: "o3_native",
    },
    {
      family: shape.family,
      regBlockM: 8,
      regBlockN: 16,
      kUnroll: 2,
      loopOrder: "ikj",
      packB: false,
      vectorWidth: "avx512_512",
      useFma: true,
      prefetchDist: 4,
      fuseEpilogue: shape.family === "fused_gemm_bias_relu",
      restrictPtrs: true,
      compileMode: "o3_native_unroll",
    },
  ];

  for (const g of initialSeeds) {
    if (candidates.length >= budget) break;
    seen.add(genomeHash(g));
    candidates.push(evaluateCandidateDuringSearch(candidates.length, g, shape, isa, libs));
  }

  while (candidates.length < budget) {
    const t0 = performance.now();
    const valid = candidates
      .filter((c) => c.oraclePassed && c.medianRunMs !== null)
      .sort((a, b) => (a.medianRunMs ?? 1e9) - (b.medianRunMs ?? 1e9));

    let nextGenome: KernelGenome;
    if (valid.length >= 2) {
      const p1 = valid[0].genome;
      const p2 = valid[Math.min(1, valid.length - 1)].genome;
      nextGenome =
        rng() < 0.45 ? mutateGenome(crossoverGenomes(p1, p2, rng), rng) : mutateGenome(p1, rng);
    } else if (valid.length === 1) {
      nextGenome = mutateGenome(valid[0].genome, rng);
    } else {
      nextGenome = sampleRandomGenome(shape.family, rng);
    }

    let tries = 0;
    while (seen.has(genomeHash(nextGenome)) && tries < 20) {
      nextGenome = mutateGenome(nextGenome, rng);
      tries += 1;
    }
    if (seen.has(genomeHash(nextGenome))) {
      nextGenome = sampleRandomGenome(shape.family, rng);
    }
    seen.add(genomeHash(nextGenome));
    generationMs += performance.now() - t0;

    candidates.push(evaluateCandidateDuringSearch(candidates.length, nextGenome, shape, isa, libs));
  }

  return summarizeSearchArm(
    "SHIYAN_EVOLUTIONARY_SEARCH",
    budget,
    round6(generationMs),
    candidates,
  );
}

function summarizeSearchArm(
  armName: "SHIYAN_EVOLUTIONARY_SEARCH" | "RANDOM_SEARCH_CONTROL",
  budget: number,
  generationMs: number,
  candidates: readonly SearchCandidateRecord[],
): SearchArmResult {
  const valid = candidates
    .filter((c) => c.oraclePassed && c.medianRunMs !== null && c.binarySha256 !== null)
    .sort((a, b) => (a.medianRunMs ?? 1e9) - (b.medianRunMs ?? 1e9));
  if (valid.length === 0) {
    throw new Error(`${armName} produced zero oracle-verified candidates`);
  }
  const best = valid[0];
  const compileMsTotal = round6(candidates.reduce((s, c) => s + c.compileMs, 0));
  const oracleTestMsTotal = round6(candidates.reduce((s, c) => s + c.oracleTestMs, 0));
  const searchTimingMsTotal = round6(candidates.reduce((s, c) => s + c.searchTimingMs, 0));
  const totalSearchCostMs = round6(
    generationMs + compileMsTotal + oracleTestMsTotal + searchTimingMsTotal,
  );
  return {
    armName,
    budget,
    evaluatedCount: candidates.length,
    oraclePassedCount: valid.length,
    rejectedCount: candidates.length - valid.length,
    generationMs,
    compileMsTotal,
    oracleTestMsTotal,
    searchTimingMsTotal,
    totalSearchCostMs,
    bestGenome: best.genome,
    bestGenomeSha256: best.genomeSha256,
    bestSourceSha256: best.sourceSha256,
    bestBinarySha256: best.binarySha256!,
    bestSearchMedianMs: best.medianRunMs!,
    candidates,
  };
}

export function runInterleavedComparison(
  shape: KernelWorkloadShape,
  evoGenome: KernelGenome,
  randGenome: KernelGenome,
  isa: HostIsaInfo,
  libs: BaselineLibraryInfo,
  sweepSeed: number,
  warmupTrials: number = M667_WARMUP_TRIALS,
  measuredTrials: number = M667_MEASURED_TRIALS,
): InterleavedSweepResult {
  const workDir = mkdtempSync(path.join(tmpdir(), "shiyan-m667-interleaved-"));
  try {
    const evoSrc = emitKernelFunctionC(evoGenome, shape, false).replace(
      "void shiyan_generated_kernel(",
      "void shiyan_evo_kernel(",
    );
    const randSrc = emitKernelFunctionC(randGenome, shape, false).replace(
      "void shiyan_generated_kernel(",
      "void shiyan_rand_kernel(",
    );
    const evoC = path.join(workDir, "evo.c");
    const randC = path.join(workDir, "rand.c");
    const evoO = path.join(workDir, "evo.o");
    const randO = path.join(workDir, "rand.o");
    writeFileSync(evoC, evoSrc, "utf8");
    writeFileSync(randC, randSrc, "utf8");
    execFileSync("gcc", [...compilerFlagsForGenome(evoGenome, isa), "-c", evoC, "-o", evoO]);
    execFileSync("gcc", [...compilerFlagsForGenome(randGenome, isa), "-c", randC, "-o", randO]);

    const isFused = shape.family === "fused_gemm_bias_relu" ? 1 : 0;
    const harnessC = `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <time.h>
#ifdef HAVE_OPENBLAS
#include <cblas.h>
#endif
#ifdef HAVE_LIBXSMM
#include <libxsmm.h>
#endif

#define HM ${shape.m}
#define HN ${shape.n}
#define HK ${shape.k}
#define IS_FUSED ${isFused}

extern void shiyan_evo_kernel(const double *A, const double *B, double *C, const double *bias, int batch);
extern void shiyan_rand_kernel(const double *A, const double *B, double *C, const double *bias, int batch);

static double now_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC_RAW, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec * 1e-6;
}

static void apply_epilogue(double *restrict C_all, const double *restrict bias, int batch) {
#if IS_FUSED
  for (int b = 0; b < batch; ++b) {
    double *C = C_all + (size_t)b * HM * HN;
    for (int i = 0; i < HM; ++i) {
      for (int j = 0; j < HN; ++j) {
        double v = C[i * HN + j] + bias[j];
        C[i * HN + j] = v > 0.0 ? v : 0.0;
      }
    }
  }
#else
  (void)C_all; (void)bias; (void)batch;
#endif
}

static void baseline_plain_c(const double *restrict A_all, const double *restrict B_all, double *restrict C_all, const double *restrict bias, int batch) {
  for (int b = 0; b < batch; ++b) {
    const double *A = A_all + (size_t)b * HM * HK;
    const double *B = B_all + (size_t)b * HK * HN;
    double *C = C_all + (size_t)b * HM * HN;
    for (int i = 0; i < HM; ++i) {
      for (int j = 0; j < HN; ++j) C[i * HN + j] = 0.0;
      for (int k = 0; k < HK; ++k) {
        double aik = A[i * HK + k];
        for (int j = 0; j < HN; ++j) {
          C[i * HN + j] += aik * B[k * HN + j];
        }
      }
    }
  }
  apply_epilogue(C_all, bias, batch);
}

#ifdef HAVE_OPENBLAS
static void baseline_openblas(const double *A_all, const double *B_all, double *C_all, const double *bias, int batch,
                              const double **A_ptrs, const double **B_ptrs, double **C_ptrs) {
  CBLAS_TRANSPOSE transA[1] = { CblasNoTrans };
  CBLAS_TRANSPOSE transB[1] = { CblasNoTrans };
  int m_arr[1] = { HM };
  int n_arr[1] = { HN };
  int k_arr[1] = { HK };
  double alpha[1] = { 1.0 };
  double beta[1] = { 0.0 };
  int lda[1] = { HK };
  int ldb[1] = { HN };
  int ldc[1] = { HN };
  int grp[1] = { batch };
  cblas_dgemm_batch(CblasRowMajor, transA, transB, m_arr, n_arr, k_arr,
                    alpha, A_ptrs, lda, B_ptrs, ldb, beta, C_ptrs, ldc, 1, grp);
  apply_epilogue(C_all, bias, batch);
}
#endif

#ifdef HAVE_LIBXSMM
static void baseline_libxsmm(const double *A_all, const double *B_all, double *C_all, const double *bias, int batch,
                             libxsmm_dmmfunction fn) {
  for (int b = 0; b < batch; ++b) {
    const double *A = A_all + (size_t)b * HM * HK;
    const double *B = B_all + (size_t)b * HK * HN;
    double *C = C_all + (size_t)b * HM * HN;
    fn(B, A, C);
  }
  apply_epilogue(C_all, bias, batch);
}
#endif

int main(void) {
  const int batch = ${shape.batchCount};
  const int warmup = ${warmupTrials};
  const int trials = ${measuredTrials};
  size_t nA = (size_t)batch * HM * HK;
  size_t nB = (size_t)batch * HK * HN;
  size_t nC = (size_t)batch * HM * HN;

  double *A = (double *)aligned_alloc(64, ((nA * sizeof(double) + 63) / 64) * 64);
  double *B = (double *)aligned_alloc(64, ((nB * sizeof(double) + 63) / 64) * 64);
  double *bias = (double *)aligned_alloc(64, ((HN * sizeof(double) + 63) / 64) * 64);
  double *C_ref = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);
  double *C_tmp = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);

  for (size_t i = 0; i < nA; ++i) A[i] = ((double)((i * 19 + 5) % 97) - 48.0) * 0.013;
  for (size_t i = 0; i < nB; ++i) B[i] = ((double)((i * 29 + 11) % 89) - 44.0) * 0.017;
  for (int i = 0; i < HN; ++i) bias[i] = ((double)((i * 13 + 3) % 23) - 11.0) * 0.05;

#ifdef HAVE_OPENBLAS
  openblas_set_num_threads(1);
  const double **A_ptrs = (const double **)malloc((size_t)batch * sizeof(double *));
  const double **B_ptrs = (const double **)malloc((size_t)batch * sizeof(double *));
  double **C_ptrs = (double **)malloc((size_t)batch * sizeof(double *));
  for (int b = 0; b < batch; ++b) {
    A_ptrs[b] = A + (size_t)b * HM * HK;
    B_ptrs[b] = B + (size_t)b * HK * HN;
    C_ptrs[b] = C_tmp + (size_t)b * HM * HN;
  }
#endif

#ifdef HAVE_LIBXSMM
  libxsmm_init();
  const double alpha_x = 1.0, beta_x = 0.0;
  const int flags_x = LIBXSMM_GEMM_FLAGS('N', 'N');
  libxsmm_dmmfunction xsmm_fn = libxsmm_dmmdispatch(HN, HM, HK, NULL, NULL, NULL, &alpha_x, &beta_x, &flags_x, NULL);
#endif

  baseline_plain_c(A, B, C_ref, bias, batch);

  double max_diff = 0.0;
  #define CHECK_DIFF() do { \
    for (size_t idx = 0; idx < nC; ++idx) { \
      double d = fabs(C_tmp[idx] - C_ref[idx]); \
      if (d > max_diff) max_diff = d; \
    } \
  } while (0)

  shiyan_evo_kernel(A, B, C_tmp, bias, batch); CHECK_DIFF();
  shiyan_rand_kernel(A, B, C_tmp, bias, batch); CHECK_DIFF();
#ifdef HAVE_OPENBLAS
  baseline_openblas(A, B, C_tmp, bias, batch, A_ptrs, B_ptrs, C_ptrs); CHECK_DIFF();
#endif
#ifdef HAVE_LIBXSMM
  if (xsmm_fn) { baseline_libxsmm(A, B, C_tmp, bias, batch, xsmm_fn); CHECK_DIFF(); }
#endif

  enum { ARM_PLAIN = 0, ARM_OPENBLAS, ARM_LIBXSMM, ARM_EVO, ARM_RAND, ARM_AA_L, ARM_AA_R, ARM_COUNT };
  const char *names[ARM_COUNT] = {
    "plain_c_o3_native", "openblas_batched", "libxsmm_jit", "evo_winner", "rand_winner", "aa_left", "aa_right"
  };

  printf("MAX_DIFF %.12e\\n", max_diff);
  for (int s = 0; s < warmup + trials; ++s) {
    for (int step = 0; step < ARM_COUNT; ++step) {
      int arm = (step + s) % ARM_COUNT;
      double t0 = now_ms();
      int ran = 1;
      switch (arm) {
        case ARM_PLAIN:
          baseline_plain_c(A, B, C_tmp, bias, batch);
          break;
        case ARM_OPENBLAS:
#ifdef HAVE_OPENBLAS
          baseline_openblas(A, B, C_tmp, bias, batch, A_ptrs, B_ptrs, C_ptrs);
#else
          ran = 0;
#endif
          break;
        case ARM_LIBXSMM:
#ifdef HAVE_LIBXSMM
          if (xsmm_fn) baseline_libxsmm(A, B, C_tmp, bias, batch, xsmm_fn);
          else ran = 0;
#else
          ran = 0;
#endif
          break;
        case ARM_EVO:
          shiyan_evo_kernel(A, B, C_tmp, bias, batch);
          break;
        case ARM_RAND:
          shiyan_rand_kernel(A, B, C_tmp, bias, batch);
          break;
        case ARM_AA_L:
        case ARM_AA_R:
#ifdef HAVE_LIBXSMM
          if (xsmm_fn) baseline_libxsmm(A, B, C_tmp, bias, batch, xsmm_fn);
          else baseline_plain_c(A, B, C_tmp, bias, batch);
#else
          baseline_plain_c(A, B, C_tmp, bias, batch);
#endif
          break;
      }
      double dt = now_ms() - t0;
      if (ran && s >= warmup) {
        printf("SAMPLE %s %.6f\\n", names[arm], dt);
      }
    }
  }

#ifdef HAVE_LIBXSMM
  libxsmm_finalize();
#endif
#ifdef HAVE_OPENBLAS
  free(A_ptrs); free(B_ptrs); free(C_ptrs);
#endif
  free(A); free(B); free(bias); free(C_ref); free(C_tmp);
  return 0;
}
`;

    const hPath = path.join(workDir, "harness.c");
    const hBin = path.join(workDir, "harness");
    writeFileSync(hPath, harnessC, "utf8");

    const gccArgs = ["-O3", "-std=c11", "-march=native", hPath, evoO, randO, "-o", hBin];
    if (libs.openblasAvailable) gccArgs.push("-DHAVE_OPENBLAS", "-lopenblas");
    if (libs.libxsmmAvailable) gccArgs.push("-DHAVE_LIBXSMM", "-lxsmm");
    gccArgs.push("-lm");
    execFileSync("gcc", gccArgs, { stdio: ["ignore", "pipe", "pipe"] });

    const out = runPinned(hBin, [], libs);
    const armSamples: Record<string, number[]> = {};
    let maxDiff = 0;
    for (const line of out.trim().split("\n")) {
      if (line.startsWith("MAX_DIFF ")) {
        maxDiff = Number(line.slice("MAX_DIFF ".length).trim());
      } else if (line.startsWith("SAMPLE ")) {
        const parts = line.split(/\s+/);
        const name = parts[1];
        const val = Number(parts[2]);
        if (!armSamples[name]) armSamples[name] = [];
        armSamples[name].push(val);
      }
    }
    const armStats: Record<string, SampleStats> = {};
    let idx = 0;
    for (const [k, vals] of Object.entries(armSamples)) {
      armStats[k] = summarizeSamples(vals, sweepSeed + idx * 17);
      idx += 1;
    }

    return {
      armSamplesMs: armSamples,
      armStats,
      oracleChecksumsMatch: maxDiff < 1e-9,
      maxOracleDiffVsBaseline: maxDiff,
    };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

export function evaluatePromotion(
  candPrimary: SampleStats,
  refPrimary: SampleStats,
  candConfirm: SampleStats,
  refConfirm: SampleStats,
): PromotionEvaluation {
  const checkOne = (cand: SampleStats, ref: SampleStats) => {
    const deltaPct = ref.median > 0 ? round6(((ref.median - cand.median) / ref.median) * 100) : 0;
    const exceedsFloor =
      ref.median > 0 && (ref.median - cand.median) / ref.median > M667_NOISE_FLOOR_RELATIVE;
    const madBand = Math.max(cand.mad, ref.mad);
    const exceedsMad = ref.median - cand.median > madBand;
    const ciDisjoint = cand.ciHigh < ref.ciLow;
    const promoted = exceedsFloor && exceedsMad && ciDisjoint;
    return { deltaPct, exceedsFloor, exceedsMad, ciDisjoint, promoted };
  };

  const p = checkOne(candPrimary, refPrimary);
  const c = checkOne(candConfirm, refConfirm);

  if (p.promoted && c.promoted) {
    return {
      verdict: "PROMOTED",
      reason: "BEAT_BASELINE_BEYOND_3PCT_MAD_AND_CI_IN_BOTH_RUNS",
      primaryDeltaPct: p.deltaPct,
      confirmDeltaPct: c.deltaPct,
      primaryExceedsFloor: p.exceedsFloor,
      primaryExceedsMad: p.exceedsMad,
      primaryCiDisjoint: p.ciDisjoint,
      confirmAgreed: true,
    };
  }
  if (p.promoted !== c.promoted) {
    return {
      verdict: "INCONCLUSIVE",
      reason: "PRIMARY_AND_CONFIRMATION_RUNS_DISAGREED",
      primaryDeltaPct: p.deltaPct,
      confirmDeltaPct: c.deltaPct,
      primaryExceedsFloor: p.exceedsFloor,
      primaryExceedsMad: p.exceedsMad,
      primaryCiDisjoint: p.ciDisjoint,
      confirmAgreed: false,
    };
  }
  return {
    verdict: "NOT_PROMOTED",
    reason:
      p.deltaPct <= 0
        ? "NO_SPEEDUP_OVER_BEST_BASELINE"
        : !p.exceedsFloor
          ? "INSIDE_3PCT_NOISE_FLOOR"
          : !p.ciDisjoint
            ? "BOOTSTRAP_CI_OVERLAP"
            : "INSIDE_MAD_BAND",
    primaryDeltaPct: p.deltaPct,
    confirmDeltaPct: c.deltaPct,
    primaryExceedsFloor: p.exceedsFloor,
    primaryExceedsMad: p.exceedsMad,
    primaryCiDisjoint: p.ciDisjoint,
    confirmAgreed: true,
  };
}

export function computeBreakEvenRuns(
  searchCostMs: number,
  baselineMedianMs: number,
  candidateMedianMs: number,
  verdict: Verdict,
): number | "NEVER" {
  if (verdict !== "PROMOTED") return "NEVER";
  const savingPerRunMs = baselineMedianMs - candidateMedianMs;
  if (savingPerRunMs <= 0) return "NEVER";
  return Math.ceil(searchCostMs / savingPerRunMs);
}

export function runMeasuredKernelSearchForWorkload(
  shape: KernelWorkloadShape,
  seed: number,
  budget: number = M667_SEARCH_BUDGET,
): WorkloadMeasuredComparison {
  const isa = detectHostIsa();
  const libs = detectBaselineLibraries();

  const evolutionaryArm = runEvolutionarySearchArm(shape, seed, budget, isa, libs);
  const randomArm = runRandomSearchArm(shape, seed + 1009, budget, isa, libs);

  const primary = runInterleavedComparison(
    shape,
    evolutionaryArm.bestGenome,
    randomArm.bestGenome,
    isa,
    libs,
    seed + 2017,
  );
  if (!primary.oracleChecksumsMatch) {
    throw new Error(`Cross-arm oracle mismatch on ${shape.workloadId}: ${primary.maxOracleDiffVsBaseline}`);
  }

  const confirm = runInterleavedComparison(
    shape,
    evolutionaryArm.bestGenome,
    randomArm.bestGenome,
    isa,
    libs,
    seed + 3037,
  );
  if (!confirm.oracleChecksumsMatch) {
    throw new Error(`Confirmation oracle mismatch on ${shape.workloadId}: ${confirm.maxOracleDiffVsBaseline}`);
  }

  const baselineIds: BaselineId[] = ["plain_c_o3_native"];
  if (primary.armStats["openblas_batched"]) baselineIds.push("openblas_batched");
  if (primary.armStats["libxsmm_jit"]) baselineIds.push("libxsmm_jit");

  let bestBaselineId: BaselineId = baselineIds[0];
  for (const id of baselineIds) {
    if (primary.armStats[id].median < primary.armStats[bestBaselineId].median) {
      bestBaselineId = id;
    }
  }

  const allBaselinesPrimary: Record<string, SampleStats> = {};
  for (const id of baselineIds) {
    allBaselinesPrimary[id] = primary.armStats[id];
  }

  const bestBaseP = primary.armStats[bestBaselineId];
  const bestBaseC = confirm.armStats[bestBaselineId];
  const evoP = primary.armStats["evo_winner"];
  const evoC = confirm.armStats["evo_winner"];
  const randP = primary.armStats["rand_winner"];
  const randC = confirm.armStats["rand_winner"];

  const evoVsBase = evaluatePromotion(evoP, bestBaseP, evoC, bestBaseC);
  const randVsBase = evaluatePromotion(randP, bestBaseP, randC, bestBaseC);
  const evoVsRand = evaluatePromotion(evoP, randP, evoC, randC);

  const aaL = primary.armStats["aa_left"];
  const aaR = primary.armStats["aa_right"];
  const aaEval = evaluatePromotion(aaL, aaR, confirm.armStats["aa_left"], confirm.armStats["aa_right"]);

  return {
    workload: shape,
    bestBaselineId,
    allBaselinesPrimary,
    bestBaselinePrimary: bestBaseP,
    bestBaselineConfirm: bestBaseC,
    aaTestPrimary: {
      left: aaL,
      right: aaR,
      deltaPct: aaEval.primaryDeltaPct,
      falsePositivePromoted: aaEval.verdict === "PROMOTED",
    },
    evolutionaryArm,
    randomArm,
    evolutionaryPrimary: evoP,
    evolutionaryConfirm: evoC,
    randomPrimary: randP,
    randomConfirm: randC,
    evolutionaryVsBestBaseline: evoVsBase,
    randomVsBestBaseline: randVsBase,
    evolutionaryVsRandom: evoVsRand,
    evolutionaryBreakEvenRuns: computeBreakEvenRuns(
      evolutionaryArm.totalSearchCostMs,
      bestBaseP.median,
      evoP.median,
      evoVsBase.verdict,
    ),
    randomBreakEvenRuns: computeBreakEvenRuns(
      randomArm.totalSearchCostMs,
      bestBaseP.median,
      randP.median,
      randVsBase.verdict,
    ),
    rawSamples: {
      primary: primary.armSamplesMs,
      confirm: confirm.armSamplesMs,
    },
  };
}

export function m667PolicySnapshot(): {
  readonly milestone: typeof M667_MILESTONE;
  readonly searchBudget: number;
  readonly warmupTrials: number;
  readonly measuredTrials: number;
  readonly noiseFloorRelative: number;
  readonly requiresNonOverlapping95Ci: true;
  readonly requiresExceedMadBand: true;
  readonly requiresSecondConfirmationRun: true;
  readonly bestBaselineSelection: "LOWEST_PRIMARY_MEDIAN_PER_WORKLOAD";
  readonly policySha256: string;
} {
  const core = {
    milestone: M667_MILESTONE,
    searchBudget: M667_SEARCH_BUDGET,
    warmupTrials: M667_WARMUP_TRIALS,
    measuredTrials: M667_MEASURED_TRIALS,
    noiseFloorRelative: M667_NOISE_FLOOR_RELATIVE,
    requiresNonOverlapping95Ci: true as const,
    requiresExceedMadBand: true as const,
    requiresSecondConfirmationRun: true as const,
    bestBaselineSelection: "LOWEST_PRIMARY_MEDIAN_PER_WORKLOAD" as const,
  };
  return {
    ...core,
    policySha256: sha256Hex(JSON.stringify(core)),
  };
}

export { mad };
