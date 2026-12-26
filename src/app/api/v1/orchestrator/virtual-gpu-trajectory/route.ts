import { NextResponse, type NextRequest } from "next/server";
import {
  buildVirtualGpuTrajectoryStudioPayload,
  parseVirtualGpuTrajectoryStudioQuery,
} from "@/lib/virtual-gpu-trajectory/m422-vgpu-trajectory-studio-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

/**
 * Read-only M422 Virtual-GPU Trajectory Studio snapshot: gap-closure leaderboard, SIMULATION_ONLY
 * Virtual GPU metric plane (Roofline / KV-cache / collective), compounding self() V_0 -> V_5
 * frontier, expanded playbook and agent acquisition asset status, Merkle root and honesty boundaries.
 * Unknown or duplicate query parameters fail closed with HTTP 400. GET only; no writes, no secrets.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseVirtualGpuTrajectoryStudioQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    const payload = await buildVirtualGpuTrajectoryStudioPayload();
    return NextResponse.json(payload, { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "VIRTUAL_GPU_TRAJECTORY_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}
