/**
 * M191 - Commercial progression HTTP runtime & handlers
 * (aethel.commercial-progression/1).
 *
 * Additive routes under /api/v1/orchestrator/progression:
 *   POST /engagements  create engagement at COMMERCIAL_ENTRY (Idempotency-Key required)
 *   GET  /engagements  list tenant engagements (optional ?vertical=) + AcquisitionGateSummary
 *   POST /advance      stage transition: WORKSPACE_A_INTAKE | WORKBENCH_B_EXECUTION |
 *                      ATTACH_VIRTUAL_SILICON | SUBMIT_ACCEPTANCE | DECLINE
 *   POST /commit       fail-closed human-approval commitment gate: REQUEST_COMMITMENT |
 *                      RECORD_APPROVAL (ADMIN) | APPROVE_PAID_CONVERSION | ATTEST_EXTERNAL_PROOF (ADMIN)
 *
 * Reuses M184's fail-closed HMAC-SHA256 bearer identity, RBAC and tenant isolation.
 */
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import {
  COMMERCIAL_PROGRESSION_CONTRACT,
  EXTERNAL_INTERACTION_POLICY,
  ProgressionError,
  isCommercialVertical,

  type CommercialVertical,

} from "./contract";
import { CommercialProgressionService, type ExecutionFaultMode, type ProgressionActor } from "./engine";

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": COMMERCIAL_PROGRESSION_CONTRACT,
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
  return jsonResponse({ ok: false, contract: COMMERCIAL_PROGRESSION_CONTRACT, error: { code, message, detail } }, status);
}

