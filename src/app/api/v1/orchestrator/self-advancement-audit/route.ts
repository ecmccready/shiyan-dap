import { NextResponse } from "next/server";
import { buildSelfAdvancementAuditBundle } from "@/lib/self-advancement/self-advancement-audit-verifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Read-only sovereign compute-cost audit: re-executes the origin/main stack and returns the sealed audit bundle. */
export async function GET(): Promise<NextResponse> {
  const bundle = buildSelfAdvancementAuditBundle();
  return NextResponse.json(bundle, {
    status: 200,
    headers: { "Cache-Control": "no-store", "Content-Type": "application/json" },
  });
}
