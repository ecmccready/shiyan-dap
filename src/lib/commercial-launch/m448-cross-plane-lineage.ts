/**
 * M448: Canonical Merkle Root Parity Fix & Cross-Plane Provenance Lineage Verifier.
 *
 * Commercial Launch Readiness (Compute/Silicon First Vertical), Pass 1, PR 1 of 5 (M448-M452).
 *
 * Verifies:
 *   1. Route parity: GET /api/v1/orchestrator/equivalent-linear-material returns the exact
 *      canonical M440 Merkle root (24a3535d...) instead of the legacy M442L tag digest (ff9c8751...).
 *   2. Cross-plane provenance across M380 (nonlinear dynamics), M400 (foundry dynamics),
 *      M421 (virtual GPU trajectory), and M440 (equivalent-linear material).
 *   3. Strict evidence boundaries: CPU_LIVE sole live substrate, SIMULATION_ONLY models,
 *      canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, acquisition gate LOCKED (0 of 5).
 */
import { NextRequest } from "next/server";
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
import { GET as getEquivalentLinearStudioRoute } from "../../app/api/v1/orchestrator/equivalent-linear-material/route";

export const M448_CONTRACT = "aethel.commercial-launch.m448-cross-plane-lineage/1" as const;
export const M448_MILESTONE = "M448" as const;
export const M448_SEQUENCE = "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;
export const M448_PASS = "PASS_1_CONSISTENCY_OOD_VALUE_PIPELINE_GATE" as const;
export const M448_ROUTE = "/api/v1/orchestrator/equivalent-linear-material" as const;
export const M448_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export interface PlaneMerkleAnchor {
  readonly milestone: "M380" | "M400" | "M421" | "M440";
  readonly planeName: string;
  readonly merkleRootSha256: string;
  readonly leafCount: number;
  readonly verifiedInclusionProofCount: number;
  readonly manifestSha256: string;
}

export interface CrossPlaneLinkCheck {
  readonly linkId: string;
  readonly fromMilestone: "M400" | "M421" | "M440";
  readonly targetMilestone: "M380" | "M400";
  readonly expectedAnchorSha256: string;
  readonly observedAnchorSha256: string | null;
  readonly matched: boolean;
}

export interface RouteParityCheck {
  readonly route: typeof M448_ROUTE;
  readonly httpStatus: number;
  readonly canonicalM440RootSha256: string;
  readonly routeReportedRootSha256: string | null;
  readonly routeRootMatchesM440: boolean;
  readonly routePayloadSha256Valid: boolean;
  readonly routeLeafCount: number | null;
  readonly routeVerifiedInclusionProofCount: number | null;
}

export interface M448CrossPlaneLineageManifest {
  readonly contract: typeof M448_CONTRACT;
  readonly milestone: typeof M448_MILESTONE;
  readonly sequence: typeof M448_SEQUENCE;
  readonly pass: typeof M448_PASS;
  readonly planes: readonly PlaneMerkleAnchor[];
  readonly crossPlaneLinks: readonly CrossPlaneLinkCheck[];
  readonly allCrossPlaneLinksMatched: boolean;
  readonly routeParity: RouteParityCheck;
  readonly allChecksPassed: boolean;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    virtualModelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M448_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m448CrossPlaneLineageManifestSha256: string;
}

export interface M448Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function findLeafAnchor(
  leaves: readonly Readonly<{ leafId: string; anchorSha256: string }>[],
  prefix: string,
): string | null {
  const found = leaves.find((l) => l.leafId.includes(prefix));
  return found ? found.anchorSha256 : null;
}

