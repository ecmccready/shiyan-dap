/**
 * M210 - Predictive Topology Selection & Verified Customer Value HTTP Runtime
 * Contract: aethel.predictive-topology-value/1
 *
 * Additive route: /api/v1/orchestrator/predictive-topology-value
 *   GET   read-only predictive topology selection & verified customer value
 *         manifest, supported CPU_LIVE topologies, 6-component full-cost
 *         accounting policy, optional SIMULATION_ONLY theoretical annex policy,
 *         and honest boundaries (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon predictive topology
 *         selection & verified customer value execution
 *         (503 AUTH_NOT_CONFIGURED when secret unset, 401, 403, 400, 409, 200).
 */
import { NextResponse } from "next/server";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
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
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CORE_VALUE_METRIC,
  CPU_LIVE_TOPOLOGY_CANDIDATES,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  MULTI_FAMILY_BENCHMARK_SPECS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_SCOPE_LIMITS,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  THEORETICAL_ANNEX_ALLOWED_SURFACES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
} from "./contract";
import {
  PredictiveTopologyValueError,
  PredictiveTopologyValueService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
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
      contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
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

export interface PredictiveTopologyValueRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const PREDICTIVE_TOPOLOGY_VALUE_MANIFEST = Object.freeze({
  contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  route: "/api/v1/orchestrator/predictive-topology-value",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  cpuLiveTopologies: CPU_LIVE_TOPOLOGY_CANDIDATES,
  defaultPortfolioFamilies: DEFAULT_MULTI_FAMILY_PORTFOLIO,
  supportedCpuLiveFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  familyBenchmarkSpecs: MULTI_FAMILY_BENCHMARK_SPECS,
  composedContracts: {
    multiFamilyRepeatableProof: MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
    commercialLaunchConsolidation: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
    horizontalTelemetryGovernance: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    repeatableNetImprovementProof: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
    recursiveControl8Axis: RECURSIVE_CONTROL_8AXIS_CONTRACT,
    durableFeedbackDecisions: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  },
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  trialBounds: {
    minFamilies: MIN_PORTFOLIO_FAMILIES,
    maxFamilies: MAX_PORTFOLIO_FAMILIES,
    defaultTrialsPerFamily: DEFAULT_TRIALS_PER_FAMILY,
    minTrialsPerFamily: MIN_TRIALS_PER_FAMILY,
    maxTrialsPerFamily: MAX_TRIALS_PER_FAMILY,
  },
  fullCostAccountingComponents: [
    "workloadGenerationWallMs",
    "executionWallMs",
    "oracleVerificationWallMs",
    "durableStoreIoWallMs",
    "topologySelectionOverheadMs",
    "coordinationOverheadMs",
  ],
  predictiveSelectionPolicy: {
    requireBitExactParity: true,
    requireMedianNetImprovementRatioAbove: 1.0,
    requireSelectedOutcomesPerSecIncrease: true,
    requireMedianFullCostReduction: true,
    requireTotalFullCostReduction: true,
    otherwise: "BASELINE_RETAINED_FAIL_CLOSED",
  },
  theoreticalTopologyAnnexPolicy: {
    optionalDefault: false,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM",
    allowedSurfaces: THEORETICAL_ANNEX_ALLOWED_SURFACES,
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    mixedIntoCpuLiveMetrics: false,
    physicalBoardStatus: "needs real board",
  },
  authPolicy: {
    get: "read-only predictive topology value manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: PREDICTIVE_TOPOLOGY_VALUE_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class PredictiveTopologyValueRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: PredictiveTopologyValueService;
  private readonly signingSecret: string;

  constructor(config?: PredictiveTopologyValueRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new PredictiveTopologyValueService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...PREDICTIVE_TOPOLOGY_VALUE_MANIFEST }, 200);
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
      ? body.workloadFamilies.filter((x): x is CpuFamilyId => typeof x === "string")
      : undefined;

    try {
      const result = await this.service.runPredictiveTopologyValue({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        workloadFamilies,
        trialsPerFamily:
          typeof body.trialsPerFamily === "number" ? body.trialsPerFamily : undefined,
        repeatsOverride:
          typeof body.repeatsOverride === "number" ? body.repeatsOverride : undefined,
        seedBase: typeof body.seedBase === "number" ? body.seedBase : undefined,
        includeTheoreticalTopologyAnnex:
          typeof body.includeTheoreticalTopologyAnnex === "boolean"
            ? body.includeTheoreticalTopologyAnnex
            : undefined,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyDossier(result.dossier, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
          dossier: result.dossier,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof PredictiveTopologyValueError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M210 predictive topology selection & verified customer value."
      );
    }
  }
}

let activeRuntime: PredictiveTopologyValueRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultPredictiveTopologyValueRuntime(): PredictiveTopologyValueRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new PredictiveTopologyValueRuntime();
  }
  return activeRuntime;
}

export function resetActivePredictiveTopologyValueRuntime(
  config?: PredictiveTopologyValueRuntimeConfig
): PredictiveTopologyValueRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new PredictiveTopologyValueRuntime(config);
  return activeRuntime;
}

export function resetDefaultPredictiveTopologyValueRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
