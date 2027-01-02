/**
 * M723 Medium-GEMM Specialist Protocol (CPU_LIVE):
 *  - Owner redirect recorded at 2027-01-02 06:20 AM PT (2027-01-02T14:20:00Z), pre-registered
 *    BEFORE any dev gate completed.
 *  - Keeps M722 frozen as control: m722-engine.ts, m711-engine.ts, and all historical receipts untouched.
 *  - Reuses M722 0/48 A/A calibration receipt (m722-engine.ts sha256 verified).
 *  - Protocol v2.1 unchanged (alpha=0.02 one-sided, exact Wilcoxon HL CI, noise floor min 3.0%).
 *  - Primary verdict = FULL-BUILD BILLING (amortized reported alongside).
 *  - Dev gate (pre-registered): medium_gemm workloads from 8 fresh dev seeds 72300991..72300998:
 *      >= 6/8 full-build v2.1 N=100 wins, worst <= +5%, beats frozen M722 medium_gemm full-build econ
 *      on the same 8 workloads with identical shared baseline.
 *  - Held-out: medium_gemm workloads from 4 fresh 723xxxxx seeds (>= 3/4 full-build wins, worst <= +5%),
 *      plus no-regression check on the other 3 classes (unchanged M722 path, worst <= +5%).
 *  - Repeat (if held-out passes): 4 more fresh 723xxxxx seeds (>= 3/4 medium_gemm + no-regression check).
 */
import { isM722SeedDisallowed, M722_AA_CALIBRATION_RECEIPT_REL_PATH, M722_BILLING, M722_HONESTY_LABELS, M722_PROTOCOL_V2_1 } from "./m722-protocol";

export const M723_HONESTY_LABELS = M722_HONESTY_LABELS;
export const M723_PROTOCOL_V2_1 = M722_PROTOCOL_V2_1;
export const M723_BILLING = M722_BILLING;

export const M723_REDIRECT_RECORD = {
  timestampPt: "2027-01-02 06:20 AM PT",
  timestampUtc: "2027-01-02T14:20:00Z",
  scope: "MEDIUM_GEMM_SPECIALIST",
  note: "Pre-registered before any M723 dev gate completed; aborted partial pre-redirect 4-class dev attempt.",
} as const;

export const M723_REUSED_M722_ENGINE_SHA256 =
  "bb60859df749044fb975663aab820f5c4b26afbfecec930168d560eeba4a0aa0";
export const M723_REUSED_M722_AA_CALIBRATION_REL_PATH = M722_AA_CALIBRATION_RECEIPT_REL_PATH;

export const M723_TRAINING_SEEDS: readonly number[] = [
  72300101, 72300102, 72300103, 72300104,
  72300105, 72300106, 72300107, 72300108,
];

export const M723_PRIOR_SEALED_RECEIPT_REL_PATHS: readonly string[] = [
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json",
  "src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout-repeat.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json",
  "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed2.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout-repeat.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed1.json",
  "src/lib/optimization-intelligence-plane/receipts/m722-replication-seed2.json",
];

/** Attempt 1 dev seeds (disclosed: 5/8 full-build wins, +301.5ms vs M722 +228.2ms, 0% worst reg; failed >=6/8). */
export const M723_DEV_SEEDS_ATTEMPT_1: readonly number[] = [
  72300991, 72300992, 72300993, 72300994,
  72300995, 72300996, 72300997, 72300998,
];

/** 8 never-seen fresh dev seeds -> 8 medium_gemm workloads for Dev Gate Attempt 2. */
export const M723_DEV_SEEDS: readonly number[] = [
  72300981, 72300982, 72300983, 72300984,
  72300985, 72300986, 72300987, 72300988,
];

export const M723_FREEZE_GATE = {
  scope: "MEDIUM_GEMM_SPECIALIST" as const,
  primaryBilling: "FULL_BUILD" as const,
  totalDevMediumGemmWorkloads: 8,
  minV21N100Wins: 6,
  maxWorstPerJobRegressionPct: 5.0,
  baselineStrategyToBeat: "M722" as const,
  baselineEngineNote: "Both M723 and frozen M722 run under identical m722-engine.ts on identical medium_gemm workloads and shared free baseline.",
} as const;

export const M723_HELDOUT_SPEC = {
  mediumGemmSeedsPerRound: 4,
  minFullBuildWins: 3,
  maxWorstPerJobRegressionPct: 5.0,
  otherClassesNoRegressionCheck: true,
  otherClassesMaxWorstRegressionPct: 5.0,
} as const;

export const M723_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m723-experience-receipt.json";
export const M723_DEV_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m723-dev-comparison.json";
export const M723_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m723-protocol.json";
export const M723_HELDOUT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m723-sealed-heldout.json";
export const M723_HELDOUT_REPEAT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m723-sealed-heldout-repeat.json";

export function isM723SeedDisallowed(seed: number): boolean {
  if (isM722SeedDisallowed(seed)) return true;
  if (seed >= 72200000 && seed <= 72299999) return true;
  if (seed >= 72300100 && seed <= 72300199) return true;
  if (seed >= 72300900 && seed <= 72300999) return true;
  return false;
}
