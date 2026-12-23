/**
 * M215 - Generalized Workbench Runtime Wire & Compute/Silicon First-Vertical
 * Commercial Utilization HTTP Runtime
 * Contract: aethel.workbench-commercial-utilization/1
 *
 * Additive route: /api/v1/orchestrator/workbench-utilization
 *   GET   public read-only manifest describing the generalized
 *         Workspace A <-> Workbench B pipeline stages, the vertical registry
 *         (COMPUTE_SILICON first vertical, TELEMETRY_GOVERNANCE horizontal,
 *         PHYSICAL_AI_ROBOTICS isolated adjacent path), honesty boundaries, and
 *         auth requirements (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon commercial utilization run
 *         (503 AUTH_NOT_CONFIGURED when secret unset, 401, 403 cross-tenant,
 *         400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON,
 *         409 LEDGER_TAMPER_DETECTED on M202 SQL tamper, 200).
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
  DurableFeedbackDecisionError,
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../durable-feedback-decisions";
import type { HfReadOnlyFetch } from "../hf-topological-anchor";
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
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_SNAPSHOT_DATASET_SHA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  UTILIZATION_GATE_CHECK_IDS,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_SCOPE_LIMITS,
  WORKBENCH_PIPELINE_STAGES,
  WORKBENCH_STAGE_SURFACES,
  WORKBENCH_VERTICAL_REGISTRY,
  buildWorkbenchAdapterProfile,
} from "./contract";
import {
  WorkbenchCommercialUtilizationError,
  WorkbenchCommercialUtilizationService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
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
      contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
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

export interface WorkbenchCommercialUtilizationRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
  readonly fetchImpl?: HfReadOnlyFetch;
}

export const WORKBENCH_COMMERCIAL_UTILIZATION_MANIFEST = Object.freeze({
  contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  certificateSchema: WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/workbench-utilization",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  adapterProfile: buildWorkbenchAdapterProfile(),
  pipeline: {
    stages: WORKBENCH_PIPELINE_STAGES,
    stageSurfaces: WORKBENCH_STAGE_SURFACES,
    stageCount: WORKBENCH_PIPELINE_STAGES.length,
    loop: "Workspace A <-> Workbench B",
  },
  verticalRegistry: WORKBENCH_VERTICAL_REGISTRY,
  composedContracts: {
    hfTopologicalAnchor: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
    cpuLivePredictiveTopology: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
    verifiedExperienceReuse: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
    designNetworkMarketplace: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
    horizontalTelemetryGovernance: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    durableLedger: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  },
  huggingFaceArchive: {
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetRepo: HF_DATASET_REPO,
    verifiedSnapshotDatasetSha: HF_SNAPSHOT_DATASET_SHA,
    readOnly: true,
    defaultResolutionMode: "DETERMINISTIC_ARCHIVE_SNAPSHOT",
    huggingFaceWritesExecuted: false,
  },
  acceptanceGate: {
    gateId: "SEVEN_POINT_COMMERCIAL_UTILIZATION_ACCEPTANCE_GATE",
    failClosed: true,
    checks: UTILIZATION_GATE_CHECK_IDS,
  },
  cpuLive: {
    substrate: "CPU_LIVE",
    supportedFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
    defaultPortfolio: DEFAULT_MULTI_FAMILY_PORTFOLIO,
    defaultTrialsPerFamily: DEFAULT_TRIALS_PER_FAMILY,
  },
  supportedLicenses: VALID_DESIGN_LICENSES,
  defaultLicense: DEFAULT_DESIGN_LICENSE,
  optionalVirtualSiliconAnnex: {
    requestField: "includeVirtualSiliconAnnex",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    mixedIntoCpuLiveMetrics: false,
    hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
  },
  authPolicy: {
    get: "public read-only Workbench commercial utilization manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    stripeWritesExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    paidConversionExecuted: false,
    huggingFaceWritesExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: WORKBENCH_COMMERCIAL_UTILIZATION_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class WorkbenchCommercialUtilizationRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: WorkbenchCommercialUtilizationService;
  private readonly signingSecret: string;

  constructor(config?: WorkbenchCommercialUtilizationRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new WorkbenchCommercialUtilizationService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse({ ok: true, ...WORKBENCH_COMMERCIAL_UTILIZATION_MANIFEST }, 200);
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
      const result = await this.service.runUtilization({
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
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof WorkbenchCommercialUtilizationError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (
        err instanceof Error &&
        "httpStatus" in err &&
        "code" in err &&
        typeof (err as { httpStatus: unknown }).httpStatus === "number" &&
        typeof (err as { code: unknown }).code === "string"
      ) {
        const coded = err as Error & { httpStatus: number; code: string; detail?: Record<string, unknown> };
        return errorResponse(coded.httpStatus, coded.code, coded.message, { ...(coded.detail ?? {}) });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M215 Workbench commercial utilization."
      );
    }
  }
}

let activeRuntime: WorkbenchCommercialUtilizationRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultWorkbenchCommercialUtilizationRuntime(): WorkbenchCommercialUtilizationRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new WorkbenchCommercialUtilizationRuntime();
  }
  return activeRuntime;
}

export function resetActiveWorkbenchCommercialUtilizationRuntime(
  config?: WorkbenchCommercialUtilizationRuntimeConfig
): WorkbenchCommercialUtilizationRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new WorkbenchCommercialUtilizationRuntime(config);
  return activeRuntime;
}

export function resetDefaultWorkbenchCommercialUtilizationRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
