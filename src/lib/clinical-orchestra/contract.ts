/**
 * M219 - Grok-Bot Orchestra for Global Clinical Error Reduction
 * (Know -> Know How -> Show -> Do) Contract
 * Contract: aethel.clinical-orchestra/1
 *
 * Isolated vertical CLINICAL_ERROR_REDUCTION (Medicare / Care-Safety Vertical).
 * Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first
 * vertical; this orchestra never touches the front page and never claims
 * clinical deployment or medical advice.
 *
 * Four specialized Grok-bot orchestra roles run in deterministic sequence:
 *   KNOW (know_sentinel) -> KNOW_HOW (know_how_protocol) -> SHOW (show_evidence)
 *   -> DO (do_action_gate, fail-closed clinician-gated checklist + signed
 *   marketplace Evidence Pack).
 *
 * Each role is bound to a portable Grok/Hy4 namer ("grok_fast" | "hy4_deep" |
 * "grok_bot", default "grok_bot") using the same portable model reference
 * profile as the stack default. SHOW anchors to the read-only M213 Hugging Face
 * archive root (shiyan-dap/founder-z).
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound,
 * Hugging Face write, or clinical-order mutations.
 */
import type { Namer } from "../closed-loop";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
} from "../recursive-self-global-proof/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
};
export type { Namer };

export const CLINICAL_ORCHESTRA_CONTRACT = "aethel.clinical-orchestra/1" as const;
export const CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA = "aethel.clinical-orchestra.certificate/1" as const;
export const CLINICAL_ORCHESTRA_STAGE_SCHEMA = "aethel.clinical-orchestra.stage/1" as const;
export const MARKETPLACE_EVIDENCE_PACK_SCHEMA = "aethel.clinical-orchestra.marketplace-evidence-pack/1" as const;
export const CLINICAL_ORCHESTRA_ANT_SCHEMA = "aethel.clinical-orchestra.ant-projection/1" as const;
export const CLINICAL_ORCHESTRA_GOVERNANCE_SCHEMA = "aethel.clinical-orchestra.governance-audit/1" as const;

/** Isolated vertical served by this orchestra. */
export const CLINICAL_ORCHESTRA_VERTICAL = "CLINICAL_ERROR_REDUCTION" as const;
/** Front-page commercial first vertical (never changed by this orchestra). */
export const FRONT_PAGE_COMMERCIAL_VERTICAL = "COMPUTE_SILICON" as const;

export const CLINICAL_ORCHESTRA_VERTICAL_LABEL =
  "Global Clinical Error Reduction (Medicare / Care-Safety Vertical - Know -> Know How -> Show -> Do)" as const;

export const CLINICAL_DEPLOYMENT_STATUS = "DECISION_SUPPORT_EVIDENCE_PACK_ONLY" as const;

export const CLINICAL_SAFETY_DISCLAIMER =
  "Decision-support evidence only. Not medical advice, not a clinical deployment, and not an automated clinical order. A qualified human clinician must review and sign off before a care action." as const;

export const ORCHESTRA_GENESIS_DIGEST = "0".repeat(64);

export const DEFAULT_PORTABLE_NAMER = "grok_bot" as const;

export type PortableModelNamer = Extract<Namer, "grok_fast" | "hy4_deep" | "grok_bot">;

export const PORTABLE_MODEL_FAMILY: readonly PortableModelNamer[] = Object.freeze([
  "grok_fast",
  "hy4_deep",
  "grok_bot",
] as const);

export const PORTABLE_NAMER_CONVENTION =
  "Grok / Hy4 / Grok Bot are drop-in namers of y inside A" as const;

/** Shared portable model reference profile schema (identical namer contract across the stack). */
export const PORTABLE_MODEL_PROFILE_SCHEMA = "aethel.portable-grok-hy4-ant.model-profile/1" as const;

export const ANT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT =
  "The orchestra prepares evidence and a clinician-gated checklist; it never overrides human clinician sign-off, never auto-executes clinical orders, and never overrides fail-closed acceptance gates" as const;

export type OrchestraStageId = "KNOW" | "KNOW_HOW" | "SHOW" | "DO";

export const ORCHESTRA_STAGE_ORDER: readonly OrchestraStageId[] = Object.freeze([
  "KNOW",
  "KNOW_HOW",
  "SHOW",
  "DO",
] as const);

