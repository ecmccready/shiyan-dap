import { peekActiveOrchestratorApiRuntime, getActiveOrchestratorApiRuntime } from "../../../../../../../lib/agent-orchestrator-api";
import { getActiveUnifiedWorkspaceARuntime } from "../../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ workbenchId: string }> }
) {
  const { workbenchId } = await context.params;
  if (peekActiveOrchestratorApiRuntime()) {
    return getActiveOrchestratorApiRuntime().handlePostRecoverWorkbench(request, workbenchId);
  }
  const unified = await getActiveUnifiedWorkspaceARuntime();
  return unified.cloudInstance.handlePostRecoverWorkbench(request, workbenchId);
}
