/**
 * M704 Matrix Win Slice — Shared Verified Experience (Shape-Family -> Kernel Selection Model),
 * Simultaneous Multi-Vector Outer-Batch AVX-512 Kernels (NV in {1,2,3} for fused-b/gemm-b),
 * Payback-Gate EXPERT Fallback & Honest Joint Intervals (CPU_LIVE).
 *
 * Pre-declared Levers:
 *   1. Shared Verified Experience (shape-family -> kernel selection model):
 *      Admits measured per-job records from sealed M700-M703 held-out receipts and M700-M703
 *      training receipts as historical experience entries, combined with M704's live pre-freeze
 *      training seed (70400101). Prior held-out seeds (137541270, 738558272, 843910602, 124042315)
 *      remain strictly disallowed for drawing; their sealed measurements are used ONLY as past
 *      experience. All admitted historical experience costs are billed 100% under the existing
 *      FULLY_CHARGED_INCLUDING_HISTORICAL rule (zero accounting change; AMORTIZED stays unchanged).
 *      The model keys on (kernelFamily, mTileClass, nv) to rank candidates and tighten pruning
 *      (eliminating proxy-probe overhead and preventing M703's gemm-a m=5 -> mr6 mismatch).
 *   2. Structural fused-b & medium-shape kernel lever (shiyan_m704_kernels.c):
 *      Moves the batch loop b OUTER (1 L1/L2 pass per matrix instead of nv L3/DRAM sweeps) and
 *      uses simultaneous multi-vector AVX-512 register blocking (NV=1, NV=2, NV=3: 4x3=12 ZMM
 *      accumulators + 3 B + 1 A = 16/32 ZMMs, zero spills, 3x fewer A loads on fused-b n=17..24)
 *      with in-register bias preload + ReLU fusion.
 *   3. Preserves all M700-M703 hard rules: same baselines (Primary M693 free set + OPTUNA_LEVER_PARITY
 *      strict), 100-job primary, 1000-job secondary only, 3 cost rules, M702 honest joint
 *      search+execution bootstrap intervals (B=2000, alpha=0.05), M703 3-stage Bonferroni
 *      confirmation ([3,5,8], [0.015,0.015,0.020], FWER<=0.05), and M703 EXPERT_SETUP payback gate.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";

export const M704_MILESTONE = "M704" as const;
export const M704_PROTOCOL_VERSION = 1 as const;
export const M704_PROTOCOL_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m704-protocol.json" as const;
export const M704_TRAINING_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m704-training-experience-receipt.json" as const;
export const M704_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m704-heldout-receipt.json" as const;

export const M704_HISTORICAL_RECEIPTS = [
  "src/lib/optimization-intelligence-plane/receipts/m700-heldout-receipt.json",
  "src/lib/optimization-intelligence-plane/receipts/m701-heldout-receipt.json",
  "src/lib/optimization-intelligence-plane/receipts/m702-heldout-receipt.json",
  "src/lib/optimization-intelligence-plane/receipts/m703-heldout-receipt.json",
] as const;

export const M704_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 matrix workloads as M695-M703; M704 introduces shared verified experience (shape-family -> kernel selection model from sealed M700-M703 receipts + live training, billed under FULLY_CHARGED_INCLUDING_HISTORICAL) and simultaneous outer-batch NV={1,2,3} AVX-512 microkernels for fused-b/gemm-b.",
} as const;

export const M704_EXCLUDED_SEEDS = [
  965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 262437587, 459839259,
  69700101, 69700999, 69700998, 69500101, 69500102, 69800101, 69800998, 69800999, 199315609, 201386984, 69900998,
  70000101, 70000901, 70000998, 70000999, 137541270,
  70100101, 70100901, 70100998, 70100999, 738558272,
  70200101, 70200901, 70200997, 70200998, 70200999, 843910602,
  70300101, 70300901, 70300997, 70300998, 70300999, 124042315,
] as const;

export const M704_TRAINING_SEEDS = [70400101] as const;
export const M704_DEV_SEEDS_EXCLUDED = [70400901, 70400997, 70400998, 70400999] as const;

export const M704_SHIYAN_ARMS = ["M704_REUSE", "M704_FLAT", "M704_TRANSFER"] as const;
export type M704ShiyanArmId = (typeof M704_SHIYAN_ARMS)[number];
export const M704_PARITY_ARM = "OPTUNA_LEVER_PARITY" as const;
export const M704_FREE_ARMS = [...BASELINE_ARMS, M704_PARITY_ARM] as const;
export type M704FreeArmId = (typeof M704_FREE_ARMS)[number];
export const M704_ALL_ARMS = [...M704_FREE_ARMS, ...M704_SHIYAN_ARMS] as const;
export type M704ArmId = (typeof M704_ALL_ARMS)[number];

export const M704_PRIMARY = {
  shiyanArm: "M704_REUSE" as const,
  jobCount: 100 as const,
  secondaryCustomerHorizonJobCount: 1000 as const,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M704_FREE_ARMS,
  ablationArms: ["M704_FLAT", "M704_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M704_REPORTING_HORIZONS = [1, 100, 1000, 10000] as const;

export const M704_BUDGETS = {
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

export const M704_SEQUENTIAL_CONFIRMATION = {
  ruleName: "THREE_STAGE_BONFERRONI_ALPHA_SPENDING_SINGLE_CONFIRM_WITH_BILLED_WARMUP_AND_FUTILITY" as const,
  billedWarmupPairs: 1,
  stageCumulativePairs: [3, 5, 8] as const,
  stageAlphas: [0.015, 0.015, 0.02] as const,
  totalFamilywiseAlpha: 0.05,
  futilityCheckEnabled: true,
  confirmOnceOnly: true,
  sameBackendPairedEquivalence: true,
} as const;

export const M704_INTERVAL_INTEGRITY = {
  totalCostIntervalMethod: "JOINT_SEARCH_AND_EXECUTION_BOOTSTRAP" as const,
  resamples: 2000,
  alpha: 0.05,
  appliedIdenticallyToShiyanAndFreeArms: true,
  description:
    "Each bootstrap replicate jointly resamples search costs AND per-job execution samples (clean confirmation pair samples for Shiyan and same-backend confirmed free arms; 5-repeat search execution samples for unpaired free arms).",
} as const;

export const M704_PAYBACK_GATE = {
  enabled: true,
  decisionObjective: "VERIFIED_ECONOMIC_WIN_VSAFE" as const,
  upFrontSkipEnabled: true,
  upFrontMinSavingRatioOfOverhead: 0.50,
  stage2MinSearchSavingCoreMs: 0.0,
  stage3ConfidenceLevel: 0.90,
  stage3BootstrapResamples: 2000,
  stage3IncrementalDeploymentCostCoreMs: 0.0,
  stage3SunkCostsAtDecisionTime: ["oneTimeSearchCoreMs", "experienceChargeCoreMs", "verificationCoreMs"] as const,
  stage3AllSunkCostsRemainBilledInTotals: true,
  fallbackCandidateKind: "EXPERT_SETUP" as const,
  fallbackRule:
    "3-Stage Measured Selection: Stage 1 narrows candidates per family (batched_gemm and fused_gemm_bias_relu separately; no shape-only deployment). Stage 2 runs controlled paired measurements against the free baseline whenever the searched candidate beats the live billed expert_openblas probe in search (otherwise skips Stage 2 and keeps expert_openblas). Stage 3 deploys candidate k ONLY if V_safe(k) = N * L_90%(S_b - S_k) - O_k > 0 (N=100, L_90% = 10th percentile of 2000-resample paired bootstrap median of S_b - S_k, O_k = 0 ms incremental switching cost; search, experience, and verification are sunk at Stage-3 decision time and remain 100% billed in all reported totals); otherwise keeps expert_openblas. Zero peeking at held-out free arms." as const,
  peeksAtHeldOutFreeArms: false,
} as const;

export const M704_SHARED_EXPERIENCE = {
  enabled: true,
  historicalSourceReceipts: M704_HISTORICAL_RECEIPTS,
  priorHeldOutSeedsDisallowedForDrawing: true,
  historicalCostAccountingRule:
    "100% of admitted historical experience cost (sum of M700-M703 training/compile/profile experience costs plus admitted historical measurement costs) is charged to experience-using arms (M704_REUSE, M704_TRANSFER) under FULLY_CHARGED_INCLUDING_HISTORICAL. AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS and FULLY_CHARGED_LIVE remain unchanged.",
  separateFamilyOptimization: true,
  familiesOptimizedSeparately: ["batched_gemm", "fused_gemm_bias_relu"] as const,
  predictBeforeSearch: true,
  shapeKey: "(kernelFamily, mTileClass, nv)" as const,
  mTileClasses: ["m_lt_6", "m_mod6_clean", "m_mod4_clean", "medium"] as const,
} as const;

export interface M704SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_completion" | "dry_run_dev";
  readonly detail: string;
}

export const M704_PROTOCOL_CORE = {
  milestone: M704_MILESTONE,
  protocolVersion: M704_PROTOCOL_VERSION,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M704_SUBSET,
  excludedSeeds: M704_EXCLUDED_SEEDS,
  trainingSeeds: M704_TRAINING_SEEDS,
  devSeedsExcluded: M704_DEV_SEEDS_EXCLUDED,
  freeArms: M704_FREE_ARMS,
  shiyanArms: M704_SHIYAN_ARMS,
  primary: M704_PRIMARY,
  reportingHorizons: M704_REPORTING_HORIZONS,
  budgets: M704_BUDGETS,
  sequentialConfirmation: M704_SEQUENTIAL_CONFIRMATION,
  intervalIntegrity: M704_INTERVAL_INTEGRITY,
  paybackGate: M704_PAYBACK_GATE,
  sharedVerifiedExperience: M704_SHARED_EXPERIENCE,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  confirmationRule:
    "Confirm ONCE against bestPre (chosen from 5-repeat search medians before confirmation). 1 billed symmetric warmup pair + 3-stage Group Sequential paired confirmation with Bonferroni alpha-spending: looks at cumulative clean pairs n in [3, 5, 8] with alphas [0.015, 0.015, 0.020] (sum=0.050, FWER<=0.05) + futility early stop at n=5. No double-billed confirmation. Every executed attempt is 100% billed.",
  intervalRule:
    "Honest total-cost 95% bootstrap CI (2000 resamples) jointly resamples search costs and per-job execution samples identically for Shiyan and free arms. A workload wins only if intervals are disjoint (shiyanCi.ciHigh < freeCi.ciLow), confirmation is BETTER, saving >= max(3%, noiseFloorPct), and all answer checks pass.",
  paybackGateRule:
    "3-Stage Measured Selection: Stage 1 narrows candidates per family (batched_gemm and fused_gemm_bias_relu separately; M703 mr4 evidence preserved; no shape-only deployment). Stage 2 runs paired confirmation only when the searched candidate beats the live billed expert_openblas probe (zero peeking at held-out free arms). Stage 3 computes V_safe(k) = 100 * L_90%(S_b - S_k) - O_k from the clean paired confirmation samples (L_90% = one-sided 90% lower bootstrap bound on median per-job saving; search, experience, and verification are sunk at decision time and remain 100% billed in totals; O_k = 0 ms incremental switching cost). Deploy k only if V_safe(k) > 0 and answerCheckPassed; otherwise keep expert_openblas.",
  experienceAccountingRule:
    "Identical 3 rules as M697-M703: AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS divides live M704 experience (hostProfile + kernelCompile + matrixTraining) equally across the 4 consuming held-out workloads; FULLY_CHARGED_LIVE charges 100% of live M704 experience to each workload; FULLY_CHARGED_INCLUDING_HISTORICAL charges 100% of live M704 experience PLUS 100% of admitted M700-M703 historical experience to experience-using arms (M704_REUSE, M704_TRANSFER).",
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) compiles matrix_trial.c at identical -O3 and links only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan_m704 -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M704_PROTOCOL_SHA256 = sha256Canonical(M704_PROTOCOL_CORE);
