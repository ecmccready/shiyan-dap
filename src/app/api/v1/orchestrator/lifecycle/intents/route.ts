import { getActiveAgentLifecycleRuntime } from "../../../../../../lib/agent-lifecycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveAgentLifecycleRuntime().handlePostLifecycleIntent(request);
}
