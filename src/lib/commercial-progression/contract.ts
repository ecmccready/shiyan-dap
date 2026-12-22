/**
 * M191 - Commercial Progression Stages & Human-Approval Commitment Gate
 * (aethel.commercial-progression/1).
 *
 * Contract, truth boundaries, record types and sealing helpers for the strict customer
 * pipeline of the first vertical (Compute Optimization, COMPUTE_SILICON front door):
 *   COMMERCIAL_ENTRY -> WORKSPACE_A_INTAKE -> WORKBENCH_B_EXECUTION -> PROOF_EVIDENCE ->
 *   ACCEPTANCE_REVIEW -> PAID_CONVERSION_APPROVAL -> WORKSPACE_A_ACTIVE_LOOP
 *   (returning to Workspace A for recursive optimization). CLOSED_DECLINED is terminal.
 *
 * Truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE.
 *   - Virtual Silicon (SIMULATION_ONLY, evidenceOnly: true) may only attach as optional added
 *     evidence in PROOF_EVIDENCE and ACCEPTANCE_REVIEW. It never substitutes for CPU_LIVE proof
 *     and never substitutes for customer acceptance.
 *   - External communication, commercial proposals, acceptance commitments and paid conversion
 *     are fail-closed and require an explicit signed HumanCommitmentApproval.
 *   - Controlled internal engagements never unlock the acquisition gate: LOCKED (0 of 5).
 *
 * Strictly additive: read-only imports from M180 modules; zero edits elsewhere.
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

export { canonicalJson, deepFreeze, hashOf, round3, round6, sha256Hex };
export type { CpuFamilyId };

export const BOUNDARY_STRIP = M180_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M180_TRUTH_BOUNDARIES;
export const VALID_CPU_FAMILIES: readonly CpuFamilyId[] = M180_PROOF_FAMILY_IDS;

export const COMMERCIAL_PROGRESSION_CONTRACT = "aethel.commercial-progression/1" as const;
export const ENGAGEMENT_RECORD_SCHEMA = "aethel.commercial-engagement/1" as const;
export const WORKBENCH_PROOF_SCHEMA = "aethel.commercial-workbench-proof/1" as const;
export const VIRTUAL_SILICON_EVIDENCE_SCHEMA = "aethel.commercial-virtual-silicon-evidence/1" as const;
export const ACCEPTANCE_RECORD_SCHEMA = "aethel.commercial-acceptance-record/1" as const;
export const HUMAN_COMMITMENT_APPROVAL_SCHEMA = "aethel.commercial-human-commitment-approval/1" as const;
export const COMMITMENT_DECISION_SCHEMA = "aethel.commercial-commitment-decision/1" as const;
export const PROGRESSION_AUDIT_SCHEMA = "aethel.commercial-progression-audit/1" as const;
export const PROGRESSION_STORE_SCHEMA = "aethel.commercial-progression-store/1" as const;
export const PROGRESSION_EVIDENCE_SCHEMA = "aethel.commercial-progression-evidence/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const PROGRESSION_AUDIT_GENESIS = "0".repeat(64);
export const REQUIRED_EXTERNAL_CUSTOMER_PROOFS = 5 as const;

// ---------------------------------------------------------------------------
// Stages & verticals
// ---------------------------------------------------------------------------

export type CommercialStage =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A_INTAKE"
  | "WORKBENCH_B_EXECUTION"
  | "PROOF_EVIDENCE"
  | "ACCEPTANCE_REVIEW"
  | "PAID_CONVERSION_APPROVAL"
  | "WORKSPACE_A_ACTIVE_LOOP"
  | "CLOSED_DECLINED";

export const ALL_COMMERCIAL_STAGES: readonly CommercialStage[] = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A_INTAKE",
  "WORKBENCH_B_EXECUTION",
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
  "PAID_CONVERSION_APPROVAL",
  "WORKSPACE_A_ACTIVE_LOOP",
  "CLOSED_DECLINED",
]);

/** The strict 7-stage customer pipeline; CLOSED_DECLINED is the only terminal exit. */
export const CUSTOMER_PIPELINE_STAGES: readonly CommercialStage[] = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A_INTAKE",
  "WORKBENCH_B_EXECUTION",
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
  "PAID_CONVERSION_APPROVAL",
  "WORKSPACE_A_ACTIVE_LOOP",
]);

export type CommercialVertical = "COMPUTE_SILICON" | "PHYSICAL_AI_ROBOTICS" | "TELEMATICS_GOVERNANCE" | "MEDICARE";

