/**
 * M205 - Workspace A 8-Axis Recursive Control Engine HTTP runtime & Next.js
 * App Router handlers (aethel.workspace-a-recursive-control-8axis/1).
 *
 * Additive route: /api/v1/orchestrator/recursive-control-8axis
 *   GET   read-only contract, 8-axis control manifest, M202 durable learning policy,
 *         full non-undercounted net-costed accounting formula, CELL -> CLUSTER -> GLOBAL
 *         SIMULATION_ONLY hierarchy policy, Workbench Network Scope, and honest boundaries.
 *   POST  authenticated live CPU_LIVE 8-axis recursive control run backed by M202
 *         DurableFeedbackDecisionStore (fail-closed via M184 AgentIdentityRegistry:
 *         503 AUTH_NOT_CONFIGURED when unset, 401, 403, 400, 409 on ledger tamper/epoch conflict, 200).
 */
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import { NeonPostgresExecutor } from "../cloud-persistence-neon";
import {
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DurableFeedbackDecisionError,
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../durable-feedback-decisions";
import {
  BOUNDARY_STRIP,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  EIGHT_AXIS_COUNT,
  EIGHT_AXIS_NAMES,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  RECURSIVE_CONTROL_8AXIS_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  WORKSPACE_A_8AXIS_ROLE,
} from "./contract";
import {
  RecursiveControl8AxisError,
  WorkspaceARecursiveControl8AxisService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": RECURSIVE_CONTROL_8AXIS_CONTRACT,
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
    { ok: false, contract: RECURSIVE_CONTROL_8AXIS_CONTRACT, error: { code, message, detail } },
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

export interface RecursiveControl8AxisRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const RECURSIVE_CONTROL_8AXIS_MANIFEST = Object.freeze({
  contract: RECURSIVE_CONTROL_8AXIS_CONTRACT,
  route: "/api/v1/orchestrator/recursive-control-8axis",
  methods: ["GET", "POST"],
  workspaceARole: WORKSPACE_A_8AXIS_ROLE,
  axisCount: EIGHT_AXIS_COUNT,
  axisNames: EIGHT_AXIS_NAMES,
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  catalog: CONTROL_WORKLOAD_CATALOG,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  bounds: {
    minRecursionDepth: MIN_RECURSION_DEPTH,
    maxRecursionDepth: MAX_RECURSION_DEPTH,
    defaultRecursionDepth: DEFAULT_RECURSION_DEPTH,
    minRepeatsPerPass: MIN_REPEATS_PER_PASS,
    maxRepeatsPerPass: MAX_REPEATS_PER_PASS,
    defaultRepeatsPerPass: DEFAULT_REPEATS_PER_PASS,
    defaultMinConfidenceThreshold: DEFAULT_MIN_CONFIDENCE_THRESHOLD,
    defaultMinAmortizationThreshold: DEFAULT_MIN_AMORTIZATION_THRESHOLD,
    defaultMinRegretVelocityScore: DEFAULT_MIN_REGRET_VELOCITY_SCORE,
    defaultConvergenceThreshold: DEFAULT_CONVERGENCE_THRESHOLD,
  },
  multiscaleVirtualSiliconPolicy: {
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    substrateStatus: "SIMULATION_ONLY",
    evidenceOnly: true,
    allowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
    gatesCpuLiveControlExecution: false,
  },
  durableLearningPolicy: {
    backedByContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    storeClass: "DurableFeedbackDecisionStore",
    tenantScoped: true,
    hashChained: true,
    coldRestartSafe: true,
    oneByteTamperFailClosed: true,
    isolationPolicy: "STRICT_TENANT_KEYED_M202_DURABLE_LEDGER",
  },
  netCostedBenchmarkPolicy: {
    formula:
      "totalComputeCostMs = executedWorkloadWallMs + oracleVerificationWallMs + durableStoreIoWallMs + controlSelectionOverheadMs + recursiveCoordinationOverheadMs",
    netMetric: "verifiedUsefulOutcomes / (totalComputeCostMs / 1000)",
    includesBaselineAndCandidateWorkloadWallMs: true,
    zeroUndercounting: true,
    reportsRealMeasuredCpuLiveOnly: true,
  },
  authPolicy: {
    get: "read-only public contract, 8-axis manifest, and boundary policy (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: RECURSIVE_CONTROL_8AXIS_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class WorkspaceARecursiveControl8AxisRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: WorkspaceARecursiveControl8AxisService;
  private readonly signingSecret: string;

  constructor(config?: RecursiveControl8AxisRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new WorkspaceARecursiveControl8AxisService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...RECURSIVE_CONTROL_8AXIS_MANIFEST }, 200);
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
      const result = await this.service.runRecursiveControl({
        tenantId: targetTenant,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        vertical: body.vertical,
        workloadFamilies: Array.isArray(body.workloadFamilies) ? body.workloadFamilies : undefined,
        maxRecursionDepth:
          typeof body.maxRecursionDepth === "number" ? body.maxRecursionDepth : undefined,
        repeatsPerPass: typeof body.repeatsPerPass === "number" ? body.repeatsPerPass : undefined,
        seedBase: typeof body.seedBase === "number" ? body.seedBase : undefined,
        minConfidenceThreshold:
          typeof body.minConfidenceThreshold === "number"
            ? body.minConfidenceThreshold
            : undefined,
        minAmortizationThreshold:
          typeof body.minAmortizationThreshold === "number"
            ? body.minAmortizationThreshold
            : undefined,
        minRegretVelocityScore:
          typeof body.minRegretVelocityScore === "number"
            ? body.minRegretVelocityScore
            : undefined,
        convergenceThreshold:
          typeof body.convergenceThreshold === "number" ? body.convergenceThreshold : undefined,
        includeVirtualSiliconAnnex:
          body.includeVirtualSiliconAnnex === undefined
            ? undefined
            : Boolean(body.includeVirtualSiliconAnnex),
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: RECURSIVE_CONTROL_8AXIS_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof RecursiveControl8AxisError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      const message =
        err instanceof Error ? err.message : "Unexpected 8-axis recursive control error.";
      return errorResponse(500, "INTERNAL_ERROR", message);
    }
  }
}

let activeRuntime: WorkspaceARecursiveControl8AxisRuntime | null = null;

export function getActiveWorkspaceARecursiveControl8AxisRuntime(): WorkspaceARecursiveControl8AxisRuntime {
  if (!activeRuntime) {
    activeRuntime = new WorkspaceARecursiveControl8AxisRuntime();
  }
  return activeRuntime;
}

export function resetActiveWorkspaceARecursiveControl8AxisRuntime(
  config?: RecursiveControl8AxisRuntimeConfig
): WorkspaceARecursiveControl8AxisRuntime {
  activeRuntime = new WorkspaceARecursiveControl8AxisRuntime(config);
  return activeRuntime;
}
