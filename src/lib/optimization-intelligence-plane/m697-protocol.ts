/**
 * M697 Matrix-Kernel Structural Search — frozen protocol (CPU_LIVE matrix subset).
 *
 * Scope (predeclared before freeze): the 4 small-matrix workloads from deriveWorkloads(seed, "heldout"):
 *   - batched_gemm small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *   - fused_gemm_bias_relu small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 * Justification: M695 showed the largest losses on matrix kernels (-35% to -54%) due to shared-library
 * link overhead in the combined binary, unhoisted microkernel loops, and 1,401 ms host compile cost.
 * Every backend (free and Shiyan) runs a cleanly linked binary containing only the libraries it calls.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS } from "./m693-protocol";
import { M695_EXCLUDED_SEEDS, M695_PARITY_ARM, M695_TRAINING_SEEDS } from "./m695-protocol";

export const M697_MILESTONE = "M697" as const;

export const M697_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M697_PROTOCOL_REL_PATH = `${M697_RECEIPT_DIR}/m697-protocol.json` as const;
export const M697_TRAINING_RECEIPT_REL_PATH = `${M697_RECEIPT_DIR}/m697-training-experience-receipt.json` as const;
export const M697_RECEIPT_REL_PATH = `${M697_RECEIPT_DIR}/m697-heldout-receipt.json` as const;

/** Every seed ever used for M691/M693/M695 held-out or pilot draws. */
export const M697_EXCLUDED_SEEDS = [...M695_EXCLUDED_SEEDS, 188711338, 835147231, 910718528, 262400540, 459839259] as const;

/** Public pre-freeze training seed (disjoint from excluded seeds, M695 training seeds, and dev seed 69700999). */
export const M697_TRAINING_SEEDS = [69700101] as const;
export const M697_DEV_SEEDS_EXCLUDED = [69700999, ...M695_TRAINING_SEEDS] as const;

export const M697_SHIYAN_ARMS = ["M697_REUSE", "M697_FLAT", "M697_TRANSFER"] as const;
export type M697ShiyanArmId = (typeof M697_SHIYAN_ARMS)[number];

export const M697_PARITY_ARM = M695_PARITY_ARM;
export const M697_FREE_ARMS = [...BASELINE_ARMS, M697_PARITY_ARM] as const;
export type M697FreeArmId = (typeof M697_FREE_ARMS)[number];
export const M697_ALL_ARMS = [...M697_FREE_ARMS, ...M697_SHIYAN_ARMS] as const;
export type M697ArmId = (typeof M697_ALL_ARMS)[number];

export const M697_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "M695 showed the largest losses on the 4 matrix workloads (-35.1% to -54.2%); M697 targets this exact subset with compact AVX-512 structural microkernels, clean per-backend linking, analytic pruning, and low-overhead experience reuse.",
} as const;

export const M697_PRIMARY = {
  shiyanArm: "M697_REUSE" as const,
  jobCount: 100,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M697_FREE_ARMS,
  ablationArms: ["M697_FLAT", "M697_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M697_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: M693_BUDGETS.searchRepeatsPerWorkload,
  confirmationPairs: M693_BUDGETS.confirmationPairs,
  aaPairs: M693_BUDGETS.aaPairs,
  aaWarmupRuns: M693_BUDGETS.aaWarmupRuns,
  maxPairReruns: M693_BUDGETS.maxPairReruns,
  maxMeasuredTrialsPerSearchArm: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  parityOptunaTrials: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  matrixProxySliceFraction: 0.1,
  residualDriftInvalidatePct: 25,
  earlyKillTimeoutMultiplier: 4,
  earlyKillMinTimeoutMsMatrix: 250,
} as const;

export const M697_PROTOCOL = {
  milestone: M697_MILESTONE,
  protocolVersion: 1,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M697_SUBSET,
  excludedSeeds: M697_EXCLUDED_SEEDS,
  trainingSeeds: M697_TRAINING_SEEDS,
  devSeedsExcluded: M697_DEV_SEEDS_EXCLUDED,
  freeArms: M697_FREE_ARMS,
  shiyanArms: M697_SHIYAN_ARMS,
  primary: M697_PRIMARY,
  budgets: M697_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaCalibration: M693_AA_FIX_DOCUMENTATION,
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) runs a cleanly linked binary containing only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M697_PROTOCOL_SHA256 = sha256Canonical(M697_PROTOCOL);
