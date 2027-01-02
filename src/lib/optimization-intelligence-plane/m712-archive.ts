/**
 * M712 GEPA-Style Pareto Specialist Archive, Component Merge Policy, and Learned Selector.
 * - Archive seeded with non-dominated specialists: best free arms (DEFAULTS, EXPERT_SETUP, LIBXSMM_OR_OPENBLAS),
 *   M706 lean_mr4, M703 gemm-b (mr4_nv), M707 lean_fused, M708+ mr42.
 * - Complementary merged children enter the archive ONLY if they beat BOTH parents live on training seed 71200101;
 *   otherwise discarded and recorded as verified experience.
 * - Learned selector chooses per workload from (kernelFamily, sizeBucket) using ONLY Verified-Experience Store
 *   + training archive receipt (never held-out data).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { HW_DIR } from "./m687-runtime";
import { m711SizeBucket } from "./m711-levers";
import { M712_ARCHIVE_RECEIPT_REL_PATH } from "./m712-protocol";

export type M712RegimeKey = "small_gemm" | "medium_gemm" | "small_fused" | "medium_fused";

export function m712RegimeFor(w: MatrixWorkload): M712RegimeKey {
  const bucket = m711SizeBucket(w);
  const fam = w.kernelFamily === "fused_gemm_bias_relu" ? "fused" : "gemm";
  return (bucket + "_" + fam) as M712RegimeKey;
}

export const M712_BIN_PATH = path.join(HW_DIR, ".cache", "matrix_trial_shiyan_m712");

export interface M712SpecialistDef {
  readonly id: string;
  readonly origin: string;
  readonly kind: "parent_specialist" | "merged_child";
  readonly kernelFamily: "gemm" | "fused_gemm_bias_relu";
  readonly targetRegimes: readonly M712RegimeKey[];
  readonly parents?: readonly [string, string];
  readonly mergeHypothesis?: string;
}

export const M712_PARENT_SPECIALISTS: readonly M712SpecialistDef[] = [
  { id: "sy_m712_lean_mr4_n", origin: "M706 lean_mr4 (gemm)", kind: "parent_specialist", kernelFamily: "gemm", targetRegimes: ["small_gemm", "medium_gemm"] },
  { id: "sy_m712_lean_mr4_f", origin: "M706 lean_mr4 (fused)", kind: "parent_specialist", kernelFamily: "fused_gemm_bias_relu", targetRegimes: ["small_fused", "medium_fused"] },
  { id: "sy_m712_mr4_nv_n", origin: "M703/M711 gemm-b nv1/nv23 specialist", kind: "parent_specialist", kernelFamily: "gemm", targetRegimes: ["medium_gemm"] },
  { id: "sy_m712_lean_fused_f", origin: "M707/M711 fused specialist", kind: "parent_specialist", kernelFamily: "fused_gemm_bias_relu", targetRegimes: ["small_fused", "medium_fused"] },
  { id: "sy_m712_mr42_n", origin: "M708+/M711 mr42 tile specialist", kind: "parent_specialist", kernelFamily: "gemm", targetRegimes: ["small_gemm", "medium_gemm"] },
];

export const M712_MERGED_CHILDREN: readonly M712SpecialistDef[] = [
  {
    id: "sy_m712_merge_mr42_lean_n",
    origin: "M712 merge(M708+ mr42, M706 lean_mr4) + K-unroll-2",
    kind: "merged_child",
    kernelFamily: "gemm",
    targetRegimes: ["small_gemm", "medium_gemm"],
    parents: ["sy_m712_mr42_n", "sy_m712_lean_mr4_n"],
    mergeHypothesis: "Combine MR=4+2+1 tile with lean -lm launch and K-unroll-2 FMA accumulation",
  },
  {
    id: "sy_m712_merge_fused_mr4_lean_f",
    origin: "M712 merge(M707 lean_fused, M706 lean_mr4) + K-unroll-2",
    kind: "merged_child",
    kernelFamily: "fused_gemm_bias_relu",
    targetRegimes: ["small_fused", "medium_fused"],
    parents: ["sy_m712_lean_fused_f", "sy_m712_lean_mr4_f"],
    mergeHypothesis: "Combine fused bias+ReLU nv core with lean launch and K-unroll-2",
  },
  {
    id: "sy_m712_merge_nv_k2_lean_n",
    origin: "M712 merge(M703 mr4_nv, M706 lean_mr4) + K-unroll-2",
    kind: "merged_child",
    kernelFamily: "gemm",
    targetRegimes: ["medium_gemm"],
    parents: ["sy_m712_mr4_nv_n", "sy_m712_lean_mr4_n"],
    mergeHypothesis: "Combine nv1/nv23 register-resident B/C with lean launch and K-unroll-2",
  },
];

export interface M712MergeEvalRecord {
  readonly childId: string;
  readonly regime: M712RegimeKey;
  readonly workloadId: string;
  readonly parents: readonly [string, string];
  readonly childCoreMs: number;
  readonly parentACoreMs: number;
  readonly parentBCoreMs: number;
  readonly beatsBothParents: boolean;
  readonly status: "ADMITTED" | "DISCARDED_RECORDED_EXPERIENCE";
}

export interface M712ArchiveReceipt {
  readonly milestone: "M712";
  readonly kind: "M712_GEPA_PARETO_SPECIALIST_ARCHIVE";
  readonly evidenceLabel: "CPU_LIVE";
  readonly trainingSeed: number;
  readonly heldOutSeedKnown: false;
  readonly generatedAtUtc: string;
  readonly freeBaselinesInArchive: readonly ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
  readonly parentMeasurements: readonly {
    readonly regime: M712RegimeKey;
    readonly workloadId: string;
    readonly candidateId: string;
    readonly coreMs: number;
    readonly answerPassed: boolean;
  }[];
  readonly mergeEvaluations: readonly M712MergeEvalRecord[];
  readonly admittedSpecialistsByRegime: Record<M712RegimeKey, readonly string[]>;
  readonly learnedBestByRegime: Record<M712RegimeKey, { readonly candidateId: string; readonly trainingCoreMs: number; readonly reason: string }>;
  readonly receiptSha256: string;
}

export function makeM712CandidateSpec(id: string): CandidateSpec {
  return {
    candidateId: id,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: id, binaryPath: M712_BIN_PATH },
    simulationOnly: false,
  };
}

let cachedArchive: M712ArchiveReceipt | null = null;

export function loadM712ArchiveReceipt(): M712ArchiveReceipt | null {
  if (cachedArchive) return cachedArchive;
  const p = path.join(process.cwd(), M712_ARCHIVE_RECEIPT_REL_PATH);
  if (!existsSync(p)) return null;
  cachedArchive = JSON.parse(readFileSync(p, "utf8")) as M712ArchiveReceipt;
  return cachedArchive;
}

/**
 * Learned per-workload selector: uses ONLY the pre-freeze training archive receipt (seed 71200101)
 * + Verified-Experience Store. Returns ordered non-dominated Shiyan specialists for the workload's regime.
 */
export function selectM712CandidatesForWorkload(w: MatrixWorkload): readonly CandidateSpec[] {
  const regime = m712RegimeFor(w);
  const receipt = loadM712ArchiveReceipt();
  if (receipt && receipt.admittedSpecialistsByRegime[regime]?.length) {
    return receipt.admittedSpecialistsByRegime[regime].map(makeM712CandidateSpec);
  }
  // Pre-build fallback order (before archive receipt is generated)
  if (w.kernelFamily === "fused_gemm_bias_relu") {
    return [makeM712CandidateSpec("sy_m712_lean_mr4_f"), makeM712CandidateSpec("sy_m712_lean_fused_f")];
  }
  return regime === "small_gemm"
    ? [makeM712CandidateSpec("sy_m712_mr42_n"), makeM712CandidateSpec("sy_m712_lean_mr4_n")]
    : [makeM712CandidateSpec("sy_m712_lean_mr4_n"), makeM712CandidateSpec("sy_m712_mr4_nv_n")];
}