export async function buildM448CrossPlaneLineageManifestUncached(): Promise<M448CrossPlaneLineageManifest> {
  const [m380, m400, m421, m440, routeRes] = await Promise.all([
    buildM380NonlinearDynamicsMerkleLineageManifest(),
    buildM400FoundryDynamicsMerkleLineageManifest(),
    buildM421VgpuTrajectoryMerkleLineageManifest(),
    buildM440EquivalentLinearMerkleLineageManifest(),
    getEquivalentLinearStudioRoute(new NextRequest("http://localhost" + M448_ROUTE)),
  ]);

  const planes: readonly PlaneMerkleAnchor[] = Object.freeze([
    Object.freeze({
      milestone: "M380" as const,
      planeName: "Nonlinear Compute Dynamics",
      merkleRootSha256: m380.lineage.merkleRootSha256,
      leafCount: m380.lineage.leafCount,
      verifiedInclusionProofCount: m380.lineage.inclusionProofs.length,
      manifestSha256: m380.m380NonlinearDynamicsMerkleLineageManifestSha256,
    }),
    Object.freeze({
      milestone: "M400" as const,
      planeName: "Nonlinear Foundry Dynamics",
      merkleRootSha256: m400.lineage.merkleRootSha256,
      leafCount: m400.lineage.leafCount,
      verifiedInclusionProofCount: m400.lineage.inclusionProofs.length,
      manifestSha256: m400.m400FoundryDynamicsMerkleLineageManifestSha256,
    }),
    Object.freeze({
      milestone: "M421" as const,
      planeName: "Virtual GPU Trajectory",
      merkleRootSha256: m421.lineage.merkleRootSha256,
      leafCount: m421.lineage.leafCount,
      verifiedInclusionProofCount: m421.lineage.inclusionProofs.length,
      manifestSha256: m421.m421VgpuTrajectoryMerkleLineageManifestSha256,
    }),
    Object.freeze({
      milestone: "M440" as const,
      planeName: "Equivalent-Linear Virtual Material",
      merkleRootSha256: m440.lineage.merkleRootSha256,
      leafCount: m440.lineage.leafCount,
      verifiedInclusionProofCount: m440.lineage.verifiedInclusionProofCount,
      manifestSha256: m440.m440EquivalentLinearMerkleLineageManifestSha256,
    }),
  ]);

  const m400M380 = findLeafAnchor(m400.lineage.leaves, "M380");
  const m421M380 = findLeafAnchor(m421.lineage.leaves, "M380");
  const m421M400 = findLeafAnchor(m421.lineage.leaves, "M400");
  const m440M380 = findLeafAnchor(m440.lineage.leaves, "M380");
  const m440M400 = findLeafAnchor(m440.lineage.leaves, "M400");

  const crossPlaneLinks: readonly CrossPlaneLinkCheck[] = Object.freeze([
    Object.freeze({
      linkId: "M400_ANCHORS_M380",
      fromMilestone: "M400" as const,
      targetMilestone: "M380" as const,
      expectedAnchorSha256: m380.lineage.merkleRootSha256,
      observedAnchorSha256: m400M380,
      matched: m400M380 === m380.lineage.merkleRootSha256,
    }),
    Object.freeze({
      linkId: "M421_ANCHORS_M380",
      fromMilestone: "M421" as const,
      targetMilestone: "M380" as const,
      expectedAnchorSha256: m380.lineage.merkleRootSha256,
      observedAnchorSha256: m421M380,
      matched: m421M380 === m380.lineage.merkleRootSha256,
    }),
    Object.freeze({
      linkId: "M421_ANCHORS_M400",
      fromMilestone: "M421" as const,
      targetMilestone: "M400" as const,
      expectedAnchorSha256: m400.lineage.merkleRootSha256,
      observedAnchorSha256: m421M400,
      matched: m421M400 === m400.lineage.merkleRootSha256,
    }),
    Object.freeze({
      linkId: "M440_ANCHORS_M380",
      fromMilestone: "M440" as const,
      targetMilestone: "M380" as const,
      expectedAnchorSha256: m380.lineage.merkleRootSha256,
      observedAnchorSha256: m440M380,
      matched: m440M380 === m380.lineage.merkleRootSha256,
    }),
    Object.freeze({
      linkId: "M440_ANCHORS_M400",
      fromMilestone: "M440" as const,
      targetMilestone: "M400" as const,
      expectedAnchorSha256: m400.lineage.merkleRootSha256,
      observedAnchorSha256: m440M400,
      matched: m440M400 === m400.lineage.merkleRootSha256,
    }),
  ]);

  const routeJson: unknown = await routeRes.json();
  let routeReportedRootSha256: string | null = null;
  let routeLeafCount: number | null = null;
  let routeVerifiedInclusionProofCount: number | null = null;
  let routePayloadSha256Valid = false;

  if (isRecord(routeJson)) {
    const lineage = isRecord(routeJson.merkleLineage) ? routeJson.merkleLineage : null;
    if (lineage) {
      routeReportedRootSha256 = typeof lineage.merkleRootSha256 === "string" ? lineage.merkleRootSha256 : null;
      routeLeafCount = typeof lineage.leafCount === "number" ? lineage.leafCount : null;
      routeVerifiedInclusionProofCount =
        typeof lineage.verifiedInclusionProofCount === "number" ? lineage.verifiedInclusionProofCount : null;
    }
    const { payloadSha256, ...routeBody } = routeJson;
    if (typeof payloadSha256 === "string" && payloadSha256 === canonicalSha256(routeBody)) {
      routePayloadSha256Valid = true;
    }
  }

  const routeParity: RouteParityCheck = Object.freeze({
    route: M448_ROUTE,
    httpStatus: routeRes.status,
    canonicalM440RootSha256: m440.lineage.merkleRootSha256,
    routeReportedRootSha256,
    routeRootMatchesM440: routeReportedRootSha256 === m440.lineage.merkleRootSha256,
    routePayloadSha256Valid,
    routeLeafCount,
    routeVerifiedInclusionProofCount,
  });

  const allCrossPlaneLinksMatched = crossPlaneLinks.every((l) => l.matched);
  const allChecksPassed =
    allCrossPlaneLinksMatched &&
    routeParity.httpStatus === 200 &&
    routeParity.routeRootMatchesM440 &&
    routeParity.routePayloadSha256Valid &&
    EL_HONESTY.canOverrideCpuGate === false;

  const body = {
    contract: M448_CONTRACT,
    milestone: M448_MILESTONE,
    sequence: M448_SEQUENCE,
    pass: M448_PASS,
    planes,
    crossPlaneLinks,
    allCrossPlaneLinksMatched,
    routeParity,
    allChecksPassed,
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      virtualModelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M448_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m448CrossPlaneLineageManifestSha256: canonicalSha256(body),
  });
}

let cachedM448: Promise<M448CrossPlaneLineageManifest> | null = null;
export function buildM448CrossPlaneLineageManifest(): Promise<M448CrossPlaneLineageManifest> {
  if (cachedM448 === null) cachedM448 = buildM448CrossPlaneLineageManifestUncached();
  return cachedM448;
}

export async function verifyM448CrossPlaneLineageManifest(candidate: unknown): Promise<M448Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m448CrossPlaneLineageManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM448CrossPlaneLineageManifest();
  if (claimed !== live.m448CrossPlaneLineageManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.allChecksPassed !== true) codes.push("REJECTED_LINEAGE_CHECKS_FAILED");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
