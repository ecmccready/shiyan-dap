/**
 * M214 - Global Recursive self() Prediction, Advancement & Proof HTTP Runtime
 * Contract: aethel.recursive-self-global-proof/1
 *
 * Additive route: /api/v1/orchestrator/recursive-self-global
 *   GET   read-only manifest describing contract version, Memory / Model /
 *         Marketplace composition, honesty boundaries, and auth requirements.
 *   POST  authenticated fail-closed Compute/Silicon multi-cycle recursive self()
 *         proof run (503 AUTH_NOT_CONFIGURED when secret unset, 401, 403, 400, 409, 200).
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
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
} from "../hf-topological-anchor/contract";
import {
  buildDeterministicArchiveSnapshot,
  type HfReadOnlyFetch,
} from "../hf-topological-anchor/service";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_RECURSIVE_CYCLES,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  RECURSIVE_SELF_GLOBAL_SCOPE_LIMITS,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
} from "./contract";
import { RecursiveSelfGlobalError, RecursiveSelfGlobalProofService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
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
      contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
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

export interface RecursiveSelfGlobalRuntimeConfig {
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

export const RECURSIVE_SELF_GLOBAL_MANIFEST = Object.freeze({
  contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  certificateSchema: RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/recursive-self-global",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  composition: {
    memory: {
      hfArchiveAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      datasetRepo: HF_DATASET_REPO,
      snapshotArchiveRootDigest: SNAPSHOT_REFERENCE.archiveRootDigest,
      readOnly: true,
      unauthenticatedWritesPermitted: false,
      experienceReuseContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      durableLedgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      description:
        "M213 HF shiyan-dap/founder-z archiveRootDigest + M211 anonymized verified experience pool + M202 SQL durable ledger continuity across cold restarts",
    },
    model: {
      selectorContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      substrate: "CPU_LIVE",
      topologies: ["LINEAR_BASELINE_TOPOLOGY", "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY"],
      description:
        "M210 CPU_LIVE predictive topology selection with endogenous mirror self() shadow calibration, 100% M172 bit-exact parity, 6-component full cost",
    },
    marketplace: {
      designNetworkContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      licenses: VALID_DESIGN_LICENSES,
      description:
        "M212 Reusable Design Network artifact publication and cryptographic fork-lineage provenance (zero billing or outbound mutations)",
    },
  },
  recursiveCycles: {
    defaultCycles: DEFAULT_RECURSIVE_CYCLES,
    minCycles: MIN_RECURSIVE_CYCLES,
    maxCycles: MAX_RECURSIVE_CYCLES,
    chain: "prevRecursiveSelfDigest -> recursiveSelfDigest, anchored to archiveRootDigest and Marketplace design provenance digest",
    netRegretPolicy: "BASELINE_RETAINED_FAIL_CLOSED whenever a family fails to amortize full cost",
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
    get: "read-only recursive self() global proof manifest (zero secrets)",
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
  scopeLimits: RECURSIVE_SELF_GLOBAL_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class RecursiveSelfGlobalRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: RecursiveSelfGlobalProofService;
  private readonly signingSecret: string;

  constructor(config?: RecursiveSelfGlobalRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new RecursiveSelfGlobalProofService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse({ ok: true, ...RECURSIVE_SELF_GLOBAL_MANIFEST }, 200);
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
      const result = await this.service.runRecursiveSelfGlobal({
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
          contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof RecursiveSelfGlobalError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M214 recursive self() global proof."
      );
    }
  }
}

let activeRuntime: RecursiveSelfGlobalRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultRecursiveSelfGlobalRuntime(): RecursiveSelfGlobalRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new RecursiveSelfGlobalRuntime();
  }
  return activeRuntime;
}

export function resetActiveRecursiveSelfGlobalRuntime(
  config?: RecursiveSelfGlobalRuntimeConfig
): RecursiveSelfGlobalRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new RecursiveSelfGlobalRuntime(config);
  return activeRuntime;
}

export function resetDefaultRecursiveSelfGlobalRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
