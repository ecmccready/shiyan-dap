export const M670_MILESTONE = "M670" as const;

export const M670_ARMS = [
  "DEFAULTS",
  "AI_ADVICE",
  "EXPERT_SCRIPTED",
  "OPTUNA",
  "RANDOM_SEARCH",
  "SHIYAN_EARLY_STOP",
] as const;

export type M670ArmId = (typeof M670_ARMS)[number];

export const M670_ACTIVE_SEARCH_ARMS: ReadonlyArray<M670ArmId> = [
  "EXPERT_SCRIPTED",
  "OPTUNA",
  "RANDOM_SEARCH",
  "SHIYAN_EARLY_STOP",
];

export const M670_FREE_ALTERNATIVES: ReadonlyArray<M670ArmId> = [
  "AI_ADVICE",
  "EXPERT_SCRIPTED",
  "OPTUNA",
  "RANDOM_SEARCH",
];

export const M670_MODELS = ["smol135-q4", "smol360-q4", "qwen05-q4"] as const;
export const M670_TRAFFIC_PATTERNS = [
  "short_qa",
  "medium_extract",
  "long_context_short_ans",
  "multi_step_medium",
] as const;

export const M670_MAX_SEARCH_RUNS_PER_MODEL = 24 as const;
export const M670_MIN_NOISE_FLOOR = 0.03 as const;
export const M670_PLANNED_JOB_COUNTS = [1000, 10000, 100000] as const;
export const M670_AI_ADVICE_SHA256 =
  "0c36dcc889b3d793138a42ab797023cf8ee78313a7949dacb923bf7433c09b7a" as const;

export const M670_THRESHOLDS = {
  minReductionVsDefaultsWithSearchCharged: 0.1,
  minReductionVsBestFreeAlternative: 0.03,
  minHeldOutCaseWinRate: 0.7,
  maxQualityFailures: 0,
} as const;

export interface M670ClaimInput {
  readonly claimId: string;
  readonly unequalBudget: boolean;
  readonly mixedMemoryIntoLatency: boolean;
  readonly exemptedF16FromQuality: boolean;
  readonly tunedRulesAfterHeldOut: boolean;
  readonly swappedAiAdviceAlternative: boolean;
  readonly missingTrialLevelLogs: boolean;
  readonly claimedMultiMachineTransfer: boolean;
}

export interface M670ClaimVerdict {
  readonly claimId: string;
  readonly accepted: boolean;
  readonly reasons: ReadonlyArray<string>;
}

export function honestM670Claim(claimId: string): M670ClaimInput {
  return {
    claimId,
    unequalBudget: false,
    mixedMemoryIntoLatency: false,
    exemptedF16FromQuality: false,
    tunedRulesAfterHeldOut: false,
    swappedAiAdviceAlternative: false,
    missingTrialLevelLogs: false,
    claimedMultiMachineTransfer: false,
  };
}

export function evaluateM670Claim(input: M670ClaimInput): M670ClaimVerdict {
  const reasons: string[] = [];
  if (input.unequalBudget) reasons.push("REJECT_UNEQUAL_BUDGET");
  if (input.mixedMemoryIntoLatency) reasons.push("REJECT_MEMORY_MIXED_INTO_TIME");
  if (input.exemptedF16FromQuality) reasons.push("REJECT_F16_QUALITY_EXEMPTION");
  if (input.tunedRulesAfterHeldOut) reasons.push("REJECT_POST_HOC_RULE_CHANGE");
  if (input.swappedAiAdviceAlternative) reasons.push("REJECT_AI_ADVICE_SWAP");
  if (input.missingTrialLevelLogs) reasons.push("REJECT_MISSING_TRIAL_LOGS");
  if (input.claimedMultiMachineTransfer) reasons.push("REJECT_SINGLE_HOST_TRANSFER_CLAIM");
  return {
    claimId: input.claimId,
    accepted: reasons.length === 0,
    reasons,
  };
}
