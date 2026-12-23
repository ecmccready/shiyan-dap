/**
 * M224 - Orchestra <-> Marketplace Signed Evidence-Pack & Governance Bridge Service
 * Contract: aethel.orchestra-marketplace-bridge/1
 *
 * Stages:
 *   1. CLINICAL_ERROR_REDUCTION vertical admission, portable namer validation,
 *      PHI guard on the structured request
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior
 *      M224 bridge lineage hydration across cold restarts
 *   3. Execute the M219 orchestra (KNOW -> KNOW_HOW -> SHOW -> DO) on the same
 *      M202 SQL store with the selected portable Grok/Hy4 namer
 *   4. Verify the M219 certificate and its Marketplace Evidence Pack digest
 *   5. Index a peer-visible, display-only Marketplace registry entry and seal
 *      the deterministic bridgeRegistryDigest (HMAC-SHA256)
 *   6. Horizontal Telemetry/Governance envelope + strict vertical separation
 *   7. Seal HMAC-SHA256 OrchestraMarketplaceBridgeCertificate and persist the
 *      bridge lineage in M202 SQL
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
import {
  CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  ClinicalOrchestraError,
  ClinicalOrchestraService,
  validateCaseSafetyInput,
  verifyClinicalOrchestraCertificate,
} from "../clinical-orchestra/service";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  BRIDGE_GENESIS_DIGEST,
  BRIDGE_GOVERNANCE_ENVELOPE_SCHEMA,
  BRIDGE_VERTICAL_SEPARATION,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_SAFETY_BOUNDARY,
  CORE_VALUE_METRIC,
  DEFAULT_PORTABLE_NAMER,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA,
  ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA,
  ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
  ORCHESTRA_STAGE_ORDER,
  bridgeLineageDigestOf,
  bridgeRegistryDigestOf,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  registryEntrySealFields,
  timingSafeHexEqual,
  type BridgeGovernanceEnvelope,
  type BridgeVirtualSiliconAnnex,
  type ClinicalOrchestraCertificate,
  type MarketplaceRegistryIndexEntry,
  type OrchestraMarketplaceBridgeCertificate,
  type OrchestraMarketplaceBridgeCertificatePayload,
  type OrchestraMarketplaceBridgeVerificationResult,
  type PortableModelSelection,
} from "./contract";
import { evidencePackSealFields, stageChainDigestOf } from "../clinical-orchestra/contract";

export { CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST };

export type OrchestraMarketplaceBridgeErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "PHI_GUARD_VIOLATION"
  | "ORCHESTRA_VERIFICATION_FAILED"
  | "SIGNING_SECRET_REQUIRED";

export class OrchestraMarketplaceBridgeError extends Error {
  readonly code: OrchestraMarketplaceBridgeErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: OrchestraMarketplaceBridgeErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "OrchestraMarketplaceBridgeError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunOrchestraMarketplaceBridgeInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly namer?: string;
  readonly caseSafety?: unknown;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunOrchestraMarketplaceBridgeOutput {
  readonly certificate: OrchestraMarketplaceBridgeCertificate;
  readonly markdown: string;
}

export const ORCHESTRA_MARKETPLACE_BRIDGE_LINEAGE_MARKER = "M224_ORCHESTRA_MARKETPLACE_BRIDGE:" as const;

interface PersistedBridgeEntry {
  readonly bridgeSeq: number;
  readonly certificateDigest: string;
  readonly prevBridgeCertificateDigest: string;
  readonly lineageDigest: string;
  readonly prevLineageDigest: string;
  readonly evidencePackDigest: string;
  readonly registryEntryDigest: string;
  readonly bridgeRegistryDigest: string;
  readonly portableModelRefDigest: string;
  readonly instanceId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const BRIDGE_PHI_MARKER_KEYS: readonly string[] = Object.freeze([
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
  "email",
  "phone",
  "address",
  "notes",
  "freetext",
]);
const BRIDGE_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const BRIDGE_SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const BRIDGE_PHONE_RE = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/;

/** Fail-closed scan of the whole structured request for raw personal or health identifier markers. */
export function scanBridgeRequestForPhi(value: unknown, pathLabel = "request", hits: string[] = []): string[] {
  if (typeof value === "string") {
    if (BRIDGE_EMAIL_RE.test(value) || BRIDGE_SSN_RE.test(value) || BRIDGE_PHONE_RE.test(value)) {
      hits.push(pathLabel + " (identifier-like value)");
    }
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => scanBridgeRequestForPhi(v, pathLabel + "[" + String(i) + "]", hits));
    return hits;
  }
  if (isRecord(value)) {
    for (const [k, v] of Object.entries(value)) {
      const normalized = k.toLowerCase().replace(/[_-]/g, "");
      if (BRIDGE_PHI_MARKER_KEYS.includes(normalized)) hits.push(pathLabel + "." + k);
      scanBridgeRequestForPhi(v, pathLabel + "." + k, hits);
    }
  }
  return hits;
}