export const ALL_COMMERCIAL_VERTICALS: readonly CommercialVertical[] = Object.freeze([
  "COMPUTE_SILICON",
  "PHYSICAL_AI_ROBOTICS",
  "TELEMATICS_GOVERNANCE",
  "MEDICARE",
]);

export const FRONT_DOOR_VERTICAL: CommercialVertical = "COMPUTE_SILICON";

export type WorkloadKind = "CONTROLLED_INTERNAL" | "EXTERNAL_CUSTOMER";

export const ALL_WORKLOAD_KINDS: readonly WorkloadKind[] = Object.freeze(["CONTROLLED_INTERNAL", "EXTERNAL_CUSTOMER"]);

export interface StageTransition {
  readonly from: CommercialStage | null;
  readonly to: CommercialStage;
  readonly at: string;
  readonly actorId: string;
  readonly reason: string;
}

/** Default fail-closed posture for any external communication or commitment. */
export const EXTERNAL_INTERACTION_POLICY = deepFreeze({
  externalCommunicationAllowed: false,
  externalCommitmentAllowed: false,
  requiresExplicitHumanApproval: true,
  outboundMessagesSent: 0,
  billingWrites: 0,
  stripeCalls: 0,
  acquisitionGate: "LOCKED (0 of 5)",
});

export const COMMERCIAL_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU/TPU remain NOT_AVAILABLE.",
  "Workbench B executes real deterministic M180/M172 CPU_LIVE kernels on the local host CPU and checks bit-exact output against the independent M172 reference oracle.",
  "Virtual Silicon evidence is SIMULATION_ONLY and evidenceOnly; it is optional added evidence only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW and never substitutes for CPU_LIVE proof or customer acceptance.",
  "Human commitment approvals are HMAC-SHA256 sealed by the platform approval authority after an ADMIN principal supplies approvedBy; a valid approval is recorded as an auditable authorization only.",
  "No outbound message, billing write or Stripe call is performed by this module; executed is always false.",
  "External customer proof attestation is an explicit ADMIN human attestation; until 5 independent verified external customer proofs are attested the acquisition gate stays LOCKED.",
  "Controlled internal engagements never count as external customer proofs.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the physical board remains \"needs real board\".",
  "No achieved, projected, or guaranteed customer savings and no GPU/FPGA/ASIC/silicon performance are claimed.",
]);

// ---------------------------------------------------------------------------
// Acquisition gate
// ---------------------------------------------------------------------------

export interface AcquisitionGateSummary {
  readonly gateState: "LOCKED" | "UNLOCKED";
  readonly verifiedExternalCustomerProofs: number;
  readonly requiredExternalCustomerProofs: 5;
  readonly controlledInternalProofs: number;
  readonly note: string;
}

export interface ExternalCustomerProofAttestationPayload {
  readonly attestationId: string;
  readonly tenantId: string;
  readonly engagementId: string;
  readonly vertical: CommercialVertical;
  readonly proofSha256: string;
  readonly attestedBy: string;
  readonly independentExternalCustomer: true;
  readonly attestedAt: string;
}

export interface ExternalCustomerProofAttestation extends ExternalCustomerProofAttestationPayload {
  readonly signature: string;
}

// ---------------------------------------------------------------------------
// Workbench B proof, Virtual Silicon evidence, acceptance
// ---------------------------------------------------------------------------

export interface WorkbenchExecutionProofPayload {
  readonly schema: typeof WORKBENCH_PROOF_SCHEMA;
  readonly proofId: string;
  readonly engagementId: string;
  readonly tenantId: string;
  readonly vertical: CommercialVertical;
  readonly executedBy: "workbench-b-cpu-live";
  readonly executionSubstrate: "CPU_LIVE";
  readonly oracle: "m172-independent-reference-oracle";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly repeats: number;
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly baselineStrategyId: string;
  readonly selectedStrategyId: string | null;
  readonly baselineMedianCpuMs: number;
  readonly selectedMedianCpuMs: number;
  readonly characterizationCpuMs: number;
  readonly deliveredCpuMs: number;
  readonly verifierCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly verifiedOutcomes: number;
  readonly outcomesPerSec: number;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bitExact: boolean;
  readonly verified: boolean;
  readonly budgetCeilingCpuMs: number | null;
  readonly withinBudget: boolean;
  readonly failureReason: "ORACLE_MISMATCH" | "NO_BIT_EXACT_STRATEGY" | "EXECUTION_FAULT" | "BUDGET_EXCEEDED" | null;
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly executedAt: string;
}

