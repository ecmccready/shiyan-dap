/**
 * M722 Protocol: Symmetric Low-Noise Measurement Engine (Full-Build Primary)
 *  - Leaves m711-engine.ts 100% untouched (verified by SHA-256).
 *  - Creates m722-engine.ts reducing measurement variance symmetrically in BOTH arms:
 *    same-core taskset pinning (core 2), 3 alternating warmup pairs (6 runs), 1 symmetric
 *    wake-discard pair after waitForQuietHost(), 2 counterbalanced (AB, BA) cycles per block
 *    (4 timed pairs per block), 24 counterbalanced blocks (96 timed pairs; exactAlpha=0.0197 <= 0.02),
 *    and A/A noise floor measured with the exact same improved block procedure.
 *  - Protocol v2.1 statistical gate UNCHANGED: alpha = 0.02 one-sided, exact Wilcoxon
 *    Hodges-Lehmann CI, unchanged M675 noise-floor guard formula with min 3.0%.
 *  - M721 decision stack (K5_R3_w45_z100) and M720 prebuilt specialist binaries UNCHANGED.
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (every run charged full unamortized build + load/verify
 *    + 100% of extra probe pairs). Amortized billing (build/100) reported alongside.
 *  - Pre-freeze A/A calibration run EXACTLY ONCE on fresh seeds 72200901..72200906 (48 checks).
 */
import { isM721SeedDisallowed } from "./m721-protocol";
import { M722_MEASUREMENT_CONFIG } from "./m722-engine";

export const M722_HONESTY_LABELS = {
  matrixBenchmarks: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5Status: "0/5 (needs real board)",
  physicalBoardStatus: "needs real board",
  customerResult: false,
  billingWritesDisabled: true,
} as const;

export const M722_PROTOCOL_V2_1 = {
  version: "v2.1",
  interleavedBlocks: M722_MEASUREMENT_CONFIG.interleavedBlocks, // 24
  counterbalancedCyclesPerBlock: M722_MEASUREMENT_CONFIG.counterbalancedCyclesPerBlock, // 1
  interleavedPairs: M722_MEASUREMENT_CONFIG.interleavedBlocks * M722_MEASUREMENT_CONFIG.counterbalancedCyclesPerBlock * 2, // 48
  warmupPairs: M722_MEASUREMENT_CONFIG.warmupPairs, // 3
  wakeDiscardPairsPerBlock: M722_MEASUREMENT_CONFIG.wakeDiscardPairsPerBlock, // 1
  alphaOneSided: 0.02,
  exactSignK: 78,
  exactAlpha: 0.0197,
  noiseFloorMinPct: 3.0,
  primaryJobCount: 100,
  secondaryJobCount: 1000,
  aaCalibrationAttempt1FailedSeeds: [72200901, 72200902, 72200903, 72200904, 72200905, 72200906] as readonly number[],
  aaCalibrationAttempt2InconclusiveSeeds: [72200911, 72200912, 72200913, 72200914, 72200915, 72200916] as readonly number[],
  aaCalibrationFreshSeeds: [72200921, 72200922, 72200923, 72200924, 72200925, 72200926] as readonly number[],
  aaCalibrationMinChecks: 48,
  aaCalibrationMaxFalseWinRatePct: 5.0,
  aaCalibrationMaxShiyanArmFalseWinRatePct: 5.0,
} as const;

export const M722_BILLING = {
  primaryBilling: "FULL_BUILD" as const,
  secondaryBilling: "AMORTIZED" as const,
  amortizationWorkloadsPerClass: 100,
  extraProbeBilling: "100% of every probe pair beyond the 5 base search samples added to fixedShiyanOneTimeCoreMs",
  evaluationMeasurementOverhead:
    "Symmetric post-decision evaluation harness time (measureM722InterleavedPairs + measureM722Aa) is applied identically to both arms and reported separately; all Shiyan search/probe/load/verify/build overhead remains 100% billed as before.",
} as const;

export const M722_TRAINING_SEEDS: readonly number[] = [
  72200101, 72200102, 72200103, 72200104,
];

export const M722_DEV_SEED_PAIRS: readonly (readonly [number, number])[] = [
  [72200997, 72200998],
  [72200993, 72200994],
];

export const M722_FREEZE_GATE = {
  primaryBilling: "FULL_BUILD" as const,
  minV21N100WinsPerPair: 3,
  maxWorstPerJobRegressionPct: 5.0,
  totalDevWorkloads: 16,
  baselineStrategyToBeat: "M721" as const,
  baselineEngineNote: "Frozen M721 runs under its OWN original m711-engine.ts on the identical workloads and shared free baseline.",
} as const;

export const M722_TRAINING_NOISE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-training-noise-comparison.json";
export const M722_AA_CALIBRATION_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration.json";
export const M722_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-dev-comparison.json";
export const M722_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-protocol.json";
export const M722_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout.json";
export const M722_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout-repeat.json";
export const M722_REPLICATION_PREREG_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-preregistration.json";
export const M722_REPLICATION_SEED1_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed1.json";
export const M722_REPLICATION_SEED2_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed2.json";

export function isM722SeedDisallowed(seed: number): boolean {
  if (isM721SeedDisallowed(seed)) return true;
  // Block all 721xxxxx seeds
  if (seed >= 72100000 && seed <= 72199999) return true;
  // Block M722 training (722001xx) and calibration/dev (722009xx) seeds
  if (seed >= 72200100 && seed <= 72200199) return true;
  if (seed >= 72200900 && seed <= 72200999) return true;
  return false;
}