export type OrchestraBotId =
  | "know_sentinel"
  | "know_how_protocol"
  | "show_evidence"
  | "do_action_gate";

export const ORCHESTRA_BOT_BY_STAGE: Readonly<Record<OrchestraStageId, OrchestraBotId>> = Object.freeze({
  KNOW: "know_sentinel",
  KNOW_HOW: "know_how_protocol",
  SHOW: "show_evidence",
  DO: "do_action_gate",
});

export interface ClinicalSafetyBoundary {
  readonly nonMedicalAdvice: true;
  readonly clinicalDeploymentStatus: typeof CLINICAL_DEPLOYMENT_STATUS;
  readonly humanClinicianSignOffRequired: true;
  readonly autoClinicalOrderExecution: false;
  readonly disclaimer: typeof CLINICAL_SAFETY_DISCLAIMER;
}

export const CLINICAL_SAFETY_BOUNDARY: ClinicalSafetyBoundary = Object.freeze({
  nonMedicalAdvice: true,
  clinicalDeploymentStatus: CLINICAL_DEPLOYMENT_STATUS,
  humanClinicianSignOffRequired: true,
  autoClinicalOrderExecution: false,
  disclaimer: CLINICAL_SAFETY_DISCLAIMER,
});

export interface PortableModelProfileSealFields {
  readonly schema: typeof PORTABLE_MODEL_PROFILE_SCHEMA;
  readonly defaultNamer: typeof DEFAULT_PORTABLE_NAMER;
  readonly portableFamily: readonly PortableModelNamer[];
  readonly convention: typeof PORTABLE_NAMER_CONVENTION;
  readonly providerVendorLockIn: false;
  readonly zeroExternalSecretRequiredForManifest: true;
  readonly namerRole: "NAMES_Y_INSIDE_CONTROL_A_ONLY";
  readonly verificationGateDependsOnNamer: false;
  readonly fallbackSemantics: {
    readonly omittedNamer: "DEFAULT_TO_GROK_BOT";
    readonly unsupportedNamer: "REJECT_400_INVALID_NAMER";
    readonly adapterUnavailable: "ANY_COMPATIBLE_MODEL_ADAPTER_MAY_DROP_IN_WITHOUT_ALTERING_VERIFICATION_GATE";
    readonly modelOutputAuthority: "ADVISORY_NAMING_ONLY_M172_ORACLE_AND_ACCEPTANCE_GATES_DECIDE";
  };
}

export interface PortableModelProfile extends PortableModelProfileSealFields {
  readonly portableModelRefDigest: string;
}

export interface PortableModelSelection {
  readonly requestedNamer: string | null;
  readonly selectedNamer: PortableModelNamer;
  readonly selectionSource: "REQUESTED_PORTABLE_NAMER" | "DEFAULT_PORTABLE_NAMER";
  readonly dropInCompatible: true;
}

export function portableModelProfileSealFields(
  p: PortableModelProfileSealFields
): PortableModelProfileSealFields {
  return {
    schema: p.schema,
    defaultNamer: p.defaultNamer,
    portableFamily: p.portableFamily,
    convention: p.convention,
    providerVendorLockIn: p.providerVendorLockIn,
    zeroExternalSecretRequiredForManifest: p.zeroExternalSecretRequiredForManifest,
    namerRole: p.namerRole,
    verificationGateDependsOnNamer: p.verificationGateDependsOnNamer,
    fallbackSemantics: p.fallbackSemantics,
  };
}

export function buildPortableModelProfile(): PortableModelProfile {
  const seal: PortableModelProfileSealFields = {
    schema: PORTABLE_MODEL_PROFILE_SCHEMA,
    defaultNamer: DEFAULT_PORTABLE_NAMER,
    portableFamily: PORTABLE_MODEL_FAMILY,
    convention: PORTABLE_NAMER_CONVENTION,
    providerVendorLockIn: false,
    zeroExternalSecretRequiredForManifest: true,
    namerRole: "NAMES_Y_INSIDE_CONTROL_A_ONLY",
    verificationGateDependsOnNamer: false,
    fallbackSemantics: {
      omittedNamer: "DEFAULT_TO_GROK_BOT",
      unsupportedNamer: "REJECT_400_INVALID_NAMER",
      adapterUnavailable:
        "ANY_COMPATIBLE_MODEL_ADAPTER_MAY_DROP_IN_WITHOUT_ALTERING_VERIFICATION_GATE",
      modelOutputAuthority: "ADVISORY_NAMING_ONLY_M172_ORACLE_AND_ACCEPTANCE_GATES_DECIDE",
    },
  };
  return deepFreeze({
    ...seal,
    portableModelRefDigest: digestOf(portableModelProfileSealFields(seal)),
  });
}

