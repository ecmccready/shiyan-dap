import { getActiveDurableDecisionsRuntime } from "../../../../../lib/durable-feedback-decisions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveDurableDecisionsRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveDurableDecisionsRuntime().handlePost(request);
}
