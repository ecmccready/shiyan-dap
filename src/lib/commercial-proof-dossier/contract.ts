/**
 * M195 Live Commercial Proof & Acceptance Dossier contract
 * (aethel.commercial-proof-dossier/1).
 *
 * Pure types, constants and browser-safe canonical SHA-256 helpers for the
 * Compute Optimization (COMPUTE_SILICON) Proof & Acceptance dossier that seals
 * live M188 inter-workbench coordination, live M189 external Workbench
 * onboarding, live M190 acquisition intelligence and live M191 commercial
 * progression into one signed, customer-ready evidence record.
 */

import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";

export const COMMERCIAL_PROOF_DOSSIER_CONTRACT = "aethel.commercial-proof-dossier/1" as const;
export const COMMERCIAL_PROOF_DOSSIER_SCHEMA = "aethel.commercial-proof-dossier-record/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ACQUISITION_GATE_NOTE = "Acquisition gate LOCKED (0 of 5)" as const;

export type DossierWorkloadKind = "CONTROLLED_INTERNAL" | "EXTERNAL_CUSTOMER";
export type DossierExportFormat = "json" | "markdown";

export interface HonestBoundaries {
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly physicalBoard: 'needs real board';
}

export const HONEST_BOUNDARIES: HonestBoundaries = Object.freeze({
  boundaryStrip: BOUNDARY_STRIP,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: ACQUISITION_GATE_NOTE,
  physicalBoard: "needs real board",
});

export interface DossierAcquisitionGate {
  readonly gateState: "LOCKED";
  readonly verifiedExternalCustomerProofs: 0;
  readonly requiredExternalCustomerProofs: 5;
  readonly note: typeof ACQUISITION_GATE_NOTE;
}

export const DOSSIER_ACQUISITION_GATE: DossierAcquisitionGate = Object.freeze({
  gateState: "LOCKED",
  verifiedExternalCustomerProofs: 0,
  requiredExternalCustomerProofs: 5,
  note: ACQUISITION_GATE_NOTE,
});

export interface WorkbenchIdentityRow {
  readonly workbenchId: string;
  readonly role: string;
  readonly substrate: string;
  readonly evidenceOnly: boolean;
  readonly manifestVerified: boolean;
}

export interface FamilyLoopRow {
  readonly familyId: string;
  readonly committedLoops: number;
  readonly bitExactCommittedLoops: number;
  readonly eightStageLoops: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
}

export interface PriorRow {
  readonly rank: number;
  readonly familyId: string;
  readonly outcomesPerSec: number;
}

export interface InterWorkbenchEvidence {
  readonly milestone: "M188";
  readonly contract: "aethel.inter-workbench-coordination/1";
  readonly mode: "LIVE_M188_COORDINATOR";
  readonly coordinator: "Workspace A";
  readonly workbenches: readonly WorkbenchIdentityRow[];
  readonly loopStages: readonly string[];
  readonly familiesExercised: readonly string[];
  readonly perFamily: readonly FamilyLoopRow[];
  readonly familiesBitExactVerified: number;
  readonly committedLoops: number;
  readonly bitExactCommittedLoops: number;
  readonly eightStageLoops: number;
  readonly siliconAdvisoryLoops: number;
  readonly siliconAdvisorySubstrate: "SIMULATION_ONLY";
  readonly siliconAdvisoryEvidenceOnly: true;
  readonly replayIdempotent: boolean;
  readonly untrustedCallerRejected: boolean;
  readonly crossTenantRejected: boolean;
  readonly artifactEnvelopesVerified: boolean;
  readonly auditValid: true;
  readonly storeTamperRejected: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly outcomesPerSec: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly learnedPriors: readonly PriorRow[];
  readonly bundleSha256: string;
}

