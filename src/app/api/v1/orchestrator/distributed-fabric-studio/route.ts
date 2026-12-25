import { NextResponse, type NextRequest } from "next/server";
import {
  buildDistributedFabricStudioPayload,
  parseFabricStudioQuery,
} from "@/lib/distributed-fabric/m342-distributed-fabric-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store, max-age=0", "Content-Type": "application/json" } as const;

/**
 * Read-only M342 Distributed Fabric Studio snapshot: commercial distributed pilot scoping,
 * 5-term Value ledger, CPU_LIVE partition sweep, fail-closed acceptance gate status,
 * optional SIMULATION_ONLY Foundry evidence, and the recursive self() frontier summary.
 * Invalid query parameters fail closed with HTTP 400. GET only; no writes, no secrets.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseFabricStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildDistributedFabricStudioPayload(parsed.query);
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, error: "FABRIC_STUDIO_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
