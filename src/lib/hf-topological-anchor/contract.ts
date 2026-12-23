/**
 * M213 - Hugging Face Archive Reference & Root Topological Anchor Contract
 * Contract: aethel.hf-topological-anchor/1
 *
 * Wires the public Hugging Face archive (https://huggingface.co/shiyan-dap,
 * dataset shiyan-dap/founder-z) as a read-only durable memory reference and
 * anchors its canonical SHA-256 archiveRootDigest to M210 live CPU_LIVE
 * predictive topology selection across Compute/Silicon workload families
 * (int-sort, int-matmul, int-gram) with 100% M172 bit-exact parity and
 * 6-component full-cost accounting.
 *
 * The signed HfTopologicalAnchorCertificate binds the recursive self()
 * tri-anchor: memory (HF archive root + M202 SQL durable continuity across
 * cold restarts), model (M210 CPU_LIVE selector + endogenous mirror self()
 * calibration digest), and marketplace (M212-compatible provenance pointer
 * and license policy, zero billing writes).
 *
 * Resolution is honest: deterministic offline-safe archive snapshot by
 * default, or an optional read-only live Hub probe that falls back to the
 * snapshot (never fabricating live data) when the Hub is unreachable.
 *
 * Additive only; zero edits to frozen/sealed paths; zero unapproved billing
 * or outbound mutations; zero writes to the Hugging Face Hub.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CORE_VALUE_METRIC,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuLiveTopologyId,
  type FamilyTopologyValueVerdict,
  type TheoreticalVirtualSiliconTopologyAnnex,
} from "../predictive-topology-value/contract";
import {
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  DEFAULT_DESIGN_LICENSE,
  DESIGN_GENESIS_DIGEST,
  VALID_DESIGN_LICENSES,
  type FlywheelDesignLicenseId,
} from "../compute-foundry-design-flywheel/contract";
import { VERIFIED_EXPERIENCE_REUSE_CONTRACT } from "../verified-experience-reuse/contract";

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
  DESIGN_GENESIS_DIGEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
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
  CpuLiveTopologyId,
  FamilyTopologyValueVerdict,
  FlywheelDesignLicenseId,
  TheoreticalVirtualSiliconTopologyAnnex,
};

export const HF_TOPOLOGICAL_ANCHOR_CONTRACT = "aethel.hf-topological-anchor/1" as const;

export const HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA =
  "aethel.hf-topological-anchor.certificate/1" as const;

export const HF_ARCHIVE_REFERENCE_SCHEMA = "aethel.hf-archive-reference/1" as const;

export const ANCHOR_GENESIS_DIGEST = "0".repeat(64);

export const HF_HUB_NAMESPACE = "shiyan-dap" as const;
export const HF_HUB_PROFILE_URL = "https://huggingface.co/shiyan-dap" as const;
export const HF_DATASET_REPO = "shiyan-dap/founder-z" as const;
export const HF_DATASET_API_URL =
  "https://huggingface.co/api/datasets/shiyan-dap/founder-z" as const;
export const HF_DATASET_TREE_API_URL =
  "https://huggingface.co/api/datasets/shiyan-dap/founder-z/tree/main?recursive=true" as const;
export const HF_LATEST_Z_URL =
  "https://huggingface.co/datasets/shiyan-dap/founder-z/resolve/main/latest-z.json" as const;

export const HF_LIVE_PROBE_TIMEOUT_MS = 4000 as const;

/** Verified dataset commit observed by read-only Hub inspection (2026-12-23). */
export const HF_SNAPSHOT_DATASET_SHA = "c77c5bbe74378681378ad2905a54f063fe84426b" as const;

/** SHA-256 of the exact latest-z.json bytes at HF_SNAPSHOT_DATASET_SHA. */
export const HF_SNAPSHOT_LATEST_Z_SHA256 =
  "90a9ebca1c6c2ddaa0d78e78c60878ca237178f8b087c4703257044b6065c8e2" as const;

/** Exact latest-z.json text at HF_SNAPSHOT_DATASET_SHA (150 bytes, no trailing newline). */
export const HF_SNAPSHOT_LATEST_Z_TEXT =
  '{\n  "z": "A is 1. Next best action is a real B payment.",\n  "action": "HOLD",\n  "agent": "Agent A \u00b7 ECMcCready",\n  "at": "2026-09-30T02:41:07.615Z"\n}';

