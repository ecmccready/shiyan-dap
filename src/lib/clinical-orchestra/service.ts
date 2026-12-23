/**
 * M219 - Grok-Bot Orchestra for Global Clinical Error Reduction
 * (Know -> Know How -> Show -> Do) Service
 * Contract: aethel.clinical-orchestra/1
 *
 * Stages:
 *   1. CLINICAL_ERROR_REDUCTION vertical admission, portable namer validation,
 *      PHI guard on structured case-safety input
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior
 *      M219 orchestra lineage hydration across cold restarts
 *   3. KNOW (know_sentinel): case-safety criteria, clinical-error taxonomy,
 *      reference guidelines -> knowDigest + uncertainty flags
 *   4. KNOW_HOW (know_how_protocol): differential verification protocols,
 *      escalation checklists, counterfactual safety checks -> knowHowDigest
 *   5. SHOW (show_evidence): reproducible evidence trace, audit provenance and
 *      M213 shiyan-dap/founder-z topological anchor -> showDigest
 *   6. DO (do_action_gate): fail-closed clinician-gated checklist and signed
 *      marketplace-ready Evidence Pack -> doDigest
 *   7. Horizontal Telemetry/Governance audit metadata + endogenous ANT projection
 *   8. Seal HMAC-SHA256 ClinicalOrchestraCertificate and persist lineage in M202 SQL
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  FEEDBACK_LEDGER_GENESIS_DIGEST,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import { buildDeterministicArchiveSnapshot } from "../hf-topological-anchor/service";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_ANT_SCHEMA,
  CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_GOVERNANCE_SCHEMA,
  CLINICAL_ORCHESTRA_STAGE_SCHEMA,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_SAFETY_BOUNDARY,
  CORE_VALUE_METRIC,
  DEFAULT_CASE_SAFETY_INPUT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  ORCHESTRA_BOT_BY_STAGE,
  ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT,
  ORCHESTRA_GENESIS_DIGEST,
  ORCHESTRA_STAGE_ORDER,
  antProjectionSealFields,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  evidencePackSealFields,
  hmacSha256Hex,
  isPortableModelNamer,
  lineageDigestOf,
  portableModelProfileSealFields,
  stageChainDigestOf,
  stageSealFields,
  timingSafeHexEqual,
  type ActionChecklistItem,
  type CaseSafetyInput,
  type ClinicalOrchestraCertificate,
  type ClinicalOrchestraCertificatePayload,
  type ClinicalOrchestraLineage,
  type ClinicalOrchestraVerificationResult,
  type ClinicalOrchestraVirtualSiliconAnnex,
  type EvidenceTraceRow,
  type GovernanceAuditMetadata,
  type MarketplaceEvidencePack,
  type OrchestraAntActor,
  type OrchestraAntEdge,
  type OrchestraAntProjection,
  type OrchestraStage,
  type OrchestraStageOutput,
  type OrchestraStageSealFields,
  type PortableModelNamer,
  type PortableModelSelection,
  type ProtocolStep,
  type UncertaintyFlag,
} from "./contract";

export type ClinicalOrchestraErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "PHI_GUARD_VIOLATION"
  | "SIGNING_SECRET_REQUIRED";

export class ClinicalOrchestraError extends Error {
  readonly code: ClinicalOrchestraErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: ClinicalOrchestraErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ClinicalOrchestraError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunClinicalOrchestraInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly namer?: string;
  readonly caseSafety?: unknown;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunClinicalOrchestraOutput {
  readonly certificate: ClinicalOrchestraCertificate;
  readonly markdown: string;
}

export const CLINICAL_ORCHESTRA_LINEAGE_MARKER = "M219_CLINICAL_ORCHESTRA:" as const;

interface PersistedOrchestraRunEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly lineageDigest: string;
  readonly prevLineageDigest: string;
  readonly stageChainDigest: string;
  readonly evidencePackDigest: string;
  readonly portableModelRefDigest: string;
  readonly instanceId: string;
}

const ARCHIVE_SNAPSHOT = buildDeterministicArchiveSnapshot({
  requested: false,
  attempted: false,
  datasetApiOk: false,
  treeApiOk: false,
  latestZOk: false,
  observedDatasetSha: null,
  fallbackReason: null,
  readOnlyGetRequestsOnly: true,
  timeoutMs: 0,
});

export const CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST: string = ARCHIVE_SNAPSHOT.archiveRootDigest;

/** Field names that indicate raw personal or health identifiers; rejected fail-closed. */
const PHI_MARKER_KEYS: readonly string[] = Object.freeze([
  "phi",
  "pii",
  "name",
  "fullname",
  "firstname",
  "lastname",
  "dob",
  "dateofbirth",
  "birthdate",
  "ssn",
  "mrn",
  "medicalrecordnumber",
  "email",
  "phone",
  "address",
  "zipcode",
  "insuranceid",
  "memberid",
  "notes",
  "freetext",
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const PHONE_RE = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/;
const OPAQUE_REF_RE = /^[A-Za-z0-9_.:-]{1,96}$/;

function scanForPhi(value: unknown, pathLabel: string, hits: string[]): void {
  if (typeof value === "string") {
    if (EMAIL_RE.test(value) || SSN_RE.test(value) || PHONE_RE.test(value)) {
      hits.push(pathLabel + " (identifier-like value)");
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => scanForPhi(v, pathLabel + "[" + String(i) + "]", hits));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalized = k.toLowerCase().replace(/[_-]/g, "");
      if (PHI_MARKER_KEYS.includes(normalized)) hits.push(pathLabel + "." + k);
      scanForPhi(v, pathLabel + "." + k, hits);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function opaqueString(value: unknown, label: string): string {
  if (typeof value !== "string" || !OPAQUE_REF_RE.test(value)) {
    throw new ClinicalOrchestraError(
      "INVALID_REQUEST",
      label + " must be an opaque reference of 1-96 characters [A-Za-z0-9_.:-].",
      400,
      { field: label }
    );
  }
  return value;
}

export function validateCaseSafetyInput(raw: unknown): CaseSafetyInput {
  if (raw === undefined || raw === null) return DEFAULT_CASE_SAFETY_INPUT;
  const hits: string[] = [];
  scanForPhi(raw, "caseSafety", hits);
  if (hits.length > 0) {
    throw new ClinicalOrchestraError(
      "PHI_GUARD_VIOLATION",
      "Raw personal or health identifier fields are rejected; supply only opaque, de-identified references and codes.",
      400,
      { rejectedFields: hits }
    );
  }
  if (!isRecord(raw)) {
    throw new ClinicalOrchestraError("INVALID_REQUEST", "caseSafety must be a JSON object.", 400);
  }
  const caseRef = opaqueString(raw.caseRef, "caseSafety.caseRef");
  const criteriaRaw = Array.isArray(raw.criteria) ? raw.criteria : [];
  const taxonomyRaw = Array.isArray(raw.taxonomy) ? raw.taxonomy : [];
  const guidelinesRaw = Array.isArray(raw.guidelines) ? raw.guidelines : [];
  if (criteriaRaw.length === 0 || criteriaRaw.length > 64) {
    throw new ClinicalOrchestraError("INVALID_REQUEST", "caseSafety.criteria must contain 1-64 entries.", 400);
  }
  const criteria = criteriaRaw.map((c, i) => {
    if (!isRecord(c) || typeof c.satisfied !== "boolean") {
      throw new ClinicalOrchestraError(
        "INVALID_REQUEST",
        "caseSafety.criteria[" + String(i) + "] must be an object with boolean satisfied.",
        400
      );
    }
    return {
      criterionId: opaqueString(c.criterionId, "caseSafety.criteria[" + String(i) + "].criterionId"),
      category: opaqueString(c.category, "caseSafety.criteria[" + String(i) + "].category"),
      satisfied: c.satisfied,
    };
  });
  const taxonomy = taxonomyRaw.map((t, i) => {
    if (!isRecord(t) || (t.severity !== "LOW" && t.severity !== "MODERATE" && t.severity !== "HIGH")) {
      throw new ClinicalOrchestraError(
        "INVALID_REQUEST",
        "caseSafety.taxonomy[" + String(i) + "] must be an object with severity LOW, MODERATE or HIGH.",
        400
      );
    }
    const label = typeof t.label === "string" ? t.label.trim() : "";
    if (label.length === 0 || label.length > 160) {
      throw new ClinicalOrchestraError(
        "INVALID_REQUEST",
        "caseSafety.taxonomy[" + String(i) + "].label must be a 1-160 character taxonomy label.",
        400
      );
    }
    return {
      code: opaqueString(t.code, "caseSafety.taxonomy[" + String(i) + "].code"),
      label,
      severity: t.severity as "LOW" | "MODERATE" | "HIGH",
    };
  });
  const guidelines = guidelinesRaw.map((g, i) => {
    if (!isRecord(g)) {
      throw new ClinicalOrchestraError(
        "INVALID_REQUEST",
        "caseSafety.guidelines[" + String(i) + "] must be an object.",
        400
      );
    }
    return {
      guidelineId: opaqueString(g.guidelineId, "caseSafety.guidelines[" + String(i) + "].guidelineId"),
      source: opaqueString(g.source, "caseSafety.guidelines[" + String(i) + "].source"),
      version: opaqueString(g.version, "caseSafety.guidelines[" + String(i) + "].version"),
    };
  });
  return { caseRef, criteria, taxonomy, guidelines };
}

function parsePersistedRuns(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedOrchestraRunEntry[] {
  const entries: PersistedOrchestraRunEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(CLINICAL_ORCHESTRA_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(CLINICAL_ORCHESTRA_LINEAGE_MARKER.length));
    if (!isRecord(parsed)) continue;
    if (
      typeof parsed.runSeq === "number" &&
      typeof parsed.certificateDigest === "string" &&
      typeof parsed.prevRunCertificateDigest === "string" &&
      typeof parsed.lineageDigest === "string" &&
      typeof parsed.prevLineageDigest === "string" &&
      typeof parsed.stageChainDigest === "string" &&
      typeof parsed.evidencePackDigest === "string" &&
      typeof parsed.portableModelRefDigest === "string" &&
      typeof parsed.instanceId === "string"
    ) {
      entries.push({
        runSeq: parsed.runSeq,
        certificateDigest: parsed.certificateDigest,
        prevRunCertificateDigest: parsed.prevRunCertificateDigest,
        lineageDigest: parsed.lineageDigest,
        prevLineageDigest: parsed.prevLineageDigest,
        stageChainDigest: parsed.stageChainDigest,
        evidencePackDigest: parsed.evidencePackDigest,
        portableModelRefDigest: parsed.portableModelRefDigest,
        instanceId: parsed.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

function sealStage(
  fields: Omit<OrchestraStageSealFields, "schema" | "safetyBoundary">
): OrchestraStage {
  const seal: OrchestraStageSealFields = {
    schema: CLINICAL_ORCHESTRA_STAGE_SCHEMA,
    ...fields,
    safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
  };
  return { ...seal, stageDigest: digestOf(stageSealFields(seal)) };
}

export interface OrchestraStagesResult {
  readonly stages: readonly OrchestraStage[];
  readonly stageChainDigest: string;
  readonly evidencePack: MarketplaceEvidencePack;
}

export function runOrchestraStages(input: {
  readonly tenantId: string;
  readonly runSeq: number;
  readonly caseSafety: CaseSafetyInput;
  readonly namer: PortableModelNamer;
  readonly portableModelRefDigest: string;
  readonly signingSecret: string;
}): OrchestraStagesResult {
  const cs = input.caseSafety;
  const caseInputDigest = digestOf(cs);
  const archiveRootDigest = CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST;

  // KNOW - know_sentinel
  const uncertaintyFlags: UncertaintyFlag[] = [];
  for (const c of cs.criteria) {
    if (!c.satisfied) {
      uncertaintyFlags.push({
        flagId: "unc-" + c.criterionId,
        criterionId: c.criterionId,
        reason: "CRITERION_NOT_SATISFIED",
      });
    }
  }
  if (cs.guidelines.length === 0) {
    uncertaintyFlags.push({
      flagId: "unc-no-guideline-reference",
      criterionId: "none",
      reason: "NO_GUIDELINE_REFERENCE",
    });
  }
  const knowOutput: OrchestraStageOutput = {
    kind: "KNOW",
    caseRef: cs.caseRef,
    criteriaCount: cs.criteria.length,
    satisfiedCriteriaCount: cs.criteria.filter((c) => c.satisfied).length,
    taxonomyCodes: cs.taxonomy.map((t) => t.code),
    guidelineIds: cs.guidelines.map((g) => g.guidelineId),
    uncertaintyFlags,
  };
  const know = sealStage({
    stageIndex: 1,
    stageId: "KNOW",
    botId: ORCHESTRA_BOT_BY_STAGE.KNOW,
    namer: input.namer,
    portableModelRefDigest: input.portableModelRefDigest,
    prevStageDigest: ORCHESTRA_GENESIS_DIGEST,
    inputDigest: caseInputDigest,
    output: knowOutput,
  });

  // KNOW_HOW - know_how_protocol
  const protocolSteps: ProtocolStep[] = [];
  uncertaintyFlags.forEach((f, i) => {
    const n = String(i + 1);
    protocolSteps.push({
      stepId: "dv-" + n,
      kind: "DIFFERENTIAL_VERIFICATION",
      description: "Independently re-verify the evidence behind " + f.criterionId + " against referenced guidelines.",
      linkedFlagId: f.flagId,
      requiresHumanClinician: true,
    });
    protocolSteps.push({
      stepId: "esc-" + n,
      kind: "ESCALATION_CHECKLIST",
      description: "Prepare escalation checklist for Clinical Oversight review of " + f.criterionId + ".",
      linkedFlagId: f.flagId,
      requiresHumanClinician: true,
    });
    protocolSteps.push({
      stepId: "cf-" + n,
      kind: "COUNTERFACTUAL_SAFETY_CHECK",
      description: "Record the counterfactual: what follow-up would have closed the gap for " + f.criterionId + ".",
      linkedFlagId: f.flagId,
      requiresHumanClinician: true,
    });
  });
  const knowHowOutput: OrchestraStageOutput = {
    kind: "KNOW_HOW",
    protocolSteps,
    escalationRequired: cs.taxonomy.some((t) => t.severity === "HIGH") && uncertaintyFlags.length > 0,
  };
  const knowHow = sealStage({
    stageIndex: 2,
    stageId: "KNOW_HOW",
    botId: ORCHESTRA_BOT_BY_STAGE.KNOW_HOW,
    namer: input.namer,
    portableModelRefDigest: input.portableModelRefDigest,
    prevStageDigest: know.stageDigest,
    inputDigest: know.stageDigest,
    output: knowHowOutput,
  });

  // SHOW - show_evidence
  const evidenceTrace: EvidenceTraceRow[] = protocolSteps.map((s, i) => {
    const inputDigest = digestOf({ step: s, knowHowDigest: knowHow.stageDigest });
    return {
      rowIndex: i + 1,
      stepId: s.stepId,
      kind: s.kind,
      inputDigest,
      rowDigest: digestOf({ rowIndex: i + 1, inputDigest, archiveRootDigest }),
    };
  });
  const showOutput: OrchestraStageOutput = {
    kind: "SHOW",
    evidenceTrace,
    auditProvenance: {
      datasetRepo: HF_DATASET_REPO,
      archiveRootDigest,
      archiveReadOnly: true,
      hfAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      knowDigest: know.stageDigest,
      knowHowDigest: knowHow.stageDigest,
    },
    peerReviewable: true,
    reproducible: true,
  };
  const show = sealStage({
    stageIndex: 3,
    stageId: "SHOW",
    botId: ORCHESTRA_BOT_BY_STAGE.SHOW,
    namer: input.namer,
    portableModelRefDigest: input.portableModelRefDigest,
    prevStageDigest: knowHow.stageDigest,
    inputDigest: knowHow.stageDigest,
    output: showOutput,
  });

  // DO - do_action_gate
  const actionChecklist: ActionChecklistItem[] = [
    ...uncertaintyFlags.map((f, i) => ({
      itemId: "act-" + String(i + 1),
      description: "Clinician reviews evidence for " + f.criterionId + " and decides on follow-up.",
      status: "PENDING_HUMAN_CLINICIAN_SIGN_OFF" as const,
      autoExecutable: false as const,
    })),
    {
      itemId: "act-sign-off",
      description: "Qualified human clinician signs off (or declines) the Evidence Pack before a care action.",
      status: "PENDING_HUMAN_CLINICIAN_SIGN_OFF" as const,
      autoExecutable: false as const,
    },
  ];
  const preDoDigests = [know.stageDigest, knowHow.stageDigest, show.stageDigest];
  const packSealBase = {
    schema: MARKETPLACE_EVIDENCE_PACK_SCHEMA,
    packId:
      "m219-pack-" + input.tenantId + "-run" + String(input.runSeq) + "-" + digestOf(preDoDigests).slice(0, 12),
    tenantId: input.tenantId,
    vertical: CLINICAL_ORCHESTRA_VERTICAL,
    caseRef: cs.caseRef,
    archiveRootDigest,
    datasetRepo: HF_DATASET_REPO,
    portableModelRefDigest: input.portableModelRefDigest,
    selectedNamer: input.namer,
    marketplaceReady: true as const,
    displayOnly: true as const,
    peerVisible: true as const,
    safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
  };
  // The pack binds the first three stage digests plus the DO stage content; the DO
  // stage then binds the pack digest, avoiding a circular dependency.
  const doContentDigest = digestOf({ actionChecklist, showDigest: show.stageDigest });
  const packStageDigests = [...preDoDigests, doContentDigest];
  const packSeal = {
    ...packSealBase,
    stageDigests: packStageDigests,
    stageChainDigest: stageChainDigestOf(packStageDigests),
  };
  const packDigest = digestOf(evidencePackSealFields(packSeal));
  const evidencePack: MarketplaceEvidencePack = {
    ...packSeal,
    packDigest,
    packSignature: hmacSha256Hex(input.signingSecret, packDigest),
  };
  const doOutput: OrchestraStageOutput = {
    kind: "DO",
    actionChecklist,
    gateNonOverrideInvariant: true,
    humanClinicianSignOffRequired: true,
    autoClinicalOrderExecution: false,
    marketplaceEvidencePackDigest: packDigest,
  };
  const doStage = sealStage({
    stageIndex: 4,
    stageId: "DO",
    botId: ORCHESTRA_BOT_BY_STAGE.DO,
    namer: input.namer,
    portableModelRefDigest: input.portableModelRefDigest,
    prevStageDigest: show.stageDigest,
    inputDigest: show.stageDigest,
    output: doOutput,
  });

  const stages = [know, knowHow, show, doStage];
  return {
    stages,
    stageChainDigest: stageChainDigestOf(stages.map((s) => s.stageDigest)),
    evidencePack,
  };
}

export function buildAntProjection(input: {
  readonly stages: readonly OrchestraStage[];
  readonly evidencePack: MarketplaceEvidencePack;
  readonly portableModelRefDigest: string;
}): OrchestraAntProjection {
  const byStage = (id: OrchestraStage["stageId"]): OrchestraStage | undefined =>
    input.stages.find((s) => s.stageId === id);
  const know = byStage("KNOW");
  const knowHow = byStage("KNOW_HOW");
  const show = byStage("SHOW");
  const doStage = byStage("DO");
  const chainOk =
    input.stages.length === 4 &&
    input.stages.every((s, i) => i === 0 || s.prevStageDigest === input.stages[i - 1].stageDigest);

  const actors: OrchestraAntActor[] = [
    { actorId: "know_sentinel", label: "KNOW - know_sentinel", bindingDigest: know?.stageDigest ?? ORCHESTRA_GENESIS_DIGEST },
    { actorId: "know_how_protocol", label: "KNOW_HOW - know_how_protocol", bindingDigest: knowHow?.stageDigest ?? ORCHESTRA_GENESIS_DIGEST },
    { actorId: "show_evidence", label: "SHOW - show_evidence", bindingDigest: show?.stageDigest ?? ORCHESTRA_GENESIS_DIGEST },
    { actorId: "do_action_gate", label: "DO - do_action_gate", bindingDigest: doStage?.stageDigest ?? ORCHESTRA_GENESIS_DIGEST },
    {
      actorId: "WORKBENCH_B",
      label: "Workbench B",
      bindingDigest: digestOf({ workbench: "B", stageChain: input.stages.map((s) => s.stageDigest) }),
    },
    { actorId: "MARKETPLACE_REGISTRY_K", label: "Marketplace Registry K", bindingDigest: input.evidencePack.packDigest },
  ];
  const edge = (
    from: OrchestraAntEdge["from"],
    to: OrchestraAntEdge["to"],
    kind: OrchestraAntEdge["kind"],
    verified: boolean,
    evidence: unknown
  ): OrchestraAntEdge => ({
    edgeId: from + "->" + to + ":" + kind,
    from,
    to,
    kind,
    verified,
    evidenceDigest: digestOf(evidence),
  });
  const edges: OrchestraAntEdge[] = [
    edge("know_sentinel", "know_how_protocol", "HANDS_OFF_STAGE_DIGEST", chainOk && knowHow?.prevStageDigest === know?.stageDigest, { know: know?.stageDigest }),
    edge("know_how_protocol", "show_evidence", "HANDS_OFF_STAGE_DIGEST", chainOk && show?.prevStageDigest === knowHow?.stageDigest, { knowHow: knowHow?.stageDigest }),
    edge("show_evidence", "do_action_gate", "HANDS_OFF_STAGE_DIGEST", chainOk && doStage?.prevStageDigest === show?.stageDigest, { show: show?.stageDigest }),
    edge("WORKBENCH_B", "know_sentinel", "EXECUTES_ORCHESTRA_STAGE", chainOk, { stage: "KNOW" }),
    edge("WORKBENCH_B", "know_how_protocol", "EXECUTES_ORCHESTRA_STAGE", chainOk, { stage: "KNOW_HOW" }),
    edge("WORKBENCH_B", "show_evidence", "EXECUTES_ORCHESTRA_STAGE", chainOk, { stage: "SHOW" }),
    edge("WORKBENCH_B", "do_action_gate", "EXECUTES_ORCHESTRA_STAGE", chainOk, { stage: "DO" }),
    edge("do_action_gate", "WORKBENCH_B", "RETURNS_STAGE_EVIDENCE", chainOk, { doDigest: doStage?.stageDigest }),
    edge("do_action_gate", "MARKETPLACE_REGISTRY_K", "PUBLISHES_EVIDENCE_PACK", chainOk && input.evidencePack.marketplaceReady === true, { packDigest: input.evidencePack.packDigest }),
    edge("MARKETPLACE_REGISTRY_K", "WORKBENCH_B", "REGISTERS_PEER_VISIBLE_PACK", chainOk && input.evidencePack.peerVisible === true, { packDigest: input.evidencePack.packDigest }),
  ];
  const actorCount = actors.length;
  const verifiedEdgeCount = edges.filter((e) => e.verified).length;
  const seal: OrchestraAntProjection = {
    schema: CLINICAL_ORCHESTRA_ANT_SCHEMA,
    actors,
    edges,
    actorCount,
    verifiedEdgeCount,
    networkDensity: Math.round((verifiedEdgeCount / (actorCount * (actorCount - 1))) * 1_000_000) / 1_000_000,
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT,
    antInvariant: ANT_GATE_NON_OVERRIDE_INVARIANT,
    portableModelRefDigest: input.portableModelRefDigest,
    antProjectionDigest: "",
  };
  return { ...seal, antProjectionDigest: digestOf(antProjectionSealFields(seal)) };
}

export function buildVirtualSiliconAnnex(): ClinicalOrchestraVirtualSiliconAnnex {
  const seal = {
    substrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" as const,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK" as const,
    hardwareReadiness: "NOT_ESTABLISHED" as const,
    mixedIntoCpuLiveMetrics: false as const,
    physicalBoardStatus: "needs real board" as const,
  };
  return { ...seal, annexDigest: digestOf(seal) };
}

export class ClinicalOrchestraService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;

  constructor(durableStore: DurableFeedbackDecisionStore, defaultInstanceId = "m219-clinical-orchestra-instance") {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
  }

  async runClinicalOrchestra(input: RunClinicalOrchestraInput): Promise<RunClinicalOrchestraOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new ClinicalOrchestraError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? CLINICAL_ORCHESTRA_VERTICAL).trim();
    if (declaredVertical !== CLINICAL_ORCHESTRA_VERTICAL) {
      throw new ClinicalOrchestraError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M219 clinical orchestra serves only the isolated vertical CLINICAL_ERROR_REDUCTION; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: CLINICAL_ORCHESTRA_VERTICAL }
      );
    }

    let selection: PortableModelSelection;
    if (input.namer === undefined) {
      selection = {
        requestedNamer: null,
        selectedNamer: "grok_bot",
        selectionSource: "DEFAULT_PORTABLE_NAMER",
        dropInCompatible: true,
      };
    } else if (isPortableModelNamer(input.namer)) {
      selection = {
        requestedNamer: input.namer,
        selectedNamer: input.namer,
        selectionSource: "REQUESTED_PORTABLE_NAMER",
        dropInCompatible: true,
      };
    } else {
      throw new ClinicalOrchestraError(
        "INVALID_NAMER",
        "namer must be one of the portable model family grok_fast, hy4_deep, grok_bot.",
        400,
        { receivedNamer: input.namer, allowedNamers: ["grok_fast", "hy4_deep", "grok_bot"] }
      );
    }

    const caseSafety = validateCaseSafetyInput(input.caseSafety);

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new ClinicalOrchestraError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M219 clinical orchestra certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Stage 2: M202 integrity + prior M219 lineage (409 on tamper before further work).
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : ORCHESTRA_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.lineageDigest : ORCHESTRA_GENESIS_DIGEST;

    const portableModelProfile = buildPortableModelProfile();
    const portableModelRefDigest = portableModelProfile.portableModelRefDigest;

    const staged = runOrchestraStages({
      tenantId,
      runSeq,
      caseSafety,
      namer: selection.selectedNamer,
      portableModelRefDigest,
      signingSecret,
    });

    const antProjection = buildAntProjection({
      stages: staged.stages,
      evidencePack: staged.evidencePack,
      portableModelRefDigest,
    });

    const archiveRootDigest = CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST;
    const lineageDigest = lineageDigestOf({
      runSeq,
      prevLineageDigest,
      prevRunCertificateDigest,
      stageChainDigest: staged.stageChainDigest,
      evidencePackDigest: staged.evidencePack.packDigest,
      portableModelRefDigest,
      archiveRootDigest,
    });

    const runEpoch = hydratedBefore.currentEpoch + 1;
    const issuedAt = new Date().toISOString();
    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === ORCHESTRA_GENESIS_DIGEST && prevLineageDigest === ORCHESTRA_GENESIS_DIGEST
        : prevRunCertificateDigest === priorRuns[priorRuns.length - 1].certificateDigest &&
          prevLineageDigest === priorRuns[priorRuns.length - 1].lineageDigest &&
          priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest ===
                (i === 0 ? ORCHESTRA_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest === (i === 0 ? ORCHESTRA_GENESIS_DIGEST : priorRuns[i - 1].lineageDigest) &&
              r.portableModelRefDigest === portableModelRefDigest
          );

    const governanceAudit: GovernanceAuditMetadata = {
      schema: CLINICAL_ORCHESTRA_GOVERNANCE_SCHEMA,
      governanceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      governanceEventId:
        "gov-m219-" + digestOf({ tenantId, runSeq, stageChainDigest: staged.stageChainDigest }).slice(0, 16),
      policyCheckPassed: true,
      tenantId,
      failClosedGateEnforced: true,
      zeroPhiStored: true,
      horizontal: true,
    };

    const payload: ClinicalOrchestraCertificatePayload = {
      schema: CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA,
      contract: CLINICAL_ORCHESTRA_CONTRACT,
      certificateId:
        "m219-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, lineageDigest }).slice(0, 12),
      tenantId,
      vertical: CLINICAL_ORCHESTRA_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      instanceId,
      issuedAt,
      caseSafetyInputDigest: digestOf(caseSafety),
      portableModelProfile,
      portableModelSelection: selection,
      stages: staged.stages,
      stageChainDigest: staged.stageChainDigest,
      marketplaceEvidencePack: staged.evidencePack,
      governanceAudit,
      endogenousAntProjection: antProjection,
      lineage: {
        runSeq,
        prevRunCertificateDigest,
        prevLineageDigest,
        lineageDigest,
        priorRunCount: priorRuns.length,
        priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
        coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
        lineageContinuous,
        m202EpochBefore: hydratedBefore.currentEpoch,
        m202EpochAfter: runEpoch,
        m202StorageVerticalId: FRONT_DOOR_VERTICAL,
        m202FeedbackHeadDigest: hydratedBefore.feedbackHeadDigest,
        m202DecisionHeadDigest: hydratedBefore.decisionHeadDigest,
      },
      virtualSiliconAnnex: input.includeVirtualSiliconAnnex === true ? buildVirtualSiliconAnnex() : null,
      safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
      commercialSafety: {
        billingMutationExecuted: false,
        stripeWritesExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        clinicalOrderExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };
    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: ClinicalOrchestraCertificate = deepFreeze({ payload, payloadDigest, signature });

    await this.persistLineage({
      tenantId,
      instanceId,
      hydratedBefore,
      runEpoch,
      issuedAt,
      payloadDigest,
      persisted: {
        runSeq,
        certificateDigest: payloadDigest,
        prevRunCertificateDigest,
        lineageDigest,
        prevLineageDigest,
        stageChainDigest: staged.stageChainDigest,
        evidencePackDigest: staged.evidencePack.packDigest,
        portableModelRefDigest,
        instanceId,
      },
    });

    return { certificate, markdown: renderClinicalOrchestraMarkdown(certificate) };
  }

  private async persistLineage(args: {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly hydratedBefore: Awaited<ReturnType<DurableFeedbackDecisionStore["loadTenantState"]>>;
    readonly runEpoch: number;
    readonly issuedAt: string;
    readonly payloadDigest: string;
    readonly persisted: PersistedOrchestraRunEntry;
  }): Promise<void> {
    const { tenantId, instanceId, hydratedBefore, runEpoch, issuedAt } = args;
    const latestFeedback = hydratedBefore.feedbackEntries[hydratedBefore.feedbackEntries.length - 1];
    const latestDecision = hydratedBefore.decisionRecords[hydratedBefore.decisionRecords.length - 1];

    // Ledger anchor only: metrics are carried forward unchanged from the prior
    // ledger head (or neutral zeros for an empty tenant ledger). The clinical
    // orchestra never produces or alters CPU_LIVE measurements.
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedBefore.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest:
        hydratedBefore.feedbackEntries.length > 0 ? hydratedBefore.feedbackHeadDigest : FEEDBACK_LEDGER_GENESIS_DIGEST,
      sourceReceiptDigest: args.payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: latestFeedback ? latestFeedback.payload.allBitExactParity : true,
      totalVerifiedOutcomes: latestFeedback ? latestFeedback.payload.totalVerifiedOutcomes : 0,
      totalBaselineComputeMs: latestFeedback ? latestFeedback.payload.totalBaselineComputeMs : 0,
      totalOptimizedComputeMs: latestFeedback ? latestFeedback.payload.totalOptimizedComputeMs : 0,
      baselineOutcomesPerSec: latestFeedback ? latestFeedback.payload.baselineOutcomesPerSec : 0,
      optimizedOutcomesPerSec: latestFeedback ? latestFeedback.payload.optimizedOutcomesPerSec : 0,
      efficiencyRatio: latestFeedback ? latestFeedback.payload.efficiencyRatio : 0,
      familyMeasurements: latestFeedback ? latestFeedback.payload.familyMeasurements : [],
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedBefore.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: hydratedBefore.decisionHeadDigest,
      decisionKind: latestDecision ? latestDecision.payload.decisionKind : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode: latestDecision ? latestDecision.payload.chosenExecutionMode : "BASELINE_SAFE_FALLBACK",
      confidence: latestDecision ? latestDecision.payload.confidence : 0,
      minConfidenceThreshold: latestDecision ? latestDecision.payload.minConfidenceThreshold : 0,
      minEfficiencyRatioFloor: latestDecision ? latestDecision.payload.minEfficiencyRatioFloor : 0,
      observedEfficiencyRatio: latestDecision ? latestDecision.payload.observedEfficiencyRatio : 0,
      safetyTriggers: latestDecision ? latestDecision.payload.safetyTriggers : [],
      rationale: CLINICAL_ORCHESTRA_LINEAGE_MARKER + canonicalJson(args.persisted),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision ? latestDecision.payload.priorTopFamily : null,
      nextTopFamily: latestDecision ? latestDecision.payload.nextTopFamily : "int-sort",
      informedByPriorInstances: latestDecision ? latestDecision.payload.informedByPriorInstances : [],
      rankedPriors: latestDecision ? latestDecision.payload.rankedPriors : [],
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };
    await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: hydratedBefore.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });
  }

  verifyCertificate(
    certificate: ClinicalOrchestraCertificate,
    signingSecret: string
  ): ClinicalOrchestraVerificationResult {
    return verifyClinicalOrchestraCertificate(certificate, signingSecret);
  }
}

function safetyBoundaryOk(b: { readonly nonMedicalAdvice: boolean; readonly clinicalDeploymentStatus: string; readonly humanClinicianSignOffRequired: boolean; readonly autoClinicalOrderExecution: boolean } | undefined): boolean {
  return (
    b !== undefined &&
    b.nonMedicalAdvice === true &&
    b.clinicalDeploymentStatus === "DECISION_SUPPORT_EVIDENCE_PACK_ONLY" &&
    b.humanClinicianSignOffRequired === true &&
    b.autoClinicalOrderExecution === false
  );
}

export function verifyClinicalOrchestraCertificate(
  certificate: ClinicalOrchestraCertificate,
  signingSecret: string
): ClinicalOrchestraVerificationResult {
  const errors: string[] = [];
  const p = certificate.payload;
  const secret = signingSecret.trim();

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

  const signatureMatch = timingSafeHexEqual(hmacSha256Hex(secret, certificate.payloadDigest), certificate.signature);
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  let stageChainMatch = p.stages.length === ORCHESTRA_STAGE_ORDER.length;
  p.stages.forEach((s, i) => {
    const expectedPrev = i === 0 ? ORCHESTRA_GENESIS_DIGEST : p.stages[i - 1].stageDigest;
    if (
      s.stageIndex !== i + 1 ||
      s.stageId !== ORCHESTRA_STAGE_ORDER[i] ||
      s.botId !== ORCHESTRA_BOT_BY_STAGE[ORCHESTRA_STAGE_ORDER[i]] ||
      s.prevStageDigest !== expectedPrev ||
      s.output.kind !== s.stageId ||
      !timingSafeHexEqual(digestOf(stageSealFields(s)), s.stageDigest) ||
      !safetyBoundaryOk(s.safetyBoundary)
    ) {
      stageChainMatch = false;
    }
  });
  if (stageChainMatch && p.stageChainDigest !== stageChainDigestOf(p.stages.map((s) => s.stageDigest))) {
    stageChainMatch = false;
  }
  const show = p.stages[2];
  if (
    !show ||
    show.output.kind !== "SHOW" ||
    show.output.auditProvenance.archiveRootDigest !== CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST ||
    show.output.auditProvenance.datasetRepo !== HF_DATASET_REPO
  ) {
    stageChainMatch = false;
  }
  if (!stageChainMatch) errors.push("Stage chain mismatch (stage digest or chain tampered).");

  const pack = p.marketplaceEvidencePack;
  const doStage = p.stages[3];
  const evidencePackMatch =
    timingSafeHexEqual(digestOf(evidencePackSealFields(pack)), pack.packDigest) &&
    timingSafeHexEqual(hmacSha256Hex(secret, pack.packDigest), pack.packSignature) &&
    pack.tenantId === p.tenantId &&
    pack.vertical === CLINICAL_ORCHESTRA_VERTICAL &&
    pack.archiveRootDigest === CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST &&
    pack.stageDigests.length === 4 &&
    pack.stageDigests[0] === p.stages[0]?.stageDigest &&
    pack.stageDigests[1] === p.stages[1]?.stageDigest &&
    pack.stageDigests[2] === p.stages[2]?.stageDigest &&
    pack.stageChainDigest === stageChainDigestOf(pack.stageDigests) &&
    doStage !== undefined &&
    doStage.output.kind === "DO" &&
    doStage.output.marketplaceEvidencePackDigest === pack.packDigest &&
    safetyBoundaryOk(pack.safetyBoundary);
  if (!evidencePackMatch) errors.push("Marketplace Evidence Pack mismatch (pack tampered).");

  const prof = p.portableModelProfile;
  const expectedProfile = buildPortableModelProfile();
  const portableModelRefMatch =
    timingSafeHexEqual(digestOf(portableModelProfileSealFields(prof)), prof.portableModelRefDigest) &&
    timingSafeHexEqual(prof.portableModelRefDigest, expectedProfile.portableModelRefDigest) &&
    prof.defaultNamer === "grok_bot" &&
    isPortableModelNamer(p.portableModelSelection.selectedNamer) &&
    p.stages.every(
      (s) => s.namer === p.portableModelSelection.selectedNamer && s.portableModelRefDigest === prof.portableModelRefDigest
    ) &&
    pack.portableModelRefDigest === prof.portableModelRefDigest &&
    p.endogenousAntProjection.portableModelRefDigest === prof.portableModelRefDigest;
  if (!portableModelRefMatch) errors.push("Portable Grok/Hy4 model reference mismatch.");

  const rebuiltAnt = buildAntProjection({
    stages: p.stages,
    evidencePack: pack,
    portableModelRefDigest: prof.portableModelRefDigest,
  });
  const antProjectionMatch =
    timingSafeHexEqual(digestOf(antProjectionSealFields(p.endogenousAntProjection)), p.endogenousAntProjection.antProjectionDigest) &&
    (stageChainMatch ? rebuiltAnt.antProjectionDigest === p.endogenousAntProjection.antProjectionDigest : true);
  if (!antProjectionMatch) errors.push("Endogenous ANT projection mismatch.");

  const lin: ClinicalOrchestraLineage = p.lineage;
  const lineageMatch =
    lin.lineageDigest ===
      lineageDigestOf({
        runSeq: lin.runSeq,
        prevLineageDigest: lin.prevLineageDigest,
        prevRunCertificateDigest: lin.prevRunCertificateDigest,
        stageChainDigest: p.stageChainDigest,
        evidencePackDigest: pack.packDigest,
        portableModelRefDigest: prof.portableModelRefDigest,
        archiveRootDigest: CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
      }) &&
    lin.runSeq === lin.priorRunCount + 1 &&
    lin.lineageContinuous === true &&
    lin.m202EpochAfter === lin.m202EpochBefore + 1;
  if (!lineageMatch) errors.push("Lineage mismatch (lineage tampered or discontinuous).");

  const gateNonOverrideValid =
    p.endogenousAntProjection.gateNonOverrideInvariant === true &&
    doStage !== undefined &&
    doStage.output.kind === "DO" &&
    doStage.output.gateNonOverrideInvariant === true &&
    doStage.output.humanClinicianSignOffRequired === true &&
    doStage.output.autoClinicalOrderExecution === false &&
    (doStage.output.kind === "DO"
      ? doStage.output.actionChecklist.every(
          (a) => a.autoExecutable === false && a.status === "PENDING_HUMAN_CLINICIAN_SIGN_OFF"
        )
      : false) &&
    p.commercialSafety.clinicalOrderExecuted === false;
  if (!gateNonOverrideValid) errors.push("Gate non-override invariant violated.");

  const safetyBoundaryValid = safetyBoundaryOk(p.safetyBoundary);
  if (!safetyBoundaryValid) errors.push("Clinical safety boundary violated.");

  const annex = p.virtualSiliconAnnex;
  const annexIsolationValid =
    annex === null ||
    (annex.substrate === "SIMULATION_ONLY" &&
      annex.evidenceOnly === true &&
      annex.mixedIntoCpuLiveMetrics === false &&
      annex.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
      annex.physicalBoardStatus === "needs real board");
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

  const verticalSeparationValid =
    p.vertical === CLINICAL_ORCHESTRA_VERTICAL && p.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL;
  if (!verticalSeparationValid) errors.push("Vertical separation violated.");

  const valid =
    payloadDigestMatch &&
    signatureMatch &&
    stageChainMatch &&
    evidencePackMatch &&
    portableModelRefMatch &&
    antProjectionMatch &&
    lineageMatch &&
    gateNonOverrideValid &&
    safetyBoundaryValid &&
    annexIsolationValid &&
    verticalSeparationValid;

  return {
    valid,
    payloadDigestMatch,
    signatureMatch,
    stageChainMatch,
    evidencePackMatch,
    portableModelRefMatch,
    antProjectionMatch,
    lineageMatch,
    gateNonOverrideValid,
    safetyBoundaryValid,
    annexIsolationValid,
    verticalSeparationValid,
    errors,
  };
}

export function renderClinicalOrchestraMarkdown(certificate: ClinicalOrchestraCertificate): string {
  const p = certificate.payload;
  const lines: string[] = [
    "# M219 Grok-Bot Orchestra - Global Clinical Error Reduction (Know -> Know How -> Show -> Do)",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.vertical + "` | **Front-page commercial vertical:** `" + p.frontPageCommercialVertical + "`",
    "- **Portable model ref:** `" + p.portableModelProfile.portableModelRefDigest + "` (selected `" + p.portableModelSelection.selectedNamer + "`)",
    "- **Stages:** " + p.stages.map((s) => s.stageId + " (" + s.botId + ") `" + s.stageDigest.slice(0, 12) + "`").join(" -> "),
    "- **Evidence Pack:** `" + p.marketplaceEvidencePack.packDigest + "` (marketplace-ready, display-only)",
    "- **Lineage:** run " + String(p.lineage.runSeq) + " | `" + p.lineage.lineageDigest + "` | M202 epoch " + String(p.lineage.m202EpochBefore) + " -> " + String(p.lineage.m202EpochAfter),
    "",
    "> " + p.safetyBoundary.disclaimer,
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "Optional Virtual Silicon annex: `SIMULATION_ONLY`, `evidenceOnly: true`, `" + p.virtualSiliconAnnex.physicalBoardStatus + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
