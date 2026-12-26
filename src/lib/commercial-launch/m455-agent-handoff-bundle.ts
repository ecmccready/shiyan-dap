/**
 * M455 - Cryptographically Hashed Agent Acquisition Handoff Bundle (v2)
 * (aethel.commercial-launch.m455-agent-handoff-bundle/2).
 *
 * Combines the M453 Compute/Silicon Buyer Proof Brief, M454 Honest Disclosure Ledger,
 * 4-stage commercial path (Assessment -> Proof -> Acceptance -> Pilot/License), and live
 * Merkle roots from M421 (Virtual GPU Trajectory) and M440 (Equivalent-Linear Material)
 * into a deterministic, SHA-256-sealed handoff bundle for customer-acquisition agents.
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import { buildM420AgentAcquisitionAssetPackagerManifest } from "../virtual-gpu-trajectory/m420-agent-acquisition-asset-packager";
import { buildM421VgpuTrajectoryMerkleLineageManifest } from "../virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage";
import { buildM440EquivalentLinearMerkleLineageManifest } from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import {
  COMMERCIAL_LAUNCH_HONESTY,
  COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  COMMERCIAL_LAUNCH_SEQUENCE,
  SHA256_HEX_RE,
  buildM453BuyerProofBriefManifest,
  canonicalSha256,
  isRecord,
  type CommercialLaunchHonestyBoundary,
  type M453BuyerProofBriefManifest,
} from "./m453-buyer-proof-brief";
import {
  buildM454HonestDisclosureLedgerManifest,
  type M454HonestDisclosureLedgerManifest,
} from "./m454-honest-disclosure-ledger";

export const M455_CONTRACT = "aethel.commercial-launch.m455-agent-handoff-bundle/2" as const;
export const M455_BUNDLE_VERSION = "v2" as const;
export const M455_MILESTONE = "M455" as const;
export const M455_PR_POSITION = "Pass 2, PR 3 of 5" as const;

export const M455_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/commercial-launch/m455-agent-handoff-bundle.ts",
  "scripts/check-m455-agent-handoff-bundle.ts",
]);

export type CommercialStageId = "ASSESSMENT" | "PROOF" | "ACCEPTANCE" | "PILOT_LICENSE";

export interface CommercialStageHandoffSpec {
  readonly stageOrder: 1 | 2 | 3 | 4;
  readonly stageId: CommercialStageId;
  readonly label: "Assessment" | "Proof" | "Acceptance" | "Pilot/License";
  readonly workspaceSurface: string;
  readonly entryCriterion: string;
  readonly exitArtifact: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
  readonly cpuLiveGateRequired: true;
}

export interface AgentHandoffGuardrails {
  readonly verticalScope: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly allowedClaimTypes: readonly string[];
  readonly forbiddenClaimTypes: readonly string[];
  readonly requiresHumanApprovalForExternalSend: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED";
  readonly acquisitionGateMetCount: 0;
  readonly acquisitionGateTotalCount: 5;
}

export interface UpstreamMerkleAnchors {
  readonly m420AgentDossierManifestSha256: string;
  readonly m421VgpuMerkleRootSha256: string;
  readonly m421VgpuLeafCount: number;
  readonly m440EquivalentLinearMerkleRootSha256: string;
  readonly m440EquivalentLinearLeafCount: number;
  readonly m453BuyerProofBriefManifestSha256: string;
  readonly m454HonestDisclosureLedgerManifestSha256: string;
}

export interface AgentAcquisitionHandoffBundleV2 {
  readonly bundleVersion: typeof M455_BUNDLE_VERSION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly commercialPath: readonly CommercialStageHandoffSpec[];
  readonly upstreamAnchors: UpstreamMerkleAnchors;
  readonly proofBriefSummary: Readonly<{
    headline: string;
    valueFormula: string;
    verifiedHighlightCount: number;
    positioningMatrixRowCount: number;
    hardwareBoundaryStatement: string;
  }>;
  readonly disclosureSummary: Readonly<{
    entryCount: number;
    nonWinEntryCount: number;
    boundaryEntryCount: number;
    m431OvershootClassIds: readonly string[];
    m436RolledBackStepIds: readonly string[];
    m438RolledBackEpochCount: number;
  }>;
  readonly guardrails: AgentHandoffGuardrails;
  readonly bundleSha256: string;
}

export interface M455AgentHandoffBundleManifest {
  readonly contract: typeof M455_CONTRACT;
  readonly milestone: typeof M455_MILESTONE;
  readonly prPosition: typeof M455_PR_POSITION;
  readonly sequence: typeof COMMERCIAL_LAUNCH_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly bundle: AgentAcquisitionHandoffBundleV2;
  readonly embeddedBrief: M453BuyerProofBriefManifest["brief"];
  readonly embeddedDisclosures: M454HonestDisclosureLedgerManifest["entries"];
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: CommercialLaunchHonestyBoundary;
  readonly honestyFooter: typeof COMMERCIAL_LAUNCH_HONESTY_FOOTER;
  readonly m455AgentHandoffBundleManifestSha256: string;
}

export interface M455Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export const COMMERCIAL_PATH_STAGES: readonly CommercialStageHandoffSpec[] = Object.freeze([
  Object.freeze({
    stageOrder: 1 as const,
    stageId: "ASSESSMENT" as const,
    label: "Assessment" as const,
    workspaceSurface: "Commercial Entry -> Workspace A",
    entryCriterion: "Buyer workload intake and deterministic CPU_LIVE baseline scoping.",
    exitArtifact: "Scoped CPU_LIVE Assessment Brief",
    virtualSiliconEvidenceAllowed: false,
    cpuLiveGateRequired: true as const,
  }),
  Object.freeze({
    stageOrder: 2 as const,
    stageId: "PROOF" as const,
    label: "Proof" as const,
    workspaceSurface: "Workbench B (/workbench & /workbench/equivalent-linear)",
    entryCriterion: "Deterministic CPU_LIVE replay + piecewise equivalent-linear calibration.",
    exitArtifact: "SHA-256 Verified CPU_LIVE Proof Pack + Optional SIMULATION_ONLY Evidence",
    virtualSiliconEvidenceAllowed: true,
    cpuLiveGateRequired: true as const,
  }),
  Object.freeze({
    stageOrder: 3 as const,
    stageId: "ACCEPTANCE" as const,
    label: "Acceptance" as const,
    workspaceSurface: "Workbench B Proof & Acceptance Gate",
    entryCriterion: "Customer-run CPU_LIVE verification + mandatory non-win disclosure review.",
    exitArtifact: "Signed Acceptance Checklist (with SIMULATION_ONLY evidence clearly separated)",
    virtualSiliconEvidenceAllowed: true,
    cpuLiveGateRequired: true as const,
  }),
  Object.freeze({
    stageOrder: 4 as const,
    stageId: "PILOT_LICENSE" as const,
    label: "Pilot/License" as const,
    workspaceSurface: "Paid Conversion -> Workspace A",
    entryCriterion: "Completed Acceptance gate and explicit customer pilot/license authorization.",
    exitArtifact: "Active Pilot or Commercial License in Workspace A",
    virtualSiliconEvidenceAllowed: false,
    cpuLiveGateRequired: true as const,
  }),
]);

export const AGENT_HANDOFF_GUARDRAILS: AgentHandoffGuardrails = Object.freeze({
  verticalScope: "COMPUTE_SILICON_FIRST_VERTICAL",
  allowedClaimTypes: Object.freeze([
    "CPU_LIVE_VERIFIED_REPLAY_AND_SHA256_EXACTNESS",
    "HELD_OUT_EQUIVALENT_LINEAR_INTERPOLATION_ACCURACY_WITH_CAVEAT",
    "SIMULATION_ONLY_VIRTUAL_GPU_BOTTLENECK_EVIDENCE",
    "PRESERVED_NON_WIN_AND_ROLLBACK_TRANSPARENCY",
    "MERKLE_INCLUSION_PROVENANCE",
  ]),
  forbiddenClaimTypes: Object.freeze([
    "LIVE_GPU_OR_TPU_EXECUTION",
    "BLACKWELL_OR_EXTERNAL_ACCELERATOR_HARDWARE_WIN",
    "ACHIEVED_CUSTOMER_DOLLAR_SAVINGS_BEFORE_CUSTOMER_RUN",
    "VIRTUAL_SILICON_OVERRIDING_CPU_LIVE_GATE",
    "UNSEEN_CUSTOMER_WORKLOAD_TRANSFER_PROVEN",
    "PHYSICAL_CHIP_OR_BOARD_ESTABLISHED",
  ]),
  requiresHumanApprovalForExternalSend: true,
  canOverrideCpuGate: false,
  acquisitionGateStatus: "LOCKED",
  acquisitionGateMetCount: 0,
  acquisitionGateTotalCount: 5,
});

export async function buildM455AgentHandoffBundleManifestUncached(): Promise<M455AgentHandoffBundleManifest> {
  const m453 = buildM453BuyerProofBriefManifest();
  const m454 = buildM454HonestDisclosureLedgerManifest();
  const [m420, m421, m440] = await Promise.all([
    buildM420AgentAcquisitionAssetPackagerManifest(),
    buildM421VgpuTrajectoryMerkleLineageManifest(),
    buildM440EquivalentLinearMerkleLineageManifest(),
  ]);

  const upstreamAnchors: UpstreamMerkleAnchors = Object.freeze({
    m420AgentDossierManifestSha256: m420.m420AgentAcquisitionAssetPackagerManifestSha256,
    m421VgpuMerkleRootSha256: m421.lineage.merkleRootSha256,
    m421VgpuLeafCount: m421.lineage.leafCount,
    m440EquivalentLinearMerkleRootSha256: m440.lineage.merkleRootSha256,
    m440EquivalentLinearLeafCount: m440.lineage.leafCount,
    m453BuyerProofBriefManifestSha256: m453.m453BuyerProofBriefManifestSha256,
    m454HonestDisclosureLedgerManifestSha256: m454.m454HonestDisclosureLedgerManifestSha256,
  });

  const bundleBody = {
    bundleVersion: M455_BUNDLE_VERSION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    commercialPath: COMMERCIAL_PATH_STAGES,
    upstreamAnchors,
    proofBriefSummary: Object.freeze({
      headline: m453.brief.headline,
      valueFormula: m453.brief.valueFormula,
      verifiedHighlightCount: m453.brief.verifiedHighlights.length,
      positioningMatrixRowCount: m453.brief.positioningMatrix.length,
      hardwareBoundaryStatement: m453.brief.hardwareBoundaryStatement,
    }),
    disclosureSummary: Object.freeze({
      entryCount: m454.entryCount,
      nonWinEntryCount: m454.nonWinEntryCount,
      boundaryEntryCount: m454.boundaryEntryCount,
      m431OvershootClassIds: m454.m431OvershootClassIds,
      m436RolledBackStepIds: m454.m436RolledBackStepIds,
      m438RolledBackEpochCount: m454.m438RolledBackEpochCount,
    }),
    guardrails: AGENT_HANDOFF_GUARDRAILS,
  };

  const bundle: AgentAcquisitionHandoffBundleV2 = Object.freeze({
    ...bundleBody,
    bundleSha256: canonicalSha256("m455-agent-handoff-bundle-v2", bundleBody),
  });

  const manifestBody = {
    contract: M455_CONTRACT,
    milestone: M455_MILESTONE,
    prPosition: M455_PR_POSITION,
    sequence: COMMERCIAL_LAUNCH_SEQUENCE,
    newFiles: M455_NEW_FILES,
    bundle,
    embeddedBrief: m453.brief,
    embeddedDisclosures: m454.entries,
    wallClockExcludedFromDigest: true as const,
    honesty: COMMERCIAL_LAUNCH_HONESTY,
    honestyFooter: COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...manifestBody,
    m455AgentHandoffBundleManifestSha256: canonicalSha256(
      "m455-agent-handoff-bundle-manifest",
      manifestBody,
    ),
  });
}

let cachedM455: Promise<M455AgentHandoffBundleManifest> | null = null;

export function buildM455AgentHandoffBundleManifest(): Promise<M455AgentHandoffBundleManifest> {
  if (!cachedM455) {
    cachedM455 = buildM455AgentHandoffBundleManifestUncached();
  }
  return cachedM455;
}

export function verifyM455AgentHandoffBundleManifest(candidate: unknown): M455Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { valid: false, reasons: ["CANDIDATE_NOT_OBJECT"] };
  }
  if (candidate.contract !== M455_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M455_MILESTONE) reasons.push("MILESTONE_MISMATCH");

  const bundle = candidate.bundle;
  if (!isRecord(bundle)) {
    reasons.push("BUNDLE_MISSING");
  } else {
    if (bundle.bundleVersion !== M455_BUNDLE_VERSION) reasons.push("BUNDLE_VERSION_MISMATCH");
    const anchors = bundle.upstreamAnchors;
    if (!isRecord(anchors)) {
      reasons.push("UPSTREAM_ANCHORS_MISSING");
    } else {
      for (const key of [
        "m420AgentDossierManifestSha256",
        "m421VgpuMerkleRootSha256",
        "m440EquivalentLinearMerkleRootSha256",
        "m453BuyerProofBriefManifestSha256",
        "m454HonestDisclosureLedgerManifestSha256",
      ]) {
        if (typeof anchors[key] !== "string" || !SHA256_HEX_RE.test(anchors[key])) {
          reasons.push(`ANCHOR_INVALID:${key}`);
        }
      }
    }
    const bHash = bundle.bundleSha256;
    if (typeof bHash !== "string" || !SHA256_HEX_RE.test(bHash)) {
      reasons.push("BUNDLE_HASH_INVALID");
    } else {
      const restBundle: Record<string, unknown> = { ...bundle };
      delete restBundle.bundleSha256;
      const expectedBundle = canonicalSha256("m455-agent-handoff-bundle-v2", restBundle);
      if (expectedBundle !== bHash) reasons.push("BUNDLE_HASH_MISMATCH");
    }
  }

  const honesty = candidate.honesty;
  if (
    !isRecord(honesty) ||
    honesty.canOverrideCpuGate !== false ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.hardwarePerformanceClaimed !== false
  ) {
    reasons.push("HONESTY_BOUNDARY_INVALID");
  }

  const digest = candidate.m455AgentHandoffBundleManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) {
    reasons.push("MANIFEST_DIGEST_INVALID");
  } else {
    const rest: Record<string, unknown> = { ...candidate };
    delete rest.m455AgentHandoffBundleManifestSha256;
    const expected = canonicalSha256("m455-agent-handoff-bundle-manifest", rest);
    if (expected !== digest) reasons.push("MANIFEST_DIGEST_MISMATCH");
  }

  return { valid: reasons.length === 0, reasons };
}