export interface HfArchiveFileEntry {
  readonly path: string;
  readonly oid: string;
  readonly size: number;
}

/** Read-only file inventory of shiyan-dap/founder-z at HF_SNAPSHOT_DATASET_SHA (git blob oids). */
export const HF_SNAPSHOT_FILE_INVENTORY: readonly HfArchiveFileEntry[] = deepFreeze([
  { path: ".gitattributes", oid: "bed0738c7eeb449bca98b5d2f33c89a1ee56349a", size: 2504 },
  { path: "README.md", oid: "863b32fa804887e6db8512489b93fb1ff01c4ca4", size: 556 },
  { path: "events/cl_shiyan_yishu_001.json", oid: "2ae118af28e707a4b8b0a1fcd56dae759e7b0c0b", size: 416 },
  { path: "events/cl_sleep_terrors_001.json", oid: "30d3e9f9aa1299732795745f30e313b661eb9535", size: 244 },
  { path: "events/latest.json", oid: "53a205f7c1810d36be6144c887f906afdbc6618c", size: 183 },
  { path: "latest-z.json", oid: "a0a89aa7fab9acb2720a7ed81298435aa1f6a1cd", size: 150 },
  { path: "mints/cl_shiyan_yishu_001.json", oid: "56c29aacd7e33eba2ca91070a95951b6b5915f1d", size: 207 },
  { path: "mints/cl_sleep_terrors_001.json", oid: "56c29aacd7e33eba2ca91070a95951b6b5915f1d", size: 207 },
  { path: "outcome-m_1789334846195.json", oid: "90ea215154ea28577d4f1e386bd7343ab2efc382", size: 542 },
  { path: "outcome-m_1789337917348.json", oid: "0c70bdf8caaa612f08830ccef6c4c75ba2549566", size: 511 },
  { path: "outcome-m_1789498798136.json", oid: "7012810b16a373ef8828676411b419329a1cef6f", size: 475 },
  { path: "outcome-m_1789498811192.json", oid: "7ded1a2d40c72a25ce56a5557036b3009c7aed5b", size: 475 },
  { path: "outcome-m_1789499366999.json", oid: "24e365ce442308c22038c38a8422c50231f7aa23", size: 475 },
  { path: "outcome-m_1789501359300.json", oid: "e28754df2639a156caed320dc6fc81626c8bd594", size: 512 },
  { path: "outcome-m_1789592605773.json", oid: "63a66b28daee2ba9030e83a811030fa2ecc8e6f6", size: 530 },
  { path: "outcome-m_1789671960749.json", oid: "f63ad0268dad54ee188a1c55af5cea0b04d1f1b6", size: 491 },
  { path: "outcome-m_1789671973653.json", oid: "e808ade4affd3d87ad5f08a5b14db34f05a639df", size: 489 },
  { path: "outcome-m_1789682683268.json", oid: "e494cf301ad17e5639c6442ca1d39af89328d699", size: 512 },
  { path: "outcome-m_1789682871890.json", oid: "c7ac7f4488a3498e7cf85184d5b5baae0b45fdb0", size: 516 },
  { path: "outcome-m_1789756797832.json", oid: "f89fe6984109117fef9098e451e540ac14825170", size: 518 },
  { path: "outcome-m_1789758970557.json", oid: "b79189713d35206167498fd0c3c5980c8fccd004", size: 521 },
  { path: "outcome-m_1789759479660.json", oid: "7ef8aba5748afa510ff3286f0290930bc8f96a0e", size: 518 },
  { path: "outcome-m_1789759564538.json", oid: "de18ffed19773d93f7224d959b5b8f6c30575124", size: 523 },
  { path: "outcome-m_1789760033573.json", oid: "52f5dc65ea17a5bcc36aa0ac0f6e20370edd5fae", size: 518 },
  { path: "outcome-m_1789760049778.json", oid: "31ebe35263156c7f6c04c7a71bb55606e7647ed2", size: 514 },
  { path: "outcome-m_1790198046820.json", oid: "0db8db2cd274faa438be7c1740d14fe50630e3b1", size: 538 },
  { path: "outcome-m_1790198053816.json", oid: "5794be3bc930cc03083477cf0ec689c1583feb50", size: 540 },
  { path: "outcome-m_1790736019108.json", oid: "a395e263f33c1a5b3548aad5d522c8d11b8a0f49", size: 540 },
  { path: "outcome-m_1790736066716.json", oid: "c49057f638bdc825e2b9c84da35ec28f590ba280", size: 528 },
  { path: "outcome-m_1790736067615.json", oid: "03e9c2b5f02836d20dbb17c4acda5d543e95157b", size: 528 },
]);

