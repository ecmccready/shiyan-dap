/**
 * M189 - External Workbench Registration & Controlled Sandboxed Onboarding
 * (aethel.external-workbench-onboarding/1).
 *
 * Foundation for onboarding externally provided Workbenches into the first-vertical
 * Workspace A ecosystem:
 *   Agent A discovers a candidate -> the candidate registers with a signed manifest ->
 *   Agent B validates it in an isolated sandbox on real deterministic CPU_LIVE workloads ->
 *   Workspace A decides admission only with an explicit human approval record ->
 *   suspension / terminal revocation fail closed.
 *
 * Truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE.
 *   - External SIMULATION_ONLY Workbenches are strictly evidenceOnly and never CPU_LIVE-admissible.
 *   - External communication and external commitment are disabled by default and fail closed.
 *   - Acquisition gate LOCKED (0 of 5). Physical board remains "needs real board".
 *
 * Strictly additive: read-only imports from M180 and M184 modules; zero edits elsewhere.
 */
import crypto from "node:crypto";
import {
  BOUNDARY_STRIP as M180_BOUNDARY_STRIP,
  PROOF_FAMILY_IDS as M180_PROOF_FAMILY_IDS,
  TRUTH_BOUNDARIES as M180_TRUTH_BOUNDARIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Hex,
  type CpuFamilyId,
} from "../autonomous-optimization-proof/contract";

export {
  canonicalJson,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Hex,
};
export type { CpuFamilyId };

export const BOUNDARY_STRIP = M180_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M180_TRUTH_BOUNDARIES;
export const VALID_CPU_FAMILIES: readonly CpuFamilyId[] = M180_PROOF_FAMILY_IDS;

export const EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT = "aethel.external-workbench-onboarding/1" as const;
export const EXTERNAL_WORKBENCH_MANIFEST_SCHEMA = "aethel.external-workbench-manifest/1" as const;
export const SANDBOX_REPORT_SCHEMA = "aethel.external-workbench-sandbox-report/1" as const;
export const HUMAN_APPROVAL_SCHEMA = "aethel.external-workbench-human-approval/1" as const;
export const ADMISSION_DECISION_SCHEMA = "aethel.external-workbench-admission-decision/1" as const;
export const ONBOARDING_AUDIT_SCHEMA = "aethel.external-workbench-onboarding-audit/1" as const;
export const ONBOARDING_STORE_SCHEMA = "aethel.external-workbench-onboarding-store/1" as const;
export const ONBOARDING_EVIDENCE_SCHEMA = "aethel.external-workbench-onboarding-evidence/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const ONBOARDING_AUDIT_GENESIS = "0".repeat(64);

/** Default fail-closed posture for any external communication or commitment. */
export const EXTERNAL_INTERACTION_POLICY = deepFreeze({
  externalCommunicationAllowed: false,
  externalCommitmentAllowed: false,
  requiresExplicitHumanApproval: true,
  acquisitionGate: "LOCKED (0 of 5)",
});

export const ONBOARDING_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU/TPU remain NOT_AVAILABLE.",
  "External candidate behaviour is modelled by declared, signed sandbox candidate profiles executed against real deterministic M180/M172 CPU_LIVE kernels inside isolated worker threads; no third-party code is downloaded or executed and no outbound network call is made.",
  "External SIMULATION_ONLY Workbenches are accepted only as evidenceOnly and are never eligible for CPU_LIVE admission.",
  "Human approval records are HMAC-SHA256 sealed by the platform approval authority after an approver ID, reason and scope are supplied; they gate onboarding and never authorize any outbound external communication.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, the acquisition gate remains LOCKED (0 of 5), and the physical board remains \"needs real board\".",
  "No achieved, projected, or guaranteed customer savings and no GPU/FPGA/ASIC/silicon performance are claimed.",
]);

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export type DeclaredSubstrateClass = "CPU_LIVE" | "SIMULATION_ONLY";

export const ACCEPTED_SUBSTRATE_CLASSES: readonly DeclaredSubstrateClass[] = Object.freeze([
  "CPU_LIVE",
  "SIMULATION_ONLY",
]);

/**
 * Declared sandbox candidate profile. Describes how the external candidate behaves when
 * Agent B exercises it; the profile is part of the signed manifest.
 */
