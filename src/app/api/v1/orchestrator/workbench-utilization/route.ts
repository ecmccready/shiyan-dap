import { getDefaultWorkbenchCommercialUtilizationRuntime } from "@/lib/workbench-commercial-utilization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultWorkbenchCommercialUtilizationRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultWorkbenchCommercialUtilizationRuntime().handlePost(request);
}
