import { NextRequest, NextResponse } from "next/server";
import { buildM619FrontiersResponse, parseFrontiersQuery } from "@/lib/material-z-frontiers/m619-frontiers-payload";

/**
 * M619 - Read-only Post-L_2 Frontiers Studio API.
 * Pass 3, PR 2 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * GET /api/v1/orchestrator/material-z-frontiers[?section=summary|l3|open-ended|validation|ledger|honesty]
 *
 * Self-contained against origin/main plus M618 (same pass). Imports no Pass 1 (M608-M612) or
 * Pass 2 (M613-M617) module. The payload builder lives in m619-frontiers-payload.ts because
 * Next.js route modules may export only handlers and route config.
 */

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseFrontiersQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM619FrontiersResponse(parsed.section), { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "MATERIAL_Z_FRONTIERS_API_UNAVAILABLE_FAIL_CLOSED" },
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
