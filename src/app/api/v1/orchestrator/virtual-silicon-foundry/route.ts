import { NextRequest, NextResponse } from "next/server";
import { sha256Json } from "@/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM521CpuArchBenchmarkManifest } from "@/lib/virtual-silicon-foundry/m521-cpu-arch-benchmarks";
import { buildM522BottleneckMatrixManifest } from "@/lib/virtual-silicon-foundry/m522-bottleneck-matrix";
import { buildM523FoundryMerkleManifest } from "@/lib/virtual-silicon-foundry/m523-foundry-merkle";
import { buildM524AntiOverclaimGateManifest } from "@/lib/virtual-silicon-foundry/m524-anti-overclaim-gate";

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

const M525_CONTRACT = "aethel.virtual-silicon-foundry.m525-virtual-silicon-foundry-api/1" as const;
const ALLOWED_SECTIONS = new Set(["full", "summary"]);

type ParsedQuery =
  | { readonly ok: true; readonly section: "full" | "summary" }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseFoundryQuery(searchParams: URLSearchParams): ParsedQuery {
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

type M521Manifest = ReturnType<typeof buildM521CpuArchBenchmarkManifest>;
type M522Manifest = ReturnType<typeof buildM522BottleneckMatrixManifest>;
type M523Manifest = Awaited<ReturnType<typeof buildM523FoundryMerkleManifest>>;
type M524Manifest = Awaited<ReturnType<typeof buildM524AntiOverclaimGateManifest>>;

interface FoundrySourceManifests {
  readonly m521: M521Manifest;
  readonly m522: M522Manifest;
  readonly m523: M523Manifest;
  readonly m524: M524Manifest;
}

/*
 * In-process memoization of the deterministic, immutable source manifests (M521-M524).
 * Building them recomputes M393, M434, M469, and the upstream Merkle planes from scratch,
 * which costs many seconds of CPU. The manifests are deterministic frozen values, so the
 * response bodies and payloadSha256 are identical on cache hits and misses.
 * Failures are never cached.
 */
let cachedFoundrySources: Promise<FoundrySourceManifests> | null = null;

function loadFoundrySourceManifests(): Promise<FoundrySourceManifests> {
  if (cachedFoundrySources === null) {
    const pending = (async (): Promise<FoundrySourceManifests> => {
      const m521 = buildM521CpuArchBenchmarkManifest();
      const m522 = buildM522BottleneckMatrixManifest();
      const m523 = await buildM523FoundryMerkleManifest();
      const m524 = await buildM524AntiOverclaimGateManifest();
      return Object.freeze({ m521, m522, m523, m524 });
    })();
    cachedFoundrySources = pending;
    pending.catch(() => {
      if (cachedFoundrySources === pending) cachedFoundrySources = null;
    });
  }
  return cachedFoundrySources;
}

/**
 * Read-only M525 Virtual Silicon Foundry Studio API.
 *
 * Returns the CPU-only virtual architecture benchmarks (M521), the reference-envelope
 * bottleneck sensitivity matrix (M522), the foundry Merkle lineage (M523), and the
 * anti-overclaim gate status (M524).
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405. Zero secrets, zero billing writes.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseFoundryQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const { m521, m522, m523, m524 } = await loadFoundrySourceManifests();
    const summary = parsed.section === "summary";

    const baseBody = {
      ok: true as const,
      contract: M525_CONTRACT,
      milestone: "M525" as const,
      sequence: "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const,
      route: "/api/v1/orchestrator/virtual-silicon-foundry" as const,
      section: parsed.section,
      readOnly: true as const,
      cpuOnlyVirtualArchBenchmarks: summary
        ? {
            milestone: m521.milestone,
            manifestSha256: m521.m521CpuArchBenchmarkManifestSha256,
            promotedClassIds: m521.promotedClassIds,
            notPromotedClassIds: m521.notPromotedClassIds,
            modelAccuracyPromotedClassIds: m521.modelAccuracyPromotedClassIds,
            modelAccuracyNotPromotedClassIds: m521.modelAccuracyNotPromotedClassIds,
            classes: m521.classes.map((c) => ({
              classId: c.classId,
              baselineCpuLiveCostRatio: c.baseline.cpuLiveCostRatio,
              optimizedProbeId: c.optimized.sourceProbeId,
              optimizedCpuLiveCostRatio: c.optimized.cpuLiveCostRatio,
              baselineFiveTermValue: c.baseline.fiveTerm.value,
              optimizedFiveTermValue: c.optimized.fiveTerm.value,
              fiveTermValueLiftRatio: c.fiveTermValueLiftRatio,
              heldOutEquivalentLinearRmse: c.rmseStability.equivalentLinearHeldOutRmse,
              architectureVerdict: c.architectureVerdict,
              modelAccuracyVerdict: c.rmseStability.modelAccuracyVerdict,
            })),
          }
        : m521,
      referenceEnvelopeBottleneckMatrix: summary
        ? {
            milestone: m522.milestone,
            manifestSha256: m522.m522BottleneckMatrixManifestSha256,
            referenceEnvelopeMode: m522.referenceEnvelopeMode,
            liveHardwareMeasured: m522.liveHardwareMeasured,
            rows: m522.rows.map((r) => ({
              classId: r.classId,
              singleNodeDominantTerm: r.singleNode.dominantTerm,
              rackScaleDominantTerm: r.rackScale.dominantTerm,
              largestAbsoluteShiftTerm: r.largestAbsoluteShiftTerm,
              largestAbsoluteShift: r.largestAbsoluteShift,
            })),
          }
        : m522,
      foundryMerkleLineage: summary
        ? {
            milestone: m523.milestone,
            manifestSha256: m523.m523FoundryMerkleManifestSha256,
            merkleRootSha256: m523.lineage.merkleRootSha256,
            leafCount: m523.lineage.leafCount,
            verifiedInclusionProofCount: m523.lineage.verifiedInclusionProofCount,
            allInclusionProofsVerified: m523.lineage.allInclusionProofsVerified,
            allCanonicalPrefixesMatched: m523.allCanonicalPrefixesMatched,
            canonicalUpstreamRoots: m523.canonicalUpstreamRoots,
          }
        : m523,
      antiOverclaimGate: summary
        ? {
            milestone: m524.milestone,
            manifestSha256: m524.m524AntiOverclaimGateManifestSha256,
            gateVerdict: m524.gateVerdict,
            totalProbeCount: m524.totalProbeCount,
            rejectedProbeCount: m524.rejectedProbeCount,
            allProbesRejected: m524.allProbesRejected,
            honestClaimAccepted: m524.honestClaimAccepted,
          }
        : m524,
      honesty: {
        profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" as const,
        profileB: "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING" as const,
        profileC: "NOT_ESTABLISHED_PHYSICAL_SILICON" as const,
        liveExecutionSubstrate: "CPU_LIVE" as const,
        gpuTpuStatus: "NOT_AVAILABLE" as const,
        virtualSiliconMode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        liveHardwareMeasured: false as const,
        physicalChipStatus: "NOT_ESTABLISHED" as const,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
        claimedAchievedSavings: false as const,
        acquisitionGate: "LOCKED (0 of 5)" as const,
        physicalBoardStatus: "needs real board" as const,
      },
      honestyFooter: m521.honestyFooter,
      wallClockExcludedFromDigest: true as const,
    };

    return NextResponse.json({ ...baseBody, payloadSha256: sha256Json(baseBody) }, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "VIRTUAL_SILICON_FOUNDRY_API_UNAVAILABLE_FAIL_CLOSED" },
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
