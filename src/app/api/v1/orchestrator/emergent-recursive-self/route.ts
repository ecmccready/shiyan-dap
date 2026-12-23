import { getDefaultEmergentRecursiveSelfRuntime } from "@/lib/emergent-recursive-self";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultEmergentRecursiveSelfRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultEmergentRecursiveSelfRuntime().handlePost(request);
}
