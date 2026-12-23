import { getDefaultMultiFamilyRepeatableProofRuntime } from "@/lib/multi-family-repeatable-proof";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultMultiFamilyRepeatableProofRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultMultiFamilyRepeatableProofRuntime().handlePost(request);
}
