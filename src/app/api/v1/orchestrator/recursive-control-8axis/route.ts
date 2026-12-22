import { getActiveWorkspaceARecursiveControl8AxisRuntime } from "../../../../../lib/workspace-a-recursive-control";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveWorkspaceARecursiveControl8AxisRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveWorkspaceARecursiveControl8AxisRuntime().handlePost(request);
}
