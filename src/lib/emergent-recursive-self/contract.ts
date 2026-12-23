/**
 * M225 - Emergent Recursive self() Sum-of-the-Whole Composer Contract
 * Contract: aethel.emergent-recursive-self/1
 * Certificate schema: aethel.emergent-recursive-self.certificate/1
 *
 * Takes the sum of the whole stack as the emergent recursive self() on CPU_LIVE by
 * composing and cross-verifying 5 live pillars:
 *   1. MEMORY      - M202 SQL cold-restart lineage + M211 zero-leakage experience
 *                    reuse + M213 read-only shiyan-dap/founder-z archive root
 *   2. MODEL       - M218 portable Grok/Hy4 default reference
 *   3. MARKETPLACE - M212 Compute/Silicon Design Network provenance + isolated
 *                    M219 Evidence Pack contract reference (vertical isolation)
 *   4. WORKBENCH   - M215 generalized Workbench commercial utilization
 *   5. ENDOGENOUS_ANT - 5-actor endogenous ANT graph with gate non-override
 *
 * Honesty scope: COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM.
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
  ANT_SCOPE_TAG,
  DEFAULT_PORTABLE_NAMER,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  buildPortableModelProfile,
  isPortableModelNamer,
  type EndogenousAntGraph,
  type PortableModelNamer,
  type PortableModelProfile,
} from "../portable-grok-hy4-ant/contract";
import {
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
} from "../clinical-orchestra/contract";
import { WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT } from "../workbench-commercial-utilization/contract";
import { VERIFIED_EXPERIENCE_REUSE_CONTRACT } from "../verified-experience-reuse/contract";
import { COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT } from "../compute-foundry-design-flywheel/contract";
import { TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT } from "../topological-lineage-integrity/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  timingSafeHexEqual,
};
export type { EndogenousAntGraph, PortableModelNamer, PortableModelProfile };

export const EMERGENT_RECURSIVE_SELF_CONTRACT = "aethel.emergent-recursive-self/1" as const;
export const EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA = "aethel.emergent-recursive-self.certificate/1" as const;
export const EMERGENT_PILLAR_SET_SCHEMA = "aethel.emergent-recursive-self.pillar-set/1" as const;

export const EMERGENT_LINEAGE_GENESIS_DIGEST = "0".repeat(64);

export const EMERGENT_HONESTY_SCOPE = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;
export const PILLAR_DRIFT_DETECTED = "PILLAR_DRIFT_DETECTED" as const;
export const LINEAGE_REPLAY_DETECTED = "LINEAGE_REPLAY_DETECTED" as const;

export type EmergentPillarId = "MEMORY" | "MODEL" | "MARKETPLACE" | "WORKBENCH" | "ENDOGENOUS_ANT";

export const EMERGENT_PILLAR_ORDER: readonly EmergentPillarId[] = Object.freeze([
  "MEMORY",
  "MODEL",
  "MARKETPLACE",
  "WORKBENCH",
  "ENDOGENOUS_ANT",
] as const);

export const ENDOGENOUS_ANT_ACTOR_IDS: readonly string[] = Object.freeze([
  "CONTROL_A",
  "ACTOR_NETWORK_N",
  "WORKBENCH_B",
  "MEMORY_ARCHIVE_M",
  "MARKETPLACE_REGISTRY_K",
] as const);

export interface MemoryPillarBinding {
  readonly pillarId: "MEMORY";
  readonly ledgerContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly experienceReuseContract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly archiveContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly archiveRootDigest: string;
  readonly canonicalArchiveRootDigest: string;
  readonly archiveReadOnly: true;
  readonly huggingFaceWritesExecuted: false;
  readonly m213CertificateDigest: string;
  readonly m213CertificateVerified: boolean;
  readonly m211CertificateDigest: string;
  readonly m211CertificateVerified: boolean;
  readonly m211ZeroTenantLeakagePassed: boolean;
  readonly m211PoolHeadDigest: string;
  readonly m211TotalVerifiedSamples: number;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202DecisionHeadDigestBefore: string;
  readonly coldRestartLineageContinuous: boolean;
  readonly recursiveSelfRootDigest: string;
  readonly verified: boolean;
  readonly pillarDigest: string;
}

export interface ModelPillarBinding {
  readonly pillarId: "MODEL";
  readonly contract: typeof PORTABLE_GROK_HY4_ANT_CONTRACT;
  readonly m218CertificateDigest: string;
  readonly m218CertificateValid: boolean;
  readonly portableModelRefDigest: string;
  readonly canonicalPortableModelRefDigest: string;
  readonly defaultNamer: typeof DEFAULT_PORTABLE_NAMER;
  readonly selectedNamer: PortableModelNamer;
  readonly portableFamily: readonly PortableModelNamer[];
  readonly providerVendorLockIn: false;
  readonly archiveRootDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly m214CertificateDigest: string;
  readonly m214CertificateValid: boolean;
  readonly substrate: "CPU_LIVE";
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly intSortFinalMedianNetImprovementRatio: number | null;
  readonly verified: boolean;
  readonly pillarDigest: string;
}

export interface MarketplacePillarBinding {
  readonly pillarId: "MARKETPLACE";
  readonly designNetworkContract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly orchestraContract: typeof CLINICAL_ORCHESTRA_CONTRACT;
  readonly m212RecordDigest: string;
  readonly m212RecordVerified: boolean;
  readonly designDigest: string;
  readonly parentDesignDigest: string;
  readonly designLineageValid: boolean;
  readonly provenanceUnbroken: boolean;
  readonly foundryArenaSubstrate: "SIMULATION_ONLY";
  readonly foundryArenaMixedIntoCpuLiveMetrics: false;
  readonly m219ReferenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE";
  readonly m219CertificateDigest: string;
  readonly m219CertificateValid: boolean;
  readonly m219IsolatedVertical: typeof CLINICAL_ORCHESTRA_VERTICAL;
  readonly m219FrontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly m219EvidencePackDigest: string;
  readonly m219EvidencePackMarketplaceReady: boolean;
  readonly m219NonMedicalAdvice: boolean;
  readonly m219HumanClinicianSignOffRequired: boolean;
  readonly m219PortableModelRefDigest: string;
  readonly m219ArchiveRootDigest: string;
  readonly isolatedVerticalMixedIntoComputeSilicon: false;
  readonly verified: boolean;
  readonly pillarDigest: string;
}

export interface WorkbenchPillarBinding {
  readonly pillarId: "WORKBENCH";
  readonly contract: typeof WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT;
  readonly m215CertificateDigest: string;
  readonly m215CertificateValid: boolean;
  readonly substrate: "CPU_LIVE";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly fullCostComponents: 6;
  readonly netRegretProtectionEnforced: boolean;
  readonly intSortMedianNetImprovementRatio: number | null;
  readonly verifiedValueFamilies: readonly string[];
  readonly baselineRetainedFamilies: readonly string[];
  readonly aggregateVerifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly archiveRootDigest: string;
  readonly acceptanceGatePassed: boolean;
  readonly acceptanceGateVerdict: string;
  readonly verified: boolean;
  readonly pillarDigest: string;
}

export interface EndogenousAntPillarBinding {
  readonly pillarId: "ENDOGENOUS_ANT";
  readonly contract: typeof PORTABLE_GROK_HY4_ANT_CONTRACT;
  readonly antGraphDigest: string;
  readonly actorIds: readonly string[];
  readonly actorCount: number;
  readonly candidateEdgeCount: number;
  readonly verifiedEdgeCount: number;
  readonly networkDensity: number;
  readonly coordinationGainRatio: number;
  readonly gateNonOverrideInvariant: boolean;
  readonly gateNonOverrideStatement: typeof ANT_GATE_NON_OVERRIDE_INVARIANT;
  readonly scopeTag: typeof ANT_SCOPE_TAG;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly verified: boolean;
  readonly pillarDigest: string;
}

export interface EmergentPillarSet {
  readonly schema: typeof EMERGENT_PILLAR_SET_SCHEMA;
  readonly order: readonly EmergentPillarId[];
  readonly memory: MemoryPillarBinding;
  readonly model: ModelPillarBinding;
  readonly marketplace: MarketplacePillarBinding;
  readonly workbench: WorkbenchPillarBinding;
  readonly endogenousAnt: EndogenousAntPillarBinding;
  readonly pillarSetDigest: string;
}

export interface CrossPillarLink {
  readonly linkId: string;
  readonly from: EmergentPillarId;
  readonly to: EmergentPillarId;
  readonly basis: string;
  readonly verified: boolean;
}

export interface WholeCoherenceSummary {
  readonly honestyScope: typeof EMERGENT_HONESTY_SCOPE;
  readonly pillarCount: 5;
  readonly verifiedPillarCount: number;
  readonly verifiedPillarCoverage: string;
  readonly crossPillarLinks: readonly CrossPillarLink[];
  readonly crossPillarLinkCount: number;
  readonly verifiedCrossPillarLinkCount: number;
  readonly crossPillarLinkRatio: number;
  readonly cpuLiveNetComputeImprovementRatio: number | null;
  readonly cpuLiveWorkbenchIntSortMedianNetImprovementRatio: number | null;
  readonly cpuLiveNetComputeImprovementVerified: boolean;
  readonly isolatedSinglePillarBaseline: 1;
  readonly antCoordinationGainRatio: number;
  readonly compoundingCoherenceRatio: number;
  readonly wholeExceedsIsolatedPillars: boolean;
  readonly gateNonOverrideInvariant: boolean;
  readonly coherenceDigest: string;
}

export interface EmergentLineageLedgerBinding {
  readonly ledgerContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202EpochAfterComposedPillars: number;
  readonly m202FeedbackHeadDigestBefore: string;
  readonly m202DecisionHeadDigestBefore: string;
  readonly m202StorageVerticalId: typeof FRONT_DOOR_VERTICAL;
}

export interface EmergentLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly emergentLineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly ledger: EmergentLineageLedgerBinding;
}

export interface EmergentVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly physicalBoardStatus: "needs real board";
  readonly annexDigest: string;
}

export interface EmergentCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface EmergentRecursiveSelfCertificatePayload {
  readonly schema: typeof EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA;
  readonly contract: typeof EMERGENT_RECURSIVE_SELF_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly honestyScope: typeof EMERGENT_HONESTY_SCOPE;
  readonly pillars: EmergentPillarSet;
  readonly wholeCoherenceSummary: WholeCoherenceSummary;
  readonly emergentWholeDigest: string;
  readonly lineage: EmergentLineage;
  readonly virtualSiliconAnnex: EmergentVirtualSiliconAnnex | null;
  readonly commercialSafety: EmergentCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface EmergentRecursiveSelfCertificate {
  readonly payload: EmergentRecursiveSelfCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface EmergentRecursiveSelfVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly pillarDigestsMatch: boolean;
  readonly pillarSetMatch: boolean;
  readonly pillarDriftDetected: boolean;
  readonly coherenceMatch: boolean;
  readonly emergentWholeDigestMatch: boolean;
  readonly lineageMatch: boolean;
  readonly lineageReplayDetected: boolean;
  readonly verticalSeparationValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly failureCodes: readonly string[];
  readonly errors: readonly string[];
}

export const EMERGENT_RECURSIVE_SELF_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first vertical; the M219 Evidence Pack is bound only as an isolated vertical contract reference and is never mixed into COMPUTE_SILICON metrics.",
  "The emergent recursive self() is the verified sum of the whole stack expressed as a coordination architecture (COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM); no superintelligence capability is claimed.",
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "Every CPU_LIVE paired trial is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting and fail-closed net-regret protection.",
  "Endogenous Actor Network Theory informs Control A; it never overrides M172 bit-exact parity or fail-closed acceptance gates.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function withoutKey(obj: object, key: string): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k !== key) copy[k] = v;
  }
  return copy;
}

export function pillarDigestOf(pillar: { readonly pillarDigest: string }): string {
  return digestOf(withoutKey(pillar, "pillarDigest"));
}

export function pillarSetDigestOf(set: Omit<EmergentPillarSet, "pillarSetDigest">): string {
  return digestOf({
    schema: set.schema,
    order: EMERGENT_PILLAR_ORDER,
    pillarDigests: [
      set.memory.pillarDigest,
      set.model.pillarDigest,
      set.marketplace.pillarDigest,
      set.workbench.pillarDigest,
      set.endogenousAnt.pillarDigest,
    ],
  });
}

export function coherenceDigestOf(summary: WholeCoherenceSummary): string {
  return digestOf(withoutKey(summary, "coherenceDigest"));
}

export interface EmergentWholeDigestFields {
  readonly pillarSetDigest: string;
  readonly coherenceDigest: string;
  readonly selectedNamer: string;
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly runSeq: number;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly m202EpochBefore: number;
  readonly m202DecisionHeadDigestBefore: string;
}

export function emergentWholeDigestOf(f: EmergentWholeDigestFields): string {
  return digestOf({
    contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
    honestyScope: EMERGENT_HONESTY_SCOPE,
    pillarOrder: EMERGENT_PILLAR_ORDER,
    pillarSetDigest: f.pillarSetDigest,
    coherenceDigest: f.coherenceDigest,
    selectedNamer: f.selectedNamer,
    archiveRootDigest: f.archiveRootDigest,
    portableModelRefDigest: f.portableModelRefDigest,
    runSeq: f.runSeq,
    prevLineageDigest: f.prevLineageDigest,
    prevRunCertificateDigest: f.prevRunCertificateDigest,
    m202EpochBefore: f.m202EpochBefore,
    m202DecisionHeadDigestBefore: f.m202DecisionHeadDigestBefore,
  });
}

export function emergentLineageDigestOf(f: {
  readonly runSeq: number;
  readonly emergentWholeDigest: string;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
}): string {
  return digestOf({
    contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
    runSeq: f.runSeq,
    emergentWholeDigest: f.emergentWholeDigest,
    prevLineageDigest: f.prevLineageDigest,
    prevRunCertificateDigest: f.prevRunCertificateDigest,
  });
}