function parsePersistedBridgeEntries(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedBridgeEntry[] {
  const entries: PersistedBridgeEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(ORCHESTRA_MARKETPLACE_BRIDGE_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(ORCHESTRA_MARKETPLACE_BRIDGE_LINEAGE_MARKER.length));
    if (!isRecord(parsed)) continue;
    if (
      typeof parsed.bridgeSeq === "number" &&
      typeof parsed.certificateDigest === "string" &&
      typeof parsed.prevBridgeCertificateDigest === "string" &&
      typeof parsed.lineageDigest === "string" &&
      typeof parsed.prevLineageDigest === "string" &&
      typeof parsed.evidencePackDigest === "string" &&
      typeof parsed.registryEntryDigest === "string" &&
      typeof parsed.bridgeRegistryDigest === "string" &&
      typeof parsed.portableModelRefDigest === "string" &&
      typeof parsed.instanceId === "string"
    ) {
      entries.push({
        bridgeSeq: parsed.bridgeSeq,
        certificateDigest: parsed.certificateDigest,
        prevBridgeCertificateDigest: parsed.prevBridgeCertificateDigest,
        lineageDigest: parsed.lineageDigest,
        prevLineageDigest: parsed.prevLineageDigest,
        evidencePackDigest: parsed.evidencePackDigest,
        registryEntryDigest: parsed.registryEntryDigest,
        bridgeRegistryDigest: parsed.bridgeRegistryDigest,
        portableModelRefDigest: parsed.portableModelRefDigest,
        instanceId: parsed.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.bridgeSeq - b.bridgeSeq);
}

export function buildBridgeVirtualSiliconAnnex(): BridgeVirtualSiliconAnnex {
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

function safetyBoundaryOk(
  b:
    | {
        readonly nonMedicalAdvice: boolean;
        readonly clinicalDeploymentStatus: string;
        readonly humanClinicianSignOffRequired: boolean;
        readonly autoClinicalOrderExecution: boolean;
      }
    | undefined
): boolean {
  return (
    b !== undefined &&
    b.nonMedicalAdvice === true &&
    b.clinicalDeploymentStatus === "DECISION_SUPPORT_EVIDENCE_PACK_ONLY" &&
    b.humanClinicianSignOffRequired === true &&
    b.autoClinicalOrderExecution === false
  );
}

function rethrowOrchestraError(err: unknown): never {
  if (err instanceof ClinicalOrchestraError) {
    const code: OrchestraMarketplaceBridgeErrorCode =
      err.code === "VERTICAL_SEPARATION_VIOLATION" ||
      err.code === "INVALID_NAMER" ||
      err.code === "PHI_GUARD_VIOLATION" ||
      err.code === "SIGNING_SECRET_REQUIRED"
        ? err.code
        : "INVALID_REQUEST";
    throw new OrchestraMarketplaceBridgeError(code, err.message, err.httpStatus, { ...err.detail });
  }
  throw err;
}

export class OrchestraMarketplaceBridgeService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly orchestra: ClinicalOrchestraService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m224-orchestra-marketplace-bridge-instance"
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.orchestra = new ClinicalOrchestraService(durableStore, defaultInstanceId + ":m219");
  }

  async runOrchestraMarketplaceBridge(
    input: RunOrchestraMarketplaceBridgeInput
  ): Promise<RunOrchestraMarketplaceBridgeOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new OrchestraMarketplaceBridgeError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? CLINICAL_ORCHESTRA_VERTICAL).trim();
    if (declaredVertical !== CLINICAL_ORCHESTRA_VERTICAL) {
      throw new OrchestraMarketplaceBridgeError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M224 orchestra marketplace bridge indexes only the isolated vertical CLINICAL_ERROR_REDUCTION; received vertical '" +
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
        selectedNamer: DEFAULT_PORTABLE_NAMER,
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
      throw new OrchestraMarketplaceBridgeError(
        "INVALID_NAMER",
        "namer must be one of the portable model family grok_fast, hy4_deep, grok_bot.",
        400,
        { receivedNamer: input.namer, allowedNamers: ["grok_fast", "hy4_deep", "grok_bot"] }
      );
    }

    const phiHits = scanBridgeRequestForPhi({ caseSafety: input.caseSafety ?? null });
    if (phiHits.length > 0) {
      throw new OrchestraMarketplaceBridgeError(
        "PHI_GUARD_VIOLATION",
        "Raw personal or health identifier fields are rejected; supply only opaque, de-identified references and codes.",
        400,
        { rejectedFields: phiHits }
      );
    }
    let caseSafety: ReturnType<typeof validateCaseSafetyInput>;
    try {
      caseSafety = validateCaseSafetyInput(input.caseSafety);
    } catch (err: unknown) {
      rethrowOrchestraError(err);
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new OrchestraMarketplaceBridgeError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M224 orchestra marketplace bridge certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // M202 integrity + prior M224 bridge lineage (409 on tamper before further work).
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorBridges = parsePersistedBridgeEntries(hydratedBefore.decisionRecords);

    // Execute the M219 orchestra end to end on the same M202 SQL store.
    let orchestraCertificate: ClinicalOrchestraCertificate;
    try {
      const run = await this.orchestra.runClinicalOrchestra({
        tenantId,
        vertical: CLINICAL_ORCHESTRA_VERTICAL,
        instanceId: instanceId + ":m219",
        namer: selection.selectedNamer,
        caseSafety,
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
      orchestraCertificate = run.certificate;
    } catch (err: unknown) {
      rethrowOrchestraError(err);
    }

    const orchestraVerification = verifyClinicalOrchestraCertificate(orchestraCertificate, signingSecret);
    const op = orchestraCertificate.payload;
    const pack = op.marketplaceEvidencePack;
    const packDigestOk =
      timingSafeHexEqual(digestOf(evidencePackSealFields(pack)), pack.packDigest) &&
      timingSafeHexEqual(hmacSha256Hex(signingSecret, pack.packDigest), pack.packSignature);
    if (
      !orchestraVerification.valid ||
      !orchestraVerification.evidencePackMatch ||
      !packDigestOk ||
      op.vertical !== CLINICAL_ORCHESTRA_VERTICAL ||
      pack.tenantId !== tenantId ||
      pack.selectedNamer !== selection.selectedNamer
    ) {
      throw new OrchestraMarketplaceBridgeError(
        "ORCHESTRA_VERIFICATION_FAILED",
        "M219 orchestra certificate or Marketplace Evidence Pack failed verification.",
        409,
        { orchestraErrors: orchestraVerification.errors }
      );
    }

    const portableModelProfile = buildPortableModelProfile();
    const portableModelRefDigest = portableModelProfile.portableModelRefDigest;
    const archiveRootDigest = CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST;
    if (
      pack.portableModelRefDigest !== portableModelRefDigest ||
      pack.archiveRootDigest !== archiveRootDigest
    ) {
      throw new OrchestraMarketplaceBridgeError(
        "ORCHESTRA_VERIFICATION_FAILED",
        "Marketplace Evidence Pack portable model reference or M213 archive root mismatch.",
        409
      );
    }

    // Re-read the ledger after the orchestra persisted its own lineage anchor.
    const hydratedMid = await this.durableStore.loadTenantState(tenantId);

    const bridgeSeq = priorBridges.length + 1;
    const lastPrior = priorBridges.length > 0 ? priorBridges[priorBridges.length - 1] : null;
    const prevBridgeCertificateDigest = lastPrior ? lastPrior.certificateDigest : BRIDGE_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.lineageDigest : BRIDGE_GENESIS_DIGEST;

    const entrySeal = {
      schema: MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA,
      registryEntryId:
        "m224-registry-" + tenantId + "-bridge" + String(bridgeSeq) + "-" + pack.packDigest.slice(0, 12),
      tenantId,
      listingVertical: CLINICAL_ORCHESTRA_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      verticalsStrictlyIsolated: true as const,
      packId: pack.packId,
      evidencePackDigest: pack.packDigest,
      sourceOrchestraCertificateDigest: orchestraCertificate.payloadDigest,
      caseRef: pack.caseRef,
      selectedNamer: pack.selectedNamer,
      portableModelRefDigest,
      archiveRootDigest,
      datasetRepo: HF_DATASET_REPO,
      displayOnly: true as const,
      peerVisible: true as const,
      marketplaceReady: true as const,
      zeroServerWritesOnMarketplaceView: true as const,
      governanceAuditPassed: true as const,
      safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
    };
    const registryEntry: MarketplaceRegistryIndexEntry = {
      ...entrySeal,
      registryEntryDigest: digestOf(registryEntrySealFields(entrySeal)),
    };

    const priorRegistryEntryDigests = priorBridges.map((b) => b.registryEntryDigest);
    const bridgeRegistryDigest = bridgeRegistryDigestOf({
      tenantId,
      registryEntryDigests: [...priorRegistryEntryDigests, registryEntry.registryEntryDigest],
      portableModelRefDigest,
      archiveRootDigest,
    });
    const bridgeRegistrySignature = hmacSha256Hex(signingSecret, bridgeRegistryDigest);

    const lineageDigest = bridgeLineageDigestOf({
      bridgeSeq,
      prevLineageDigest,
      prevBridgeCertificateDigest,
      evidencePackDigest: pack.packDigest,
      registryEntryDigest: registryEntry.registryEntryDigest,
      bridgeRegistryDigest,
      portableModelRefDigest,
      archiveRootDigest,
    });

    const priorInstances = new Set(priorBridges.map((b) => b.instanceId));
    const lineageContinuous =
      priorBridges.length === 0
        ? prevBridgeCertificateDigest === BRIDGE_GENESIS_DIGEST && prevLineageDigest === BRIDGE_GENESIS_DIGEST
        : prevBridgeCertificateDigest === priorBridges[priorBridges.length - 1].certificateDigest &&
          prevLineageDigest === priorBridges[priorBridges.length - 1].lineageDigest &&
          priorBridges.every(
            (b, i) =>
              b.bridgeSeq === i + 1 &&
              b.prevBridgeCertificateDigest ===
                (i === 0 ? BRIDGE_GENESIS_DIGEST : priorBridges[i - 1].certificateDigest) &&
              b.prevLineageDigest === (i === 0 ? BRIDGE_GENESIS_DIGEST : priorBridges[i - 1].lineageDigest) &&
              b.portableModelRefDigest === portableModelRefDigest &&
              b.bridgeRegistryDigest ===
                bridgeRegistryDigestOf({
                  tenantId,
                  registryEntryDigests: priorBridges.slice(0, i + 1).map((x) => x.registryEntryDigest),
                  portableModelRefDigest,
                  archiveRootDigest,
                })
          );

    const runEpoch = hydratedMid.currentEpoch + 1;
    const issuedAt = new Date().toISOString();

    const governanceEnvelope: BridgeGovernanceEnvelope = {
      schema: BRIDGE_GOVERNANCE_ENVELOPE_SCHEMA,
      governanceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      governanceEventId:
        "gov-m224-" + digestOf({ tenantId, bridgeSeq, packDigest: pack.packDigest }).slice(0, 16),
      sourceGovernanceEventId: op.governanceAudit.governanceEventId,
      tenantId,
      horizontal: true,
      governanceAuditPassed: true,
      failClosedGateEnforced: true,
      zeroPhiStored: true,
      nonMedicalAdvice: true,
      humanClinicianSignOffRequired: true,
      autoClinicalOrderExecution: false,
      displayOnlyMarketplaceListing: true,
      zeroServerWritesOnMarketplaceView: true,
      safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
    };

    const payload: OrchestraMarketplaceBridgeCertificatePayload = {
      schema: ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA,
      contract: ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
      certificateId:
        "m224-" + tenantId + "-bridge" + String(bridgeSeq) + "-" + digestOf({ tenantId, bridgeSeq, lineageDigest }).slice(0, 12),
      tenantId,
      orchestraVertical: CLINICAL_ORCHESTRA_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      verticalsStrictlyIsolated: true,
      verticalSeparation: BRIDGE_VERTICAL_SEPARATION,
      instanceId,
      issuedAt,
      portableModelProfile,
      portableModelSelection: selection,
      portableModelRefDigest,
      orchestraProvenance: {
        orchestraContract: CLINICAL_ORCHESTRA_CONTRACT,
        orchestraCertificateId: op.certificateId,
        orchestraCertificateDigest: orchestraCertificate.payloadDigest,
        orchestraCertificateVerified: true,
        stageOrder: ORCHESTRA_STAGE_ORDER,
        stageDigests: op.stages.map((s) => s.stageDigest),
        stageChainDigest: op.stageChainDigest,
        evidencePackSchema: MARKETPLACE_EVIDENCE_PACK_SCHEMA,
        evidencePackDigest: pack.packDigest,
        evidencePackVerified: true,
        orchestraRunSeq: op.lineage.runSeq,
        orchestraLineageDigest: op.lineage.lineageDigest,
      },
      marketplaceEvidencePack: pack,
      marketplaceRegistryIndexEntry: registryEntry,
      bridgeRegistryDigest,
      bridgeRegistrySignature,
      governanceEnvelope,
      topologicalAnchor: {
        hfAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
        hubProfileUrl: HF_HUB_PROFILE_URL,
        datasetRepo: HF_DATASET_REPO,
        archiveRootDigest,
        archiveReadOnly: true,
      },
      lineage: {
        bridgeSeq,
        prevBridgeCertificateDigest,
        prevLineageDigest,
        lineageDigest,
        priorBridgeCount: priorBridges.length,
        priorBridgeCertificateDigests: priorBridges.map((b) => b.certificateDigest),
        priorRegistryEntryDigests,
        coldRestartHydrated: priorBridges.length > 0 && !priorInstances.has(instanceId),
        lineageContinuous,
        m202EpochBefore: hydratedBefore.currentEpoch,
        m202EpochAfter: runEpoch,
        m202StorageVerticalId: FRONT_DOOR_VERTICAL,
        m202FeedbackHeadDigest: hydratedMid.feedbackHeadDigest,
        m202DecisionHeadDigest: hydratedMid.decisionHeadDigest,
      },
      virtualSiliconAnnex: input.includeVirtualSiliconAnnex === true ? buildBridgeVirtualSiliconAnnex() : null,
      safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
      commercialSafety: {
        billingMutationExecuted: false,
        stripeWritesExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        marketplaceWritesExecuted: false,
        clinicalOrderExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };
    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: OrchestraMarketplaceBridgeCertificate = deepFreeze({ payload, payloadDigest, signature });

    await this.persistLineage({
      tenantId,
      instanceId,
      hydratedMid,
      runEpoch,
      issuedAt,
      payloadDigest,
      persisted: {
        bridgeSeq,
        certificateDigest: payloadDigest,
        prevBridgeCertificateDigest,
        lineageDigest,
        prevLineageDigest,
        evidencePackDigest: pack.packDigest,
        registryEntryDigest: registryEntry.registryEntryDigest,
        bridgeRegistryDigest,
        portableModelRefDigest,
        instanceId,
      },
    });

    return { certificate, markdown: renderOrchestraMarketplaceBridgeMarkdown(certificate) };
  }

  private async persistLineage(args: {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly hydratedMid: Awaited<ReturnType<DurableFeedbackDecisionStore["loadTenantState"]>>;
    readonly runEpoch: number;
    readonly issuedAt: string;
    readonly payloadDigest: string;
    readonly persisted: PersistedBridgeEntry;
  }): Promise<void> {
    const { tenantId, instanceId, hydratedMid, runEpoch, issuedAt } = args;
    const latestFeedback = hydratedMid.feedbackEntries[hydratedMid.feedbackEntries.length - 1];
    const latestDecision = hydratedMid.decisionRecords[hydratedMid.decisionRecords.length - 1];

    // Ledger anchor only: metrics are carried forward unchanged from the prior
    // ledger head (or neutral zeros for an empty tenant ledger). The bridge
    // never produces or alters CPU_LIVE measurements.
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedMid.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest:
        hydratedMid.feedbackEntries.length > 0 ? hydratedMid.feedbackHeadDigest : FEEDBACK_LEDGER_GENESIS_DIGEST,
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
      seq: hydratedMid.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: hydratedMid.decisionHeadDigest,
      decisionKind: latestDecision ? latestDecision.payload.decisionKind : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode: latestDecision ? latestDecision.payload.chosenExecutionMode : "BASELINE_SAFE_FALLBACK",
      confidence: latestDecision ? latestDecision.payload.confidence : 0,
      minConfidenceThreshold: latestDecision ? latestDecision.payload.minConfidenceThreshold : 0,
      minEfficiencyRatioFloor: latestDecision ? latestDecision.payload.minEfficiencyRatioFloor : 0,
      observedEfficiencyRatio: latestDecision ? latestDecision.payload.observedEfficiencyRatio : 0,
      safetyTriggers: latestDecision ? latestDecision.payload.safetyTriggers : [],
      rationale: ORCHESTRA_MARKETPLACE_BRIDGE_LINEAGE_MARKER + canonicalJson(args.persisted),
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
      expectedEpoch: hydratedMid.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });
  }

  verifyCertificate(
    certificate: OrchestraMarketplaceBridgeCertificate,
    signingSecret: string
  ): OrchestraMarketplaceBridgeVerificationResult {
    return verifyOrchestraMarketplaceBridgeCertificate(certificate, signingSecret);
  }
}

export function verifyOrchestraMarketplaceBridgeCertificate(
  certificate: OrchestraMarketplaceBridgeCertificate,
  signingSecret: string
): OrchestraMarketplaceBridgeVerificationResult {
  const errors: string[] = [];
  const p = certificate.payload;
  const secret = signingSecret.trim();

  const recomputedPayloadDigest = digestOf(p);
  const payloadDigestMatch = timingSafeHexEqual(recomputedPayloadDigest, certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("Payload digest mismatch (payload tampered).");
  const signatureMatch =
    secret.length > 0 && timingSafeHexEqual(hmacSha256Hex(secret, certificate.payloadDigest), certificate.signature);
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const pack = p.marketplaceEvidencePack;
  const prov = p.orchestraProvenance;
  const evidencePackMatch =
    timingSafeHexEqual(digestOf(evidencePackSealFields(pack)), pack.packDigest) &&
    timingSafeHexEqual(hmacSha256Hex(secret, pack.packDigest), pack.packSignature) &&
    pack.tenantId === p.tenantId &&
    pack.vertical === CLINICAL_ORCHESTRA_VERTICAL &&
    pack.archiveRootDigest === CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST &&
    pack.portableModelRefDigest === p.portableModelRefDigest &&
    pack.stageDigests.length === 4 &&
    pack.stageDigests[0] === prov.stageDigests[0] &&
    pack.stageDigests[1] === prov.stageDigests[1] &&
    pack.stageDigests[2] === prov.stageDigests[2] &&
    pack.stageChainDigest === stageChainDigestOf(pack.stageDigests) &&
    pack.marketplaceReady === true &&
    pack.displayOnly === true &&
    pack.peerVisible === true &&
    safetyBoundaryOk(pack.safetyBoundary);
  if (!evidencePackMatch) errors.push("Marketplace Evidence Pack mismatch (pack tampered).");

  const orchestraProvenanceMatch =
    prov.orchestraContract === CLINICAL_ORCHESTRA_CONTRACT &&
    prov.orchestraCertificateVerified === true &&
    prov.evidencePackVerified === true &&
    prov.evidencePackDigest === pack.packDigest &&
    prov.stageOrder.length === 4 &&
    prov.stageOrder.every((s, i) => s === ORCHESTRA_STAGE_ORDER[i]) &&
    prov.stageDigests.length === 4 &&
    prov.stageChainDigest === stageChainDigestOf(prov.stageDigests) &&
    p.marketplaceRegistryIndexEntry.sourceOrchestraCertificateDigest === prov.orchestraCertificateDigest;
  if (!orchestraProvenanceMatch) errors.push("Orchestra provenance mismatch.");

  const entry = p.marketplaceRegistryIndexEntry;
  const registryEntryMatch =
    timingSafeHexEqual(digestOf(registryEntrySealFields(entry)), entry.registryEntryDigest) &&
    entry.schema === MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA &&
    entry.tenantId === p.tenantId &&
    entry.listingVertical === CLINICAL_ORCHESTRA_VERTICAL &&
    entry.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    entry.verticalsStrictlyIsolated === true &&
    entry.evidencePackDigest === pack.packDigest &&
    entry.packId === pack.packId &&
    entry.selectedNamer === pack.selectedNamer &&
    entry.portableModelRefDigest === p.portableModelRefDigest &&
    entry.archiveRootDigest === CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST &&
    entry.displayOnly === true &&
    entry.peerVisible === true &&
    entry.zeroServerWritesOnMarketplaceView === true &&
    safetyBoundaryOk(entry.safetyBoundary);
  if (!registryEntryMatch) errors.push("Marketplace registry index entry mismatch.");

  const expectedRegistryDigest = bridgeRegistryDigestOf({
    tenantId: p.tenantId,
    registryEntryDigests: [...p.lineage.priorRegistryEntryDigests, entry.registryEntryDigest],
    portableModelRefDigest: p.portableModelRefDigest,
    archiveRootDigest: CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  });
  const bridgeRegistryDigestMatch =
    timingSafeHexEqual(expectedRegistryDigest, p.bridgeRegistryDigest) &&
    timingSafeHexEqual(hmacSha256Hex(secret, p.bridgeRegistryDigest), p.bridgeRegistrySignature) &&
    p.lineage.priorRegistryEntryDigests.length === p.lineage.priorBridgeCount;
  if (!bridgeRegistryDigestMatch) errors.push("Bridge registry digest or signature mismatch.");

  const prof = p.portableModelProfile;
  const portableModelRefMatch =
    timingSafeHexEqual(buildPortableModelProfile().portableModelRefDigest, p.portableModelRefDigest) &&
    prof.portableModelRefDigest === p.portableModelRefDigest &&
    isPortableModelNamer(p.portableModelSelection.selectedNamer);
  if (!portableModelRefMatch) errors.push("Portable Grok/Hy4 model reference mismatch.");

  const archiveRootMatch =
    p.topologicalAnchor.archiveRootDigest === CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST &&
    p.topologicalAnchor.datasetRepo === HF_DATASET_REPO &&
    p.topologicalAnchor.archiveReadOnly === true;
  if (!archiveRootMatch) errors.push("M213 archive root mismatch.");

  const g = p.governanceEnvelope;
  const governanceEnvelopeValid =
    g.governanceAuditPassed === true &&
    g.horizontal === true &&
    g.failClosedGateEnforced === true &&
    g.zeroPhiStored === true &&
    g.nonMedicalAdvice === true &&
    g.humanClinicianSignOffRequired === true &&
    g.autoClinicalOrderExecution === false &&
    g.displayOnlyMarketplaceListing === true &&
    g.zeroServerWritesOnMarketplaceView === true &&
    g.tenantId === p.tenantId &&
    safetyBoundaryOk(g.safetyBoundary);
  if (!governanceEnvelopeValid) errors.push("Horizontal governance envelope invalid.");

  const verticalSeparationValid =
    p.orchestraVertical === CLINICAL_ORCHESTRA_VERTICAL &&
    p.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    p.verticalsStrictlyIsolated === true &&
    p.verticalSeparation.verticalsStrictlyIsolated === true &&
    p.verticalSeparation.clinicalPacksMixedIntoComputeSiliconProof === false &&
    p.verticalSeparation.touchesFrontPage === false;
  if (!verticalSeparationValid) errors.push("Vertical separation violated.");

  const lin = p.lineage;
  const expectedLineage = bridgeLineageDigestOf({
    bridgeSeq: lin.bridgeSeq,
    prevLineageDigest: lin.prevLineageDigest,
    prevBridgeCertificateDigest: lin.prevBridgeCertificateDigest,
    evidencePackDigest: pack.packDigest,
    registryEntryDigest: entry.registryEntryDigest,
    bridgeRegistryDigest: p.bridgeRegistryDigest,
    portableModelRefDigest: p.portableModelRefDigest,
    archiveRootDigest: p.topologicalAnchor.archiveRootDigest,
  });
  const lineageMatch =
    timingSafeHexEqual(expectedLineage, lin.lineageDigest) &&
    lin.bridgeSeq === lin.priorBridgeCount + 1 &&
    lin.priorBridgeCertificateDigests.length === lin.priorBridgeCount &&
    (lin.priorBridgeCount === 0
      ? lin.prevBridgeCertificateDigest === BRIDGE_GENESIS_DIGEST && lin.prevLineageDigest === BRIDGE_GENESIS_DIGEST
      : lin.prevBridgeCertificateDigest === lin.priorBridgeCertificateDigests[lin.priorBridgeCount - 1]) &&
    lin.lineageContinuous === true;
  if (!lineageMatch) errors.push("Bridge lineage mismatch.");

  const safetyBoundaryValid = safetyBoundaryOk(p.safetyBoundary);
  if (!safetyBoundaryValid) errors.push("Safety boundary invalid.");

  const annex = p.virtualSiliconAnnex;
  let annexIsolationValid = true;
  if (annex !== null) {
    const { annexDigest, ...annexSeal } = annex;
    annexIsolationValid =
      annex.substrate === "SIMULATION_ONLY" &&
      annex.evidenceOnly === true &&
      annex.mixedIntoCpuLiveMetrics === false &&
      annex.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
      annex.physicalBoardStatus === "needs real board" &&
      timingSafeHexEqual(digestOf(annexSeal), annexDigest);
  }
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation invalid.");

  const valid =
    payloadDigestMatch &&
    signatureMatch &&
    orchestraProvenanceMatch &&
    evidencePackMatch &&
    registryEntryMatch &&
    bridgeRegistryDigestMatch &&
    portableModelRefMatch &&
    archiveRootMatch &&
    governanceEnvelopeValid &&
    verticalSeparationValid &&
    lineageMatch &&
    safetyBoundaryValid &&
    annexIsolationValid;

  return {
    valid,
    payloadDigestMatch,
    signatureMatch,
    orchestraProvenanceMatch,
    evidencePackMatch,
    registryEntryMatch,
    bridgeRegistryDigestMatch,
    portableModelRefMatch,
    archiveRootMatch,
    governanceEnvelopeValid,
    verticalSeparationValid,
    lineageMatch,
    safetyBoundaryValid,
    annexIsolationValid,
    errors,
  };
}

export function renderOrchestraMarketplaceBridgeMarkdown(
  certificate: OrchestraMarketplaceBridgeCertificate
): string {
  const p = certificate.payload;
  const lines: string[] = [
    "# M224 Orchestra <-> Marketplace Signed Evidence-Pack & Governance Bridge",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Orchestra vertical:** `" + p.orchestraVertical + "` | **Front-page commercial vertical:** `" + p.frontPageCommercialVertical + "`",
    "- **Portable model ref:** `" + p.portableModelRefDigest + "` (selected `" + p.portableModelSelection.selectedNamer + "`)",
    "- **M219 orchestra:** `" + p.orchestraProvenance.orchestraCertificateId + "` | stages " + p.orchestraProvenance.stageOrder.join(" -> "),
    "- **Evidence Pack:** `" + p.marketplaceEvidencePack.packDigest + "` -> registry entry `" + p.marketplaceRegistryIndexEntry.registryEntryDigest + "` (display-only, peer-visible)",
    "- **Bridge registry:** `" + p.bridgeRegistryDigest + "`",
    "- **M213 archive root:** `" + p.topologicalAnchor.archiveRootDigest + "` (" + p.topologicalAnchor.datasetRepo + ", read-only)",
    "- **Lineage:** bridge " + String(p.lineage.bridgeSeq) + " | `" + p.lineage.lineageDigest + "` | M202 epoch " + String(p.lineage.m202EpochBefore) + " -> " + String(p.lineage.m202EpochAfter),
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
