/**
 * M224 - Orchestra <-> Marketplace Signed Evidence-Pack & Governance Bridge HTTP Runtime
 * Contract: aethel.orchestra-marketplace-bridge/1
 *
 * Additive route: /api/v1/orchestrator/orchestra-marketplace-bridge
 *   GET   public read-only manifest describing the Orchestra <-> Marketplace
 *         Evidence-Pack bridge, horizontal Telemetry/Governance enforcement,
 *         strict vertical separation (COMPUTE_SILICON remains the front-page
 *         first vertical), the non-medical-advice / clinician-sign-off guard,
 *         honesty boundaries, and auth requirements.
 *   POST  fail-closed M184 bearer auth (503 AUTH_NOT_CONFIGURED, 401, 403
 *         cross-tenant), 400 VERTICAL_SEPARATION_VIOLATION, 400 INVALID_NAMER,
 *         400 PHI_GUARD_VIOLATION, 409 LEDGER_TAMPER_DETECTED, 200.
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
  BRIDGE_MARKETPLACE_VIEW_STATEMENT,
  BRIDGE_VERTICAL_SEPARATION,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_SAFETY_BOUNDARY,
  CLINICAL_SAFETY_DISCLAIMER,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA,
  ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA,
  ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
  ORCHESTRA_MARKETPLACE_BRIDGE_SCOPE_LIMITS,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  buildPortableModelProfile,
} from "./contract";
import {
  CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  OrchestraMarketplaceBridgeError,
  OrchestraMarketplaceBridgeService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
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
      contract: ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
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

export interface OrchestraMarketplaceBridgeRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

const PORTABLE_MODEL_PROFILE = buildPortableModelProfile();

export const ORCHESTRA_MARKETPLACE_BRIDGE_MANIFEST = Object.freeze({
  contract: ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
  certificateSchema: ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/orchestra-marketplace-bridge",
  methods: ["GET", "POST"],
  orchestraVertical: CLINICAL_ORCHESTRA_VERTICAL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  verticalsStrictlyIsolated: true,
  verticalSeparation: BRIDGE_VERTICAL_SEPARATION,
  bridge: {
    sourceOrchestra: {
      contract: CLINICAL_ORCHESTRA_CONTRACT,
      route: "/api/v1/orchestrator/clinical-orchestra",
      stageOrder: ORCHESTRA_STAGE_ORDER,
      sequence: "KNOW -> KNOW_HOW -> SHOW -> DO",
      evidencePackSchema: MARKETPLACE_EVIDENCE_PACK_SCHEMA,
    },
    registryIndexEntrySchema: MARKETPLACE_REGISTRY_INDEX_ENTRY_SCHEMA,
    registryListing: {
      displayOnly: true,
      peerVisible: true,
      marketplaceReady: true,
      zeroServerWritesOnMarketplaceView: true,
      surfaces: ["/loop", "/marketplace"],
    },
    bridgeRegistrySeal: "HMAC-SHA256",
    statement: BRIDGE_MARKETPLACE_VIEW_STATEMENT,
  },
  portableModelReference: {
    ...PORTABLE_MODEL_PROFILE,
    defaultNamer: DEFAULT_PORTABLE_NAMER,
    portableFamily: PORTABLE_MODEL_FAMILY,
    convention: PORTABLE_NAMER_CONVENTION,
  },
  topologicalAnchor: {
    hfAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetRepo: HF_DATASET_REPO,
    snapshotArchiveRootDigest: CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
    archiveReadOnly: true,
  },
  horizontalGovernance: {
    governanceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    governanceAuditPassed: true,
    zeroPhiStored: true,
    nonMedicalAdvice: true,
    humanClinicianSignOffRequired: true,
    autoClinicalOrderExecution: false,
    displayOnlyMarketplaceListing: true,
    zeroServerWritesOnMarketplaceView: true,
  },
  durability: {
    ledgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    survivesColdRestart: "Instance A -> SQL -> Instance B",
    tamperResponse: "409 LEDGER_TAMPER_DETECTED",
  },
  safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
  nonMedicalAdvice: true,
  humanClinicianSignOffRequired: true,
  disclaimer: CLINICAL_SAFETY_DISCLAIMER,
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
    get: "public read-only orchestra marketplace bridge manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset; 401 invalid; 403 cross-tenant",
    errorCodes: [
      "AUTH_NOT_CONFIGURED",
      "VERTICAL_SEPARATION_VIOLATION",
      "INVALID_NAMER",
      "PHI_GUARD_VIOLATION",
      "LEDGER_TAMPER_DETECTED",
    ],
  },
  commercialSafetyPolicy: {
    billingMutationExecuted: false,
    outboundExecuted: false,
    humanApprovalExecuted: false,
    huggingFaceWritesExecuted: false,
    marketplaceWritesExecuted: false,
    clinicalOrderExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: ORCHESTRA_MARKETPLACE_BRIDGE_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class OrchestraMarketplaceBridgeRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: OrchestraMarketplaceBridgeService;
  private readonly signingSecret: string;

  constructor(config?: OrchestraMarketplaceBridgeRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new OrchestraMarketplaceBridgeService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...ORCHESTRA_MARKETPLACE_BRIDGE_MANIFEST }, 200);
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

    try {
      const result = await this.service.runOrchestraMarketplaceBridge({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        namer: body.namer === undefined ? undefined : typeof body.namer === "string" ? body.namer : JSON.stringify(body.namer),
        caseSafety: body.caseSafety,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof OrchestraMarketplaceBridgeError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error executing M224 orchestra marketplace bridge run.");
    }
  }
}

let activeRuntime: OrchestraMarketplaceBridgeRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultOrchestraMarketplaceBridgeRuntime(): OrchestraMarketplaceBridgeRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new OrchestraMarketplaceBridgeRuntime();
  }
  return activeRuntime;
}

export function resetActiveOrchestraMarketplaceBridgeRuntime(
  config?: OrchestraMarketplaceBridgeRuntimeConfig
): OrchestraMarketplaceBridgeRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new OrchestraMarketplaceBridgeRuntime(config);
  return activeRuntime;
}

export function resetDefaultOrchestraMarketplaceBridgeRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
