import { getDefaultOrchestraMarketplaceBridgeRuntime } from "@/lib/orchestra-marketplace-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultOrchestraMarketplaceBridgeRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultOrchestraMarketplaceBridgeRuntime().handlePost(request);
}
