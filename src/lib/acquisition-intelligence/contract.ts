/**
 * M190 - Persistent Acquisition Intelligence, Opportunity Registry & Feedback Loop
 * (aethel.acquisition-intelligence/1).
 *
 * Contract, truth boundaries, record types and sealing helpers for the persistent
 * acquisition intelligence loop of the first vertical (Compute / Silicon):
 *   Agent A discovers an opportunity (with cryptographic source provenance) ->
 *   the opportunity is queued in the persistent tenant-scoped opportunity registry ->
 *   Agent B validates it on real deterministic CPU_LIVE workloads in an isolated Workbench ->
 *   Workspace A decides (promote / reject) ->
 *   verified outcomes update the learned per-family discovery priors ->
 *   the next discovery ranking reflects real measured outcomes/s.
 *
 * Truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE.
 *   - SIMULATION_ONLY opportunities are evidenceOnly and never update discovery priors.
 *   - The acquisition gate stays LOCKED (0 of 5); controlled internal workloads never unlock it.
 *   - External communication / commitment stay disabled until explicit human approval is recorded.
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

export const ACQUISITION_INTELLIGENCE_CONTRACT = "aethel.acquisition-intelligence/1" as const;
export const OPPORTUNITY_RECORD_SCHEMA = "aethel.acquisition-opportunity/1" as const;
export const VALIDATION_RESULT_SCHEMA = "aethel.acquisition-validation-result/1" as const;
export const WORKSPACE_DECISION_SCHEMA = "aethel.acquisition-workspace-decision/1" as const;
export const DISCOVERY_PRIOR_SCHEMA = "aethel.acquisition-discovery-prior/1" as const;
export const FEEDBACK_EVENT_SCHEMA = "aethel.acquisition-feedback-event/1" as const;
export const HUMAN_OUTREACH_APPROVAL_SCHEMA = "aethel.acquisition-human-outreach-approval/1" as const;
export const OUTREACH_DECISION_SCHEMA = "aethel.acquisition-outreach-decision/1" as const;
export const ACQUISITION_AUDIT_SCHEMA = "aethel.acquisition-audit/1" as const;
export const ACQUISITION_STORE_SCHEMA = "aethel.acquisition-store/1" as const;
export const ACQUISITION_EVIDENCE_SCHEMA = "aethel.acquisition-evidence/1" as const;

export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const ACQUISITION_AUDIT_GENESIS = "0".repeat(64);

/** Default fail-closed posture for any external communication or commitment. */
export const EXTERNAL_INTERACTION_POLICY = deepFreeze({
  externalCommunicationAllowed: false,
  externalCommitmentAllowed: false,
  requiresExplicitHumanApproval: true,
  acquisitionGate: "LOCKED (0 of 5)",
});

/** Controlled internal workloads never unlock the acquisition gate. */
export interface AcquisitionGateStatus {
  readonly gateState: "LOCKED";
  readonly verifiedCustomerProofs: 0;
  readonly requiredCustomerProofs: 5;
  readonly note: "Acquisition gate LOCKED (0 of 5)";
}

export const ACQUISITION_GATE_STATUS: AcquisitionGateStatus = deepFreeze({
  gateState: "LOCKED",
  verifiedCustomerProofs: 0,
  requiredCustomerProofs: 5,
  note: "Acquisition gate LOCKED (0 of 5)",
});

export const ACQUISITION_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU/TPU remain NOT_AVAILABLE.",
  "Discovery is internal: Agent A registers opportunities from declared internal sources with a cryptographic provenance digest; no external crawling, scraping or outreach is performed.",
  "Agent B validation executes real deterministic M180/M172 CPU_LIVE kernels on the local host CPU and checks bit-exact output against the independent M172 reference oracle.",
  "SIMULATION_ONLY opportunities are recorded as evidenceOnly and never update discovery priors or count as verified useful outcomes.",
  "Human outreach approval records are HMAC-SHA256 sealed by the platform approval authority after an approver ID and reason are supplied; a valid approval is only recorded as an auditable authorization and never triggers an outbound network call.",
  "The acquisition gate remains LOCKED (0 of 5) regardless of controlled internal validation outcomes.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the physical board remains \"needs real board\".",
  "No achieved, projected, or guaranteed customer savings and no GPU/FPGA/ASIC/silicon performance are claimed.",
]);

