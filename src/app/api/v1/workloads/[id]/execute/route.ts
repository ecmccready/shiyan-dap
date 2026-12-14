import { handleWorkloadExecute } from "../../../../../../lib/customer-execution/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/v1/workloads/{workload_id}/execute — run the stored workload once on the server CPU, measure it, verify it
 * with the family certificate and append the run's lifecycle events. Tenant auth runs before the body is read; other
 * tenants' ids return 404. Optional body: empty, {} or { "contract_version": "aethel.workload/1" }.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleWorkloadExecute(request, id);
}
