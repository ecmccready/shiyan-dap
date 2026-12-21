import { getActiveAgentLifecycleRuntime } from "../../../../../../../lib/agent-lifecycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ workbenchId: string }> }
) {
  const { workbenchId } = await context.params;
  return getActiveAgentLifecycleRuntime().handlePostTransition(request, workbenchId);
}