// ---------------------------------------------------------------------------
// Opportunity
// ---------------------------------------------------------------------------

export type SubstrateClaim = "CPU_LIVE" | "SIMULATION_ONLY";

export const ACCEPTED_SUBSTRATE_CLAIMS: readonly SubstrateClaim[] = Object.freeze(["CPU_LIVE", "SIMULATION_ONLY"]);

export type OpportunitySourceKind =
  | "INTERNAL_WORKBENCH_TELEMETRY"
  | "INTERNAL_EXPERIENCE_LEDGER"
  | "INTERNAL_BENCHMARK_SWEEP"
  | "INTERNAL_OPERATOR_SUBMISSION";

export const ALL_SOURCE_KINDS: readonly OpportunitySourceKind[] = Object.freeze([
  "INTERNAL_WORKBENCH_TELEMETRY",
  "INTERNAL_EXPERIENCE_LEDGER",
  "INTERNAL_BENCHMARK_SWEEP",
  "INTERNAL_OPERATOR_SUBMISSION",
]);

export interface SourceProvenance {
  readonly sourceKind: OpportunitySourceKind;
  readonly sourceRef: string;
  readonly observedAt: string;
  readonly evidenceSha256: string;
  readonly substrateClaim: SubstrateClaim;
}

export type HypothesisKind =
  | "STRATEGY_OPTIMIZATION_OPPORTUNITY"
  | "WORKLOAD_FAMILY_DEMAND_SIGNAL"
  | "VERIFICATION_COVERAGE_GAP";

export const ALL_HYPOTHESIS_KINDS: readonly HypothesisKind[] = Object.freeze([
  "STRATEGY_OPTIMIZATION_OPPORTUNITY",
  "WORKLOAD_FAMILY_DEMAND_SIGNAL",
  "VERIFICATION_COVERAGE_GAP",
]);

/** Structured, non-fabricated hypothesis: every field is declared by Agent A and sealed into the record. */
export interface OpportunityHypothesis {
  readonly kind: HypothesisKind;
  readonly statement: string;
  readonly expectedValidation: "BIT_EXACT_INDEPENDENT_ORACLE";
  readonly falsifiableBy: "ORACLE_MISMATCH_OR_EXECUTION_FAULT";
}

export type OpportunityStatus =
  | "DISCOVERED"
  | "QUEUED_FOR_VALIDATION"
  | "VALIDATING"
  | "VALIDATED_PROMOTED"
  | "VALIDATED_REJECTED"
  | "AWAITING_HUMAN_OUTREACH_APPROVAL"
  | "ARCHIVED";

export const ALL_OPPORTUNITY_STATUSES: readonly OpportunityStatus[] = Object.freeze([
  "DISCOVERED",
  "QUEUED_FOR_VALIDATION",
  "VALIDATING",
  "VALIDATED_PROMOTED",
  "VALIDATED_REJECTED",
  "AWAITING_HUMAN_OUTREACH_APPROVAL",
  "ARCHIVED",
]);

export interface StatusTransition {
  readonly from: OpportunityStatus | null;
  readonly to: OpportunityStatus;
  readonly at: string;
  readonly actorId: string;
  readonly reason: string;
}

export type ValidationFaultMode = "NONE" | "CORRUPTED_OUTPUT" | "EXECUTION_FAULT";

export const ALL_VALIDATION_FAULT_MODES: readonly ValidationFaultMode[] = Object.freeze([
  "NONE",
  "CORRUPTED_OUTPUT",
  "EXECUTION_FAULT",
]);

export interface StrategyMeasurementSummary {
  readonly strategyId: string;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly totalWallMs: number;
  readonly outputSha256: string;
  readonly bitExact: boolean;
}

