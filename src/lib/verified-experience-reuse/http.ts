/**
 * M211 - Verified Experience Reuse & Cross-Tenant Anonymized Prior Compounding HTTP Runtime
 * Contract: aethel.verified-experience-reuse/1
 *
 * Additive route: /api/v1/orchestrator/experience-reuse
 *   GET   read-only verified experience reuse manifest, anonymized pool
 *         extraction policy, zero-leakage privacy guard policy, optional
 *         SIMULATION_ONLY Virtual Silicon annex policy, and honest boundaries
 *         (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon verified experience reuse
 *         execution (503 AUTH_NOT_CONFIGURED when secret unset, 401, 403, 400,
 *         409, 422, 200).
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
import { PredictiveTopologyValueError } from "../predictive-topology-value/service";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CORE_VALUE_METRIC,
  CPU_LIVE_TOPOLOGY_CANDIDATES,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_POOL_EMA_ALPHA,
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
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  THEORETICAL_ANNEX_ALLOWED_SURFACES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  VERIFIED_EXPERIENCE_REUSE_SCOPE_LIMITS,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  type ExperienceReuseMode,
} from "./contract";
import {
  VerifiedExperienceReuseError,
  VerifiedExperienceReuseService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": VERIFIED_EXPERIENCE_REUSE_CONTRACT,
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
      contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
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

export interface VerifiedExperienceReuseRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const VERIFIED_EXPERIENCE_REUSE_MANIFEST = Object.freeze({
  contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  route: "/api/v1/orchestrator/experience-reuse",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  modes: ["CONTRIBUTE_AND_EXTRACT", "WARM_START_EVALUATION"],
  anonymizedPoolPolicy: {
    partitionKey: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
    requireM172BitExactParity: true,
    rejectUnverifiedWithCode: "UNVERIFIED_EXPERIENCE_REJECTED",
    emaAlpha: DEFAULT_POOL_EMA_ALPHA,
    zeroTenantLeakageGuard: true,
    crossTenantRawPartitionAccess: "FORBIDDEN_403",
    storedFields: [
      "fingerprintId",
      "workloadFamily",
      "sizeBucket",
      "arithmeticIntensityBucket",
      "winningTopologyId",
      "observedNetImprovementRatio",
      "fullCostBreakdownRatio",
      "sampleCount",
      "emaNetImprovementRatio",
      "prevPoolEntryDigest",
      "poolEntryDigest",
    ],
  },
  cpuLiveTopologies: CPU_LIVE_TOPOLOGY_CANDIDATES,
  defaultPortfolioFamilies: DEFAULT_MULTI_FAMILY_PORTFOLIO,
  supportedCpuLiveFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  familyBenchmarkSpecs: MULTI_FAMILY_BENCHMARK_SPECS,
  composedContracts: {
    predictiveTopologyValue: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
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
  theoreticalVirtualSiliconAnnexPolicy: {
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
    get: "read-only verified experience reuse manifest (zero secrets)",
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
  scopeLimits: VERIFIED_EXPERIENCE_REUSE_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class VerifiedExperienceReuseRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: VerifiedExperienceReuseService;
  private readonly signingSecret: string;

  constructor(config?: VerifiedExperienceReuseRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new VerifiedExperienceReuseService(store, config?.instanceId);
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
    tenantId: string
  ): NextResponse | null {
    const check = this.identity.authorize(principal, {
      requiredScope: scope,
      targetTenantId: tenantId,
    });
    if (!check.ok) {
      return errorResponse(403, check.code, check.message);
    }
    return null;
  }

  issueToken(input: {
    readonly agentId: string;
    readonly tenantId: string;
    readonly role: AgentRole;
    readonly scopes: readonly AgentScope[];
    readonly ttlSec?: number;
  }): string {
    return this.identity.issueToken(input).token;
  }

  async handleGet(): Promise<NextResponse> {
    return jsonResponse(
      {
        ok: true,
        ...VERIFIED_EXPERIENCE_REUSE_MANIFEST,
      },
      200
    );
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_JSON", "Request body must be a JSON object.");
    }

    const requestedTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : auth.principal.tenantId;

    const denied = this.authorize(auth.principal, "orchestrator:evidence", requestedTenantId);
    if (denied) return denied;

    const verticalId =
      typeof body.verticalId === "string" ? body.verticalId.trim() : FRONT_DOOR_VERTICAL;

    let mode: ExperienceReuseMode | undefined;
    if (body.mode !== undefined) {
      if (body.mode !== "CONTRIBUTE_AND_EXTRACT" && body.mode !== "WARM_START_EVALUATION") {
        return errorResponse(
          400,
          "INVALID_REQUEST",
          "mode must be CONTRIBUTE_AND_EXTRACT or WARM_START_EVALUATION."
        );
      }
      mode = body.mode;
    }

    let families: readonly CpuFamilyId[] | undefined;
    if (body.families !== undefined) {
      if (!Array.isArray(body.families) || !body.families.every((f) => typeof f === "string")) {
        return errorResponse(400, "INVALID_REQUEST", "families must be an array of family IDs.");
      }
      families = body.families as CpuFamilyId[];
    }

    let sensitiveTokensToGuard: readonly string[] | undefined;
    if (body.sensitiveTokensToGuard !== undefined) {
      if (
        !Array.isArray(body.sensitiveTokensToGuard) ||
        !body.sensitiveTokensToGuard.every((t) => typeof t === "string")
      ) {
        return errorResponse(
          400,
          "INVALID_REQUEST",
          "sensitiveTokensToGuard must be an array of strings."
        );
      }
      sensitiveTokensToGuard = body.sensitiveTokensToGuard;
    }

    try {
      const result = await this.service.executeExperienceReuse({
        tenantId: requestedTenantId,
        verticalId,
        mode,
        families,
        trialsPerFamily:
          typeof body.trialsPerFamily === "number" ? body.trialsPerFamily : undefined,
        repeatsOverride:
          typeof body.repeatsOverride === "number" ? body.repeatsOverride : undefined,
        seedBase: typeof body.seedBase === "number" ? body.seedBase : undefined,
        includeTheoreticalVirtualSiliconAnnex:
          typeof body.includeTheoreticalVirtualSiliconAnnex === "boolean"
            ? body.includeTheoreticalVirtualSiliconAnnex
            : undefined,
        sensitiveTokensToGuard,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(
        result.certificate,
        this.signingSecret
      );
      return jsonResponse(
        {
          ok: true,
          contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof VerifiedExperienceReuseError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof PredictiveTopologyValueError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M211 verified experience reuse."
      );
    }
  }
}

let defaultRuntime: VerifiedExperienceReuseRuntime | null = null;

export function getDefaultVerifiedExperienceReuseRuntime(): VerifiedExperienceReuseRuntime {
  if (!defaultRuntime) {
    defaultRuntime = new VerifiedExperienceReuseRuntime();
  }
  return defaultRuntime;
}
