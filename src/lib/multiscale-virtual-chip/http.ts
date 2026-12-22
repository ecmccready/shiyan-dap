/**
 * M194 - Multiscale Virtual Chip HTTP runtime & handlers (aethel.multiscale-virtual-chip/1).
 *
 * Additive route /api/v1/orchestrator/multiscale-virtual-chip/evaluate:
 *   GET  schema, honest boundaries, CELL / CLUSTER / GLOBAL topology specs, supported families
 *   POST run multiscale differentiation for one workloadFamily, or the full portfolio
 *        (workloadFamily omitted or "PORTFOLIO")
 *
 * Reuses M184's fail-closed HMAC-SHA256 bearer identity, RBAC and tenant isolation.
 * Read-only evaluation: no persistence, no external communication, no billing.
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
  HONEST_BOUNDARIES,
  MULTISCALE_REPORT_SCHEMA,
  MULTISCALE_TOPOLOGY,
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  MultiscaleError,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
} from "./contract";
import { MultiscaleVirtualChipWorkbench, requireTenantId } from "./evaluator";

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": MULTISCALE_VIRTUAL_CHIP_CONTRACT,
    },
  });
}

function errorResponse(status: number, code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse({ ok: false, contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT, error: { code, message, detail } }, status);
}

function handleError(err: unknown): NextResponse {
  if (err instanceof MultiscaleError) return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
  return errorResponse(500, "MULTISCALE_EVALUATION_ERROR", err instanceof Error ? err.message : "Unexpected multiscale evaluation error");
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

export interface MultiscaleRuntimeConfig {
  readonly signingSecret: string | null;
}

export class MultiscaleVirtualChipRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly workbench: MultiscaleVirtualChipWorkbench;

  constructor(config: MultiscaleRuntimeConfig) {
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.workbench = new MultiscaleVirtualChipWorkbench();
  }

  private authenticate(request: Request): { ok: true; principal: AgentPrincipal } | { ok: false; response: NextResponse } {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) return { ok: false, response: errorResponse(verified.httpStatus, verified.code, verified.message) };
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

  async handleEvaluateGet(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    let targetTenant: string;
    try {
      targetTenant = requireTenantId(url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId);
    } catch (err) {
      return handleError(err);
    }
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;
    return jsonResponse(
      {
        ok: true,
        contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
        reportSchema: MULTISCALE_REPORT_SCHEMA,
        tenantId: targetTenant,
        vertical: "COMPUTE_SILICON",
        scaleTiers: SCALE_TIERS,
        topology: MULTISCALE_TOPOLOGY,
        supportedFamilies: VALID_CPU_FAMILIES,
        coreValueMetric: CORE_VALUE_METRIC,
        honestBoundaries: HONEST_BOUNDARIES,
        boundaryStrip: BOUNDARY_STRIP,
      },
      200
    );
  }

  async handleEvaluatePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    let targetTenant: string;
    try {
      targetTenant = requireTenantId(str(body.tenantId) || auth.principal.tenantId);
    } catch (err) {
      return handleError(err);
    }
    const denied = this.authorize(auth.principal, "orchestrator:execute", ["ADMIN", "OPERATOR"], targetTenant);
    if (denied) return denied;
    if (targetTenant !== auth.principal.tenantId) {
      return errorResponse(403, "TENANT_MISMATCH", "Requested tenantId does not match the authenticated tenant.");
    }
    const includeCpuBaseline = body.includeCpuBaseline === undefined ? true : body.includeCpuBaseline === true;
    const familyRaw = body.workloadFamily;
    const portfolio = familyRaw === undefined || familyRaw === null || familyRaw === "PORTFOLIO";
    try {
      if (!includeCpuBaseline) {
        throw new MultiscaleError(
          "CPU_LIVE_BASELINE_REQUIRED",
          "Every multiscale SIMULATION_ONLY profile must be paired with a real CPU_LIVE baseline; includeCpuBaseline: false is rejected.",
          422
        );
      }
      if (portfolio) {
        const report = this.workbench.evaluatePortfolio(targetTenant);
        const integrity = this.workbench.verifyReportIntegrity(report);
        return jsonResponse(
          {
            ok: true,
            contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
            mode: "PORTFOLIO",
            tenantId: targetTenant,
            report,
            integrity,
            honestBoundaries: HONEST_BOUNDARIES,
          },
          200
        );
      }
      const profile = this.workbench.evaluateFamily({ tenantId: targetTenant, workloadFamily: familyRaw, includeCpuBaseline: true });
      return jsonResponse(
        {
          ok: true,
          contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
          mode: "FAMILY",
          tenantId: targetTenant,
          profile,
          honestBoundaries: HONEST_BOUNDARIES,
        },
        200
      );
    } catch (err) {
      return handleError(err);
    }
  }
}

let activeRuntime: MultiscaleVirtualChipRuntime | null = null;

export function getActiveMultiscaleVirtualChipRuntime(): MultiscaleVirtualChipRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new MultiscaleVirtualChipRuntime({ signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null });
  return activeRuntime;
}

export function setActiveMultiscaleVirtualChipRuntime(runtime: MultiscaleVirtualChipRuntime | null): void {
  activeRuntime = runtime;
}

export function createMultiscaleVirtualChipRuntime(config: MultiscaleRuntimeConfig): MultiscaleVirtualChipRuntime {
  return new MultiscaleVirtualChipRuntime(config);
}
