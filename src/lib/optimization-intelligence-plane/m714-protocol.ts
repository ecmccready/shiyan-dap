/**
 * M714 Protocol — Payback-Aware Confirmation, Cheap Regression Guard, & Lean Fixed Overhead.
 *
 * Motivation (disclosed): Fixes 1-3 were motivated by M713's sealed held-out diagnosis (seed 71390531:
 * 0/4 v2.1@100, 1/4 v2.1@1k, 0% worst regression), where one-time proof overhead (~320ms confirm tax on
 * gemm-b and fused-b, plus 100.4ms fixed overhead on fused-a) was the bottleneck rather than kernel speed.
 * M714 is evaluated strictly on never-seen 714xxxxx seeds.
 *
 * Protocol v2.1 measurement engine (m711-engine.ts) is UNCHANGED and byte-identical, preserving M711's
 * passing A/A calibration (2/48 = 4.17%, CP95 12.54%, SHIYAN_VS_SHIYAN 0/24).
 */

export const M714_CALIBRATION_REUSE = {
  measurementEngineRelPath: "src/lib/optimization-intelligence-plane/m711-engine.ts" as const,
  expectedMeasurementEngineSha256: "3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9" as const,
  calibrationReceiptRelPath: "src/lib/optimization-intelligence-plane/receipts/m711-v21-aa-calibration.json" as const,
  expectedCalibrationReceiptSha256: "3ca6ed94f023bfe1fecd72a0e22807d8896bea6dd67efccab55e6c9823628812" as const,
  policy: "REUSE_ONLY_IF_MEASUREMENT_ENGINE_BYTE_IDENTICAL" as const,
} as const;

export const M714_PRIOR_EXPERIENCE_RECEIPTS = {
  m712ArchiveRelPath: "src/lib/optimization-intelligence-plane/receipts/m712-archive-receipt.json" as const,
  m713HeldoutRelPath: "src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json" as const,
} as const;

export const M714_EXPERIENCE_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m714-experience-receipt.json" as const;

export const M714_BUDGETS = {
  primaryJobCount: 100,
  secondaryJobCount: 1000,
  searchRepeats: 5,
  cheapConfirmExtraPairs: 2,
  maxPairReruns: 2,
} as const;

export const M714_PAYBACK_CONFIRM = {
  enabled: true,
  /** Direct-deploy high-confidence threshold when lower-bound N=100 saving beats sunk cost. */
  directDeployMinWinProb: 0.8,
  /** Lower-bound z-multiplier on probe standard error (meanDiff - z * se). */
  lowerBoundZ: 1.0,
  /** Confirm ONLY when projected N=100 payback (100*(meanDiff - z*se)) > sunk + confirmCost + guard100Ms. */
  confirmRequiresPaybackOverConfirmAndGuard: true,
  /** Skip to best-free immediately whenever probe saving <= effective noise floor (0ms confirm cost). */
  earlySkipWhenNotFasterThanNoiseFloor: true,
  /** Cheap confirm reuses all 5 symmetric paired probe samples against bestFreeCandidate + 2 extra symmetric pairs. */
  cheapConfirmExtraPairs: 2,
  /** All decisions use strictly pre-decision probe + AA noise floor; zero peeking at v2.1 evaluation pairs. */
  noPeekingAtEvalPairs: true,
} as const;

export const M714_DEV_SEED_PAIRS = [
  [71400997, 71400998],
  [71400993, 71400994],
] as const;

export const M714_DEV_SEEDS_EXCLUDED = [
  // Prior milestones & M713 held-out
  468265460, 525662756, 661660087, 71390531,
  // M714 dev & reserved fallback dev seeds
  71400997, 71400998, 71400993, 71400994, 71400995, 71400996, 71400991, 71400992,
] as const;

export const M714_FREEZE_GATE = {
  minV21N100WinsPerPair: 3,
  workloadsPerPair: 8,
  totalDevWorkloads: 16,
  maxWorstPerJobRegressionPct: 5.0,
  mustBeatM713PairedEcon: true,
  mustBeatM706PairedEcon: true,
  requireIdenticalSharedBaseline: true,
  requireZeroInconclusive: true,
  requireAllAnswerPasses: true,
  requireCalibrationPassed: true,
} as const;

export const M714_PROTOCOL_V2_1 = {
  version: "v2.1" as const,
  primaryMethod: "EXACT_WILCOXON_HODGES_LEHMANN_Z" as const,
  statistic: "Z = C_free - C_Shiyan" as const,
  formula:
    "Z_point = N * HL(d_blocks) + median(freeSearch) - (median(shiyanSearch) + fixedShiyanOneTimeMs); Z_ciLow = N * Walsh[k_exact] + min(freeSearch) - max(shiyanSearch) - fixedShiyanOneTimeMs",
  pairDefinition:
    "16 exact 50/50 counterbalanced (AB,BA)/(BA,AB) blocks = 32 true interleaved pairs per workload, symmetric waitForQuiet=true on both halves",
  counterbalancedBlocks: 16,
  interleavedPairs: 32,
  minCleanBlocks: 12,
  alphaOneSided: 0.02,
  noiseFloorGuardMinPct: 3.0,
  winRule: "ciLow > 0 && ciLow > noiseFloorGuardMs && answerPassed && !inconclusive" as const,
  qualification: ">=3/4 primary AND repeat on second fresh seed, 0 inconclusive, 0 answer failures" as const,
  alwaysReportV1MarginalAlongside: true,
  aaCalibrationReceiptRelPath: "src/lib/optimization-intelligence-plane/receipts/m711-v21-aa-calibration.json",
  aaCalibrationMaxFalseWinRatePct: 5.0,
  aaCalibrationMaxShiyanArmFalseWinRatePct: 5.0,
  aaCalibrationMinChecks: 48,
  aaCalibrationFreshSeeds: [71100901, 71100902, 71100903, 71100904, 71100905, 71100906] as const,
} as const;
