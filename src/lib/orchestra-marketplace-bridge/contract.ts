/**
 * M224 - Orchestra <-> Marketplace Signed Evidence-Pack & Governance Bridge Contract
 * Contract: aethel.orchestra-marketplace-bridge/1
 *
 * Executes the M219 Grok-bot orchestra (KNOW -> KNOW_HOW -> SHOW -> DO) for the
 * isolated vertical CLINICAL_ERROR_REDUCTION, verifies the M219 certificate and
 * its Marketplace Evidence Pack, and indexes a peer-visible, display-only
 * Marketplace registry entry that is bridged under horizontal Telemetry /
 * Governance audit. Compute/Silicon (COMPUTE_SILICON) remains the sole
 * front-page commercial first vertical; clinical evidence packs are never mixed
 * into COMPUTE_SILICON commercial proof metrics.
 *
 * Cross-references the read-only M213 Hugging Face archive root
 * (shiyan-dap/founder-z) and the canonical portable Grok/Hy4 model reference.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound,
 * Hugging Face write, marketplace write, or clinical-order mutations.
 */
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_SAFETY_BOUNDARY,
  CLINICAL_SAFETY_DISCLAIMER,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  timingSafeHexEqual,
  type ClinicalOrchestraCertificate,
  type ClinicalSafetyBoundary,
  type MarketplaceEvidencePack,
  type PortableModelNamer,
  type PortableModelProfile,
  type PortableModelSelection,
} from "../clinical-orchestra/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_SAFETY_BOUNDARY,
  CLINICAL_SAFETY_DISCLAIMER,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  timingSafeHexEqual,
};
export type {
  ClinicalOrchestraCertificate,
  ClinicalSafetyBoundary,
  MarketplaceEvidencePack,
  PortableModelNamer,
  PortableModelProfile,
  PortableModelSelection,
};

export const ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT = "aethel.orchestra-marketplace-bridge/1" as const;
export const ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA =
  "aethel.orchestra-marketplace-bridge.certificate/1" as const;
export const MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA =
  "aethel.orchestra-marketplace-bridge.registry-index-entry/1" as const;
export const BRIDGE_GOVERNANCE_ENVELOPE_SCHEMA =
  "aethel.orchestra-marketplace-bridge.governance-envelope/1" as const;

export const BRIDGE_GENESIS_DIGEST = "0".repeat(64);

export const BRIDGE_VERTICAL_SEPARATION_STATEMENT =
  "Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first vertical; CLINICAL_ERROR_REDUCTION Evidence Packs are indexed in an isolated, display-only Marketplace registry and are never mixed into COMPUTE_SILICON commercial proof metrics." as const;

export const BRIDGE_MARKETPLACE_VIEW_STATEMENT =
  "Marketplace listings are display-only and peer-visible; viewing the Marketplace performs zero server writes and never executes clinical orders." as const;

export interface BridgeVerticalSeparation {
  readonly orchestraVertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly verticalsStrictlyIsolated: true;
  readonly clinicalPacksMixedIntoComputeSiliconProof: false;
  readonly touchesFrontPage: false;
  readonly statement: typeof BRIDGE_VERTICAL_SEPARATION_STATEMENT;
}

export const BRIDGE_VERTICAL_SEPARATION: BridgeVerticalSeparation = Object.freeze({
  orchestraVertical: CLINICAL_ORCHESTRA_VERTICAL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  verticalsStrictlyIsolated: true,
  clinicalPacksMixedIntoComputeSiliconProof: false,
  touchesFrontPage: false,
  statement: BRIDGE_VERTICAL_SEPARATION_STATEMENT,
});

export interface BridgeGovernanceEnvelope {
  readonly schema: typeof BRIDGE_GOVERNANCE_ENVELOPE_SCHEMA;
  readonly governanceContract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly governanceEventId: string;
  readonly sourceGovernanceEventId: string;
  readonly tenantId: string;
  readonly horizontal: true;
  readonly governanceAuditPassed: true;
  readonly failClosedGateEnforced: true;
  readonly zeroPhiStored: true;
  readonly nonMedicalAdvice: true;
  readonly humanClinicianSignOffRequired: true;
  readonly autoClinicalOrderExecution: false;
  readonly displayOnlyMarketplaceListing: true;
  readonly zeroServerWritesOnMarketplaceView: true;
  readonly safetyBoundary: ClinicalSafetyBoundary;
}

export interface MarketplaceRegistryIndexEntrySealFields {
  readonly schema: typeof MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA;
  readonly registryEntryId: string;
  readonly tenantId: string;
  readonly listingVertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly verticalsStrictlyIsolated: true;
  readonly packId: string;
  readonly evidencePackDigest: string;
  readonly sourceOrchestraCertificateDigest: string;
  readonly caseRef: string;
  readonly selectedNamer: PortableModelNamer;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly displayOnly: true;
  readonly peerVisible: true;
  readonly marketplaceReady: true;
  readonly zeroServerWritesOnMarketplaceView: true;
  readonly governanceAuditPassed: true;
  readonly safetyBoundary: ClinicalSafetyBoundary;
}

export interface MarketplaceRegistryIndexEntry extends MarketplaceRegistryIndexEntrySealFields {
  readonly registryEntryDigest: string;
}

export interface BridgeOrchestraProvenance {
  readonly orchestraContract: typeof CLINICAL_ORCHESTRA_CONTRACT;
  readonly orchestraCertificateId: string;
  readonly orchestraCertificateDigest: string;
  readonly orchestraCertificateVerified: true;
  readonly stageOrder: typeof ORCHESTRA_STAGE_ORDER;
  readonly stageDigests: readonly string[];
  readonly stageChainDigest: string;
  readonly evidencePackSchema: typeof MARKETPLACE_EVIDENCE_PACK_SCHEMA;
  readonly evidencePackDigest: string;
  readonly evidencePackVerified: true;
  readonly orchestraRunSeq: number;
  readonly orchestraLineageDigest: string;
}

