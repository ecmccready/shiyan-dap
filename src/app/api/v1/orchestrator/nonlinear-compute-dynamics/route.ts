import { NextResponse, type NextRequest } from "next/server";
import {
  buildNonlinearDynamicsStudioPayload,
  parseNonlinearDynamicsStudioQuery,
} from "@/lib/nonlinear-compute-dynamics/m382-nonlinear-dynamics-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M382 Nonlinear Compute Dynamics Studio snapshot for the /workbench Studio mount:
 * five-scale state X(t) = [C, M, B, L, P], quadratic K(X) cliff summary, M254 4-class CPU_LIVE vs
 * SIMULATION_ONLY nonlinear residual calibration, the recursive Predict -> Execute -> Measure ->
 * Learn trajectory, the agent-acquired workload bridge summary, and explicit honesty boundaries.
 * Unknown query parameters fail closed with HTTP 400. GET only; no writes, no secrets.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseNonlinearDynamicsStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildNonlinearDynamicsStudioPayload();
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "NONLINEAR_COMPUTE_DYNAMICS_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
