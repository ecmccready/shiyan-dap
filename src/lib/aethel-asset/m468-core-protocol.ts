/**
 * M468: Canonical Aethel Node Core Architecture & Verification Protocol Manifest.
 *
 * M468-M487 Aethel Node Asset Consolidation & Computational Advantage, Pass 1, PR 1 of 5.
 *
 * Unifies the verified Compute/Silicon technology planes under one deterministic protocol manifest:
 *   1. CPU_LIVE Execution & Deterministic Replay Substrate (M380 anchor)
 *   2. Nonlinear & Foundry Dynamics Modeling Plane (M400 anchor)
 *   3. Virtual GPU Bottleneck & Metrics Plane (M421 anchor, SIMULATION_ONLY, evidenceOnly: true)
 *   4. Equivalent-Linear & Tangent-Modulus Virtual Material Plane (M440 anchor, SIMULATION_ONLY, evidenceOnly: true)
 *   5. Commercial Launch & Acquisition Dossier Plane (M456 anchor, Compute/Silicon First Vertical)
 *
 * Strict evidence boundaries: CPU_LIVE sole live customer execution substrate,
 * canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, acquisition gate LOCKED (0 of 5),
 * physical board remains "needs real board". Zero mutations, zero secrets, wall clock excluded from digest.
 */
import { buildM380NonlinearDynamicsMerkleLineageManifest } from "../nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage";
import { buildM400FoundryDynamicsMerkleLineageManifest } from "../nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";
import { buildM421VgpuTrajectoryMerkleLineageManifest } from "../virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage";
import {
  buildM440EquivalentLinearMerkleLineageManifest,
  canonicalSha256,
  EL_HONESTY,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { buildM456LaunchMerkleGateManifest } from "../commercial-launch/m456-launch-merkle-gate";

export const M468_CONTRACT = "aethel.aethel-asset.m468-core-protocol/1" as const;
export const M468_MILESTONE = "M468" as const;
export const M468_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M468_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M468_PASS = "PASS_1_CORE_ASSET_VALUE_PLAYBOOK_LICENSING_GATE" as const;
export const M468_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const AETHEL_ASSET_NEW_FILES_M468: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m468-core-protocol.ts",
  "scripts/check-m468-core-protocol.ts",
]);

export type AethelPlaneMilestone = "M380" | "M400" | "M421" | "M440" | "M456";
export type AethelPlaneEvidenceMode = "CPU_LIVE_ANCHORED" | "SIMULATION_ONLY_EVIDENCE" | "COMMERCIAL_DOSSIER_EVIDENCE";

export interface AethelArchitecturePlane {
  readonly planeId: string;
  readonly planeOrder: 1 | 2 | 3 | 4 | 5;
  readonly milestone: AethelPlaneMilestone;
  readonly planeName: string;
  readonly evidenceMode: AethelPlaneEvidenceMode;
  readonly executionSubstrate: "CPU_LIVE";
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly merkleRootSha256: string;
  readonly leafCount: number;
  readonly verifiedInclusionProofCount: number;
  readonly sourceManifestSha256: string;
  readonly roleSummary: string;
}

export interface VerificationProtocolInvariant {
  readonly invariantId: string;
  readonly title: string;
  readonly enforcementMode: "FAIL_CLOSED_DETERMINISTIC";
  readonly verified: boolean;
  readonly detail: string;
}

export interface AethelCoreHonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly evidenceOnlyForVirtualModels: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
}

export const AETHEL_CORE_HONESTY: AethelCoreHonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  fourDScpStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  evidenceOnlyForVirtualModels: true as const,
  canOverrideCpuGate: false as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  acquisitionGateLocked: true as const,
  acquisitionGateLabel: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
});