export interface DeliveredOutcomeMeasurement {
  readonly strategyId: string;
  readonly repeats: number;
  readonly deliveredCpuMs: number;
  readonly deliveredWallMs: number;
  readonly verifierCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
}

export type ValidationVerdict = "VERIFIED_BIT_EXACT" | "REJECTED" | "EVIDENCE_ONLY_SIMULATION";

export type ValidationFailureReason =
  | "ORACLE_MISMATCH"
  | "EXECUTION_FAULT"
  | "NO_BIT_EXACT_STRATEGY"
  | "SIMULATION_ONLY_EVIDENCE_ONLY"
  | "UNKNOWN_STRATEGY";

export interface ValidationResultPayload {
  readonly schema: typeof VALIDATION_RESULT_SCHEMA;
  readonly contract: typeof ACQUISITION_INTELLIGENCE_CONTRACT;
  readonly validationId: string;
  readonly opportunityId: string;
  readonly tenantId: string;
  readonly validatedBy: "agent-b-isolated-workbench";
  readonly executionSubstrate: "CPU_LIVE";
  readonly oracle: "m172-independent-reference-oracle";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly faultMode: ValidationFaultMode;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly baselineStrategyId: string | null;
  readonly selectedStrategyId: string | null;
  readonly characterization: readonly StrategyMeasurementSummary[];
  readonly delivered: DeliveredOutcomeMeasurement | null;
  readonly characterizationCpuMs: number;
  readonly totalValidationCpuMs: number;
  readonly verifiedUsefulOutcomes: number;
  readonly outcomesPerSec: number;
  readonly committedChargeMs: number;
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly priorEligible: boolean;
  readonly verdict: ValidationVerdict;
  readonly failureReason: ValidationFailureReason | null;
  readonly failureDetail: string | null;
  readonly validatedAt: string;
}

export interface ValidationResult extends ValidationResultPayload {
  readonly resultSha256: string;
  readonly signature: string;
}

export type WorkspaceDecisionOutcome = "PROMOTED" | "REJECTED" | "RECORDED_EVIDENCE_ONLY";

export interface WorkspaceDecisionPayload {
  readonly schema: typeof WORKSPACE_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly decidedBy: "workspace-a";
  readonly tenantId: string;
  readonly opportunityId: string;
  readonly validationId: string;
  readonly validationResultSha256: string;
  readonly validationVerdict: ValidationVerdict;
  readonly outcome: WorkspaceDecisionOutcome;
  readonly priorUpdated: boolean;
  readonly priorOutcomesPerSecBefore: number;
  readonly priorOutcomesPerSecAfter: number;
  readonly acquisitionGate: AcquisitionGateStatus;
  readonly reason: string;
  readonly decidedAt: string;
}

export interface WorkspaceDecision extends WorkspaceDecisionPayload {
  readonly decisionSha256: string;
}

