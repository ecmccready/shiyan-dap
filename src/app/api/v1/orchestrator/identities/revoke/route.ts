import { getActiveOrchestratorApiRuntime } from "../../../../../../lib/agent-orchestrator-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveOrchestratorApiRuntime().handlePostRevokeIdentity(request);
}
