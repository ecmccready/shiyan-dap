import { NextResponse, type NextRequest } from "next/server";
import {
  buildNonlinearFoundryStudioPayload,
  parseNonlinearFoundryStudioQuery,
} from "@/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M402 Nonlinear Foundry Studio snapshot: CELL -> CLUSTER -> GLOBAL coupling, Black
 * Matter / Black Energy virtual material summary, Workspace A predicted versus Workbench B
 * CPU_LIVE actual rankings, preserved failed-prediction learning evidence, the foundry dynamics
 * Merkle root, and explicit honesty boundaries.
 * Unknown query parameters fail closed with HTTP 400. GET only; no writes, no secrets.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseNonlinearFoundryStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildNonlinearFoundryStudioPayload();
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "NONLINEAR_FOUNDRY_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