export interface OnboardingEvidence {
  readonly milestone: "M189";
  readonly contract: "aethel.external-workbench-onboarding/1";
  readonly mode: "LIVE_M189_SERVICE";
  readonly honestCandidate: string;
  readonly honestCandidateSandboxState: string;
  readonly honestCandidateBitExact: boolean;
  readonly honestCandidateDeterministic: boolean;
  readonly sandboxReportSigned: boolean;
  readonly admissionWithoutApproval: string;
  readonly wrongScopeApprovalBlocked: boolean;
  readonly admittedState: string;
  readonly faultyCandidates: readonly { readonly profile: string; readonly state: string; readonly failureReasons: readonly string[] }[];
  readonly faultyCandidatesContained: number;
  readonly faultyCandidatesAdmitted: number;
  readonly forgedManifestRejected: string;
  readonly unsupportedSubstrateRejected: string;
  readonly revokedTerminal: boolean;
  readonly revokedRejectsNewDelegation: boolean;
  readonly externalCommunicationsExecuted: number;
  readonly externalCommitmentsExecuted: number;
  readonly storeTamperRejected: boolean;
  readonly sandboxVerifiedUsefulOutcomes: number;
  readonly sandboxCandidateCpuMs: number;
  readonly outcomesPerSec: number;
  readonly unverifiedAdmissions: number;
  readonly badCharges: number;
  readonly bundleSha256: string;
}

export interface AcquisitionEvidence {
  readonly milestone: "M190";
  readonly contract: "aethel.acquisition-intelligence/1";
  readonly mode: "LIVE_M190_SERVICE";
  readonly round1Discovered: number;
  readonly round1BitExactPromoted: number;
  readonly provenanceSealed: boolean;
  readonly rankingBasisAfterRound1: string;
  readonly priorsAfterRound1: readonly PriorRow[];
  readonly topRankedFamily: string;
  readonly round2QueueOrder: readonly string[];
  readonly round2FollowsLearnedPriors: boolean;
  readonly rejectedValidations: readonly { readonly id: string; readonly status: string; readonly failureReason: string }[];
  readonly zeroPriorInflationOnFaults: boolean;
  readonly outreachWithoutApproval: string;
  readonly outreachWithForgedApproval: string;
  readonly outreachWithValidApproval: string;
  readonly outreachExecuted: false;
  readonly outboundNetworkCalls: 0;
  readonly storeTamperRejected: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly deliveredComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly unverifiedAdmissions: number;
  readonly badCharges: number;
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly bundleSha256: string;
}

export interface VirtualSiliconAnnexRow {
  readonly engagementId: string;
  readonly familyId: string;
  readonly attachedAtStage: "PROOF_EVIDENCE" | "ACCEPTANCE_REVIEW";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly boundCpuLiveProofSha256: string;
  readonly substitutesForCpuLiveProof: false;
  readonly evidenceSha256: string;
  readonly sealVerified: boolean;
}

export interface VirtualSiliconAnnex {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly substitutesForCpuLiveProof: false;
  readonly attachments: readonly VirtualSiliconAnnexRow[];
  readonly earlyAttachmentRejected: string;
  readonly spoofedSubstrateRejected: string;
}

export interface ProgressionFamilyRow {
  readonly engagementId: string;
  readonly familyId: string;
  readonly stagesTraversed: readonly string[];
  readonly finalStage: string;
  readonly cpuLiveProofSha256: string;
  readonly proofSealVerified: boolean;
  readonly bitExact: boolean;
  readonly verifiedOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly outcomesPerSec: number;
  readonly humanApprovalId: string;
  readonly humanApprovalSealVerified: boolean;
  readonly acceptanceDecision: string;
}

