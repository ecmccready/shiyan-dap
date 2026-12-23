/**
 * M226 - Workbench Network-Effect & Endogenous ANT Infusion Engine Contract
 * Contract: aethel.workbench-network-effect/1
 * Certificate schema: aethel.workbench-network-effect.certificate/1
 *
 * Infuses the emergent recursive self() stack into the Workbench network-effect graph:
 *   Memory      - M213 read-only Hugging Face archive root (shiyan-dap/founder-z)
 *                 + M211 zero-leakage verified experience + M202 SQL cold-restart lineage
 *   Model       - M214 multi-cycle CPU_LIVE recursive self() proof, named by the
 *                 M218 portable Grok/Hy4 default model reference
 *   Workbench   - M215 Workbench commercial utilization (M212 Design Network provenance)
 *   Lineage     - M222 cross-surface topological lineage integrity
 *   Endogenous ANT - 5 actors: Control A, Actor Network N, Workbench B,
 *                 Memory Archive M, Marketplace Registry K
 *
 * Endogenous Actor Network Theory informs Control A; it never overrides M172
 * bit-exact parity or fail-closed acceptance gates.
 *
 * Honestly scoped: COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM.
 * Compute/Silicon (COMPUTE_SILICON) remains the commercial first vertical.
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
  ANT_SCOPE_TAG,
  DEFAULT_PORTABLE_NAMER,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  buildPortableModelProfile,
  isPortableModelNamer,
  type AntActor,
  type AntActorId,
  type AntEdge,
  type AntEdgeKind,
  type EndogenousAntGraph,
  type PortableModelNamer,
  type PortableModelProfile,
} from "../portable-grok-hy4-ant/contract";
import { FRONT_PAGE_COMMERCIAL_VERTICAL } from "../clinical-orchestra/contract";
import { WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT } from "../workbench-commercial-utilization/contract";
import { VERIFIED_EXPERIENCE_REUSE_CONTRACT } from "../verified-experience-reuse/contract";
import { COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT } from "../compute-foundry-design-flywheel/contract";
import { TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT } from "../topological-lineage-integrity/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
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
export type { AntActor, AntActorId, AntEdge, AntEdgeKind, EndogenousAntGraph, PortableModelNamer, PortableModelProfile };

export const WORKBENCH_NETWORK_EFFECT_CONTRACT = "aethel.workbench-network-effect/1" as const;
export const WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA = "aethel.workbench-network-effect.certificate/1" as const;
export const WORKBENCH_NETWORK_EFFECT_GRAPH_SCHEMA = "aethel.workbench-network-effect.graph/1" as const;
export const EMERGENT_SELF_INFUSION_SCHEMA = "aethel.workbench-network-effect.emergent-self-infusion/1" as const;

export const NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST = "0".repeat(64);

export const NETWORK_EFFECT_SCOPE_TAG = ANT_SCOPE_TAG;

export const NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT and Workbench network-effect signals inform A; they never override M172 bit-exact parity or fail-closed acceptance gates" as const;

export const NETWORK_EFFECT_CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const LINEAGE_REPLAY_DETECTED = "LINEAGE_REPLAY_DETECTED" as const;

export const ENDOGENOUS_ANT_ACTOR_IDS: readonly AntActorId[] = Object.freeze([
  "CONTROL_A",
  "ACTOR_NETWORK_N",
  "WORKBENCH_B",
  "MEMORY_ARCHIVE_M",
  "MARKETPLACE_REGISTRY_K",
] as const);

export const ENDOGENOUS_ANT_ACTOR_LABELS: readonly string[] = Object.freeze([
  "Control A",
  "Actor Network N",
  "Workbench B",
  "Memory Archive M",
  "Marketplace Registry K",
] as const);

export type EmergentSelfSourceId =
  | "M213_HF_ARCHIVE_ROOT"
  | "M214_RECURSIVE_SELF"
  | "M215_WORKBENCH_COMMERCIAL_UTILIZATION"
  | "M218_PORTABLE_GROK_HY4_ANT"
  | "M222_TOPOLOGICAL_LINEAGE_INTEGRITY";

export const EMERGENT_SELF_SOURCE_ORDER: readonly EmergentSelfSourceId[] = Object.freeze([
  "M213_HF_ARCHIVE_ROOT",
  "M214_RECURSIVE_SELF",
  "M215_WORKBENCH_COMMERCIAL_UTILIZATION",
  "M218_PORTABLE_GROK_HY4_ANT",
  "M222_TOPOLOGICAL_LINEAGE_INTEGRITY",
] as const);

export interface EmergentSelfSourceBinding {
  readonly sourceId: EmergentSelfSourceId;
  readonly contract: string;
  readonly referenceDigest: string;
  readonly archiveRootDigest: string;
  readonly verified: boolean;
  readonly sourceDigest: string;
}

export interface EmergentSelfInfusion {
  readonly schema: typeof EMERGENT_SELF_INFUSION_SCHEMA;
  readonly order: readonly EmergentSelfSourceId[];
  readonly sources: readonly EmergentSelfSourceBinding[];
  readonly archiveRootDigest: string;
  readonly canonicalArchiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly canonicalPortableModelRefDigest: string;
  readonly defaultNamer: typeof DEFAULT_PORTABLE_NAMER;
  readonly selectedNamer: PortableModelNamer;
  readonly recursiveSelfRootDigest: string;
  readonly m214Substrate: "CPU_LIVE";
  readonly m214AllBitExactParity: boolean;
  readonly m215AllBitExactParity: boolean;
  readonly m215AllTrialsFullCostVerified: boolean;
  readonly m215TotalPairedTrials: number;
  readonly m215TotalTrialsPassingParity: number;
  readonly m215IntSortMedianNetImprovementRatio: number | null;
  readonly m215AggregateVerifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly m215AcceptanceGatePassed: boolean;
  readonly m215AcceptanceGateVerdict: string;
  readonly m211ZeroTenantLeakagePassed: boolean;
  readonly m211TotalVerifiedSamples: number;
  readonly m212DesignLineageValid: boolean;
  readonly m222AnchorSetDigest: string;
  readonly m222CrossSurfaceLineageDigest: string;
  readonly verifiedSourceCount: number;
  readonly allSourcesVerified: boolean;
  readonly infusionDigest: string;
}

export interface NetworkEffectMissingEdgeProposal {
  readonly proposalId: string;
  readonly from: AntActorId;
  readonly to: AntActorId;
  readonly rationale: string;
  readonly status: "PROPOSED_NOT_VERIFIED";
  readonly closureStatus: "OPEN_AWAITING_VERIFIED_CPU_LIVE_EVIDENCE" | "CLOSED_BY_VERIFIED_INFUSED_EDGE";
  readonly closureRationale: string;
  readonly overridesGate: false;
}

export interface WorkbenchNetComputeImprovement {
  readonly metric: typeof NETWORK_EFFECT_CORE_VALUE_METRIC;
  readonly substrate: "CPU_LIVE";
  readonly basis: "M215_WORKBENCH_PAIRED_CPU_LIVE_BENCHMARKS";
  readonly intSortMedianNetImprovementRatio: number | null;
  readonly modelIntSortFinalMedianNetImprovementRatio: number | null;
  readonly aggregateVerifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly fullCostComponents: 6;
  readonly verified: boolean;
}

export interface NetworkEffectTelemetry {
  readonly actorCount: 5;
  readonly candidateDirectedEdgeCount: number;
  readonly verifiedDirectedEdgeCount: number;
  readonly infusedEdgeCount: number;
  readonly missingEdgeProposalCount: number;
  readonly openMissingEdgeProposalCount: number;
  readonly closedMissingEdgeProposalCount: number;
  readonly maxDirectedEdges: number;
  readonly networkDensity: number;
  readonly priorVerifiedDirectedEdgeCount: number | null;
  readonly verifiedDirectedEdgeDelta: number;
  readonly priorCompoundingExperienceFactor: number | null;
  readonly priorVerifiedSamples: number | null;
  readonly compoundingExperienceFactor: number;
  readonly compoundingBasis: "VERIFIED_EDGE_DENSITY_X_COORDINATION_GAIN_X_VERIFIED_SOURCE_COVERAGE_X_EXPERIENCE_GROWTH";
  readonly workbenchNetComputeImprovement: WorkbenchNetComputeImprovement;
  readonly coordinationGainRatio: number;
  readonly coordinationGainBasis: "CPU_LIVE_MEAN_MEDIAN_NET_IMPROVEMENT_RATIO_FINAL_RECURSIVE_CYCLE";
  readonly gateNonOverrideInvariant: true;
  readonly gateNonOverrideStatement: typeof NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT;
  readonly scopeTag: typeof NETWORK_EFFECT_SCOPE_TAG;
}

export interface WorkbenchNetworkEffectGraphSealFields {
  readonly schema: typeof WORKBENCH_NETWORK_EFFECT_GRAPH_SCHEMA;
  readonly actors: readonly AntActor[];
  readonly edges: readonly AntEdge[];
  readonly missingEdgeProposals: readonly NetworkEffectMissingEdgeProposal[];
  readonly telemetry: NetworkEffectTelemetry;
  readonly sourceAntGraphDigest: string;
  readonly infusionDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly selectedNamer: PortableModelNamer;
}

export interface WorkbenchNetworkEffectGraph extends WorkbenchNetworkEffectGraphSealFields {
  readonly networkEffectGraphDigest: string;
}

export interface NetworkEffectLedgerBinding {
  readonly ledgerContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202EpochAfterComposedSources: number;
  readonly m202FeedbackHeadDigestBefore: string;
  readonly m202DecisionHeadDigestBefore: string;
  readonly m202StorageVerticalId: typeof FRONT_DOOR_VERTICAL;
}

export interface NetworkEffectLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly networkEffectLineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly ledger: NetworkEffectLedgerBinding;
}

export interface NetworkEffectVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly physicalBoardStatus: "needs real board";
  readonly annexDigest: string;
}

export interface NetworkEffectCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface WorkbenchNetworkEffectCertificatePayload {
  readonly schema: typeof WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA;
  readonly contract: typeof WORKBENCH_NETWORK_EFFECT_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly vertical: typeof FRONT_DOOR_VERTICAL;
  readonly frontPageCommercialVertical: typeof FRONT_PAGE_COMMERCIAL_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly scopeTag: typeof NETWORK_EFFECT_SCOPE_TAG;
  readonly gateNonOverrideInvariant: true;
  readonly gateNonOverrideStatement: typeof NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT;
  readonly emergentSelfInfusion: EmergentSelfInfusion;
  readonly networkEffectGraph: WorkbenchNetworkEffectGraph;
  readonly networkEffectGraphDigest: string;
  readonly lineage: NetworkEffectLineage;
  readonly virtualSiliconAnnex: NetworkEffectVirtualSiliconAnnex | null;
  readonly commercialSafety: NetworkEffectCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface WorkbenchNetworkEffectCertificate {
  readonly payload: WorkbenchNetworkEffectCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface WorkbenchNetworkEffectVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly infusionDigestsMatch: boolean;
  readonly graphDigestMatch: boolean;
  readonly networkEffectGraphDigestMatch: boolean;
  readonly telemetryMatch: boolean;
  readonly canonicalRootsMatch: boolean;
  readonly gateNonOverrideValid: boolean;
  readonly lineageMatch: boolean;
  readonly lineageReplayDetected: boolean;
  readonly verticalSeparationValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly failureCodes: readonly string[];
  readonly errors: readonly string[];
}

export const WORKBENCH_NETWORK_EFFECT_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Compute/Silicon (COMPUTE_SILICON) remains the sole front-page commercial first vertical.",
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "Workbench net compute improvement is 'Verified useful outcomes / Total compute cost' measured on paired CPU_LIVE benchmarks with M172 bit-exact parity and 6-component full-cost accounting.",
  "ANT and Workbench network-effect signals inform A; they never override M172 bit-exact parity or fail-closed acceptance gates.",
  "Scope is coordination architecture, not an unverified superintelligence claim.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function withoutKey(obj: object, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k !== key) out[k] = v;
  }
  return out;
}

export function sourceDigestOf(s: EmergentSelfSourceBinding): string {
  return digestOf(withoutKey(s, "sourceDigest"));
}

export function infusionDigestOf(i: EmergentSelfInfusion): string {
  return digestOf(withoutKey(i, "infusionDigest"));
}

export function networkEffectGraphDigestOf(g: WorkbenchNetworkEffectGraphSealFields): string {
  return digestOf({
    schema: g.schema,
    actors: g.actors,
    edges: g.edges,
    missingEdgeProposals: g.missingEdgeProposals,
    telemetry: g.telemetry,
    sourceAntGraphDigest: g.sourceAntGraphDigest,
    infusionDigest: g.infusionDigest,
    portableModelRefDigest: g.portableModelRefDigest,
    archiveRootDigest: g.archiveRootDigest,
    recursiveSelfRootDigest: g.recursiveSelfRootDigest,
    selectedNamer: g.selectedNamer,
  });
}

export function networkEffectLineageDigestOf(f: {
  readonly runSeq: number;
  readonly networkEffectGraphDigest: string;
  readonly infusionDigest: string;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly m202EpochBefore: number;
  readonly m202DecisionHeadDigestBefore: string;
}): string {
  return digestOf({
    contract: WORKBENCH_NETWORK_EFFECT_CONTRACT,
    scopeTag: NETWORK_EFFECT_SCOPE_TAG,
    runSeq: f.runSeq,
    networkEffectGraphDigest: f.networkEffectGraphDigest,
    infusionDigest: f.infusionDigest,
    prevLineageDigest: f.prevLineageDigest,
    prevRunCertificateDigest: f.prevRunCertificateDigest,
    m202EpochBefore: f.m202EpochBefore,
    m202DecisionHeadDigestBefore: f.m202DecisionHeadDigestBefore,
  });
}

export interface CompoundingInputs {
  readonly actorCount: number;
  readonly verifiedDirectedEdgeCount: number;
  readonly coordinationGainRatio: number;
  readonly verifiedSourceCount: number;
  readonly sourceCount: number;
  readonly verifiedSamples: number;
  readonly priorVerifiedSamples: number | null;
}

/** Deterministic compounding factor: density x coordination gain x source coverage x experience growth. */
export function compoundingExperienceFactorOf(i: CompoundingInputs): number {
  const maxDirected = i.actorCount * (i.actorCount - 1);
  const density = maxDirected > 0 ? i.verifiedDirectedEdgeCount / maxDirected : 0;
  const coverage = i.sourceCount > 0 ? i.verifiedSourceCount / i.sourceCount : 0;
  const growth =
    i.priorVerifiedSamples === null || i.priorVerifiedSamples <= 0
      ? 1
      : Math.max(1, i.verifiedSamples / i.priorVerifiedSamples);
  return round6(density * Math.max(i.coordinationGainRatio, 0) * coverage * Math.min(growth, 2));
}
