import { handleWorkloadList, handleWorkloadSubmit } from "../../../../lib/customer-execution/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/v1/workloads — submit a customer workload (aethel.workload/1). Tenant auth runs before the body is read. */
export async function POST(request: Request) {
  return handleWorkloadSubmit(request);
}

/** GET /api/v1/workloads — this tenant's workloads, newest first (?limit=1..100). */
export async function GET(request: Request) {
  return handleWorkloadList(request);
}