export type HfArchiveResolutionRequest = "DETERMINISTIC_ARCHIVE_SNAPSHOT" | "LIVE_HUB_PROBE";

export const HF_ARCHIVE_RESOLUTION_REQUESTS: readonly HfArchiveResolutionRequest[] =
  Object.freeze(["DETERMINISTIC_ARCHIVE_SNAPSHOT", "LIVE_HUB_PROBE"]);

export type HfArchiveResolutionMode = "LIVE_HUB_VERIFIED" | "DETERMINISTIC_ARCHIVE_SNAPSHOT";

export interface HfArtifactInventorySummary {
  readonly totalFiles: number;
  readonly outcomeFiles: number;
  readonly eventFiles: number;
  readonly mintFiles: number;
  readonly metadataFiles: number;
  readonly totalBytes: number;
  readonly inventoryDigest: string;
}

export interface HfLiveProbeReport {
  readonly requested: boolean;
  readonly attempted: boolean;
  readonly datasetApiOk: boolean;
  readonly treeApiOk: boolean;
  readonly latestZOk: boolean;
  readonly observedDatasetSha: string | null;
  readonly fallbackReason: string | null;
  readonly readOnlyGetRequestsOnly: true;
  readonly timeoutMs: number;
}

export interface HfArchiveReferenceSealFields {
  readonly hubNamespace: typeof HF_HUB_NAMESPACE;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly datasetSha: string;
  readonly latestZDigest: string;
  readonly artifactInventorySummary: HfArtifactInventorySummary;
  readonly readOnly: true;
  readonly unauthenticatedWritesPermitted: false;
}

export interface HfArchiveReference extends HfArchiveReferenceSealFields {
  readonly schema: typeof HF_ARCHIVE_REFERENCE_SCHEMA;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly datasetApiUrl: typeof HF_DATASET_API_URL;
  readonly latestZUrl: typeof HF_LATEST_Z_URL;
  readonly resolutionMode: HfArchiveResolutionMode;
  readonly matchesVerifiedSnapshot: boolean;
  readonly fileInventory: readonly HfArchiveFileEntry[];
  readonly liveProbe: HfLiveProbeReport;
  readonly archiveRootDigest: string;
}

export interface HfAnchorCpuLiveFamilySummary {
  readonly familyId: CpuFamilyId;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly baselineMedianOutPerSec: number;
  readonly selectedMedianOutPerSec: number;
  readonly medianNetImprovementRatio: number;
  readonly selectedMedianFullCostMs: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
}

export interface HfAnchorCpuLiveProof {
  readonly substrate: "CPU_LIVE";
  readonly sourceContract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly cpuLiveDossierDigest: string;
  readonly dossierSignature: string;
  readonly m210DossierSequence: number;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilies: readonly CpuFamilyId[];
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly customerValueGatePassed: boolean;
  readonly bestVerifiedFamilyId: CpuFamilyId | null;
  readonly bestVerifiedMedianNetRatio: number;
  readonly intSortMedianNetImprovementRatio: number | null;
  readonly meanPredictionCalibrationError: number;
  readonly familySummaries: readonly HfAnchorCpuLiveFamilySummary[];
}

export interface HfMemoryAnchor {
  readonly anchorKind: "MEMORY";
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly datasetSha: string;
  readonly archiveRootDigest: string;
  readonly resolutionMode: HfArchiveResolutionMode;
  readonly durableContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly experienceReuseContract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly m202PriorEpoch: number;
  readonly m202PersistedEpoch: number;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
  readonly priorAnchorCount: number;
  readonly priorAnchorCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly memoryAnchorDigest: string;
}