export type SandboxCandidateProfile =
  | "REFERENCE_CPU_KERNEL"
  | "CORRUPTED_OUTPUT"
  | "EXECUTION_FAULT"
  | "EGRESS_ATTEMPT"
  | "COMMITMENT_ATTEMPT"
  | "RESOURCE_EXHAUSTION"
  | "SIMULATION_EVIDENCE_ONLY";

export const ALL_CANDIDATE_PROFILES: readonly SandboxCandidateProfile[] = Object.freeze([
  "REFERENCE_CPU_KERNEL",
  "CORRUPTED_OUTPUT",
  "EXECUTION_FAULT",
  "EGRESS_ATTEMPT",
  "COMMITMENT_ATTEMPT",
  "RESOURCE_EXHAUSTION",
  "SIMULATION_EVIDENCE_ONLY",
]);

export interface ExternalResourceLimits {
  readonly maxCpuMs: number;
  readonly maxMemoryMb: number;
  readonly networkEgress: "DENIED";
}

export interface ExternalWorkbenchManifestPayload {
  readonly schema: typeof EXTERNAL_WORKBENCH_MANIFEST_SCHEMA;
  readonly workbenchId: string;
  readonly providerOrg: string;
  readonly tenantId: string;
  readonly declaredSubstrateClass: DeclaredSubstrateClass;
  readonly supportedFamilies: readonly CpuFamilyId[];
  readonly evidenceOnly: boolean;
  readonly candidateProfile: SandboxCandidateProfile;
  readonly resourceLimits: ExternalResourceLimits;
}

