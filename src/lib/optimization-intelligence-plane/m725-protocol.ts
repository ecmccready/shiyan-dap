/**
 * M725 Medium-GEMM "Learn When NOT to Probe" + Billed Canary Protocol (CPU_LIVE):
 *  - Owner standing plan (2027-01-02 06:19 AM PT): medium-GEMM specialist.
 *  - Keeps M722 frozen as control: m711-engine.ts, m722-engine.ts, and all historical receipts untouched.
 *  - Reuses M722 0/48 A/A calibration receipt (m722-engine.ts sha256 verified).
 *  - Protocol v2.1 unchanged (alpha=0.02 one-sided, exact Wilcoxon HL CI, noise floor min 3.0%).
 *  - Primary verdict = FULL-BUILD BILLING (amortized reported alongside); ALL build, canary, and probe core-ms billed honestly.
 *  - All per-job speed deltas computed from PAIRED m722-engine block diffs (never non-paired ratios).
 *  - Dev gate (pre-registered): medium_gemm workloads from 8 fresh dev seeds 72500991..72500998:
 *      >= 6/8 full-build v2.1 N=100 wins, worst paired regression <= +5%, beats frozen M722 medium_gemm
 *      full-build paired econ on the same 8 workloads with identical shared baseline.
 *    At most 2 dev attempts (Attempt 2 on fresh 72500981..72500988 after a training-only fix).
 *  - Held-out (if dev gate passes and freeze committed): medium_gemm from 4 fresh 725xxxxx seeds (>=3/4),
 *    then repeat on 4 more fresh 725xxxxx seeds (>=3/4), plus no-regression check on the other 3 classes (<=+5%).
 */
import { isM724SeedDisallowed, M724_REUSED_M722_AA_CALIBRATION_REL_PATH, M724_REUSED_M722_ENGINE_SHA256 } from "./m724-protocol";
import { M722_BILLING, M722_HONESTY_LABELS, M722_PROTOCOL_V2_1 } from "./m722-protocol";

export const M725_HONESTY_LABELS = M722_HONESTY_LABELS;
export const M725_PROTOCOL_V2_1 = M722_PROTOCOL_V2_1;
export const M725_BILLING = M722_BILLING;

export const M725_REUSED_M722_ENGINE_SHA256 = M724_REUSED_M722_ENGINE_SHA256;
export const M725_REUSED_M722_AA_CALIBRATION_REL_PATH = M724_REUSED_M722_AA_CALIBRATION_REL_PATH;

/** 12 standard medium_gemm training seeds (72500101..72500112) */
export const M725_TRAINING_STANDARD_SEEDS: readonly number[] = [
  72500101, 72500102, 72500103, 72500104,
  72500105, 72500106, 72500107, 72500108,
  72500109, 72500110, 72500111, 72500112,
];

/** 4 edge-shape medium_gemm training seeds (small/medium boundary & larger medium boundary) */
export const M725_TRAINING_EDGE_SPECS: readonly {
  readonly seed: number;
  readonly label: string;
  readonly m: number;
  readonly n: number;
  readonly k: number;
}[] = [
  { seed: 72500201, label: "edge_small_min_13x13x13", m: 13, n: 13, k: 13 },
  { seed: 72500202, label: "edge_small_asym_13x14x13", m: 13, n: 14, k: 13 },
  { seed: 72500203, label: "edge_large_max_20x20x20", m: 20, n: 20, k: 20 },
  { seed: 72500204, label: "edge_large_asym_20x19x20", m: 20, n: 19, k: 20 },
];

export const M725_TRAINING_SEEDS: readonly number[] = [
  ...M725_TRAINING_STANDARD_SEEDS,
  ...M725_TRAINING_EDGE_SPECS.map((e) => e.seed),
];

export const M725_DEV_SEEDS_ATTEMPT_1: readonly number[] = [
  72500991, 72500992, 72500993, 72500994,
  72500995, 72500996, 72500997, 72500998,
];

export const M725_DEV_SEEDS_ATTEMPT_2: readonly number[] = [
  72500981, 72500982, 72500983, 72500984,
  72500985, 72500986, 72500987, 72500988,
];

export function isM725SeedDisallowed(seed: number): boolean {
  if (isM724SeedDisallowed(seed)) return true;
  if (seed >= 72400000 && seed <= 72499999) return true;
  if (M725_TRAINING_SEEDS.includes(seed)) return true;
  if (M725_DEV_SEEDS_ATTEMPT_1.includes(seed)) return true;
  if (M725_DEV_SEEDS_ATTEMPT_2.includes(seed)) return true;
  return false;
}

export const M725_FREEZE_GATE = {
  targetRegime: "medium_gemm" as const,
  totalDevMediumGemmWorkloads: 8,
  minV21N100Wins: 6,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM722FullBuildPairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  maxDevAttempts: 2,
} as const;

export const M725_HELDOUT_SPEC = {
  primaryRegime: "medium_gemm" as const,
  heldOutSeedsCount: 4,
  minHeldOutMediumGemmWins: 3,
  repeatSeedsCount: 4,
  minRepeatMediumGemmWins: 3,
  maxWorstRegressionPctAllClasses: 5.0,
} as const;

export const M725_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m725-experience-receipt.json";
export const M725_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m725-dev-comparison.json";
export const M725_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m725-protocol.json";
export const M725_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m725-sealed-heldout.json";
export const M725_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m725-sealed-heldout-repeat.json";
