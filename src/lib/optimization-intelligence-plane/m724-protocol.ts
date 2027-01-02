/**
 * M724 Medium-GEMM Quiet Probe & Lean Build Protocol (CPU_LIVE):
 *  - Owner standing plan (2027-01-02 06:19 AM PT): medium-GEMM specialist.
 *  - Keeps M722 frozen as control: m711-engine.ts, m722-engine.ts, and all historical receipts untouched.
 *  - Reuses M722 0/48 A/A calibration receipt (m722-engine.ts sha256 verified).
 *  - Protocol v2.1 unchanged (alpha=0.02 one-sided, exact Wilcoxon HL CI, noise floor min 3.0%).
 *  - Primary verdict = FULL-BUILD BILLING (amortized reported alongside); ALL probe core-ms billed honestly.
 *  - All per-job speed deltas computed from PAIRED m722-engine block diffs (never non-paired ratios).
 *  - Dev gate (pre-registered): medium_gemm workloads from 8 fresh dev seeds 72400991..72400998:
 *      >= 6/8 full-build v2.1 N=100 wins, worst paired regression <= +5%, beats frozen M722 medium_gemm
 *      full-build paired econ on the same 8 workloads with identical shared baseline.
 *    At most 2 dev attempts (Attempt 2 on fresh 72400981..72400988 after a training-only fix).
 *  - Held-out (if dev gate passes and freeze committed): medium_gemm from 4 fresh 724xxxxx seeds (>=3/4),
 *    then repeat on 4 more fresh 724xxxxx seeds (>=3/4), plus no-regression check on the other 3 classes (<=+5%).
 */
import { isM723SeedDisallowed, M723_REUSED_M722_AA_CALIBRATION_REL_PATH, M723_REUSED_M722_ENGINE_SHA256 } from "./m723-protocol";
import { M722_BILLING, M722_HONESTY_LABELS, M722_PROTOCOL_V2_1 } from "./m722-protocol";

export const M724_HONESTY_LABELS = M722_HONESTY_LABELS;
export const M724_PROTOCOL_V2_1 = M722_PROTOCOL_V2_1;
export const M724_BILLING = M722_BILLING;

export const M724_REUSED_M722_ENGINE_SHA256 = M723_REUSED_M722_ENGINE_SHA256;
export const M724_REUSED_M722_AA_CALIBRATION_REL_PATH = M723_REUSED_M722_AA_CALIBRATION_REL_PATH;

export const M724_TRAINING_SEEDS: readonly number[] = [
  72400101, 72400102, 72400103, 72400104,
  72400105, 72400106, 72400107, 72400108,
];

export const M724_PRIOR_SEALED_RECEIPT_REL_PATHS: readonly string[] = [
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json",
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout-repeat.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed2.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout-repeat.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed1.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed2.json",
];

/** 8 never-seen fresh dev seeds for Attempt 1. */
export const M724_DEV_SEEDS: readonly number[] = [
  72400991, 72400992, 72400993, 72400994,
  72400995, 72400996, 72400997, 72400998,
];

/** 8 never-seen fresh dev seeds reserved for Attempt 2 (only if Attempt 1 fails and training-only fix is made). */
export const M724_DEV_SEEDS_ATTEMPT_2: readonly number[] = [
  72400981, 72400982, 72400983, 72400984,
  72400985, 72400986, 72400987, 72400988,
];

export const M724_FREEZE_GATE = {
  scope: "MEDIUM_GEMM_SPECIALIST" as const,
  primaryBilling: "FULL_BUILD" as const,
  totalDevMediumGemmWorkloads: 8,
  minV21N100Wins: 6,
  maxWorstPerJobRegressionPct: 5.0,
  baselineStrategyToBeat: "M722" as const,
  baselineEngineNote:
    "Frozen M722 and M724 run under identical m722-engine.ts on identical medium_gemm workloads and shared free baseline. Speed deltas are PAIRED.",
} as const;

export const M724_HELDOUT_SPEC = {
  mediumGemmSeedsPerRound: 4,
  minFullBuildWins: 3,
  maxWorstPerJobRegressionPct: 5.0,
  otherClassesNoRegressionCheck: true,
  otherClassesMaxWorstRegressionPct: 5.0,
} as const;

export const M724_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m724-experience-receipt.json";
export const M724_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m724-dev-comparison.json";
export const M724_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m724-protocol.json";
export const M724_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m724-sealed-heldout.json";
export const M724_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m724-sealed-heldout-repeat.json";

export function isM724SeedDisallowed(seed: number): boolean {
  if (isM723SeedDisallowed(seed)) return true;
  if (seed >= 72300000 && seed <= 72399999) return true;
  if (seed >= 72400100 && seed <= 72400299) return true;
  if (seed >= 72400900 && seed <= 72400999) return true;
  return false;
}