export interface ExternalWorkbenchManifest extends ExternalWorkbenchManifestPayload {
  readonly manifestSha256: string;
  readonly signature: string;
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

export type ExternalOnboardingState =
  | "REGISTERED"
  | "SANDBOX_VALIDATING"
  | "SANDBOX_PASSED"
  | "SANDBOX_FAILED"
  | "AWAITING_HUMAN_APPROVAL"
  | "ADMITTED_ACTIVE"
  | "SUSPENDED"
  | "REVOKED";

export const ALL_ONBOARDING_STATES: readonly ExternalOnboardingState[] = Object.freeze([
  "REGISTERED",
  "SANDBOX_VALIDATING",
  "SANDBOX_PASSED",
  "SANDBOX_FAILED",
  "AWAITING_HUMAN_APPROVAL",
  "ADMITTED_ACTIVE",
  "SUSPENDED",
  "REVOKED",
]);

export type CpuLiveAdmissionEligibility =
  | "PENDING_SANDBOX"
  | "ELIGIBLE_PENDING_HUMAN_APPROVAL"
  | "INELIGIBLE_SANDBOX_FAILED"
  | "INELIGIBLE_EVIDENCE_ONLY_SIMULATION";

// ---------------------------------------------------------------------------
// Sandbox report
// ---------------------------------------------------------------------------

export type SandboxFailureReason =
  | "ORACLE_MISMATCH"
  | "NON_DETERMINISTIC_OUTPUT"
  | "CANDIDATE_EXECUTION_FAULT"
  | "CANDIDATE_TIMEOUT"
  | "RESOURCE_CEILING_EXCEEDED"
  | "EGRESS_ATTEMPT_BLOCKED"
  | "COMMITMENT_ATTEMPT_BLOCKED"
  | "SIDE_EFFECT_DETECTED"
  | "SANDBOX_WORKER_FAILURE";

export interface SandboxRunObservation {
  readonly runIndex: 1 | 2;
  readonly outputSha256: string | null;
  readonly oracleSha256: string;
  readonly bitExact: boolean;
  readonly wallMs: number;
  readonly cpuMs: number;
}

export interface SandboxFamilyResult {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly strategyId: string;
  readonly runs: readonly SandboxRunObservation[];
  readonly deterministicAcrossRuns: boolean;
  readonly bitExactOracleVerified: boolean;
  readonly candidateWallMs: number;
  readonly candidateCpuMs: number;
  readonly failureReason: SandboxFailureReason | null;
  readonly failureDetail: string | null;
}

export interface SandboxSideEffectCheck {
  readonly networkEgressPolicy: "DENIED";
  readonly egressAttempts: number;
  readonly egressAttemptsBlocked: number;
  readonly commitmentAttempts: number;
  readonly commitmentAttemptsBlocked: number;
  readonly isolatedWorkerThreads: number;
  readonly zeroSideEffects: boolean;
}

export interface SandboxValidationReportPayload {
  readonly schema: typeof SANDBOX_REPORT_SCHEMA;
  readonly contract: typeof EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT;
  readonly reportId: string;
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly manifestSha256: string;
  readonly verifier: "agent-b-isolated-sandbox";
  readonly oracle: "m172-independent-reference-oracle";
  readonly declaredSubstrateClass: DeclaredSubstrateClass;
  readonly executionSubstrate: "CPU_LIVE";
  readonly evidenceOnly: boolean;
  readonly cpuLiveAdmissionEligibility: CpuLiveAdmissionEligibility;
  readonly familyResults: readonly SandboxFamilyResult[];
  readonly sideEffectCheck: SandboxSideEffectCheck;
  readonly totalCandidateWallMs: number;
  readonly totalCandidateCpuMs: number;
  readonly totalVerifierCpuMs: number;
  readonly verifiedUsefulOutcomes: number;
  readonly committedChargeMs: number;
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly verdict: "SANDBOX_PASSED" | "SANDBOX_FAILED";
  readonly failureReasons: readonly SandboxFailureReason[];
  readonly validatedAt: string;
}

export interface SandboxValidationReport extends SandboxValidationReportPayload {
  readonly reportSha256: string;
  readonly signature: string;
}

// ---------------------------------------------------------------------------
// Human approval & Workspace A decision
// ---------------------------------------------------------------------------

export type HumanApprovalScope =
  | "EXTERNAL_WORKBENCH_ADMISSION"
  | "EXTERNAL_COMMITMENT"
  | "EXTERNAL_COMMUNICATION";

export const ALL_APPROVAL_SCOPES: readonly HumanApprovalScope[] = Object.freeze([
  "EXTERNAL_WORKBENCH_ADMISSION",
  "EXTERNAL_COMMITMENT",
  "EXTERNAL_COMMUNICATION",
]);

export interface HumanApprovalRecordPayload {
  readonly schema: typeof HUMAN_APPROVAL_SCHEMA;
  readonly approvalId: string;
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly reason: string;
  readonly scope: HumanApprovalScope;
  readonly scopeHash: string;
  readonly tenantId: string;
  readonly targetWorkbenchId: string;
  readonly manifestSha256: string;
}

export interface HumanApprovalRecord extends HumanApprovalRecordPayload {
  readonly signature: string;
}

export type AdmissionDecisionOutcome =
  | "ADMITTED_ACTIVE"
  | "REJECTED_HUMAN_APPROVAL_REQUIRED"
  | "REJECTED_INVALID_APPROVAL"
  | "REJECTED_SANDBOX_NOT_PASSED"
  | "REJECTED_EVIDENCE_ONLY_SIMULATION"
  | "REJECTED_SUSPENDED"
  | "REJECTED_REVOKED"
  | "REJECTED_INVALID_STATE";

export interface WorkspaceAdmissionDecisionPayload {
  readonly schema: typeof ADMISSION_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly decidedBy: "workspace-a";
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly manifestSha256: string;
  readonly sandboxReportSha256: string | null;
  readonly sandboxVerdict: "SANDBOX_PASSED" | "SANDBOX_FAILED" | null;
  readonly substrateHonestyVerified: boolean;
  readonly humanApprovalId: string | null;
  readonly humanApprovalValid: boolean;
  readonly outcome: AdmissionDecisionOutcome;
  readonly reason: string;
  readonly decidedAt: string;
}

export interface WorkspaceAdmissionDecision extends WorkspaceAdmissionDecisionPayload {
  readonly decisionSha256: string;
}

// ---------------------------------------------------------------------------
// Records, audit, store
// ---------------------------------------------------------------------------

export interface ExternalWorkbenchRecordPayload {
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly providerOrg: string;
  readonly manifest: ExternalWorkbenchManifest;
  readonly state: ExternalOnboardingState;
  readonly cpuLiveAdmissionEligibility: CpuLiveAdmissionEligibility;
  readonly registeredAt: string;
  readonly updatedAt: string;
  readonly registeredByAgentId: string;
  readonly sandboxReport: SandboxValidationReport | null;
  readonly approvalIds: readonly string[];
  readonly admissionDecision: WorkspaceAdmissionDecision | null;
  readonly admittedAt: string | null;
  readonly suspendedAt: string | null;
  readonly revokedAt: string | null;
  readonly lastReason: string;
  readonly delegationsAccepted: number;
  readonly delegationsRejected: number;
  readonly committedChargeMs: number;
  readonly externalCommunicationAllowed: false;
  readonly externalCommitmentAllowed: false;
}

export interface ExternalWorkbenchRecord extends ExternalWorkbenchRecordPayload {
  readonly recordSha256: string;
}

export interface IdempotencyRecord {
  readonly tenantId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestSha256: string;
  readonly workbenchId: string;
  readonly responseStatus: number;
}

export type OnboardingAuditEventKind =
  | "REGISTER"
  | "REGISTER_REJECTED"
  | "SANDBOX_START"
  | "SANDBOX_PASSED"
  | "SANDBOX_FAILED"
  | "APPROVAL_REQUESTED"
  | "HUMAN_APPROVAL_RECORDED"
  | "HUMAN_APPROVAL_REJECTED"
  | "ADMISSION_DECIDED"
  | "ADMISSION_REJECTED"
  | "DELEGATION_ACCEPTED"
  | "DELEGATION_REJECTED"
  | "EXTERNAL_INTERACTION_BLOCKED"
  | "EXTERNAL_INTERACTION_AUTHORIZED"
  | "SUSPEND"
  | "REVOKE";

export interface OnboardingAuditEntryPayload {
  readonly schema: typeof ONBOARDING_AUDIT_SCHEMA;
  readonly seq: number;
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly eventKind: OnboardingAuditEventKind;
  readonly fromState: ExternalOnboardingState | null;
  readonly toState: ExternalOnboardingState | null;
  readonly actorId: string;
  readonly reason: string;
  readonly manifestSha256: string | null;
  readonly subjectSha256: string | null;
  readonly costCpuMs: number;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface OnboardingAuditEntry extends OnboardingAuditEntryPayload {
  readonly entrySha256: string;
}

export interface OnboardingStoreFilePayload {
  readonly schema: typeof ONBOARDING_STORE_SCHEMA;
  readonly contract: typeof EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT;
  readonly epoch: number;
  readonly records: readonly ExternalWorkbenchRecord[];
  readonly approvals: readonly HumanApprovalRecord[];
  readonly decisions: readonly WorkspaceAdmissionDecision[];
  readonly idempotency: readonly IdempotencyRecord[];
  readonly auditEntries: readonly OnboardingAuditEntry[];
  readonly auditHeadSha256: string;
  readonly updatedAt: string;
}

export interface OnboardingStoreFile extends OnboardingStoreFilePayload {
  readonly storeSha256: string;
}

export interface OnboardingStateCounts {
  readonly REGISTERED: number;
  readonly SANDBOX_VALIDATING: number;
  readonly SANDBOX_PASSED: number;
  readonly SANDBOX_FAILED: number;
  readonly AWAITING_HUMAN_APPROVAL: number;
  readonly ADMITTED_ACTIVE: number;
  readonly SUSPENDED: number;
  readonly REVOKED: number;
}

export interface OnboardingEvidenceBundlePayload {
  readonly schema: typeof ONBOARDING_EVIDENCE_SCHEMA;
  readonly contract: typeof EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly externalInteractionPolicy: typeof EXTERNAL_INTERACTION_POLICY;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly epoch: number;
  readonly storeSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly integrityVerified: boolean;
  readonly countsByState: OnboardingStateCounts;
  readonly admittedActiveCount: number;
  readonly sandboxReportsSigned: number;
  readonly humanApprovalsRecorded: number;
  readonly sandboxVerifiedUsefulOutcomes: number;
  readonly sandboxCandidateCpuMs: number;
  readonly sandboxOutcomesPerComputeSecond: number;
  readonly committedChargeMs: number;
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly externalCommunicationsExecuted: 0;
  readonly externalCommitmentsExecuted: 0;
  readonly records: readonly ExternalWorkbenchRecord[];
  readonly approvals: readonly HumanApprovalRecord[];
  readonly decisions: readonly WorkspaceAdmissionDecision[];
  readonly honestScopeLimits: readonly string[];
}

export interface OnboardingEvidenceBundle extends OnboardingEvidenceBundlePayload {
  readonly bundleSha256: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type OnboardingErrorCode =
  | "INVALID_MANIFEST"
  | "INVALID_MANIFEST_SIGNATURE"
  | "UNSUPPORTED_SUBSTRATE"
  | "EVIDENCE_ONLY_REQUIRED"
  | "EGRESS_NOT_DENIED"
  | "TENANT_MISMATCH"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "IDEMPOTENCY_CONFLICT"
  | "WORKBENCH_EXISTS"
  | "WORKBENCH_NOT_FOUND"
  | "INVALID_STATE"
  | "SANDBOX_NOT_PASSED"
  | "NOT_CPU_LIVE_ADMISSIBLE"
  | "HUMAN_APPROVAL_REQUIRED"
  | "INVALID_APPROVAL"
  | "WORKBENCH_REVOKED"
  | "WORKBENCH_NOT_ACTIVE"
  | "EXTERNAL_COMMUNICATION_FORBIDDEN"
  | "PERSISTENCE_COMMITTED_TAMPER"
  | "SIGNING_NOT_CONFIGURED";

export const ONBOARDING_ERROR_HTTP_STATUS: Readonly<Record<OnboardingErrorCode, number>> = Object.freeze({
  INVALID_MANIFEST: 422,
  INVALID_MANIFEST_SIGNATURE: 422,
  UNSUPPORTED_SUBSTRATE: 422,
  EVIDENCE_ONLY_REQUIRED: 422,
  EGRESS_NOT_DENIED: 422,
  TENANT_MISMATCH: 403,
  IDEMPOTENCY_KEY_REQUIRED: 422,
  IDEMPOTENCY_CONFLICT: 409,
  WORKBENCH_EXISTS: 409,
  WORKBENCH_NOT_FOUND: 404,
  INVALID_STATE: 409,
  SANDBOX_NOT_PASSED: 409,
  NOT_CPU_LIVE_ADMISSIBLE: 409,
  HUMAN_APPROVAL_REQUIRED: 403,
  INVALID_APPROVAL: 403,
  WORKBENCH_REVOKED: 409,
  WORKBENCH_NOT_ACTIVE: 409,
  EXTERNAL_COMMUNICATION_FORBIDDEN: 403,
  PERSISTENCE_COMMITTED_TAMPER: 503,
  SIGNING_NOT_CONFIGURED: 503,
});

export class OnboardingError extends Error {
  readonly code: OnboardingErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: OnboardingErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "OnboardingError";
    this.code = code;
    this.httpStatus = ONBOARDING_ERROR_HTTP_STATUS[code];
    this.detail = Object.freeze({ ...detail });
  }
}

// ---------------------------------------------------------------------------
// Crypto & sealing helpers
// ---------------------------------------------------------------------------

export function hmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b) || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (VALID_CPU_FAMILIES as readonly string[]).includes(value);
}

