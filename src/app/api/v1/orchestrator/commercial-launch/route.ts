import { getActiveCommercialLaunchConsolidationRuntime } from "../../../../../lib/commercial-launch-consolidation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveCommercialLaunchConsolidationRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveCommercialLaunchConsolidationRuntime().handlePost(request);
}
