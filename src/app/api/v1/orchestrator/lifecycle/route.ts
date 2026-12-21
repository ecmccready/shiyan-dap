import { getActiveAgentLifecycleRuntime } from "../../../../../lib/agent-lifecycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return getActiveAgentLifecycleRuntime().handleGetLifecycle(request);
}
