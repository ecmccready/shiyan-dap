import { getActiveHorizontalTelemetryGovernanceRuntime } from "../../../../../lib/horizontal-telemetry-governance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveHorizontalTelemetryGovernanceRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveHorizontalTelemetryGovernanceRuntime().handlePost(request);
}
