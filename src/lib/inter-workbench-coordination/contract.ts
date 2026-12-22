/**
 * M188 - Autonomous Inter-Workbench Coordination (aethel.inter-workbench-coordination/1).
 *
 * First-vertical internally interacting ecosystem of four specialized Workbenches coordinated by
 * Workspace A across the closed eight-stage loop:
 *   Discover -> Delegate -> Exchange -> Execute -> Verify -> Measure -> Learn -> Recurse
 *
 * Truth boundaries:
 *   - Live customer execution substrate: CPU_LIVE only.
 *   - Silicon architecture Workbench: SIMULATION_ONLY advisory evidence only (never live compute).
 *   - External communication or commitment: disabled by default; requires explicit human approval.
 *   - Acquisition gate: LOCKED (0 of 5). Physical board remains "needs real board".
 */
import {
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  GENESIS_SHA256,
  PROOF_FAMILY_IDS,
  TRUTH_BOUNDARIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Hex,
  type CpuFamilyId,
  type SelectionSource,
} from "../autonomous-optimization-proof/contract";

export {
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  GENESIS_SHA256,
  PROOF_FAMILY_IDS,
  TRUTH_BOUNDARIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Hex,
};
export type { CpuFamilyId, SelectionSource };

export const INTER_WORKBENCH_COORDINATION_CONTRACT = "aethel.inter-workbench-coordination/1" as const;
export const WORKBENCH_MANIFEST_SCHEMA = "aethel.inter-workbench-manifest/1" as const;
export const ARTIFACT_ENVELOPE_SCHEMA = "aethel.inter-workbench-artifact/1" as const;
export const DELEGATION_ENVELOPE_SCHEMA = "aethel.inter-workbench-delegation/1" as const;
export const COORDINATION_AUDIT_SCHEMA = "aethel.inter-workbench-audit/1" as const;
export const COORDINATION_STORE_SCHEMA = "aethel.inter-workbench-store/1" as const;
export const COORDINATION_EVIDENCE_SCHEMA = "aethel.inter-workbench-evidence/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const HUMAN_APPROVAL_POLICY = deepFreeze({
  externalCommunicationAllowed: false,
  externalCommitmentAllowed: false,
  requiresExplicitHumanApproval: true,
  acquisitionGate: "LOCKED (0 of 5)",
});

export type WorkbenchRole =
  | "COMPUTE_DISCOVERY"
  | "SILICON_ARCHITECTURE"
  | "EXECUTION_OPTIMIZATION"
  | "INDEPENDENT_VERIFICATION";

export type WorkbenchSubstrate = "CPU_LIVE" | "SIMULATION_ONLY";

export type WorkbenchStatus = "ACTIVE" | "QUARANTINED" | "RETIRED";

export type CallerRole = "COORDINATOR" | "RECOVERY_OPERATOR" | "AUDITOR" | "EXTERNAL_UNTRUSTED";

export type CallerScope =
  | "coordination:run"
  | "coordination:read"
  | "coordination:recover"
  | "coordination:ablate";

export interface CallerPrincipal {
  readonly callerId: string;
  readonly role: CallerRole;
  readonly tenantId: string;
  readonly scopes: readonly CallerScope[];
}

export type ArtifactKind =
  | "OPPORTUNITY_PROPOSAL"
  | "SILICON_ADVISORY_EVIDENCE"
  | "DELEGATION_ENVELOPE"
  | "EXECUTION_RESULT"
  | "VERIFICATION_VERDICT"
  | "LEARNING_UPDATE";

export type CoordinationStage =
  | "DISCOVER"
  | "DELEGATE"
  | "EXCHANGE"
  | "EXECUTE"
  | "VERIFY"
  | "MEASURE"
  | "LEARN"
  | "RECURSE";

export const ALL_COORDINATION_STAGES: readonly CoordinationStage[] = Object.freeze([
  "DISCOVER",
  "DELEGATE",
  "EXCHANGE",
  "EXECUTE",
  "VERIFY",
  "MEASURE",
  "LEARN",
  "RECURSE",
]);

