/**
 * M222 - Cross-Surface Topological Lineage Integrity HTTP Runtime
 * Contract: aethel.topological-lineage-integrity/1
 *
 * Additive route: /api/v1/orchestrator/topological-lineage-integrity
 *   GET   public read-only manifest exposing the 4 bound anchors, canonical root
 *         digests, vertical separation guarantees, honesty boundaries and auth.
 *   POST  fail-closed M184 bearer auth (503 AUTH_NOT_CONFIGURED, 401, 403
 *         cross-tenant), 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON,
 *         409 ANCHOR_DRIFT_DETECTED, 409 LINEAGE_REPLAY_DETECTED,
 *         409 LEDGER_TAMPER_DETECTED, 200.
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
  ANCHOR_DRIFT_DETECTED,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_REPLAY_DETECTED,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  TOPOLOGICAL_ANCHOR_ORDER,
  TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  TOPOLOGICAL_LINEAGE_SCOPE_LIMITS,
  buildPortableModelProfile,
  type AnchorExpectations,
} from "./contract";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  TopologicalLineageIntegrityError,
  TopologicalLineageIntegrityService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
    ...extra,
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(status: number, code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse({ ok: false, contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT, error: { code, message, detail } }, status);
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

export interface TopologicalLineageRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

export const TOPOLOGICAL_LINEAGE_MANIFEST = Object.freeze({
  contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  certificateSchema: TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/topological-lineage-integrity",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  verticalSeparation: {
    frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
    m219ReferenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE",
    m219IsolatedVertical: CLINICAL_ORCHESTRA_VERTICAL,
    verticalsMixed: false,
    statement:
      "Compute/Silicon remains the sole front-page commercial first vertical; the M219 Clinical Error Reduction orchestra is bound only as an isolated vertical contract reference.",
  },
  boundAnchors: [
    {
      anchorId: TOPOLOGICAL_ANCHOR_ORDER[0],
      contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      datasetRepo: HF_DATASET_REPO,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      archiveReadOnly: true,
      huggingFaceWritesExecuted: false,
    },
    {
      anchorId: TOPOLOGICAL_ANCHOR_ORDER[1],
      contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
      substrate: "CPU_LIVE",
      verifies: ["M172 bit-exact parity", "6-component full cost", "fail-closed net-regret protection"],
    },
    {
      anchorId: TOPOLOGICAL_ANCHOR_ORDER[2],
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      defaultNamer: buildPortableModelProfile().defaultNamer,
      gateNonOverrideInvariant: true,
    },
    {
      anchorId: TOPOLOGICAL_ANCHOR_ORDER[3],
      contract: CLINICAL_ORCHESTRA_CONTRACT,
      isolatedVertical: CLINICAL_ORCHESTRA_VERTICAL,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      nonMedicalAdvice: true,
    },
  ],
  canonicalDigests: {
    archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  },
  crossSurfaceLineage: {
    digest: "crossSurfaceLineageDigest",
    binds: ["4 anchor bindings", "M202 SQL ledger epoch", "M202 previous decision head digest", "prior lineage digest"],
    signature: "HMAC-SHA256",
    verifier: "verifyTopologicalIntegrityCertificate",
  },
  failClosedDetections: [ANCHOR_DRIFT_DETECTED, LINEAGE_REPLAY_DETECTED, "LEDGER_TAMPER_DETECTED", "PAYLOAD_OR_HMAC_TAMPER"],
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
    get: "public read-only topological lineage integrity manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset; 401 invalid; 403 cross-tenant",
    errorCodes: [
      "AUTH_NOT_CONFIGURED",
      "VERTICAL_SEPARATION_VIOLATION",
      "INVALID_CYCLE_COUNT",
      ANCHOR_DRIFT_DETECTED,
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
  scopeLimits: TOPOLOGICAL_LINEAGE_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

function parseExpectations(raw: unknown): AnchorExpectations | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new TopologicalLineageIntegrityError("INVALID_REQUEST", "expectedAnchors must be an object.", 400);
  }
  const obj = raw as Record<string, unknown>;
  const out: { archiveRootDigest?: string; portableModelRefDigest?: string; recursiveSelfRootDigest?: string } = {};
  for (const key of ["archiveRootDigest", "portableModelRefDigest", "recursiveSelfRootDigest"] as const) {
    const v = obj[key];
    if (v === undefined) continue;
    if (typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)) {
      throw new TopologicalLineageIntegrityError("INVALID_REQUEST", "expectedAnchors." + key + " must be a lowercase hex sha256 digest.", 400);
    }
    out[key] = v;
  }
  return out;
}

export class TopologicalLineageIntegrityRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: TopologicalLineageIntegrityService;
  private readonly signingSecret: string;

  constructor(config?: TopologicalLineageRuntimeConfig) {
    const secret =
      config && "signingSecret" in config ? config.signingSecret : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new TopologicalLineageIntegrityService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...TOPOLOGICAL_LINEAGE_MANIFEST }, 200);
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
      const expectedAnchors = parseExpectations(body.expectedAnchors);
      if (body.expectedPrevLineageDigest !== undefined && typeof body.expectedPrevLineageDigest !== "string") {
        throw new TopologicalLineageIntegrityError("INVALID_REQUEST", "expectedPrevLineageDigest must be a string.", 400);
      }
      if (body.expectedRunSeq !== undefined && typeof body.expectedRunSeq !== "number") {
        throw new TopologicalLineageIntegrityError("INVALID_REQUEST", "expectedRunSeq must be a number.", 400);
      }
      const result = await this.service.runTopologicalLineageIntegrity({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        cycles: typeof body.cycles === "number" ? body.cycles : undefined,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        expectedAnchors,
        expectedPrevLineageDigest:
          typeof body.expectedPrevLineageDigest === "string" ? body.expectedPrevLineageDigest : undefined,
        expectedRunSeq: typeof body.expectedRunSeq === "number" ? body.expectedRunSeq : undefined,
        signingSecret: this.signingSecret,
      });
      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof TopologicalLineageIntegrityError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error executing M222 topological lineage integrity run.");
    }
  }
}

let activeRuntime: TopologicalLineageIntegrityRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultTopologicalLineageIntegrityRuntime(): TopologicalLineageIntegrityRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new TopologicalLineageIntegrityRuntime();
  }
  return activeRuntime;
}

export function resetActiveTopologicalLineageIntegrityRuntime(
  config?: TopologicalLineageRuntimeConfig
): TopologicalLineageIntegrityRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new TopologicalLineageIntegrityRuntime(config);
  return activeRuntime;
}

export function resetDefaultTopologicalLineageIntegrityRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
