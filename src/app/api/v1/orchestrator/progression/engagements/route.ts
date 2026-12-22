import { getActiveCommercialProgressionRuntime } from "../../../../../../lib/commercial-progression";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveCommercialProgressionRuntime().handleEngagementsPost(request);
}

export async function GET(request: Request) {
  return getActiveCommercialProgressionRuntime().handleEngagementsGet(request);
}
