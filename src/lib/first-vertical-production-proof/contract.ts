/**
 * M192 First-Vertical End-to-End Production Integration Proof contract
 * (aethel.first-vertical-production-proof/1).
 *
 * Pure types, constants and browser-safe helpers for the closed first-vertical
 * Compute ecosystem: M188 inter-workbench coordination + M189 external Workbench
 * onboarding + M190 acquisition intelligence, plus the commercial progression
 * governance record (M191). Zero node: imports so the read-only UI card can
 * consume the snapshot safely.
 */

import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";

export const FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT = "aethel.first-vertical-production-proof/1" as const;
export const FIRST_VERTICAL_EVIDENCE_BUNDLE_SCHEMA = "aethel.first-vertical-production-proof-bundle/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ACQUISITION_GATE_STATUS = "Acquisition gate LOCKED (0 of 5)" as const;

export const ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES = ["/workbench/proof", "/workbench/acceptance"] as const;

export type FirstVerticalEvidenceRoute = (typeof ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES)[number];

export function isFirstVerticalEvidenceRoute(pathname: string): boolean {
  return (ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES as readonly string[]).includes(pathname);
}

export interface HonestSubstrateStatus {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
}

export const HONEST_SUBSTRATE_STATUS: HonestSubstrateStatus = Object.freeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
});

export const COORDINATION_LOOP_STAGES = [
  "DISCOVER",
  "DELEGATE",
  "EXCHANGE",
  "EXECUTE",
  "VERIFY",
  "MEASURE",
  "LEARN",
  "RECURSE",
] as const;

export type CoordinationLoopStage = (typeof COORDINATION_LOOP_STAGES)[number];

export interface EcosystemWorkbenchSummary {
  readonly workbenchId: string;
  readonly role: string;
  readonly substrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly evidenceOnly: boolean;
  readonly manifestVerified: boolean;
}

export interface InterWorkbenchEcosystemSection {
  readonly milestone: "M188";
  readonly contract: "aethel.inter-workbench-coordination/1";
  readonly coordinator: "Workspace A";
  readonly workbenches: readonly EcosystemWorkbenchSummary[];
  readonly loopStages: readonly CoordinationLoopStage[];
  readonly familiesExercised: readonly string[];
  readonly committedLoops: number;
  readonly bitExactCommittedLoops: number;
  readonly eightStageLoops: number;
  readonly siliconAdvisoryLoops: number;
  readonly siliconAdvisorySubstrate: "SIMULATION_ONLY";
  readonly siliconAdvisoryEvidenceOnly: true;
  readonly replayIdempotent: boolean;
  readonly untrustedCallerRejected: boolean;
  readonly crossTenantRejected: boolean;
  readonly auditChainValid: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly outcomesPerComputeSecond: number;
  readonly reconciled: boolean;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly recursivePriors: readonly PriorRow[];
  readonly evidenceBundleSha256: string;
}

export interface PriorRow {
  readonly rank: number;
  readonly familyId: string;
  readonly outcomesPerSec: number;
}

export interface ExternalOnboardingSection {
  readonly milestone: "M189";
  readonly contract: "aethel.external-workbench-onboarding/1";
  readonly honestCandidate: string;
  readonly honestCandidateSandboxState: string;
  readonly honestCandidateBitExact: boolean;
  readonly honestCandidateDeterministic: boolean;
  readonly sandboxReportSigned: boolean;
  readonly admissionWithoutApproval: string;
  readonly wrongScopeApprovalBlocked: boolean;
  readonly admittedState: string;
  readonly faultyCandidates: readonly { readonly profile: string; readonly state: string; readonly failureReasons: readonly string[] }[];
  readonly faultyCandidatesAdmitted: number;
  readonly forgedManifestRejected: string;
  readonly unsupportedSubstrateRejected: string;
  readonly revokedTerminal: boolean;
  readonly revokedRejectsNewDelegation: boolean;
  readonly externalCommunicationsExecuted: number;
  readonly externalCommitmentsExecuted: number;
  readonly sandboxVerifiedUsefulOutcomes: number;
  readonly sandboxCandidateCpuMs: number;
  readonly unverifiedAdmissions: number;
  readonly badCharges: number;
  readonly evidenceBundleSha256: string;
}

