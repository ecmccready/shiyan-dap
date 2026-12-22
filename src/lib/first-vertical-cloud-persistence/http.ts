/**
 * M193 - Read-only cloud-state health runtime for
 * GET /api/v1/orchestrator/cloud-state (aethel.first-vertical-cloud-persistence/1).
 *
 * Reuses M184's fail-closed HMAC-SHA256 bearer identity, RBAC and tenant
 * isolation. Never bootstraps or applies DDL, never writes, and never prints
 * credentials, connection strings, or secrets.
 */
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
} from "../agent-orchestrator-api";
import { NeonPostgresExecutor, CloudPersistenceError } from "../cloud-persistence-neon";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CLOUD_HEALTH_SCHEMA,
  FIRST_VERTICAL_CLOUD_HONEST_SCOPE_LIMITS,
  FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
  FIRST_VERTICAL_SUBSYSTEMS,
  M193_SQL_SCHEMA_REL_PATH,
  TRUTH_BOUNDARIES,
  type FirstVerticalCloudHealthReport,
  type FirstVerticalCloudMode,
  type FirstVerticalSubsystem,
} from "./contract";
import { FirstVerticalCloudStore, FirstVerticalInMemorySqlExecutor } from "./store";

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
    },
  });
}

function errorResponse(status: number, code: string, message: string): NextResponse {
  return jsonResponse({ ok: false, contract: FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT, error: { code, message } }, status);
}

export interface FirstVerticalCloudRuntimeConfig {
  readonly signingSecret: string | null;
  readonly databaseUrl: string | null;
  /** Optional CI/local harness store used only when DATABASE_URL is absent. */
  readonly harnessStore?: FirstVerticalCloudStore | null;
}

interface ResolvedBackend {
  readonly mode: FirstVerticalCloudMode;
  readonly store: FirstVerticalCloudStore | null;
  readonly ownedExecutor: NeonPostgresExecutor | null;
}

export class FirstVerticalCloudStateRuntime {
  readonly identity: AgentIdentityRegistry;
  private readonly databaseUrl: string | null;
  private readonly harnessStore: FirstVerticalCloudStore | null;

  constructor(config: FirstVerticalCloudRuntimeConfig) {
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.databaseUrl = config.databaseUrl && config.databaseUrl.trim() ? config.databaseUrl.trim() : null;
    this.harnessStore = config.harnessStore ?? null;
  }

  private resolveBackend(): ResolvedBackend {
    if (this.databaseUrl) {
      try {
        const executor = new NeonPostgresExecutor(this.databaseUrl);
        return { mode: "NEON_POSTGRES", store: new FirstVerticalCloudStore(executor), ownedExecutor: executor };
      } catch (err) {
        if (err instanceof CloudPersistenceError) {
          return { mode: "UNCONFIGURED_FAIL_CLOSED", store: null, ownedExecutor: null };
        }
        return { mode: "UNCONFIGURED_FAIL_CLOSED", store: null, ownedExecutor: null };
      }
    }
    if (this.harnessStore) return { mode: "IN_MEMORY_HARNESS", store: this.harnessStore, ownedExecutor: null };
    return { mode: "UNCONFIGURED_FAIL_CLOSED", store: null, ownedExecutor: null };
  }

  private emptySubsystems(): FirstVerticalCloudHealthReport["subsystems"] {
    return FIRST_VERTICAL_SUBSYSTEMS.map((subsystem: FirstVerticalSubsystem) => ({
      subsystem,
      present: false,
      epoch: 0,
      integrityVerified: false,
      reason: "NOT_READ",
      stateSha256: null,
      auditHeadSha256: null,
      auditEntryCount: 0,
      updatedByInstance: null,
      updatedAt: null,
    }));
  }

