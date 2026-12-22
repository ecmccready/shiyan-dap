import { getActiveRecursiveSelfCoreRuntime } from "../../../../../lib/recursive-self-core";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveRecursiveSelfCoreRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveRecursiveSelfCoreRuntime().handlePost(request);
}
