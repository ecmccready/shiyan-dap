/**
 * M715 Gemm-Specialist + Pre-Probe Skip Prior Protocol (CPU_LIVE).
 * Reuses byte-identical M711 calibrated measurement engine (m711-engine.ts) and A/A calibration receipt.
 * Protocol v2.1 statistical gate is unchanged.
 */
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM, M714_PROTOCOL_V2_1 } from "./m714-protocol";

export const M715_PROTOCOL_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m715-protocol.json" as const;
export const M715_EXPERIENCE_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m715-experience-receipt.json" as const;
export const M715_DEV_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m715-dev-comparison.json" as const;
export const M715_HELDOUT_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout.json" as const;
export const M715_HELDOUT_REPEAT_RECEIPT_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout-repeat.json" as const;

export const M715_CALIBRATION_REUSE = M714_CALIBRATION_REUSE;
export const M715_BUDGETS = M714_BUDGETS;
export const M715_PAYBACK_CONFIRM = M714_PAYBACK_CONFIRM;
export const M715_PROTOCOL_V2_1 = M714_PROTOCOL_V2_1;

export const M715_PRIOR_EXPERIENCE_RECEIPTS = {
  m712ArchiveRelPath: "src/lib/optimization-intelligence-plane/receipts/m712-archive-receipt.json",
  m713HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json",
  m714ExperienceRelPath: "src/lib/optimization-intelligence-plane/receipts/m714-experience-receipt.json",
  m714HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json",
} as const;

export const M715_TRAINING_SEEDS = [
  71500101, 71500102, 71500103, 71500104,
  71500105, 71500106, 71500107, 71500108,
] as const;

export const M715_DEV_SEED_PAIRS = [
  [71500997, 71500998],
  [71500993, 71500994],
] as const;

export const M715_DEV_SEEDS_EXCLUDED = [
  // Prior milestones & held-out seeds
  468265460, 525662756, 661660087, 71390531, 71426638,
  // M715 training seeds
  71500101, 71500102, 71500103, 71500104, 71500105, 71500106, 71500107, 71500108,
  // M715 dev & reserved fallback dev seeds
  71500997, 71500998, 71500993, 71500994, 71500995, 71500996, 71500991, 71500992,
] as const;

export const M715_PRE_PROBE_SKIP = {
  /** Target ceiling on billed overhead for the pre-probe skip path (<= 5ms). */
  maxSkipOverheadCoreMs: 5.0,
  /** Minimum predicted per-job gain (%) required to justify compiling/probing Shiyan instead of skipping pre-probe. */
  minPredictedGainPct: 5.0,
  /** Minimum predicted N=100 net payback (ms) after amortized compile + expected probe required to enter probe. */
  minPredictedNetPayback100Ms: 0.0,
} as const;

export const M715_FREEZE_GATE = {
  minV21N100WinsPerPair: 3,
  workloadsPerPair: 8,
  totalDevWorkloads: 16,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM714PairedEcon: true,
  mustBeatM706PairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireCalibrationPassed: true,
} as const;

export const M715_HONESTY_LABELS = {
  cpuHost: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5: "0/5",
  physicalBoard: "needs real board",
} as const;
