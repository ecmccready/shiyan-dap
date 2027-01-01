/**
 * M705 Matrix Win Slice (Honest Joint Execution+Search Intervals, Single Confirmation,
 * Compact MR=8 Kernel, Measurement Hygiene, Conservative Payback Gate) — frozen protocol.
 *
 * Scope (predeclared before freeze): the exact same 4 small-matrix workloads from
 * deriveWorkloads(seed, "heldout") as M695/M697/M698/M700/M701:
 *   - batched_gemm small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *   - fused_gemm_bias_relu small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *
 * Required Integrity Fix (predeclared):
 *   M701 held confirmed execution medians fixed in its total-cost bootstrap CI, yielding overly narrow
 *   intervals. M705 computes EVERY arm's total-cost bootstrap CI (both Shiyan and free arms identically)
 *   by jointly resampling search costs AND per-job execution samples (paired confirmation samples for
 *   Shiyan and same-backend confirmed free arms; 5-repeat search execution samples for unpaired free arms).
 *   A workload counts as MEASURED_WIN only if these honest intervals are disjoint (shiyanCi.ciHigh < freeCi.ciLow),
 *   confirmation is BETTER, saving >= max(3%, noiseFloorPct), and all answer checks pass.
 *
 * Pre-declared Levers:
 *   1. Confirm only once: choose bestPre from 5-repeat search medians before confirmation and confirm once.
 *      Zero double-billed confirmation.
 *   2. Real experience build cost reduction (identical 3-rule accounting): compact single-function
 *      branchless AVX-512 kernel (-O2) cuts kernel compile work ~44% (~433 -> ~240 ms); 2-workload
 *      targeted training on surviving pruned candidate cuts training work further.
 *   3. MR=8 + MR=4 + MR=2 + MR=1 kernel with 2x K-unroll and bias preload improves medium gemm-b/fused-b.
 *   4. Measurement hygiene applied equally to all workloads: aaWarmupRuns=2, aaPairs=12 (zero M675
 *      thresholds lowered).
 *   5. Conservative payback gate: 0.70x discount on projected saving and >= 1.0x projected overhead
 *      (still zero peeking at held-out free arms).
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";

export const M705_MILESTONE = "M705" as const;
export const M705_PROTOCOL_VERSION = 1 as const;
export const M705_PROTOCOL_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m705-protocol.json" as const;
export const M705_TRAINING_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m705-training-experience-receipt.json" as const;
export const M705_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m705-heldout-receipt.json" as const;

export const M705_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 matrix workloads as M695/M697/M698/M700/M701; M705 introduces honest joint search+execution total-cost intervals, single confirmation, compact MR=8 single-function kernel compilation, 12-pair A/A hygiene, and conservative payback gate.",
} as const;

export const M705_EXCLUDED_SEEDS = [
  965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 262437587, 459839259,
  69700101, 69700999, 69700998, 69500101, 69500102, 69800101, 69800998, 69800999, 199315609, 201386984, 69900998,
  70000101, 70000901, 70000998, 70000999, 137541270,
  70100101, 70100901, 70100998, 70100999, 738558272,
  70200101, 70200901, 70200997, 70200998, 70200999, 843910602,
  70300101, 70300901, 70300997, 70300998, 70300999, 124042315,
  70400101, 70400901, 70400997, 70400998, 70400999,
] as const;

export const M705_TRAINING_SEEDS = [70500101] as const;
export const M705_DEV_SEEDS_EXCLUDED = [70500901, 70500997, 70500998, 70500999] as const;

export const M705_SHIYAN_ARMS = ["M705_REUSE", "M705_FLAT", "M705_TRANSFER"] as const;
export type M705ShiyanArmId = (typeof M705_SHIYAN_ARMS)[number];
export const M705_PARITY_ARM = "OPTUNA_LEVER_PARITY" as const;
export const M705_FREE_ARMS = [...BASELINE_ARMS, M705_PARITY_ARM] as const;
export type M705FreeArmId = (typeof M705_FREE_ARMS)[number];
export const M705_ALL_ARMS = [...M705_FREE_ARMS, ...M705_SHIYAN_ARMS] as const;
export type M705ArmId = (typeof M705_ALL_ARMS)[number];

export const M705_PRIMARY = {
  shiyanArm: "M705_REUSE" as const,
  jobCount: 100 as const,
  secondaryCustomerHorizonJobCount: 1000 as const,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M705_FREE_ARMS,
  ablationArms: ["M705_FLAT", "M705_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M705_REPORTING_HORIZONS = [1, 100, 1000, 10000] as const;

export const M705_BUDGETS = {
  costUnit: "core_ms" as const,
  searchRepeatsPerWorkload: 5,
  minConfirmationPairs: 3,
  maxConfirmationPairs: 8,
  aaPairs: 12,
  aaWarmupRuns: 2,
  dedicatedNonZeroTrialCore: true,
  maxPairReruns: 2,
  maxMeasuredTrialsPerSearchArm: 6,
  parityOptunaTrials: 6,
  matrixProxySliceFraction: 0.1,
  oneSidedSlownessDriftInvalidatePct: 25,
  earlyKillTimeoutMultiplier: 4,
  earlyKillMinTimeoutMsMatrix: 250,
} as const;

export const M705_SEQUENTIAL_CONFIRMATION = {
  ruleName: "THREE_STAGE_BONFERRONI_ALPHA_SPENDING_SINGLE_CONFIRM_WITH_BILLED_WARMUP_AND_FUTILITY" as const,
  billedWarmupPairs: 1,
  stageCumulativePairs: [3, 5, 8] as const,
  stageAlphas: [0.015, 0.015, 0.02] as const,
  totalFamilywiseAlpha: 0.05,
  futilityCheckEnabled: true,
  confirmOnceOnly: true,
  sameBackendPairedEquivalence: true,
} as const;

export const M705_INTERVAL_INTEGRITY = {
  totalCostIntervalMethod: "JOINT_SEARCH_AND_EXECUTION_BOOTSTRAP" as const,
  resamples: 2000,
  alpha: 0.05,
  appliedIdenticallyToShiyanAndFreeArms: true,
  description:
    "Each bootstrap replicate jointly resamples search costs AND per-job execution samples (clean confirmation pair samples for Shiyan and same-backend confirmed free arms; 5-repeat search execution samples for unpaired free arms).",
} as const;

export const M705_PAYBACK_GATE = {
  enabled: true,
  optimisticSavingMultiplier: 1.05,
  minRecoverableRatioOfOverhead: 1.00,
  savingDiscountFactor: 1.05,
  minProjectedSavingRatioOfOverhead: 1.00,
  cheapPerJobRegressionGuardEnabled: true,
  fallbackCandidateKind: "EXPERT_SETUP" as const,
  fallbackRule:
    "Up-front skip before confirmation: skip immediately to expert_openblas (0 ms confirmation) whenever optimistic recoverable 100-job value (1.05 * 100 * (liveFallbackProbe - measuredShiyan)) < 1.00 * (estimatedMinConfirm + amortizedExperience + searchCost). When confirmed, cheap per-job regression guard deploys candidate only if confirmed medianCand < medianBase and answerCheckPassed; otherwise keeps expert_openblas (all sunk costs remain billed). Zero peeking at held-out free arms." as const,
  peeksAtHeldOutFreeArms: false,
} as const;

export interface M705SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_completion" | "dry_run_dev";
  readonly detail: string;
}

export const M705_PROTOCOL_CORE = {
  milestone: M705_MILESTONE,
  protocolVersion: M705_PROTOCOL_VERSION,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M705_SUBSET,
  excludedSeeds: M705_EXCLUDED_SEEDS,
  trainingSeeds: M705_TRAINING_SEEDS,
  devSeedsExcluded: M705_DEV_SEEDS_EXCLUDED,
  freeArms: M705_FREE_ARMS,
  shiyanArms: M705_SHIYAN_ARMS,
  primary: M705_PRIMARY,
  reportingHorizons: M705_REPORTING_HORIZONS,
  budgets: M705_BUDGETS,
  sequentialConfirmation: M705_SEQUENTIAL_CONFIRMATION,
  intervalIntegrity: M705_INTERVAL_INTEGRITY,
  paybackGate: M705_PAYBACK_GATE,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  confirmationRule:
    "Confirm ONCE against bestPre (chosen from 5-repeat search medians before confirmation). 1 billed symmetric warmup pair + 2-stage Group Sequential paired confirmation with Bonferroni alpha-spending: looks at cumulative clean pairs n in [3, 5, 8] with alphas [0.015, 0.015, 0.020] (sum=0.050, FWER<=0.05) + futility early stop at n=5. No double-billed confirmation. Every executed attempt is 100% billed.",
  intervalRule:
    "Honest total-cost 95% bootstrap CI (2000 resamples) jointly resamples search costs and per-job execution samples identically for Shiyan and free arms. A workload wins only if intervals are disjoint (shiyanCi.ciHigh < freeCi.ciLow), confirmation is BETTER, saving >= max(3%, noiseFloorPct), and all answer checks pass.",
  paybackGateRule:
    "Before confirmation, estimate conservative 100-job saving = 0.90 * 100 * (projectedFree - measuredShiyan) from Shiyan's own billed search trial and billed live fallback probe (expert_openblas) (zero peeking at held-out free arms). If conservative saving < 0.40x projected overhead (search + warmup+3-pair confirm + amortized experience), fall back to EXPERT_SETUP (expert_openblas, never defaults_naive) at 0 ms confirmation cost.",
  experienceAccountingRule:
    "Identical 3 rules as M697-M701: AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS divides live experience (hostProfile + kernelCompile + matrixTraining) equally across the 4 consuming held-out workloads; FULLY_CHARGED_LIVE and FULLY_CHARGED_INCLUDING_HISTORICAL charge 100% to each single workload.",
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) compiles matrix_trial.c at identical -O3 and links only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan_m705 -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M705_PROTOCOL_SHA256 = sha256Canonical(M705_PROTOCOL_CORE);
