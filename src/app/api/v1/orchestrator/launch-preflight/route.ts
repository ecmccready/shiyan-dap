import { getActiveCommercialLaunchPreflightRuntime } from "../../../../../lib/commercial-launch-preflight";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** M197 read-only commercial launch preflight certificate & archived pilot list. */
export async function GET(request: Request) {
  return getActiveCommercialLaunchPreflightRuntime().handleGet(request);
}

/** M197 controlled customer-pilot replay, archival, and cross-instance verification. */
export async function POST(request: Request) {
  return getActiveCommercialLaunchPreflightRuntime().handlePost(request);
}
