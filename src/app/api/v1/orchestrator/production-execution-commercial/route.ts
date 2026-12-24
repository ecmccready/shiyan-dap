import { NextResponse } from "next/server";
import {
  ALLOWED_WORKLOAD_CLASS_IDS,
  CommercialClassValidationError,
  buildCommercialExecutionSnapshot,
} from "@/lib/production-execution/commercial-execution-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store, max-age=0" };
  const url = new URL(request.url);
  const hasClassId = url.searchParams.has("classId");
  const rawClassId = url.searchParams.get("classId");

  try {
    const snapshot = hasClassId
      ? buildCommercialExecutionSnapshot({ classId: rawClassId ?? "" })
      : buildCommercialExecutionSnapshot();
    return NextResponse.json(snapshot, { status: 200, headers });
  } catch (err) {
    if (err instanceof CommercialClassValidationError) {
      return NextResponse.json(
        {
          error: "INVALID_WORKLOAD_CLASS_ID",
          message: err.message,
          allowedClassIds: ALLOWED_WORKLOAD_CLASS_IDS,
        },
        { status: 400, headers },
      );
    }
    throw err;
  }
}