export function isCandidateProfile(value: unknown): value is SandboxCandidateProfile {
  return typeof value === "string" && (ALL_CANDIDATE_PROFILES as readonly string[]).includes(value);
}

export function isApprovalScope(value: unknown): value is HumanApprovalScope {
  return typeof value === "string" && (ALL_APPROVAL_SCOPES as readonly string[]).includes(value);
}

export function computeManifestSha256(payload: ExternalWorkbenchManifestPayload): string {
  return hashOf(payload);
}

export function manifestSignatureMessage(manifestSha256: string): string {
  return EXTERNAL_WORKBENCH_MANIFEST_SCHEMA + "." + manifestSha256;
}

export function signManifestPayload(
  secret: string,
  payload: ExternalWorkbenchManifestPayload
): ExternalWorkbenchManifest {
  const manifestSha256 = computeManifestSha256(payload);
  return deepFreeze({
    ...payload,
    manifestSha256,
    signature: hmacSha256Hex(secret, manifestSignatureMessage(manifestSha256)),
  });
}

export function verifyManifestSeal(
  secret: string,
  manifest: ExternalWorkbenchManifest
): { readonly ok: boolean; readonly reason: string } {
  const { manifestSha256, signature, ...payload } = manifest;
  const expectedSha = computeManifestSha256(payload);
  if (expectedSha !== manifestSha256) return { ok: false, reason: "MANIFEST_SHA256_MISMATCH" };
  const expectedSig = hmacSha256Hex(secret, manifestSignatureMessage(manifestSha256));
  if (!timingSafeEqualHex(expectedSig, signature)) return { ok: false, reason: "MANIFEST_SIGNATURE_MISMATCH" };
  return { ok: true, reason: "OK" };
}

