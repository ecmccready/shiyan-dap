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

/**
 * Pre-registered decision seed for M697.
 * Originally drawn strictly after freeze 4e0fcb68 (2027-01-01T01:37:53.000Z) at 2027-01-01T01:37:55.839Z.
 * Kept fixed across the confirmation-bugfix rerun so seed selection cannot be influenced by observed results.
 */
export const M697_DECISION_SEED = 459839259 as const;
export const M697_DECISION_SEED_ORIGINAL_FREEZE_COMMIT = "4e0fcb682386d6091d98e8eef8e6aa16d1114b3c" as const;
export const M697_DECISION_SEED_ORIGINAL_FREEZE_TIME_UTC = "2027-01-01T01:37:53.000Z" as const;
export const M697_DECISION_SEED_ORIGINAL_DRAWN_AT_UTC = "2027-01-01T01:37:55.839Z" as const;

export interface M697SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "crashed_before_arm_results" | "completed_broken_confirmation_preregistered_for_rerun" | "drawn_and_abandoned";
  readonly sealedReceiptSha256?: string;
  readonly detail: string;
}

export const M697_SEED_HISTORY: readonly M697SeedHistoryEntry[] = [
  {
    seed: 835147231,
    freezeCommit: "ca5e8cce",
    status: "crashed_before_arm_results",
    detail: "Crashed right after A/A calibration on OPTUNA engine call signature bug before any arm results were produced. Fixed and re-frozen in 74779677.",
  },
  {
    seed: 910718528,
    freezeCommit: "74779677",
    status: "crashed_before_arm_results",
    detail: "Crashed right after A/A calibration on missing history:[] in OPTUNA EngineContext before any arm results were produced. Fixed and re-frozen in 761eb513.",
  },
  {
    seed: 262400540,
    freezeCommit: "761eb513",
    status: "crashed_before_arm_results",
    detail: "Crashed right after A/A calibration on OPTUNA_LEVER_PARITY CLI args mismatch with optuna_suggest.py before any arm results were produced. Fixed and re-frozen in 4e0fcb68.",
  },
  {
    seed: 459839259,
    freezeCommit: "4e0fcb68",
    status: "completed_broken_confirmation_preregistered_for_rerun",
    sealedReceiptSha256: "3140b7a9cf03597ed8697b13536d93f1d4d60a164bc09787b1595260329a07e7",
    detail:
      "Drawn at 2027-01-01T01:37:55.839Z after freeze 4e0fcb68 (2027-01-01T01:37:53.000Z). Completed and sealed untracked receipt (primary=INCONCLUSIVE 0/4, strict=INCONCLUSIVE 0/4) because confirmM697PairedCoreMs referenced nonexistent cmp.deltaPctCi, forcing every confirmation verdict to INCONCLUSIVE. Pre-registered as the decision seed for the bug-fixed rerun so no seed-shopping can occur.",
  },
  {
    seed: 262437587,
    freezeCommit: "85c0a222",
    status: "drawn_and_abandoned",
    detail:
      "Drawn after 85c0a222 erroneously excluded 459839259; run was killed early before any arm results were produced to prevent seed-shopping. Permanently excluded.",
  },
] as const;

/** Every seed ever used for M691/M693/M695 held-out or pilot draws, plus crashed/abandoned M697 seeds (459839259 is NOT excluded because it is the pre-registered decision seed). */
export const M697_EXCLUDED_SEEDS = [...M695_EXCLUDED_SEEDS, 188711338, 835147231, 910718528, 262400540, 262437587] as const;

/** Public pre-freeze training seed (disjoint from excluded seeds, decision seed, M695 training seeds, and dev seeds). */
export const M697_TRAINING_SEEDS = [69700101] as const;
export const M697_DEV_SEEDS_EXCLUDED = [69700999, 69700998, ...M695_TRAINING_SEEDS] as const;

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
  decisionSeed: M697_DECISION_SEED,
  decisionSeedOrigin: {
    originalFreezeCommit: M697_DECISION_SEED_ORIGINAL_FREEZE_COMMIT,
    originalFreezeCommitTimeUtc: M697_DECISION_SEED_ORIGINAL_FREEZE_TIME_UTC,
    originalSeedDrawnAtUtc: M697_DECISION_SEED_ORIGINAL_DRAWN_AT_UTC,
    rerunReason:
      "Rerunning on the already-drawn seed 459839259 after fixing the paired confirmation CI bug (nonexistent cmp.deltaPctCi) and TS type fixes from 85c0a222 without altering levers, budgets, pruning thresholds, kernel set, or cost rules; pre-registered to prevent seed-shopping.",
  },
  seedHistory: M697_SEED_HISTORY,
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
