import { getActiveOrchestratorApiRuntime } from "../../../../../../../lib/agent-orchestrator-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ workbenchId: string }> }
) {
  const { workbenchId } = await context.params;
  return getActiveOrchestratorApiRuntime().handlePostRecoverWorkbench(request, workbenchId);
}
