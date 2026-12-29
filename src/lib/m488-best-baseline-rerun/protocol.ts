/**
 * M488 best-available-baseline rerun protocol.
 *
 * Descriptive name only: this is not a new numbered milestone. M488's sealed
 * proof and digests are not modified. Measurement rules follow PR #680 / M655:
 * freeze before held-out seed, A/A noise floor, interleaved fresh processes,
 * bootstrap confidence intervals, confirmation agreement, and charged learning.
 */
import { createHash, randomInt } from "node:crypto";
import type { CpuFamilyId } from "../execution-protocol/contract";
import type { WorkloadInput } from "../aethel-v1/workloads";
import { CPU_STRATEGIES } from "../execution-protocol/cpu-kernels";

export const RERUN_ID = "m488-best-baseline-rerun" as const;
export const RERUN_CONTRACT = "shiyan.m488-best-baseline-rerun/1" as const;
export const NOISE_FLOOR_RELATIVE = 0.03 as const;
export const MEASURED_TRIALS = 9 as const;
export const CONFIRMATION_TRIALS = 9 as const;
export const AA_TRIALS = 9 as const;
export const WARMUP_IN_PROCESS = 2 as const;
export const THREAD_COUNT = 1 as const;
export const SEARCH_REPEATS_TUNING = 5 as const;

export const GPU_TPU_STATUS = "NOT_AVAILABLE" as const;
export const CUSTOMER_SAVINGS_STATUS = "UNMEASURED_UNTIL_CUSTOMER_RUN" as const;

export type LanguageClass = "javascript" | "native";
export type ArmId =
  | "SCALAR_BASELINE"
  | "BEST_SAME_LANGUAGE"
  | "BEST_NATIVE"
  | "SHIYAN_COLD"
  | "SHIYAN_EXPERIENCED";
export type SurvivalVerdict = "SURVIVES" | "DOES_NOT_SURVIVE" | "INCONCLUSIVE" | "TIE";
export type Split = "TUNING" | "HELD_OUT" | "M488_REPRODUCTION";

export interface SampleStats {
  readonly n: number;
  readonly median: number;
  readonly ciLow: number;
  readonly ciHigh: number;
  readonly mad: number;
}

export interface WorkloadSpec {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly split: Split;
  readonly originalM488Id: string | null;
  readonly label: string;
}

export interface BaselineRecord {
  readonly familyId: CpuFamilyId;
  readonly scalarStrategyId: string;
  readonly bestSameLanguageId: string;
  readonly bestNativeId: string;
  readonly sameLanguageCandidates: readonly string[];
  readonly nativeCandidates: readonly string[];
  readonly chosenOn: "TUNING";
}

export interface ExperienceEntry {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly strategyId: string;
  readonly language: LanguageClass;
  readonly tuningMedianCpuMs: number;
}

export interface SealedMemory {
  readonly memoryId: "M488_RERUN_TUNING_MEMORY";
  readonly populatedFromHeldOut: false;
  readonly entries: readonly ExperienceEntry[];
  readonly tuningWorkloadIds: readonly string[];
  readonly buildCostCpuMs: number;
  readonly memorySha256: string;
}

export interface FreezeBundle {
  readonly policySha256: string;
  readonly memorySha256: string;
  readonly baselinesSha256: string;
  readonly freezeBundleSha256: string;
  readonly frozenAtIso: string;
}

export const ORIGINAL_M488_WORKLOADS: readonly Omit<WorkloadSpec, "seed" | "split">[] = Object.freeze([
  { workloadId: "orig-int-sort", familyId: "int-sort", size: 8192, originalM488Id: "m488-int-sort-win", label: "Integer sort n=8192" },
  { workloadId: "orig-int-matmul", familyId: "int-matmul", size: 224, originalM488Id: "m488-int-matmul-win", label: "Integer matmul n=224" },
  { workloadId: "orig-int-gram", familyId: "int-gram", size: 224, originalM488Id: "m488-int-gram-win", label: "Integer Gram n=224" },
  { workloadId: "orig-modp-convolution", familyId: "modp-convolution", size: 1024, originalM488Id: "m488-modp-convolution-win", label: "Modular convolution n=1024" },
  { workloadId: "orig-modp-poly-square", familyId: "modp-poly-square", size: 1024, originalM488Id: "m488-modp-poly-square-win", label: "Modular polynomial square n=1024" },
  { workloadId: "orig-int-matmul-ood", familyId: "int-matmul", size: 48, originalM488Id: "m488-int-matmul-ood-nonwin", label: "Integer matmul OOD n=48" },
]);

