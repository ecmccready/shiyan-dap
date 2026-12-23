/**
 * M212 - Closed-Loop Compute-to-Foundry-to-Design-Network Flywheel HTTP Runtime
 * Contract: aethel.compute-foundry-design-flywheel/1
 *
 * Additive route: /api/v1/orchestrator/design-flywheel
 *   GET   read-only 3-pillar flywheel manifest, supported licenses, virtual
 *         foundry topologies, and honest boundaries (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon 3-pillar flywheel run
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
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DESIGN_GENESIS_DIGEST,
  FLYWHEEL_SCOPE_LIMITS,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MULTISCALE_HIERARCHY_ORDER,
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  VIRTUAL_FOUNDRY_TOPOLOGIES,
} from "./contract";
import {
  ComputeFoundryDesignFlywheelError,
  ComputeFoundryDesignFlywheelService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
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
      contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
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

export interface ComputeFoundryDesignFlywheelRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_MANIFEST = Object.freeze({
  contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  route: "/api/v1/orchestrator/design-flywheel",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  composedContracts: {
    pillar1CpuLive: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
    pillar2VirtualSiliconFoundry: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
    durableLineageStore: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    horizontalGovernance: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  },
  pillars: {
    pillar1: {
      name: "Compute Optimization Platform",
      substrate: "CPU_LIVE",
      supportedFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
      defaultPortfolio: DEFAULT_MULTI_FAMILY_PORTFOLIO,
      defaultTrialsPerFamily: DEFAULT_TRIALS_PER_FAMILY,
    },
    pillar2: {
      name: "Virtual Silicon Foundry Arena",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
      hardwareReadiness: "NOT_ESTABLISHED",
      physicalBoardStatus: "needs real board",
      mixedIntoCpuLiveMetrics: false,
      hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
      competingTopologies: VIRTUAL_FOUNDRY_TOPOLOGIES,
    },
    pillar3: {
      name: "Reusable Design Network",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      supportedLicenses: VALID_DESIGN_LICENSES,
      defaultLicense: DEFAULT_DESIGN_LICENSE,
      genesisDigest: DESIGN_GENESIS_DIGEST,
      durableColdRestartLineage: true,
    },
  },
  authPolicy: {
    get: "read-only 3-pillar flywheel manifest (zero secrets)",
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
  scopeLimits: FLYWHEEL_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class ComputeFoundryDesignFlywheelRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: ComputeFoundryDesignFlywheelService;
  private readonly signingSecret: string;

  constructor(config?: ComputeFoundryDesignFlywheelRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new ComputeFoundryDesignFlywheelService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_MANIFEST }, 200);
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
      const result = await this.service.runFlywheel({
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
        licenseId: typeof body.licenseId === "string" ? body.licenseId : undefined,
        parentDesignDigest:
          typeof body.parentDesignDigest === "string" ? body.parentDesignDigest : undefined,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyFlywheelRecord(result.record, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
          record: result.record,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof ComputeFoundryDesignFlywheelError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M212 compute-to-foundry-to-design-network flywheel."
      );
    }
  }
}

let activeRuntime: ComputeFoundryDesignFlywheelRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultComputeFoundryDesignFlywheelRuntime(): ComputeFoundryDesignFlywheelRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new ComputeFoundryDesignFlywheelRuntime();
  }
  return activeRuntime;
}

export function resetActiveComputeFoundryDesignFlywheelRuntime(
  config?: ComputeFoundryDesignFlywheelRuntimeConfig
): ComputeFoundryDesignFlywheelRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new ComputeFoundryDesignFlywheelRuntime(config);
  return activeRuntime;
}

export function resetDefaultComputeFoundryDesignFlywheelRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
