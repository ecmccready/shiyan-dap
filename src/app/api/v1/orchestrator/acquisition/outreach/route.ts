import {
  getActiveAcquisitionIntelligenceRuntime,
  peekActiveAcquisitionIntelligenceRuntime,
} from "../../../../../../lib/acquisition-intelligence";
import { handleUnifiedAcquisitionOutreachPost } from "../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (peekActiveAcquisitionIntelligenceRuntime()) {
    return getActiveAcquisitionIntelligenceRuntime().handleOutreachPost(request);
  }
  return handleUnifiedAcquisitionOutreachPost(request);
}
