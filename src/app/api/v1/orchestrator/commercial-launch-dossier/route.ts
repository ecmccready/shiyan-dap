import { NextResponse, type NextRequest } from "next/server";
import {
  COMMERCIAL_LAUNCH_HONESTY,
  COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  COMMERCIAL_LAUNCH_SEQUENCE,
  buildM453BuyerProofBriefManifest,
  canonicalSha256,
} from "@/lib/commercial-launch/m453-buyer-proof-brief";
import { buildM454HonestDisclosureLedgerManifest } from "@/lib/commercial-launch/m454-honest-disclosure-ledger";
import { buildM455AgentHandoffBundleManifest } from "@/lib/commercial-launch/m455-agent-handoff-bundle";
import { buildM456LaunchMerkleGateManifest } from "@/lib/commercial-launch/m456-launch-merkle-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const M457_CONTRACT = "aethel.commercial-launch.m457-commercial-launch-studio-api/1" as const;
const M457_ROUTE = "/api/v1/orchestrator/commercial-launch-dossier" as const;

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

type QueryParseResult =
  | { readonly ok: true; readonly section: "all" | "brief" | "disclosures" | "bundle" | "merkle" }
  | { readonly ok: false; readonly errorCode: string; readonly detail: string };

const ALLOWED_SECTIONS = new Set(["all", "brief", "disclosures", "bundle", "merkle"]);

function parseQuery(params: URLSearchParams): QueryParseResult {
  const keys = Array.from(params.keys());
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) {
      return {
        ok: false,
        errorCode: "DUPLICATE_QUERY_PARAMETER",
        detail: `Duplicate query parameter: ${key}`,
      };
    }
    seen.add(key);
    if (key !== "section") {
      return {
        ok: false,
        errorCode: "UNKNOWN_QUERY_PARAMETER",
        detail: `Unknown query parameter: ${key}`,
      };
    }
  }
  const rawSection = params.get("section") ?? "all";
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return {
      ok: false,
      errorCode: "INVALID_SECTION_VALUE",
      detail: `Unsupported section: ${rawSection}`,
    };
  }
  return {
    ok: true,
    section: rawSection as "all" | "brief" | "disclosures" | "bundle" | "merkle",
  };
}

/**
 * Read-only M457 Commercial Launch Dossier Studio API: returns Compute/Silicon Launch Readiness,
 * M453 Proof Brief, M454 Honest Disclosure Ledger, M455 Agent Handoff Bundle v2, and M456 Merkle
 * lineage & fail-closed tamper/overclaim gate status. GET only; Cache-Control: no-store;
 * zero mutations, zero secrets, wall clock excluded from digest.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }

    const m453 = buildM453BuyerProofBriefManifest();
    const m454 = buildM454HonestDisclosureLedgerManifest();
    const [m455, m456] = await Promise.all([
      buildM455AgentHandoffBundleManifest(),
      buildM456LaunchMerkleGateManifest(),
    ]);

    const readiness = Object.freeze({
      vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
      commercialPathStages: m455.bundle.commercialPath.map((s) => s.label),
      gateVerdict: m456.gateVerdict,
      merkleRootSha256: m456.lineage.merkleRootSha256,
      merkleLeafCount: m456.lineage.leafCount,
      allInclusionProofsVerified: m456.lineage.allInclusionProofsVerified,
      tamperProbesRejected: `${m456.tamperProbesRejectedCount}/${m456.tamperProbeCount}`,
      allTamperProbesRejectedFailClosed: m456.allTamperProbesRejectedFailClosed,
      bundleSha256: m455.bundle.bundleSha256,
    });

    const body: Record<string, unknown> = {
      ok: true,
      contract: M457_CONTRACT,
      milestone: "M457",
      sequence: COMMERCIAL_LAUNCH_SEQUENCE,
      route: M457_ROUTE,
      readOnly: true,
      section: parsed.section,
      readiness,
      honesty: COMMERCIAL_LAUNCH_HONESTY,
      honestyFooter: COMMERCIAL_LAUNCH_HONESTY_FOOTER,
      wallClockExcludedFromDigest: true,
    };

    if (parsed.section === "all" || parsed.section === "brief") {
      body.proofBrief = {
        manifestSha256: m453.m453BuyerProofBriefManifestSha256,
        brief: m453.brief,
      };
    }
    if (parsed.section === "all" || parsed.section === "disclosures") {
      body.disclosureLedger = {
        manifestSha256: m454.m454HonestDisclosureLedgerManifestSha256,
        entryCount: m454.entryCount,
        nonWinEntryCount: m454.nonWinEntryCount,
        boundaryEntryCount: m454.boundaryEntryCount,
        entries: m454.entries,
      };
    }
    if (parsed.section === "all" || parsed.section === "bundle") {
      body.agentHandoffBundle = {
        manifestSha256: m455.m455AgentHandoffBundleManifestSha256,
        bundle: m455.bundle,
      };
    }
    if (parsed.section === "all" || parsed.section === "merkle") {
      body.merkleVerification = {
        manifestSha256: m456.m456LaunchMerkleGateManifestSha256,
        merkleRootSha256: m456.lineage.merkleRootSha256,
        leafCount: m456.lineage.leafCount,
        allInclusionProofsVerified: m456.lineage.allInclusionProofsVerified,
        allLeafBodiesIntact: m456.lineage.allLeafBodiesIntact,
        tamperProbeCount: m456.tamperProbeCount,
        tamperProbesRejectedCount: m456.tamperProbesRejectedCount,
        allTamperProbesRejectedFailClosed: m456.allTamperProbesRejectedFailClosed,
        gateVerdict: m456.gateVerdict,
      };
    }

    const payloadSha256 = canonicalSha256("m457-commercial-launch-studio-api", body);
    return NextResponse.json({ ...body, payloadSha256 }, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "COMMERCIAL_LAUNCH_DOSSIER_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
