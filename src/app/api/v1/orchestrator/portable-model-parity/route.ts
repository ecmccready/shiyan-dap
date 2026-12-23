import { getDefaultPortableModelParityRuntime } from "@/lib/portable-model-parity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultPortableModelParityRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultPortableModelParityRuntime().handlePost(request);
}
