import { handleByobLeaseClaim } from "../../../../../../lib/customer-execution-byob/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleByobLeaseClaim(request);
}
