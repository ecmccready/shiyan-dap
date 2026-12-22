/**
 * M203 - Workspace A Predictive Control Engine HTTP runtime & Next.js App Router
 * handlers (aethel.workspace-a-predictive-control/1).
 *
 * Additive route: /api/v1/orchestrator/predictive-control
 *   GET   read-only contract, architectural decision (Workspace A = PREDICTIVE_CONTROL_ENGINE),
 *         Workbench Network Scope Manifest, verified CPU_LIVE catalog, and honest boundaries
 *         (zero secrets exposed).
 *   POST  authenticated live CPU_LIVE predictive control run with tenant-scoped cross-request
 *         predictor learning and net-costed selection process benchmarking (fail-closed via
 *         M184 AgentIdentityRegistry: 503 AUTH_NOT_CONFIGURED when AETHEL_AGENT_TOKEN_SECRET
 *         is unset, 401 on missing/invalid token, 403 on cross-tenant/scope violation,
 *         400 on invalid input or non-Compute vertical, 200 with signed certificate + Markdown).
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
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONTROL_CYCLES,
  DEFAULT_MAX_REGRET_BUDGET,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_REPEATS_PER_CYCLE,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_CONTROL_CYCLES,
  MAX_REPEATS_PER_CYCLE,
  MIN_CONTROL_CYCLES,
  MIN_REPEATS_PER_CYCLE,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_CONTROL_CONTRACT,
  PREDICTIVE_CONTROL_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  WORKSPACE_A_ROLE,
} from "./contract";
import type { SqlQueryExecutor } from "../cloud-persistence-neon";
import type { DurableFeedbackDecisionStore } from "../durable-feedback-decisions/store";
import { M202DurablePredictiveControlPriorStore } from "./m202-prior-store";
import { PredictiveControlError, WorkspaceAPredictiveControlService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": PREDICTIVE_CONTROL_CONTRACT,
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
    { ok: false, contract: PREDICTIVE_CONTROL_CONTRACT, error: { code, message, detail } },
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

export interface PredictiveControlRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durablePriorStore?: M202DurablePredictiveControlPriorStore;
  readonly m202Store?: DurableFeedbackDecisionStore;
  readonly sqlExecutor?: SqlQueryExecutor;
  readonly databaseUrl?: string | null;
  readonly instanceId?: string;
}

export const PREDICTIVE_CONTROL_MANIFEST = Object.freeze({
  contract: PREDICTIVE_CONTROL_CONTRACT,
  route: "/api/v1/orchestrator/predictive-control",
  methods: ["GET", "POST"],
  workspaceARole: WORKSPACE_A_ROLE,
  architecturalDecision:
    "Workspace A is operationalized as the software Predictive Control Engine bridging 4D-SCP software regime forecasting (4D-SCP hardware STUB_ONLY), M194 deterministic multiscale coordination overhead profiles (SIMULATION_ONLY), tenant-scoped cross-request predictor learning, and net-costed CPU_LIVE selection benchmarking with deterministic fail-closed fallback.",
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  catalog: CONTROL_WORKLOAD_CATALOG,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  bounds: {
    minCycles: MIN_CONTROL_CYCLES,
    maxCycles: MAX_CONTROL_CYCLES,
    defaultCycles: DEFAULT_CONTROL_CYCLES,
    minRepeatsPerCycle: MIN_REPEATS_PER_CYCLE,
    maxRepeatsPerCycle: MAX_REPEATS_PER_CYCLE,
    defaultRepeatsPerCycle: DEFAULT_REPEATS_PER_CYCLE,
    defaultMinConfidenceThreshold: DEFAULT_MIN_CONFIDENCE_THRESHOLD,
    defaultMaxRegretBudget: DEFAULT_MAX_REGRET_BUDGET,
  },
  crossRequestLearningPolicy: {
    enabled: true,
    tenantScoped: true,
    hashChained: true,
    crossTenantIsolation: "STRICT_TENANT_KEYED_STORE",
  },
  netCostedBenchmarkPolicy: {
    formula: "totalComputeCostMs = executionWallMs + predictorSelectionOverheadMs + coordinationOverheadMs",
    netMetric: "verifiedUsefulOutcomes / (totalComputeCostMs / 1000)",
    reportsRealMeasuredCpuLiveOnly: true,
  },
  virtualSiliconPolicy: {
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
    gatesCpuLiveControlExecution: false,
  },
  authPolicy: {
    get: "read-only public contract, architectural decision, and boundary manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: PREDICTIVE_CONTROL_SCOPE_LIMITS,
});

export class WorkspaceAPredictiveControlRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: WorkspaceAPredictiveControlService;
  private readonly signingSecret: string;

  constructor(config?: PredictiveControlRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const dbUrl =
      config && "databaseUrl" in config
        ? config.databaseUrl
        : config?.durablePriorStore || config?.m202Store || config?.sqlExecutor
          ? null
          : (process.env.DATABASE_URL ?? null);
    this.service = config?.durablePriorStore
      ? new WorkspaceAPredictiveControlService(config.durablePriorStore)
      : new WorkspaceAPredictiveControlService({
          store: config?.m202Store,
          sql: config?.sqlExecutor,
          databaseUrl: dbUrl,
          instanceId: config?.instanceId,
        });
    this.signingSecret = typeof secret === "string" ? secret.trim() : "";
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
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    return null;
  }

  async handleGet(): Promise<NextResponse> {
    return jsonResponse({ ok: true, ...PREDICTIVE_CONTROL_MANIFEST }, 200);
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

    const workloadFamilies = Array.isArray(body.workloadFamilies)
      ? body.workloadFamilies
      : undefined;
    const cycles = typeof body.cycles === "number" ? body.cycles : undefined;
    const repeatsPerCycle =
      typeof body.repeatsPerCycle === "number" ? body.repeatsPerCycle : undefined;
    const seedBase = typeof body.seedBase === "number" ? body.seedBase : undefined;
    const minConfidenceThreshold =
      typeof body.minConfidenceThreshold === "number" ? body.minConfidenceThreshold : undefined;
    const maxRegretBudget =
      typeof body.maxRegretBudget === "number" ? body.maxRegretBudget : undefined;
    const includeVirtualSiliconAnnex =
      body.includeVirtualSiliconAnnex === undefined
        ? undefined
        : (body.includeVirtualSiliconAnnex as boolean);

    try {
      const result = await this.service.runPredictiveControl({
        tenantId: targetTenant,
        vertical: body.vertical,
        workloadFamilies,
        cycles,
        repeatsPerCycle,
        seedBase,
        minConfidenceThreshold,
        maxRegretBudget,
        includeVirtualSiliconAnnex,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyControlCertificate(
        result.certificate,
        this.signingSecret
      );
      return jsonResponse(
        {
          ok: true,
          contract: PREDICTIVE_CONTROL_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof PredictiveControlError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      const message = err instanceof Error ? err.message : "Unexpected predictive control error.";
      return errorResponse(500, "INTERNAL_ERROR", message);
    }
  }
}

let activeRuntime: WorkspaceAPredictiveControlRuntime | null = null;

export function getActiveWorkspaceAPredictiveControlRuntime(): WorkspaceAPredictiveControlRuntime {
  if (!activeRuntime) {
    activeRuntime = new WorkspaceAPredictiveControlRuntime();
  }
  return activeRuntime;
}

export function resetActiveWorkspaceAPredictiveControlRuntime(
  config?: PredictiveControlRuntimeConfig
): WorkspaceAPredictiveControlRuntime {
  activeRuntime = new WorkspaceAPredictiveControlRuntime(config);
  return activeRuntime;
}
