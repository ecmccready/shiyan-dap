/**
 * M198 - Customer Pilot Acceptance HTTP runtime & Next.js App Router handlers
 * (aethel.customer-pilot-acceptance/1).
 *
 * Additive route: /api/v1/orchestrator/pilot-acceptance
 *   GET   read-only contract, verified CPU_LIVE catalog, 7-stage pipeline,
 *         and honest boundaries (zero secrets exposed).
 *   POST  authenticated pilot acceptance run (fail-closed via M184
 *         AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED when secret unset,
 *         401 on missing/invalid token, 403 on cross-tenant/scope violation,
 *         400 on invalid/non-Compute vertical or out-of-bounds payload,
 *         200 with signed certificate + deterministic Markdown on valid run).
 */
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import {
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_HONEST_SCOPE_LIMITS,
  PILOT_PIPELINE_STAGES,
  PILOT_WORKLOAD_CATALOG,
  type PilotHumanCommitmentApproval,
  type PilotWorkloadKind,
} from "./contract";
import { CustomerPilotAcceptanceError, CustomerPilotAcceptanceService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
    ...extra,
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  detail: Record<string, unknown> = {}
): NextResponse {
  return jsonResponse(
    { ok: false, contract: CUSTOMER_PILOT_ACCEPTANCE_CONTRACT, error: { code, message, detail } },
    status
  );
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

export interface PilotAcceptanceRuntimeConfig {
  readonly signingSecret: string | null;
}

export const PILOT_ACCEPTANCE_MANIFEST = Object.freeze({
  contract: CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
  route: "/api/v1/orchestrator/pilot-acceptance",
  methods: ["GET", "POST"],
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  pipelineStages: PILOT_PIPELINE_STAGES,
  catalog: PILOT_WORKLOAD_CATALOG,
  authPolicy: {
    get: "read-only public contract and catalog manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  externalInteractionPolicy: {
    executed: false,
    externalCommsSent: 0,
    invoicesIssued: 0,
    billingWrites: 0,
    stripeCalls: 0,
  },
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: PILOT_HONEST_SCOPE_LIMITS,
});

export class CustomerPilotAcceptanceRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: CustomerPilotAcceptanceService;
  readonly signingSecret: string | null;

  constructor(config: PilotAcceptanceRuntimeConfig) {
    this.signingSecret = config.signingSecret;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new CustomerPilotAcceptanceService();
  }

  private authenticate(
    request: Request
  ): { readonly ok: true; readonly principal: AgentPrincipal } | { readonly ok: false; readonly response: NextResponse } {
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

  async handleGet(): Promise<NextResponse> {
    return jsonResponse({ ok: true, ...PILOT_ACCEPTANCE_MANIFEST }, 200);
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_REQUEST", "Request body must be a JSON object.");
    }

    const targetTenant =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : auth.principal.tenantId;

    const denied = this.authorize(auth.principal, "orchestrator:evidence", undefined, targetTenant);
    if (denied) return denied;

    const organizationHandle = typeof body.organizationHandle === "string" ? body.organizationHandle : "";
    const workloadFamilies = Array.isArray(body.workloadFamilies) ? body.workloadFamilies : undefined;
    const repeats = typeof body.repeats === "number" ? body.repeats : undefined;
    const seed = typeof body.seed === "number" ? body.seed : undefined;
    const minVerifiedOutcomeRate =
      typeof body.minVerifiedOutcomeRate === "number" ? body.minVerifiedOutcomeRate : undefined;
    const minEfficiencyRatio = typeof body.minEfficiencyRatio === "number" ? body.minEfficiencyRatio : undefined;
    const includeVirtualSiliconAnnex =
      body.includeVirtualSiliconAnnex === undefined
        ? undefined
        : (body.includeVirtualSiliconAnnex as boolean);
    const workloadKind = body.workloadKind as PilotWorkloadKind | undefined;
    const humanApproval = (body.humanApproval ?? null) as PilotHumanCommitmentApproval | null;

    try {
      const result = await this.service.runPilotAcceptance({
        tenantId: targetTenant,
        organizationHandle,
        vertical: body.vertical,
        workloadFamilies,
        repeats,
        seed,
        minVerifiedOutcomeRate,
        minEfficiencyRatio,
        includeVirtualSiliconAnnex,
        workloadKind,
        humanApproval,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      if (!verification.valid) {
        return errorResponse(500, verification.code, "Generated pilot acceptance certificate failed self-verification.");
      }

      return jsonResponse(
        {
          ok: true,
          contract: CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
          tenantId: targetTenant,
          verification,
          certificateSha256: result.certificate.certificateSha256,
          signature: result.certificate.signature,
          certificate: result.certificate,
          markdown: result.markdown,
        },
        200,
        {
          "X-Aethel-Certificate-Sha256": result.certificate.certificateSha256,
        }
      );
    } catch (err) {
      if (err instanceof CustomerPilotAcceptanceError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      return errorResponse(
        500,
        "PILOT_EXECUTION_ERROR",
        err instanceof Error ? err.message : "Unexpected pilot acceptance error."
      );
    }
  }
}

export function createCustomerPilotAcceptanceRuntime(
  config: PilotAcceptanceRuntimeConfig
): CustomerPilotAcceptanceRuntime {
  return new CustomerPilotAcceptanceRuntime(config);
}

let activeRuntime: CustomerPilotAcceptanceRuntime | null = null;

export function getActiveCustomerPilotAcceptanceRuntime(): CustomerPilotAcceptanceRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new CustomerPilotAcceptanceRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveCustomerPilotAcceptanceRuntime(
  runtime: CustomerPilotAcceptanceRuntime | null
): void {
  activeRuntime = runtime;
}