  async buildHealthReport(tenantId: string): Promise<FirstVerticalCloudHealthReport> {
    const backend = this.resolveBackend();
    const base = {
      schema: CLOUD_HEALTH_SCHEMA,
      contract: FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
      tenantId,
      mode: backend.mode,
      backendKind: backend.store ? backend.store.backendKind : null,
      schemaRelPath: M193_SQL_SCHEMA_REL_PATH,
      schemaAutoApplied: false as const,
      boundaryStrip: BOUNDARY_STRIP,
      truthBoundaries: TRUTH_BOUNDARIES,
      acquisitionGate: ACQUISITION_GATE_NOTE,
      honestScopeLimits: FIRST_VERTICAL_CLOUD_HONEST_SCOPE_LIMITS,
    };
    try {
      if (!backend.store) {
        return { ...base, readable: false, status: "NOT_CONFIGURED", subsystems: this.emptySubsystems(), allIntegrityVerified: false };
      }
      try {
        const listed = await backend.store.listTenantSubsystems(tenantId);
        const integrity = await backend.store.verifyAllIntegrity(tenantId);
        const subsystems = [] as FirstVerticalCloudHealthReport["subsystems"][number][];
        for (const subsystem of FIRST_VERTICAL_SUBSYSTEMS) {
          const summary = listed.find((s) => s.subsystem === subsystem) ?? null;
          const integ = integrity.find((s) => s.subsystem === subsystem);
          let auditEntryCount = summary?.auditEntryCount ?? 0;
          if (summary && integ?.integrityVerified) {
            const loaded = await backend.store.loadSealedState({ tenantId, subsystem });
            auditEntryCount = loaded.auditEntries.length;
          }
          subsystems.push({
            subsystem,
            present: summary !== null,
            epoch: integ?.integrityVerified === false ? -1 : summary?.epoch ?? 0,
            integrityVerified: integ?.integrityVerified ?? false,
            reason: integ?.reason ?? "UNKNOWN",
            stateSha256: summary?.stateSha256 ?? null,
            auditHeadSha256: summary?.auditHeadSha256 ?? null,
            auditEntryCount,
            updatedByInstance: summary?.updatedByInstance ?? null,
            updatedAt: summary?.updatedAt ?? null,
          });
        }
        const allOk = subsystems.every((s) => s.integrityVerified);
        return {
          ...base,
          readable: true,
          status: allOk ? "OK" : "INTEGRITY_FAILURE",
          subsystems,
          allIntegrityVerified: allOk,
        };
      } catch {
        // Missing tables (DDL not applied), unreachable DB, or query failure: fail closed without details.
        return {
          ...base,
          readable: false,
          status: "SCHEMA_NOT_APPLIED_OR_UNREACHABLE",
          subsystems: this.emptySubsystems(),
          allIntegrityVerified: false,
        };
      }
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

  async handleGet(request: Request): Promise<NextResponse> {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) return errorResponse(verified.httpStatus, verified.code, verified.message);
    const principal: AgentPrincipal = verified.principal;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || principal.tenantId;
    const authz = this.identity.authorize(principal, { requiredScope: "orchestrator:read", targetTenantId: targetTenant });
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    const report = await this.buildHealthReport(principal.tenantId);
    return jsonResponse({ ok: report.status === "OK" || report.status === "NOT_CONFIGURED", ...report }, 200);
  }
}

let activeRuntime: FirstVerticalCloudStateRuntime | null = null;
let harnessStore: FirstVerticalCloudStore | null = null;

export function setFirstVerticalCloudHarnessStore(store: FirstVerticalCloudStore | null): void {
  harnessStore = store;
  activeRuntime = null;
}

export function createFirstVerticalCloudStateRuntime(config: FirstVerticalCloudRuntimeConfig): FirstVerticalCloudStateRuntime {
  return new FirstVerticalCloudStateRuntime(config);
}

export function getActiveFirstVerticalCloudStateRuntime(): FirstVerticalCloudStateRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new FirstVerticalCloudStateRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
    databaseUrl: process.env.DATABASE_URL?.trim() || null,
    harnessStore,
  });
  return activeRuntime;
}

export function setActiveFirstVerticalCloudStateRuntime(runtime: FirstVerticalCloudStateRuntime | null): void {
  activeRuntime = runtime;
}

export { FirstVerticalInMemorySqlExecutor };
