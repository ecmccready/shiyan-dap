/**
 * M209 - Multi-Family Repeatable Proof & Pilot Conversion Readiness HTTP Runtime
 * Contract: aethel.multi-family-repeatable-proof/1
 *
 * Additive route: /api/v1/orchestrator/multi-family-proof
 *   GET   read-only multi-family repeatable proof manifest, supported CPU_LIVE
 *         workload families, 6-component full-cost policy, 7-point pilot-to-paid
 *         conversion readiness checklist policy, and honest boundaries (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon multi-family repeatable proof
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
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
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
  MULTI_FAMILY_PROOF_SCOPE_LIMITS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PILOT_CONVERSION_CHECK_IDS,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
} from "./contract";
import {
  MultiFamilyProofError,
  MultiFamilyRepeatableProofService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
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
      contract: MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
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

export interface MultiFamilyRepeatableProofRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const MULTI_FAMILY_REPEATABLE_PROOF_MANIFEST = Object.freeze({
  contract: MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  route: "/api/v1/orchestrator/multi-family-proof",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  defaultPortfolioFamilies: DEFAULT_MULTI_FAMILY_PORTFOLIO,
  supportedCpuLiveFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  familyBenchmarkSpecs: MULTI_FAMILY_BENCHMARK_SPECS,
  pilotConversionCheckIds: PILOT_CONVERSION_CHECK_IDS,
  composedContracts: {
    commercialLaunchConsolidation: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
    horizontalGovernance: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    repeatableNetImprovementProof: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
    workspaceAControl: RECURSIVE_CONTROL_8AXIS_CONTRACT,
    durableAuditLedger: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  },
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  catalog: CONTROL_WORKLOAD_CATALOG,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  multiFamilyProofPolicy: {
    minPortfolioFamilies: MIN_PORTFOLIO_FAMILIES,
    maxPortfolioFamilies: MAX_PORTFOLIO_FAMILIES,
    defaultTrialsPerFamily: DEFAULT_TRIALS_PER_FAMILY,
    minTrialsPerFamily: MIN_TRIALS_PER_FAMILY,
    maxTrialsPerFamily: MAX_TRIALS_PER_FAMILY,
    verifier: "m172-independent-reference-oracle",
    costComponents: [
      "workloadGenerationWallMs",
      "executionWallMs",
      "oracleVerificationWallMs",
      "durableStoreIoWallMs",
      "controlSelectionOverheadMs",
      "coordinationOverheadMs",
    ],
    zeroUndercounting: true,
    failClosedBaselineRetention: true,
  },
  multiscaleVirtualSiliconPolicy: {
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    substrateStatus: "SIMULATION_ONLY",
    evidenceOnly: true,
    allowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
    mixedIntoCpuLiveMetrics: false,
  },
  authPolicy: {
    get: "read-only multi-family repeatable proof manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  pilotConversionPolicy: {
    billingMutationExecuted: false,
    stripeWriteExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: MULTI_FAMILY_PROOF_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class MultiFamilyRepeatableProofRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: MultiFamilyRepeatableProofService;
  private readonly signingSecret: string;

  constructor(config?: MultiFamilyRepeatableProofRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new MultiFamilyRepeatableProofService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...MULTI_FAMILY_REPEATABLE_PROOF_MANIFEST }, 200);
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
      const result = await this.service.runMultiFamilyProof({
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
        includeVirtualSiliconAnnex:
          typeof body.includeVirtualSiliconAnnex === "boolean"
            ? body.includeVirtualSiliconAnnex
            : undefined,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyBundle(result.bundle, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
          bundle: result.bundle,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof MultiFamilyProofError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M209 multi-family repeatable proof."
      );
    }
  }
}

let activeRuntime: MultiFamilyRepeatableProofRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultMultiFamilyRepeatableProofRuntime(): MultiFamilyRepeatableProofRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new MultiFamilyRepeatableProofRuntime();
  }
  return activeRuntime;
}

export function resetActiveMultiFamilyRepeatableProofRuntime(
  config?: MultiFamilyRepeatableProofRuntimeConfig
): MultiFamilyRepeatableProofRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new MultiFamilyRepeatableProofRuntime(config);
  return activeRuntime;
}

export function resetDefaultMultiFamilyRepeatableProofRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