export interface WorkbenchManifest {
  readonly schema: typeof WORKBENCH_MANIFEST_SCHEMA;
  readonly workbenchId: string;
  readonly displayName: string;
  readonly role: WorkbenchRole;
  readonly substrate: WorkbenchSubstrate;
  readonly evidenceOnly: boolean;
  readonly tenantId: string;
  readonly status: WorkbenchStatus;
  readonly allowedProducedKinds: readonly ArtifactKind[];
  readonly allowedConsumedKinds: readonly ArtifactKind[];
  readonly budgetMs: number;
  readonly consumedCpuMs: number;
  readonly manifestSha256: string;
}

export interface ArtifactEnvelope<TPayload = unknown> {
  readonly schema: typeof ARTIFACT_ENVELOPE_SCHEMA;
  readonly artifactId: string;
  readonly kind: ArtifactKind;
  readonly producerWorkbenchId: string;
  readonly consumerWorkbenchId: string;
  readonly tenantId: string;
  readonly substrate: WorkbenchSubstrate;
  readonly evidenceOnly: boolean;
  readonly createdSeq: number;
  readonly parentArtifactIds: readonly string[];
  readonly payload: TPayload;
  readonly payloadSha256: string;
  readonly envelopeSha256: string;
}

export interface OpportunityProposalPayload {
  readonly discoveryId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly signature: string;
  readonly requiredSubstrate: "CPU_LIVE";
  readonly expectedEfficiencyRank: number;
  readonly priorScore: number;
  readonly provenanceSha256: string;
  readonly rationale: string;
}

export interface SiliconAdvisoryPayload {
  readonly advisoryId: string;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly workloadSignature: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly arithmeticIntensityClass: "DENSE_MATRIX" | "SORTING_COMPARISON" | "MODULAR_POLYNOMIAL";
  readonly memoryPatternNote: string;
  readonly disclaimer: string;
}

export interface DelegationEnvelopePayload {
  readonly schema: typeof DELEGATION_ENVELOPE_SCHEMA;
  readonly delegationId: string;
  readonly idempotencyKey: string;
  readonly tenantId: string;
  readonly fromWorkbenchId: string;
  readonly toWorkbenchId: string;
  readonly workloadSignature: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly budgetCapMs: number;
  readonly includeSiliconAdvisory: boolean;
  readonly parentArtifactIds: readonly string[];
}

export interface CandidateExecutionSummary {
  readonly strategyId: string;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly outputSha256: string;
}

export interface ExecutionResultPayload {
  readonly executionId: string;
  readonly workbenchId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly signature: string;
  readonly selectionSource: SelectionSource;
  readonly experienceRecordSha256: string | null;
  readonly strategiesExecuted: readonly string[];
  readonly deliveredStrategyId: string;
  readonly outputSha256: string;
  readonly executionCpuMs: number;
  readonly medianCpuMs: number;
  readonly candidateSummaries: readonly CandidateExecutionSummary[];
}

export interface VerificationVerdictPayload {
  readonly verdictId: string;
  readonly verifierWorkbenchId: string;
  readonly verifier: "m172-independent-reference-oracle";
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
  readonly verifierCpuMs: number;
}

export interface LearningUpdatePayload {
  readonly updateId: string;
  readonly signature: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly admittedStrategyId: string | null;
  readonly experienceRecordSha256: string | null;
  readonly previousPriorScore: number;
  readonly updatedPriorScore: number;
  readonly observedOutcomesPerComputeSecond: number;
  readonly admitted: boolean;
  readonly admissionReason: string;
}

export interface DiscoveryPriorRecord {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly signature: string;
  readonly priorScore: number;
  readonly verifiedRuns: number;
  readonly lastObservedOutcomesPerComputeSecond: number;
  readonly lastVerifiedStrategyId: string | null;
  readonly scoreHistory: readonly number[];
}

export type CoordinationFaultMode =
  | "NONE"
  | "TAMPER_ARTIFACT_IN_FLIGHT"
  | "CROSS_TENANT_ARTIFACT"
  | "CORRUPT_EXECUTION_OUTPUT"
  | "UNEXPECTED_DELEGATION_EXCEPTION"
  | "UNEXPECTED_EXECUTION_EXCEPTION";

export interface CoordinationFaultInjection {
  readonly mode: CoordinationFaultMode;
  readonly targetStage?: CoordinationStage;
}

