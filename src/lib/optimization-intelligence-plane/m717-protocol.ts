/**
 * M717 Billed Prebuilt Specialist Artifacts & Decide-Before-Compile Protocol (CPU_LIVE).
 *  - Protocol v2.1 UNCHANGED (exact Wilcoxon HL, 16 counterbalanced blocks, alpha=0.02, M675 guard >=3%).
 *  - m711-engine.ts UNCHANGED (byte-identical SHA-256 3c89518e...; M711 A/A calibration 2/48=4.17%, SHIYAN 0/24 reused).
 *  - Billed prebuilt artifacts: during TRAINING ONLY (717001xx), build each admitted specialist binary once for this
 *    host's CPU profile. Bill honestly via pre-registered conservative amortization (buildMs / 100 workloads per class)
 *    plus live-timed per-use load/verify (CPU profile check + ELF SHA-256 verify).
 *  - Like-for-like comparison: free baselines (LIBXSMM, OpenBLAS, DEFAULTS) are also prebuilt libraries compiled once
 *    per host/ISA and amortized across workloads.
 *  - Full-build-cost sensitivity: every held-out receipt ALSO reports exact v2.1 results with 100% of the class build
 *    cost charged to each held-out workload (zero amortization), alongside the primary pre-registered verdict.
 *  - Decide before compile: with prebuilt artifacts available, probing costs only the probe itself + load/verify.
 *    For gemm, if probe advantage minus uncertainty is below the guard-implied threshold, fall back immediately with
 *    zero compile cost and zero confirm cost.
 */
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM, M714_PROTOCOL_V2_1 } from "./m714-protocol";

export const M717_PROTOCOL_V2_1 = M714_PROTOCOL_V2_1;
export const M717_CALIBRATION_REUSE = M714_CALIBRATION_REUSE;
export const M717_PAYBACK_CONFIRM = M714_PAYBACK_CONFIRM;
export const M717_BUDGETS = M714_BUDGETS;

export const M717_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m717-experience-receipt.json";
export const M717_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m717-dev-comparison.json";
export const M717_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m717-protocol.json";
export const M717_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m717-sealed-heldout.json";
export const M717_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m717-sealed-heldout-repeat.json";

export const M717_PRIOR_EXPERIENCE_RECEIPTS = {
  m714HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json",
  m715HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout.json",
  m716HeldoutPrimaryRelPath: "src/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout.json",
  m716HeldoutRepeatRelPath: "src/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout-repeat.json",
} as const;

export const M717_TRAINING_SEEDS = [
  71700101, 71700102, 71700103, 71700104,
  71700105, 71700106, 71700107, 71700108,
] as const;

export const M717_DEV_SEED_PAIRS = [
  [71700997, 71700998],
  [71700993, 71700994],
] as const;

export const M717_DEV_SEEDS_EXCLUDED = [
  // Prior milestones & sealed held-out seeds
  468265460, 525662756, 661660087, 71390531, 71426638, 71510947, 71652647, 71659911,
  // M717 training seeds
  71700101, 71700102, 71700103, 71700104, 71700105, 71700106, 71700107, 71700108,
  // M717 dev & reserved fallback dev seeds
  71700997, 71700998, 71700993, 71700994, 71700995, 71700996, 71700991, 71700992,
] as const;

export const M717_PREBUILT_BILLING = {
  /**
   * Conservative amortization denominator: each class's once-per-host-profile prebuilt binary
   * build cost is amortized across 100 workloads of that class (10,000 jobs at N=100 jobs/workload).
   * Pre-registered before dev/held-out and never tuned.
   * Free baselines (LIBXSMM, OpenBLAS, DEFAULTS) are also prebuilt libraries compiled once per CPU
   * architecture and amortized across millions of jobs, making this a conservative like-for-like rule.
   */
  amortizationWorkloadsPerClass: 100,
  /** Every workload invocation live-times CPU profile compatibility + ELF SHA-256 verification. */
  measureLoadVerifyLive: true,
  /** Held-out receipts ALSO compute exact v2.1 verdicts charging 100% of class buildMs per workload. */
  reportFullBuildSensitivity: true,
  justification:
    "Each admitted specialist binary is compiled once per host CPU profile during training (717001xx), " +
    "matching free baselines (LIBXSMM/OpenBLAS/DEFAULTS) which are prebuilt libraries. " +
    "We conservatively amortize each class build cost over 100 workloads of that class (10,000 jobs at N=100) " +
    "and add live-measured per-use load/SHA-256 verification cost. Full unamortized build cost is reported in parallel as sensitivity.",
} as const;

export const M717_GEMM_PROBE_GATE = {
  /** Uncertainty multiplier (z) subtracted from mean paired probe advantage before comparing to guard. */
  uncertaintyZ: 1.0,
  /** Minimum noise-floor guard (%) matching M675/v2.1. */
  minGuardPct: 3.0,
} as const;

export const M717_PRE_PROBE_SKIP = {
  maxSkipOverheadCoreMs: 5.0,
  uncertaintyZ: 0.75,
  minGuardPct: 3.0,
} as const;

export const M717_FREEZE_GATE = {
  minV21N100WinsPerPair: 3,
  workloadsPerPair: 8,
  totalDevWorkloads: 16,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM716PairedEcon: true,
  mustBeatM714PairedEcon: true,
  mustBeatM706PairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireCalibrationPassed: true,
} as const;

export const M717_HONESTY_LABELS = {
  cpuHost: "CPU_LIVE",
  virtualSilicon: "SIMULATION_ONLY",
  ecp5: "0/5",
  physicalBoard: "needs real board",
} as const;
