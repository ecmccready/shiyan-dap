/**
 * M217 - Comprehensive Trajectory Audit & Production Readiness Gate HTTP Runtime
 * Contract: aethel.trajectory-readiness-gate/1
 *
 * Additive route: /api/v1/orchestrator/trajectory-readiness
 *   GET   read-only manifest: 10-point readiness gate, consolidated M202-M213
 *         stack inventory, boolean-only operator preflight (no secrets),
 *         honesty boundaries, and auth requirements.
 *   POST  authenticated fail-closed Compute/Silicon trajectory readiness audit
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
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HONEST_BOUNDARIES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  TRAJECTORY_GATE_DESCRIPTIONS,
  TRAJECTORY_GATE_IDS,
  TRAJECTORY_READINESS_CERTIFICATE_SCHEMA,
  TRAJECTORY_READINESS_GATE_CONTRACT,
  TRAJECTORY_READINESS_GATE_REPORT_SCHEMA,
  TRAJECTORY_READINESS_SCOPE_LIMITS,
  TRAJECTORY_STACK_INVENTORY,
  VALID_DESIGN_LICENSES,
  buildOperatorPreflight,
  type OperatorPreflightSummary,
} from "./contract";
import {
  TrajectoryReadinessError,
  TrajectoryReadinessGateService,
  verifyTrajectoryReadinessCertificate,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": TRAJECTORY_READINESS_GATE_CONTRACT,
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
      contract: TRAJECTORY_READINESS_GATE_CONTRACT,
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

function envPresent(name: string): boolean {
  const v = process.env[name];
  return typeof v === "string" && v.trim().length > 0;
}

/** Boolean-only presence check. Values are never read into the returned summary. */
export function readOperatorPreflightFromEnv(): OperatorPreflightSummary {
  return buildOperatorPreflight(
    envPresent("AETHEL_AGENT_TOKEN_SECRET"),
    envPresent("DATABASE_URL") || envPresent("POSTGRES_URL")
  );
}

export interface TrajectoryReadinessRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
  readonly fetchImpl?: HfReadOnlyFetch;
}

export const TRAJECTORY_READINESS_MANIFEST = Object.freeze({
  contract: TRAJECTORY_READINESS_GATE_CONTRACT,
  certificateSchema: TRAJECTORY_READINESS_CERTIFICATE_SCHEMA,
  gateReportSchema: TRAJECTORY_READINESS_GATE_REPORT_SCHEMA,
  route: "/api/v1/orchestrator/trajectory-readiness",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  huggingFaceArchive: {
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetRepo: HF_DATASET_REPO,
    readOnly: true,
    unauthenticatedWritesPermitted: false,
  },
  stackInventory: TRAJECTORY_STACK_INVENTORY,
  trajectoryReadinessGate: {
    totalChecks: 10,
    failClosed: true,
    checks: TRAJECTORY_GATE_IDS.map((gateId) => ({
      gateId,
      description: TRAJECTORY_GATE_DESCRIPTIONS[gateId],
    })),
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
    get: "read-only trajectory readiness manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    stripeWritesExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    huggingFaceWritesExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: TRAJECTORY_READINESS_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class TrajectoryReadinessRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: TrajectoryReadinessGateService;
  private readonly signingSecret: string;

  constructor(config?: TrajectoryReadinessRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new TrajectoryReadinessGateService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse(
      { ok: true, ...TRAJECTORY_READINESS_MANIFEST, operatorPreflight: readOperatorPreflightFromEnv() },
      200
    );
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
      const result = await this.service.runReadinessAudit({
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
        resolutionMode:
          typeof body.resolutionMode === "string" ? body.resolutionMode : undefined,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        signingSecret: this.signingSecret,
        operatorPreflight: readOperatorPreflightFromEnv(),
      });

      const verification = verifyTrajectoryReadinessCertificate(
        result.certificate,
        this.signingSecret
      );
      return jsonResponse(
        {
          ok: true,
          contract: TRAJECTORY_READINESS_GATE_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof TrajectoryReadinessError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M217 trajectory readiness audit."
      );
    }
  }
}

let activeRuntime: TrajectoryReadinessRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultTrajectoryReadinessRuntime(): TrajectoryReadinessRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new TrajectoryReadinessRuntime();
  }
  return activeRuntime;
}

export function resetActiveTrajectoryReadinessRuntime(
  config?: TrajectoryReadinessRuntimeConfig
): TrajectoryReadinessRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new TrajectoryReadinessRuntime(config);
  return activeRuntime;
}

export function resetDefaultTrajectoryReadinessRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
