/**
 * M200 - Predictive Autonomy Loop HTTP runtime & Next.js App Router handlers
 * (aethel.predictive-autonomy-loop/1).
 *
 * Additive route: /api/v1/orchestrator/predictive-autonomy
 *   GET   read-only contract, verified CPU_LIVE catalog, sealed-ACV separation,
 *         and honest boundaries (zero secrets exposed).
 *   POST  authenticated predictive autonomy run (fail-closed via M184
 *         AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED when secret unset,
 *         401 on missing/invalid token, 403 on cross-tenant/scope violation,
 *         400 on invalid/non-Compute vertical or out-of-bounds payload,
 *         200 with signed receipt + deterministic Markdown on valid run).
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
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PREDICTIVE_ACQUISITION_GATE,
  PREDICTIVE_AUTONOMY_CONTRACT,
  PREDICTIVE_HONEST_SCOPE_LIMITS,
  PREDICTIVE_WORKLOAD_CATALOG,
  SEALED_ACV_SEPARATION,
} from "./contract";
import { PredictiveAutonomyError, PredictiveAutonomyLoopService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": PREDICTIVE_AUTONOMY_CONTRACT,
    ...extra,
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extra: Record<string, string> = {}
): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  detail: Record<string, unknown> = {}
): NextResponse {
  return jsonResponse(
    { ok: false, contract: PREDICTIVE_AUTONOMY_CONTRACT, error: { code, message, detail } },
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

export interface PredictiveAutonomyRuntimeConfig {
  readonly signingSecret: string | null;
}

export const PREDICTIVE_AUTONOMY_MANIFEST = Object.freeze({
  contract: PREDICTIVE_AUTONOMY_CONTRACT,
  route: "/api/v1/orchestrator/predictive-autonomy",
  methods: ["GET", "POST"],
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  catalog: PREDICTIVE_WORKLOAD_CATALOG,
  bounds: {
    cycles: { min: 2, max: 6, default: 4 },
    repeatsPerCycle: { min: 1, max: 5, default: 2 },
    minConfidenceThreshold: { min: 0.5, maxExclusive: 1.0, default: 0.7 },
    maxRegretBudget: { min: 0.01, max: 0.5, default: 0.1 },
  },
  authPolicy: {
    get: "read-only public contract and catalog manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  externalInteractionPolicy: {
    outboundExecuted: false,
    externalCommsSent: 0,
    billingWrites: 0,
    invoicesIssued: 0,
  },
  sealedAcvSeparation: SEALED_ACV_SEPARATION,
  acquisitionGate: PREDICTIVE_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: PREDICTIVE_HONEST_SCOPE_LIMITS,
});

export class PredictiveAutonomyRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: PredictiveAutonomyLoopService;
  readonly signingSecret: string | null;

  constructor(config: PredictiveAutonomyRuntimeConfig) {
    this.signingSecret = config.signingSecret;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new PredictiveAutonomyLoopService();
  }

  private authenticate(
    request: Request
  ):
    | { readonly ok: true; readonly principal: AgentPrincipal }
    | { readonly ok: false; readonly response: NextResponse } {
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
    const authz = this.identity.authorize(principal, {
      requiredScope: scope,
      requiredRoles: roles,
      targetTenantId,
    });
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    return null;
  }

  async handleGet(): Promise<NextResponse> {
    return jsonResponse({ ok: true, ...PREDICTIVE_AUTONOMY_MANIFEST }, 200);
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

    try {
      const result = await this.service.runPredictiveAutonomyLoop({
        tenantId: targetTenant,
        organizationHandle: typeof body.organizationHandle === "string" ? body.organizationHandle : "",
        vertical: body.vertical === undefined ? undefined : String(body.vertical),
        cycles: typeof body.cycles === "number" ? body.cycles : undefined,
        families: Array.isArray(body.families) ? body.families.map(String) : undefined,
        repeatsPerCycle: typeof body.repeatsPerCycle === "number" ? body.repeatsPerCycle : undefined,
        seed: typeof body.seed === "number" ? body.seed : undefined,
        minConfidenceThreshold:
          typeof body.minConfidenceThreshold === "number" ? body.minConfidenceThreshold : undefined,
        maxRegretBudget: typeof body.maxRegretBudget === "number" ? body.maxRegretBudget : undefined,
        includeVirtualSiliconAnnex:
          body.includeVirtualSiliconAnnex === undefined
            ? undefined
            : (body.includeVirtualSiliconAnnex as boolean),
        signingSecret: this.signingSecret,
      });

      return jsonResponse(
        {
          ok: true,
          contract: PREDICTIVE_AUTONOMY_CONTRACT,
          receipt: result.receipt,
          markdown: result.markdown,
        },
        200
      );
    } catch (err) {
      if (err instanceof PredictiveAutonomyError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error while executing predictive autonomy loop.");
    }
  }
}

export function createPredictiveAutonomyRuntimeFromEnv(): PredictiveAutonomyRuntime {
  const secret = process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() ?? null;
  return new PredictiveAutonomyRuntime({
    signingSecret: secret && secret.length >= 16 ? secret : null,
  });
}
