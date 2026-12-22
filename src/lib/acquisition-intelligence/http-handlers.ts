/**
 * M190 - Acquisition intelligence HTTP runtime & handlers
 * (aethel.acquisition-intelligence/1).
 *
 * Additive routes under /api/v1/orchestrator/acquisition:
 *   POST /opportunities  Agent A discovery registration (Idempotency-Key required)
 *   GET  /opportunities  ranked opportunity registry + learned priors + AcquisitionGateStatus
 *   POST /validate       Agent B isolated CPU_LIVE validation + Workspace A decision + feedback update
 *   POST /outreach       fail-closed human-approval external outreach gate (RECORD_APPROVAL | REQUEST_OUTREACH)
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
  ACQUISITION_GATE_STATUS,
  ACQUISITION_INTELLIGENCE_CONTRACT,
  EXTERNAL_INTERACTION_POLICY,
  AcquisitionError,
  isFaultMode,
  isOutreachScope,
} from "./contract";
import { AcquisitionIntelligenceService, type AcquisitionActor } from "./engine";

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": ACQUISITION_INTELLIGENCE_CONTRACT,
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
  return jsonResponse({ ok: false, contract: ACQUISITION_INTELLIGENCE_CONTRACT, error: { code, message, detail } }, status);
}

function handleError(err: unknown): NextResponse {
  if (err instanceof AcquisitionError) {
    return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
  }
  return errorResponse(503, "STORE_INTEGRITY_ERROR", err instanceof Error ? err.message : "Unexpected acquisition error");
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

export interface AcquisitionRuntimeConfig {
  readonly storePath: string;
  readonly signingSecret: string | null;
}

export class AcquisitionIntelligenceRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: AcquisitionIntelligenceService;

  constructor(config: AcquisitionRuntimeConfig) {
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new AcquisitionIntelligenceService({
      storePath: config.storePath,
      signingSecret: config.signingSecret,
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

  private actor(principal: AgentPrincipal): AcquisitionActor {
    return { agentId: principal.agentId, tenantId: principal.tenantId, role: principal.role };
  }

  async handleOpportunitiesPost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const discovery = isPlain(body.discovery) ? body.discovery : body;
    const targetTenant = str(body.tenantId) || str(discovery.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    const discoveryTenant = str(discovery.tenantId);
    if (discoveryTenant && discoveryTenant !== auth.principal.tenantId) {
      return errorResponse(403, "TENANT_MISMATCH", "Discovery tenantId does not match the authenticated tenant.");
    }
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!idempotencyKey) {
      return errorResponse(422, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required for discovery registration.");
    }
    try {
      const result = await this.service.recordDiscovery(this.actor(auth.principal), { discovery, idempotencyKey });
      return jsonResponse(
        {
          ok: true,
          contract: ACQUISITION_INTELLIGENCE_CONTRACT,
          replayed: result.replayed,
          opportunity: result.opportunity,
          acquisitionGate: ACQUISITION_GATE_STATUS,
        },
        result.replayed ? 200 : result.httpStatus,
        { "X-Idempotency-Replayed": result.replayed ? "true" : "false" }
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleOpportunitiesGet(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;
    try {
      const ranking = await this.service.rankDiscoveryQueue(targetTenant);
      const opportunities = await this.service.listTenantOpportunities(targetTenant);
      const feedbackEvents = await this.service.listFeedbackEvents(targetTenant);
      const integrity = await this.service.verifyIntegrity();
      return jsonResponse(
        {
          ok: true,
          contract: ACQUISITION_INTELLIGENCE_CONTRACT,
          tenantId: targetTenant,
          opportunities,
          rankedQueue: ranking.rankedOpportunities,
          rankingBasis: ranking.rankingBasis,
          familyPriors: ranking.familyPriors,
          feedbackEvents,
          acquisitionGate: ACQUISITION_GATE_STATUS,
          externalInteractionPolicy: EXTERNAL_INTERACTION_POLICY,
          integrity,
        },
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
    const opportunityId = str(body.opportunityId);
    if (!opportunityId) return errorResponse(422, "INVALID_DISCOVERY", "opportunityId is required.");
    if (body.faultMode !== undefined && !isFaultMode(body.faultMode)) {
      return errorResponse(422, "INVALID_DISCOVERY", "Unknown validation fault mode.");
    }
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    try {
      const result = await this.service.validateInIsolatedWorkbench(this.actor(auth.principal), {
        opportunityId,
        faultMode: isFaultMode(body.faultMode) ? body.faultMode : "NONE",
        repeats: typeof body.repeats === "number" ? body.repeats : undefined,
        idempotencyKey: idempotencyKey || undefined,
      });
      return jsonResponse(
        {
          ok: true,
          contract: ACQUISITION_INTELLIGENCE_CONTRACT,
          replayed: result.replayed,
          opportunity: result.opportunity,
          validationResult: result.validationResult,
          workspaceDecision: result.decision,
          feedbackEvent: result.feedbackEvent,
          familyPriors: result.familyPriors,
          acquisitionGate: ACQUISITION_GATE_STATUS,
        },
        200,
        { "X-Idempotency-Replayed": result.replayed ? "true" : "false" }
      );
    } catch (err) {
      return handleError(err);
    }
  }

  async handleOutreachPost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const action = str(body.action) || "REQUEST_OUTREACH";
    const denied = this.authorize(
      auth.principal,
      "orchestrator:execute",
      action === "RECORD_APPROVAL" ? ["ADMIN"] : ["ADMIN", "OPERATOR"],
      targetTenant
    );
    if (denied) return denied;
    const opportunityId = str(body.opportunityId);
    if (!opportunityId) return errorResponse(422, "INVALID_DISCOVERY", "opportunityId is required.");
    const scope = isOutreachScope(body.scope) ? body.scope : "EXTERNAL_OUTREACH";
    const actor = this.actor(auth.principal);
    try {
      if (action === "RECORD_APPROVAL") {
        const result = await this.service.recordHumanOutreachApproval(actor, {
          opportunityId,
          approvedBy: str(body.approvedBy),
          reason: str(body.reason),
          evidenceSha256: str(body.evidenceSha256),
          scope,
        });
        return jsonResponse(
          { ok: true, contract: ACQUISITION_INTELLIGENCE_CONTRACT, opportunity: result.opportunity, approval: result.approval },
          201
        );
      }
      if (action === "REQUEST_OUTREACH") {
        const result = await this.service.requestExternalOutreach(actor, {
          opportunityId,
          approvalId: str(body.approvalId) || null,
          approval: body.approval,
          scope,
        });
        const d = result.decision;
        if (!d.authorized) {
          const status = d.code === "OPPORTUNITY_NOT_PROMOTED" ? 409 : 403;
          return jsonResponse(
            {
              ok: false,
              contract: ACQUISITION_INTELLIGENCE_CONTRACT,
              error: { code: d.code, message: d.reason, detail: { outcome: d.outcome } },
              opportunity: result.opportunity,
              outreachDecision: d,
            },
            status
          );
        }
        return jsonResponse(
          { ok: true, contract: ACQUISITION_INTELLIGENCE_CONTRACT, opportunity: result.opportunity, outreachDecision: d },
          200
        );
      }
      return errorResponse(422, "INVALID_DISCOVERY", "Unknown outreach action.", { action });
    } catch (err) {
      return handleError(err);
    }
  }
}

function isPlain(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createAcquisitionIntelligenceRuntime(config: AcquisitionRuntimeConfig): AcquisitionIntelligenceRuntime {
  return new AcquisitionIntelligenceRuntime(config);
}

let activeRuntime: AcquisitionIntelligenceRuntime | null = null;

export function peekActiveAcquisitionIntelligenceRuntime(): AcquisitionIntelligenceRuntime | null {
  return activeRuntime;
}

export function getActiveAcquisitionIntelligenceRuntime(): AcquisitionIntelligenceRuntime {
  if (activeRuntime) return activeRuntime;
  const baseDir =
    process.env.AETHEL_ACQUISITION_STORE_DIR?.trim() ||
    path.join(process.cwd(), ".aethel", "workspace-a", "tenant-alpha", "acquisition");
  activeRuntime = new AcquisitionIntelligenceRuntime({
    storePath: path.join(baseDir, "acquisition-store.json"),
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveAcquisitionIntelligenceRuntime(runtime: AcquisitionIntelligenceRuntime | null): void {
  activeRuntime = runtime;
}