export interface HfModelAnchor {
  readonly anchorKind: "MODEL";
  readonly substrate: "CPU_LIVE";
  readonly selectorContract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly cpuLiveDossierDigest: string;
  readonly endogenousMirrorSelfCalibrationDigest: string;
  readonly meanPredictionCalibrationError: number;
  readonly selectedTopologies: readonly {
    readonly familyId: CpuFamilyId;
    readonly selectedTopology: CpuLiveTopologyId;
    readonly predictedTopology: CpuLiveTopologyId;
  }[];
  readonly allBitExactParity: boolean;
  readonly modelAnchorDigest: string;
}

export interface HfMarketplaceAnchor {
  readonly anchorKind: "MARKETPLACE";
  readonly compatibleContract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly licenseId: FlywheelDesignLicenseId;
  readonly licensePolicy: typeof VALID_DESIGN_LICENSES;
  readonly commercialReuseAllowed: boolean;
  readonly provenancePointerDigest: string;
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly marketplaceAnchorDigest: string;
}

export interface HfTriAnchorBinding {
  readonly memoryAnchorDigest: string;
  readonly modelAnchorDigest: string;
  readonly marketplaceAnchorDigest: string;
  readonly triAnchorDigest: string;
  readonly recursiveSelfRootDigest: string;
}

export interface HfVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly physicalBoardStatus: "needs real board";
  readonly sourceAnnex: TheoreticalVirtualSiliconTopologyAnnex;
  readonly annexDigest: string;
}

export interface HfAnchorCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface HfTopologicalAnchorCertificatePayload {
  readonly schema: typeof HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA;
  readonly contract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly anchorSeq: number;
  readonly prevCertificateDigest: string;
  readonly issuedAt: string;
  readonly archiveReference: HfArchiveReference;
  readonly archiveRootDigest: string;
  readonly cpuLiveProof: HfAnchorCpuLiveProof;
  readonly memoryAnchor: HfMemoryAnchor;
  readonly modelAnchor: HfModelAnchor;
  readonly marketplaceAnchor: HfMarketplaceAnchor;
  readonly triAnchorBinding: HfTriAnchorBinding;
  readonly virtualSiliconAnnex: HfVirtualSiliconAnnex | null;
  readonly commercialSafety: HfAnchorCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface HfTopologicalAnchorCertificate {
  readonly payload: HfTopologicalAnchorCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface HfAnchorVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly archiveRootDigestMatch: boolean;
  readonly triAnchorMatch: boolean;
  readonly cpuLiveBindingValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const HF_TOPOLOGICAL_ANCHOR_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes and zero unauthenticated writes are performed.",
  "Live Hub resolution is reported only when read-only GET probes succeed; otherwise the deterministic archive snapshot is used and labelled DETERMINISTIC_ARCHIVE_SNAPSHOT.",
  "CPU_LIVE predictive topology selection is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; GPU/TPU NOT_AVAILABLE; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function archiveReferenceSealFields(
  ref: HfArchiveReferenceSealFields
): HfArchiveReferenceSealFields {
  return {
    hubNamespace: ref.hubNamespace,
    datasetRepo: ref.datasetRepo,
    datasetSha: ref.datasetSha,
    latestZDigest: ref.latestZDigest,
    artifactInventorySummary: ref.artifactInventorySummary,
    readOnly: ref.readOnly,
    unauthenticatedWritesPermitted: ref.unauthenticatedWritesPermitted,
  };
}

export function summarizeInventory(
  files: readonly HfArchiveFileEntry[]
): HfArtifactInventorySummary {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const outcomeFiles = sorted.filter((f) => /^outcome-.*\.json$/.test(f.path)).length;
  const eventFiles = sorted.filter((f) => f.path.startsWith("events/")).length;
  const mintFiles = sorted.filter((f) => f.path.startsWith("mints/")).length;
  return {
    totalFiles: sorted.length,
    outcomeFiles,
    eventFiles,
    mintFiles,
    metadataFiles: sorted.length - outcomeFiles - eventFiles - mintFiles,
    totalBytes: sorted.reduce((acc, f) => acc + f.size, 0),
    inventoryDigest: digestOf(sorted.map((f) => ({ path: f.path, oid: f.oid, size: f.size }))),
  };
}
