import { getActiveMultiscaleVirtualChipRuntime } from "../../../../../../lib/multiscale-virtual-chip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return getActiveMultiscaleVirtualChipRuntime().handleEvaluateGet(request);
}

export async function POST(request: Request) {
  return getActiveMultiscaleVirtualChipRuntime().handleEvaluatePost(request);
}
