import { NextResponse, type NextRequest } from "next/server";
import {
  buildEquivalentLinearStudioPayload,
  parseEquivalentLinearStudioQuery,
  type EquivalentLinearStudioPayload,
} from "@/lib/equivalent-linear-material/m442-equivalent-linear-studio-api";
import {
  buildM440EquivalentLinearMerkleLineageManifest,
  canonicalSha256,
} from "@/lib/equivalent-linear-material/m440-equivalent-linear-merkle-lineage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M442 Equivalent-Linear Material Studio snapshot with canonical M440 Merkle lineage root
 * (M448 parity fix: aligns route merkleLineage with canonical M440 root 24a3535d...).
 * Unknown or duplicate query parameters fail closed with HTTP 400.
 * GET only; no writes, no secrets, no billing.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseEquivalentLinearStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const [studioPayload, m440Manifest] = await Promise.all([
      buildEquivalentLinearStudioPayload(),
      buildM440EquivalentLinearMerkleLineageManifest(),
    ]);
    const { payloadSha256: _stalePayloadSha256, ...rest } = studioPayload;
    void _stalePayloadSha256;
    const canonicalBody = {
      ...rest,
      merkleLineage: {
        merkleRootSha256: m440Manifest.lineage.merkleRootSha256,
        leafCount: m440Manifest.lineage.leafCount,
        leaves: m440Manifest.lineage.leaves.map((leaf) => ({
          leafId: leaf.leafId,
          kind: leaf.kind as string,
          anchorSha256: leaf.anchorSha256,
        })),
        verifiedInclusionProofCount: m440Manifest.lineage.verifiedInclusionProofCount,
        allPublishedAnchorsMatched: m440Manifest.lineage.allPublishedAnchorsMatched,
      },
    };
    const payload: EquivalentLinearStudioPayload = {
      ...canonicalBody,
      payloadSha256: canonicalSha256(canonicalBody),
    };
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "EQUIVALENT_LINEAR_MATERIAL_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
