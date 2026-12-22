import { getActiveClosedLoopTenantOpsRuntime } from "../../../../../lib/closed-loop-tenant-ops";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveClosedLoopTenantOpsRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveClosedLoopTenantOpsRuntime().handlePost(request);
}
