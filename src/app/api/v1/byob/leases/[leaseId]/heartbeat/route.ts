import { handleByobLeaseHeartbeat } from "../../../../../../../lib/customer-execution-byob/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ leaseId: string }> }) {
  const { leaseId } = await context.params;
  return handleByobLeaseHeartbeat(request, leaseId);
}
