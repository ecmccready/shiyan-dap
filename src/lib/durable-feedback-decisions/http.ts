/**
 * M202 - Durable Feedback & Decision-Making HTTP Runtime & App Router Handlers
 * Contract: aethel.durable-feedback-decisions/1
 *
 * Additive route: /api/v1/orchestrator/durable-decisions
 *   GET   read-only contract, honest boundaries, schema status (never
 *         auto-applied), and Workbench network scope manifest (zero secrets).
 *   POST  authenticated durable CPU_LIVE feedback + Workspace A decision cycle
 *         (fail-closed via M184 AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED
 *         when secret unset, 401 on invalid/missing bearer token, 403 on
 *         cross-tenant/scope violation, 400 on invalid input / non-Compute
 *         vertical, 409 on epoch conflict / ledger tamper, 200 on success).
 */
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import { CloudPersistenceError, NeonPostgresExecutor } from "../cloud-persistence-neon";
import {
  DURABLE_DECISIONS_MANIFEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DurableFeedbackDecisionError,
} from "./contract";
import { DurableFeedbackDecisionService } from "./service";
import { DurableFeedbackDecisionStore } from "./store";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": DURABLE_FEEDBACK_DECISIONS_CONTRACT,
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
    {
      ok: false,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      error: { code, message, detail },
    },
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

export interface DurableDecisionsRuntimeConfig {
  readonly signingSecret: string | null;
  readonly databaseUrl?: string | null;
  readonly instanceId?: string;
  readonly harnessStore?: DurableFeedbackDecisionStore | null;
}

interface ResolvedBackend {
  readonly store: DurableFeedbackDecisionStore | null;
  readonly ownedExecutor: NeonPostgresExecutor | null;
}

export class DurableDecisionsHttpRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: DurableFeedbackDecisionService;
  readonly signingSecret: string | null;
  readonly databaseUrl: string | null;
  readonly instanceId: string;
  private readonly harnessStore: DurableFeedbackDecisionStore | null;

  constructor(config: DurableDecisionsRuntimeConfig) {
    this.signingSecret =
      config.signingSecret && config.signingSecret.trim() ? config.signingSecret.trim() : null;
    this.databaseUrl =
      config.databaseUrl && config.databaseUrl.trim() ? config.databaseUrl.trim() : null;
    this.instanceId = config.instanceId?.trim() || "vercel-instance";
    this.harnessStore = config.harnessStore ?? null;
    this.identity = new AgentIdentityRegistry({ signingSecret: this.signingSecret });
    this.service = new DurableFeedbackDecisionService();
  }

  private resolveBackend(): ResolvedBackend {
    if (this.databaseUrl) {
      try {
        const executor = new NeonPostgresExecutor(this.databaseUrl);
        return { store: new DurableFeedbackDecisionStore(executor), ownedExecutor: executor };
      } catch (err) {
        if (err instanceof CloudPersistenceError) {
          return { store: null, ownedExecutor: null };
        }
        return { store: null, ownedExecutor: null };
      }
    }
    if (this.harnessStore) {
      return { store: this.harnessStore, ownedExecutor: null };
    }
    return { store: null, ownedExecutor: null };
  }

  private authenticate(
    request: Request
  ): { readonly ok: true; readonly principal: AgentPrincipal } | { readonly ok: false; readonly response: NextResponse } {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) {
      return {
        ok: false,
        response: errorResponse(verified.httpStatus, verified.code, verified.message),
      };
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
    if (!authz.ok) {
      return errorResponse(403, authz.code, authz.message);
    }
    return null;
  }

  async handleGet(): Promise<NextResponse> {
    return jsonResponse(
      {
        ok: true,
        route: "/api/v1/orchestrator/durable-decisions",
        methods: ["GET", "POST"],
        ...DURABLE_DECISIONS_MANIFEST,
      },
      200
    );
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    if (!this.signingSecret) {
      return errorResponse(
        503,
        "AUTH_NOT_CONFIGURED",
        "AETHEL_AGENT_TOKEN_SECRET must be configured before invoking durable decision cycles."
      );
    }

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_REQUEST", "Request body must be a JSON object.");
    }

    const targetTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : auth.principal.tenantId;

    const denied = this.authorize(auth.principal, "orchestrator:evidence", undefined, targetTenantId);
    if (denied) return denied;

    const backend = this.resolveBackend();
    if (!backend.store) {
      return errorResponse(
        503,
        "PERSISTENCE_UNAVAILABLE",
        "Durable SQL backend is not configured; set DATABASE_URL and explicitly apply M202 schema."
      );
    }

    try {
      const result = await this.service.runDurableFeedbackDecisionCycle(
        {
          tenantId: targetTenantId,
          verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
          families: Array.isArray(body.families)
            ? body.families.map((f) => String(f))
            : undefined,
          repeats: typeof body.repeats === "number" ? body.repeats : undefined,
          minConfidenceThreshold:
            typeof body.minConfidenceThreshold === "number"
              ? body.minConfidenceThreshold
              : undefined,
          minEfficiencyRatioFloor:
            typeof body.minEfficiencyRatioFloor === "number"
              ? body.minEfficiencyRatioFloor
              : undefined,
          expectedEpoch: typeof body.expectedEpoch === "number" ? body.expectedEpoch : undefined,
          sourceReceiptDigest:
            typeof body.sourceReceiptDigest === "string" ? body.sourceReceiptDigest : null,
          includeVirtualSiliconAnnex: Boolean(body.includeVirtualSiliconAnnex),
          instanceId:
            typeof body.instanceId === "string" && body.instanceId.trim().length > 0
              ? body.instanceId.trim()
              : this.instanceId,
          recordedAt: typeof body.recordedAt === "string" ? body.recordedAt : undefined,
          signingSecret: this.signingSecret,
        },
        backend.store
      );

      return jsonResponse(
        {
          ok: true,
          contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
          bundle: result.bundle,
          markdown: result.markdown,
        },
        200
      );
    } catch (err) {
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      const message = err instanceof Error ? err.message : "Unexpected durable decision error";
      return errorResponse(500, "EXECUTION_ERROR", message);
    } finally {
      if (backend.ownedExecutor) {
        try {
          await backend.ownedExecutor.close?.();
        } catch {
          // ignore close error
        }
      }
    }
  }
}

export function getActiveDurableDecisionsRuntime(): DurableDecisionsHttpRuntime {
  return new DurableDecisionsHttpRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET ?? null,
    databaseUrl: process.env.DATABASE_URL ?? null,
    instanceId: process.env.VERCEL_REGION || "local-instance",
  });
}
