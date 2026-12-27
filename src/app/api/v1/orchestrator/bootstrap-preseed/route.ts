import { NextRequest, NextResponse } from "next/server";
import { sha256Json } from "@/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  BP_HONESTY,
  BP_HONESTY_FOOTER,
  BP_SEQUENCE,
  buildM536TrajectoryManifest,
} from "@/lib/bootstrap-preseed/m536-bootstrap-to-preseed-trajectory";
import { buildM537MoatDossierManifest } from "@/lib/bootstrap-preseed/m537-compounding-moat-dossier";
import { buildM538IpLicensingManifest } from "@/lib/bootstrap-preseed/m538-ip-and-licensing-foundation";
import {
  buildM539ReadinessRubricManifest,
  runPreseedAdversarialProbes,
} from "@/lib/bootstrap-preseed/m539-preseed-readiness-rubric";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

const M540_CONTRACT = "aethel.bootstrap-preseed.m540-bootstrap-preseed-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseQuery(searchParams: URLSearchParams): ParsedQuery {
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

interface SourceManifests {
  readonly m536: ReturnType<typeof buildM536TrajectoryManifest>;
  readonly m537: ReturnType<typeof buildM537MoatDossierManifest>;
  readonly m538: ReturnType<typeof buildM538IpLicensingManifest>;
  readonly m539: ReturnType<typeof buildM539ReadinessRubricManifest>;
  readonly probes: ReturnType<typeof runPreseedAdversarialProbes>;
}

/*
 * Module-level memoization of the immutable Bootstrap -> Pre-Seed payload sources.
 * M537 executes the M488/M489 CPU_LIVE experience proofs, which costs tens of seconds.
 * Failures are never cached.
 */
let cachedSources: Promise<SourceManifests> | null = null;

function loadSources(): Promise<SourceManifests> {
  if (cachedSources === null) {
    const pending = (async (): Promise<SourceManifests> => {
      const m536 = buildM536TrajectoryManifest();
      const m537 = buildM537MoatDossierManifest();
      const m538 = buildM538IpLicensingManifest();
      const m539 = buildM539ReadinessRubricManifest(process.cwd(), { m536, m537, m538 });
      const probes = runPreseedAdversarialProbes();
      return Object.freeze({ m536, m537, m538, m539, probes });
    })();
    cachedSources = pending;
    pending.catch(() => {
      if (cachedSources === pending) cachedSources = null;
    });
  }
  return cachedSources;
}

/**
 * Read-only M540 Bootstrap -> Pre-Seed Studio API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405 with Allow: GET.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const { m536, m537, m538, m539, probes } = await loadSources();
    const summary = parsed.section === "summary";

    const baseBody = {
      ok: true as const,
      contract: M540_CONTRACT,
      milestone: "M540" as const,
      sequence: BP_SEQUENCE,
      route: "/api/v1/orchestrator/bootstrap-preseed" as const,
      section: parsed.section,
      readOnly: true as const,
      trajectory: summary
        ? {
            milestone: m536.milestone,
            manifestSha256: m536.m536TrajectoryManifestSha256,
            trajectory: m536.trajectory,
            counts: m536.counts,
            verifiedNowEntryIds: m536.verifiedNowEntryIds,
            gatedOnCustomerRunEntryIds: m536.gatedOnCustomerRunEntryIds,
            notEstablishedEntryIds: m536.notEstablishedEntryIds,
            stages: m536.stages.map((s) => ({ stageIndex: s.stageIndex, stageId: s.stageId, title: s.title })),
          }
        : m536,
      moatDossier: summary
        ? {
            milestone: m537.milestone,
            manifestSha256: m537.m537MoatDossierManifestSha256,
            allItemsVerified: m537.allItemsVerified,
            profileSeparationHeld: m537.profileSeparationHeld,
            profileAItemIds: m537.profileAItemIds,
            profileBItemIds: m537.profileBItemIds,
            items: m537.items.map((i) => ({
              itemId: i.itemId,
              milestone: i.milestone,
              profile: i.profile,
              evidenceMode: i.evidenceMode,
              verified: i.verified,
              sealedDigestSha256: i.sealedDigestSha256,
              sealedDigestKind: i.sealedDigestKind,
            })),
          }
        : m537,
      ipAndLicensing: summary
        ? {
            milestone: m538.milestone,
            manifestSha256: m538.m538IpLicensingManifestSha256,
            assetCount: m538.assetCount,
            allAssetsPresent: m538.allAssetsPresent,
            assetInventorySha256: m538.assetInventorySha256,
            billingWritesEnabled: m538.stage1Terms.billingWritesEnabled,
            humanCommercialApprovalRequired: m538.stage1Terms.humanCommercialApprovalRequired,
            licenseGranted: m538.stage1Terms.licenseGranted,
          }
        : m538,
      readinessRubric: summary
        ? {
            milestone: m539.milestone,
            manifestSha256: m539.m539ReadinessRubricManifestSha256,
            technicalCriteriaPassed: m539.technicalCriteriaPassed,
            technicalCriteriaTotal: m539.technicalCriteriaTotal,
            technicalReadinessScorePct: m539.technicalReadinessScorePct,
            openCommercialGateCount: m539.openCommercialGateCount,
            commercialGatesClosed: m539.commercialGatesClosed,
            rubricVerdict: m539.rubricVerdict,
          }
        : m539,
      antiOverclaimProbes: {
        honestClaimAccepted: probes.honestClaimAccepted,
        totalProbeCount: probes.totalProbeCount,
        rejectedProbeCount: probes.rejectedProbeCount,
        allProbesRejected: probes.allProbesRejected,
        probes: summary ? probes.probes.map((p) => ({ probeId: p.probeId, rejected: p.rejected })) : probes.probes,
      },
      honesty: BP_HONESTY,
      honestyFooter: BP_HONESTY_FOOTER,
      wallClockExcludedFromDigest: true as const,
    };

    return NextResponse.json({ ...baseBody, payloadSha256: sha256Json(baseBody) }, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "BOOTSTRAP_PRESEED_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}

function mutationNotAllowed(): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode: "METHOD_NOT_ALLOWED_READ_ONLY", allowed: ["GET"] },
    { status: 405, headers: MUTATION_HEADERS },
  );
}

export async function POST(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function PUT(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function PATCH(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function DELETE(): Promise<NextResponse> {
  return mutationNotAllowed();
}
