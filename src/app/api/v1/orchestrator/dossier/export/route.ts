import { getActiveCommercialProofDossierRuntime } from "../../../../../../lib/commercial-proof-dossier";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveCommercialProofDossierRuntime().handleExportPost(request);
}

export async function GET(request: Request) {
  return getActiveCommercialProofDossierRuntime().handleExportGet(request);
}
