import { getActiveServerlessDurableControlRuntime } from "../../../../../lib/serverless-durable-control-state";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveServerlessDurableControlRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveServerlessDurableControlRuntime().handlePost(request);
}
