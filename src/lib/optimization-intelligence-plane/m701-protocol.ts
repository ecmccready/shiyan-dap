/**
 * M701 Matrix Win Slice (Experience Cost, Symmetric Paired Intervals, Fused Kernels) — frozen protocol.
 *
 * Scope (predeclared before freeze): the exact same 4 small-matrix workloads from
 * deriveWorkloads(seed, "heldout") as M695/M697/M698/M700:
 *   - batched_gemm small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *   - fused_gemm_bias_relu small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *
 * M701 keeps every baseline (PRIMARY_M693_FREE_SET and STRICT_WITH_LEVER_PARITY), primary 100-job
 * horizon, all 3 full-cost accounting rules (search, startup, experience, confirmation 100% charged;
 * other customers never pay for one customer's optimization), answer gate, A/A noise calibration, and
 * clean per-backend binary policy UNCHANGED, and introduces four pre-declared structural levers:
 *   1. Real experience cost reduction (less actual work, identical accounting):
 *      - Compact 3-function AVX-512 kernel compilation (NV in {1,2,3}, MR=4) cuts kernel compile work ~25%.
 *      - Targeted 2-workload training set (batched_gemm:small + fused_gemm_bias_relu:medium from training seed
 *        70100101), reusing identical tile geometry across batched_gemm <-> fused_gemm_bias_relu, cuts
 *        matrixTrainingCoreMs ~55%. Every live millisecond remains 100% measured and billed.
 *   2. Legitimate symmetric interval tightening (applied identically to Shiyan and free arms):
 *      - Pre-confirmation 1-pair billed warmup (1 baseline + 1 candidate trial, 100% billed into
 *        verificationCoreMs, excluded from statistical pairs just like aaWarmupRuns) removes cold P-state /
 *        icache outliers on Pair 0.
 *      - Same-backend paired-measurement equivalence: any free arm whose chosen candidate executes the exact
 *        same (binary, backend) as the confirmed baseline shares the paired freshFree median, and if a
 *        different backend becomes bestFreeArm at N=100 after confirmation, Shiyan confirms against it too
 *        (100% billed). Both shiyanCi and freeCi are then computed symmetrically from paired confirmation medians.
 *   3. Better fused_gemm_bias_relu & tail microkernels (shiyan_m701_kernels.c):
 *      - Accumulator bias preload (acc[r][v] = bv[v]) eliminates all MR*NV vector adds in the fused epilogue.
 *      - K-unrolled 2-row + 1-row tail tiles (SY_TILE(2,NV) + SY_TILE(1,NV)) speed up all shapes with m%4 != 0.
 *      - OPTUNA_LEVER_PARITY receives the exact same sy_m701_* lever space.
 *   4. Retained M700 controls:
 *      - 3-stage Group Sequential Paired Confirmation with Bonferroni alpha-spending (n in [3,5,8],
 *        alphas [0.015,0.015,0.020], sum=0.050, FWER<=0.05) + futility early stop.
 *      - Pre-confirmation Payback Gate (zero peeking at held-out free arms).
 *
 * Secondary reporting horizon: N=1,000 jobs remains a pre-declared secondary customer-length horizon
 * alongside [1, 100, 10000]; N=100 remains the sole primary decision horizon.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS } from "./m693-protocol";
import { M695_PARITY_ARM, M695_TRAINING_SEEDS } from "./m695-protocol";
import { M700_DEV_SEEDS_EXCLUDED, M700_EXCLUDED_SEEDS, M700_TRAINING_SEEDS } from "./m700-protocol";

export const M701_MILESTONE = "M701" as const;

export const M701_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M701_PROTOCOL_REL_PATH = `${M701_RECEIPT_DIR}/m701-protocol.json` as const;
export const M701_TRAINING_RECEIPT_REL_PATH = `${M701_RECEIPT_DIR}/m701-training-experience-receipt.json` as const;
export const M701_RECEIPT_REL_PATH = `${M701_RECEIPT_DIR}/m701-heldout-receipt.json` as const;

export interface M701SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_arm_results" | "rerun_same_seed_after_bugfix";
  readonly detail: string;
}

/**
 * Every seed ever used for M691/M693/M695/M697/M698/M699/M700 held-out, pilot, crash, abandoned, dev, or training draws.
 */
export const M701_EXCLUDED_SEEDS = Array.from(
  new Set<number>([
    ...M700_EXCLUDED_SEEDS,
    ...M700_TRAINING_SEEDS,
    ...M700_DEV_SEEDS_EXCLUDED,
    137541270, // M700 held-out
    ...M695_TRAINING_SEEDS,
  ]),
) as readonly number[];