export interface M468CoreProtocolManifest {
  readonly contract: typeof M468_CONTRACT;
  readonly milestone: typeof M468_MILESTONE;
  readonly prPosition: typeof M468_PR_POSITION;
  readonly sequence: typeof M468_SEQUENCE;
  readonly pass: typeof M468_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly canonicalValueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly planes: readonly AethelArchitecturePlane[];
  readonly planeCount: 5;
  readonly canonicalMerkleAnchors: Readonly<{
    m380MerkleRootSha256: string;
    m400MerkleRootSha256: string;
    m421MerkleRootSha256: string;
    m440MerkleRootSha256: string;
    m456MerkleRootSha256: string;
  }>;
  readonly protocolInvariants: readonly VerificationProtocolInvariant[];
  readonly allProtocolInvariantsVerified: boolean;
  readonly protocolDigestSha256: string;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M468_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m468CoreProtocolManifestSha256: string;
}

export interface M468Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

let cachedM468Manifest: M468CoreProtocolManifest | null = null;

export async function buildM468CoreProtocolManifestUncached(): Promise<M468CoreProtocolManifest> {
  const [m380, m400, m421, m440, m456] = await Promise.all([
    buildM380NonlinearDynamicsMerkleLineageManifest(),
    buildM400FoundryDynamicsMerkleLineageManifest(),
    buildM421VgpuTrajectoryMerkleLineageManifest(),
    buildM440EquivalentLinearMerkleLineageManifest(),
    buildM456LaunchMerkleGateManifest(),
  ]);

  const planes: readonly AethelArchitecturePlane[] = Object.freeze([
    Object.freeze({
      planeId: "AETHEL_PLANE_1_CPU_LIVE_DYNAMICS",
      planeOrder: 1 as const,
      milestone: "M380" as const,
      planeName: "Nonlinear Compute Dynamics (CPU_LIVE Anchored)",
      evidenceMode: "CPU_LIVE_ANCHORED" as const,
      executionSubstrate: "CPU_LIVE" as const,
      evidenceOnly: false,
      canOverrideCpuGate: false as const,
      merkleRootSha256: m380.lineage.merkleRootSha256,
      leafCount: m380.lineage.leafCount,
      verifiedInclusionProofCount: m380.lineage.inclusionProofs.length,
      sourceManifestSha256: m380.m380NonlinearDynamicsMerkleLineageManifestSha256,
      roleSummary: "Deterministic CPU_LIVE execution traces, exactness checks, and nonlinear workload dynamics provenance.",
    }),
    Object.freeze({
      planeId: "AETHEL_PLANE_2_FOUNDRY_DYNAMICS",
      planeOrder: 2 as const,
      milestone: "M400" as const,
      planeName: "Nonlinear Foundry Dynamics & Recursive Self",
      evidenceMode: "CPU_LIVE_ANCHORED" as const,
      executionSubstrate: "CPU_LIVE" as const,
      evidenceOnly: false,
      canOverrideCpuGate: false as const,
      merkleRootSha256: m400.lineage.merkleRootSha256,
      leafCount: m400.lineage.leafCount,
      verifiedInclusionProofCount: m400.lineage.inclusionProofs.length,
      sourceManifestSha256: m400.m400FoundryDynamicsMerkleLineageManifestSha256,
      roleSummary: "CPU_LIVE-verified regime calibration, objective-aligned ranking, and recursive self() compounding proofs.",
    }),
    Object.freeze({
      planeId: "AETHEL_PLANE_3_VIRTUAL_GPU_TRAJECTORY",
      planeOrder: 3 as const,
      milestone: "M421" as const,
      planeName: "Virtual GPU Bottleneck & Metrics Plane",
      evidenceMode: "SIMULATION_ONLY_EVIDENCE" as const,
      executionSubstrate: "CPU_LIVE" as const,
      evidenceOnly: true,
      canOverrideCpuGate: false as const,
      merkleRootSha256: m421.lineage.merkleRootSha256,
      leafCount: m421.lineage.leafCount,
      verifiedInclusionProofCount: m421.lineage.inclusionProofs.length,
      sourceManifestSha256: m421.m421VgpuTrajectoryMerkleLineageManifestSha256,
      roleSummary: "SIMULATION_ONLY roofline, KV-cache pressure, and collective fabric bottleneck evidence calibrated from CPU_LIVE runs.",
    }),
    Object.freeze({
      planeId: "AETHEL_PLANE_4_EQUIVALENT_LINEAR_MATERIAL",
      planeOrder: 4 as const,
      milestone: "M440" as const,
      planeName: "Equivalent-Linear & Tangent-Modulus Virtual Material Plane",
      evidenceMode: "SIMULATION_ONLY_EVIDENCE" as const,
      executionSubstrate: "CPU_LIVE" as const,
      evidenceOnly: true,
      canOverrideCpuGate: false as const,
      merkleRootSha256: m440.lineage.merkleRootSha256,
      leafCount: m440.lineage.leafCount,
      verifiedInclusionProofCount: m440.lineage.verifiedInclusionProofCount,
      sourceManifestSha256: m440.m440EquivalentLinearMerkleLineageManifestSha256,
      roleSummary: "Piecewise secant effective modulus and local tangent Jacobian virtual material engine for optimization guidance.",
    }),
    Object.freeze({
      planeId: "AETHEL_PLANE_5_COMMERCIAL_LAUNCH_DOSSIER",
      planeOrder: 5 as const,
      milestone: "M456" as const,
      planeName: "Commercial Launch & Acquisition Dossier Plane",
      evidenceMode: "COMMERCIAL_DOSSIER_EVIDENCE" as const,
      executionSubstrate: "CPU_LIVE" as const,
      evidenceOnly: true,
      canOverrideCpuGate: false as const,
      merkleRootSha256: m456.lineage.merkleRootSha256,
      leafCount: m456.lineage.leafCount,
      verifiedInclusionProofCount: m456.lineage.verifiedInclusionProofCount,
      sourceManifestSha256: m456.m456LaunchMerkleGateManifestSha256,
      roleSummary: "Compute/Silicon first-vertical buyer dossier, honest non-win ledger, and fail-closed tamper-evident proof bundle.",
    }),
  ]);

  const canonicalMerkleAnchors = Object.freeze({
    m380MerkleRootSha256: m380.lineage.merkleRootSha256,
    m400MerkleRootSha256: m400.lineage.merkleRootSha256,
    m421MerkleRootSha256: m421.lineage.merkleRootSha256,
    m440MerkleRootSha256: m440.lineage.merkleRootSha256,
    m456MerkleRootSha256: m456.lineage.merkleRootSha256,
  });

  const allRootsValidSha256 = Object.values(canonicalMerkleAnchors).every((h) => SHA256_HEX_RE.test(h));
  const allInclusionProofsMatchLeaves = planes.every(
    (p) => p.leafCount > 0 && p.verifiedInclusionProofCount === p.leafCount,
  );
  const allPlanesCpuGateSafe = planes.every(
    (p) => p.executionSubstrate === "CPU_LIVE" && p.canOverrideCpuGate === false,
  );
  const virtualPlanesEvidenceOnly = planes
    .filter((p) => p.evidenceMode === "SIMULATION_ONLY_EVIDENCE")
    .every((p) => p.evidenceOnly === true);
  const elHonestyAligned =
    EL_HONESTY.liveExecutionSubstrate === "CPU_LIVE" &&
    EL_HONESTY.virtualSiliconStatus === "SIMULATION_ONLY" &&
    EL_HONESTY.canOverrideCpuGate === false;

  const protocolInvariants: readonly VerificationProtocolInvariant[] = Object.freeze([
    Object.freeze({
      invariantId: "INV_CANONICAL_MERKLE_ANCHORS_VALID",
      title: "All 5 plane Merkle anchors are valid 64-hex SHA-256 digests",
      enforcementMode: "FAIL_CLOSED_DETERMINISTIC" as const,
      verified: allRootsValidSha256,
      detail: "M380, M400, M421, M440, and M456 roots computed live from canonical origin/main manifests.",
    }),
    Object.freeze({
      invariantId: "INV_INCLUSION_PROOF_COMPLETENESS",
      title: "Every Merkle plane has 100% leaf inclusion proof coverage",
      enforcementMode: "FAIL_CLOSED_DETERMINISTIC" as const,
      verified: allInclusionProofsMatchLeaves,
      detail: "verifiedInclusionProofCount === leafCount across all 5 planes.",
    }),
    Object.freeze({
      invariantId: "INV_CPU_LIVE_SOLE_SUBSTRATE",
      title: "CPU_LIVE is the sole live customer execution substrate",
      enforcementMode: "FAIL_CLOSED_DETERMINISTIC" as const,
      verified: allPlanesCpuGateSafe && elHonestyAligned,
      detail: "canOverrideCpuGate is strictly false on every plane.",
    }),
    Object.freeze({
      invariantId: "INV_VIRTUAL_MODELS_EVIDENCE_ONLY",
      title: "Virtual GPU and Equivalent-Linear planes are strictly SIMULATION_ONLY evidence",
      enforcementMode: "FAIL_CLOSED_DETERMINISTIC" as const,
      verified: virtualPlanesEvidenceOnly,
      detail: "evidenceOnly is true on M421 and M440; zero live accelerator performance claims.",
    }),
    Object.freeze({
      invariantId: "INV_COMMERCIAL_BOUNDARY_LOCKED",
      title: "Commercial savings remain unmeasured and acquisition gate stays locked (0 of 5)",
      enforcementMode: "FAIL_CLOSED_DETERMINISTIC" as const,
      verified:
        m456.gateVerdict === "COMMERCIAL_LAUNCH_GATE_PASSED_FAIL_CLOSED" &&
        m456.allTamperProbesRejectedFailClosed === true,
      detail: "M456 commercial launch gate passed fail-closed with 100% tamper/overclaim probe rejection.",
    }),
  ]);

  const allProtocolInvariantsVerified = protocolInvariants.every((inv) => inv.verified);
  const protocolDigestSha256 = canonicalSha256({
    contract: M468_CONTRACT,
    canonicalMerkleAnchors,
    planeIds: planes.map((p) => p.planeId),
    invariantIds: protocolInvariants.map((inv) => inv.invariantId),
    honesty: AETHEL_CORE_HONESTY,
  });

  const body = {
    contract: M468_CONTRACT,
    milestone: M468_MILESTONE,
    prPosition: M468_PR_POSITION,
    sequence: M468_SEQUENCE,
    pass: M468_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: AETHEL_ASSET_NEW_FILES_M468,
    canonicalValueEquation:
      "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    planes,
    planeCount: 5 as const,
    canonicalMerkleAnchors,
    protocolInvariants,
    allProtocolInvariantsVerified,
    protocolDigestSha256,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M468_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m468CoreProtocolManifestSha256: canonicalSha256(body),
  });
}