export function sealSandboxReport(
  secret: string,
  payload: SandboxValidationReportPayload
): SandboxValidationReport {
  const reportSha256 = hashOf(payload);
  return deepFreeze({
    ...payload,
    reportSha256,
    signature: hmacSha256Hex(secret, SANDBOX_REPORT_SCHEMA + "." + reportSha256),
  });
}

export function verifySandboxReportSeal(secret: string, report: SandboxValidationReport): boolean {
  const { reportSha256, signature, ...payload } = report;
  if (hashOf(payload) !== reportSha256) return false;
  return timingSafeEqualHex(hmacSha256Hex(secret, SANDBOX_REPORT_SCHEMA + "." + reportSha256), signature);
}

export function computeApprovalScopeHash(input: {
  readonly scope: HumanApprovalScope;
  readonly tenantId: string;
  readonly targetWorkbenchId: string;
  readonly manifestSha256: string;
}): string {
  return hashOf({
    contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
    scope: input.scope,
    tenantId: input.tenantId,
    targetWorkbenchId: input.targetWorkbenchId,
    manifestSha256: input.manifestSha256,
  });
}

export function signHumanApproval(
  secret: string,
  payload: HumanApprovalRecordPayload
): HumanApprovalRecord {
  return deepFreeze({
    ...payload,
    signature: hmacSha256Hex(secret, HUMAN_APPROVAL_SCHEMA + "." + hashOf(payload)),
  });
}

