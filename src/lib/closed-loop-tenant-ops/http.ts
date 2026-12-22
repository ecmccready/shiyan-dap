/**
 * M199 - Closed-Loop Post-Acceptance Tenant Operations HTTP runtime & Next.js
 * App Router handlers (aethel.closed-loop-tenant-ops/1).
 *
 * Additive route: /api/v1/orchestrator/tenant-ops
 *   GET   read-only contract, verified CPU_LIVE catalog, cycle bounds, and
 *         honest boundaries (zero secrets exposed).
 *   POST  authenticated recurring CPU_LIVE tenant-ops loop (fail-closed via
 *         M184 AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED when secret unset,
 *         401 on missing/invalid token, 403 on cross-tenant/scope violation,
 *         400 on invalid payload / tampered or unaccepted M198 certificate /
 *         non-Compute vertical, 200 with signed operating receipt + Markdown).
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
  CLOSED_LOOP_TENANT_OPS_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_MIN_OPTIMIZED_VS_BASELINE_RATIO,
  DEFAULT_OPS_CYCLES,
  DEFAULT_REPEATS_PER_CYCLE,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_OPS_CYCLES,
  MAX_REPEATS_PER_CYCLE,
  MIN_OPS_CYCLES,
  MIN_REPEATS_PER_CYCLE,
  PILOT_ACQUISITION_GATE,
  PILOT_WORKLOAD_CATALOG,
  TENANT_OPS_HONEST_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  type CustomerPilotAcceptanceCertificate,
} from "./contract";
import { ClosedLoopTenantOpsError, ClosedLoopTenantOpsService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": CLOSED_LOOP_TENANT_OPS_CONTRACT,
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
    { ok: false, contract: CLOSED_LOOP_TENANT_OPS_CONTRACT, error: { code, message, detail } },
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

export interface ClosedLoopTenantOpsRuntimeConfig {
  readonly signingSecret: string | null;
}

export const TENANT_OPS_MANIFEST = Object.freeze({
  contract: CLOSED_LOOP_TENANT_OPS_CONTRACT,
  route: "/api/v1/orchestrator/tenant-ops",
  methods: ["GET", "POST"],
  stage: "WORKSPACE_A_ACTIVE_LOOP",
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  catalog: PILOT_WORKLOAD_CATALOG,
  bounds: {
    minCycles: MIN_OPS_CYCLES,
    maxCycles: MAX_OPS_CYCLES,
    defaultCycles: DEFAULT_OPS_CYCLES,
    minRepeatsPerCycle: MIN_REPEATS_PER_CYCLE,
    maxRepeatsPerCycle: MAX_REPEATS_PER_CYCLE,
    defaultRepeatsPerCycle: DEFAULT_REPEATS_PER_CYCLE,
    defaultMinOptimizedVsBaselineRatio: DEFAULT_MIN_OPTIMIZED_VS_BASELINE_RATIO,
    requireBitExactParity: true,
  },
  virtualSiliconPolicy: {
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
    gatesCpuLiveCycleHealth: false,
  },
  authPolicy: {
    get: "read-only public contract and boundary manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  externalInteractionPolicy: {
    outboundExecuted: false,
    externalCommsSent: 0,
    invoicesIssued: 0,
    billingWrites: 0,
    stripeCalls: 0,
  },
  acquisitionGate: PILOT_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: TENANT_OPS_HONEST_SCOPE_LIMITS,
});

export class ClosedLoopTenantOpsRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: ClosedLoopTenantOpsService;
  readonly signingSecret: string | null;

  constructor(config: ClosedLoopTenantOpsRuntimeConfig) {
    this.signingSecret = config.signingSecret;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new ClosedLoopTenantOpsService();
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
    return jsonResponse({ ok: true, ...TENANT_OPS_MANIFEST }, 200);
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_REQUEST", "Request body must be a JSON object.");
    }

    const rawCert = body.acceptanceCertificate;
    if (!rawCert || typeof rawCert !== "object" || Array.isArray(rawCert)) {
      return errorResponse(
        400,
        "INVALID_ACCEPTANCE_CERTIFICATE",
        "Request body must include a signed M198 acceptanceCertificate object."
      );
    }

    const certRec = rawCert as Record<string, unknown>;
    const certIntake =
      certRec.intake && typeof certRec.intake === "object" && !Array.isArray(certRec.intake)
        ? (certRec.intake as Record<string, unknown>)
        : null;
    const targetTenant =
      certIntake && typeof certIntake.tenantId === "string" && certIntake.tenantId.trim().length > 0
        ? certIntake.tenantId.trim()
        : auth.principal.tenantId;

    const denied = this.authorize(auth.principal, "orchestrator:evidence", undefined, targetTenant);
    if (denied) return denied;

    const cycles = typeof body.cycles === "number" ? body.cycles : undefined;
    const repeatsPerCycle = typeof body.repeatsPerCycle === "number" ? body.repeatsPerCycle : undefined;
    const seedBase = typeof body.seedBase === "number" ? body.seedBase : undefined;
    const workloadFamilies = Array.isArray(body.workloadFamilies) ? body.workloadFamilies : undefined;
    const minOptimizedVsBaselineRatio =
      typeof body.minOptimizedVsBaselineRatio === "number" ? body.minOptimizedVsBaselineRatio : undefined;
    const requireBitExactParity =
      body.requireBitExactParity === undefined ? undefined : (body.requireBitExactParity as boolean);
    const includeVirtualSiliconAnnex =
      body.includeVirtualSiliconAnnex === undefined
        ? undefined
        : (body.includeVirtualSiliconAnnex as boolean);

    try {
      const result = await this.service.runTenantOpsLoop({
        acceptanceCertificate: rawCert as CustomerPilotAcceptanceCertificate,
        vertical: body.vertical,
        cycles,
        repeatsPerCycle,
        seedBase,
        workloadFamilies,
        minOptimizedVsBaselineRatio,
        requireBitExactParity,
        includeVirtualSiliconAnnex,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyOperatingReceipt(result.receipt, this.signingSecret);

      return jsonResponse(
        {
          ok: true,
          contract: CLOSED_LOOP_TENANT_OPS_CONTRACT,
          tenantId: targetTenant,
          verification,
          receiptSha256: result.receipt.receiptSha256,
          signature: result.receipt.signature,
          receipt: result.receipt,
          markdown: result.markdown,
        },
        200,
        {
          "X-Aethel-Receipt-Sha256": result.receipt.receiptSha256,
        }
      );
    } catch (err) {
      if (err instanceof ClosedLoopTenantOpsError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      return errorResponse(
        500,
        "TENANT_OPS_EXECUTION_ERROR",
        err instanceof Error ? err.message : "Unexpected closed-loop tenant operations error."
      );
    }
  }
}

export function createClosedLoopTenantOpsRuntime(
  config: ClosedLoopTenantOpsRuntimeConfig
): ClosedLoopTenantOpsRuntime {
  return new ClosedLoopTenantOpsRuntime(config);
}

let activeRuntime: ClosedLoopTenantOpsRuntime | null = null;

export function getActiveClosedLoopTenantOpsRuntime(): ClosedLoopTenantOpsRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new ClosedLoopTenantOpsRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveClosedLoopTenantOpsRuntime(
  runtime: ClosedLoopTenantOpsRuntime | null
): void {
  activeRuntime = runtime;
}
