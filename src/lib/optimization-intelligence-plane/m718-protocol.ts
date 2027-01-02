/**
 * M718 Medium-GEMM Cheap Prebuilt Probe + Reduced Build-Cost Prebuilt Artifacts Protocol (CPU_LIVE).
 *  - Protocol v2.1 UNCHANGED (exact Wilcoxon HL, 16 counterbalanced blocks, alpha=0.02, M675 guard >=3%).
 *  - m711-engine.ts UNCHANGED (byte-identical SHA-256 3c89518e...; M711 A/A calibration 2/48=4.17%, SHIYAN 0/24 reused).
 *  - Part A confirmatory replication of frozen M717 (ac04175b) sealed BEFORE any M718 changes (seeds 71859736, 71822150).
 *  - Improvement 1 (Medium GEMM): replace M717's over-eager LCB pre-probe skip with a cheap probe using the
 *    prebuilt artifact, deploying when probe advantage minus uncertainty clears the guard threshold. Keep
 *    pre-probe skip ONLY when training clearly shows no advantage (UCB = predictedGainPct + ucbZ*uncertaintyPct < 0).
 *  - Improvement 2 (Build cost): lean single-class C specialists (small_fused NV1-only, medium_fused NV23-only,
 *    lean single-variant GEMM without <string.h>) with compiler flag profile (-O1_LEAN vs -O2_LEAN) selected
 *    per class strictly on training seeds 71800101..71800108 by full-build-aware 100-job paired economic score.
 *  - Same pre-registered amortization rule (buildMs / 100 workloads per class) + live load/SHA-256 verify,
 *    with full unamortized build-cost sensitivity reported on every held-out receipt.
 */
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM, M714_PROTOCOL_V2_1 } from "./m714-protocol";

export const M718_PROTOCOL_V2_1 = M714_PROTOCOL_V2_1;
export const M718_CALIBRATION_REUSE = M714_CALIBRATION_REUSE;
export const M718_PAYBACK_CONFIRM = M714_PAYBACK_CONFIRM;
export const M718_BUDGETS = M714_BUDGETS;

export const M718_PART_A_PREREG_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-preregistration.json";
export const M718_PART_A_SEED1_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed1.json";
export const M718_PART_A_SEED2_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed2.json";

export const M718_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-experience-receipt.json";
export const M718_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-dev-comparison.json";
export const M718_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-protocol.json";
export const M718_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json";
export const M718_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout-repeat.json";

export const M718_PART_A_REPLICATION_SEEDS = [71859736, 71822150] as const;

export const M718_TRAINING_SEEDS = [
  71800101, 71800102, 71800103, 71800104,
  71800105, 71800106, 71800107, 71800108,
] as const;

export const M718_DEV_SEED_PAIRS = [
  [71800997, 71800998],
  [71800993, 71800994],
] as const;

export const M718_DEV_SEEDS_EXCLUDED = [
  // Prior milestones & sealed held-out seeds
  468265460, 525662756, 661660087, 71390531, 71426638, 71510947, 71652647, 71659911, 71724593, 71714623,
  // Part A confirmatory replication seeds (disallowed for Part B)
  71859736, 71822150,
  // M718 training seeds
  71800101, 71800102, 71800103, 71800104, 71800105, 71800106, 71800107, 71800108,
  // M718 A/A reserved seeds
  71800901, 71800902, 71800903, 71800904, 71800905, 71800906,
  // M718 dev & reserved fallback dev seeds
  71800997, 71800998, 71800993, 71800994, 71800995, 71800996, 71800991, 71800992,
] as const;

export const M718_PREBUILT_BILLING = {
  amortizationWorkloadsPerClass: 100,
  measureLoadVerifyLive: true,
  reportFullBuildSensitivity: true,
  justification:
    "Each admitted specialist class (small_gemm, medium_gemm, small_fused, medium_fused) is compiled once per host CPU profile during training (718001xx) using minimal single-kernel C units and training-selected lean compiler flags (-O1_LEAN vs -O2_LEAN). Each class build cost is conservatively amortized over 100 workloads of that class (10,000 jobs at N=100) plus live-measured per-use load/SHA-256 verification. Full unamortized build cost is reported in parallel as sensitivity.",
} as const;

export const M718_PRE_PROBE_SKIP = {
  mode: "CLEAR_NO_ADVANTAGE_ONLY" as const,
  /** Skip pre-probe ONLY when training UCB (predictedGainPct + ucbZ * uncertaintyPct) < 0 (clearly no advantage). */
  ucbZ: 0.5,
  minArmSamplesForSkip: 3,
  /** Medium gemm uses cheap prebuilt probe by default; skip only if training UCB < 0 with sufficient evidence. */
  mediumGemmDefaultCheapProbe: true,
  maxSkipOverheadCoreMs: 5.0,
} as const;

export const M718_GEMM_PROBE_GATE = {
  /** Deploy gemm specialist only if probe meanDiff - uncertaintyZ * se >= effNoiseFloorPct * bestFreeMs. */
  uncertaintyZ: 1.0,
  minGuardPct: 3.0,
} as const;

export const M718_FREEZE_GATE = {
  minV21N100WinsPerPair: 3,
  maxWorstPerJobRegressionPct: 5.0,
  requireBeatsM717PairedEcon: true,
  requireBeatsM716PairedEcon: true,
  requireBeatsM706PairedEcon: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireIdenticalSharedBaseline: true,
  requireCalibrationPassed: true,
  devSeedPairs: M718_DEV_SEED_PAIRS,
  totalDevWorkloads: 16,
} as const;

export const M718_HONESTY_LABELS = {
  cpuHost: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5: "0/5",
  physicalBoard: "needs real board",
} as const;
