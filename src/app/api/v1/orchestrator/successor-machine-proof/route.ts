import { NextRequest, NextResponse } from "next/server";
import { sha256Json } from "@/lib/successor-machine-proof/m552-sealed-successor-ledger";
import { buildM552SealedSuccessorLedgerManifest } from "@/lib/successor-machine-proof/m552-sealed-successor-ledger";
import { buildM553IndependentReplayVerifierManifest } from "@/lib/successor-machine-proof/m553-independent-replay-verifier";
import { buildM554AmortizationHorizonAuditManifest } from "@/lib/successor-machine-proof/m554-amortization-horizon-audit";
import { buildM555SuccessorAntiOverclaimGateManifest } from "@/lib/successor-machine-proof/m555-successor-anti-overclaim-gate";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

const M556_CONTRACT = "aethel.successor-machine-proof.m556-successor-machine-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseSuccessorQuery(searchParams: URLSearchParams): ParsedQuery {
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

type M552Manifest = ReturnType<typeof buildM552SealedSuccessorLedgerManifest>;
type M553Manifest = ReturnType<typeof buildM553IndependentReplayVerifierManifest>;
type M554Manifest = ReturnType<typeof buildM554AmortizationHorizonAuditManifest>;
type M555Manifest = ReturnType<typeof buildM555SuccessorAntiOverclaimGateManifest>;

interface SuccessorSourceManifests {
  readonly m552: M552Manifest;
  readonly m553: M553Manifest;
  readonly m554: M554Manifest;
  readonly m555: M555Manifest;
}

interface CachedPayload {
  readonly body: Record<string, unknown>;
}

let cachedSources: Promise<SuccessorSourceManifests> | null = null;
const cachedPayloads = new Map<"full" | "summary", CachedPayload>();

function loadSources(): Promise<SuccessorSourceManifests> {
  if (cachedSources === null) {
    const pending = Promise.resolve().then((): SuccessorSourceManifests => {
      const m552 = buildM552SealedSuccessorLedgerManifest();
      const m553 = buildM553IndependentReplayVerifierManifest();
      const m554 = buildM554AmortizationHorizonAuditManifest();
      const m555 = buildM555SuccessorAntiOverclaimGateManifest();
      return Object.freeze({ m552, m553, m554, m555 });
    });
    cachedSources = pending;
    pending.catch(() => {
      if (cachedSources === pending) cachedSources = null;
    });
  }
  return cachedSources;
}

function buildBody(section: "full" | "summary", sources: SuccessorSourceManifests): Record<string, unknown> {
  const { m552, m553, m554, m555 } = sources;
  const summary = section === "summary";
  const baseBody: Record<string, unknown> = {
    ok: true,
    contract: M556_CONTRACT,
    milestone: "M556",
    sequence: "M547-M561 Autonomous Successor Machine Proof",
    route: "/api/v1/orchestrator/successor-machine-proof",
    section,
    readOnly: true,
    sealedSuccessorLedger: summary
      ? {
          milestone: m552.milestone,
          manifestSha256: m552.m552SealedSuccessorLedgerManifestSha256,
          ledgerHeadSha256: m552.ledger.headSha256,
          merkleRootSha256: m552.lineage.merkleRootSha256,
          entryCount: m552.ledger.entries.length,
          verifiedInclusionProofCount: m552.lineage.verifiedInclusionProofCount,
          aggregateSuccessorAdvantageSingleRun: m552.aggregate.successorAdvantageSingleRun,
          aggregateSuccessorAdvantageExecutionOnly: m552.aggregate.successorAdvantageExecutionOnly,
          singleRunVerdict: m552.aggregate.singleRunVerdict,
          constructionCost: m552.aggregate.constructionCost.total,
          classes: m552.classes.map((c) => ({
            classId: c.classId,
            m0Strategy: c.m0Strategy,
            m1Strategy: c.m1Strategy,
            successorAdvantageSingleRun: c.successorAdvantageSingleRun,
            singleRunVerdict: c.singleRunVerdict,
            m0OracleExact: c.m0OracleExact,
            m1OracleExact: c.m1OracleExact,
          })),
        }
      : m552,
    independentReplayVerifier: summary
      ? {
          milestone: m553.milestone,
          manifestSha256: m553.m553IndependentReplayVerifierManifestSha256,
          verdict: m553.verdict,
          passedCheckCount: m553.passedCheckCount,
          checkCount: m553.checkCount,
          tamperRejectedCount: m553.tamperRejectedCount,
          tamperProbeCount: m553.tamperProbeCount,
        }
      : m553,
    amortizationHorizonAudit: summary
      ? {
          milestone: m554.milestone,
          manifestSha256: m554.m554AmortizationHorizonAuditManifestSha256,
          breakEvenRunCount: m554.aggregate.breakEvenRunCount,
          singleRunVerdict: m554.aggregate.singleRunVerdict,
          horizons: m554.aggregate.horizons,
        }
      : m554,
    antiOverclaimGate: summary
      ? {
          milestone: m555.milestone,
          manifestSha256: m555.m555SuccessorAntiOverclaimGateManifestSha256,
          gateVerdict: m555.gateVerdict,
          rejectedProbeCount: m555.rejectedProbeCount,
          totalProbeCount: m555.totalProbeCount,
          honestClaimAccepted: m555.honestClaimAccepted,
        }
      : m555,
    honesty: m552.honesty,
    honestyFooter: m552.honestyFooter,
    wallClockExcludedFromDigest: true,
  };
  return { ...baseBody, payloadSha256: sha256Json(baseBody) };
}

/**
 * Read-only M556 Successor Machine Proof Studio API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405. Failures are never cached.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseSuccessorQuery(request.nextUrl.searchParams);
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
      { ok: false, errorCode: "SUCCESSOR_MACHINE_PROOF_API_UNAVAILABLE_FAIL_CLOSED" },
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
