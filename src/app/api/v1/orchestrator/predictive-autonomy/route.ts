import { createPredictiveAutonomyRuntimeFromEnv } from "@/lib/predictive-autonomy-loop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rt = createPredictiveAutonomyRuntimeFromEnv();
  return rt.handleGet();
}

export async function POST(request: Request) {
  const rt = createPredictiveAutonomyRuntimeFromEnv();
  return rt.handlePost(request);
}