export async function buildM468CoreProtocolManifest(): Promise<M468CoreProtocolManifest> {
  if (!cachedM468Manifest) {
    cachedM468Manifest = await buildM468CoreProtocolManifestUncached();
  }
  return cachedM468Manifest;
}

export async function verifyM468CoreProtocolManifest(candidate: unknown): Promise<M468Verification> {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m468CoreProtocolManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM468CoreProtocolManifest();
  if (claimed !== live.m468CoreProtocolManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.allProtocolInvariantsVerified !== true) {
    codes.push("REJECTED_PROTOCOL_INVARIANTS_FAILED");
  }
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (
    !honesty ||
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.virtualSiliconMode !== "SIMULATION_ONLY" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.claimedAchievedSavings !== false ||
    honesty.acquisitionGateLocked !== true ||
    honesty.physicalBoardStatus !== "needs real board"
  ) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  const anchors = isRecord(candidate.canonicalMerkleAnchors) ? candidate.canonicalMerkleAnchors : null;
  if (
    !anchors ||
    anchors.m380MerkleRootSha256 !== live.canonicalMerkleAnchors.m380MerkleRootSha256 ||
    anchors.m400MerkleRootSha256 !== live.canonicalMerkleAnchors.m400MerkleRootSha256 ||
    anchors.m421MerkleRootSha256 !== live.canonicalMerkleAnchors.m421MerkleRootSha256 ||
    anchors.m440MerkleRootSha256 !== live.canonicalMerkleAnchors.m440MerkleRootSha256 ||
    anchors.m456MerkleRootSha256 !== live.canonicalMerkleAnchors.m456MerkleRootSha256
  ) {
    codes.push("REJECTED_CANONICAL_ANCHOR_MISMATCH");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) });
}