export function isPortableModelNamer(value: string): value is PortableModelNamer {
  return (PORTABLE_MODEL_FAMILY as readonly string[]).includes(value);
}

/** Structured, de-identified case-safety input. Only opaque references and codes are accepted. */
export interface CaseSafetyCriterion {
  readonly criterionId: string;
  readonly category: string;
  readonly satisfied: boolean;
}

export interface ClinicalErrorTaxonomyEntry {
  readonly code: string;
  readonly label: string;
  readonly severity: "LOW" | "MODERATE" | "HIGH";
}

export interface ReferenceGuidelineRef {
  readonly guidelineId: string;
  readonly source: string;
  readonly version: string;
}

export interface CaseSafetyInput {
  readonly caseRef: string;
  readonly criteria: readonly CaseSafetyCriterion[];
  readonly taxonomy: readonly ClinicalErrorTaxonomyEntry[];
  readonly guidelines: readonly ReferenceGuidelineRef[];
}

export const DEFAULT_CASE_SAFETY_INPUT: CaseSafetyInput = Object.freeze({
  caseRef: "case-ref-synthetic-0001",
  criteria: Object.freeze([
    { criterionId: "crit-handoff-documented", category: "CARE_TRANSITION", satisfied: true },
    { criterionId: "crit-followup-scheduled", category: "FOLLOW_UP", satisfied: false },
    { criterionId: "crit-medication-reconciled", category: "MEDICATION_SAFETY", satisfied: true },
    { criterionId: "crit-results-reviewed", category: "TEST_RESULT_FOLLOW_UP", satisfied: false },
  ]),
  taxonomy: Object.freeze([
    { code: "CER-01", label: "Missed follow-up on pending results", severity: "HIGH" as const },
    { code: "CER-02", label: "Incomplete care-transition handoff", severity: "MODERATE" as const },
    { code: "CER-03", label: "Premature closure of differential verification", severity: "HIGH" as const },
  ]),
  guidelines: Object.freeze([
    { guidelineId: "guide-care-transition", source: "synthetic-reference", version: "1.0" },
    { guidelineId: "guide-result-follow-up", source: "synthetic-reference", version: "1.0" },
  ]),
});

export interface UncertaintyFlag {
  readonly flagId: string;
  readonly criterionId: string;
  readonly reason: "CRITERION_NOT_SATISFIED" | "NO_GUIDELINE_REFERENCE";
}

export interface ProtocolStep {
  readonly stepId: string;
  readonly kind: "DIFFERENTIAL_VERIFICATION" | "ESCALATION_CHECKLIST" | "COUNTERFACTUAL_SAFETY_CHECK";
  readonly description: string;
  readonly linkedFlagId: string | null;
  readonly requiresHumanClinician: true;
}

export interface EvidenceTraceRow {
  readonly rowIndex: number;
  readonly stepId: string;
  readonly kind: ProtocolStep["kind"];
  readonly inputDigest: string;
  readonly rowDigest: string;
}

export interface ActionChecklistItem {
  readonly itemId: string;
  readonly description: string;
  readonly status: "PENDING_HUMAN_CLINICIAN_SIGN_OFF";
  readonly autoExecutable: false;
}

export interface OrchestraStageSealFields {
  readonly schema: typeof CLINICAL_ORCHESTRA_STAGE_SCHEMA;
  readonly stageIndex: number;
  readonly stageId: OrchestraStageId;
  readonly botId: OrchestraBotId;
  readonly namer: PortableModelNamer;
  readonly portableModelRefDigest: string;
  readonly prevStageDigest: string;
  readonly inputDigest: string;
  readonly output: OrchestraStageOutput;
  readonly safetyBoundary: ClinicalSafetyBoundary;
}

