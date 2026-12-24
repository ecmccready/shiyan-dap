import { NextResponse } from "next/server";
import {
  ALLOWED_EVIDENCE_CLASS_IDS,
  EvidencePackClassValidationError,
  buildIndependentEvidencePack,
} from "@/lib/virtual-competitiveness/independent-evidence-pack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store, max-age=0" };
  const url = new URL(request.url);
  const hasClassId = url.searchParams.has("classId");
  const rawClassId = url.searchParams.get("classId");

  try {
    const pack = hasClassId
      ? buildIndependentEvidencePack({ classId: rawClassId ?? "" })
      : buildIndependentEvidencePack();
    return NextResponse.json(pack, { status: 200, headers });
  } catch (err) {
    if (err instanceof EvidencePackClassValidationError) {
      return NextResponse.json(
        {
          error: "INVALID_WORKLOAD_CLASS_ID",
          message: err.message,
          allowedClassIds: ALLOWED_EVIDENCE_CLASS_IDS,
        },
        { status: 400, headers },
      );
    }
    throw err;
  }
}
