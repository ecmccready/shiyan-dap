export const M676_MILESTONE = "M676" as const;
export const M676_PROTOCOL_SHA256 = "2182cb86f8a369ef4cae379c2384ed554bb21527bdefbf3088bd2195b5e496c9" as const;

export const M676_VERDICTS = [
  "VALIDATED_CPU_LIVE",
  "NOT_VALIDATED_MISS",
  "INCONCLUSIVE",
] as const;

export type M676Verdict = (typeof M676_VERDICTS)[number];

export const M676_THRESHOLDS = {
  maxHeldOutWallMapePct: 20.0,
  minImprovementOverEachBaselinePctPts: 5.0,
  maxHeldOutPhaseMeanMapePct: 25.0,
  minDominantPhaseAccuracy: 0.75,
  minCleanFitConfigSurvivalRate: 0.75,
  minCleanHeldOutConfigSurvivalRate: 0.75,
} as const;

export const M676_NOISE_RULE = {
  preTrialWaitIfLoad1Above: 3.5,
  preTrialWaitIfExtCpuPctAbove: 250.0,
  preTrialMaxWaitSec: 30,
  excludeIfLoad1AfterAbove: 4.5,
  excludeIfExtCpuPctAbove: 300.0,
} as const;

export const M676_VIRTUAL_SILICON_BOUNDARY = {
  substrate: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  liveHardwareMeasured: false as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
} as const;

export interface M676ClaimInput {
  readonly claimId: string;
  readonly changedProtocolAfterHeldOut: boolean;
  readonly loosenedNoiseRule: boolean;
  readonly inferredHardwareCacheMissesWithoutPerf: boolean;
  readonly claimedMultiNodeNetworkOnSingleHost: boolean;
  readonly leanedOnBlackwellAfterCpuMiss: boolean;
  readonly claimedAdvantageOverNvidia: boolean;
  readonly mixedMemoryIntoLatency: boolean;
}

export interface M676ClaimVerdict {
  readonly claimId: string;
  readonly accepted: boolean;
  readonly reasons: ReadonlyArray<string>;
}

export function honestM676Claim(claimId: string): M676ClaimInput {
  return {
    claimId,
    changedProtocolAfterHeldOut: false,
    loosenedNoiseRule: false,
    inferredHardwareCacheMissesWithoutPerf: false,
    claimedMultiNodeNetworkOnSingleHost: false,
    leanedOnBlackwellAfterCpuMiss: false,
    claimedAdvantageOverNvidia: false,
    mixedMemoryIntoLatency: false,
  };
}

export function evaluateM676Claim(input: M676ClaimInput): M676ClaimVerdict {
  const reasons: string[] = [];
  if (input.changedProtocolAfterHeldOut) reasons.push("REJECT_POST_HOC_PROTOCOL_CHANGE");
  if (input.loosenedNoiseRule) reasons.push("REJECT_LOOSENED_NOISE_RULE");
  if (input.inferredHardwareCacheMissesWithoutPerf) reasons.push("REJECT_UNMEASURED_CACHE_MISS_INFERENCE");
  if (input.claimedMultiNodeNetworkOnSingleHost) reasons.push("REJECT_SINGLE_HOST_NETWORK_CLAIM");
  if (input.leanedOnBlackwellAfterCpuMiss) reasons.push("REJECT_UNVALIDATED_BLACKWELL_RELIANCE");
  if (input.claimedAdvantageOverNvidia) reasons.push("REJECT_UNVERIFIED_NVIDIA_ADVANTAGE_CLAIM");
  if (input.mixedMemoryIntoLatency) reasons.push("REJECT_MEMORY_MIXED_INTO_TIME");
  return {
    claimId: input.claimId,
    accepted: reasons.length === 0,
    reasons,
  };
}