function handleError(err: unknown): NextResponse {
  if (err instanceof ProgressionError) {
    return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
  }
  return errorResponse(503, "STORE_INTEGRITY_ERROR", err instanceof Error ? err.message : "Unexpected progression error");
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

function isPlain(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFaultMode(value: unknown): value is ExecutionFaultMode {
  return value === "NONE" || value === "CORRUPTED_OUTPUT" || value === "EXECUTION_FAULT";
}

export interface ProgressionRuntimeConfig {
  readonly storePath: string;
  readonly signingSecret: string | null;
  readonly storageUnavailableReason?: string | null;
}

export interface CommercialProgressionStoragePolicy {
  readonly ok: boolean;
  readonly onVercel: boolean;
  readonly status: 200 | 503;
  readonly errorCode: "OK" | "STORAGE_NOT_CONFIGURED";
  readonly baseDir: string | null;
  readonly reason: string;
}

function isEphemeralTmpDir(candidatePath: string): boolean {
  const normalized = path.resolve(candidatePath);
  const sysTmp = path.resolve(os.tmpdir());
  return (
    normalized === "/tmp" ||
    normalized.startsWith("/tmp/") ||
    normalized === "/var/tmp" ||
    normalized.startsWith("/var/tmp/") ||
    normalized === sysTmp ||
    normalized.startsWith(sysTmp + path.sep)
  );
}

export function resolveCommercialProgressionStoragePolicy(
  env: Readonly<Record<string, string | undefined>> = process.env
): CommercialProgressionStoragePolicy {
  const onVercel = Boolean(env.VERCEL && env.VERCEL !== "0" && env.VERCEL.toLowerCase() !== "false");
  const configuredDir = env.AETHEL_PROGRESSION_STORE_DIR?.trim() || "";
  if (onVercel) {
    if (!configuredDir) {
      return {
        ok: false,
        onVercel: true,
        status: 503,
        errorCode: "STORAGE_NOT_CONFIGURED",
        baseDir: null,
        reason: "Commercial progression storage is unconfigured on Vercel; refusing ephemeral /tmp fallback.",
      };
    }
    if (isEphemeralTmpDir(configuredDir)) {
      return {
        ok: false,
        onVercel: true,
        status: 503,
        errorCode: "STORAGE_NOT_CONFIGURED",
        baseDir: null,
        reason: "Commercial progression storage path targets ephemeral /tmp on Vercel; refusing write/read.",
      };
    }
    return {
      ok: true,
      onVercel: true,
      status: 200,
      errorCode: "OK",
      baseDir: configuredDir,
      reason: "Configured non-ephemeral commercial progression directory.",
    };
  }
  return {
    ok: true,
    onVercel: false,
    status: 200,
    errorCode: "OK",
    baseDir: configuredDir || path.join(os.tmpdir(), "aethel-m191-commercial-progression"),
    reason: configuredDir ? "Configured local progression directory." : "Local non-Vercel default progression directory.",
  };
}

export class CommercialProgressionRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: CommercialProgressionService;
  private readonly storageUnavailableReason: string | null;

  constructor(config: ProgressionRuntimeConfig) {
    this.storageUnavailableReason = config.storageUnavailableReason ?? null;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new CommercialProgressionService({
      storePath: config.storePath,
      signingSecret: config.signingSecret,
    });
  }

  private checkStorageReady(): NextResponse | null {
    if (this.storageUnavailableReason) {
      return errorResponse(503, "STORAGE_NOT_CONFIGURED", this.storageUnavailableReason);
    }
    return null;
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

  private actor(principal: AgentPrincipal): ProgressionActor {
    return { agentId: principal.agentId, tenantId: principal.tenantId, role: principal.role };
  }

  async handleEngagementsPost(request: Request): Promise<NextResponse> {
    const storageBlocked = this.checkStorageReady();
    if (storageBlocked) return storageBlocked;
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const engagement = isPlain(body.engagement) ? body.engagement : body;
    const targetTenant = str(body.tenantId) || str(engagement.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    const engagementTenant = str(engagement.tenantId);
    if (engagementTenant && engagementTenant !== auth.principal.tenantId) {
      return errorResponse(403, "TENANT_MISMATCH", "Engagement tenantId does not match the authenticated tenant.");
    }
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!idempotencyKey) {
      return errorResponse(422, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required to create an engagement.");
    }
    try {
      const result = await this.service.createEngagement(this.actor(auth.principal), { engagement, idempotencyKey });
      return jsonResponse(
        {
          ok: true,
          contract: COMMERCIAL_PROGRESSION_CONTRACT,
          replayed: result.replayed,
          engagement: result.engagement,
          acquisitionGate: await this.service.getAcquisitionGate(),
        },
        result.replayed ? 200 : result.httpStatus,
        { "X-Idempotency-Replayed": result.replayed ? "true" : "false" }
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleEngagementsGet(request: Request): Promise<NextResponse> {
    const storageBlocked = this.checkStorageReady();
    if (storageBlocked) return storageBlocked;
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;
    const verticalParam = url.searchParams.get("vertical")?.trim() || "";
    let vertical: CommercialVertical | undefined;
    if (verticalParam) {
      if (!isCommercialVertical(verticalParam)) return errorResponse(422, "INVALID_VERTICAL", "Unknown commercial vertical.");
      vertical = verticalParam;
    }
    const engagementId = url.searchParams.get("engagementId")?.trim() || "";
    try {
      const engagements = engagementId
        ? [await this.service.getEngagement(targetTenant, engagementId)]
        : await this.service.listTenantEngagements(targetTenant, vertical);
      const integrity = await this.service.verifyIntegrity();
      return jsonResponse(
        {
          ok: true,
          contract: COMMERCIAL_PROGRESSION_CONTRACT,
          tenantId: targetTenant,
          vertical: vertical ?? null,
          engagements,
          acquisitionGate: await this.service.getAcquisitionGate(),
          externalInteractionPolicy: EXTERNAL_INTERACTION_POLICY,
          integrity,
        },
        200
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleAdvancePost(request: Request): Promise<NextResponse> {
    const storageBlocked = this.checkStorageReady();
    if (storageBlocked) return storageBlocked;
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    const engagementId = str(body.engagementId);
    if (!engagementId) return errorResponse(422, "INVALID_ENGAGEMENT", "engagementId is required.");
    const action = str(body.action);
    const actor = this.actor(auth.principal);
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    try {
      const gate = async () => this.service.getAcquisitionGate();
      if (action === "WORKSPACE_A_INTAKE") {
        const engagement = await this.service.advanceToWorkspaceA(actor, {
          engagementId,
          vertical: body.vertical,
          familyId: body.familyId,
          size: body.size,
          seed: body.seed,
          repeats: body.repeats,
          budgetCeilingCpuMs: body.budgetCeilingCpuMs,
        });
        return jsonResponse({ ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement, acquisitionGate: await gate() }, 200);
      }
      if (action === "WORKBENCH_B_EXECUTION") {
        if (body.faultMode !== undefined && !isFaultMode(body.faultMode)) {
          return errorResponse(422, "INVALID_ENGAGEMENT", "Unknown execution fault mode.");
        }
        const result = await this.service.executeWorkbenchB(actor, {
          engagementId,
          vertical: body.vertical,
          faultMode: isFaultMode(body.faultMode) ? body.faultMode : "NONE",
          idempotencyKey: idempotencyKey || undefined,
        });
        return jsonResponse(
          {
            ok: true,
            contract: COMMERCIAL_PROGRESSION_CONTRACT,
            replayed: result.replayed,
            engagement: result.engagement,
            workbenchExecutionProof: result.proof,
            acquisitionGate: await gate(),
          },
          200,
          { "X-Idempotency-Replayed": result.replayed ? "true" : "false" }
        );
      }
      if (action === "ATTACH_VIRTUAL_SILICON") {
        const engagement = await this.service.attachVirtualSiliconEvidence(actor, { engagementId, evidence: body.evidence });
        return jsonResponse({ ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement, acquisitionGate: await gate() }, 200);
      }
      if (action === "SUBMIT_ACCEPTANCE") {
        const engagement = await this.service.submitForAcceptance(actor, { engagementId, vertical: body.vertical });
        return jsonResponse({ ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement, acquisitionGate: await gate() }, 200);
      }
      if (action === "DECLINE") {
        const engagement = await this.service.declineEngagement(actor, engagementId, str(body.reason));
        return jsonResponse({ ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement, acquisitionGate: await gate() }, 200);
      }
      return errorResponse(422, "INVALID_TRANSITION", "Unknown advance action.", { action });
    } catch (err) {
      return handleError(err);
    }
  }

  async handleCommitPost(request: Request): Promise<NextResponse> {
    const storageBlocked = this.checkStorageReady();
    if (storageBlocked) return storageBlocked;
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const action = str(body.action) || "REQUEST_COMMITMENT";
    const adminOnly = action === "RECORD_APPROVAL" || action === "ATTEST_EXTERNAL_PROOF";
    const denied = this.authorize(
      auth.principal,
      "orchestrator:execute",
      adminOnly ? ["ADMIN"] : ["ADMIN", "OPERATOR"],
      targetTenant
    );
    if (denied) return denied;
    const engagementId = str(body.engagementId);
    if (!engagementId) return errorResponse(422, "INVALID_ENGAGEMENT", "engagementId is required.");
    const actor = this.actor(auth.principal);
    try {
      if (action === "RECORD_APPROVAL") {
        const result = await this.service.recordHumanCommitmentApproval(actor, {
          engagementId,
          approvedBy: str(body.approvedBy),
          scope: body.scope,
          dealId: body.dealId,
          proofBundleSha256: str(body.proofBundleSha256),
        });
        return jsonResponse(
          { ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement: result.engagement, approval: result.approval },
          201
        );
      }
      if (action === "REQUEST_COMMITMENT") {
        const result = await this.service.requestExternalCommitment(actor, {
          engagementId,
          scope: body.scope,
          approvalId: str(body.approvalId) || null,
          approval: body.approval,
        });
        const d = result.decision;
        if (!d.authorized) {
          const status = d.code === "INVALID_TRANSITION" ? 422 : 403;
          return jsonResponse(
            {
              ok: false,
              contract: COMMERCIAL_PROGRESSION_CONTRACT,
              error: { code: d.code, message: d.reason, detail: { outcome: d.outcome } },
              engagement: result.engagement,
              commitmentDecision: d,
            },
            status
          );
        }
        return jsonResponse(
          { ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, engagement: result.engagement, commitmentDecision: d },
          200
        );
      }
      if (action === "APPROVE_PAID_CONVERSION") {
        const result = await this.service.approvePaidConversionAndReturnToWorkspaceA(actor, {
          engagementId,
          approvalId: str(body.approvalId) || null,
          approval: body.approval,
        });
        return jsonResponse(
          {
            ok: true,
            contract: COMMERCIAL_PROGRESSION_CONTRACT,
            engagement: result.engagement,
            stagesTraversed: result.stagesTraversed,
            acquisitionGate: result.acquisitionGate,
          },
          200
        );
      }
      if (action === "ATTEST_EXTERNAL_PROOF") {
        const result = await this.service.attestExternalCustomerProof(actor, {
          engagementId,
          attestedBy: str(body.attestedBy),
          proofSha256: str(body.proofSha256),
          independentExternalCustomer: body.independentExternalCustomer,
        });
        return jsonResponse(
          { ok: true, contract: COMMERCIAL_PROGRESSION_CONTRACT, attestation: result.attestation, acquisitionGate: result.acquisitionGate },
          201
        );
      }
      return errorResponse(422, "INVALID_ENGAGEMENT", "Unknown commit action.", { action });
    } catch (err) {
      return handleError(err);
    }
  }
}

export function createCommercialProgressionRuntime(config: ProgressionRuntimeConfig): CommercialProgressionRuntime {
  return new CommercialProgressionRuntime(config);
}

let activeRuntime: CommercialProgressionRuntime | null = null;

export function getActiveCommercialProgressionRuntime(): CommercialProgressionRuntime {
  if (activeRuntime) return activeRuntime;
  const policy = resolveCommercialProgressionStoragePolicy(process.env);
  const baseDir = policy.baseDir ?? path.join(os.tmpdir(), "aethel-m191-commercial-progression-blocked");
  activeRuntime = new CommercialProgressionRuntime({
    storePath: path.join(baseDir, "progression-store.json"),
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
    storageUnavailableReason: policy.ok ? null : policy.reason,
  });
  return activeRuntime;
}

export function setActiveCommercialProgressionRuntime(runtime: CommercialProgressionRuntime | null): void {
  activeRuntime = runtime;
}
