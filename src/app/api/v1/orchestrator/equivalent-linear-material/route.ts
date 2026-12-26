import { NextResponse, type NextRequest } from "next/server";
import {
  buildEquivalentLinearStudioPayload,
  parseEquivalentLinearStudioQuery,
} from "@/lib/equivalent-linear-material/m442-equivalent-linear-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M442 Equivalent-Linear Material Studio snapshot: piecewise-linear yield knees and secant
 * effective modulus E_eff(X), 3-way held-out CPU_LIVE scoreboard, tangent-accelerated self() T_0 -> T_5,
 * Merkle root and honesty boundaries. Unknown or duplicate query parameters fail closed with HTTP 400.
 * GET only; no writes, no secrets, no billing.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseEquivalentLinearStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildEquivalentLinearStudioPayload();
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "EQUIVALENT_LINEAR_MATERIAL_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
