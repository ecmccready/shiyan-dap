import { peekActiveOrchestratorApiRuntime, getActiveOrchestratorApiRuntime } from "../../../../../lib/agent-orchestrator-api";
import { getActiveUnifiedWorkspaceARuntime } from "../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (peekActiveOrchestratorApiRuntime()) {
    return getActiveOrchestratorApiRuntime().handleGetEvidence(request);
  }
  const unified = await getActiveUnifiedWorkspaceARuntime();
  return unified.cloudInstance.handleGetEvidence(request);
}
