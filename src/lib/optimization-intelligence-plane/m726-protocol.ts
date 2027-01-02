/**
 * M726 Medium-GEMM "Learn When NOT to Probe" + Billed Multi-Job Sequential Monitor Protocol (CPU_LIVE):
 *  - Owner standing plan (2027-01-02 06:19 AM PT): medium-GEMM specialist.
 *  - Keeps M722 frozen as control: m711-engine.ts, m722-engine.ts, and all historical receipts untouched.
 *  - Reuses M722 0/48 A/A calibration receipt (m722-engine.ts sha256 verified).
 *  - Protocol v2.1 unchanged (alpha=0.02 one-sided, exact Wilcoxon HL CI, noise floor min 3.0%).
 *  - Primary verdict = FULL-BUILD BILLING (amortized reported alongside); ALL build, monitor, and probe core-ms billed honestly.
 *  - All per-job speed deltas computed from PAIRED m722-engine block diffs (never non-paired ratios).
 *  - Safety bar (unchanged; never loosened):
 *      * Adversarial slower kernels (>=8, including modest 5-10% slowdowns): worst realized 100-job regression <= 5.0% (M725 formula).
 *      * Adversarial null kernels (8): worst realized 100-job regression <= 5.0% (M725 formula).
 *      * Positive specialists (16): low false-fallback rate (<= 12.5%, target 0%).
 *      * Per-row verdicts persisted to m726-training-safety.json BEFORE safety assertion.
 *  - Dev gate (pre-registered): medium_gemm workloads from 8 fresh dev seeds 72600991..72600998:
 *      >= 6/8 full-build v2.1 N=100 wins, worst paired regression <= +5%, beats frozen M722 medium_gemm
 *      full-build paired econ on the same 8 workloads with identical shared baseline.
 *    At most 2 dev attempts (Attempt 2 on fresh 72600981..72600988 after a training-only fix).
 *  - Held-out (if dev gate passes and freeze committed): medium_gemm from 4 fresh 726xxxxx seeds (>=3/4),
 *    then pre-registered repeat on 4 more fresh 726xxxxx seeds (>=3/4), plus no-regression check on other 3 classes (<=+5%).
 */
import { isM725SeedDisallowed, M725_REUSED_M722_AA_CALIBRATION_REL_PATH, M725_REUSED_M722_ENGINE_SHA256 } from "./m725-protocol";
import { M722_BILLING, M722_HONESTY_LABELS, M722_PROTOCOL_V2_1 } from "./m722-protocol";

export const M726_HONESTY_LABELS = M722_HONESTY_LABELS;
export const M726_PROTOCOL_V2_1 = M722_PROTOCOL_V2_1;
export const M726_BILLING = M722_BILLING;

export const M726_REUSED_M722_ENGINE_SHA256 = M725_REUSED_M722_ENGINE_SHA256;
export const M726_REUSED_M722_AA_CALIBRATION_REL_PATH = M725_REUSED_M722_AA_CALIBRATION_REL_PATH;

/** 12 standard medium_gemm training seeds (72600101..72600112) */
export const M726_TRAINING_STANDARD_SEEDS: readonly number[] = [
  72600101, 72600102, 72600103, 72600104,
  72600105, 72600106, 72600107, 72600108,
  72600109, 72600110, 72600111, 72600112,
];

/** 4 edge-shape medium_gemm training seeds (small/medium boundary & larger medium boundary) */
export const M726_TRAINING_EDGE_SPECS: readonly {
  readonly seed: number;
  readonly label: string;
  readonly m: number;
  readonly n: number;
  readonly k: number;
}[] = [
  { seed: 72600201, label: "edge_small_min_13x13x13", m: 13, n: 13, k: 13 },
  { seed: 72600202, label: "edge_small_asym_13x14x13", m: 13, n: 14, k: 13 },
  { seed: 72600203, label: "edge_large_max_20x20x20", m: 20, n: 20, k: 20 },
  { seed: 72600204, label: "edge_large_asym_20x19x20", m: 20, n: 19, k: 20 },
];

export const M726_TRAINING_SEEDS: readonly number[] = [
  ...M726_TRAINING_STANDARD_SEEDS,
  ...M726_TRAINING_EDGE_SPECS.map((e) => e.seed),
];

export const M726_DEV_SEEDS_ATTEMPT_1: readonly number[] = [
  72600991, 72600992, 72600993, 72600994,
  72600995, 72600996, 72600997, 72600998,
];

export const M726_DEV_SEEDS_ATTEMPT_2: readonly number[] = [
  72600981, 72600982, 72600983, 72600984,
  72600985, 72600986, 72600987, 72600988,
];

export function isM726SeedDisallowed(seed: number): boolean {
  if (isM725SeedDisallowed(seed)) return true;
  if (seed >= 70600000 && seed <= 72599999) return true;
  if (M726_TRAINING_SEEDS.includes(seed)) return true;
  if (M726_DEV_SEEDS_ATTEMPT_1.includes(seed)) return true;
  if (M726_DEV_SEEDS_ATTEMPT_2.includes(seed)) return true;
  return false;
}

export const M726_SAFETY_BAR = {
  maxWorstAdversarialSlowerM725RegPct: 5.0,
  maxWorstAdversarialNullM725RegPct: 5.0,
  maxPositiveFalseFallbackRate: 0.125,
  minAdversarialSlowerCount: 8,
} as const;

export const M726_FREEZE_GATE = {
  targetRegime: "medium_gemm" as const,
  totalDevMediumGemmWorkloads: 8,
  minV21N100Wins: 6,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM722FullBuildPairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  maxDevAttempts: 2,
} as const;

export const M726_HELDOUT_SPEC = {
  primaryRegime: "medium_gemm" as const,
  heldOutSeedsCount: 4,
  minHeldOutMediumGemmWins: 3,
  repeatSeedsCount: 4,
  minRepeatMediumGemmWins: 3,
  maxWorstPerJobRegressionPct: 5.0,
  otherClassesMaxWorstRegressionPct: 5.0,
  maxWorstRegressionPctAllClasses: 5.0,
} as const;

export const M726_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-verified-experience.json";
export const M726_TRAINING_SAFETY_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-training-safety.json";
export const M726_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-dev-comparison.json";
export const M726_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-protocol.json";
export const M726_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-heldout.json";
export const M726_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-heldout-repeat.json";
export const M726_NO_FREEZE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m726-no-freeze-training.json";
