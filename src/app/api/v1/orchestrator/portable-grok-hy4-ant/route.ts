import { getDefaultPortableGrokHy4AntRuntime } from "@/lib/portable-grok-hy4-ant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultPortableGrokHy4AntRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultPortableGrokHy4AntRuntime().handlePost(request);
}
