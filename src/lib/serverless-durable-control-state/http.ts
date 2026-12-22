/**
 * M204 - Serverless-Durable Predictive Control HTTP Runtime & Route Handler
 * Contract: aethel.serverless-durable-control-state/1
 *
 * Additive route: /api/v1/orchestrator/durable-control-state
 *   GET   read-only contract, schema bootstrap status, Vercel runtime metadata,
 *         and honest boundaries (zero secrets).
 *   POST  authenticated serverless-durable CPU_LIVE predictive control cycle
 *         (fail-closed via M184 AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED
 *         when secret unset, 401 on missing/invalid bearer token, 403 on
 *         cross-tenant/scope violation, 400 on vertical separation or invalid
 *         input, 409 on optimistic sequence conflict or 1-byte tamper, 200 OK).
 */
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import { CloudPersistenceError, NeonPostgresExecutor } from "../cloud-persistence-neon";
import {
  SERVERLESS_DURABLE_CONTROL_CONTRACT,
  SERVERLESS_DURABLE_CONTROL_MANIFEST,
  ServerlessDurableControlError,
  type StorageMode,
  type VercelRuntimeMetadata,
} from "./contract";
import { ServerlessDurableControlService } from "./service";
import { ServerlessDurableControlStore } from "./store";

const PROCESS_INSTANCE_ID = "vercel-inst-" + crypto.randomBytes(4).toString("hex");

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": SERVERLESS_DURABLE_CONTROL_CONTRACT,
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
      contract: SERVERLESS_DURABLE_CONTROL_CONTRACT,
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

export interface ServerlessDurableControlRuntimeConfig {
  readonly signingSecret: string | null;
  readonly databaseUrl?: string | null;
  readonly storageModeOverride?: StorageMode;
  readonly runtimeMetadata?: Partial<VercelRuntimeMetadata>;
  readonly harnessStore?: ServerlessDurableControlStore | null;
}

interface ResolvedBackend {
  readonly store: ServerlessDurableControlStore | null;
  readonly ownedExecutor: NeonPostgresExecutor | null;
}

export class ServerlessDurableControlHttpRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: ServerlessDurableControlService;
  readonly signingSecret: string | null;
  readonly databaseUrl: string | null;
  readonly storageModeOverride?: StorageMode;
  readonly runtimeMetadata: VercelRuntimeMetadata;
  private readonly harnessStore: ServerlessDurableControlStore | null;

  constructor(config: ServerlessDurableControlRuntimeConfig) {
    this.signingSecret =
      config.signingSecret && config.signingSecret.trim() ? config.signingSecret.trim() : null;
    this.databaseUrl =
      config.databaseUrl && config.databaseUrl.trim() ? config.databaseUrl.trim() : null;
    this.storageModeOverride = config.storageModeOverride;
    this.harnessStore = config.harnessStore ?? null;
    this.runtimeMetadata = {
      instanceId:
        config.runtimeMetadata?.instanceId?.trim() || PROCESS_INSTANCE_ID,
      vercelRegion:
        config.runtimeMetadata?.vercelRegion?.trim() ||
        process.env.VERCEL_REGION?.trim() ||
        "local-cpu",
      vercelDeploymentId:
        config.runtimeMetadata?.vercelDeploymentId?.trim() ||
        process.env.VERCEL_DEPLOYMENT_ID?.trim() ||
        "local-dev",
      vercelEnv:
        config.runtimeMetadata?.vercelEnv?.trim() ||
        process.env.VERCEL_ENV?.trim() ||
        "local",
    };
    this.identity = new AgentIdentityRegistry({ signingSecret: this.signingSecret });
    this.service = new ServerlessDurableControlService();
  }

  private resolveBackend(): ResolvedBackend {
    if (this.harnessStore) {
      return { store: this.harnessStore, ownedExecutor: null };
    }
    if (this.databaseUrl) {
      try {
        const executor = new NeonPostgresExecutor(this.databaseUrl);
        return {
          store: new ServerlessDurableControlStore(executor, {
            targetMode: this.storageModeOverride ?? "NEON_M204_DEDICATED_TABLE",
          }),
          ownedExecutor: executor,
        };
      } catch (err) {
        if (err instanceof CloudPersistenceError) {
          return { store: null, ownedExecutor: null };
        }
        return { store: null, ownedExecutor: null };
      }
    }
    return { store: null, ownedExecutor: null };
  }

  private authenticate(
    request: Request
  ):
    | { readonly ok: true; readonly principal: AgentPrincipal }
    | { readonly ok: false; readonly response: NextResponse } {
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

  handleGet(): NextResponse {
    return jsonResponse(
      {
        ok: true,
        manifest: SERVERLESS_DURABLE_CONTROL_MANIFEST,
        runtime: this.runtimeMetadata,
        authConfigured: this.signingSecret !== null,
        databaseConfigured: this.databaseUrl !== null || this.harnessStore !== null,
      },
      200
    );
  }

  async handlePost(request: Request): Promise<NextResponse> {
    if (!this.signingSecret) {
      return errorResponse(
        503,
        "AUTH_NOT_CONFIGURED",
        "AETHEL_AGENT_TOKEN_SECRET is not configured; fail-closed."
      );
    }

    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_REQUEST", "Request body must be a JSON object.");
    }

    const tenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : auth.principal.tenantId;

    const authzErr = this.authorize(
      auth.principal,
      "orchestrator:evidence",
      undefined,
      tenantId
    );
    if (authzErr) return authzErr;

    const backend = this.resolveBackend();
    if (!backend.store) {
      return errorResponse(
        503,
        "DATABASE_NOT_CONFIGURED",
        "Neon Postgres DATABASE_URL is not configured; fail-closed."
      );
    }

    try {
      const result = await this.service.runServerlessControlCycle(
        {
          tenantId,
          workspaceId: typeof body.workspaceId === "string" ? body.workspaceId : undefined,
          verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
          families: Array.isArray(body.families)
            ? body.families.filter((f): f is string => typeof f === "string")
            : undefined,
          repeats: typeof body.repeats === "number" ? body.repeats : undefined,
          minConfidenceThreshold:
            typeof body.minConfidenceThreshold === "number"
              ? body.minConfidenceThreshold
              : undefined,
          expectedSequence:
            typeof body.expectedSequence === "number" ? body.expectedSequence : undefined,
          includeVirtualSiliconAnnex: Boolean(body.includeVirtualSiliconAnnex),
          runtime: this.runtimeMetadata,
          recordedAt: typeof body.recordedAt === "string" ? body.recordedAt : undefined,
          signingSecret: this.signingSecret,
        },
        backend.store
      );

      return jsonResponse(
        {
          ok: true,
          contract: SERVERLESS_DURABLE_CONTROL_CONTRACT,
          certificate: result.certificate,
          markdown: result.markdown,
        },
        200
      );
    } catch (err) {
      if (err instanceof ServerlessDurableControlError) {
        return errorResponse(err.httpStatus, err.code, err.message, err.detail);
      }
      const message = err instanceof Error ? err.message : "Unexpected durable control error";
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

export function getActiveServerlessDurableControlRuntime(): ServerlessDurableControlHttpRuntime {
  const modeEnv = process.env.AETHEL_M204_STORAGE_MODE?.trim();
  const storageModeOverride: StorageMode | undefined =
    modeEnv === "NEON_EXISTING_TABLE" || modeEnv === "NEON_M204_DEDICATED_TABLE"
      ? modeEnv
      : undefined;
  return new ServerlessDurableControlHttpRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET ?? null,
    databaseUrl: process.env.DATABASE_URL ?? null,
    storageModeOverride,
  });
}
