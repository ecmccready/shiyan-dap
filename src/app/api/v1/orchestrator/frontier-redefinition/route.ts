import { NextRequest, NextResponse } from "next/server";
import {
  buildM643FrontierRedefinitionResponse,
  parseFrontierRedefinitionQuery,
} from "@/lib/frontier-redefinition/m643-frontier-redefinition-payload";

/**
 * M643 - Read-only Frontier Redefinition API.
 * GET /api/v1/orchestrator/frontier-redefinition[?section=summary|delta|economics|ledger|honesty]
 *
 * Exports only HTTP handlers and route config (Next.js 16 rule).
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
    const parsed = parseFrontierRedefinitionQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM643FrontierRedefinitionResponse(parsed.section), {
      status: 200,
      headers: RESPONSE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "FRONTIER_REDEFINITION_API_UNAVAILABLE_FAIL_CLOSED" },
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