export interface CoordinationLoopRequest {
  readonly idempotencyKey: string;
  readonly tenantId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly repeats?: number;
  readonly budgetCapMs?: number;
  readonly includeSiliconAdvisory?: boolean;
  readonly faultInjection?: CoordinationFaultInjection;
}

export type LoopStatus =
  | "COMMITTED"
  | "REJECTED_AUTH"
  | "REJECTED_TENANT_ISOLATION"
  | "REJECTED_ARTIFACT_TAMPER"
  | "REJECTED_CROSS_TENANT_ARTIFACT"
  | "FAILED_CONTAINED";

export interface CoordinationAuditEntry {
  readonly schema: typeof COORDINATION_AUDIT_SCHEMA;
  readonly sequence: number;
  readonly loopId: string;
  readonly stage: CoordinationStage;
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly action: string;
  readonly outcome: string;
  readonly detail: string;
  readonly prevSha256: string;
  readonly entrySha256: string;
}

export interface LoopExecutionOutcome {
  readonly contract: typeof INTER_WORKBENCH_COORDINATION_CONTRACT;
  readonly loopId: string;
  readonly idempotencyKey: string;
  readonly tenantId: string;
  readonly status: LoopStatus;
  readonly reason: string;
  readonly replayed: boolean;
  readonly stagesCompleted: readonly CoordinationStage[];
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly selectionSource: SelectionSource | null;
  readonly deliveredStrategyId: string | null;
  readonly deliveredOutputSha256: string | null;
  readonly bitExactVerified: boolean;
  readonly activeExecutionWorkbenchId: string | null;
  readonly failoverUsed: boolean;
  readonly quarantinedWorkbenchIds: readonly string[];
  readonly executionCpuMs: number;
  readonly verificationCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly chargedCpuMs: number;
  readonly verifiedUsefulOutcomes: number;
  readonly outcomesPerComputeSecond: number;
  readonly admittedToExperience: boolean;
  readonly siliconAdvisoryIncluded: boolean;
  readonly siliconAdvisorySubstrate: "SIMULATION_ONLY" | null;
  readonly artifactIds: readonly string[];
  readonly provenanceChainSha256: string;
  readonly learningUpdate: LearningUpdatePayload | null;
}

export interface WorkbenchAccountingSummary {
  readonly workbenchId: string;
  readonly role: WorkbenchRole;
  readonly substrate: WorkbenchSubstrate;
  readonly status: WorkbenchStatus;
  readonly verifiedUsefulOutcomes: number;
  readonly chargedCpuMs: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
}

export interface ReconciledPortfolioSummary {
  readonly contract: typeof INTER_WORKBENCH_COORDINATION_CONTRACT;
  readonly metricName: typeof CORE_VALUE_METRIC;
  readonly substrate: "CPU_LIVE";
  readonly totalCommittedLoops: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly totalComputeCostAtConfiguredRate: number;
  readonly outcomesPerComputeSecond: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly workbenchBreakdown: readonly WorkbenchAccountingSummary[];
  readonly sumOfWorkbenchOutcomes: number;
  readonly sumOfWorkbenchChargedCpuMs: number;
  readonly reconciled: boolean;
}

export interface InterWorkbenchEvidenceBundle {
  readonly schema: typeof COORDINATION_EVIDENCE_SCHEMA;
  readonly contract: typeof INTER_WORKBENCH_COORDINATION_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly humanApprovalPolicy: typeof HUMAN_APPROVAL_POLICY;
  readonly configuredCpuRate: typeof CONFIGURED_CPU_RATE;
  readonly manifests: readonly WorkbenchManifest[];
  readonly discoveryPriors: readonly DiscoveryPriorRecord[];
  readonly portfolio: ReconciledPortfolioSummary;
  readonly totalArtifacts: number;
  readonly totalAuditEntries: number;
  readonly auditHeadSha256: string;
  readonly bundleSha256: string;
}

export function costAtConfiguredRate(cpuMs: number): number {
  return round6((cpuMs / 1000) * CONFIGURED_CPU_RATE.costUnitsPerCpuSecond);
}

export function outcomesPerSecond(outcomes: number, cpuMs: number): number {
  const cost = costAtConfiguredRate(cpuMs);
  return cost <= 0 ? 0 : round6(outcomes / cost);
}
