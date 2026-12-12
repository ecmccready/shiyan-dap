import { handleWorkloadGet } from "../../../../../lib/customer-execution/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/v1/workloads/{workload_id} — one workload of the authenticated tenant; other tenants' ids return 404. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleWorkloadGet(request, id);
}
