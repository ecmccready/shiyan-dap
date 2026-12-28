import { NextRequest, NextResponse } from "next/server";
import { buildM603E3Response, parseE3Query } from "@/lib/material-z-e3/m603-e3-intelligence-payload";

/**
 * M603 - Read-only Material Z E3 Generalized Autonomous Intelligence Studio API.
 * Pass 3, PR 1 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * GET /api/v1/orchestrator/material-z-e3[?section=summary|transfer|discovery|endogenous|ledger|honesty]
 *
 * Self-contained against origin/main: recomputes every figure from the merged M583 structural-memory
 * (work-hardening) proof, the M563 disjoint workload taxonomy, and the M584 sealed ledger. It imports
 * no Pass 1 (M593-M597) or Pass 2 (M598-M602) module, so it builds and merges alongside them.
 *
 * E3 pillars, each reported with its measured evidence and its honest boundary:
 *   1. Cross-domain transfer of sealed structural memory (CPU_LIVE, disjoint unseen kernel families);
 *   2. Autonomous strategy discovery (CPU_LIVE, verified oracle-exact strategy changes);
 *   3. Endogenous learner L_0 -> L_1 -> L_2 (sealed memory snapshots that change later exploration).
 *
 * Honesty: this is bounded evidence inside one vertical. It does not flip the sealed AC-2 verdict,
 * which stays NOT_MET; sealed ACV-2 is preserved byte-for-byte. CPU_LIVE sole live substrate;
 * GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate LOCKED (0 of 5).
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

/**
 * Read-only M603 Material Z E3 intelligence API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405 with Allow: GET.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseE3Query(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM603E3Response(parsed.section), { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "MATERIAL_Z_E3_API_UNAVAILABLE_FAIL_CLOSED" },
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
