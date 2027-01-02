/**
 * M721 Protocol: Robust Probe + Prior-Informed Empirical-Bayes Deploy Decision (Full-Build Primary)
 *  - Changes vs M720 ONLY:
 *    1) Robust paired probe (Hodges-Lehmann + MAD-SE, symmetric waitForQuiet, training-chosen pair count,
 *       and retry-on-inconclusive up to a small budget) applied uniformly to BOTH GEMM and Fused.
 *    2) Prior-informed empirical-Bayes deploy decision combining class prior (learned from training seeds
 *       72100101..72100108 + pre-M720 sealed receipts M718/M719, never any M720 held-out/dev or M721 dev/held-out)
 *       with the live robust probe.
 *  - Prebuilt specialist binaries: reused unchanged from M720 (verified by SHA-256).
 *  - Measurement engine (m711-engine.ts): 100% byte-identical (M711 A/A calibration reused).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (every run charged full unamortized build + load/verify + all probe pairs).
 *    Amortized billing (build/100) reported alongside.
 *  - Protocol v2.1 unchanged.
 */
import { isM720SeedDisallowed } from "./m720-protocol";

export const M721_HONESTY_LABELS = {
  matrixBenchmarks: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5Status: "0/5 (needs real board)",
  physicalBoardStatus: "needs real board",
  customerResult: false,
  billingWritesDisabled: true,
} as const;

export const M721_PROTOCOL_V2_1 = {
  version: "v2.1",
  interleavedBlocks: 16,
  interleavedPairs: 32,
  alphaOneSided: 0.02,
  exactSignK: 28,
  exactAlpha: 0.0193,
  noiseFloorMinPct: 3.0,
  primaryJobCount: 100,
  secondaryJobCount: 1000,
} as const;

export const M721_BILLING = {
  primaryBilling: "FULL_BUILD" as const,
  secondaryBilling: "AMORTIZED" as const,
  amortizationWorkloadsPerClass: 100,
  extraProbeBilling: "100% of every probe pair beyond the 5 base search samples added to fixedShiyanOneTimeCoreMs",
} as const;

export const M721_TRAINING_SEEDS: readonly number[] = [
  72100101, 72100102, 72100103, 72100104,
];

/**
 * Prior sealed receipts strictly BEFORE M720's held-out (M718 + M719 only).
 * Never includes M720 dev/held-out/replication or any M721 dev/held-out seeds.
 */
export const M721_PRIOR_SEALED_RECEIPT_REL_PATHS: readonly string[] = [
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json",
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout-repeat.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed2.json",
];

export const M721_DEV_SEED_PAIRS: readonly (readonly [number, number])[] = [
  [72100997, 72100998],
  [72100993, 72100994],
];

export const M721_FREEZE_GATE = {
  primaryBilling: "FULL_BUILD" as const,
  minV21N100WinsPerPair: 3,
  maxWorstPerJobRegressionPct: 5.0,
  totalDevWorkloads: 16,
  baselineStrategyToBeat: "M720" as const,
} as const;

export const M721_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-experience-receipt.json";
export const M721_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-dev-comparison.json";
export const M721_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-protocol.json";
export const M721_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-sealed-heldout.json";
export const M721_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-sealed-heldout-repeat.json";
export const M721_REPLICATION_PREREG_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-replication-preregistration.json";
export const M721_REPLICATION_SEED1_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-replication-seed1.json";
export const M721_REPLICATION_SEED2_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m721-replication-seed2.json";

export function isM721SeedDisallowed(seed: number): boolean {
  if (isM720SeedDisallowed(seed)) return true;
  // Block all 720xxxxx seeds
  if (seed >= 72000000 && seed <= 72099999) return true;
  // Block M721 training (721001xx) and calibration/dev (721009xx) seeds
  if (seed >= 72100100 && seed <= 72100199) return true;
  if (seed >= 72100900 && seed <= 72100999) return true;
  return false;
}
