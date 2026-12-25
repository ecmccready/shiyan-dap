import { NextResponse } from "next/server";
import {
  buildAgentNativeProductStudioSnapshot,
  parseAgentNativeProductStudioQuery,
} from "@/lib/product-studio/agent-native-product-studio-snapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only unified agent-native Product Studio snapshot composing the live M298/M308 fail-closed
 * CPU_LIVE gate, M310/M311 12-class CPU_LIVE calibration corpus, M312 customer-run evidence bridge,
 * and M313 recursive self() frontier, with optional Virtual Silicon evidence (SIMULATION_ONLY).
 * Invalid query parameters fail closed with HTTP 400. GET only; no mutations, no writes, no secrets.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const parsed = parseAgentNativeProductStudioQuery(url.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
  }
  return NextResponse.json(await buildAgentNativeProductStudioSnapshot(parsed.query), {
    status: 200,
    headers: RESPONSE_HEADERS,
  });
}
