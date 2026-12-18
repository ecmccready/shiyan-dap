/**
 * aethel.convergence/1 — Deterministic, auditable autonomous decision engine.
 *
 * Optimizes Verified useful outcomes / Total compute cost (ms) across each CPU family's
 * safe execution arms, with bounded exploration, quarantine-on-rejection fallback safety,
 * same-tenant cross-family transfer priors, and canonical SHA-256 decision provenance.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  FAMILIES,
  type ArmRole,
  type FamilyId,
  type SortDistribution,
} from "../aethel-v1/workloads";
import {
  CrossWorkloadMemory,
  buildMemoryDescriptor,
  formatContextKey,
  type ArmMemoryStats,
} from "./memory";

export type DecisionPolicy = {
  readonly minObservationsPerArm: number;
  readonly maxRejectionsBeforeQuarantine: number;
  readonly reprobeInterval: number;
  readonly useTransferPrior: boolean;
};

export const DEFAULT_DECISION_POLICY: DecisionPolicy = {
  minObservationsPerArm: 1,
  maxRejectionsBeforeQuarantine: 1,
  reprobeInterval: 16,
  useTransferPrior: true,
};

export type DecisionReason =
  | "transfer-prior-explore"
  | "bounded-exploration"
  | "bounded-reprobe"
  | "exploit-max-efficiency"
  | "safety-fallback-baseline"
  | "explicit-arm-override";

export type CandidateArmScore = {
  readonly armId: string;
  readonly role: ArmRole;
  readonly observations: number;
  readonly verifiedCount: number;
  readonly rejectedCount: number;
  readonly quarantined: boolean;
  readonly efficiencyScore: number;
};

export type ArmDecision = {
  readonly selectedArmId: string;
  readonly selectedArmRole: ArmRole;
  readonly reason: DecisionReason;
  readonly tenantId: string;
  readonly contextKey: string;
  readonly transferSourceFamily: FamilyId | null;
  readonly transferSourceArmId: string | null;
  readonly candidateScores: readonly CandidateArmScore[];
  readonly decisionHash: string;
};

export function selectExecutionArm(params: {
  readonly tenantId: string;
  readonly family: FamilyId;
  readonly size: number;
  readonly distribution?: SortDistribution;
  readonly memory: CrossWorkloadMemory;
  readonly policy?: Partial<DecisionPolicy>;
  readonly explicitArmId?: string;
}): ArmDecision {
  const policy: DecisionPolicy = { ...DEFAULT_DECISION_POLICY, ...params.policy };
  const spec = FAMILIES[params.family];
  const descriptor = buildMemoryDescriptor({
    tenantId: params.tenantId,
    family: params.family,
    size: params.size,
    distribution: params.distribution,
  });
  const contextKey = formatContextKey(descriptor);
  const ctxSnapshot = params.memory.getContext(descriptor);
  const totalObservations = ctxSnapshot?.totalObservations ?? 0;

  const candidateScores: CandidateArmScore[] = spec.arms.map((arm) => {
    const stats: ArmMemoryStats | undefined = ctxSnapshot?.arms[arm.id];
    const observations = stats?.observations ?? 0;
    const verifiedCount = stats?.verifiedCount ?? 0;
    const rejectedCount = stats?.rejectedCount ?? 0;
    const quarantined = rejectedCount >= policy.maxRejectionsBeforeQuarantine;
    const efficiencyScore = stats?.efficiencyScore ?? 0;
    return {
      armId: arm.id,
      role: arm.role,
      observations,
      verifiedCount,
      rejectedCount,
      quarantined,
      efficiencyScore,
    };
  });

  const finalize = (
    selectedArmId: string,
    selectedArmRole: ArmRole,
    reason: DecisionReason,
    transferSourceFamily: FamilyId | null,
    transferSourceArmId: string | null,
  ): ArmDecision => {
    const payload = {
      selectedArmId,
      selectedArmRole,
      reason,
      tenantId: params.tenantId,
      contextKey,
      transferSourceFamily,
      transferSourceArmId,
      candidateScores,
    };
    return {
      ...payload,
      decisionHash: hashOf(payload),
    };
  };

  if (params.explicitArmId !== undefined) {
    const found = spec.arms.find((a) => a.id === params.explicitArmId);
    if (!found) {
      throw new Error(`Explicit arm "${params.explicitArmId}" not found in family "${params.family}"`);
    }
    return finalize(found.id, found.role, "explicit-arm-override", null, null);
  }

  const eligible = candidateScores.filter((c) => !c.quarantined);
  if (eligible.length === 0) {
    const baseline = spec.arms.find((a) => a.id === spec.baselineArm) ?? spec.arms[0];
    return finalize(baseline.id, baseline.role, "safety-fallback-baseline", null, null);
  }

  // 1. Bounded exploration phase — prioritize same-tenant transfer prior if unexplored
  const underExplored = eligible.filter((c) => c.observations < policy.minObservationsPerArm);
  if (underExplored.length > 0) {
    if (policy.useTransferPrior) {
      const prior = params.memory.queryTransferPrior(descriptor);
      if (prior) {
        const mappedCandidate = underExplored.find((c) => c.armId === prior.targetArmId);
        if (mappedCandidate) {
          return finalize(
            mappedCandidate.armId,
            mappedCandidate.role,
            "transfer-prior-explore",
            prior.sourceFamily,
            prior.sourceArmId,
          );
        }
      }
    }
    const nextArm = underExplored[0];
    return finalize(nextArm.armId, nextArm.role, "bounded-exploration", null, null);
  }

  // 2. Rank eligible arms deterministically by Verified useful outcomes / Total compute cost
  const ranked = [...eligible].sort((a, b) => {
    if (b.efficiencyScore !== a.efficiencyScore) return b.efficiencyScore - a.efficiencyScore;
    return spec.arms.findIndex((x) => x.id === a.armId) - spec.arms.findIndex((x) => x.id === b.armId);
  });

  // 3. Deterministic periodic re-probe of runner-up arm
  if (
    policy.reprobeInterval > 0 &&
    ranked.length >= 2 &&
    totalObservations > 0 &&
    totalObservations % policy.reprobeInterval === 0
  ) {
    const runnerUp = ranked[1];
    return finalize(runnerUp.armId, runnerUp.role, "bounded-reprobe", null, null);
  }

  // 4. Exploitation: maximize Verified useful outcomes / Total compute cost
  const best = ranked[0];
  return finalize(best.armId, best.role, "exploit-max-efficiency", null, null);
}
