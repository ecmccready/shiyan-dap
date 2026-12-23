/**
 * M226 - Workbench Network-Effect & Endogenous ANT Infusion Engine HTTP Runtime
 * Contract: aethel.workbench-network-effect/1
 *
 * Additive route: /api/v1/orchestrator/workbench-network-effect
 *   GET   public read-only manifest describing the 5-actor Endogenous ANT
 *         Workbench network-effect topology, portable Grok/Hy4 default reference,
 *         M213 archive root, gate-non-override invariant, Compute/Silicon first
 *         vertical, honesty boundaries and auth requirements.
 *   POST  fail-closed M184 bearer auth (503 AUTH_NOT_CONFIGURED, 401, 403
 *         cross-tenant), 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON,
 *         400 INVALID_NAMER on unsupported namer, 409 LEDGER_TAMPER_DETECTED, 200.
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
  DurableFeedbackDecisionError,
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../durable-feedback-decisions";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  ENDOGENOUS_ANT_ACTOR_IDS,
  ENDOGENOUS_ANT_ACTOR_LABELS,
  EMERGENT_SELF_SOURCE_ORDER,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_REPLAY_DETECTED,
  NETWORK_EFFECT_CORE_VALUE_METRIC,
  NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
  NETWORK_EFFECT_SCOPE_TAG,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA,
  WORKBENCH_NETWORK_EFFECT_CONTRACT,
  WORKBENCH_NETWORK_EFFECT_SCOPE_LIMITS,
  buildPortableModelProfile,
} from "./contract";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  WorkbenchNetworkEffectError,
  WorkbenchNetworkEffectService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": WORKBENCH_NETWORK_EFFECT_CONTRACT,
    ...extra,
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(status: number, code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse({ ok: false, contract: WORKBENCH_NETWORK_EFFECT_CONTRACT, error: { code, message, detail } }, status);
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

export interface WorkbenchNetworkEffectRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const WORKBENCH_NETWORK_EFFECT_MANIFEST = Object.freeze({
  contract: WORKBENCH_NETWORK_EFFECT_CONTRACT,
  certificateSchema: WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/workbench-network-effect",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  vertical: FRONT_DOOR_VERTICAL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  scopeTag: NETWORK_EFFECT_SCOPE_TAG,
  gateNonOverrideInvariant: true,
  gateNonOverrideStatement: NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
  endogenousAntTopology: {
    actorCount: 5,
    actorIds: ENDOGENOUS_ANT_ACTOR_IDS,
    actors: [
      { actorId: ENDOGENOUS_ANT_ACTOR_IDS[0], label: ENDOGENOUS_ANT_ACTOR_LABELS[0], binding: "portable Grok/Hy4 namer of y inside Control A" },
      { actorId: ENDOGENOUS_ANT_ACTOR_IDS[1], label: ENDOGENOUS_ANT_ACTOR_LABELS[1], binding: "endogenous actor network context; informs A, never controls" },
      { actorId: ENDOGENOUS_ANT_ACTOR_IDS[2], label: ENDOGENOUS_ANT_ACTOR_LABELS[2], binding: "paired CPU_LIVE execution and M172 bit-exact oracle" },
      { actorId: ENDOGENOUS_ANT_ACTOR_IDS[3], label: ENDOGENOUS_ANT_ACTOR_LABELS[3], binding: "M202 SQL + M211 zero-leakage experience + shiyan-dap/founder-z" },
      { actorId: ENDOGENOUS_ANT_ACTOR_IDS[4], label: ENDOGENOUS_ANT_ACTOR_LABELS[4], binding: "M212 Compute/Silicon Design Network" },
    ],
    infusedEdges: [
      "MARKETPLACE_REGISTRY_K->CONTROL_A:REFERENCES_DESIGN_LINEAGE",
      "WORKBENCH_B->ACTOR_NETWORK_N:RECORDS_VERIFIED_OUTCOME",
    ],
    telemetryFields: [
      "actorCount",
      "verifiedDirectedEdgeCount",
      "missingEdgeProposals",
      "networkDensity",
      "compoundingExperienceFactor",
      "workbenchNetComputeImprovement",
      "coordinationGainRatio",
    ],
  },
  emergentSelfInfusion: {
    order: EMERGENT_SELF_SOURCE_ORDER,
    sources: [
      { sourceId: EMERGENT_SELF_SOURCE_ORDER[0], contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT, datasetRepo: HF_DATASET_REPO, readOnly: true },
      { sourceId: EMERGENT_SELF_SOURCE_ORDER[1], contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT, substrate: "CPU_LIVE" },
      { sourceId: EMERGENT_SELF_SOURCE_ORDER[2], contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT, composes: [VERIFIED_EXPERIENCE_REUSE_CONTRACT] },
      { sourceId: EMERGENT_SELF_SOURCE_ORDER[3], contract: PORTABLE_GROK_HY4_ANT_CONTRACT, defaultNamer: DEFAULT_PORTABLE_NAMER, portableFamily: PORTABLE_MODEL_FAMILY },
      { sourceId: EMERGENT_SELF_SOURCE_ORDER[4], contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT },
    ],
  },
  portableModelReference: {
    canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    defaultNamer: DEFAULT_PORTABLE_NAMER,
    portableFamily: PORTABLE_MODEL_FAMILY,
    providerVendorLockIn: buildPortableModelProfile().providerVendorLockIn,
  },
  canonicalDigests: {
    archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  },
  workbenchNetComputeImprovement: {
    metric: NETWORK_EFFECT_CORE_VALUE_METRIC,
    substrate: "CPU_LIVE",
    fullCostComponents: 6,
    parityOracle: "M172 bit-exact",
  },
  networkEffectGraph: {
    digest: "networkEffectGraphDigest",
    signature: "HMAC-SHA256",
    verifier: "verifyWorkbenchNetworkEffectCertificate",
  },
  failClosedDetections: [LINEAGE_REPLAY_DETECTED, "LEDGER_TAMPER_DETECTED", "PAYLOAD_OR_HMAC_TAMPER", "GRAPH_DIGEST_TAMPER", "GATE_NON_OVERRIDE_TAMPER"],
  durability: {
    ledgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    survivesColdRestart: "Instance A -> SQL -> Instance B",
    tamperResponse: "409 LEDGER_TAMPER_DETECTED",
  },
  optionalVirtualSiliconAnnex: {
    requestField: "includeVirtualSiliconAnnex",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM",
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    mixedIntoCpuLiveMetrics: false,
  },
  authPolicy: {
    get: "public read-only Workbench network-effect manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset; 401 invalid; 403 cross-tenant",
    errorCodes: [
      "AUTH_NOT_CONFIGURED",
      "VERTICAL_SEPARATION_VIOLATION",
      "INVALID_NAMER",
      "INVALID_CYCLE_COUNT",
      LINEAGE_REPLAY_DETECTED,
      "LEDGER_TAMPER_DETECTED",
    ],
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    huggingFaceWritesExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: WORKBENCH_NETWORK_EFFECT_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class WorkbenchNetworkEffectRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: WorkbenchNetworkEffectService;
  private readonly signingSecret: string;

  constructor(config?: WorkbenchNetworkEffectRuntimeConfig) {
    const secret =
      config && "signingSecret" in config ? config.signingSecret : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new WorkbenchNetworkEffectService(store, config?.instanceId);
    this.signingSecret = typeof secret === "string" ? secret.trim() : "";
  }

  private authenticate(
    request: Request
  ): { readonly ok: true; readonly principal: AgentPrincipal } | { readonly ok: false; readonly response: NextResponse } {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) {
      return { ok: false, response: errorResponse(verified.httpStatus, verified.code, verified.message) };
    }
    return { ok: true, principal: verified.principal };
  }

  private authorize(
    principal: AgentPrincipal,
    scope: AgentScope,
    roles: readonly AgentRole[] | undefined,
    targetTenantId: string
  ): NextResponse | null {
    const authz = this.identity.authorize(principal, { requiredScope: scope, requiredRoles: roles, targetTenantId });
    if (!authz.ok) return errorResponse(403, authz.code, authz.message);
    return null;
  }

  async handleGet(): Promise<NextResponse> {
    return jsonResponse({ ok: true, ...WORKBENCH_NETWORK_EFFECT_MANIFEST }, 200);
  }

  async handlePost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;

    const body = await readJsonObject(request);
    if (!body) {
      return errorResponse(400, "INVALID_REQUEST", "Request body must be a JSON object.");
    }

    const targetTenant =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0 ? body.tenantId.trim() : auth.principal.tenantId;

    const denied = this.authorize(auth.principal, "orchestrator:evidence", undefined, targetTenant);
    if (denied) return denied;

    try {
      if (body.namer !== undefined && typeof body.namer !== "string") {
        throw new WorkbenchNetworkEffectError("INVALID_NAMER", "namer must be a string naming a portable model.", 400);
      }
      if (body.expectedPrevLineageDigest !== undefined && typeof body.expectedPrevLineageDigest !== "string") {
        throw new WorkbenchNetworkEffectError("INVALID_REQUEST", "expectedPrevLineageDigest must be a string.", 400);
      }
      if (body.expectedRunSeq !== undefined && typeof body.expectedRunSeq !== "number") {
        throw new WorkbenchNetworkEffectError("INVALID_REQUEST", "expectedRunSeq must be a number.", 400);
      }
      const result = await this.service.runWorkbenchNetworkEffect({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        namer: typeof body.namer === "string" ? body.namer : undefined,
        cycles: typeof body.cycles === "number" ? body.cycles : undefined,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        expectedPrevLineageDigest:
          typeof body.expectedPrevLineageDigest === "string" ? body.expectedPrevLineageDigest : undefined,
        expectedRunSeq: typeof body.expectedRunSeq === "number" ? body.expectedRunSeq : undefined,
        signingSecret: this.signingSecret,
      });
      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: WORKBENCH_NETWORK_EFFECT_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof WorkbenchNetworkEffectError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error executing M226 Workbench network-effect run.");
    }
  }
}

let activeRuntime: WorkbenchNetworkEffectRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultWorkbenchNetworkEffectRuntime(): WorkbenchNetworkEffectRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new WorkbenchNetworkEffectRuntime();
  }
  return activeRuntime;
}

export function resetActiveWorkbenchNetworkEffectRuntime(
  config?: WorkbenchNetworkEffectRuntimeConfig
): WorkbenchNetworkEffectRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new WorkbenchNetworkEffectRuntime(config);
  return activeRuntime;
}

export function resetDefaultWorkbenchNetworkEffectRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
