import { NextResponse } from "next/server";
import {
  M261_WORKLOAD_CLASS_IDS,
  buildProductionObservabilitySnapshot,
  resolveWorkloadClassId,
} from "@/lib/production-execution/observability-telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store, max-age=0",
});

/**
 * Read-only production observability snapshot (M261).
 *   GET                                  -> 200 full 4-class snapshot
 *   GET ?classId=<WorkloadClassId>       -> 200 single-class snapshot
 *   GET ?classId=<unknown>               -> 400 INVALID_WORKLOAD_CLASS_ID (fail closed)
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const raw = url.searchParams.get("classId");
  if (raw !== null) {
    const resolved = resolveWorkloadClassId(raw);
    if (resolved === null) {
      return NextResponse.json(
        { error: "INVALID_WORKLOAD_CLASS_ID", allowedClassIds: [...M261_WORKLOAD_CLASS_IDS] },
        { status: 400, headers: RESPONSE_HEADERS },
      );
    }
    const snapshot = buildProductionObservabilitySnapshot({ classId: resolved });
    return NextResponse.json(snapshot, { status: 200, headers: RESPONSE_HEADERS });
  }
  const snapshot = buildProductionObservabilitySnapshot();
  return NextResponse.json(snapshot, { status: 200, headers: RESPONSE_HEADERS });
}