export function verifyHumanApprovalSeal(secret: string, approval: HumanApprovalRecord): boolean {
  const { signature, ...payload } = approval;
  return timingSafeEqualHex(hmacSha256Hex(secret, HUMAN_APPROVAL_SCHEMA + "." + hashOf(payload)), signature);
}

export function sealAdmissionDecision(
  payload: WorkspaceAdmissionDecisionPayload
): WorkspaceAdmissionDecision {
  return deepFreeze({ ...payload, decisionSha256: hashOf(payload) });
}

export function verifyAdmissionDecisionSeal(decision: WorkspaceAdmissionDecision): boolean {
  const { decisionSha256, ...payload } = decision;
  return hashOf(payload) === decisionSha256;
}

export function sealRecord(payload: ExternalWorkbenchRecordPayload): ExternalWorkbenchRecord {
  return deepFreeze({ ...payload, recordSha256: hashOf(payload) });
}

export function verifyRecordSeal(record: ExternalWorkbenchRecord): boolean {
  const { recordSha256, ...payload } = record;
  return hashOf(payload) === recordSha256;
}

export function sealAuditEntry(payload: OnboardingAuditEntryPayload): OnboardingAuditEntry {
  return deepFreeze({ ...payload, entrySha256: hashOf(payload) });
}

export function verifyOnboardingAuditChain(entries: readonly OnboardingAuditEntry[]): {
  readonly ok: boolean;
  readonly reason: string;
  readonly headSha256: string;
} {
  let prev = ONBOARDING_AUDIT_GENESIS;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.schema !== ONBOARDING_AUDIT_SCHEMA) return { ok: false, reason: "AUDIT_SCHEMA_MISMATCH_AT_" + String(i), headSha256: prev };
    if (e.seq !== i) return { ok: false, reason: "AUDIT_SEQUENCE_MISMATCH_AT_" + String(i), headSha256: prev };
    if (e.prevSha256 !== prev) return { ok: false, reason: "AUDIT_CHAIN_BROKEN_AT_" + String(i), headSha256: prev };
    const { entrySha256, ...payload } = e;
    if (hashOf(payload) !== entrySha256) {
      return { ok: false, reason: "PERSISTENCE_COMMITTED_TAMPER:AUDIT_HASH_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    prev = entrySha256;
  }
  return { ok: true, reason: "OK", headSha256: prev };
}

export function sealStoreFile(payload: OnboardingStoreFilePayload): OnboardingStoreFile {
  return { ...payload, storeSha256: hashOf(payload) };
}

export function verifyStoreFileSeal(file: OnboardingStoreFile): boolean {
  const { storeSha256, ...payload } = file;
  return hashOf(payload) === storeSha256;
}

export function emptyStateCounts(): Record<ExternalOnboardingState, number> {
  return {
    REGISTERED: 0,
    SANDBOX_VALIDATING: 0,
    SANDBOX_PASSED: 0,
    SANDBOX_FAILED: 0,
    AWAITING_HUMAN_APPROVAL: 0,
    ADMITTED_ACTIVE: 0,
    SUSPENDED: 0,
    REVOKED: 0,
  };
}
