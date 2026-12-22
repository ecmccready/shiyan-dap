/**
 * M201 - Unified Recursive self() Commercial Core HTTP runtime & Next.js
 * App Router handlers (aethel.recursive-self-core/1).
 *
 * Additive route: /api/v1/orchestrator/self-loop
 *   GET   read-only contract, verified CPU_LIVE catalog, 7-stage pipeline,
 *         bounded generation policy, and honest boundaries (zero secrets).
 *   POST  authenticated recursive self() synthesis run (fail-closed via M184
 *         AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED when secret unset,
 *         401 on missing/invalid token, 403 on cross-tenant/scope violation,
 *         400 on invalid/non-Compute vertical or out-of-bounds payload,
 *         200 with signed RecursiveSelfSnapshot + deterministic Markdown).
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
  PILOT_PIPELINE_STAGES,
  PILOT_WORKLOAD_CATALOG,
  RECURSIVE_SELF_CORE_CONTRACT,
  RECURSIVE_SELF_GOVERNANCE_INVARIANTS,
  RECURSIVE_SELF_HONEST_SCOPE_LIMITS,
  RECURSIVE_SELF_MAX_GENERATIONS,
  RECURSIVE_SELF_MIN_GENERATIONS,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
} from "./contract";
import { RecursiveSelfCoreError, RecursiveSelfCoreService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": RECURSIVE_SELF_CORE_CONTRACT,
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
    { ok: false, contract: RECURSIVE_SELF_CORE_CONTRACT, error: { code, message, detail } },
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

export interface RecursiveSelfRuntimeConfig {
  readonly signingSecret: string | null;
}

export const RECURSIVE_SELF_MANIFEST = Object.freeze({
  contract: RECURSIVE_SELF_CORE_CONTRACT,
  route: "/api/v1/orchestrator/self-loop",
  methods: ["GET", "POST"],
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  pipelineStages: PILOT_PIPELINE_STAGES,
  catalog: PILOT_WORKLOAD_CATALOG,
  generationBounds: {
    minGenerations: RECURSIVE_SELF_MIN_GENERATIONS,
    maxGenerations: RECURSIVE_SELF_MAX_GENERATIONS,
  },
  authPolicy: {
    get: "read-only public contract and boundary manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  governance: RECURSIVE_SELF_GOVERNANCE_INVARIANTS,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: RECURSIVE_SELF_HONEST_SCOPE_LIMITS,
});

export class RecursiveSelfCoreRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: RecursiveSelfCoreService;
  readonly signingSecret: string | null;

  constructor(config: RecursiveSelfRuntimeConfig) {
    this.signingSecret = config.signingSecret;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new RecursiveSelfCoreService();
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
    return jsonResponse({ ok: true, ...RECURSIVE_SELF_MANIFEST }, 200);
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
    const generations = typeof body.generations === "number" ? body.generations : undefined;
    const repeats = typeof body.repeats === "number" ? body.repeats : undefined;
    const seed = typeof body.seed === "number" ? body.seed : undefined;
    const includeVirtualSiliconAnnex =
      body.includeVirtualSiliconAnnex === undefined
        ? undefined
        : (body.includeVirtualSiliconAnnex as boolean);
    const includeDossierAnchor =
      body.includeDossierAnchor === undefined
        ? undefined
        : (body.includeDossierAnchor as boolean);

    try {
      const result = await this.service.runRecursiveGenerations({
        tenantId: targetTenant,
        organizationHandle,
        vertical: body.vertical,
        workloadFamilies,
        generations,
        repeats,
        seed,
        includeVirtualSiliconAnnex,
        includeDossierAnchor,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifySnapshot(result.snapshot, this.signingSecret);
      if (!verification.valid) {
        return errorResponse(500, verification.code, "Generated recursive self() snapshot failed self-verification.");
      }

      return jsonResponse(
        {
          ok: true,
          contract: RECURSIVE_SELF_CORE_CONTRACT,
          tenantId: targetTenant,
          verification,
          snapshotSha256: result.snapshot.snapshotSha256,
          signature: result.snapshot.signature,
          snapshot: result.snapshot,
          markdown: result.markdown,
        },
        200,
        {
          "X-Aethel-Snapshot-Sha256": result.snapshot.snapshotSha256,
        }
      );
    } catch (err) {
      if (err instanceof RecursiveSelfCoreError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      return errorResponse(
        500,
        "RECURSIVE_SELF_EXECUTION_ERROR",
        err instanceof Error ? err.message : "Unexpected recursive self() execution error."
      );
    }
  }
}

export function createRecursiveSelfCoreRuntime(config: RecursiveSelfRuntimeConfig): RecursiveSelfCoreRuntime {
  return new RecursiveSelfCoreRuntime(config);
}

let activeRuntime: RecursiveSelfCoreRuntime | null = null;

export function getActiveRecursiveSelfCoreRuntime(): RecursiveSelfCoreRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new RecursiveSelfCoreRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveRecursiveSelfCoreRuntime(runtime: RecursiveSelfCoreRuntime | null): void {
  activeRuntime = runtime;
}
