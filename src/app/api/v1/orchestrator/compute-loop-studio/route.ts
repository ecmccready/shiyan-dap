import { NextResponse } from "next/server";
import {
  buildComputeLoopStudioSnapshot,
  evaluateStudioInteractiveQuery,
} from "@/lib/compute-loop/compute-loop-studio-snapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only Compute/Silicon commercial loop studio: returns the sealed base snapshot, or a
 * live M279 interactive dry-run when query parameters are supplied. Invalid query parameters
 * fail closed with HTTP 400. No mutations, no writes, no secrets.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  if ([...url.searchParams.keys()].length === 0) {
    return NextResponse.json(buildComputeLoopStudioSnapshot(), { status: 200, headers: RESPONSE_HEADERS });
  }
  const outcome = evaluateStudioInteractiveQuery(url.searchParams);
  if (!outcome.ok) {
    return NextResponse.json(outcome, { status: 400, headers: RESPONSE_HEADERS });
  }
  if (outcome.status === "STUDIO_SNAPSHOT") {
    return NextResponse.json(outcome.snapshot, { status: 200, headers: RESPONSE_HEADERS });
  }
  return NextResponse.json(outcome, { status: 200, headers: RESPONSE_HEADERS });
}
