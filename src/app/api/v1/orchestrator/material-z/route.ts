import { NextRequest, NextResponse } from "next/server";
import { canonicalSha256 } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM583Manifest, MATERIAL_Z_HONESTY, MATERIAL_Z_HONESTY_FOOTER, MATERIAL_Z_SCOPE } from "@/lib/material-z/m583-structural-memory-work-hardening";
import { buildM584Manifest } from "@/lib/material-z/m584-material-z-sealed-ledger";
import { buildM585Manifest } from "@/lib/material-z/m585-material-z-replay-verifier";
import { buildM586Manifest } from "@/lib/material-z/m586-material-z-anti-overclaim-gate";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

const M587_CONTRACT = "aethel.material-z.m587-material-z-studio-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseMaterialZQuery(searchParams: URLSearchParams): ParsedQuery {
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

type M583Manifest = ReturnType<typeof buildM583Manifest>;
type M584Manifest = ReturnType<typeof buildM584Manifest>;
type M585Manifest = ReturnType<typeof buildM585Manifest>;
type M586Manifest = ReturnType<typeof buildM586Manifest>;

interface MaterialZSourceManifests {
  readonly m583: M583Manifest;
  readonly m584: M584Manifest;
  readonly m585: M585Manifest;
  readonly m586: M586Manifest;
}

interface CachedPayload {
  readonly body: Record<string, unknown>;
}

let cachedSources: Promise<MaterialZSourceManifests> | null = null;
const cachedPayloads = new Map<"full" | "summary", CachedPayload>();

/** Memoized immutable sources. A failed build clears the memo so failures are never cached. */
function loadSources(): Promise<MaterialZSourceManifests> {
  if (cachedSources === null) {
    const pending = Promise.resolve().then((): MaterialZSourceManifests => {
      const m583 = buildM583Manifest();
      const m584 = buildM584Manifest();
      const m585 = buildM585Manifest();
      const m586 = buildM586Manifest();
      return Object.freeze({ m583, m584, m585, m586 });
    });
    cachedSources = pending;
    pending.catch(() => {
      if (cachedSources === pending) cachedSources = null;
    });
  }
  return cachedSources;
}

function buildBody(section: "full" | "summary", s: MaterialZSourceManifests): Record<string, unknown> {
  const summary = section === "summary";
  const { m583, m584, m585, m586 } = s;
  const baseBody: Record<string, unknown> = {
    ok: true,
    contract: M587_CONTRACT,
    milestone: "M587",
    sequence: m583.sequence,
    pass: m583.pass,
    prPosition: "Pass 2, PR 5 of 5",
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    readOnly: true,
    section,
    materialZScope: MATERIAL_Z_SCOPE,
    structuralMemoryWorkHardening: summary
      ? {
          milestone: m583.milestone,
          manifestSha256: m583.m583ManifestSha256,
          taxonomyDisjoint: m583.taxonomyDisjoint,
          structuralMemory: m583.structuralMemory.map((x) => ({
            snapshotId: x.snapshotId,
            recordCount: x.recordCount,
            motifPriorCount: x.motifPriorCount,
            verifiedWinCount: x.verifiedWinCount,
            negativePriorCount: x.negativePriorCount,
            nonWinCount: x.nonWinCount,
            storeSha256: x.storeSha256,
            sealedStoreVerified: x.sealedStoreVerified,
          })),
          workHardeningCurve: m583.workHardeningCurve,
          gen2StiffnessS1: m583.gen2StiffnessS1,
          gen3StiffnessS1: m583.gen3StiffnessS1,
          gen3StiffnessS2: m583.gen3StiffnessS2,
          gen3ConstructReductionS2VsCold: m583.gen3ConstructReductionS2VsCold,
          gen3ColdBreakEvenNStar: m583.gen3ColdBreakEvenNStar,
          gen3S2GuidedBreakEvenNStar: m583.gen3S2GuidedBreakEvenNStar,
          gen3SingleRunHonestlyNotPromoted: m583.gen3SingleRunHonestlyNotPromoted,
          fiveTermConservationHolds: m583.fiveTermConservationHolds,
          lookupChargedOnEveryGuidedArm: m583.lookupChargedOnEveryGuidedArm,
          oodPreservation: m583.oodPreservation,
        }
      : m583,
    materialZSealedLedger: summary
      ? {
          milestone: m584.milestone,
          manifestSha256: m584.m584ManifestSha256,
          ledgerHeadSha256: m584.ledger.headSha256,
          entryCount: m584.ledger.entries.length,
          ledgerEntryKinds: m584.ledgerEntryKinds,
          hashChainVerified: m584.hashChainVerified,
          merkleRootSha256: m584.lineage.merkleRootSha256,
          leafCount: m584.lineage.leafCount,
          verifiedInclusionProofCount: m584.lineage.verifiedInclusionProofCount,
          canonicalUpstreamRoots: m584.canonicalUpstreamRoots.map((u) => ({ milestone: u.milestone, canonicalPrefix: u.canonicalPrefix, prefixMatched: u.prefixMatched })),
        }
      : m584,
    materialZReplayVerifier: summary
      ? {
          milestone: m585.milestone,
          manifestSha256: m585.m585ManifestSha256,
          verdict: m585.verdict,
          passedCheckCount: m585.passedCheckCount,
          checkCount: m585.checkCount,
          replayedArmCount: m585.replayedArmCount,
          replayedFamilyConstructionCount: m585.replayedFamilyConstructionCount,
          tamperRejectedCount: m585.tamperRejectedCount,
          tamperProbeCount: m585.tamperProbeCount,
        }
      : m585,
    antiOverclaimGate: summary
      ? {
          milestone: m586.milestone,
          manifestSha256: m586.m586ManifestSha256,
          gateVerdict: m586.gateVerdict,
          rejectedProbeCount: m586.rejectedProbeCount,
          totalProbeCount: m586.totalProbeCount,
          honestClaimAccepted: m586.honestClaimAccepted,
        }
      : m586,
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true,
  };
  return { ...baseBody, payloadSha256: canonicalSha256(baseBody) };
}

/**
 * Read-only M587 Computational Material Z Studio API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405 with Allow: GET. Failures are never cached.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseMaterialZQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const cached = cachedPayloads.get(parsed.section);
    if (cached !== undefined) {
      return NextResponse.json(cached.body, { status: 200, headers: RESPONSE_HEADERS });
    }
    const sources = await loadSources();
    const body = buildBody(parsed.section, sources);
    cachedPayloads.set(parsed.section, { body });
    return NextResponse.json(body, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "MATERIAL_Z_API_UNAVAILABLE_FAIL_CLOSED" },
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

