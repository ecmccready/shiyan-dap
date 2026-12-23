/**
 * M218 - Portable Grok/Hy4 Topological Recursive self() Reference &
 * Endogenous Actor Network Theory (ANT) Contract
 * Contract: aethel.portable-grok-hy4-ant/1
 *
 * Encodes the stack's portable default model reference (Grok / Hy4 / Grok Bot
 * are drop-in namers of y inside A) and anchors it as the topological
 * recursive self() reference to:
 *   Memory      - M213 read-only Hugging Face archive root (shiyan-dap/founder-z,
 *                 archiveRootDigest) + M211 anonymized verified experience pool
 *                 + M202 SQL durable ledger continuity.
 *   Model       - M214 multi-cycle CPU_LIVE recursive self() proof engine.
 *   Marketplace - M212 Reusable Design Network fork-lineage provenance.
 *
 * Endogenous Actor Network Theory (ANT) follows the repo's existing
 * /workbench/control and /workbench/graph invariant: Control A names y,
 * Actor Network N informs A, Workbench B returns z verified by the M172
 * bit-exact oracle. ANT informs A; it never overrides M172 bit-exact parity
 * or fail-closed acceptance gates.
 *
 * Honestly scoped: architectural coordination and compounding verified
 * experience on CPU_LIVE, tagged
 * COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound,
 * or Hugging Face write mutations.
 */
import type { Namer } from "../closed-loop";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type HfArchiveResolutionMode,
  type HfArchiveResolutionRequest,
  type RecursiveSelfGlobalCertificate,
  type RecursiveSelfVirtualSiliconAnnex,
} from "../recursive-self-global-proof/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
};
export type {
  CpuFamilyId,
  FlywheelDesignLicenseId,
  HfArchiveResolutionMode,
  HfArchiveResolutionRequest,
  Namer,
  RecursiveSelfGlobalCertificate,
  RecursiveSelfVirtualSiliconAnnex,
};

export const PORTABLE_GROK_HY4_ANT_CONTRACT = "aethel.portable-grok-hy4-ant/1" as const;

export const PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA =
  "aethel.portable-grok-hy4-ant.certificate/1" as const;

export const PORTABLE_MODEL_PROFILE_SCHEMA = "aethel.portable-grok-hy4-ant.model-profile/1" as const;

export const ENDOGENOUS_ANT_GRAPH_SCHEMA = "aethel.portable-grok-hy4-ant.ant-graph/1" as const;

export const ANT_LINEAGE_GENESIS_DIGEST = "0".repeat(64);

/** Portable default model namer, matching /loop and /api/loop/step (default "grok_bot"). */
export const DEFAULT_PORTABLE_NAMER = "grok_bot" as const;

/** Portable model family: drop-in namers of y inside A (matches src/app/loop/page.tsx). */
export const PORTABLE_MODEL_FAMILY: readonly PortableModelNamer[] = Object.freeze([
  "grok_fast",
  "hy4_deep",
  "grok_bot",
] as const);

/** All namers accepted by /api/loop/step; "operator" is a human namer, not a portable model. */
export const LOOP_STEP_NAMERS: readonly Namer[] = Object.freeze([
  "grok_fast",
  "hy4_deep",
  "grok_bot",
  "operator",
] as const);

export const PORTABLE_NAMER_CONVENTION =
  "Grok / Hy4 / Grok Bot are drop-in namers of y inside A" as const;

export const ANT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG =
  "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export type PortableModelNamer = Extract<Namer, "grok_fast" | "hy4_deep" | "grok_bot">;

export interface PortableModelProfileSealFields {
  readonly schema: typeof PORTABLE_MODEL_PROFILE_SCHEMA;
  readonly defaultNamer: typeof DEFAULT_PORTABLE_NAMER;
  readonly portableFamily: readonly PortableModelNamer[];
  readonly convention: typeof PORTABLE_NAMER_CONVENTION;
  readonly providerVendorLockIn: false;
  readonly zeroExternalSecretRequiredForManifest: true;
  readonly namerRole: "NAMES_Y_INSIDE_CONTROL_A_ONLY";
  readonly verificationGateDependsOnNamer: false;
  readonly fallbackSemantics: PortableModelFallbackSemantics;
}

