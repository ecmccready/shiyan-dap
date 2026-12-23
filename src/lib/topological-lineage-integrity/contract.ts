/**
 * M222 - Cross-Surface Topological Lineage Integrity Hardening Contract
 * Contract: aethel.topological-lineage-integrity/1
 * Certificate schema: aethel.topological-lineage-integrity.certificate/1
 *
 * Cross-verifies and cryptographically binds 4 live stack anchors:
 *   1. M213 read-only Hugging Face archive root (shiyan-dap/founder-z)
 *   2. M214 multi-cycle CPU_LIVE recursive self() proof
 *   3. M218 portable Grok/Hy4 & endogenous ANT reference
 *   4. M219 Clinical Error Reduction orchestra contract reference (isolated vertical)
 *
 * Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first
 * vertical; the M219 reference is bound as a read-through contract reference and
 * its isolated vertical is never mixed into COMPUTE_SILICON.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound or
 * Hugging Face write mutations.
 */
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
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
} from "../recursive-self-global-proof/contract";
import {
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  buildPortableModelProfile,
  type EndogenousAntGraph,
  type PortableModelProfile,
  type PortableRecursiveSelfAnchor,
} from "../portable-grok-hy4-ant/contract";
import {
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  ORCHESTRA_STAGE_ORDER,
  type ClinicalSafetyBoundary,
} from "../clinical-orchestra/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CORE_VALUE_METRIC,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
};
export type {
  ClinicalSafetyBoundary,
  EndogenousAntGraph,
  PortableModelProfile,
  PortableRecursiveSelfAnchor,
};

export const TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT = "aethel.topological-lineage-integrity/1" as const;
export const TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA =
  "aethel.topological-lineage-integrity.certificate/1" as const;
export const TOPOLOGICAL_ANCHOR_BINDING_SCHEMA = "aethel.topological-lineage-integrity.anchor-binding/1" as const;

export const LINEAGE_INTEGRITY_GENESIS_DIGEST = "0".repeat(64);

export const ANCHOR_DRIFT_DETECTED = "ANCHOR_DRIFT_DETECTED" as const;
export const LINEAGE_REPLAY_DETECTED = "LINEAGE_REPLAY_DETECTED" as const;

export type TopologicalAnchorId = "M213_HF_ARCHIVE_ROOT" | "M214_RECURSIVE_SELF" | "M218_PORTABLE_GROK_HY4_ANT" | "M219_CLINICAL_ORCHESTRA_REFERENCE";

export const TOPOLOGICAL_ANCHOR_ORDER: readonly TopologicalAnchorId[] = Object.freeze([
  "M213_HF_ARCHIVE_ROOT",
  "M214_RECURSIVE_SELF",
  "M218_PORTABLE_GROK_HY4_ANT",
  "M219_CLINICAL_ORCHESTRA_REFERENCE",
] as const);

export interface M213AnchorBinding {
  readonly anchorId: "M213_HF_ARCHIVE_ROOT";
  readonly contract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly archiveRootDigest: string;
  readonly canonicalArchiveRootDigest: string;
  readonly archiveReadOnly: true;
  readonly huggingFaceWritesExecuted: false;
  readonly observedByM214: string;
  readonly observedByM218: string;
  readonly observedByM219: string;
  readonly anchorDigest: string;
}

export interface M214AnchorBinding {
  readonly anchorId: "M214_RECURSIVE_SELF";
  readonly contract: typeof RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT;
  readonly m214CertificateDigest: string;
  readonly m214CertificateValid: boolean;
  readonly m214RunSeq: number;
  readonly recursiveSelfRootDigest: string;
  readonly finalRecursiveSelfDigest: string;
  readonly triPillarDigest: string;
  readonly chainContinuous: boolean;
  readonly cycleCount: number;
  readonly substrate: "CPU_LIVE";
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly fullCostComponents: 6;
  readonly netRegretProtectedAcrossCycles: boolean;
  readonly intSortFinalMedianNetImprovementRatio: number | null;
  readonly verifiedValueFamilies: readonly string[];
  readonly baselineRetainedFamilies: readonly string[];
  readonly anchorDigest: string;
}

export interface M218AnchorBinding {
  readonly anchorId: "M218_PORTABLE_GROK_HY4_ANT";
  readonly contract: typeof PORTABLE_GROK_HY4_ANT_CONTRACT;
  readonly m218CertificateDigest: string;
  readonly m218CertificateValid: boolean;
  readonly m218RunSeq: number;
  readonly portableModelRefDigest: string;
  readonly canonicalPortableModelRefDigest: string;
  readonly defaultNamer: "grok_bot";
  readonly selectedNamer: string;
  readonly antGraphDigest: string;
  readonly antActorCount: number;
  readonly antVerifiedEdgeCount: number;
  readonly gateNonOverrideInvariant: boolean;
  readonly boundM214CertificateDigest: string;
  readonly boundRecursiveSelfRootDigest: string;
  readonly anchorDigest: string;
}

