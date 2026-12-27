import { NextRequest, NextResponse } from "next/server";
import { sha256Json } from "@/lib/multigen-successor/m568-multigen-sealed-ledger";
import { buildM568MultigenSealedLedgerManifest } from "@/lib/multigen-successor/m568-multigen-sealed-ledger";
import { buildM569MultigenReplayVerifierManifest } from "@/lib/multigen-successor/m569-multigen-replay-verifier";
import { buildM570ConstructionCostDecayCurveManifest } from "@/lib/multigen-successor/m570-construction-cost-decay-curve";
import { buildM571MultigenAntiOverclaimGateManifest } from "@/lib/multigen-successor/m571-multigen-anti-overclaim-gate";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

const M572_CONTRACT = "aethel.multigen-successor.m572-multigen-successor-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseMultigenQuery(searchParams: URLSearchParams): ParsedQuery {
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

type M568Manifest = ReturnType<typeof buildM568MultigenSealedLedgerManifest>;
type M569Manifest = ReturnType<typeof buildM569MultigenReplayVerifierManifest>;
type M570Manifest = ReturnType<typeof buildM570ConstructionCostDecayCurveManifest>;
type M571Manifest = ReturnType<typeof buildM571MultigenAntiOverclaimGateManifest>;

interface MultigenSourceManifests {
  readonly m568: M568Manifest;
  readonly m569: M569Manifest;
  readonly m570: M570Manifest;
  readonly m571: M571Manifest;
}

interface CachedPayload {
  readonly body: Record<string, unknown>;
}

let cachedSources: Promise<MultigenSourceManifests> | null = null;
const cachedPayloads = new Map<"full" | "summary", CachedPayload>();

/** Memoized immutable sources. A failed build clears the memo so failures are never cached. */
function loadSources(): Promise<MultigenSourceManifests> {
  if (cachedSources === null) {
    const pending = Promise.resolve().then((): MultigenSourceManifests => {
      const m568 = buildM568MultigenSealedLedgerManifest();
      const m569 = buildM569MultigenReplayVerifierManifest();
      const m570 = buildM570ConstructionCostDecayCurveManifest();
      const m571 = buildM571MultigenAntiOverclaimGateManifest();
      return Object.freeze({ m568, m569, m570, m571 });
    });
    cachedSources = pending;
    pending.catch(() => {
      if (cachedSources === pending) cachedSources = null;
    });
  }
  return cachedSources;
}

function armSummary(a: M568Manifest["gen1Cold"]): Record<string, unknown> {
  return {
    generation: a.generation,
    arm: a.arm,
    priorSource: a.priorSource,
    constructionCostTotal: a.constructionCost.total,
    lookupCostTotal: a.lookupCostTotal,
    evaluatedCandidateCount: a.evaluatedCandidateCount,
    baselineExecutionCostTotal: a.baselineExecutionCostTotal,
    successorExecutionCostTotal: a.selectedExecutionCostTotal,
    successorAdvantageSingleRun: a.successorAdvantageSingleRun,
    successorAdvantageExecutionOnly: a.successorAdvantageExecutionOnly,
    breakEvenRunCount: a.breakEvenRunCount,
    singleRunVerdict: a.singleRunVerdict,
    allOutputsOracleExact: a.allOutputsOracleExact,
    families: a.families.map((f) => ({
      familyId: f.familyId,
      strategies: f.components.map((c) => c.baselineStrategy + " -> " + c.selectedStrategy),
      successorAdvantageSingleRun: f.successorAdvantageSingleRun,
      breakEvenRunCount: f.breakEvenRunCount,
      singleRunVerdict: f.singleRunVerdict,
    })),
  };
}

function buildBody(section: "full" | "summary", sources: MultigenSourceManifests): Record<string, unknown> {
  const { m568, m569, m570, m571 } = sources;
  const summary = section === "summary";
  const baseBody: Record<string, unknown> = {
    ok: true,
    contract: M572_CONTRACT,
    milestone: "M572",
    sequence: "M563-M577 Multi-Generation Successor Convergence",
    route: "/api/v1/orchestrator/multigen-successor",
    section,
    readOnly: true,
    multigenSealedLedger: summary
      ? {
          milestone: m568.milestone,
          manifestSha256: m568.m568MultigenSealedLedgerManifestSha256,
          ledgerHeadSha256: m568.ledger.headSha256,
          merkleRootSha256: m568.lineage.merkleRootSha256,
          entryCount: m568.ledger.entries.length,
          verifiedInclusionProofCount: m568.lineage.verifiedInclusionProofCount,
          leafCount: m568.lineage.leafCount,
          allInputsDisjoint: m568.disjointness.allInputsDisjoint,
          arms: [
            armSummary(m568.gen1Cold),
            armSummary(m568.gen2Cold),
            armSummary(m568.gen2Guided),
            armSummary(m568.gen3Cold),
            armSummary(m568.gen3Gen1Guided),
            armSummary(m568.gen3Gen2Guided),
          ],
          oodControl: {
            familyId: m568.oodControl.familyId,
            baselineStrategy: m568.oodControl.baselineStrategy,
            baselineRetained: m568.oodControl.baselineRetained,
            nonWinPreserved: m568.oodControl.nonWinPreserved,
            singleRunVerdict: m568.oodControl.cold.singleRunVerdict,
            breakEvenRunCount: m568.oodControl.cold.breakEvenRunCount,
          },
        }
      : m568,
    multigenReplayVerifier: summary
      ? {
          milestone: m569.milestone,
          manifestSha256: m569.m569MultigenReplayVerifierManifestSha256,
          verdict: m569.verdict,
          passedCheckCount: m569.passedCheckCount,
          checkCount: m569.checkCount,
          tamperRejectedCount: m569.tamperRejectedCount,
          tamperProbeCount: m569.tamperProbeCount,
        }
      : m569,
    constructionCostDecayCurve: summary
      ? {
          milestone: m570.milestone,
          manifestSha256: m570.m570ConstructionCostDecayCurveManifestSha256,
          verdict: m570.verdict,
          horizons: m570.horizons,
          curve: m570.curve,
          oodNonWinPreserved: m570.oodNonWinPreserved,
        }
      : m570,
    antiOverclaimGate: summary
      ? {
          milestone: m571.milestone,
          manifestSha256: m571.m571MultigenAntiOverclaimGateManifestSha256,
          gateVerdict: m571.gateVerdict,
          rejectedProbeCount: m571.rejectedProbeCount,
          totalProbeCount: m571.totalProbeCount,
          honestClaimAccepted: m571.honestClaimAccepted,
        }
      : m571,
    honesty: m568.honesty,
    honestyFooter: m568.honestyFooter,
    wallClockExcludedFromDigest: true,
  };
  return { ...baseBody, payloadSha256: sha256Json(baseBody) };
}

/**
 * Read-only M572 Multi-Generation Successor Studio API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405 with Allow: GET. Failures are never cached.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseMultigenQuery(request.nextUrl.searchParams);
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
      { ok: false, errorCode: "MULTIGEN_SUCCESSOR_API_UNAVAILABLE_FAIL_CLOSED" },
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