export interface ProgressionEvidence {
  readonly milestone: "M191";
  readonly contract: "aethel.commercial-progression/1";
  readonly mode: "LIVE_M191_SERVICE";
  readonly frontDoorVertical: "COMPUTE_SILICON";
  readonly pipelineStages: readonly string[];
  readonly families: readonly ProgressionFamilyRow[];
  readonly familiesCompletedSevenStages: number;
  readonly recursiveCycleStage: string;
  readonly recursiveOptimizationCycles: number;
  readonly corruptedOutputBlockedFromAcceptance: string;
  readonly stageSkipRejected: string;
  readonly commitmentWithoutApproval: string;
  readonly conversionWithoutApproval: string;
  readonly conversionWithForgedApproval: string;
  readonly commitmentExecuted: false;
  readonly outboundMessagesSent: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly virtualSiliconAnnex: VirtualSiliconAnnex;
  readonly storeTamperRejected: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly unverifiedAdmissions: number;
  readonly badCharges: number;
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly bundleSha256: string;
}

export interface ReconciledDossierSummary {
  readonly metricName: typeof CORE_VALUE_METRIC;
  readonly unit: "outcomes/s";
  readonly substrate: "CPU_LIVE";
  readonly components: readonly {
    readonly milestone: string;
    readonly verifiedUsefulOutcomes: number;
    readonly totalComputeCostCpuMs: number;
  }[];
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly outcomesPerSec: number;
  readonly unverifiedAdmissions: 0;
  readonly nonCommittedCharges: 0;
  readonly unauthorizedExternalActions: 0;
  readonly outboundMessagesSent: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly acquisitionGate: DossierAcquisitionGate;
}

export interface CommercialProofDossierPayload {
  readonly schemaVersion: typeof COMMERCIAL_PROOF_DOSSIER_CONTRACT;
  readonly schema: typeof COMMERCIAL_PROOF_DOSSIER_SCHEMA;
  readonly dossierId: string;
  readonly tenantId: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly workloadKind: DossierWorkloadKind;
  readonly generatedAt: string;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly liveSubsystems: readonly ["M188", "M189", "M190", "M191"];
  readonly interWorkbenchEvidence: InterWorkbenchEvidence;
  readonly onboardingEvidence: OnboardingEvidence;
  readonly acquisitionEvidence: AcquisitionEvidence;
  readonly progressionEvidence: ProgressionEvidence;
  readonly reconciledSummary: ReconciledDossierSummary;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface CommercialProofDossier extends CommercialProofDossierPayload {
  readonly dossierSha256: string;
  /** HMAC-SHA256 over dossierSha256, keyed by the platform signing secret. */
  readonly signature: string;
}

export const DOSSIER_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "All measurements are controlled internal CPU_LIVE runs on the host CPU, not customer production telemetry.",
  "Each subsystem persists to an isolated temporary store that is removed after the dossier is sealed.",
  "M189 external candidates are signed declared sandbox profiles executing real CPU_LIVE kernels; no third-party code or outbound call is made.",
  "Human approval seals are platform HMAC records of authorization; every commitment or outreach stays executed: false.",
  "Virtual Silicon evidence is SIMULATION_ONLY, evidence-only, and appears only as an optional Proof/Acceptance annex.",
  "No external customer has been contacted, quoted, billed or accepted; Acquisition gate LOCKED (0 of 5).",
  'Physical board remains "needs real board".',
]);

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (browser-safe, matches M192 digest rules).
// ---------------------------------------------------------------------------

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonical(v === undefined ? null : v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonical(obj[k])).join(",") + "}";
}

export function canonicalJson(value: unknown): string {
  return canonical(value);
}

export function sha256Hex(message: string): string {
  return isomorphicSha256Hex(message);
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export function round3(x: number): number {
  return Math.round(x * 1e3) / 1e3;
}

/** Verified useful outcomes per CPU compute second (CPU ms / 1000). */
export function outcomesPerComputeSecond(outcomes: number, cpuMs: number): number {
  return cpuMs <= 0 ? 0 : round6(outcomes / (cpuMs / 1000));
}

export type DossierVerificationCode = "VERIFIED" | "DOSSIER_TAMPER_DETECTED" | "INVALID_DOSSIER_SIGNATURE" | "SIGNING_NOT_CONFIGURED";

export interface DossierVerificationResult {
  readonly valid: boolean;
  readonly code: DossierVerificationCode;
  readonly recomputedDossierSha256: string;
}
