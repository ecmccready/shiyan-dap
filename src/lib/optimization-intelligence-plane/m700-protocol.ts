/**
 * M700 Cheaper-Confirmation & FMA Compute-Matrix Slice — frozen protocol (CPU_LIVE matrix subset).
 *
 * Scope (predeclared before freeze): the exact same 4 small-matrix workloads from
 * deriveWorkloads(seed, "heldout") as M695/M697/M698:
 *   - batched_gemm small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *   - fused_gemm_bias_relu small (m,n,k in [5..9], batch=6000) & medium (m,n,k in [13..20], batch=1500)
 *
 * M700 keeps every baseline (PRIMARY_M693_FREE_SET and STRICT_WITH_LEVER_PARITY), primary 100-job
 * horizon, all 3 full-cost accounting rules (search, startup, experience, confirmation 100% charged;
 * other customers never pay for one customer's optimization), answer gate, A/A noise calibration, and
 * clean per-backend binary policy UNCHANGED, and introduces four pre-declared structural levers:
 *   1. 3-stage Group Sequential Paired Confirmation with Bonferroni alpha-spending:
 *      Planned looks at cumulative clean pairs n in [3, 5, 8] (min=3, cap=8) with alpha-spending
 *      [0.015, 0.015, 0.020] (sum = 0.050, controlling overall familywise two-sided Type I error <= 0.05).
 *      Stops early as BETTER when CI upper bound < -noiseFloorPct (plus median < -1.5 * noiseFloorPct at n=3),
 *      WORSE when CI lower bound > +noiseFloorPct, or FUTILITY_CANNOT_PAY_BACK when even the optimistic CI lower
 *      bound cannot pay back non-confirmation one-time cost + spent confirmation cost over 100 jobs.
 *      Every executed attempt (clean or disturbed) is 100% billed into verificationCoreMs.
 *   2. Pre-Confirmation Payback Gate (multi-fidelity/pruning):
 *      Before paying confirmation, Shiyan estimates projected 100-job saving from its own search trial and
 *      a pre-freeze FLOP-linear baseline cost model (fitted strictly on training seed 70000101, 100% billed;
 *      zero peeking at held-out free arms). If projected 100-job saving <= 0 or < 0.5x projected overhead
 *      (search + 3-pair confirmation + amortized experience), Shiyan falls back to the declared default
 *      config at zero confirmation cost and records paybackGateTriggered=true (never a win).
 *   3. Honest Experience Cost:
 *      All live host profile, kernel compile, and training costs are measured and billed under the exact
 *      same three rules as M695/M697/M698.
 *   4. FMA-Enabled Compact AVX-512 Microkernels:
 *      Fixes M698's -std=c11 FMA contraction disable by compiling shiyan_m700_kernels.c with
 *      -ffp-contract=fast (emitting 196 AVX-512 vfmadd231pd instructions vs 0 in M698) and compiles
 *      matrix_trial.c at identical -O3 across all four per-backend binaries.
 *
 * Secondary reporting horizon: N=1,000 jobs is added as a pre-declared secondary customer-length horizon
 * alongside [1, 100, 10000]; N=100 remains the sole primary decision horizon.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS } from "./m693-protocol";
import { M695_PARITY_ARM, M695_TRAINING_SEEDS } from "./m695-protocol";
import { M698_DEV_SEEDS_EXCLUDED, M698_EXCLUDED_SEEDS, M698_TRAINING_SEEDS } from "./m698-protocol";

export const M700_MILESTONE = "M700" as const;

export const M700_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M700_PROTOCOL_REL_PATH = `${M700_RECEIPT_DIR}/m700-protocol.json` as const;
export const M700_TRAINING_RECEIPT_REL_PATH = `${M700_RECEIPT_DIR}/m700-training-experience-receipt.json` as const;
export const M700_RECEIPT_REL_PATH = `${M700_RECEIPT_DIR}/m700-heldout-receipt.json` as const;

export interface M700SeedHistoryEntry {
  readonly seed: number;
  readonly freezeCommit: string;
  readonly status: "drawn_and_completed" | "crashed_before_arm_results" | "rerun_same_seed_after_bugfix";
  readonly detail: string;
}

/**
 * Every seed ever used for M691/M693/M695/M697/M698/M699 held-out, pilot, crash, abandoned, dev, or training draws.
 */
export const M700_EXCLUDED_SEEDS = Array.from(
  new Set<number>([
    ...M698_EXCLUDED_SEEDS,
    ...M698_TRAINING_SEEDS,
    ...M698_DEV_SEEDS_EXCLUDED,
    199315609, // M698 held-out
    201386984, // M699 held-out
    69700999,  // M697 dev
    69900998,  // M699 dev
    ...M695_TRAINING_SEEDS,
  ]),
) as readonly number[];

