import { NextRequest, NextResponse } from "next/server";
import {
  M433_HONESTY_FOOTER,
  sha256Json,
} from "@/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM501MerkleContinuityManifest } from "@/lib/production-launch/m501-merkle-continuity-auditor";
import { buildM502SloBudgetManifest } from "@/lib/production-launch/m502-slo-budget-verifier";
import { buildM503DriftAlarmManifest } from "@/lib/production-launch/m503-drift-alarm-engine";
import { buildM504GovernanceManifest } from "@/lib/production-launch/m504-governance-manifest";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const M505_CONTRACT = "aethel.production-launch.m505-launch-telemetry-studio-api/1" as const;
const M505_ROUTE = "/api/v1/orchestrator/launch-telemetry" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseLaunchTelemetryQuery(searchParams: URLSearchParams): ParsedQuery {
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

function methodNotAllowed(): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode: "METHOD_NOT_ALLOWED_READ_ONLY", route: M505_ROUTE, allowedMethods: ["GET"] },
    { status: 405, headers: { ...RESPONSE_HEADERS, Allow: "GET" } },
  );
}

/**
 * Read-only M505 Launch Telemetry Studio API.
 *
 * Exposes cross-plane Merkle continuity (M501), SLO reproducibility status (M502),
 * drift-alarm readiness (M503), and the horizontal governance manifest (M504).
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * GET only; zero mutations, zero secrets, zero billing.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseLaunchTelemetryQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const summary = parsed.section === "summary";

    const m501 = await buildM501MerkleContinuityManifest();
    const m502 = await buildM502SloBudgetManifest();
    const m503 = await buildM503DriftAlarmManifest();
    const m504 = await buildM504GovernanceManifest();

    const baseBody = {
      ok: true as const,
      contract: M505_CONTRACT,
      milestone: "M505" as const,
      sequence: "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const,
      route: M505_ROUTE,
      section: parsed.section,
      readOnly: true as const,
      merkleContinuity: {
        milestone: m501.milestone,
        manifestSha256: m501.m501MerkleContinuityManifestSha256,
        continuityRootSha256: m501.continuityRootSha256,
        linkCount: m501.linkCount,
        continuityVerified: m501.continuityVerified,
        allPinnedCanonicalRootsMatched: m501.allPinnedCanonicalRootsMatched,
        mismatchProbesDetected: String(m501.mismatchGate.detectedProbeCount) + "/" + String(m501.mismatchGate.totalProbeCount),
        links: summary
          ? m501.links.map((l) => ({ milestone: l.milestone, kind: l.kind, digestSha256: l.digestSha256 }))
          : m501.links,
      },
      sloReproducibility: {
        milestone: m502.milestone,
        manifestSha256: m502.m502SloBudgetManifestSha256,
        deterministicReplayMatch: m502.deterministicReplayMatch,
        sloVerdict: m502.sloVerdict,
        budgets: m502.budgets,
        evaluators: m502.evaluators.map((e) => ({
          evaluatorId: e.evaluatorId,
          deterministicReplayMatch: e.deterministicReplayMatch,
          sealedDigestSha256: e.sealedDigestRun1Sha256,
          sloStatus: e.sloStatus,
          observed: e.observed,
        })),
      },
      driftAlarm: {
        milestone: m503.milestone,
        manifestSha256: m503.m503DriftAlarmManifestSha256,
        driftAlarmReadiness: m503.driftAlarmReadiness,
        alarmState: m503.liveEvaluation.alarmState,
        allInvariantsHeld: m503.allInvariantsHeld,
        regressionInjectionsDetected:
          String(m503.regressionInjections.detectedInjectionCount) + "/" + String(m503.regressionInjections.totalInjectionCount),
        invariantChecks: m503.liveEvaluation.checks,
        snapshot: m503.snapshot,
        preservedLearningEvidence: m503.preservedLearningEvidence,
      },
      governanceManifest: summary
        ? {
            milestone: m504.milestone,
            manifestSha256: m504.m504GovernanceManifestSha256,
            governanceSealSha256: m504.governanceSealSha256,
            governancePosture: m504.governancePosture,
            satisfiedControlCount: m504.satisfiedControlCount,
            controlCount: m504.controlCount,
            horizontalScope: m504.horizontalScope,
          }
        : m504,
      honesty: {
        liveExecutionSubstrate: "CPU_LIVE" as const,
        modelMode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        billingWritesEnabled: false as const,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
        acquisitionGate: "LOCKED (0 of 5)" as const,
        physicalBoardStatus: "needs real board" as const,
        outOfRangeExtrapolationStatus: "NOT_PROMOTED" as const,
      },
      honestyFooter: M433_HONESTY_FOOTER,
      wallClockExcludedFromDigest: true as const,
    };

    // Host-observed latency/heap values vary per run; exclude them from the payload digest.
    const digestBody = {
      ...baseBody,
      sloReproducibility: {
        ...baseBody.sloReproducibility,
        evaluators: baseBody.sloReproducibility.evaluators.map((e) => {
          const { observed: _observed, ...rest } = e;
          void _observed;
          return rest;
        }),
      },
    };

    return NextResponse.json({ ...baseBody, payloadSha256: sha256Json(digestBody) }, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "LAUNCH_TELEMETRY_STUDIO_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}

export async function POST(): Promise<NextResponse> {
  return methodNotAllowed();
}

export async function PUT(): Promise<NextResponse> {
  return methodNotAllowed();
}

export async function PATCH(): Promise<NextResponse> {
  return methodNotAllowed();
}

export async function DELETE(): Promise<NextResponse> {
  return methodNotAllowed();
}
