/**
 * M225 - Emergent Recursive self() Sum-of-the-Whole Composer HTTP Runtime
 * Contract: aethel.emergent-recursive-self/1
 *
 * Additive route: /api/v1/orchestrator/emergent-recursive-self
 *   GET   public read-only manifest exposing the 5 composed pillars, canonical
 *         root digests, vertical separation, honesty scope and auth requirements.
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
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  EMERGENT_HONESTY_SCOPE,
  EMERGENT_PILLAR_ORDER,
  EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA,
  EMERGENT_RECURSIVE_SELF_CONTRACT,
  EMERGENT_RECURSIVE_SELF_SCOPE_LIMITS,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_REPLAY_DETECTED,
  PILLAR_DRIFT_DETECTED,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  buildPortableModelProfile,
} from "./contract";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  EmergentRecursiveSelfError,
  EmergentRecursiveSelfService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": EMERGENT_RECURSIVE_SELF_CONTRACT,
    ...extra,
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(status: number, code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse({ ok: false, contract: EMERGENT_RECURSIVE_SELF_CONTRACT, error: { code, message, detail } }, status);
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

export interface EmergentRecursiveSelfRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const EMERGENT_RECURSIVE_SELF_MANIFEST = Object.freeze({
  contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
  certificateSchema: EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/emergent-recursive-self",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  honestyScope: EMERGENT_HONESTY_SCOPE,
  verticalSeparation: {
    frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
    m219ReferenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE",
    m219IsolatedVertical: CLINICAL_ORCHESTRA_VERTICAL,
    verticalsMixed: false,
    statement:
      "Compute/Silicon remains the sole front-page commercial first vertical; the M219 Evidence Pack is bound only as an isolated vertical contract reference.",
  },
  composedPillars: [
    {
      pillarId: EMERGENT_PILLAR_ORDER[0],
      composes: [DURABLE_FEEDBACK_DECISIONS_CONTRACT, VERIFIED_EXPERIENCE_REUSE_CONTRACT, HF_TOPOLOGICAL_ANCHOR_CONTRACT],
      datasetRepo: HF_DATASET_REPO,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      archiveReadOnly: true,
    },
    {
      pillarId: EMERGENT_PILLAR_ORDER[1],
      composes: [PORTABLE_GROK_HY4_ANT_CONTRACT],
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      defaultNamer: DEFAULT_PORTABLE_NAMER,
      portableFamily: PORTABLE_MODEL_FAMILY,
      providerVendorLockIn: buildPortableModelProfile().providerVendorLockIn,
    },
    {
      pillarId: EMERGENT_PILLAR_ORDER[2],
      composes: [COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT, CLINICAL_ORCHESTRA_CONTRACT],
      m219ReferenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE",
      m219IsolatedVertical: CLINICAL_ORCHESTRA_VERTICAL,
    },
    {
      pillarId: EMERGENT_PILLAR_ORDER[3],
      composes: [WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT],
      substrate: "CPU_LIVE",
      coreValueMetric: "Verified useful outcomes / Total compute cost",
    },
    {
      pillarId: EMERGENT_PILLAR_ORDER[4],
      composes: [PORTABLE_GROK_HY4_ANT_CONTRACT],
      actors: ["Control A", "Actor Network N", "Workbench B", "Memory Archive M", "Marketplace Registry K"],
      gateNonOverrideInvariant: true,
      gateNonOverrideStatement: ANT_GATE_NON_OVERRIDE_INVARIANT,
    },
  ],
  lineageIntegrityReference: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  canonicalDigests: {
    archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  },
  emergentWhole: {
    digest: "emergentWholeDigest",
    binds: ["5 pillar bindings", "wholeCoherenceSummary", "selected portable namer", "M202 SQL ledger epoch", "prior lineage digest"],
    signature: "HMAC-SHA256",
    verifier: "verifyEmergentRecursiveSelfCertificate",
  },
  failClosedDetections: [PILLAR_DRIFT_DETECTED, LINEAGE_REPLAY_DETECTED, "LEDGER_TAMPER_DETECTED", "PAYLOAD_OR_HMAC_TAMPER"],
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
    get: "public read-only emergent recursive self() manifest (zero secrets)",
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
  scopeLimits: EMERGENT_RECURSIVE_SELF_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class EmergentRecursiveSelfRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: EmergentRecursiveSelfService;
  private readonly signingSecret: string;

  constructor(config?: EmergentRecursiveSelfRuntimeConfig) {
    const secret =
      config && "signingSecret" in config ? config.signingSecret : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new EmergentRecursiveSelfService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...EMERGENT_RECURSIVE_SELF_MANIFEST }, 200);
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
        throw new EmergentRecursiveSelfError("INVALID_NAMER", "namer must be a string naming a portable model.", 400);
      }
      if (body.expectedPrevLineageDigest !== undefined && typeof body.expectedPrevLineageDigest !== "string") {
        throw new EmergentRecursiveSelfError("INVALID_REQUEST", "expectedPrevLineageDigest must be a string.", 400);
      }
      if (body.expectedRunSeq !== undefined && typeof body.expectedRunSeq !== "number") {
        throw new EmergentRecursiveSelfError("INVALID_REQUEST", "expectedRunSeq must be a number.", 400);
      }
      const result = await this.service.runEmergentRecursiveSelf({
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
          contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof EmergentRecursiveSelfError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error executing M225 emergent recursive self() run.");
    }
  }
}

let activeRuntime: EmergentRecursiveSelfRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultEmergentRecursiveSelfRuntime(): EmergentRecursiveSelfRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new EmergentRecursiveSelfRuntime();
  }
  return activeRuntime;
}

export function resetActiveEmergentRecursiveSelfRuntime(
  config?: EmergentRecursiveSelfRuntimeConfig
): EmergentRecursiveSelfRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new EmergentRecursiveSelfRuntime(config);
  return activeRuntime;
}

export function resetDefaultEmergentRecursiveSelfRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
