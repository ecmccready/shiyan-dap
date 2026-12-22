import { getActiveCustomerPilotAcceptanceRuntime } from "../../../../../lib/customer-pilot-acceptance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return getActiveCustomerPilotAcceptanceRuntime().handleGet();
}

export async function POST(request: Request) {
  return getActiveCustomerPilotAcceptanceRuntime().handlePost(request);
}
