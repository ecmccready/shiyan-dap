/**
 * M207 - Commercial Launch Pipeline Consolidation HTTP Runtime & App Router
 * handlers (aethel.commercial-launch-consolidation/1).
 *
 * Additive route: /api/v1/orchestrator/commercial-launch
 *   GET   read-only commercial pipeline consolidation manifest, 4-stage flow,
 *         8-point acceptance checklist policy, repeatable net improvement proof
 *         policy, and honest boundaries (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon consolidated pipeline run
 *         through M205 + M202 + M206 emitting a signed, hash-chained
 *         CommercialLaunchConsolidationDossier (503 AUTH_NOT_CONFIGURED when
 *         secret unset, 401, 403, 400, 409, 200).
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
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMMERCIAL_ACCEPTANCE_CHECK_IDS,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  COMMERCIAL_LAUNCH_SCOPE_LIMITS,
  COMMERCIAL_PIPELINE_STAGES,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_NET_IMPROVEMENT_FAMILY,
  DEFAULT_NET_IMPROVEMENT_REPEATS,
  DEFAULT_NET_IMPROVEMENT_SIZE,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_NET_IMPROVEMENT_TRIALS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
} from "./contract";
import {
  CommercialLaunchConsolidationError,
  CommercialLaunchConsolidationService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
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
      contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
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

export interface CommercialLaunchConsolidationRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const COMMERCIAL_LAUNCH_CONSOLIDATION_MANIFEST = Object.freeze({
  contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  route: "/api/v1/orchestrator/commercial-launch",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  pipelineStages: COMMERCIAL_PIPELINE_STAGES,
  acceptanceChecklistIds: COMMERCIAL_ACCEPTANCE_CHECK_IDS,
  composedContracts: {
    workspaceAControl: RECURSIVE_CONTROL_8AXIS_CONTRACT,
    durableAuditLedger: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    horizontalGovernance: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    repeatableNetImprovementProof: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  },
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  catalog: CONTROL_WORKLOAD_CATALOG,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  repeatableNetImprovementPolicy: {
    proofContract: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
    defaultFamily: DEFAULT_NET_IMPROVEMENT_FAMILY,
    defaultSize: DEFAULT_NET_IMPROVEMENT_SIZE,
    defaultRepeatsPerTrial: DEFAULT_NET_IMPROVEMENT_REPEATS,
    minTrials: MIN_NET_IMPROVEMENT_TRIALS,
    maxTrials: MAX_NET_IMPROVEMENT_TRIALS,
    defaultTrials: DEFAULT_NET_IMPROVEMENT_TRIALS,
    verifier: "m172-independent-reference-oracle",
    zeroUndercounting: true,
  },
  multiscaleVirtualSiliconPolicy: {
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    substrateStatus: "SIMULATION_ONLY",
    evidenceOnly: true,
    allowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
    mixedIntoCpuLiveMetrics: false,
  },
  authPolicy: {
    get: "read-only commercial launch pipeline consolidation manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  paidConversionPolicy: {
    billingMutationExecuted: false,
    outboundExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: COMMERCIAL_LAUNCH_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class CommercialLaunchConsolidationRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: CommercialLaunchConsolidationService;
  private readonly signingSecret: string;

  constructor(config?: CommercialLaunchConsolidationRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new CommercialLaunchConsolidationService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...COMMERCIAL_LAUNCH_CONSOLIDATION_MANIFEST }, 200);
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
      const result = await this.service.runConsolidatedPipeline({
        tenantId: targetTenant,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        verticalId: body.verticalId,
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

      const verification = this.service.verifyDossier(result.dossier, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
          dossier: result.dossier,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof CommercialLaunchConsolidationError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      const message =
        err instanceof Error ? err.message : "Unexpected commercial launch consolidation error.";
      return errorResponse(500, "INTERNAL_ERROR", message);
    }
  }
}

let activeRuntime: CommercialLaunchConsolidationRuntime | null = null;

export function getActiveCommercialLaunchConsolidationRuntime(): CommercialLaunchConsolidationRuntime {
  if (!activeRuntime) {
    activeRuntime = new CommercialLaunchConsolidationRuntime();
  }
  return activeRuntime;
}

export function resetActiveCommercialLaunchConsolidationRuntime(
  config?: CommercialLaunchConsolidationRuntimeConfig
): CommercialLaunchConsolidationRuntime {
  activeRuntime = new CommercialLaunchConsolidationRuntime(config);
  return activeRuntime;
}
