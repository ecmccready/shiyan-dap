import { NextRequest, NextResponse } from "next/server";
import { canonicalSha256 } from "@/lib/equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { buildM496PilotAcceptanceEngineManifest } from "@/lib/production-launch/m496-pilot-acceptance-engine";
import { buildM497BuyerEvalPackageManifest } from "@/lib/production-launch/m497-buyer-eval-package";
import { buildM498AgentProofPackManifest } from "@/lib/production-launch/m498-agent-proof-pack";
import { buildM499PilotKitGateManifest } from "@/lib/production-launch/m499-pilot-kit-gate";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const M500_CONTRACT = "aethel.production-launch.m500-pilot-evaluation-kit-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parsePilotKitQuery(searchParams: URLSearchParams): ParsedQuery {
  const seen = new Set<string>();
  for (const [key] of searchParams.entries()) {
    if (key !== "section") {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Unknown query parameter: " + key };
    }
    if (seen.has(key)) {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Duplicate query parameter: " + key };
    }
    seen.add(key);
  }
  const rawSection = searchParams.get("section");
  if (rawSection === null) return { ok: true, section: "full" };
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Invalid section value: " + rawSection };
  }
  return { ok: true, section: rawSection as "full" | "summary" };
}

/**
 * Read-only M500 Pilot Evaluation Kit Studio API.
 *
 * Returns the pilot acceptance engine (M496), buyer evaluation package (M497),
 * acquisition-agent executive proof pack (M498), and pilot kit tamper gate status (M499).
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * GET only; zero mutations, zero secrets, zero billing.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parsePilotKitQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const m496 = buildM496PilotAcceptanceEngineManifest();
    const m497 = buildM497BuyerEvalPackageManifest();
    const m498 = buildM498AgentProofPackManifest();
    const m499 = buildM499PilotKitGateManifest();
    const summary = parsed.section === "summary";

    const baseBody = {
      ok: true as const,
      contract: M500_CONTRACT,
      milestone: "M500" as const,
      sequence:
        "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const,
      route: "/api/v1/orchestrator/pilot-evaluation-kit" as const,
      section: parsed.section,
      readOnly: true as const,
      pilotAcceptanceEngine: summary
        ? {
            milestone: m496.milestone,
            manifestSha256: m496.m496PilotAcceptanceEngineManifestSha256,
            stageGates: m496.stageGates.map((s) => ({ stageOrder: s.stageOrder, displayName: s.displayName, status: s.status })),
            acceptanceDecision: m496.acceptanceDecision,
            acceptanceGranted: m496.acceptanceGranted,
          }
        : m496,
      buyerEvalPackage: summary
        ? {
            milestone: m497.milestone,
            buyerEvalPackageSha256: m497.buyerEvalPackageSha256,
            expectedDigestCount: m497.expectedDigests.length,
            allExpectedDigestsVerified: m497.allExpectedDigestsVerified,
          }
        : m497,
      agentProofPack: summary
        ? {
            milestone: m498.milestone,
            agentProofPackSha256: m498.agentProofPackSha256,
            headlineWinCount: m498.headlineWins.length,
            objectionResponseCount: m498.objectionResponses.length,
            nonWinDisclosureCount: m498.nonWinDisclosureCount,
          }
        : m498,
      pilotKitGate: summary
        ? {
            milestone: m499.milestone,
            pilotKitGateManifestSha256: m499.pilotKitGateManifestSha256,
            gateVerdict: m499.gateVerdict,
            adversarialProbeCount: m499.adversarialProbeCount,
            adversarialRejectedCount: m499.adversarialRejectedCount,
          }
        : m499,
      honesty: {
        liveExecutionSubstrate: "CPU_LIVE" as const,
        gpuTpuStatus: "NOT_AVAILABLE" as const,
        virtualSiliconMode: "SIMULATION_ONLY" as const,
        canOverrideCpuGate: false as const,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
        claimedAchievedSavings: false as const,
        acquisitionGateLocked: true as const,
        acquisitionGateLabel: "LOCKED (0 of 5)" as const,
        billingWritesEnabled: false as const,
        physicalBoardStatus: "needs real board" as const,
      },
      honestyFooter: m496.honestyFooter,
      wallClockExcludedFromDigest: true as const,
    };

    return NextResponse.json({ ...baseBody, payloadSha256: canonicalSha256(baseBody) }, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "PILOT_EVALUATION_KIT_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