export interface OpportunityRecordPayload {
  readonly schema: typeof OPPORTUNITY_RECORD_SCHEMA;
  readonly opportunityId: string;
  readonly tenantId: string;
  readonly discoveredByAgentId: string;
  readonly sourceProvenance: SourceProvenance;
  readonly provenanceSha256: string;
  readonly targetFamily: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly hypothesis: OpportunityHypothesis;
  readonly status: OpportunityStatus;
  readonly statusHistory: readonly StatusTransition[];
  readonly priorScoreAtDiscovery: number;
  readonly priorRankAtDiscovery: number;
  readonly evidenceOnly: boolean;
  readonly validationResult: ValidationResult | null;
  readonly workspaceDecision: WorkspaceDecision | null;
  readonly outreachApprovalIds: readonly string[];
  readonly outreachAuthorizations: number;
  readonly externalCommunicationAllowed: false;
  readonly externalCommitmentAllowed: false;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OpportunityRecord extends OpportunityRecordPayload {
  readonly recordSha256: string;
}

// ---------------------------------------------------------------------------
// Learned discovery priors & feedback
// ---------------------------------------------------------------------------

export interface DiscoveryPriorRecordPayload {
  readonly schema: typeof DISCOVERY_PRIOR_SCHEMA;
  readonly tenantId: string;
  readonly familyId: CpuFamilyId;
  readonly outcomesPerSec: number;
  readonly validationPassRate: number;
  readonly sampleCount: number;
  readonly verifiedOutcomeCount: number;
  readonly rejectedValidationCount: number;
  readonly lastUpdatedAt: string;
  readonly priorRank: number;
  readonly updatedFrom: "VERIFIED_AGENT_B_CPU_LIVE_OUTCOMES_ONLY";
}

export interface DiscoveryPriorRecord extends DiscoveryPriorRecordPayload {
  readonly priorSha256: string;
}

export type FeedbackEventKind =
  | "DISCOVERY_RECORDED"
  | "VALIDATION_VERIFIED"
  | "VALIDATION_REJECTED"
  | "PRIOR_UPDATED"
  | "PRIOR_UNCHANGED_REJECTED"
  | "PRIOR_UNCHANGED_EVIDENCE_ONLY"
  | "OUTREACH_BLOCKED"
  | "OUTREACH_AUTHORIZED_NOT_EXECUTED";

export interface AcquisitionFeedbackEventPayload {
  readonly schema: typeof FEEDBACK_EVENT_SCHEMA;
  readonly eventId: string;
  readonly tenantId: string;
  readonly opportunityId: string;
  readonly familyId: CpuFamilyId;
  readonly kind: FeedbackEventKind;
  readonly verifiedUsefulOutcomes: number;
  readonly observedOutcomesPerSec: number;
  readonly priorOutcomesPerSecBefore: number;
  readonly priorOutcomesPerSecAfter: number;
  readonly rankingAfter: readonly CpuFamilyId[];
  readonly recordedAt: string;
}

export interface AcquisitionFeedbackEvent extends AcquisitionFeedbackEventPayload {
  readonly eventSha256: string;
}

// ---------------------------------------------------------------------------
// Human outreach approval
// ---------------------------------------------------------------------------

export type OutreachScope = "EXTERNAL_OUTREACH" | "EXTERNAL_COMMITMENT";

export const ALL_OUTREACH_SCOPES: readonly OutreachScope[] = Object.freeze(["EXTERNAL_OUTREACH", "EXTERNAL_COMMITMENT"]);

export interface HumanOutreachApprovalRecordPayload {
  readonly schema: typeof HUMAN_OUTREACH_APPROVAL_SCHEMA;
  readonly approvalId: string;
  readonly tenantId: string;
  readonly opportunityId: string;
  readonly evidenceSha256: string;
  readonly provenanceSha256: string;
  readonly scope: OutreachScope;
  readonly approvedBy: string;
  readonly reason: string;
  readonly approvedAt: string;
}

export interface HumanOutreachApprovalRecord extends HumanOutreachApprovalRecordPayload {
  readonly signature: string;
}

export type OutreachDecisionOutcome =
  | "BLOCKED_HUMAN_APPROVAL_REQUIRED"
  | "BLOCKED_INVALID_APPROVAL"
  | "BLOCKED_OPPORTUNITY_NOT_PROMOTED"
  | "AUTHORIZED_RECORDED_NOT_EXECUTED";

export interface OutreachDecisionPayload {
  readonly schema: typeof OUTREACH_DECISION_SCHEMA;
  readonly outreachDecisionId: string;
  readonly tenantId: string;
  readonly opportunityId: string;
  readonly scope: OutreachScope;
  readonly approvalId: string | null;
  readonly outcome: OutreachDecisionOutcome;
  readonly code: "HUMAN_APPROVAL_REQUIRED" | "INVALID_APPROVAL" | "OPPORTUNITY_NOT_PROMOTED" | "AUTHORIZED";
  readonly authorized: boolean;
  readonly executed: false;
  readonly outboundNetworkCalls: 0;
  readonly externalCommunicationAllowed: false;
  readonly externalCommitmentAllowed: false;
  readonly acquisitionGate: AcquisitionGateStatus;
  readonly reason: string;
  readonly decidedAt: string;
}

export interface OutreachDecision extends OutreachDecisionPayload {
  readonly decisionSha256: string;
}

// ---------------------------------------------------------------------------
// Idempotency, audit, store, evidence
// ---------------------------------------------------------------------------

export interface AcquisitionIdempotencyRecord {
  readonly tenantId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestSha256: string;
  readonly subjectId: string;
  readonly responseStatus: number;
}

export type AcquisitionAuditEventKind =
  | "DISCOVERY_REGISTERED"
  | "DISCOVERY_REJECTED"
  | "QUEUED_FOR_VALIDATION"
  | "VALIDATION_STARTED"
  | "VALIDATION_VERIFIED"
  | "VALIDATION_REJECTED"
  | "WORKSPACE_DECIDED"
  | "PRIOR_UPDATED"
  | "OUTREACH_APPROVAL_RECORDED"
  | "OUTREACH_APPROVAL_REJECTED"
  | "OUTREACH_BLOCKED"
  | "OUTREACH_AUTHORIZED_NOT_EXECUTED"
  | "ARCHIVED";

export interface AcquisitionAuditEntryPayload {
  readonly schema: typeof ACQUISITION_AUDIT_SCHEMA;
  readonly seq: number;
  readonly tenantId: string;
  readonly opportunityId: string;
  readonly eventKind: AcquisitionAuditEventKind;
  readonly fromStatus: OpportunityStatus | null;
  readonly toStatus: OpportunityStatus | null;
  readonly actorId: string;
  readonly reason: string;
  readonly subjectSha256: string | null;
  readonly costCpuMs: number;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface AcquisitionAuditEntry extends AcquisitionAuditEntryPayload {
  readonly entrySha256: string;
}

export interface AcquisitionStoreFilePayload {
  readonly schema: typeof ACQUISITION_STORE_SCHEMA;
  readonly contract: typeof ACQUISITION_INTELLIGENCE_CONTRACT;
  readonly epoch: number;
  readonly opportunities: readonly OpportunityRecord[];
  readonly priors: readonly DiscoveryPriorRecord[];
  readonly feedbackEvents: readonly AcquisitionFeedbackEvent[];
  readonly approvals: readonly HumanOutreachApprovalRecord[];
  readonly outreachDecisions: readonly OutreachDecision[];
  readonly idempotency: readonly AcquisitionIdempotencyRecord[];
  readonly auditEntries: readonly AcquisitionAuditEntry[];
  readonly auditHeadSha256: string;
  readonly acquisitionGate: AcquisitionGateStatus;
  readonly updatedAt: string;
}

export interface AcquisitionStoreFile extends AcquisitionStoreFilePayload {
  readonly storeSha256: string;
}

export type OpportunityStatusCounts = Readonly<Record<OpportunityStatus, number>>;

export interface FamilyAcquisitionSummary {
  readonly familyId: CpuFamilyId;
  readonly verifiedUsefulOutcomes: number;
  readonly deliveredComputeCostCpuMs: number;
  readonly outcomesPerSec: number;
}

export interface AcquisitionEvidenceBundlePayload {
  readonly schema: typeof ACQUISITION_EVIDENCE_SCHEMA;
  readonly contract: typeof ACQUISITION_INTELLIGENCE_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly externalInteractionPolicy: typeof EXTERNAL_INTERACTION_POLICY;
  readonly acquisitionGate: AcquisitionGateStatus;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly epoch: number;
  readonly storeSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly integrityVerified: boolean;
  readonly opportunityCount: number;
  readonly countsByStatus: OpportunityStatusCounts;
  readonly verifiedUsefulOutcomes: number;
  readonly deliveredComputeCostCpuMs: number;
  readonly reconciledOutcomesPerSec: number;
  readonly perFamily: readonly FamilyAcquisitionSummary[];
  readonly unverifiedAdmissions: 0;
  readonly badCharges: 0;
  readonly externalCommunicationsExecuted: 0;
  readonly externalCommitmentsExecuted: 0;
  readonly opportunities: readonly OpportunityRecord[];
  readonly priors: readonly DiscoveryPriorRecord[];
  readonly feedbackEvents: readonly AcquisitionFeedbackEvent[];
  readonly honestScopeLimits: readonly string[];
}

export interface AcquisitionEvidenceBundle extends AcquisitionEvidenceBundlePayload {
  readonly bundleSha256: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type AcquisitionErrorCode =
  | "INVALID_DISCOVERY"
  | "PROVENANCE_DIGEST_MISMATCH"
  | "UNSUPPORTED_SUBSTRATE"
  | "UNSUPPORTED_FAMILY"
  | "TENANT_MISMATCH"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "IDEMPOTENCY_CONFLICT"
  | "OPPORTUNITY_EXISTS"
  | "OPPORTUNITY_NOT_FOUND"
  | "INVALID_STATE"
  | "HUMAN_APPROVAL_REQUIRED"
  | "INVALID_APPROVAL"
  | "PERSISTENCE_COMMITTED_TAMPER"
  | "SIGNING_NOT_CONFIGURED";

export const ACQUISITION_ERROR_HTTP_STATUS: Readonly<Record<AcquisitionErrorCode, number>> = Object.freeze({
  INVALID_DISCOVERY: 422,
  PROVENANCE_DIGEST_MISMATCH: 422,
  UNSUPPORTED_SUBSTRATE: 422,
  UNSUPPORTED_FAMILY: 422,
  TENANT_MISMATCH: 403,
  IDEMPOTENCY_KEY_REQUIRED: 422,
  IDEMPOTENCY_CONFLICT: 409,
  OPPORTUNITY_EXISTS: 409,
  OPPORTUNITY_NOT_FOUND: 404,
  INVALID_STATE: 409,
  HUMAN_APPROVAL_REQUIRED: 403,
  INVALID_APPROVAL: 403,
  PERSISTENCE_COMMITTED_TAMPER: 503,
  SIGNING_NOT_CONFIGURED: 503,
});

export class AcquisitionError extends Error {
  readonly code: AcquisitionErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: AcquisitionErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "AcquisitionError";
    this.code = code;
    this.httpStatus = ACQUISITION_ERROR_HTTP_STATUS[code];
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

export function isSourceKind(value: unknown): value is OpportunitySourceKind {
  return typeof value === "string" && (ALL_SOURCE_KINDS as readonly string[]).includes(value);
}

export function isHypothesisKind(value: unknown): value is HypothesisKind {
  return typeof value === "string" && (ALL_HYPOTHESIS_KINDS as readonly string[]).includes(value);
}

export function isFaultMode(value: unknown): value is ValidationFaultMode {
  return typeof value === "string" && (ALL_VALIDATION_FAULT_MODES as readonly string[]).includes(value);
}

export function isOutreachScope(value: unknown): value is OutreachScope {
  return typeof value === "string" && (ALL_OUTREACH_SCOPES as readonly string[]).includes(value);
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/** Cryptographic provenance digest binding the declared source observation. */
export function computeProvenanceDigest(p: SourceProvenance): string {
  return hashOf({
    contract: ACQUISITION_INTELLIGENCE_CONTRACT,
    sourceKind: p.sourceKind,
    sourceRef: p.sourceRef,
    observedAt: p.observedAt,
    evidenceSha256: p.evidenceSha256,
    substrateClaim: p.substrateClaim,
  });
}

export function outcomesPerSecond(outcomes: number, costCpuMs: number): number {
  if (outcomes <= 0 || costCpuMs <= 0) return 0;
  return round6((outcomes * 1000) / costCpuMs);
}

function seal<T extends object, K extends string>(payload: T, key: K): T & Record<K, string> {
  return deepFreeze({ ...payload, [key]: hashOf(payload) }) as T & Record<K, string>;
}

export function sealOpportunity(payload: OpportunityRecordPayload): OpportunityRecord {
  return seal(payload, "recordSha256");
}

export function verifyOpportunitySeal(record: OpportunityRecord): boolean {
  const { recordSha256, ...payload } = record;
  return hashOf(payload) === recordSha256;
}

export function sealValidationResult(secret: string, payload: ValidationResultPayload): ValidationResult {
  const resultSha256 = hashOf(payload);
  return deepFreeze({
    ...payload,
    resultSha256,
    signature: hmacSha256Hex(secret, VALIDATION_RESULT_SCHEMA + "." + resultSha256),
  });
}

export function verifyValidationResultSeal(secret: string, result: ValidationResult): boolean {
  const { resultSha256, signature, ...payload } = result;
  if (hashOf(payload) !== resultSha256) return false;
  return timingSafeEqualHex(hmacSha256Hex(secret, VALIDATION_RESULT_SCHEMA + "." + resultSha256), signature);
}

export function sealWorkspaceDecision(payload: WorkspaceDecisionPayload): WorkspaceDecision {
  return seal(payload, "decisionSha256");
}

export function verifyWorkspaceDecisionSeal(d: WorkspaceDecision): boolean {
  const { decisionSha256, ...payload } = d;
  return hashOf(payload) === decisionSha256;
}

export function sealPrior(payload: DiscoveryPriorRecordPayload): DiscoveryPriorRecord {
  return seal(payload, "priorSha256");
}

export function verifyPriorSeal(p: DiscoveryPriorRecord): boolean {
  const { priorSha256, ...payload } = p;
  return hashOf(payload) === priorSha256;
}

export function sealFeedbackEvent(payload: AcquisitionFeedbackEventPayload): AcquisitionFeedbackEvent {
  return seal(payload, "eventSha256");
}

export function verifyFeedbackEventSeal(e: AcquisitionFeedbackEvent): boolean {
  const { eventSha256, ...payload } = e;
  return hashOf(payload) === eventSha256;
}

export function signOutreachApproval(
  secret: string,
  payload: HumanOutreachApprovalRecordPayload
): HumanOutreachApprovalRecord {
  return deepFreeze({
    ...payload,
    signature: hmacSha256Hex(secret, HUMAN_OUTREACH_APPROVAL_SCHEMA + "." + hashOf(payload)),
  });
}

export function verifyOutreachApprovalSeal(secret: string, approval: HumanOutreachApprovalRecord): boolean {
  const { signature, ...payload } = approval;
  return timingSafeEqualHex(hmacSha256Hex(secret, HUMAN_OUTREACH_APPROVAL_SCHEMA + "." + hashOf(payload)), signature);
}

export function sealOutreachDecision(payload: OutreachDecisionPayload): OutreachDecision {
  return seal(payload, "decisionSha256");
}

export function verifyOutreachDecisionSeal(d: OutreachDecision): boolean {
  const { decisionSha256, ...payload } = d;
  return hashOf(payload) === decisionSha256;
}

export function sealAuditEntry(payload: AcquisitionAuditEntryPayload): AcquisitionAuditEntry {
  return deepFreeze({ ...payload, entrySha256: hashOf(payload) });
}

export function verifyAcquisitionAuditChain(entries: readonly AcquisitionAuditEntry[]): {
  readonly ok: boolean;
  readonly reason: string;
  readonly headSha256: string;
} {
  let prev = ACQUISITION_AUDIT_GENESIS;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.schema !== ACQUISITION_AUDIT_SCHEMA) return { ok: false, reason: "AUDIT_SCHEMA_MISMATCH_AT_" + String(i), headSha256: prev };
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

export function sealStoreFile(payload: AcquisitionStoreFilePayload): AcquisitionStoreFile {
  return { ...payload, storeSha256: hashOf(payload) };
}

export function verifyStoreFileSeal(file: AcquisitionStoreFile): boolean {
  const { storeSha256, ...payload } = file;
  return hashOf(payload) === storeSha256;
}

export function emptyStatusCounts(): Record<OpportunityStatus, number> {
  return {
    DISCOVERED: 0,
    QUEUED_FOR_VALIDATION: 0,
    VALIDATING: 0,
    VALIDATED_PROMOTED: 0,
    VALIDATED_REJECTED: 0,
    AWAITING_HUMAN_OUTREACH_APPROVAL: 0,
    ARCHIVED: 0,
  };
}
