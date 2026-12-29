import { NextRequest, NextResponse } from "next/server";
import {
  buildM648HeterogeneousComputeResponse,
  parseHeterogeneousComputeQuery,
} from "@/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

/**
 * M648 / M653 - Read-only Consolidated Autonomous Heterogeneous Compute Intelligence API.
 * GET /api/v1/orchestrator/heterogeneous-compute[?section=summary|instrumentation|residual|topology|ledger|honesty|coreLoop|generalization|consolidatedLedger|measuredAdvantage|llmInferenceAdvantage]
 * Measured results are read from a committed sealed receipt. Request handlers do not run benchmarks.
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
    const parsed = parseHeterogeneousComputeQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM648HeterogeneousComputeResponse(parsed.section), {
      status: 200,
      headers: RESPONSE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "HETEROGENEOUS_COMPUTE_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS }
    );
  }
}

function mutationNotAllowed(): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode: "METHOD_NOT_ALLOWED_READ_ONLY", allowed: ["GET"] },
    { status: 405, headers: MUTATION_HEADERS }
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
