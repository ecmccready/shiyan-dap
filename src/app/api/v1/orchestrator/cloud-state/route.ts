import { getActiveFirstVerticalCloudStateRuntime } from "../../../../../lib/first-vertical-cloud-persistence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** M193 read-only cloud persistence health for the authenticated tenant. */
export async function GET(request: Request) {
  return getActiveFirstVerticalCloudStateRuntime().handleGet(request);
}
