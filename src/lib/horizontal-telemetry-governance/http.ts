/**
 * M206 - Horizontal Telemetry & Governance HTTP runtime & Next.js App Router
 * handlers (aethel.horizontal-telemetry-governance/1).
 *
 * Additive route: /api/v1/orchestrator/horizontal-governance
 *   GET   read-only commercial architecture manifest (Workspace A <-> Workbench B),
 *         3-stage commercial sequencing (Compute/Silicon -> Telemetry/Governance
 *         horizontal from day one -> Physical AI/Robotics adjacent reuse),
 *         Medicare Intelligence preservation, adjacent reuse contract, repeatable
 *         net improvement proof policy, and honest boundaries (zero secrets).
 *   POST  authenticated live Compute/Silicon Workspace A <-> Workbench B run
 *         emitting a signed, hash-chained HorizontalGovernanceEnvelope backed by
 *         M205 + M202 DurableFeedbackDecisionStore, with optional paired A/B
 *         RepeatableNetImprovementProof (fail-closed via M184 AgentIdentityRegistry:
 *         503 AUTH_NOT_CONFIGURED when unset, 401, 403, 400, 409, 200).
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
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_NET_IMPROVEMENT_FAMILY,
  DEFAULT_NET_IMPROVEMENT_REPEATS,
  DEFAULT_NET_IMPROVEMENT_SIZE,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_GOVERNANCE_SCOPE_LIMITS,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_NET_IMPROVEMENT_TRIALS,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
} from "./contract";
import {
  HorizontalGovernanceError,
  HorizontalTelemetryGovernanceService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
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
      contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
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

export interface HorizontalTelemetryGovernanceRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const HORIZONTAL_TELEMETRY_GOVERNANCE_MANIFEST = Object.freeze({
  contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  route: "/api/v1/orchestrator/horizontal-governance",
  methods: ["GET", "POST"],
  vertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  composedContracts: {
    workspaceAControl: RECURSIVE_CONTROL_8AXIS_CONTRACT,
    durableAuditLedger: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    repeatableNetImprovementProof: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  },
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
    minNetImprovementTrials: MIN_NET_IMPROVEMENT_TRIALS,
    maxNetImprovementTrials: MAX_NET_IMPROVEMENT_TRIALS,
    defaultNetImprovementTrials: DEFAULT_NET_IMPROVEMENT_TRIALS,
  },
  repeatableNetImprovementPolicy: {
    proofContract: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
    defaultFamily: DEFAULT_NET_IMPROVEMENT_FAMILY,
    defaultSize: DEFAULT_NET_IMPROVEMENT_SIZE,
    defaultRepeatsPerTrial: DEFAULT_NET_IMPROVEMENT_REPEATS,
    minTrials: MIN_NET_IMPROVEMENT_TRIALS,
    verifier: "m172-independent-reference-oracle",
    selectedArmCostFormula:
      "selectedExecWallMs + selectedOracleWallMs + durableStoreIoWallMs + controlSelectionOverheadMs + coordinationOverheadMs",
    baselineArmCostFormula: "baselineExecWallMs + baselineOracleWallMs",
    zeroUndercounting: true,
  },
  multiscaleVirtualSiliconPolicy: {
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    substrateStatus: "SIMULATION_ONLY",
    evidenceOnly: true,
    allowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
    gatesCpuLiveControlExecution: false,
  },
  authPolicy: {
    get: "read-only public commercial architecture, horizontal governance, and adjacent reuse manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: HORIZONTAL_GOVERNANCE_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class HorizontalTelemetryGovernanceRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: HorizontalTelemetryGovernanceService;
  private readonly signingSecret: string;

  constructor(config?: HorizontalTelemetryGovernanceRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new HorizontalTelemetryGovernanceService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...HORIZONTAL_TELEMETRY_GOVERNANCE_MANIFEST }, 200);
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
      const result = await this.service.runHorizontalGovernance({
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
        includeNetImprovementProof:
          body.includeNetImprovementProof === undefined
            ? undefined
            : Boolean(body.includeNetImprovementProof),
        netImprovementTrials:
          typeof body.netImprovementTrials === "number" ? body.netImprovementTrials : undefined,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyEnvelope(result.envelope, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
          envelope: result.envelope,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof HorizontalGovernanceError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      const message =
        err instanceof Error ? err.message : "Unexpected horizontal telemetry governance error.";
      return errorResponse(500, "INTERNAL_ERROR", message);
    }
  }
}

let activeRuntime: HorizontalTelemetryGovernanceRuntime | null = null;

export function getActiveHorizontalTelemetryGovernanceRuntime(): HorizontalTelemetryGovernanceRuntime {
  if (!activeRuntime) {
    activeRuntime = new HorizontalTelemetryGovernanceRuntime();
  }
  return activeRuntime;
}

export function resetActiveHorizontalTelemetryGovernanceRuntime(
  config?: HorizontalTelemetryGovernanceRuntimeConfig
): HorizontalTelemetryGovernanceRuntime {
  activeRuntime = new HorizontalTelemetryGovernanceRuntime(config);
  return activeRuntime;
}