export interface M219AnchorBinding {
  readonly anchorId: "M219_CLINICAL_ORCHESTRA_REFERENCE";
  readonly contract: typeof CLINICAL_ORCHESTRA_CONTRACT;
  readonly referenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE";
  readonly m219CertificateDigest: string;
  readonly m219CertificateValid: boolean;
  readonly m219RunSeq: number;
  readonly vertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly stageOrder: readonly string[];
  readonly stageChainDigest: string;
  readonly evidencePackDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
  readonly gateNonOverrideInvariant: boolean;
  readonly safetyBoundary: ClinicalSafetyBoundary;
  readonly anchorDigest: string;
}

export interface TopologicalAnchorBindings {
  readonly schema: typeof TOPOLOGICAL_ANCHOR_BINDING_SCHEMA;
  readonly m213: M213AnchorBinding;
  readonly m214: M214AnchorBinding;
  readonly m218: M218AnchorBinding;
  readonly m219: M219AnchorBinding;
}

export interface CrossSurfaceConsistency {
  readonly archiveRootConsistent: boolean;
  readonly portableModelRefConsistent: boolean;
  readonly recursiveSelfConsistent: boolean;
  readonly verticalSeparationConsistent: boolean;
  readonly allAnchorDigestsValid: boolean;
  readonly cpuLiveParityVerified: boolean;
  readonly gateNonOverridePreserved: boolean;
}

export interface TopologicalLineageLedgerBinding {
  readonly ledgerContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202EpochAfterComposedAnchors: number;
  readonly m202FeedbackHeadDigestBefore: string;
  readonly m202DecisionHeadDigestBefore: string;
  readonly m202FeedbackHeadDigestComposed: string;
  readonly m202DecisionHeadDigestComposed: string;
  readonly m202StorageVerticalId: typeof FRONT_DOOR_VERTICAL;
}

export interface TopologicalLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly crossSurfaceLineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly ledger: TopologicalLineageLedgerBinding;
}

export interface TopologicalVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly physicalBoardStatus: "needs real board";
  readonly annexDigest: string;
}

export interface TopologicalCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface TopologicalIntegrityCertificatePayload {
  readonly schema: typeof TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA;
  readonly contract: typeof TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly anchors: TopologicalAnchorBindings;
  readonly anchorSetDigest: string;
  readonly consistency: CrossSurfaceConsistency;
  readonly lineage: TopologicalLineage;
  readonly virtualSiliconAnnex: TopologicalVirtualSiliconAnnex | null;
  readonly commercialSafety: TopologicalCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface TopologicalIntegrityCertificate {
  readonly payload: TopologicalIntegrityCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface TopologicalIntegrityVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly anchorDigestsMatch: boolean;
  readonly anchorSetMatch: boolean;
  readonly anchorDriftDetected: boolean;
  readonly crossSurfaceLineageMatch: boolean;
  readonly lineageReplayDetected: boolean;
  readonly consistencyValid: boolean;
  readonly verticalSeparationValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly failureCodes: readonly string[];
  readonly errors: readonly string[];
}

export interface AnchorExpectations {
  readonly archiveRootDigest?: string;
  readonly portableModelRefDigest?: string;
  readonly recursiveSelfRootDigest?: string;
}

export const TOPOLOGICAL_LINEAGE_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first vertical; the M219 Clinical Error Reduction orchestra is bound only as an isolated vertical contract reference.",
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "Every recursive cycle is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting and fail-closed net-regret protection.",
  "Endogenous Actor Network Theory informs Control A; it never overrides M172 bit-exact parity or fail-closed acceptance gates.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

type WithoutDigest<T extends { readonly anchorDigest: string }> = Omit<T, "anchorDigest">;

export function anchorDigestOf<T extends { readonly anchorDigest: string }>(a: T): string {
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(a)) {
    if (k !== "anchorDigest") copy[k] = v;
  }
  return digestOf(copy as WithoutDigest<T>);
}

export function anchorSetDigestOf(anchors: TopologicalAnchorBindings): string {
  return digestOf({
    schema: anchors.schema,
    order: TOPOLOGICAL_ANCHOR_ORDER,
    anchorDigests: [
      anchors.m213.anchorDigest,
      anchors.m214.anchorDigest,
      anchors.m218.anchorDigest,
      anchors.m219.anchorDigest,
    ],
  });
}

export function crossSurfaceLineageDigestOf(fields: {
  readonly runSeq: number;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly anchorSetDigest: string;
  readonly archiveRootDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly m219CertificateDigest: string;
  readonly m202EpochBefore: number;
  readonly m202DecisionHeadDigestBefore: string;
}): string {
  return digestOf({
    contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
    runSeq: fields.runSeq,
    prevLineageDigest: fields.prevLineageDigest,
    prevRunCertificateDigest: fields.prevRunCertificateDigest,
    anchorSetDigest: fields.anchorSetDigest,
    archiveRootDigest: fields.archiveRootDigest,
    recursiveSelfRootDigest: fields.recursiveSelfRootDigest,
    portableModelRefDigest: fields.portableModelRefDigest,
    m219CertificateDigest: fields.m219CertificateDigest,
    m202EpochBefore: fields.m202EpochBefore,
    m202DecisionHeadDigestBefore: fields.m202DecisionHeadDigestBefore,
  });
}
