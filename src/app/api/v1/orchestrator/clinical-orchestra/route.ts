import { getDefaultClinicalOrchestraRuntime } from "@/lib/clinical-orchestra";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultClinicalOrchestraRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultClinicalOrchestraRuntime().handlePost(request);
}
