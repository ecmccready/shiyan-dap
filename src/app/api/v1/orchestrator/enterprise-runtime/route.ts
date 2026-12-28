import { NextRequest, NextResponse } from "next/server";
import { buildM635EnterpriseResponse, parseEnterpriseQuery } from "@/lib/enterprise-runtime/m635-enterprise-runtime-payload";

/**
 * M635 - Read-only Enterprise Runtime Studio API.
 * Pass 3, PR 2 of 5 in the M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence.
 *
 * GET /api/v1/orchestrator/enterprise-runtime[?section=summary|storage|runtime|blackwell|benchmark|governance|honesty]
 *
 * Self-contained against origin/main plus M634 (same pass). Imports no Pass 1 (M624-M628) or
 * Pass 2 (M629-M633) module. The payload builder lives in m635-enterprise-runtime-payload.ts because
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
    const parsed = parseEnterpriseQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM635EnterpriseResponse(parsed.section), { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "ENTERPRISE_RUNTIME_API_UNAVAILABLE_FAIL_CLOSED" },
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
