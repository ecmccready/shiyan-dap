import { getActiveWorkspaceAPredictiveControlRuntime } from "../../../../../lib/workspace-a-predictive-control";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveWorkspaceAPredictiveControlRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveWorkspaceAPredictiveControlRuntime().handlePost(request);
}