/** Public pre-freeze training seed (disjoint from all prior excluded, training, and dev seeds). */
export const M701_TRAINING_SEEDS = [70100101] as const;
export const M701_DEV_SEEDS_EXCLUDED = [70100901, 70100998, 70100999] as const;

export const M701_SHIYAN_ARMS = ["M701_REUSE", "M701_FLAT", "M701_TRANSFER"] as const;
export type M701ShiyanArmId = (typeof M701_SHIYAN_ARMS)[number];

export const M701_PARITY_ARM = M695_PARITY_ARM;
export const M701_FREE_ARMS = [...BASELINE_ARMS, M701_PARITY_ARM] as const;
export type M701FreeArmId = (typeof M701_FREE_ARMS)[number];
export const M701_ALL_ARMS = [...M701_FREE_ARMS, ...M701_SHIYAN_ARMS] as const;
export type M701ArmId = (typeof M701_ALL_ARMS)[number];

export const M701_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 matrix workloads as M695/M697/M698/M700; M701 reduces real experience work (compact 3-fn kernel + 2-workload targeted training), tightens intervals symmetrically (1 billed warmup pair + same-backend paired equivalence), and improves fused bias+ReLU & tail microkernels.",
} as const;

export const M701_REPORTING_HORIZONS = [1, 100, 1000, 10000] as const;

export const M701_PRIMARY = {
  shiyanArm: "M701_REUSE" as const,
  jobCount: 100,
  secondaryCustomerHorizonJobCount: 1000,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M701_FREE_ARMS,
  ablationArms: ["M701_FLAT", "M701_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M701_SEQUENTIAL_CONFIRMATION = {
  ruleName: "THREE_STAGE_BONFERRONI_ALPHA_SPENDING_WITH_BILLED_WARMUP_AND_FUTILITY" as const,
  billedWarmupPairs: 1,
  stageCumulativePairs: [3, 5, 8] as const,
  stageAlphas: [0.015, 0.015, 0.02] as const,
  totalFamilywiseAlpha: 0.05,
  stage1BetterMedianMultiplier: 1.5,
  futilityCheckEnabled: true,
  sameBackendPairedEquivalence: true,
} as const;

export const M701_PAYBACK_GATE = {
  enabled: true,
  minProjectedSavingRatioOfOverhead: 0.5,
  fallbackCandidateKind: "DEFAULTS" as const,
  peeksAtHeldOutFreeArms: false as const,
} as const;

export const M701_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: M693_BUDGETS.searchRepeatsPerWorkload,
  minConfirmationPairs: 3,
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

export const M701_PROTOCOL = {
  milestone: M701_MILESTONE,
  protocolVersion: 1,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M701_SUBSET,
  excludedSeeds: M701_EXCLUDED_SEEDS,
  trainingSeeds: M701_TRAINING_SEEDS,
  devSeedsExcluded: M701_DEV_SEEDS_EXCLUDED,
  freeArms: M701_FREE_ARMS,
  shiyanArms: M701_SHIYAN_ARMS,
  primary: M701_PRIMARY,
  reportingHorizons: M701_REPORTING_HORIZONS,
  budgets: M701_BUDGETS,
  sequentialConfirmation: M701_SEQUENTIAL_CONFIRMATION,
  paybackGate: M701_PAYBACK_GATE,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaCalibration: M693_AA_FIX_DOCUMENTATION,
  confirmationRule:
    "1 billed warmup pair (1 baseline + 1 candidate, 100% billed to verificationCoreMs, excluded from statistical pairs) followed by 3-stage Group Sequential paired confirmation with Bonferroni alpha-spending: looks at cumulative clean pairs n in [3, 5, 8] with alphas [0.015, 0.015, 0.020] (sum=0.050, FWER<=0.05). Same-backend free arms share the paired baseline median; if a different backend becomes bestFreeArm at N=100, Shiyan confirms against it too (100% billed).",
  paybackGateRule:
    "Before confirmation, estimate projected 100-job saving from Shiyan's search trial and the pre-freeze training baseline FLOP model (zero peeking at held-out free arms). If projected saving <= 0 or < 0.5x projected overhead (search + warmup+3-pair confirm + amortized experience), fall back to DEFAULTS at 0 ms confirmation cost and record paybackGateTriggered=true.",
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) compiles matrix_trial.c at identical -O3 and links only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan_m701 -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M701_PROTOCOL_SHA256 = sha256Canonical(M701_PROTOCOL);
