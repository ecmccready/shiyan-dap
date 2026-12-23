/**
 * M213 - Hugging Face Archive Reference & Root Topological Anchor HTTP Runtime
 * Contract: aethel.hf-topological-anchor/1
 *
 * Additive route: /api/v1/orchestrator/hf-topological-anchor
 *   GET   read-only manifest describing contract version, HF archive reference
 *         (https://huggingface.co/shiyan-dap, shiyan-dap/founder-z), honesty
 *         boundaries, and auth requirements (zero secrets).
 *   POST  authenticated fail-closed Compute/Silicon root topological anchor run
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
  HF_ARCHIVE_RESOLUTION_REQUESTS,
  HF_DATASET_API_URL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_LATEST_Z_URL,
  HF_SNAPSHOT_DATASET_SHA,
  HF_SNAPSHOT_LATEST_Z_SHA256,
  HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HF_TOPOLOGICAL_ANCHOR_SCOPE_LIMITS,
  HONEST_BOUNDARIES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  summarizeInventory,
  HF_SNAPSHOT_FILE_INVENTORY,
} from "./contract";
import {
  HfTopologicalAnchorError,
  HfTopologicalAnchorService,
  buildDeterministicArchiveSnapshot,
  type HfReadOnlyFetch,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": HF_TOPOLOGICAL_ANCHOR_CONTRACT,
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
      contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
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

export interface HfTopologicalAnchorRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
  readonly fetchImpl?: HfReadOnlyFetch;
}

const SNAPSHOT_REFERENCE = buildDeterministicArchiveSnapshot({
  requested: false,
  attempted: false,
  datasetApiOk: false,
  treeApiOk: false,
  latestZOk: false,
  observedDatasetSha: null,
  fallbackReason: null,
  readOnlyGetRequestsOnly: true,
  timeoutMs: 0,
});

export const HF_TOPOLOGICAL_ANCHOR_MANIFEST = Object.freeze({
  contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  certificateSchema: HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/hf-topological-anchor",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  huggingFaceArchive: {
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetRepo: HF_DATASET_REPO,
    datasetApiUrl: HF_DATASET_API_URL,
    latestZUrl: HF_LATEST_Z_URL,
    verifiedSnapshotDatasetSha: HF_SNAPSHOT_DATASET_SHA,
    verifiedSnapshotLatestZSha256: HF_SNAPSHOT_LATEST_Z_SHA256,
    snapshotInventorySummary: summarizeInventory(HF_SNAPSHOT_FILE_INVENTORY),
    snapshotArchiveRootDigest: SNAPSHOT_REFERENCE.archiveRootDigest,
    readOnly: true,
    unauthenticatedWritesPermitted: false,
    defaultResolutionRequest: "DETERMINISTIC_ARCHIVE_SNAPSHOT",
    resolutionRequests: HF_ARCHIVE_RESOLUTION_REQUESTS,
    resolutionModes: ["LIVE_HUB_VERIFIED", "DETERMINISTIC_ARCHIVE_SNAPSHOT"],
  },
  composedContracts: {
    cpuLivePredictiveTopology: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
    verifiedExperienceReuse: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
    designNetworkMarketplace: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
    durableLedger: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  },
  triAnchor: {
    memory: "HF shiyan-dap/founder-z archiveRootDigest + M202 SQL durable ledger continuity across cold restarts",
    model: "M210 CPU_LIVE verified predictive topology selector + endogenous mirror self() calibration digest",
    marketplace: "M212-compatible provenance pointer + license policy (zero billing writes)",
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
    get: "read-only HF topological anchor manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    huggingFaceWritesExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: HF_TOPOLOGICAL_ANCHOR_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class HfTopologicalAnchorRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: HfTopologicalAnchorService;
  private readonly signingSecret: string;

  constructor(config?: HfTopologicalAnchorRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new HfTopologicalAnchorService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse({ ok: true, ...HF_TOPOLOGICAL_ANCHOR_MANIFEST }, 200);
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
      const result = await this.service.runAnchor({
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
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof HfTopologicalAnchorError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M213 HF topological anchor."
      );
    }
  }
}

let activeRuntime: HfTopologicalAnchorRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultHfTopologicalAnchorRuntime(): HfTopologicalAnchorRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new HfTopologicalAnchorRuntime();
  }
  return activeRuntime;
}

export function resetActiveHfTopologicalAnchorRuntime(
  config?: HfTopologicalAnchorRuntimeConfig
): HfTopologicalAnchorRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new HfTopologicalAnchorRuntime(config);
  return activeRuntime;
}

export function resetDefaultHfTopologicalAnchorRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
