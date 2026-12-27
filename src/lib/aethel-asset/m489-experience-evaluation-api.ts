/**
 * M489 stateless HTTP handlers for portable accumulated-experience evaluation.
 * GET inspects schemas, presets, and resource bounds.
 * POST evaluates a supplied workload or independently verifies a receipt.
 */
import {
  M489_CONTRACT,
  M489_HONESTY_FOOTER,
  M489_HTTP_REPEATS,
  M489_MAX_JSON_BYTES,
  M489_MILESTONE,
  inspectM489Catalog,
  isIntakeRejection,
  isRecord,
  runM489PortableEvaluation,
  sha256Json,
  validateWorkloadIntake,
  verifyM489EvaluationReceipt,
} from "./m489-portable-experience-eval";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

let evaluationInFlight = false;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: RESPONSE_HEADERS });
}

export function handleM489ExperienceEvaluationGet(): Response {
  const catalog = inspectM489Catalog();
  const body = {
    ok: true as const,
    contract: M489_CONTRACT,
    milestone: M489_MILESTONE,
    route: "/api/v1/orchestrator/experience-evaluation" as const,
    methods: Object.freeze(["GET", "POST"] as const),
    catalog,
    postActions: Object.freeze(["evaluate", "verify"] as const),
    httpBoundaryMode: "STATELESS_FRESH_EVALUATOR_BOUNDARY" as const,
    honestyFooter: M489_HONESTY_FOOTER,
    billingWritesEnabled: false as const,
    autoBillingAllowed: false as const,
    autoMergeAllowed: false as const,
  };
  return json({ ...body, payloadSha256: sha256Json(body) }, 200);
}

async function readJsonBody(request: Request): Promise<
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly status: number; readonly errorCode: string; readonly reason: string }
> {
  const raw = await request.text();
  if (raw.length > M489_MAX_JSON_BYTES) {
    return {
      ok: false,
      status: 413,
      errorCode: "PAYLOAD_TOO_LARGE_FAIL_CLOSED",
      reason: "JSON body exceeds " + String(M489_MAX_JSON_BYTES) + " bytes",
    };
  }
  if (raw.trim().length === 0) {
    return { ok: false, status: 400, errorCode: "INVALID_JSON_FAIL_CLOSED", reason: "empty body" };
  }
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, status: 400, errorCode: "INVALID_JSON_FAIL_CLOSED", reason: "malformed JSON" };
  }
}

export async function handleM489ExperienceEvaluationPost(request: Request): Promise<Response> {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return json({ ok: false, errorCode: parsed.errorCode, reason: parsed.reason }, parsed.status);
  }
  if (!isRecord(parsed.value)) {
    return json({ ok: false, errorCode: "INVALID_BODY_FAIL_CLOSED", reason: "body must be an object" }, 400);
  }
  const action = parsed.value.action;
  if (action === "verify") {
    const verdict = verifyM489EvaluationReceipt(parsed.value.receipt);
    return json(
      {
        ok: verdict.accepted,
        action: "verify",
        accepted: verdict.accepted,
        rejectionCodes: verdict.rejectionCodes,
        honestyFooter: M489_HONESTY_FOOTER,
      },
      verdict.accepted ? 200 : 400,
    );
  }
  if (action !== "evaluate") {
    return json(
      { ok: false, errorCode: "UNKNOWN_ACTION_FAIL_CLOSED", reason: "action must be evaluate or verify" },
      400,
    );
  }
  if (evaluationInFlight) {
    return json(
      { ok: false, errorCode: "EVALUATION_IN_FLIGHT_FAIL_CLOSED", reason: "another evaluation is running" },
      429,
    );
  }
  const intakeCandidate = {
    schemaVersion: parsed.value.schemaVersion,
    presetId: parsed.value.presetId,
    workloads: parsed.value.workloads,
    measuredRepeats: parsed.value.measuredRepeats ?? M489_HTTP_REPEATS,
  };
  const intake = validateWorkloadIntake(intakeCandidate, M489_HTTP_REPEATS);
  if (isIntakeRejection(intake)) {
    return json(intake, 400);
  }
  evaluationInFlight = true;
  try {
    const receipt = runM489PortableEvaluation({
      intake,
      boundaryMode: "STATELESS_FRESH_EVALUATOR_BOUNDARY",
      defaultRepeats: M489_HTTP_REPEATS,
    });
    const verified = verifyM489EvaluationReceipt(receipt);
    if (!verified.accepted) {
      return json(
        {
          ok: false,
          errorCode: "RECEIPT_SELF_CHECK_FAIL_CLOSED",
          rejectionCodes: verified.rejectionCodes,
        },
        500,
      );
    }
    return json(
      {
        ok: true,
        action: "evaluate",
        boundaryMode: receipt.boundaryMode,
        receipt,
        winCount: receipt.winCount,
        nonWinCount: receipt.nonWinCount,
        nonWinRegistry: receipt.nonWinRegistry,
        honestyFooter: M489_HONESTY_FOOTER,
      },
      200,
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "evaluation failed";
    return json({ ok: false, errorCode: "EVALUATION_FAILED_FAIL_CLOSED", reason: message }, 500);
  } finally {
    evaluationInFlight = false;
  }
}
