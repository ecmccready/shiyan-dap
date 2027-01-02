/**
 * M720 Full-Build-Cost Frontier Win Protocol (CPU_LIVE):
 *  - Protocol v2.1 UNCHANGED (exact Wilcoxon HL, 16 counterbalanced blocks, alpha=0.02, M675 guard >=3%).
 *  - m711-engine.ts UNCHANGED (byte-identical SHA-256 3c89518e...; M711 A/A calibration 2/48=4.17%, SHIYAN 0/24 reused).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (each held-out run charged its full artifact build cost).
 *    Amortized billing (buildMs / 100 workloads per class) is reported in parallel on every receipt.
 *  - Improvement 1 (Build cost): ultra-lean single-class C units (zero std headers, -O0 cold scalar/dispatch,
 *    trimmed intermediate tail loops) + targeted lean compile profiles (OG_LEAN, O1_FAST, O1_LEAN, O2_LEAN),
 *    admitted strictly on training seeds 72000101..72000108 by the M718 rule: within 1.0pp of the fastest
 *    training delta, then lowest buildMs.
 *  - Improvement 2 (GEMM fallback): robust Hodges-Lehmann + MAD-SE probe gate replacing M718's non-robust
 *    mean/SD probe gate (which was sensitive to single-sample jitter spikes and had a 0.25ms SE floor),
 *    validated by 8-fold LOSO CV on training seeds 72000101..72000108.
 *  - Fused decision path UNCHANGED (proven M714 payback-aware controller).
 */
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM, M714_PROTOCOL_V2_1 } from "./m714-protocol";

export const M720_PROTOCOL_V2_1 = M714_PROTOCOL_V2_1;
export const M720_CALIBRATION_REUSE = M714_CALIBRATION_REUSE;
export const M720_PAYBACK_CONFIRM = M714_PAYBACK_CONFIRM;
export const M720_BUDGETS = M714_BUDGETS;

export const M720_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-experience-receipt.json";
export const M720_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-dev-comparison.json";
export const M720_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-protocol.json";
export const M720_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-sealed-heldout.json";
export const M720_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-sealed-heldout-repeat.json";
export const M720_REPLICATION_PREREG_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-replication-preregistration.json";
export const M720_REPLICATION_SEED1_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-replication-seed1.json";
export const M720_REPLICATION_SEED2_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m720-replication-seed2.json";

export const M720_TRAINING_SEEDS = [
  72000101, 72000102, 72000103, 72000104,
  72000105, 72000106, 72000107, 72000108,
] as const;

export const M720_DEV_SEED_PAIRS = [
  [72000997, 72000998],
  [72000993, 72000994],
] as const;

export const M720_DEV_SEEDS_EXCLUDED = [
  // Earlier milestone sealed seeds
  468265460, 525662756, 661660087, 71390531, 71426638, 71510947, 71652647, 71659911,
  71724593, 71714623, 71859736, 71822150, 71856001, 71872938, 71953494, 71908127,
  // M720 training seeds
  72000101, 72000102, 72000103, 72000104, 72000105, 72000106, 72000107, 72000108,
  // M720 reserved A/A seeds
  72000901, 72000902, 72000903, 72000904, 72000905, 72000906,
  // M720 dev & reserved fallback dev seeds
  72000997, 72000998, 72000993, 72000994, 72000995, 72000996, 72000991, 72000992,
] as const;

export function isM720SeedDisallowed(seed: number): boolean {
  if (!Number.isInteger(seed) || seed <= 0) return true;
  if (seed >= 69700000 && seed <= 71999999) return true;
  if ((M720_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seed)) return true;
  return false;
}

export const M720_BILLING = {
  primaryBilling: "FULL_BUILD" as const,
  secondaryBilling: "AMORTIZED_100" as const,
  amortizationWorkloadsPerClass: 100,
  measureLoadVerifyLive: true,
  reportAmortizedAlongside: true,
  justification:
    "Primary verdict charges each workload its FULL unamortized specialist artifact build cost (plus live load/SHA-256 verify and live probe/confirm cost). Amortized billing (buildMs / 100 workloads per class) is reported in parallel for continuity with M717-M719.",
} as const;

export const M720_PRE_PROBE_SKIP = {
  mode: "CLEAR_NO_ADVANTAGE_ONLY" as const,
  ucbZ: 0.5,
  minArmSamplesForSkip: 3,
  mediumGemmDefaultCheapProbe: true,
  maxSkipOverheadCoreMs: 5.0,
} as const;

export const M720_GEMM_PROBE_GATE = {
  /** Robust Hodges-Lehmann location minus z * MAD-based SE must clear the noise-floor guard. */
  estimator: "HODGES_LEHMANN_MAD" as const,
  uncertaintyZ: 0.5,
  minRobustSeMs: 0.1,
  minGuardPct: 3.0,
  minValidPairs: 3,
  requireMajorityPositive: true,
} as const;

export const M720_FREEZE_GATE = {
  primaryBilling: "FULL_BUILD" as const,
  minV21N100WinsPerPair: 3,
  maxWorstPerJobRegressionPct: 5.0,
  requireBeatsM718FullBuildPairedEcon: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireIdenticalSharedBaseline: true,
  requireCalibrationPassed: true,
  devSeedPairs: M720_DEV_SEED_PAIRS,
  totalDevWorkloads: 16,
} as const;

export const M720_HONESTY_LABELS = {
  cpuHost: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5: "0/5",
  physicalBoard: "needs real board",
} as const;
