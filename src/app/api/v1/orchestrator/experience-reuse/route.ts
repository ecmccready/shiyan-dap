import { getDefaultVerifiedExperienceReuseRuntime } from "@/lib/verified-experience-reuse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultVerifiedExperienceReuseRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultVerifiedExperienceReuseRuntime().handlePost(request);
}
