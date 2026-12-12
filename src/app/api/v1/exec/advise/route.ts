import { NextResponse } from "next/server";
import { authenticateTenant } from "../../../../../core/tenant-auth";
import { adviseEngineSelection } from "../../../../../lib/aethel-exec/advise";
import { EXEC_CONTRACT_VERSION, EXEC_LIMITS } from "../../../../../lib/aethel-exec/exec-contract";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const fail = (status: 400 | 401 | 503, code: string, error: string) =>
  NextResponse.json({ contract_version: EXEC_CONTRACT_VERSION, code, error }, { status });

/** POST /api/v1/exec/advise — tenant-authenticated, stateless aethel.exec/1 advisory. Auth is checked before the body is read. */
export async function POST(request: Request) {
  const auth = authenticateTenant(request);
  if (!auth.ok) return fail(auth.status, auth.code, auth.error);
  let text: string;
  try { text = await request.text(); } catch { return fail(400, "INVALID_JSON", "Unreadable body"); }
  if (new TextEncoder().encode(text).length > EXEC_LIMITS.maxBodyBytes) return fail(400, "PAYLOAD_TOO_LARGE", "Body exceeds " + EXEC_LIMITS.maxBodyBytes + " bytes");
  let body: unknown;
  try { body = JSON.parse(text); } catch { return fail(400, "INVALID_JSON", "Invalid JSON"); }
  const outcome = adviseEngineSelection(auth.tenant, body);
  return NextResponse.json(outcome.body, { status: outcome.status });
}

export async function GET() {
  return NextResponse.json({
    contract_version: EXEC_CONTRACT_VERSION,
    auth: "Authorization: Bearer <tenant API key>. The tenant is derived on the server from the key; 401 without a valid key, 503 if the server has no tenant keys configured.",
    advise: { method: "POST", route: "/api/v1/exec/advise" },
    request_example: { contract_version: EXEC_CONTRACT_VERSION, request_id: "exec-001", events_per_frame: [3, 3, 3, 3, 14, 2] },
    limits: EXEC_LIMITS,
    rules: [
      "Stateless and advisory: nothing is stored, no engine or substrate runs, and every timing is null.",
      "Unknown fields are rejected, including caller-supplied tenant, codes, verdict, hash, substrates or evidence.",
      "The same request gives the same response bytes (request_sha256 and response_sha256 are over canonical JSON).",
      "CPU is the only substrate that executes customer workloads; 4D-SCP is a STUB; GPU and TPU are NOT_AVAILABLE; Virtual Silicon is software simulation only; the physical chip is NOT_ESTABLISHED.",
    ],
    errors: { 400: ["INVALID_JSON", "PAYLOAD_TOO_LARGE", "INVALID_SUBMISSION"], 401: ["UNAUTHENTICATED"], 503: ["AUTH_NOT_CONFIGURED"] },
  });
}