export interface WorkbenchExecutionProof extends WorkbenchExecutionProofPayload {
  readonly proofSha256: string;
  readonly signature: string;
}

export interface VirtualSiliconEvidencePayload {
  readonly schema: typeof VIRTUAL_SILICON_EVIDENCE_SCHEMA;
  readonly evidenceId: string;
  readonly engagementId: string;
  readonly attachedAtStage: "PROOF_EVIDENCE" | "ACCEPTANCE_REVIEW";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly sourceRef: string;
  readonly advisoryNote: string;
  readonly boundCpuLiveProofSha256: string;
  readonly substitutesForCpuLiveProof: false;
  readonly substitutesForCustomerAcceptance: false;
  readonly attachedAt: string;
}

export interface VirtualSiliconEvidence extends VirtualSiliconEvidencePayload {
  readonly evidenceSha256: string;
}

export interface AcceptanceRecordPayload {
  readonly schema: typeof ACCEPTANCE_RECORD_SCHEMA;
  readonly engagementId: string;
  readonly submittedBy: string;
  readonly proofSha256: string;
  readonly bitExact: true;
  readonly verifiedOutcomes: number;
  readonly virtualSiliconEvidenceSha256: string | null;
  readonly customerAcceptanceDecision: "PENDING_CUSTOMER_DECISION" | "ACCEPTED_WITH_HUMAN_APPROVAL" | "DECLINED";
  readonly acceptanceCommitmentApprovalId: string | null;
  readonly submittedAt: string;
  readonly decidedAt: string | null;
}

export interface AcceptanceRecord extends AcceptanceRecordPayload {
  readonly acceptanceSha256: string;
}

// ---------------------------------------------------------------------------
// Human commitment approval & commitment decision
// ---------------------------------------------------------------------------

export type CommitmentScope =
  | "EXTERNAL_COMMUNICATION"
  | "COMMERCIAL_PROPOSAL"
  | "ACCEPTANCE_COMMITMENT"
  | "PAID_CONVERSION";

export const ALL_COMMITMENT_SCOPES: readonly CommitmentScope[] = Object.freeze([
  "EXTERNAL_COMMUNICATION",
  "COMMERCIAL_PROPOSAL",
  "ACCEPTANCE_COMMITMENT",
  "PAID_CONVERSION",
]);

export interface HumanCommitmentApprovalPayload {
  readonly schema: typeof HUMAN_COMMITMENT_APPROVAL_SCHEMA;
  readonly approvalId: string;
  readonly tenantId: string;
  readonly engagementId: string;
  readonly dealId: string;
  readonly proofBundleSha256: string;
  readonly scope: CommitmentScope;
  readonly approvedBy: string;
  readonly approvedAt: string;
}

export interface HumanCommitmentApproval extends HumanCommitmentApprovalPayload {
  readonly signature: string;
}

export type CommitmentDecisionOutcome =
  | "BLOCKED_HUMAN_APPROVAL_REQUIRED"
  | "BLOCKED_INVALID_APPROVAL"
  | "BLOCKED_INVALID_STAGE"
  | "AUTHORIZED_RECORDED_NOT_EXECUTED";

export interface CommitmentDecisionPayload {
  readonly schema: typeof COMMITMENT_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly tenantId: string;
  readonly engagementId: string;
  readonly stage: CommercialStage;
  readonly scope: CommitmentScope;
  readonly approvalId: string | null;
  readonly outcome: CommitmentDecisionOutcome;
  readonly code: "HUMAN_APPROVAL_REQUIRED" | "INVALID_APPROVAL" | "INVALID_TRANSITION" | "AUTHORIZED";
  readonly authorized: boolean;
  readonly executed: false;
  readonly outboundMessagesSent: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly reason: string;
  readonly decidedAt: string;
}

export interface CommitmentDecision extends CommitmentDecisionPayload {
  readonly decisionSha256: string;
}

// ---------------------------------------------------------------------------
// Engagement record
// ---------------------------------------------------------------------------

export interface DeclaredComputeScope {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly repeats: number;
  readonly budgetCeilingCpuMs: number | null;
  readonly declaredBy: string;
  readonly declaredAt: string;
}

