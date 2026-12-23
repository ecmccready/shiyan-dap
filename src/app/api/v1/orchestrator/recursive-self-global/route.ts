import { getDefaultRecursiveSelfGlobalRuntime } from "@/lib/recursive-self-global-proof";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultRecursiveSelfGlobalRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultRecursiveSelfGlobalRuntime().handlePost(request);
}
