/**
 * M716 Lean-Compile Gemm & Best-Free-Aware Skip Prior Protocol (CPU_LIVE).
 *  - Protocol v2.1 UNCHANGED (exact Wilcoxon HL, 16 counterbalanced blocks, alpha=0.02, M675 guard >=3%).
 *  - m711-engine.ts UNCHANGED (byte-identical SHA-256 3c89518e...; M711 A/A calibration 2/48=4.17%, SHIYAN 0/24 reused).
 *  - Lazy per-class compile with within-run cache & honestly billed cold misses (zero persistent cross-run cache).
 *  - Dynamic admission by measured paired training median including compile cost amortized at N=100 (716001xx only).
 *  - Best-free-aware pre-probe skip prior (uses bestFreeArm + measuredBestFreeCoreMs + LOSO uncertainty, <=5ms billed).
 *  - Fused decision path UNCHANGED from M714/M715.
 */
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM, M714_PROTOCOL_V2_1 } from "./m714-protocol";

export const M716_PROTOCOL_V2_1 = M714_PROTOCOL_V2_1;
export const M716_CALIBRATION_REUSE = M714_CALIBRATION_REUSE;
export const M716_PAYBACK_CONFIRM = M714_PAYBACK_CONFIRM;
export const M716_BUDGETS = M714_BUDGETS;

export const M716_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m716-experience-receipt.json";
export const M716_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m716-dev-comparison.json";
export const M716_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m716-protocol.json";
export const M716_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout.json";
export const M716_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout-repeat.json";

export const M716_PRIOR_EXPERIENCE_RECEIPTS = {
  m714HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json",
  m715ExperienceRelPath: "src/lib/optimization-intelligence-plane/receipts/m715-experience-receipt.json",
  m715HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout.json",
} as const;

export const M716_TRAINING_SEEDS = [
  71600101, 71600102, 71600103, 71600104,
  71600105, 71600106, 71600107, 71600108,
] as const;

export const M716_DEV_SEED_PAIRS = [
  [71600997, 71600998],
  [71600993, 71600994],
] as const;

export const M716_DEV_SEEDS_EXCLUDED = [
  // Prior milestones & sealed held-out seeds
  468265460, 525662756, 661660087, 71390531, 71426638, 71510947,
  // M716 training seeds
  71600101, 71600102, 71600103, 71600104, 71600105, 71600106, 71600107, 71600108,
  // M716 dev & reserved fallback dev seeds
  71600997, 71600998, 71600993, 71600994, 71600995, 71600996, 71600991, 71600992,
] as const;

export const M716_PRE_PROBE_SKIP = {
  /** Target ceiling on billed overhead for the pre-probe skip path (<= 5ms). */
  maxSkipOverheadCoreMs: 5.0,
  /** Uncertainty multiplier (z) subtracted from predicted gain % before comparing against guard %. */
  uncertaintyZ: 0.75,
  /** Minimum guard floor (%) for gemm pre-probe skip. */
  minGuardPct: 3.0,
} as const;

export const M716_FREEZE_GATE = {
  minV21N100WinsPerPair: 3,
  workloadsPerPair: 8,
  totalDevWorkloads: 16,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM715PairedEcon: true,
  mustBeatM714PairedEcon: true,
  mustBeatM706PairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireCalibrationPassed: true,
} as const;

export const M716_HONESTY_LABELS = {
  cpuHost: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5: "0/5",
  physicalBoard: "needs real board",
} as const;
