import { getDefaultComputeFoundryDesignFlywheelRuntime } from "@/lib/compute-foundry-design-flywheel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultComputeFoundryDesignFlywheelRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultComputeFoundryDesignFlywheelRuntime().handlePost(request);
}
