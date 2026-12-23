import { getDefaultTrajectoryReadinessRuntime } from "@/lib/trajectory-readiness-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultTrajectoryReadinessRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultTrajectoryReadinessRuntime().handlePost(request);
}
