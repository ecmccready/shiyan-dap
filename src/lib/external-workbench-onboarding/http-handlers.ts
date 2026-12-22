/**
 * M189 - External Workbench Onboarding HTTP runtime & handlers
 * (aethel.external-workbench-onboarding/1).
 *
 * Additive routes under /api/v1/orchestrator/onboarding:
 *   POST   /register  register external candidate (Idempotency-Key required)
 *   GET    /register  list tenant candidates
 *   POST   /validate  trigger Agent B isolated sandbox validation
 *   POST   /admit     record human approval and/or Workspace A admission decision
 *   PATCH  /admit     suspend an admitted external Workbench
 *   DELETE /admit     revoke (terminal) an external Workbench
 *
 * Reuses M184's fail-closed HMAC-SHA256 bearer identity, RBAC and tenant isolation.
 */
import path from "node:path";
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import {
  EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
  OnboardingError,
  isApprovalScope,
  type HumanApprovalScope,
} from "./contract";
import { ExternalWorkbenchOnboardingService, type OnboardingActor } from "./registry";

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
      ...extra,
    },
  });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  detail: Record<string, unknown> = {}
): NextResponse {
  return jsonResponse({ ok: false, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, error: { code, message, detail } }, status);
}

function handleError(err: unknown): NextResponse {
  if (err instanceof OnboardingError) {
    return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
  }
  return errorResponse(503, "STORE_INTEGRITY_ERROR", err instanceof Error ? err.message : "Unexpected onboarding error");
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw: unknown = await request.json();
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    return raw as Record<string, unknown>;
  } catch {
    return null;
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export interface OnboardingRuntimeConfig {
  readonly storePath: string;
  readonly signingSecret: string | null;
  readonly sandboxWallTimeoutMs?: number;
}

export class ExternalWorkbenchOnboardingRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: ExternalWorkbenchOnboardingService;

  constructor(config: OnboardingRuntimeConfig) {
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new ExternalWorkbenchOnboardingService({
      storePath: config.storePath,
      signingSecret: config.signingSecret,
      sandboxWallTimeoutMs: config.sandboxWallTimeoutMs,
    });
  }

  private authenticate(request: Request): { ok: true; principal: AgentPrincipal } | { ok: false; response: NextResponse } {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) {
      return { ok: false, response: errorResponse(verified.httpStatus, verified.code, verified.message) };
    }
    return { ok: true, principal: verified.principal };
  }

  private authorize(
    principal: AgentPrincipal,
    scope: AgentScope,
    roles: readonly AgentRole[] | undefined,
    targetTenantId: string
  ): NextResponse | null {
    const authz = this.identity.authorize(principal, { requiredScope: scope, requiredRoles: roles, targetTenantId });
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    return null;
  }

  private actor(principal: AgentPrincipal): OnboardingActor {
    return { agentId: principal.agentId, tenantId: principal.tenantId, role: principal.role };
  }

  async handleRegisterPost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const manifest = body.manifest ?? body;
    const manifestTenant =
      typeof manifest === "object" && manifest !== null && typeof (manifest as Record<string, unknown>).tenantId === "string"
        ? String((manifest as Record<string, unknown>).tenantId)
        : auth.principal.tenantId;
    const targetTenant = str(body.tenantId) || manifestTenant;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    if (manifestTenant !== auth.principal.tenantId) {
      return errorResponse(403, "TENANT_MISMATCH", "Manifest tenantId does not match the authenticated tenant.");
    }
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!idempotencyKey) {
      return errorResponse(422, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for external Workbench registration.");
    }
    try {
      const result = await this.service.registerCandidate(this.actor(auth.principal), { manifest, idempotencyKey });
      return jsonResponse(
        {
          ok: true,
          contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
          replayed: result.replayed,
          candidate: result.record,
        },
        result.replayed ? 200 : result.httpStatus,
        { "X-Idempotency-Replayed": result.replayed ? "true" : "false" }
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleRegisterGet(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;
    try {
      const candidates = await this.service.listTenantCandidates(targetTenant);
      const integrity = await this.service.verifyIntegrity();
      return jsonResponse(
        { ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, tenantId: targetTenant, candidates, integrity },
        200
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleValidatePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    const workbenchId = str(body.workbenchId);
    if (!workbenchId) return errorResponse(422, "INVALID_MANIFEST", "workbenchId is required.");
    try {
      const result = await this.service.runSandboxValidation(this.actor(auth.principal), workbenchId);
      return jsonResponse(
        { ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: result.record, sandboxReport: result.report },
        200
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleAdmitPost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN"], targetTenant);
    if (denied) return denied;
    const workbenchId = str(body.workbenchId);
    if (!workbenchId) return errorResponse(422, "INVALID_MANIFEST", "workbenchId is required.");
    const action = str(body.action) || "DECIDE_ADMISSION";
    const actor = this.actor(auth.principal);
    try {
      if (action === "REQUEST_APPROVAL") {
        const scope: HumanApprovalScope = isApprovalScope(body.scope) ? body.scope : "EXTERNAL_WORKBENCH_ADMISSION";
        const result = await this.service.requestExternalCommitmentApproval(actor, workbenchId, scope);
        return jsonResponse({ ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, ...result }, 200);
      }
      if (action === "RECORD_APPROVAL") {
        const result = await this.service.recordHumanApproval(actor, {
          workbenchId,
          approvedBy: str(body.approvedBy),
          reason: str(body.reason),
          scope: body.scope as HumanApprovalScope,
          manifestSha256: str(body.manifestSha256),
        });
        return jsonResponse(
          { ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: result.record, approval: result.approval },
          201
        );
      }
      if (action === "DECIDE_ADMISSION") {
        const result = await this.service.decideAdmission(actor, workbenchId, str(body.approvalId) || null);
        return jsonResponse(
          { ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: result.record, decision: result.decision },
          200
        );
      }
      if (action === "AUTHORIZE_EXTERNAL_INTERACTION") {
        const scope = body.scope === "EXTERNAL_COMMUNICATION" ? "EXTERNAL_COMMUNICATION" : "EXTERNAL_COMMITMENT";
        const result = await this.service.authorizeExternalInteraction(actor, workbenchId, scope, str(body.approvalId) || null);
        return jsonResponse({ ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, authorization: result }, 200);
      }
      if (action === "SUSPEND") {
        const record = await this.service.suspendWorkbench(actor, workbenchId, str(body.reason));
        return jsonResponse({ ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: record }, 200);
      }
      if (action === "REVOKE") {
        const record = await this.service.revokeWorkbench(actor, workbenchId, str(body.reason));
        return jsonResponse({ ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: record }, 200);
      }
      return errorResponse(422, "INVALID_MANIFEST", "Unknown admit action.", { action });
    } catch (err) {
      return handleError(err);
    }
  }

  private async handleStatusChange(request: Request, target: "SUSPENDED" | "REVOKED"): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    let body: Record<string, unknown> = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        const parsed: unknown = JSON.parse(text);
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
      } catch {
        return errorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
      }
    }
    const targetTenant = str(body.tenantId) || url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN"], targetTenant);
    if (denied) return denied;
    const workbenchId = str(body.workbenchId) || url.searchParams.get("workbenchId")?.trim() || "";
    if (!workbenchId) return errorResponse(422, "INVALID_MANIFEST", "workbenchId is required.");
    try {
      const actor = this.actor(auth.principal);
      const record =
        target === "SUSPENDED"
          ? await this.service.suspendWorkbench(actor, workbenchId, str(body.reason))
          : await this.service.revokeWorkbench(actor, workbenchId, str(body.reason));
      return jsonResponse({ ok: true, contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT, candidate: record }, 200);
    } catch (err) {
      return handleError(err);
    }
  }

  async handleAdmitPatch(request: Request): Promise<NextResponse> {
    return this.handleStatusChange(request, "SUSPENDED");
  }

  async handleAdmitDelete(request: Request): Promise<NextResponse> {
    return this.handleStatusChange(request, "REVOKED");
  }
}

export function createExternalWorkbenchOnboardingRuntime(
  config: OnboardingRuntimeConfig
): ExternalWorkbenchOnboardingRuntime {
  return new ExternalWorkbenchOnboardingRuntime(config);
}

let activeRuntime: ExternalWorkbenchOnboardingRuntime | null = null;

export function peekActiveExternalWorkbenchOnboardingRuntime(): ExternalWorkbenchOnboardingRuntime | null {
  return activeRuntime;
}

export function getActiveExternalWorkbenchOnboardingRuntime(): ExternalWorkbenchOnboardingRuntime {
  if (activeRuntime) return activeRuntime;
  const baseDir =
    process.env.AETHEL_ONBOARDING_STORE_DIR?.trim() ||
    path.join(process.cwd(), ".aethel", "workspace-a", "tenant-alpha", "onboarding");
  activeRuntime = new ExternalWorkbenchOnboardingRuntime({
    storePath: path.join(baseDir, "onboarding-store.json"),
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveExternalWorkbenchOnboardingRuntime(runtime: ExternalWorkbenchOnboardingRuntime | null): void {
  activeRuntime = runtime;
}