export interface BridgeTopologicalAnchorRef {
  readonly hfAnchorContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly archiveRootDigest: string;
  readonly archiveReadOnly: true;
}

export interface BridgeLineage {
  readonly bridgeSeq: number;
  readonly prevBridgeCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly lineageDigest: string;
  readonly priorBridgeCount: number;
  readonly priorBridgeCertificateDigests: readonly string[];
  readonly priorRegistryEntryDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202StorageVerticalId: typeof FRONT_DOOR_VERTICAL;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
}

export interface BridgeVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly physicalBoardStatus: "needs real board";
  readonly annexDigest: string;
}

export interface BridgeCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly marketplaceWritesExecuted: false;
  readonly clinicalOrderExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface OrchestraMarketplaceBridgeCertificatePayload {
  readonly schema: typeof ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA;
  readonly contract: typeof ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly orchestraVertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly verticalsStrictlyIsolated: true;
  readonly verticalSeparation: BridgeVerticalSeparation;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly portableModelProfile: PortableModelProfile;
  readonly portableModelSelection: PortableModelSelection;
  readonly portableModelRefDigest: string;
  readonly orchestraProvenance: BridgeOrchestraProvenance;
  readonly marketplaceEvidencePack: MarketplaceEvidencePack;
  readonly marketplaceRegistryIndexEntry: MarketplaceRegistryIndexEntry;
  readonly bridgeRegistryDigest: string;
  readonly bridgeRegistrySignature: string;
  readonly governanceEnvelope: BridgeGovernanceEnvelope;
  readonly topologicalAnchor: BridgeTopologicalAnchorRef;
  readonly lineage: BridgeLineage;
  readonly virtualSiliconAnnex: BridgeVirtualSiliconAnnex | null;
  readonly safetyBoundary: ClinicalSafetyBoundary;
  readonly commercialSafety: BridgeCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface OrchestraMarketplaceBridgeCertificate {
  readonly payload: OrchestraMarketplaceBridgeCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface OrchestraMarketplaceBridgeVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly orchestraProvenanceMatch: boolean;
  readonly evidencePackMatch: boolean;
  readonly registryEntryMatch: boolean;
  readonly bridgeRegistryDigestMatch: boolean;
  readonly portableModelRefMatch: boolean;
  readonly archiveRootMatch: boolean;
  readonly governanceEnvelopeValid: boolean;
  readonly verticalSeparationValid: boolean;
  readonly lineageMatch: boolean;
  readonly safetyBoundaryValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly errors: readonly string[];
}

export const ORCHESTRA_MARKETPLACE_BRIDGE_SCOPE_LIMITS: readonly string[] = Object.freeze([
  BRIDGE_VERTICAL_SEPARATION_STATEMENT,
  BRIDGE_MARKETPLACE_VIEW_STATEMENT,
  "Decision-support evidence only; not medical advice; not a clinical deployment; human clinician sign-off is required and no clinical order is auto-executed.",
  "Only structured, de-identified opaque case references and codes are accepted; zero PHI is stored.",
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function registryEntrySealFields(
  e: MarketplaceRegistryIndexEntrySealFields
): MarketplaceRegistryIndexEntrySealFields {
  return {
    schema: e.schema,
    registryEntryId: e.registryEntryId,
    tenantId: e.tenantId,
    listingVertical: e.listingVertical,
    frontPageCommercialVertical: e.frontPageCommercialVertical,
    verticalsStrictlyIsolated: e.verticalsStrictlyIsolated,
    packId: e.packId,
    evidencePackDigest: e.evidencePackDigest,
    sourceOrchestraCertificateDigest: e.sourceOrchestraCertificateDigest,
    caseRef: e.caseRef,
    selectedNamer: e.selectedNamer,
    portableModelRefDigest: e.portableModelRefDigest,
    archiveRootDigest: e.archiveRootDigest,
    datasetRepo: e.datasetRepo,
    displayOnly: e.displayOnly,
    peerVisible: e.peerVisible,
    marketplaceReady: e.marketplaceReady,
    zeroServerWritesOnMarketplaceView: e.zeroServerWritesOnMarketplaceView,
    governanceAuditPassed: e.governanceAuditPassed,
    safetyBoundary: e.safetyBoundary,
  };
}

export function bridgeRegistryDigestOf(fields: {
  readonly tenantId: string;
  readonly registryEntryDigests: readonly string[];
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
}): string {
  return digestOf({
    schema: MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA,
    tenantId: fields.tenantId,
    registryEntryDigests: fields.registryEntryDigests,
    portableModelRefDigest: fields.portableModelRefDigest,
    archiveRootDigest: fields.archiveRootDigest,
    displayOnly: true,
  });
}

export function bridgeLineageDigestOf(fields: {
  readonly bridgeSeq: number;
  readonly prevLineageDigest: string;
  readonly prevBridgeCertificateDigest: string;
  readonly evidencePackDigest: string;
  readonly registryEntryDigest: string;
  readonly bridgeRegistryDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
}): string {
  return digestOf({
    bridgeSeq: fields.bridgeSeq,
    prevLineageDigest: fields.prevLineageDigest,
    prevBridgeCertificateDigest: fields.prevBridgeCertificateDigest,
    evidencePackDigest: fields.evidencePackDigest,
    registryEntryDigest: fields.registryEntryDigest,
    bridgeRegistryDigest: fields.bridgeRegistryDigest,
    portableModelRefDigest: fields.portableModelRefDigest,
    archiveRootDigest: fields.archiveRootDigest,
  });
}