export const LARGER_SIZES: Readonly<Record<string, number>> = Object.freeze({
  "orig-int-sort": 65536,
  "orig-int-matmul": 384,
  "orig-int-gram": 384,
  "orig-modp-convolution": 2048,
  "orig-modp-poly-square": 2048,
  "orig-int-matmul-ood": 96,
});

export const M488_REPRODUCTION_SEEDS: Readonly<Record<string, number>> = Object.freeze({
  "m488-int-sort-win": 48801,
  "m488-int-matmul-win": 48802,
  "m488-int-gram-win": 48803,
  "m488-modp-convolution-win": 48804,
  "m488-modp-poly-square-win": 48805,
  "m488-int-matmul-ood-nonwin": 49901,
});

export const PUBLISHED_M488_GAINS_OBSERVED: Readonly<Record<string, number>> = Object.freeze({
  "m488-int-sort-win": 70.42,
  "m488-modp-convolution-win": 53.66,
  "m488-modp-poly-square-win": 50.25,
  "m488-int-matmul-win": 17.12,
  "m488-int-gram-win": 8.47,
});

export const SAME_LANGUAGE_CANDIDATES: Readonly<Record<CpuFamilyId, readonly string[]>> = Object.freeze({
  "int-sort": Object.freeze(["typed_native_sort", "partitioned_radix", "comparator_sort"]),
  "int-matmul": Object.freeze(["strided_reduced", "transpose_contiguous", "blocked_cache_tiled"]),
  "int-gram": Object.freeze(["strided_reduced", "transpose_contiguous", "blocked_cache_tiled"]),
  "modp-convolution": Object.freeze(["partitioned_karatsuba32", "partitioned_karatsuba64", "js_ntt_three_prime"]),
  "modp-poly-square": Object.freeze(["partitioned_karatsuba32", "partitioned_karatsuba64", "js_ntt_three_prime"]),
});

export const NATIVE_CANDIDATES: Readonly<Record<CpuFamilyId, readonly string[]>> = Object.freeze({
  "int-sort": Object.freeze(["native_std_sort", "native_radix", "native_qsort"]),
  "int-matmul": Object.freeze(["native_blocked_int32", "openblas_dgemm_exact"]),
  "int-gram": Object.freeze(["native_blocked_int32", "openblas_dgemm_exact"]),
  "modp-convolution": Object.freeze(["flint_nmod_poly_mul", "ntl_zz_pX_mul"]),
  "modp-poly-square": Object.freeze(["flint_nmod_poly_mul", "ntl_zz_pX_mul"]),
});

