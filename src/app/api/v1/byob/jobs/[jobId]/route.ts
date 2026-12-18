import { handleByobJobGet } from "../../../../../../lib/customer-execution-byob/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  return handleByobJobGet(request, jobId);
}
