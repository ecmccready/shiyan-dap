import { NextResponse } from "next/server";
import {
  buildComputeProductStudioApiResponse,
  parseComputeProductStudioApiQuery,
} from "@/lib/product-studio/compute-product-studio-api-snapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only Compute Product Studio payload for a validated workload class, scale tier, and axis,
 * with optional Virtual Silicon evidence (SIMULATION_ONLY). Invalid query parameters fail closed
 * with HTTP 400. GET only; no mutations, no writes, no secrets.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = parseComputeProductStudioApiQuery(url.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
  }
  return NextResponse.json(buildComputeProductStudioApiResponse(parsed.query), {
    status: 200,
    headers: RESPONSE_HEADERS,
  });
}