export const BASELINE_PROVENANCE = Object.freeze({
  typed_native_sort: {
    name: "V8 TypedArray.prototype.sort numeric",
    version: "Node/V8 bundled with the measurement process",
    licence: "V8 BSD-style",
    why: "Best practical same-language integer sort on this host; already in the M488 catalog as typed_native_sort.",
  },
  partitioned_radix: {
    name: "M488 4-pass 8-bit LSD radix sort",
    version: "in-repo cpu-kernels",
    licence: "repository licence",
    why: "Linear-time same-language candidate for 32-bit keys.",
  },
  js_ntt_three_prime: {
    name: "JavaScript three-prime NTT with CRT",
    version: "this rerun",
    licence: "repository licence",
    why: "MOD_P-1 is not highly 2-adic, so a same-language exact convolution uses three NTT-friendly primes.",
  },
  native_std_sort: {
    name: "libstdc++ std::sort on int32",
    version: "gcc 13 libstdc++",
    licence: "GPL-3 with GCC Runtime Library Exception",
    why: "Vectorized comparison sort from the host C++ standard library, one thread.",
  },
  native_radix: {
    name: "C++ 4-pass 8-bit LSD radix sort",
    version: "this rerun",
    licence: "repository licence",
    why: "Native linear-time integer sort.",
  },
  native_qsort: {
    name: "C qsort",
    version: "glibc",
    licence: "LGPL-2.1+",
    why: "Host libc comparison sort.",
  },
  native_blocked_int32: {
    name: "C++ 32x32 blocked int32 GEMM wrapping mod 2^32",
    version: "this rerun",
    licence: "repository licence",
    why: "Same-width integer kernel without floating-point conversion.",
  },
  openblas_dgemm_exact: {
    name: "OpenBLAS dgemm, float64, 1 thread, then wrap to int32",
    version: "OpenBLAS 0.3.26",
    licence: "BSD-3-Clause",
    why: "Best practical dense GEMM on this host. Inputs lie in [-50000,50000], so each product and the n-term sum are integers exactly representable in float64 for the sizes used; wrapping the exact sum mod 2^32 matches Math.imul accumulation.",
  },
  flint_nmod_poly_mul: {
    name: "FLINT nmod_poly_mul",
    version: "FLINT 3.0.1",
    licence: "LGPL-3.0+",
    why: "Production modular polynomial multiplication over nmod; equivalent NTT-class baseline to FLINT/NTL as requested.",
  },
  ntl_zz_pX_mul: {
    name: "NTL zz_pX multiplication",
    version: "NTL 11.5.1",
    licence: "LGPL-2.1+",
    why: "Independent optimized modular polynomial multiply used as a native candidate alongside FLINT.",
  },
});

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(record[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function round6(x: number): number {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function mad(values: readonly number[]): number {
  const m = median(values);
  return median(values.map((v) => Math.abs(v - m)));
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function bootstrapMedianCi(values: readonly number[], seed: number, draws = 400): { low: number; high: number } {
  if (values.length === 0) return { low: Number.NaN, high: Number.NaN };
  const rng = mulberry32(seed);
  const stats: number[] = [];
  for (let d = 0; d < draws; d += 1) {
    const sample: number[] = [];
    for (let i = 0; i < values.length; i += 1) sample.push(values[Math.floor(rng() * values.length)]!);
    stats.push(median(sample));
  }
  stats.sort((a, b) => a - b);
  return {
    low: stats[Math.floor(0.025 * (stats.length - 1))]!,
    high: stats[Math.floor(0.975 * (stats.length - 1))]!,
  };
}

export function summarizeSamples(values: readonly number[], seed: number): SampleStats {
  const ci = bootstrapMedianCi(values, seed);
  return {
    n: values.length,
    median: round6(median(values)),
    ciLow: round6(ci.low),
    ciHigh: round6(ci.high),
    mad: round6(mad(values)),
  };
}

export function decideComparison(input: {
  readonly baseline: SampleStats;
  readonly candidate: SampleStats;
  readonly oracleMatched: boolean;
  readonly sameStrategy: boolean;
}): { verdict: SurvivalVerdict; relativeImprovement: number; reason: string } {
  if (!input.oracleMatched) {
    return { verdict: "DOES_NOT_SURVIVE", relativeImprovement: 0, reason: "ORACLE_MISMATCH" };
  }
  if (input.sameStrategy) {
    return { verdict: "TIE", relativeImprovement: 0, reason: "IDENTICAL_STRATEGY_IS_TIE_NOT_WIN" };
  }
  const base = input.baseline.median;
  const cand = input.candidate.median;
  const relativeImprovement = base > 0 ? (base - cand) / base : 0;
  const noise = Math.max(NOISE_FLOOR_RELATIVE * base, 1.4826 * (input.baseline.mad + input.candidate.mad));
  const ciOverlap = !(input.candidate.ciHigh < input.baseline.ciLow || input.baseline.ciHigh < input.candidate.ciLow);
  if (Math.abs(base - cand) <= noise || ciOverlap) {
    return { verdict: "INCONCLUSIVE", relativeImprovement: round6(relativeImprovement), reason: "WITHIN_NOISE_OR_CI_OVERLAP" };
  }
  if (cand < base) {
    return { verdict: "SURVIVES", relativeImprovement: round6(relativeImprovement), reason: "MEDIAN_BELOW_BASELINE_OUTSIDE_NOISE" };
  }
  return { verdict: "DOES_NOT_SURVIVE", relativeImprovement: round6(relativeImprovement), reason: "CANDIDATE_SLOWER_THAN_BASELINE" };
}

export function reconcileRepeatability(primary: SurvivalVerdict, confirmation: SurvivalVerdict): SurvivalVerdict {
  if (primary === confirmation) return primary;
  if (primary === "TIE" && confirmation === "TIE") return "TIE";
  return "INCONCLUSIVE";
}

export function breakEvenNStar(learningCost: number, perRunSaving: number): number | null {
  if (!(perRunSaving > 0) || !Number.isFinite(learningCost)) return null;
  return Math.floor(learningCost / perRunSaving) + 1;
}

export function scalarStrategyId(familyId: CpuFamilyId): string {
  const found = CPU_STRATEGIES[familyId].find((s) => s.kind === "baseline_scalar");
  if (!found) throw new Error("missing scalar baseline for " + familyId);
  return found.strategyId;
}

export function languageOf(strategyId: string): LanguageClass {
  if (
    strategyId.startsWith("native_") ||
    strategyId.startsWith("openblas_") ||
    strategyId.startsWith("flint_") ||
    strategyId.startsWith("ntl_")
  ) {
    return "native";
  }
  return "javascript";
}

export function shiyanCatalog(familyId: CpuFamilyId, offerBestAvailable: boolean): readonly string[] {
  const original = CPU_STRATEGIES[familyId].map((s) => s.strategyId);
  if (!offerBestAvailable) return original;
  const extra = [...SAME_LANGUAGE_CANDIDATES[familyId], ...NATIVE_CANDIDATES[familyId]];
  return Object.freeze([...new Set([...original, ...extra])]);
}

export function serializeInput(familyId: CpuFamilyId, input: WorkloadInput): Buffer {
  const chunks: Buffer[] = [];
  const header = Buffer.alloc(16);
  header.write("M488IN01", 0, 8, "ascii");
  const familyCode =
    familyId === "int-sort" ? 0 : familyId === "int-matmul" ? 1 : familyId === "int-gram" ? 2 : familyId === "modp-convolution" ? 3 : 4;
  header.writeUInt32LE(familyCode, 8);
  const n =
    input.kind === "vector"
      ? input.data.length
      : input.kind === "matrix" || input.kind === "matrix-pair"
        ? input.n
        : input.kind === "poly"
          ? input.a.length
          : input.a.length;
  header.writeUInt32LE(n, 12);
  chunks.push(header);
  const pushArr = (arr: Int32Array) => {
    chunks.push(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
  };
  if (input.kind === "vector") pushArr(input.data);
  else if (input.kind === "matrix-pair") {
    pushArr(input.a);
    pushArr(input.b);
  } else if (input.kind === "matrix") pushArr(input.a);
  else if (input.kind === "poly-pair") {
    pushArr(input.a);
    pushArr(input.b);
  } else if (input.kind === "poly") pushArr(input.a);
  else throw new Error("unsupported input kind");
  return Buffer.concat(chunks);
}

export function deserializeOutput(buf: Buffer): Int32Array {
  if (buf.length < 12 || buf.subarray(0, 8).toString("ascii") !== "M488OUT1") {
    throw new Error("malformed output buffer");
  }
  const len = buf.readUInt32LE(8);
  const bytes = buf.subarray(12, 12 + len * 4);
  const out = new Int32Array(len);
  Buffer.from(out.buffer).set(bytes);
  return out;
}

export function sealMemory(body: Omit<SealedMemory, "memorySha256">): SealedMemory {
  return { ...body, memorySha256: sha256Json(body) };
}

export function drawHeldOutSeed(): number {
  return randomInt(1, 0x7fffffff);
}

export function heldOutFromSeed(seed: number): readonly WorkloadSpec[] {
  const original = ORIGINAL_M488_WORKLOADS.map((w) =>
    Object.freeze({
      ...w,
      workloadId: "heldout-" + w.workloadId + "-seed" + String(seed),
      seed,
      split: "HELD_OUT" as const,
    }),
  );
  const larger = ORIGINAL_M488_WORKLOADS.map((w) =>
    Object.freeze({
      workloadId: "heldout-large-" + w.familyId + "-n" + String(LARGER_SIZES[w.workloadId]) + "-seed" + String(seed),
      familyId: w.familyId,
      size: LARGER_SIZES[w.workloadId]!,
      seed,
      split: "HELD_OUT" as const,
      originalM488Id: w.originalM488Id,
      label: w.label + " larger n=" + String(LARGER_SIZES[w.workloadId]),
    }),
  );
  return Object.freeze([...original, ...larger]);
}

export function tuningWorkloads(): readonly WorkloadSpec[] {
  const original = ORIGINAL_M488_WORKLOADS.map((w, i) =>
    Object.freeze({
      ...w,
      workloadId: "tune-" + w.workloadId,
      seed: 17001 + i,
      split: "TUNING" as const,
    }),
  );
  const larger = ORIGINAL_M488_WORKLOADS.map((w, i) =>
    Object.freeze({
      workloadId: "tune-large-" + w.familyId + "-n" + String(LARGER_SIZES[w.workloadId]),
      familyId: w.familyId,
      size: LARGER_SIZES[w.workloadId]!,
      seed: 18001 + i,
      split: "TUNING" as const,
      originalM488Id: w.originalM488Id,
      label: w.label + " tuning larger n=" + String(LARGER_SIZES[w.workloadId]),
    }),
  );
  return Object.freeze([...original, ...larger]);
}

export interface ProtocolClaim {
  readonly claimId: string;
  readonly weakBaseline: boolean;
  readonly excludedLearningCost: boolean;
  readonly tieCountedAsWin: boolean;
  readonly seedLeakage: boolean;
  readonly hiddenNonWin: boolean;
  readonly oracleVerified: boolean;
  readonly unchargedDiscardedAttempt: boolean;
}

export function evaluateProtocolClaim(claim: ProtocolClaim): { accepted: boolean; rejectionCodes: readonly string[] } {
  const rejectionCodes: string[] = [];
  if (claim.weakBaseline) rejectionCodes.push("WEAK_BASELINE_REJECTED");
  if (claim.excludedLearningCost) rejectionCodes.push("EXCLUDED_LEARNING_COST_REJECTED");
  if (claim.tieCountedAsWin) rejectionCodes.push("TIE_COUNTED_AS_WIN_REJECTED");
  if (claim.seedLeakage) rejectionCodes.push("SEED_LEAKAGE_REJECTED");
  if (claim.hiddenNonWin) rejectionCodes.push("HIDDEN_NON_WIN_REJECTED");
  if (!claim.oracleVerified) rejectionCodes.push("UNVERIFIED_OUTPUT_REJECTED");
  if (claim.unchargedDiscardedAttempt) rejectionCodes.push("UNCHARGED_DISCARDED_ATTEMPT_REJECTED");
  return { accepted: rejectionCodes.length === 0, rejectionCodes };
}

export function honestClaim(id: string): ProtocolClaim {
  return {
    claimId: id,
    weakBaseline: false,
    excludedLearningCost: false,
    tieCountedAsWin: false,
    seedLeakage: false,
    hiddenNonWin: false,
    oracleVerified: true,
    unchargedDiscardedAttempt: false,
  };
}
