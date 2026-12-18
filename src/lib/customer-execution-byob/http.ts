/**
 * Customer Execution v1, Phase 9 — HTTP adapters for /api/v1/byob/** endpoints.
 *
 * Every response sets Cache-Control: private, no-store, max-age=0, Vary: Authorization, and X-Content-Type-Options: nosniff.
 * Credentials are accepted solely via Authorization: Bearer header and never via URL query parameters.
 */
import { NextResponse } from "next/server";
import { authenticateTenant } from "../../core/tenant-auth";
import { configuredWorkloadStore } from "../customer-execution/store";
import { BYOB_LIMITS } from "./contract";
import {
  abortByobLease,
  authenticateRunnerToken,
  claimByobLease,
  enqueueByobJob,
  heartbeatByobLease,
  inspectByobJob,
  listByobRunners,
  registerByobRunner,
  revokeByobRunner,
  rotateByobRunner,
  sharedByobRateLimiter,
  sharedByobReplayCache,
  submitByobLease,
  type ByobOutcome,
  type ByobServiceDeps,
} from "./service";
import { configuredByobStore } from "./store";
import { hasForbiddenCredentialQueryParam, parseRunnerBearerHeader } from "./tokens";

type Env = Record<string, string | undefined>;

const SECURITY_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Authorization",
  "X-Content-Type-Options": "nosniff",
} as const;

export function byobResponse(outcome: ByobOutcome): NextResponse {
  if (outcome.status === 204 || outcome.body === null) {
    return new NextResponse(null, { status: outcome.status, headers: SECURITY_HEADERS });
  }
  return NextResponse.json(outcome.body, { status: outcome.status, headers: SECURITY_HEADERS });
}

function rejectQueryCredential(request: Request): NextResponse | null {
  if (hasForbiddenCredentialQueryParam(request.url)) {
    return byobResponse({
      status: 400,
      body: {
        ok: false,
        code: "CREDENTIAL_IN_URL",
        error: "Credentials must be sent in the Authorization: Bearer header, never in URL query parameters",
      },
    });
  }
  return null;
}

async function readBoundedJson(
  request: Request,
  maxBytes: number,
  allowEmpty = false,
): Promise<{ ok: true; body: unknown; byteLength: number } | { ok: false; response: NextResponse }> {
  const declaredLen = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return {
      ok: false,
      response: byobResponse({
        status: 413,
        body: { ok: false, code: "PAYLOAD_TOO_LARGE", error: `Request body exceeds ${maxBytes} bytes` },
      }),
    };
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return {
      ok: false,
      response: byobResponse({ status: 400, body: { ok: false, code: "INVALID_BODY", error: "Unreadable request body" } }),
    };
  }
  const byteLength = Buffer.byteLength(text, "utf8");
  if (byteLength > maxBytes) {
    return {
      ok: false,
      response: byobResponse({
        status: 413,
        body: { ok: false, code: "PAYLOAD_TOO_LARGE", error: `Request body exceeds ${maxBytes} bytes` },
      }),
    };
  }
  if (text.trim() === "") {
    if (allowEmpty) return { ok: true, body: null, byteLength: 0 };
    return {
      ok: false,
      response: byobResponse({ status: 400, body: { ok: false, code: "INVALID_BODY", error: "Request body is required" } }),
    };
  }
  try {
    return { ok: true, body: JSON.parse(text) as unknown, byteLength };
  } catch {
    return {
      ok: false,
      response: byobResponse({ status: 400, body: { ok: false, code: "INVALID_JSON", error: "Request body is not valid JSON" } }),
    };
  }
}

function resolveDeps(env: Env = process.env): { ok: true; deps: ByobServiceDeps } | { ok: false; response: NextResponse } {
  const storeRes = configuredByobStore(env);
  if (!storeRes.ok) {
    return {
      ok: false,
      response: byobResponse({ status: storeRes.status, body: { ok: false, code: storeRes.code, error: storeRes.error } }),
    };
  }
  return {
    ok: true,
    deps: {
      byobStore: storeRes.store,
      workloadStoreForTenant: (tenantId: string) => {
        const res = configuredWorkloadStore(tenantId, env);
        return res.ok ? res.store : null;
      },
      rateLimiter: sharedByobRateLimiter(),
      replayCache: sharedByobReplayCache(),
    },
  };
}

