import { NextRequest, NextResponse } from "next/server";
import {
  HONESTY_POSTURE,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "@/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM478FourWayCompoundingProof } from "@/lib/aethel-asset/m478-four-way-compounding";
import { runM479ExtrapolationGuardBenchmark } from "@/lib/aethel-asset/m479-extrapolation-guard";
import { buildM480AdvantageScoreboardManifest } from "@/lib/aethel-asset/m480-advantage-scoreboard";
import { buildM481AethelAssetMerkleLineageManifest } from "@/lib/aethel-asset/m481-asset-merkle";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const M482_CONTRACT = "aethel.aethel-asset.m482-aethel-asset-studio-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseAethelAssetQuery(searchParams: URLSearchParams): ParsedQuery {
  const seen = new Set<string>();
  for (const [key] of searchParams.entries()) {
    if (key !== "section") {
      return {
        ok: false,
        errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED",
        reason: "Unknown query parameter: " + key,
      };
    }
    if (seen.has(key)) {
      return {
        ok: false,
        errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED",
        reason: "Duplicate query parameter: " + key,
      };
    }
    seen.add(key);
  }
  const rawSection = searchParams.get("section");
  if (rawSection === null) return { ok: true, section: "full" };
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return {
      ok: false,
      errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED",
      reason: "Invalid section value: " + rawSection,
    };
  }
  return { ok: true, section: rawSection as "full" | "summary" };
}

/**
 * Read-only M482 Aethel Asset Studio API.
 *
 * Returns consolidated 4-way compounding proof (M478), bounded out-of-range extrapolation guard (M479),
 * computational advantage scoreboard & non-win registry (M480), and Merkle lineage (M481).
 * Unknown or duplicate query parameters fail closed with HTTP 400.
 * GET only; zero mutations, zero secrets, zero billing.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseAethelAssetQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }

    const m478 = runM478FourWayCompoundingProof();
    const m479 = runM479ExtrapolationGuardBenchmark();
    const m480 = buildM480AdvantageScoreboardManifest();
    const m481 = await buildM481AethelAssetMerkleLineageManifest();

    const baseBody = {
      ok: true as const,
      contract: M482_CONTRACT,
      milestone: "M482" as const,
      sequence: "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const,
      route: "/api/v1/orchestrator/aethel-asset" as const,
      section: parsed.section,
      readOnly: true as const,
      merkleLineage: {
        merkleRootSha256: m481.lineage.merkleRootSha256,
        leafCount: m481.lineage.leafCount,
        verifiedInclusionProofCount: m481.lineage.verifiedInclusionProofCount,
        allInclusionProofsVerified: m481.lineage.allInclusionProofsVerified,
        allTamperProbesRejected: m481.tamperGate.allTamperProbesRejected,
        canonicalUpstreamRoots: m481.canonicalUpstreamRoots,
        leaves: m481.lineage.leaves,
      },
      fourWayCompounding:
        parsed.section === "summary"
          ? {
              milestone: m478.milestone,
              manifestSha256: m478.m478FourWayCompoundingManifestSha256,
              headlineMetrics: m478.headlineMetrics,
              promotedStageIds: m478.promotedStageIds,
              notPromotedStageIds: m478.notPromotedStageIds,
              learningEvidenceCount: m478.learningEvidence.length,
            }
          : m478,
      extrapolationGuard:
        parsed.section === "summary"
          ? {
              milestone: m479.milestone,
              manifestSha256: m479.m479ExtrapolationGuardManifestSha256,
              interpolationPreservation: m479.interpolationPreservation,
              overall: m479.overall,
              learningEvidenceCount: m479.learningEvidence.length,
            }
          : m479,
      advantageScoreboard:
        parsed.section === "summary"
          ? {
              milestone: m480.milestone,
              manifestSha256: m480.m480AdvantageScoreboardManifestSha256,
              counts: m480.counts,
            }
          : m480,
      honesty: {
        liveExecutionSubstrate: "CPU_LIVE" as const,
        modelMode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
        acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
        physicalBoardStatus: "needs real board" as const,
        zeroHardwareParityOrSpeedupClaim: true as const,
      },
      honestyFooter: M433_HONESTY_FOOTER,
      wallClockExcludedFromDigest: true as const,
    };

    const payload = {
      ...baseBody,
      payloadSha256: sha256Json(baseBody),
    };

    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "AETHEL_ASSET_STUDIO_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
