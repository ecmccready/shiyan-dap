import { getDefaultPredictiveTopologyValueRuntime } from "@/lib/predictive-topology-value";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultPredictiveTopologyValueRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultPredictiveTopologyValueRuntime().handlePost(request);
}
