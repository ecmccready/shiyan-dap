import { NextResponse, type NextRequest } from "next/server";
import {
  buildAgentWorkloadLoopStudioResponse,
  parseAgentWorkloadLoopQuery,
} from "@/lib/agent-workload-loop/m362-workload-loop-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M362 Agent-Workload Loop Studio snapshot for the /workbench panels: agent intake and
 * constraint discovery, strategy selection with SIMULATION_ONLY counterfactual evidence, verified
 * CPU_LIVE winners, and the recursive verified improvement and agent-acquisition growth bridge.
 * Invalid query parameters fail closed with HTTP 400. GET only; no writes, no secrets.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseAgentWorkloadLoopQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildAgentWorkloadLoopStudioResponse(parsed.query);
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "AGENT_WORKLOAD_LOOP_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
