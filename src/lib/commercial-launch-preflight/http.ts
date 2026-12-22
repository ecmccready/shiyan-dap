/**
 * M197 - Commercial Launch Preflight & Pilot Dossier Archive HTTP runtime
 * Contract: aethel.commercial-launch-preflight/1
 *
 * Additive route /api/v1/orchestrator/launch-preflight:
 *   GET   signed ProductionPreflightReport + archived pilot summaries for the
 *         authenticated tenant (read-only; never exposes secrets or URLs).
 *   POST  action="replay_pilot"    -> runs controlled customer-pilot replay,
 *                                     seals M195 dossier, archives in Neon/SQL.
 *         action="verify_archived" -> replays & cryptographically verifies an
 *                                     archived pilot dossier across cold restarts.
 *
 * Reuses M184 fail-closed HMAC-SHA256 bearer identity, RBAC, and tenant isolation.
 * Unset AETHEL_AGENT_TOKEN_SECRET returns 503 AUTH_NOT_CONFIGURED.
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
  COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
  LaunchPreflightError,
  type ArchivedPilotSummary,
} from "./contract";
import { CommercialLaunchPreflightService } from "./service";
import { M197InMemorySqlExecutor, PilotDossierArchiveStore } from "./store";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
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
    { ok: false, contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT, error: { code, message, detail } },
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

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export interface CommercialLaunchPreflightRuntimeConfig {
  readonly signingSecret: string | null;
  readonly databaseUrl: string | null;
  readonly instanceId?: string;
  /** Optional CI/local harness store used only when DATABASE_URL is absent. */
  readonly harnessStore?: PilotDossierArchiveStore | null;
}

interface ResolvedArchiveBackend {
  readonly store: PilotDossierArchiveStore | null;
  readonly ownedExecutor: NeonPostgresExecutor | null;
}

export class CommercialLaunchPreflightRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: CommercialLaunchPreflightService;
  private readonly signingSecret: string | null;
  private readonly databaseUrl: string | null;
  private readonly instanceId: string;
  private readonly harnessStore: PilotDossierArchiveStore | null;

  constructor(config: CommercialLaunchPreflightRuntimeConfig) {
    this.signingSecret = config.signingSecret && config.signingSecret.trim() ? config.signingSecret.trim() : null;
    this.databaseUrl = config.databaseUrl && config.databaseUrl.trim() ? config.databaseUrl.trim() : null;
    this.instanceId = config.instanceId?.trim() || "vercel-instance";
    this.harnessStore = config.harnessStore ?? null;
    this.identity = new AgentIdentityRegistry({ signingSecret: this.signingSecret });
    this.service = new CommercialLaunchPreflightService();
  }

  private resolveBackend(): ResolvedArchiveBackend {
    if (this.databaseUrl) {
      try {
        const executor = new NeonPostgresExecutor(this.databaseUrl);
        return { store: new PilotDossierArchiveStore(executor), ownedExecutor: executor };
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
    const authz = this.identity.authorize(principal, {
      requiredScope: scope,
      requiredRoles: roles,
      targetTenantId,
    });
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    return null;
  }

  async handleGet(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;

    const backend = this.resolveBackend();
    try {
      const preflight = await this.service.runProductionPreflight({
        tenantId: targetTenant,
        envFlags: {
          DATABASE_URL: Boolean(this.databaseUrl || this.harnessStore),
          AETHEL_AGENT_TOKEN_SECRET: Boolean(this.signingSecret),
        },
        store: backend.store,
        signingSecret: this.signingSecret,
      });

      let archivedPilots: readonly ArchivedPilotSummary[] = [];
      if (backend.store && preflight.schemaReadiness.status === "READY") {
        try {
          archivedPilots = await backend.store.listTenantPilots(targetTenant);
        } catch {
          archivedPilots = [];
        }
      }

      return jsonResponse(
        {
          ok: true,
          contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
          tenantId: targetTenant,
          preflight,
          archivedPilots,
        },
        200
      );
    } finally {
      if (backend.ownedExecutor) {
        try {
          await backend.ownedExecutor.close?.();
        } catch {
          // ignore close errors
        }
      }
    }
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(422, "INVALID_REQUEST", "Request body must be a JSON object.");
    }
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const action = str(body.action) || "replay_pilot";
    if (action !== "replay_pilot" && action !== "verify_archived") {
      return errorResponse(422, "INVALID_REQUEST", "action must be replay_pilot or verify_archived.");
    }

    const requiredScope: AgentScope = action === "replay_pilot" ? "orchestrator:evidence" : "orchestrator:read";
    const denied = this.authorize(auth.principal, requiredScope, undefined, targetTenant);
    if (denied) return denied;

    if (!this.signingSecret) {
      return errorResponse(503, "AUTH_NOT_CONFIGURED", "Agent signing secret is not configured.");
    }

    const backend = this.resolveBackend();
    if (!backend.store) {
      return errorResponse(
        503,
        "ARCHIVE_SCHEMA_NOT_APPLIED",
        "Database backend is not configured; set DATABASE_URL and apply M197 archive schema."
      );
    }

    try {
      const pilotId = str(body.pilotId);
      if (!pilotId) {
        return errorResponse(422, "INVALID_REQUEST", "pilotId is required.");
      }

      if (action === "verify_archived") {
        const verification = await this.service.replayAndVerifyArchivedPilot({
          tenantId: targetTenant,
          pilotId,
          store: backend.store,
          signingSecret: this.signingSecret,
        });
        return jsonResponse(
          {
            ok: verification.valid,
            contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
            action,
            verification,
          },
          200
        );
      }

      const customerLabel = str(body.customerLabel) || "Controlled Compute/Silicon Pilot";
      const expectedEpoch =
        typeof body.expectedEpoch === "number" && Number.isInteger(body.expectedEpoch) ? body.expectedEpoch : 0;
      const includeVirtualSiliconAnnex =
        body.includeVirtualSiliconAnnex === undefined ? true : body.includeVirtualSiliconAnnex === true;
      const workloadKind =
        body.workloadKind === "EXTERNAL_CUSTOMER" ? ("EXTERNAL_CUSTOMER" as const) : ("CONTROLLED_INTERNAL" as const);

      const result = await this.service.executeControlledPilotReplay({
        spec: {
          pilotId,
          tenantId: targetTenant,
          customerLabel,
          workloadKind,
          includeVirtualSiliconAnnex,
          notes: str(body.notes),
        },
        store: backend.store,
        instanceId: this.instanceId,
        expectedEpoch,
        signingSecret: this.signingSecret,
      });

      return jsonResponse(
        {
          ok: true,
          contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
          action,
          commit: result.commit,
          record: result.record,
        },
        200,
        {
          "X-Aethel-Pilot-Record-Sha256": result.record.recordSha256,
          "X-Aethel-Dossier-Sha256": result.record.dossierSha256,
        }
      );
    } catch (err) {
      if (err instanceof LaunchPreflightError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(503, "ARCHIVE_SCHEMA_NOT_APPLIED", "Archive operation failed; ensure M197 schema is applied.");
    } finally {
      if (backend.ownedExecutor) {
        try {
          await backend.ownedExecutor.close?.();
        } catch {
          // ignore close errors
        }
      }
    }
  }
}

let activeRuntime: CommercialLaunchPreflightRuntime | null = null;
let harnessStore: PilotDossierArchiveStore | null = null;

export function setCommercialLaunchPreflightHarnessStore(store: PilotDossierArchiveStore | null): void {
  harnessStore = store;
  activeRuntime = null;
}

export function createCommercialLaunchPreflightRuntime(
  config: CommercialLaunchPreflightRuntimeConfig
): CommercialLaunchPreflightRuntime {
  return new CommercialLaunchPreflightRuntime(config);
}

export function getActiveCommercialLaunchPreflightRuntime(): CommercialLaunchPreflightRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new CommercialLaunchPreflightRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
    databaseUrl: process.env.DATABASE_URL?.trim() || null,
    instanceId: process.env.VERCEL_REGION?.trim() || "node-runtime",
    harnessStore,
  });
  return activeRuntime;
}

export function setActiveCommercialLaunchPreflightRuntime(runtime: CommercialLaunchPreflightRuntime | null): void {
  activeRuntime = runtime;
}

export { M197InMemorySqlExecutor };
