/**
 * M698 Matrix-Kernel One-Time-Cost Reduction — frozen protocol (CPU_LIVE matrix subset).
 *
 * Scope (predeclared before freeze): the exact same 4 small-matrix workloads from
 * deriveWorkloads(seed, "heldout") as M695/M697:
 *   - batched_gemm small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *   - fused_gemm_bias_relu small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *
 * M697 achieved 10-32% faster per-job execution on all 4 workloads but lost at 100 jobs (+2.2% to +22.2%)
 * solely because one-time costs were 427-666 core-ms (confirmation 179-406 ms, experience 235 ms of which
 * 841 ms live was host compile, search 13-59 ms with false flat fallbacks on faster-than-predicted shapes).
 *
 * M698 keeps every baseline, cost rule, 100-job horizon, answer gate, A/A noise calibration, and clean
 * per-backend binary policy UNCHANGED, and targets Shiyan's one-time cost honestly:
 *   1. Compact pure-GCC-vector AVX-512 microkernels (zero <immintrin.h> header bloat, shared tails) to cut
 *      full host compile time roughly in half (still 100% measured and billed).
 *   2. FLOP-scaled analytic cost model fitted strictly from the pre-freeze training receipt + one-sided
 *      slowness drift guard so M698_REUSE avoids false fallback to flat search (with free-library fallback
 *      retained when Shiyan cannot win).
 *   3. Sequential paired confirmation (min 5 clean pairs, max 8 pairs) stopping early only when the 95%
 *      bootstrap CI is strictly below -noiseFloorPct (BETTER) or strictly above +noiseFloorPct (WORSE),
 *      with every executed attempt 100% billed into verificationCoreMs.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS } from "./m693-protocol";
import { M695_PARITY_ARM, M695_TRAINING_SEEDS } from "./m695-protocol";
import { M697_DECISION_SEED, M697_DEV_SEEDS_EXCLUDED, M697_EXCLUDED_SEEDS, M697_TRAINING_SEEDS } from "./m697-protocol";

export const M698_MILESTONE = "M698" as const;

export const M698_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M698_PROTOCOL_REL_PATH = `${M698_RECEIPT_DIR}/m698-protocol.json` as const;
export const M698_TRAINING_RECEIPT_REL_PATH = `${M698_RECEIPT_DIR}/m698-training-experience-receipt.json` as const;
export const M698_RECEIPT_REL_PATH = `${M698_RECEIPT_DIR}/m698-heldout-receipt.json` as const;

export interface M698SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_arm_results" | "rerun_same_seed_after_bugfix";
  readonly detail: string;
}

/**
 * Every seed ever used for M691/M693/M695/M697 held-out, pilot, crash, abandoned, dev, or training draws.
 */
export const M698_EXCLUDED_SEEDS = [
  ...M697_EXCLUDED_SEEDS,
  M697_DECISION_SEED,
  ...M697_TRAINING_SEEDS,
  ...M697_DEV_SEEDS_EXCLUDED,
] as const;

/** Public pre-freeze training seed (disjoint from all prior excluded, training, and dev seeds). */
export const M698_TRAINING_SEEDS = [69800101] as const;
export const M698_DEV_SEEDS_EXCLUDED = [69800998, 69800999, ...M695_TRAINING_SEEDS] as const;

export const M698_SHIYAN_ARMS = ["M698_REUSE", "M698_FLAT", "M698_TRANSFER"] as const;
export type M698ShiyanArmId = (typeof M698_SHIYAN_ARMS)[number];

export const M698_PARITY_ARM = M695_PARITY_ARM;
export const M698_FREE_ARMS = [...BASELINE_ARMS, M698_PARITY_ARM] as const;
export type M698FreeArmId = (typeof M698_FREE_ARMS)[number];
export const M698_ALL_ARMS = [...M698_FREE_ARMS, ...M698_SHIYAN_ARMS] as const;
export type M698ArmId = (typeof M698_ALL_ARMS)[number];

export const M698_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 matrix workloads as M695/M697; M697 showed 10-32% per-job execution advantage but 427-666 core-ms one-time overhead. M698 targets one-time cost honestly under unchanged rules.",
} as const;

export const M698_PRIMARY = {
  shiyanArm: "M698_REUSE" as const,
  jobCount: 100,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M698_FREE_ARMS,
  ablationArms: ["M698_FLAT", "M698_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M698_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: M693_BUDGETS.searchRepeatsPerWorkload,
  minConfirmationPairs: 5,
  maxConfirmationPairs: M693_BUDGETS.confirmationPairs,
  aaPairs: M693_BUDGETS.aaPairs,
  aaWarmupRuns: M693_BUDGETS.aaWarmupRuns,
  maxPairReruns: M693_BUDGETS.maxPairReruns,
  maxMeasuredTrialsPerSearchArm: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  parityOptunaTrials: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  matrixProxySliceFraction: 0.1,
  oneSidedSlownessDriftInvalidatePct: 25,
  earlyKillTimeoutMultiplier: 4,
  earlyKillMinTimeoutMsMatrix: 250,
} as const;

export const M698_PROTOCOL = {
  milestone: M698_MILESTONE,
  protocolVersion: 1,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M698_SUBSET,
  excludedSeeds: M698_EXCLUDED_SEEDS,
  trainingSeeds: M698_TRAINING_SEEDS,
  devSeedsExcluded: M698_DEV_SEEDS_EXCLUDED,
  freeArms: M698_FREE_ARMS,
  shiyanArms: M698_SHIYAN_ARMS,
  primary: M698_PRIMARY,
  budgets: M698_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaCalibration: M693_AA_FIX_DOCUMENTATION,
  confirmationRule:
    "Sequential paired confirmation: min 5 clean pairs, max 8 pairs; stops early only when 95% bootstrap CI of paired core_ms % delta is strictly < -noiseFloorPct (BETTER) or strictly > +noiseFloorPct (WORSE); every executed attempt is billed to verificationCoreMs.",
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) runs a cleanly linked binary containing only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan_m698 -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M698_PROTOCOL_SHA256 = sha256Canonical(M698_PROTOCOL);
