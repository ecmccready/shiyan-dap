import { getDefaultWorkbenchNetworkEffectRuntime } from "@/lib/workbench-network-effect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultWorkbenchNetworkEffectRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultWorkbenchNetworkEffectRuntime().handlePost(request);
}