export interface CommercialEngagementRecordPayload {
  readonly schema: typeof ENGAGEMENT_RECORD_SCHEMA;
  readonly contract: typeof COMMERCIAL_PROGRESSION_CONTRACT;
  readonly engagementId: string;
  readonly tenantId: string;
  readonly vertical: CommercialVertical;
  readonly workloadKind: WorkloadKind;
  readonly stage: CommercialStage;
  readonly opportunityId: string | null;
  readonly declaredComputeScope: DeclaredComputeScope | null;
  readonly workbenchExecutionProof: WorkbenchExecutionProof | null;
  readonly virtualSiliconAdvisory: VirtualSiliconEvidence | null;
  readonly acceptanceRecord: AcceptanceRecord | null;
  readonly humanCommitmentApprovals: readonly HumanCommitmentApproval[];
  readonly commitmentDecisions: readonly CommitmentDecision[];
  readonly recursiveOptimizationCycles: number;
  readonly stageHistory: readonly StageTransition[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CommercialEngagementRecord extends CommercialEngagementRecordPayload {
  readonly recordSha256: string;
}

// ---------------------------------------------------------------------------
// Idempotency, audit, store, evidence
// ---------------------------------------------------------------------------

export interface ProgressionIdempotencyRecord {
  readonly tenantId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestSha256: string;
  readonly subjectId: string;
  readonly responseStatus: number;
}

export type ProgressionAuditEventKind =
  | "ENGAGEMENT_CREATED"
  | "STAGE_ADVANCED"
  | "TRANSITION_REJECTED"
  | "WORKBENCH_B_VERIFIED"
  | "WORKBENCH_B_REJECTED"
  | "VIRTUAL_SILICON_EVIDENCE_ATTACHED"
  | "VIRTUAL_SILICON_EVIDENCE_REJECTED"
  | "ACCEPTANCE_SUBMITTED"
  | "COMMITMENT_APPROVAL_RECORDED"
  | "COMMITMENT_APPROVAL_REJECTED"
  | "COMMITMENT_BLOCKED"
  | "COMMITMENT_AUTHORIZED_NOT_EXECUTED"
  | "PAID_CONVERSION_APPROVED_NOT_BILLED"
  | "RETURNED_TO_WORKSPACE_A"
  | "EXTERNAL_CUSTOMER_PROOF_ATTESTED"
  | "ENGAGEMENT_DECLINED";

export interface ProgressionAuditEntryPayload {
  readonly schema: typeof PROGRESSION_AUDIT_SCHEMA;
  readonly seq: number;
  readonly tenantId: string;
  readonly engagementId: string;
  readonly vertical: CommercialVertical | null;
  readonly eventKind: ProgressionAuditEventKind;
  readonly fromStage: CommercialStage | null;
  readonly toStage: CommercialStage | null;
  readonly actorId: string;
  readonly reason: string;
  readonly subjectSha256: string | null;
  readonly costCpuMs: number;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface ProgressionAuditEntry extends ProgressionAuditEntryPayload {
  readonly entrySha256: string;
}

export interface ProgressionStoreFilePayload {
  readonly schema: typeof PROGRESSION_STORE_SCHEMA;
  readonly contract: typeof COMMERCIAL_PROGRESSION_CONTRACT;
  readonly epoch: number;
  readonly engagements: readonly CommercialEngagementRecord[];
  readonly approvals: readonly HumanCommitmentApproval[];
  readonly attestations: readonly ExternalCustomerProofAttestation[];
  readonly idempotency: readonly ProgressionIdempotencyRecord[];
  readonly auditEntries: readonly ProgressionAuditEntry[];
  readonly auditHeadSha256: string;
  readonly updatedAt: string;
}

export interface ProgressionStoreFile extends ProgressionStoreFilePayload {
  readonly storeSha256: string;
}

export type StageCounts = Readonly<Record<CommercialStage, number>>;
export type VerticalCounts = Readonly<Record<CommercialVertical, number>>;

export interface ProgressionEvidenceBundlePayload {
  readonly schema: typeof PROGRESSION_EVIDENCE_SCHEMA;
  readonly contract: typeof COMMERCIAL_PROGRESSION_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly externalInteractionPolicy: typeof EXTERNAL_INTERACTION_POLICY;
  readonly acquisitionGate: AcquisitionGateSummary;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly pipelineStages: readonly CommercialStage[];
  readonly epoch: number;
  readonly storeSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly integrityVerified: boolean;
  readonly engagementCount: number;
  readonly countsByStage: StageCounts;
  readonly countsByVertical: VerticalCounts;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly virtualSiliconEvidenceAttachments: number;
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly outboundMessagesSent: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly engagements: readonly CommercialEngagementRecord[];
  readonly honestScopeLimits: readonly string[];
}

export interface ProgressionEvidenceBundle extends ProgressionEvidenceBundlePayload {
  readonly bundleSha256: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type ProgressionErrorCode =
  | "INVALID_ENGAGEMENT"
  | "INVALID_VERTICAL"
  | "VERTICAL_MISMATCH"
  | "UNSUPPORTED_FAMILY"
  | "UNSUPPORTED_SUBSTRATE"
  | "TENANT_MISMATCH"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "IDEMPOTENCY_CONFLICT"
  | "ENGAGEMENT_EXISTS"
  | "ENGAGEMENT_NOT_FOUND"
  | "INVALID_TRANSITION"
  | "CPU_LIVE_PROOF_REQUIRED"
  | "VIRTUAL_SILICON_EVIDENCE_REJECTED"
  | "HUMAN_APPROVAL_REQUIRED"
  | "INVALID_APPROVAL"
  | "PERSISTENCE_COMMITTED_TAMPER"
  | "SIGNING_NOT_CONFIGURED";

export const PROGRESSION_ERROR_HTTP_STATUS: Readonly<Record<ProgressionErrorCode, number>> = Object.freeze({
  INVALID_ENGAGEMENT: 422,
  INVALID_VERTICAL: 422,
  VERTICAL_MISMATCH: 422,
  UNSUPPORTED_FAMILY: 422,
  UNSUPPORTED_SUBSTRATE: 422,
  TENANT_MISMATCH: 403,
  IDEMPOTENCY_KEY_REQUIRED: 422,
  IDEMPOTENCY_CONFLICT: 409,
  ENGAGEMENT_EXISTS: 409,
  ENGAGEMENT_NOT_FOUND: 404,
  INVALID_TRANSITION: 422,
  CPU_LIVE_PROOF_REQUIRED: 422,
  VIRTUAL_SILICON_EVIDENCE_REJECTED: 422,
  HUMAN_APPROVAL_REQUIRED: 403,
  INVALID_APPROVAL: 403,
  PERSISTENCE_COMMITTED_TAMPER: 503,
  SIGNING_NOT_CONFIGURED: 503,
});

export class ProgressionError extends Error {
  readonly code: ProgressionErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: ProgressionErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "ProgressionError";
    this.code = code;
    this.httpStatus = PROGRESSION_ERROR_HTTP_STATUS[code];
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

export function isCommercialStage(value: unknown): value is CommercialStage {
  return typeof value === "string" && (ALL_COMMERCIAL_STAGES as readonly string[]).includes(value);
}

export function isCommercialVertical(value: unknown): value is CommercialVertical {
  return typeof value === "string" && (ALL_COMMERCIAL_VERTICALS as readonly string[]).includes(value);
}

export function isWorkloadKind(value: unknown): value is WorkloadKind {
  return typeof value === "string" && (ALL_WORKLOAD_KINDS as readonly string[]).includes(value);
}

export function isCommitmentScope(value: unknown): value is CommitmentScope {
  return typeof value === "string" && (ALL_COMMITMENT_SCOPES as readonly string[]).includes(value);
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function outcomesPerSecond(outcomes: number, costCpuMs: number): number {
  if (outcomes <= 0 || costCpuMs <= 0) return 0;
  return round6((outcomes * 1000) / costCpuMs);
}

function seal<T extends object, K extends string>(payload: T, key: K): T & Record<K, string> {
  return deepFreeze({ ...payload, [key]: hashOf(payload) }) as T & Record<K, string>;
}

export function sealEngagement(payload: CommercialEngagementRecordPayload): CommercialEngagementRecord {
  return seal(payload, "recordSha256");
}

export function verifyEngagementSeal(rec: CommercialEngagementRecord): boolean {
  const { recordSha256, ...payload } = rec;
  return hashOf(payload) === recordSha256;
}

export function signWorkbenchProof(secret: string, payload: WorkbenchExecutionProofPayload): WorkbenchExecutionProof {
  const proofSha256 = hashOf(payload);
  return deepFreeze({
    ...payload,
    proofSha256,
    signature: hmacSha256Hex(secret, WORKBENCH_PROOF_SCHEMA + "." + proofSha256),
  });
}

export function verifyWorkbenchProofSeal(secret: string, proof: WorkbenchExecutionProof): boolean {
  const { proofSha256, signature, ...payload } = proof;
  return (
    hashOf(payload) === proofSha256 &&
    timingSafeEqualHex(hmacSha256Hex(secret, WORKBENCH_PROOF_SCHEMA + "." + proofSha256), signature)
  );
}

export function sealVirtualSiliconEvidence(payload: VirtualSiliconEvidencePayload): VirtualSiliconEvidence {
  return seal(payload, "evidenceSha256");
}

export function verifyVirtualSiliconEvidenceSeal(e: VirtualSiliconEvidence): boolean {
  const { evidenceSha256, ...payload } = e;
  return hashOf(payload) === evidenceSha256;
}

export function sealAcceptanceRecord(payload: AcceptanceRecordPayload): AcceptanceRecord {
  return seal(payload, "acceptanceSha256");
}

export function verifyAcceptanceRecordSeal(a: AcceptanceRecord): boolean {
  const { acceptanceSha256, ...payload } = a;
  return hashOf(payload) === acceptanceSha256;
}

export function signCommitmentApproval(secret: string, payload: HumanCommitmentApprovalPayload): HumanCommitmentApproval {
  return deepFreeze({
    ...payload,
    signature: hmacSha256Hex(secret, HUMAN_COMMITMENT_APPROVAL_SCHEMA + "." + hashOf(payload)),
  });
}

export function verifyCommitmentApprovalSeal(secret: string, approval: HumanCommitmentApproval): boolean {
  const { signature, ...payload } = approval;
  return timingSafeEqualHex(hmacSha256Hex(secret, HUMAN_COMMITMENT_APPROVAL_SCHEMA + "." + hashOf(payload)), signature);
}

export function signExternalAttestation(
  secret: string,
  payload: ExternalCustomerProofAttestationPayload
): ExternalCustomerProofAttestation {
  return deepFreeze({
    ...payload,
    signature: hmacSha256Hex(secret, "aethel.commercial-external-attestation/1." + hashOf(payload)),
  });
}

export function verifyExternalAttestationSeal(secret: string, a: ExternalCustomerProofAttestation): boolean {
  const { signature, ...payload } = a;
  return timingSafeEqualHex(hmacSha256Hex(secret, "aethel.commercial-external-attestation/1." + hashOf(payload)), signature);
}

export function sealCommitmentDecision(payload: CommitmentDecisionPayload): CommitmentDecision {
  return seal(payload, "decisionSha256");
}

export function verifyCommitmentDecisionSeal(d: CommitmentDecision): boolean {
  const { decisionSha256, ...payload } = d;
  return hashOf(payload) === decisionSha256;
}

export function sealAuditEntry(payload: ProgressionAuditEntryPayload): ProgressionAuditEntry {
  return seal(payload, "entrySha256");
}

export function verifyProgressionAuditChain(entries: readonly ProgressionAuditEntry[]): {
  readonly ok: boolean;
  readonly reason: string;
  readonly headSha256: string;
} {
  let prev = PROGRESSION_AUDIT_GENESIS;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.schema !== PROGRESSION_AUDIT_SCHEMA) return { ok: false, reason: "AUDIT_SCHEMA_MISMATCH_AT_" + String(i), headSha256: prev };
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

export function sealStoreFile(payload: ProgressionStoreFilePayload): ProgressionStoreFile {
  return { ...payload, storeSha256: hashOf(payload) };
}

export function verifyStoreFileSeal(file: ProgressionStoreFile): boolean {
  const { storeSha256, ...payload } = file;
  return hashOf(payload) === storeSha256;
}

export function emptyStageCounts(): Record<CommercialStage, number> {
  return {
    COMMERCIAL_ENTRY: 0,
    WORKSPACE_A_INTAKE: 0,
    WORKBENCH_B_EXECUTION: 0,
    PROOF_EVIDENCE: 0,
    ACCEPTANCE_REVIEW: 0,
    PAID_CONVERSION_APPROVAL: 0,
    WORKSPACE_A_ACTIVE_LOOP: 0,
    CLOSED_DECLINED: 0,
  };
}

export function emptyVerticalCounts(): Record<CommercialVertical, number> {
  return { COMPUTE_SILICON: 0, PHYSICAL_AI_ROBOTICS: 0, TELEMATICS_GOVERNANCE: 0, MEDICARE: 0 };
}
