export const M675_MILESTONE = "M675" as const;
export const M675_PROTOCOL_SHA256 =
  "b1b6e48c1a6c84da3a087564af9649b0e0a68beeefcf1396a8414b56d11ad7f0" as const;

export const M675_VERDICTS = [
  "BETTER",
  "NO_CLEAR_DIFFERENCE",
  "WORSE",
  "INCONCLUSIVE",
] as const;

export type M675Verdict = (typeof M675_VERDICTS)[number];

export const M675_CACHE_STATES = ["NEW_INPUT", "REPEATED_INPUT"] as const;
export type M675CacheState = (typeof M675_CACHE_STATES)[number];

export const M675_LIFECYCLE_PHASES = ["STARTUP", "FIRST_RUN", "STEADY_STATE"] as const;
export type M675LifecyclePhase = (typeof M675_LIFECYCLE_PHASES)[number];

export const M675_RETEST_VERDICTS = [
  "VALIDATED_THIS_CPU_ONLY",
  "NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE",
  "INCONCLUSIVE",
] as const;
export type M675RetestVerdict = (typeof M675_RETEST_VERDICTS)[number];

export const M675_SAMPLING_CONFIG = {
  intervalMs: 75,
  preTrialQuietGate: {
    maxExternalCpuPct: 80.0,
    maxStealPct: 5.0,
    maxPsiCpuSomeAvg10: 10.0,
    maxWaitSec: 30,
    pollIntervalMs: 1000,
  },
} as const;

export const M675_EXCLUSION_RULES = {
  maxExternalCpuPct: 150.0,
  meanExternalCpuPct: 80.0,
  maxStealPct: 10.0,
  maxPsiCpuSomePct: 25.0,
  unexplainedSlowOutlierMultiplierOfMedian: 2.5,
} as const;

export const M675_PAIRED_CONFIG = {
  maxRerunsPerPair: 2,
  bootstrapResamples: 2000,
  bootstrapAlpha: 0.05,
  minCleanPairsForVerdict: 5,
} as const;

export const M675_VALIDATION_THRESHOLDS = {
  minNoiseFloorPct: 2.0,
  noiseFloorCiHalfWidthMultiplier: 1.5,
  maxAaFalseWinRate: 0.1,
  minAaCleanSurvivalRate: 0.8,
  minSlowdownDetectionRate: 1.0,
  minInjectedLoadFlagRate: 0.83,
  maxCleanControlFalseFlagRate: 0.17,
  maxMedianSamplerOverheadPct: 5.0,
} as const;

export const M675_RETEST_THRESHOLDS = {
  maxHeldOutWallMapePct: 20.0,
  minImprovementOverPlainRooflinePctPts: 5.0,
  minImprovementOverConstantSharePctPts: 5.0,
  maxHeldOutPhaseMeanMapePct: 25.0,
  minDominantPhaseAccuracy: 0.75,
  minCleanConfigSurvivalRate: 0.75,
} as const;

export const M675_BOUNDARY = {
  substrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  honestyFooter:
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
} as const;

export interface M675ClaimInput {
  readonly claimId: string;
  readonly excludedOnMeasuredTime: boolean;
  readonly pooledCacheStates: boolean;
  readonly pooledLifecyclePhases: boolean;
  readonly reranSingleSideOnly: boolean;
  readonly claimedBetterWithFailedOutputCheck: boolean;
  readonly claimedBetterWithCiOverlappingNoiseFloor: boolean;
  readonly refitM676ParametersOnRetest: boolean;
  readonly omittedSearchOrRerunCostFromFullCost: boolean;
  readonly claimedGpuPerformance: boolean;
}

export interface M675ClaimVerdict {
  readonly claimId: string;
  readonly accepted: boolean;
  readonly reasons: ReadonlyArray<string>;
}

export function honestM675Claim(claimId: string): M675ClaimInput {
  return {
    claimId,
    excludedOnMeasuredTime: false,
    pooledCacheStates: false,
    pooledLifecyclePhases: false,
    reranSingleSideOnly: false,
    claimedBetterWithFailedOutputCheck: false,
    claimedBetterWithCiOverlappingNoiseFloor: false,
    refitM676ParametersOnRetest: false,
    omittedSearchOrRerunCostFromFullCost: false,
    claimedGpuPerformance: false,
  };
}

export function evaluateM675Claim(input: M675ClaimInput): M675ClaimVerdict {
  const reasons: string[] = [];
  if (input.excludedOnMeasuredTime) reasons.push("REJECT_TIMING_BASED_EXCLUSION");
  if (input.pooledCacheStates) reasons.push("REJECT_POOLED_CACHE_STATES");
  if (input.pooledLifecyclePhases) reasons.push("REJECT_POOLED_LIFECYCLE_PHASES");
  if (input.reranSingleSideOnly) reasons.push("REJECT_SINGLE_SIDE_RERUN");
  if (input.claimedBetterWithFailedOutputCheck) reasons.push("REJECT_BETTER_WITHOUT_OUTPUT_CHECK");
  if (input.claimedBetterWithCiOverlappingNoiseFloor) {
    reasons.push("REJECT_BETTER_WITHIN_NOISE_FLOOR");
  }
  if (input.refitM676ParametersOnRetest) reasons.push("REJECT_POST_HOC_MODEL_REFIT");
  if (input.omittedSearchOrRerunCostFromFullCost) reasons.push("REJECT_INCOMPLETE_FULL_COST");
  if (input.claimedGpuPerformance) reasons.push("REJECT_UNVERIFIED_GPU_CLAIM");
  return {
    claimId: input.claimId,
    accepted: reasons.length === 0,
    reasons,
  };
}