export type OrchestraStageOutput =
  | {
      readonly kind: "KNOW";
      readonly caseRef: string;
      readonly criteriaCount: number;
      readonly satisfiedCriteriaCount: number;
      readonly taxonomyCodes: readonly string[];
      readonly guidelineIds: readonly string[];
      readonly uncertaintyFlags: readonly UncertaintyFlag[];
    }
  | {
      readonly kind: "KNOW_HOW";
      readonly protocolSteps: readonly ProtocolStep[];
      readonly escalationRequired: boolean;
    }
  | {
      readonly kind: "SHOW";
      readonly evidenceTrace: readonly EvidenceTraceRow[];
      readonly auditProvenance: {
        readonly datasetRepo: typeof HF_DATASET_REPO;
        readonly archiveRootDigest: string;
        readonly archiveReadOnly: true;
        readonly hfAnchorContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
        readonly knowDigest: string;
        readonly knowHowDigest: string;
      };
      readonly peerReviewable: true;
      readonly reproducible: true;
    }
  | {
      readonly kind: "DO";
      readonly actionChecklist: readonly ActionChecklistItem[];
      readonly gateNonOverrideInvariant: true;
      readonly humanClinicianSignOffRequired: true;
      readonly autoClinicalOrderExecution: false;
      readonly marketplaceEvidencePackDigest: string;
    };

export interface OrchestraStage extends OrchestraStageSealFields {
  readonly stageDigest: string;
}

export interface MarketplaceEvidencePackSealFields {
  readonly schema: typeof MARKETPLACE_EVIDENCE_PACK_SCHEMA;
  readonly packId: string;
  readonly tenantId: string;
  readonly vertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly caseRef: string;
  readonly stageDigests: readonly string[];
  readonly stageChainDigest: string;
  readonly archiveRootDigest: string;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly portableModelRefDigest: string;
  readonly selectedNamer: PortableModelNamer;
  readonly marketplaceReady: true;
  readonly displayOnly: true;
  readonly peerVisible: true;
  readonly safetyBoundary: ClinicalSafetyBoundary;
}

export interface MarketplaceEvidencePack extends MarketplaceEvidencePackSealFields {
  readonly packDigest: string;
  readonly packSignature: string;
}

export interface GovernanceAuditMetadata {
  readonly schema: typeof CLINICAL_ORCHESTRA_GOVERNANCE_SCHEMA;
  readonly governanceContract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly governanceEventId: string;
  readonly policyCheckPassed: true;
  readonly tenantId: string;
  readonly failClosedGateEnforced: true;
  readonly zeroPhiStored: true;
  readonly horizontal: true;
}

export type OrchestraAntActorId =
  | "know_sentinel"
  | "know_how_protocol"
  | "show_evidence"
  | "do_action_gate"
  | "WORKBENCH_B"
  | "MARKETPLACE_REGISTRY_K";

export interface OrchestraAntActor {
  readonly actorId: OrchestraAntActorId;
  readonly label: string;
  readonly bindingDigest: string;
}

export interface OrchestraAntEdge {
  readonly edgeId: string;
  readonly from: OrchestraAntActorId;
  readonly to: OrchestraAntActorId;
  readonly kind:
    | "HANDS_OFF_STAGE_DIGEST"
    | "EXECUTES_ORCHESTRA_STAGE"
    | "RETURNS_STAGE_EVIDENCE"
    | "PUBLISHES_EVIDENCE_PACK"
    | "REGISTERS_PEER_VISIBLE_PACK";
  readonly verified: boolean;
  readonly evidenceDigest: string;
}

export interface OrchestraAntProjectionSealFields {
  readonly schema: typeof CLINICAL_ORCHESTRA_ANT_SCHEMA;
  readonly actors: readonly OrchestraAntActor[];
  readonly edges: readonly OrchestraAntEdge[];
  readonly actorCount: number;
  readonly verifiedEdgeCount: number;
  readonly networkDensity: number;
  readonly gateNonOverrideInvariant: true;
  readonly gateNonOverrideStatement: typeof ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT;
  readonly antInvariant: typeof ANT_GATE_NON_OVERRIDE_INVARIANT;
  readonly portableModelRefDigest: string;
}

export interface OrchestraAntProjection extends OrchestraAntProjectionSealFields {
  readonly antProjectionDigest: string;
}

export interface ClinicalOrchestraLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly lineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202StorageVerticalId: typeof FRONT_DOOR_VERTICAL;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
}

export interface ClinicalOrchestraVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly physicalBoardStatus: "needs real board";
  readonly annexDigest: string;
}

