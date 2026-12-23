import { getDefaultHfTopologicalAnchorRuntime } from "@/lib/hf-topological-anchor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultHfTopologicalAnchorRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultHfTopologicalAnchorRuntime().handlePost(request);
}
