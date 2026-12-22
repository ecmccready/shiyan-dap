import {
  getActiveAcquisitionIntelligenceRuntime,
  peekActiveAcquisitionIntelligenceRuntime,
} from "../../../../../../lib/acquisition-intelligence";
import {
  handleUnifiedAcquisitionOpportunitiesGet,
  handleUnifiedAcquisitionOpportunitiesPost,
} from "../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (peekActiveAcquisitionIntelligenceRuntime()) {
    return getActiveAcquisitionIntelligenceRuntime().handleOpportunitiesPost(request);
  }
  return handleUnifiedAcquisitionOpportunitiesPost(request);
}

export async function GET(request: Request) {
  if (peekActiveAcquisitionIntelligenceRuntime()) {
    return getActiveAcquisitionIntelligenceRuntime().handleOpportunitiesGet(request);
  }
  return handleUnifiedAcquisitionOpportunitiesGet(request);
}