export interface ClinicalOrchestraCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly clinicalOrderExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface ClinicalOrchestraCertificatePayload {
  readonly schema: typeof CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA;
  readonly contract: typeof CLINICAL_ORCHESTRA_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly vertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly caseSafetyInputDigest: string;
  readonly portableModelProfile: PortableModelProfile;
  readonly portableModelSelection: PortableModelSelection;
  readonly stages: readonly OrchestraStage[];
  readonly stageChainDigest: string;
  readonly marketplaceEvidencePack: MarketplaceEvidencePack;
  readonly governanceAudit: GovernanceAuditMetadata;
  readonly endogenousAntProjection: OrchestraAntProjection;
  readonly lineage: ClinicalOrchestraLineage;
  readonly virtualSiliconAnnex: ClinicalOrchestraVirtualSiliconAnnex | null;
  readonly safetyBoundary: ClinicalSafetyBoundary;
  readonly commercialSafety: ClinicalOrchestraCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface ClinicalOrchestraCertificate {
  readonly payload: ClinicalOrchestraCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface ClinicalOrchestraVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly stageChainMatch: boolean;
  readonly evidencePackMatch: boolean;
  readonly portableModelRefMatch: boolean;
  readonly antProjectionMatch: boolean;
  readonly lineageMatch: boolean;
  readonly gateNonOverrideValid: boolean;
  readonly safetyBoundaryValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly verticalSeparationValid: boolean;
  readonly errors: readonly string[];
}

export const CLINICAL_ORCHESTRA_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first vertical; the Clinical Error Reduction orchestra is an isolated vertical.",
  "Decision-support evidence only; not medical advice; not a clinical deployment; human clinician sign-off is required and no clinical order is auto-executed.",
  "Only structured, de-identified opaque case references and codes are accepted; zero PHI is stored.",
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function stageSealFields(s: OrchestraStageSealFields): OrchestraStageSealFields {
  return {
    schema: s.schema,
    stageIndex: s.stageIndex,
    stageId: s.stageId,
    botId: s.botId,
    namer: s.namer,
    portableModelRefDigest: s.portableModelRefDigest,
    prevStageDigest: s.prevStageDigest,
    inputDigest: s.inputDigest,
    output: s.output,
    safetyBoundary: s.safetyBoundary,
  };
}

export function evidencePackSealFields(
  p: MarketplaceEvidencePackSealFields
): MarketplaceEvidencePackSealFields {
  return {
    schema: p.schema,
    packId: p.packId,
    tenantId: p.tenantId,
    vertical: p.vertical,
    caseRef: p.caseRef,
    stageDigests: p.stageDigests,
    stageChainDigest: p.stageChainDigest,
    archiveRootDigest: p.archiveRootDigest,
    datasetRepo: p.datasetRepo,
    portableModelRefDigest: p.portableModelRefDigest,
    selectedNamer: p.selectedNamer,
    marketplaceReady: p.marketplaceReady,
    displayOnly: p.displayOnly,
    peerVisible: p.peerVisible,
    safetyBoundary: p.safetyBoundary,
  };
}

export function antProjectionSealFields(
  a: OrchestraAntProjectionSealFields
): OrchestraAntProjectionSealFields {
  return {
    schema: a.schema,
    actors: a.actors,
    edges: a.edges,
    actorCount: a.actorCount,
    verifiedEdgeCount: a.verifiedEdgeCount,
    networkDensity: a.networkDensity,
    gateNonOverrideInvariant: a.gateNonOverrideInvariant,
    gateNonOverrideStatement: a.gateNonOverrideStatement,
    antInvariant: a.antInvariant,
    portableModelRefDigest: a.portableModelRefDigest,
  };
}

export function stageChainDigestOf(stageDigests: readonly string[]): string {
  return digestOf({ stageOrder: ORCHESTRA_STAGE_ORDER, stageDigests });
}

export function lineageDigestOf(fields: {
  readonly runSeq: number;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly stageChainDigest: string;
  readonly evidencePackDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
}): string {
  return digestOf({
    runSeq: fields.runSeq,
    prevLineageDigest: fields.prevLineageDigest,
    prevRunCertificateDigest: fields.prevRunCertificateDigest,
    stageChainDigest: fields.stageChainDigest,
    evidencePackDigest: fields.evidencePackDigest,
    portableModelRefDigest: fields.portableModelRefDigest,
    archiveRootDigest: fields.archiveRootDigest,
  });
}
