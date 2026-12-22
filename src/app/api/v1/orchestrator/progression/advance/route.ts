import { getActiveCommercialProgressionRuntime } from "../../../../../../lib/commercial-progression";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveCommercialProgressionRuntime().handleAdvancePost(request);
}
