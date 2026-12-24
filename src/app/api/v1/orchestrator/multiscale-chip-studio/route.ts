import { NextResponse } from "next/server";
import {
  buildMultiscaleChipStudioSnapshot,
  parseMultiscaleChipStudioQuery,
} from "@/lib/multiscale-chip/multiscale-chip-studio-snapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only Multiscale Virtual Chip studio: consolidated Pass 1 audit plus optional Virtual Silicon
 * evidence for a validated workload class, scale tier, and tesseract axis. Invalid query parameters
 * fail closed with HTTP 400. GET only; no mutations, no writes, no secrets.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = parseMultiscaleChipStudioQuery(url.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
  }
  return NextResponse.json(buildMultiscaleChipStudioSnapshot(parsed.query), {
    status: 200,
    headers: RESPONSE_HEADERS,
  });
}
