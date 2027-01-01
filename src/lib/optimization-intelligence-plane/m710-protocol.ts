/**
 * M710 Three-Workload Convergence Protocol (CPU_LIVE):
 *  1. One code path: shared m710-decision-core.ts called by BOTH dev harness and held-out runner;
 *     fails loudly on missing live expert probe; candidate median strictly excludes expert probes.
 *  2. Freeze gate in code: beats both M705 and M706-as-intended on total N=100 economic value across
 *     two dev seeds, worst per-job regression <= +5%, shared-baseline identity asserted.
 *  3. Kernel cache (Roadmap A): compile once per (host, source hash), reuse across compatible workloads,
 *     report cold-miss and warm-hit costs separately, always bill cold miss.
 *  4. Payback controller (Roadmap B): confirm only when expected N=100 value justifies it, stop early
 *     when decisive, deploy candidate only if confirmed BETTER or <= -3% per-job (preventing regressions),
 *     report hindsight decision accuracy on dev.
 *  5. Three-workload focus (Roadmap C): sy_m710_mr42_n (gemm-a), sy_m710_mr4_nv_n (gemm-b),
 *     sy_m710_lean_fused_f (fused-a & fused-b), plus expert_openblas fallback; compiled without
 *     -fno-tree-vectorize so fill_inputs matches baseline vectorization.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";

export const M710_MILESTONE = "M710" as const;
export const M710_PROTOCOL_VERSION = 1 as const;
export const M710_PROTOCOL_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m710-protocol.json" as const;
export const M710_TRAINING_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m710-training-experience-receipt.json" as const;
export const M710_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m710-heldout-receipt.json" as const;
export const M710_DEV_COMPARISON_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m710-dev-comparison.json" as const;

export const M710_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 small-matrix workloads as M695-M706; M710 unifies dev and held-out into one decision core, adds host+source-hash kernel cache, enforces the freeze gate in code, and fixes M706's fill and gemm-b slowdowns.",
} as const;

export const M710_EXCLUDED_SEEDS = [
  965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 262437587, 459839259,
  69700101, 69700999, 69700998, 69500101, 69500102, 69800101, 69800998, 69800999, 199315609, 201386984, 69900998,
  70000101, 70000901, 70000998, 70000999, 137541270,
  70100101, 70100901, 70100998, 70100999, 738558272,
  70200101, 70200901, 70200997, 70200998, 70200999, 843910602,
  70300101, 70300901, 70300997, 70300998, 70300999, 124042315,
  70400101, 70400901, 70400997, 70400998, 70400999,
  70500101, 70500901, 70500997, 70500998, 70500999, 661660087,
  70600101, 70600901, 70600997, 70600998, 70600999, 468265460,
] as const;

export const M710_TRAINING_SEEDS = [71000101] as const;
export const M710_DEV_SEEDS_EXCLUDED = [70700901, 71000997, 71000998, 70700999, 71000901, 71000902, 71000903, 71000904, 71000905, 71000906] as const;

export const M710_SHIYAN_ARMS = ["M710_REUSE", "M710_FLAT", "M710_TRANSFER"] as const;
export type M710ShiyanArmId = (typeof M710_SHIYAN_ARMS)[number];
export const M710_PARITY_ARM = "OPTUNA_LEVER_PARITY" as const;
export const M710_FREE_ARMS = [...BASELINE_ARMS, M710_PARITY_ARM] as const;
export type M710FreeArmId = (typeof M710_FREE_ARMS)[number];
export const M710_ALL_ARMS = [...M710_FREE_ARMS, ...M710_SHIYAN_ARMS] as const;
export type M710ArmId = (typeof M710_ALL_ARMS)[number];

export const M710_PRIMARY = {
  shiyanArm: "M710_REUSE" as const,
  jobCount: 100 as const,
  secondaryCustomerHorizonJobCount: 1000 as const,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M710_FREE_ARMS,
  ablationArms: ["M710_FLAT", "M710_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M710_REPORTING_HORIZONS = [1, 100, 1000, 10000] as const;

export const M710_BUDGETS = {
  costUnit: "core_ms" as const,
  searchRepeatsPerWorkload: 5,
  minConfirmationPairs: 4,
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

export const M710_SEQUENTIAL_CONFIRMATION = {
  ruleName: "TWO_STAGE_PAIRED_SEARCH_REUSE_BONFERRONI_ALPHA_SPENDING_WITH_FUTILITY" as const,
  reusePairedSearchAsStage1ForExpert: true,
  billedWarmupPairs: 0,
  stageCumulativePairsReuse: [9] as const,
  stageCumulativePairsFresh: [8] as const,
  stageAlphas: [0.05] as const,
  totalFamilywiseAlpha: 0.05,
  futilityCheckEnabled: true,
  confirmOnceOnly: true,
  sameBackendPairedEquivalence: true,
} as const;

export const M710_INTERVAL_INTEGRITY = {
  totalCostIntervalMethod: "JOINT_SEARCH_AND_EXECUTION_BOOTSTRAP" as const,
  resamples: 2000,
  alpha: 0.05,
  appliedIdenticallyToShiyanAndFreeArms: true,
  zeroFixedMedianShortcut: true,
} as const;

export const M710_PAYBACK_GATE = {
  enabled: true,
  peeksAtHeldOutFreeArms: false,
  requireLiveFallbackProbe: true,
  failLoudlyOnMissingProbe: true,
  candidateMedianExcludesExpertProbes: true,
  fallbackCandidateId: "expert_openblas" as const,
  fallbackCandidateKind: "EXPERT_SETUP" as const,
  savingDiscountFactor: 1.05,
  minProjectedSavingRatioOfOverhead: 0.85,
  estimatedExtraConfirmPairsWhenReused: 4,
  deployRequiresConfirmedBetterOrMinSavingPct: -3.0,
} as const;

export const M710_FREEZE_GATE = {
  mustBeatM705TotalEcon100: true,
  mustBeatM706AsIntendedTotalEcon100: true,
  maxWorstPerJobRegressionPct: 5.0,
  requireSharedBaselineIdentity: true,
  minV2WinsOnDev: 3,
  requireAaCalibrationPass: true,
  forbidNaiveFallback: true,
  forbidConfirmWhenSlowerThanProbeByNoiseFloor: true,
} as const;

export interface M710SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_completion" | "dry_run_dev";
  readonly detail: string;
}

export const M710_PROTOCOL_CORE = {
  milestone: M710_MILESTONE,
  protocolVersion: M710_PROTOCOL_VERSION,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M710_SUBSET,
  excludedSeeds: M710_EXCLUDED_SEEDS,
  trainingSeeds: M710_TRAINING_SEEDS,
  devSeedsExcluded: M710_DEV_SEEDS_EXCLUDED,
  freeArms: M710_FREE_ARMS,
  shiyanArms: M710_SHIYAN_ARMS,
  primary: M710_PRIMARY,
  reportingHorizons: M710_REPORTING_HORIZONS,
  budgets: M710_BUDGETS,
  sequentialConfirmation: M710_SEQUENTIAL_CONFIRMATION,
  intervalIntegrity: M710_INTERVAL_INTEGRITY,
  paybackGate: M710_PAYBACK_GATE,
  freezeGate: M710_FREEZE_GATE,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M710_PROTOCOL_SHA256 = sha256Canonical(M710_PROTOCOL_CORE);

export const M710_PROBE_TO_DEPLOY = {
  enabled: true,
  /** Pre-declared on M708 dev calibration (Brier=0.02, 6/6 beat free for P>=0.80). */
  directDeployMinWinProb: 0.8,
  /** Lower-bound z-multiplier on probe standard error for direct-deploy net saving > 0. */
  directDeployLowerBoundZ: 1.0,
  /** Minimum P(win) to pay for confirmation in the uncertain band; below this -> skip to non-naive fallback. */
  confirmBandMinWinProb: 0.55,
  /** Deploy criterion after confirmation is expected N=100 value > 0 (not strict BETTER vs AA noise), bit-exact always required. */
  deployCriterion: "EXPECTED_VALUE_POSITIVE_AND_BIT_EXACT" as const,
} as const;

export const M710_PROTOCOL_V2 = {
  version: "v2" as const,
  primaryMethod: "PAIRED_DIFFERENCE_BOOTSTRAP_Z" as const,
  statistic: "Z = C_free - C_Shiyan" as const,
  formula: "Z_b = N * median(d_pairIdx) + median(freeSearch_fIdx) - (median(shiyanSearch_sIdx) + fixedShiyanOneTimeMs)",
  pairDefinition: "d_i = free_exec_i - shiyan_exec_i from true back-to-back randomized/alternated interleaved pairs",
  resamples: 2000,
  alpha: 0.05,
  winRule: "ciLow > 0 && answerPassed && !inconclusive" as const,
  qualification: ">=3/4 primary AND strict wins, 0 inconclusive, 0 answer failures" as const,
  alwaysReportV1MarginalAlongside: true,
  aaCalibrationReceiptRelPath: "src/lib/optimization-intelligence-plane/receipts/m710-v2-aa-calibration.json",
  aaCalibrationMaxFalseWinRatePct: 5.0,
  aaCalibrationMinChecks: 48,
  aaCalibrationFreshSeeds: [71000901, 71000902, 71000903, 71000904, 71000905, 71000906] as const,
} as const;
