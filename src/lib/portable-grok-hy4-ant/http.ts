/**
 * M218 - Portable Grok/Hy4 Topological Recursive self() Reference & Endogenous ANT HTTP Runtime
 * Contract: aethel.portable-grok-hy4-ant/1
 *
 * Additive route: /api/v1/orchestrator/portable-grok-hy4-ant
 *   GET   read-only manifest describing the portable Grok/Hy4 default reference,
 *         endogenous ANT actors and gate-non-override invariant, honesty
 *         boundaries, and auth requirements.
 *   POST  authenticated fail-closed Compute/Silicon portable Grok/Hy4 ANT run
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
  HF_ARCHIVE_RESOLUTION_REQUESTS,
  buildDeterministicArchiveSnapshot,
  type HfReadOnlyFetch,
} from "../hf-topological-anchor";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_PORTABLE_NAMER,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  ENDOGENOUS_ANT_GRAPH_SCHEMA,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LOOP_STEP_NAMERS,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_GROK_HY4_ANT_SCOPE_LIMITS,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_MODEL_PROFILE_SCHEMA,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  buildPortableModelProfile,
} from "./contract";
import { PortableGrokHy4AntError, PortableGrokHy4AntService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": PORTABLE_GROK_HY4_ANT_CONTRACT,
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
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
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

export interface PortableGrokHy4AntRuntimeConfig {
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

const PORTABLE_MODEL_PROFILE = buildPortableModelProfile();

export const PORTABLE_GROK_HY4_ANT_MANIFEST = Object.freeze({
  contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
  certificateSchema: PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/portable-grok-hy4-ant",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  portableModelReference: {
    ...PORTABLE_MODEL_PROFILE,
    profileSchema: PORTABLE_MODEL_PROFILE_SCHEMA,
    defaultNamer: DEFAULT_PORTABLE_NAMER,
    portableFamily: PORTABLE_MODEL_FAMILY,
    loopStepNamers: LOOP_STEP_NAMERS,
    surfaces: ["/loop", "/api/loop/step"],
  },
  topologicalRecursiveSelf: {
    recursiveSelfContract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
    hfArchiveAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetRepo: HF_DATASET_REPO,
    snapshotArchiveRootDigest: SNAPSHOT_REFERENCE.archiveRootDigest,
    archiveReadOnly: true,
    experienceReuseContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
    durableLedgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    marketplaceDesignNetworkContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
    minCycles: MIN_RECURSIVE_CYCLES,
    maxCycles: MAX_RECURSIVE_CYCLES,
    description:
      "Portable Grok/Hy4 model reference anchored as topological recursive self() to the read-only M213 shiyan-dap/founder-z archive root and the M214 multi-cycle CPU_LIVE recursive self() proof (Memory + Model + Marketplace).",
  },
  endogenousActorNetwork: {
    graphSchema: ENDOGENOUS_ANT_GRAPH_SCHEMA,
    actors: [
      { actorId: "CONTROL_A", label: "Control A", role: "Orchestrator namer of y using the portable Grok/Hy4 model reference" },
      { actorId: "ACTOR_NETWORK_N", label: "Actor Network N", role: "Endogenous graph of actors, edges and missing-edge proposals (context, not a controller)" },
      { actorId: "WORKBENCH_B", label: "Workbench B", role: "Paired CPU_LIVE execution and M172 bit-exact oracle" },
      { actorId: "MEMORY_ARCHIVE_M", label: "Memory Archive M", role: "M202 SQL + M211 zero-leakage experience pool + shiyan-dap/founder-z" },
      { actorId: "MARKETPLACE_REGISTRY_K", label: "Marketplace Registry K", role: "M212 Design Network provenance" },
    ],
    networkEffectMetrics: [
      "actorCount",
      "verifiedEdgeCount",
      "missingEdgeProposals",
      "networkDensity",
      "coordinationGainRatio",
    ],
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: ANT_GATE_NON_OVERRIDE_INVARIANT,
    scopeTag: ANT_SCOPE_TAG,
    referenceSurfaces: ["/workbench/control", "/workbench/graph"],
  },
  resolutionRequests: HF_ARCHIVE_RESOLUTION_REQUESTS,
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
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM",
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    mixedIntoCpuLiveMetrics: false,
    hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
  },
  authPolicy: {
    get: "read-only portable Grok/Hy4 ANT manifest (zero secrets)",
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
  scopeLimits: PORTABLE_GROK_HY4_ANT_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class PortableGrokHy4AntRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: PortableGrokHy4AntService;
  private readonly signingSecret: string;

  constructor(config?: PortableGrokHy4AntRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new PortableGrokHy4AntService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse({ ok: true, ...PORTABLE_GROK_HY4_ANT_MANIFEST }, 200);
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
      const result = await this.service.runPortableGrokHy4Ant({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        namer: typeof body.namer === "string" ? body.namer : body.namer === undefined ? undefined : String(body.namer),
        workloadFamilies,
        trialsPerFamily:
          typeof body.trialsPerFamily === "number" ? body.trialsPerFamily : undefined,
        repeatsOverride:
          typeof body.repeatsOverride === "number" ? body.repeatsOverride : undefined,
        seedBase: typeof body.seedBase === "number" ? body.seedBase : undefined,
        cycles: typeof body.cycles === "number" ? body.cycles : undefined,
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
          contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof PortableGrokHy4AntError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M218 portable Grok/Hy4 ANT run."
      );
    }
  }
}

let activeRuntime: PortableGrokHy4AntRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultPortableGrokHy4AntRuntime(): PortableGrokHy4AntRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new PortableGrokHy4AntRuntime();
  }
  return activeRuntime;
}

export function resetActivePortableGrokHy4AntRuntime(
  config?: PortableGrokHy4AntRuntimeConfig
): PortableGrokHy4AntRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new PortableGrokHy4AntRuntime(config);
  return activeRuntime;
}

export function resetDefaultPortableGrokHy4AntRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
