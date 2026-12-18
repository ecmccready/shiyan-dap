import { handleByobRunnerRevoke } from "../../../../../../../lib/customer-execution-byob/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ runnerId: string }> }) {
  const { runnerId } = await context.params;
  return handleByobRunnerRevoke(request, runnerId);
}