/** Public pre-freeze training seed (disjoint from all prior excluded, training, and dev seeds). */
export const M700_TRAINING_SEEDS = [70000101] as const;
export const M700_DEV_SEEDS_EXCLUDED = [70000901, 70000998, 70000999] as const;

export const M700_SHIYAN_ARMS = ["M700_REUSE", "M700_FLAT", "M700_TRANSFER"] as const;
export type M700ShiyanArmId = (typeof M700_SHIYAN_ARMS)[number];

export const M700_PARITY_ARM = M695_PARITY_ARM;
export const M700_FREE_ARMS = [...BASELINE_ARMS, M700_PARITY_ARM] as const;
export type M700FreeArmId = (typeof M700_FREE_ARMS)[number];
export const M700_ALL_ARMS = [...M700_FREE_ARMS, ...M700_SHIYAN_ARMS] as const;
export type M700ArmId = (typeof M700_ALL_ARMS)[number];

export const M700_SUBSET = {
  family: "small_matrix_kernel" as const,
  workloadCount: 4,
  workloads: ["batched_gemm:small", "batched_gemm:medium", "fused_gemm_bias_relu:small", "fused_gemm_bias_relu:medium"] as const,
  justification:
    "Same 4 matrix workloads as M695/M697/M698; M700 combines valid 3-stage Bonferroni alpha-spending sequential confirmation, a pre-confirmation payback gate, honest experience accounting, and FMA-enabled AVX-512 microkernels.",
} as const;

export const M700_REPORTING_HORIZONS = [1, 100, 1000, 10000] as const;

export const M700_PRIMARY = {
  shiyanArm: "M700_REUSE" as const,
  jobCount: 100,
  secondaryCustomerHorizonJobCount: 1000,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M700_FREE_ARMS,
  ablationArms: ["M700_FLAT", "M700_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M700_SEQUENTIAL_CONFIRMATION = {
  ruleName: "THREE_STAGE_BONFERRONI_ALPHA_SPENDING_WITH_FUTILITY" as const,
  stageCumulativePairs: [3, 5, 8] as const,
  stageAlphas: [0.015, 0.015, 0.02] as const,
  totalFamilywiseAlpha: 0.05,
  stage1BetterMedianMultiplier: 1.5,
  futilityCheckEnabled: true,
} as const;

export const M700_PAYBACK_GATE = {
  enabled: true,
  minProjectedSavingRatioOfOverhead: 0.5,
  fallbackCandidateKind: "DEFAULTS" as const,
  peeksAtHeldOutFreeArms: false as const,
} as const;

export const M700_BUDGETS = {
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

export const M700_PROTOCOL = {
  milestone: M700_MILESTONE,
  protocolVersion: 1,
  evidenceLabel: "CPU_LIVE" as const,
  subset: M700_SUBSET,
  excludedSeeds: M700_EXCLUDED_SEEDS,
  trainingSeeds: M700_TRAINING_SEEDS,
  devSeedsExcluded: M700_DEV_SEEDS_EXCLUDED,
  freeArms: M700_FREE_ARMS,
  shiyanArms: M700_SHIYAN_ARMS,
  primary: M700_PRIMARY,
  reportingHorizons: M700_REPORTING_HORIZONS,
  budgets: M700_BUDGETS,
  sequentialConfirmation: M700_SEQUENTIAL_CONFIRMATION,
  paybackGate: M700_PAYBACK_GATE,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaCalibration: M693_AA_FIX_DOCUMENTATION,
  confirmationRule:
    "3-stage Group Sequential paired confirmation with Bonferroni alpha-spending: looks at cumulative clean pairs n in [3, 5, 8] with alphas [0.015, 0.015, 0.020] (sum=0.050, FWER<=0.05). Stops early as BETTER if CI high < -noiseFloorPct (and median < -1.5*noiseFloorPct at n=3), WORSE if CI low > +noiseFloorPct, or FUTILITY_CANNOT_PAY_BACK if optimistic 100-job saving at CI low < non-confirm one-time + spent confirm cost. Every executed attempt is 100% billed to verificationCoreMs.",
  paybackGateRule:
    "Before confirmation, estimate projected 100-job saving from Shiyan's search trial and the pre-freeze training baseline FLOP model (zero peeking at held-out free arms). If projected saving <= 0 or < 0.5x projected overhead (search + 3-pair confirm + amortized experience), fall back to DEFAULTS at 0 ms confirmation cost and record paybackGateTriggered=true.",
  binaryFairness:
    "Every backend (DEFAULTS, EXPERT_SETUP, OPENBLAS, LIBXSMM, SHIYAN, OPTUNA_LEVER_PARITY) compiles matrix_trial.c at identical -O3 and links only the libraries it calls (matrix_trial_naive -lm, matrix_trial_openblas -lopenblas -lm, matrix_trial_libxsmm -lxsmm -lopenblas -lm, matrix_trial_shiyan_m700 -lm).",
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M700_PROTOCOL_SHA256 = sha256Canonical(M700_PROTOCOL);