export async function handleByobRunnerRegister(request: Request, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxControlBodyBytes);
  if (!parsed.ok) return parsed.response;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await registerByobRunner(auth.tenant, parsed.body, request.headers.get("idempotency-key"), depsRes.deps));
}

export async function handleByobRunnerList(request: Request, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await listByobRunners(auth.tenant, depsRes.deps));
}

export async function handleByobRunnerRotate(request: Request, runnerId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await rotateByobRunner(auth.tenant, runnerId, request.headers.get("idempotency-key"), depsRes.deps));
}

export async function handleByobRunnerRevoke(request: Request, runnerId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await revokeByobRunner(auth.tenant, runnerId, depsRes.deps));
}

export async function handleByobJobCreate(request: Request, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxControlBodyBytes);
  if (!parsed.ok) return parsed.response;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await enqueueByobJob(auth.tenant, parsed.body, request.headers.get("idempotency-key"), depsRes.deps));
}

export async function handleByobJobGet(request: Request, jobId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const auth = authenticateTenant(request, env);
  if (!auth.ok) return byobResponse({ status: auth.status, body: { ok: false, code: auth.code, error: auth.error } });
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  return byobResponse(await inspectByobJob(auth.tenant, jobId, depsRes.deps));
}

export async function handleByobLeaseClaim(request: Request, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  const auth = await authenticateRunnerToken(parseRunnerBearerHeader(request.headers.get("authorization")), depsRes.deps.byobStore);
  if (!auth.ok) return byobResponse(auth.outcome);
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxControlBodyBytes, true);
  if (!parsed.ok) return parsed.response;
  return byobResponse(await claimByobLease(auth.runner, parsed.body, request.headers.get("idempotency-key"), depsRes.deps));
}

export async function handleByobLeaseHeartbeat(request: Request, leaseId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  const auth = await authenticateRunnerToken(parseRunnerBearerHeader(request.headers.get("authorization")), depsRes.deps.byobStore);
  if (!auth.ok) return byobResponse(auth.outcome);
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxControlBodyBytes);
  if (!parsed.ok) return parsed.response;
  return byobResponse(await heartbeatByobLease(auth.runner, leaseId, parsed.body, depsRes.deps));
}

export async function handleByobLeaseSubmit(request: Request, leaseId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  const auth = await authenticateRunnerToken(parseRunnerBearerHeader(request.headers.get("authorization")), depsRes.deps.byobStore);
  if (!auth.ok) return byobResponse(auth.outcome);
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxSubmitHardBytes);
  if (!parsed.ok) return parsed.response;
  return byobResponse(
    await submitByobLease(
      auth.runner,
      leaseId,
      parsed.body,
      parsed.byteLength,
      request.headers.get("idempotency-key"),
      depsRes.deps,
    ),
  );
}

export async function handleByobLeaseAbort(request: Request, leaseId: string, env: Env = process.env): Promise<NextResponse> {
  const qErr = rejectQueryCredential(request);
  if (qErr) return qErr;
  const depsRes = resolveDeps(env);
  if (!depsRes.ok) return depsRes.response;
  const auth = await authenticateRunnerToken(parseRunnerBearerHeader(request.headers.get("authorization")), depsRes.deps.byobStore);
  if (!auth.ok) return byobResponse(auth.outcome);
  const parsed = await readBoundedJson(request, BYOB_LIMITS.maxControlBodyBytes);
  if (!parsed.ok) return parsed.response;
  return byobResponse(await abortByobLease(auth.runner, leaseId, parsed.body, request.headers.get("idempotency-key"), depsRes.deps));
}
