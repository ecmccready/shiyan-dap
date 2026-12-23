import { getDefaultTopologicalLineageIntegrityRuntime } from "@/lib/topological-lineage-integrity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getDefaultTopologicalLineageIntegrityRuntime().handleGet();
}

export async function POST(request: Request) {
  return getDefaultTopologicalLineageIntegrityRuntime().handlePost(request);
}
