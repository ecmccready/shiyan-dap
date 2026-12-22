import { getActiveAcquisitionIntelligenceRuntime } from "../../../../../../lib/acquisition-intelligence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveAcquisitionIntelligenceRuntime().handleOpportunitiesPost(request);
}

export async function GET(request: Request) {
  return getActiveAcquisitionIntelligenceRuntime().handleOpportunitiesGet(request);
}