export interface AcquisitionIntelligenceSection {
  readonly milestone: "M190";
  readonly contract: "aethel.acquisition-intelligence/1";
  readonly round1Discovered: number;
  readonly round1BitExactPromoted: number;
  readonly provenanceSealed: boolean;
  readonly rankingBasisAfterRound1: string;
  readonly priorsAfterRound1: readonly PriorRow[];
  readonly round2QueueOrder: readonly string[];
  readonly round2FollowsLearnedPriors: boolean;
  readonly rejectedValidations: readonly { readonly id: string; readonly status: string; readonly failureReason: string }[];
  readonly zeroPriorInflation: boolean;
  readonly outreachWithoutApproval: string;
  readonly outreachWithForgedApproval: string;
  readonly outreachWithValidApproval: string;
  readonly outreachExecuted: false;
  readonly outboundNetworkCalls: 0;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly verifiedUsefulOutcomes: number;
  readonly deliveredComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly unverifiedAdmissions: number;
  readonly badCharges: number;
  readonly evidenceBundleSha256: string;
}

export const CUSTOMER_PIPELINE_STAGES = [
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A",
  "WORKBENCH_B",
  "PROOF",
  "ACCEPTANCE",
  "PAID_CONVERSION",
  "RETURN_TO_WORKSPACE_A",
] as const;

export type CustomerPipelineStage = (typeof CUSTOMER_PIPELINE_STAGES)[number];

export interface ProgressionInvariantResult {
  readonly id: string;
  readonly statement: string;
  readonly held: boolean;
  readonly observed: string;
}

export interface CommercialProgressionSection {
  readonly milestone: "M191";
  readonly contract: "aethel.commercial-progression/1";
  /** LIVE_M191_SERVICE when src/lib/commercial-progression is present; otherwise CONTRACT_INVARIANT_VERIFICATION. */
  readonly mode: "LIVE_M191_SERVICE" | "CONTRACT_INVARIANT_VERIFICATION";
  readonly pipeline: readonly CustomerPipelineStage[];
  readonly frontDoorVertical: "COMPUTE_SILICON";
  readonly virtualSiliconRole: "SIMULATION_ONLY evidence-only, attached only in Proof/Acceptance";
  readonly invariants: readonly ProgressionInvariantResult[];
  readonly invariantsHeld: number;
  readonly invariantsTotal: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly externalCommunicationsExecuted: 0;
  readonly billingWrites: 0;
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export interface ReconciledFirstVerticalPortfolio {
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
  readonly outcomesPerComputeSecond: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedCharges: number;
  readonly unauthorizedExternalActions: number;
}

export interface FirstVerticalEvidenceBundlePayload {
  readonly schema: typeof FIRST_VERTICAL_EVIDENCE_BUNDLE_SCHEMA;
  readonly contract: typeof FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly substrateStatus: HonestSubstrateStatus;
  readonly interWorkbenchEcosystem: InterWorkbenchEcosystemSection;
  readonly externalOnboarding: ExternalOnboardingSection;
  readonly acquisitionIntelligence: AcquisitionIntelligenceSection;
  readonly commercialProgression: CommercialProgressionSection;
  readonly portfolio: ReconciledFirstVerticalPortfolio;
}

export interface FirstVerticalEvidenceBundle extends FirstVerticalEvidenceBundlePayload {
  readonly bundleSha256: string;
}

export interface FirstVerticalProofRun {
  readonly bundle: FirstVerticalEvidenceBundle;
  readonly checks: {
    readonly m188TamperRejected: boolean;
    readonly m189TamperRejected: boolean;
    readonly m190TamperRejected: boolean;
    readonly bundleTamperRejected: boolean;
  };
}

// ---------------------------------------------------------------------------
// Browser-safe SHA-256 + canonical JSON (matches autonomous-optimization-proof
// canonicalJson so bundle digests can be recomputed anywhere).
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

/** SHA-256 via the isomorphic (browser + Node) implementation in src/lib/aethel-v1/sha256 (import only). */
export function sha256Hex(message: string): string {
  return isomorphicSha256Hex(message);
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function verifyFirstVerticalBundle(bundle: FirstVerticalEvidenceBundle): boolean {
  const { bundleSha256, ...payload } = bundle;
  return digestOf(payload) === bundleSha256;
}

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/** Verified useful outcomes per CPU compute second (CPU ms / 1000). */
export function outcomesPerComputeSecond(outcomes: number, cpuMs: number): number {
  return cpuMs <= 0 ? 0 : round6(outcomes / (cpuMs / 1000));
}