export interface PortableModelFallbackSemantics {
  readonly omittedNamer: "DEFAULT_TO_GROK_BOT";
  readonly unsupportedNamer: "REJECT_400_INVALID_NAMER";
  readonly adapterUnavailable: "ANY_COMPATIBLE_MODEL_ADAPTER_MAY_DROP_IN_WITHOUT_ALTERING_VERIFICATION_GATE";
  readonly modelOutputAuthority: "ADVISORY_NAMING_ONLY_M172_ORACLE_AND_ACCEPTANCE_GATES_DECIDE";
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

export type AntActorId =
  | "CONTROL_A"
  | "ACTOR_NETWORK_N"
  | "WORKBENCH_B"
  | "MEMORY_ARCHIVE_M"
  | "MARKETPLACE_REGISTRY_K";

export interface AntActor {
  readonly actorId: AntActorId;
  readonly label: string;
  readonly role: string;
  readonly stackBinding: string;
  readonly bindingDigest: string;
}

export type AntEdgeKind =
  | "NAMES_Y"
  | "PROPOSES_NEXT_Y"
  | "INFORMS_CONTEXT"
  | "EXECUTES_PAIRED_CPU_LIVE"
  | "VERIFIES_BIT_EXACT"
  | "RECORDS_VERIFIED_OUTCOME"
  | "SUPPLIES_VERIFIED_PRIOR"
  | "ANCHORS_ARCHIVE_ROOT"
  | "PUBLISHES_DESIGN_PROVENANCE"
  | "REFERENCES_DESIGN_LINEAGE";

export interface AntEdge {
  readonly edgeId: string;
  readonly from: AntActorId;
  readonly to: AntActorId;
  readonly kind: AntEdgeKind;
  readonly verified: boolean;
  readonly evidenceDigest: string;
}

export interface AntMissingEdgeProposal {
  readonly proposalId: string;
  readonly from: AntActorId;
  readonly to: AntActorId;
  readonly rationale: string;
  readonly status: "PROPOSED_NOT_VERIFIED";
  readonly overridesGate: false;
}

export interface WorkbenchNetworkEffect {
  readonly actorCount: number;
  readonly candidateEdgeCount: number;
  readonly verifiedEdgeCount: number;
  readonly missingEdgeProposals: number;
  readonly networkDensity: number;
  readonly priorVerifiedEdgeCount: number | null;
  readonly verifiedEdgeDelta: number;
  readonly cpuLiveVerifiedValueFamilyCount: number;
  readonly cpuLiveIntSortMedianNetImprovementRatio: number | null;
  readonly coordinationGainRatio: number;
  readonly coordinationGainBasis: "CPU_LIVE_MEAN_MEDIAN_NET_IMPROVEMENT_RATIO_FINAL_RECURSIVE_CYCLE";
  readonly gateNonOverrideInvariant: true;
  readonly gateNonOverrideStatement: typeof ANT_GATE_NON_OVERRIDE_INVARIANT;
  readonly scopeTag: typeof ANT_SCOPE_TAG;
}

export interface EndogenousAntGraphSealFields {
  readonly schema: typeof ENDOGENOUS_ANT_GRAPH_SCHEMA;
  readonly actors: readonly AntActor[];
  readonly edges: readonly AntEdge[];
  readonly missingEdgeProposals: readonly AntMissingEdgeProposal[];
  readonly networkEffect: WorkbenchNetworkEffect;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
  readonly recursiveSelfRootDigest: string;
}

export interface EndogenousAntGraph extends EndogenousAntGraphSealFields {
  readonly antGraphDigest: string;
}

export interface PortableRecursiveSelfAnchor {
  readonly recursiveSelfContract: typeof RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT;
  readonly m214CertificateDigest: string;
  readonly m214CertificateValid: boolean;
  readonly m214RunSeq: number;
  readonly archiveRootDigest: string;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly hfAnchorContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly archiveReadOnly: true;
  readonly archiveResolutionMode: HfArchiveResolutionMode;
  readonly memoryPillarDigest: string;
  readonly modelPillarDigest: string;
  readonly marketplacePillarDigest: string;
  readonly triPillarDigest: string;
  readonly marketplaceDesignProvenanceDigest: string;
  readonly marketplaceDesignDigest: string;
  readonly marketplaceForkDepth: number;
  readonly marketplaceLineageValid: boolean;
  readonly cycleCount: number;
  readonly finalRecursiveSelfDigest: string;
  readonly chainContinuous: boolean;
  readonly substrate: "CPU_LIVE";
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly fullCostComponents: 6;
  readonly netRegretProtectedAcrossCycles: boolean;
  readonly intSortFinalMedianNetImprovementRatio: number | null;
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly calibrationTrajectoryStatus: string;
  readonly m211ZeroTenantLeakagePassed: boolean;
  readonly recursiveSelfRootDigest: string;
  readonly m214Certificate: RecursiveSelfGlobalCertificate;
}

export interface PortableAntLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly lineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly priorVerifiedEdgeCount: number | null;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
}

export interface PortableAntCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface PortableGrokHy4AntCertificatePayload {
  readonly schema: typeof PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA;
  readonly contract: typeof PORTABLE_GROK_HY4_ANT_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly portableModelProfile: PortableModelProfile;
  readonly portableModelSelection: PortableModelSelection;
  readonly recursiveSelfAnchor: PortableRecursiveSelfAnchor;
  readonly endogenousAntGraph: EndogenousAntGraph;
  readonly lineage: PortableAntLineage;
  readonly virtualSiliconAnnex: RecursiveSelfVirtualSiliconAnnex | null;
  readonly commercialSafety: PortableAntCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface PortableGrokHy4AntCertificate {
  readonly payload: PortableGrokHy4AntCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface PortableGrokHy4AntVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly portableModelRefMatch: boolean;
  readonly recursiveSelfAnchorMatch: boolean;
  readonly antGraphMatch: boolean;
  readonly lineageMatch: boolean;
  readonly gateNonOverrideValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const PORTABLE_GROK_HY4_ANT_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The portable Grok/Hy4 model reference names y inside Control A only; it is advisory and provider-portable, and never alters the M172 bit-exact oracle or fail-closed acceptance gates.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "Endogenous Actor Network Theory models architectural coordination and compounding verified experience on CPU_LIVE; it is not a claim of achieved general superintelligence.",
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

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

export function antGraphSealFields(g: EndogenousAntGraphSealFields): EndogenousAntGraphSealFields {
  return {
    schema: g.schema,
    actors: g.actors,
    edges: g.edges,
    missingEdgeProposals: g.missingEdgeProposals,
    networkEffect: g.networkEffect,
    portableModelRefDigest: g.portableModelRefDigest,
    archiveRootDigest: g.archiveRootDigest,
    recursiveSelfRootDigest: g.recursiveSelfRootDigest,
  };
}

export function isPortableModelNamer(value: string): value is PortableModelNamer {
  return (PORTABLE_MODEL_FAMILY as readonly string[]).includes(value);
}

export function omitField(
  obj: Readonly<Record<string, unknown>>,
  key: string
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj)) {
    if (k !== key) out[k] = obj[k];
  }
  return out;
}
