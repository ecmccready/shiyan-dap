/**
 * M219 - Grok-Bot Orchestra for Global Clinical Error Reduction HTTP Runtime
 * Contract: aethel.clinical-orchestra/1
 *
 * Additive route: /api/v1/orchestrator/clinical-orchestra
 *   GET   public read-only manifest describing the 4-stage Know -> Know How ->
 *         Show -> Do Grok-bot orchestra, portable Grok/Hy4 default reference,
 *         marketplace Evidence Pack schema, strict vertical separation
 *         (COMPUTE_SILICON stays the front-page first vertical), the
 *         non-medical-advice boundary, and auth requirements.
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
  CLINICAL_DEPLOYMENT_STATUS,
  CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_SCOPE_LIMITS,
  CLINICAL_ORCHESTRA_VERTICAL,
  CLINICAL_ORCHESTRA_VERTICAL_LABEL,
  CLINICAL_SAFETY_BOUNDARY,
  CLINICAL_SAFETY_DISCLAIMER,
  DEFAULT_CASE_SAFETY_INPUT,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MARKETPLACE_EVIDENCE_PACK_SCHEMA,
  ORCHESTRA_BOT_BY_STAGE,
  ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  buildPortableModelProfile,
} from "./contract";
import {
  CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  ClinicalOrchestraError,
  ClinicalOrchestraService,
} from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": CLINICAL_ORCHESTRA_CONTRACT,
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
      contract: CLINICAL_ORCHESTRA_CONTRACT,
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

export interface ClinicalOrchestraRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
}

const PORTABLE_MODEL_PROFILE = buildPortableModelProfile();

export const CLINICAL_ORCHESTRA_MANIFEST = Object.freeze({
  contract: CLINICAL_ORCHESTRA_CONTRACT,
  certificateSchema: CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA,
  route: "/api/v1/orchestrator/clinical-orchestra",
  methods: ["GET", "POST"],
  vertical: CLINICAL_ORCHESTRA_VERTICAL,
  verticalLabel: CLINICAL_ORCHESTRA_VERTICAL_LABEL,
  frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
  verticalSeparation: {
    isolatedVertical: true,
    touchesFrontPage: false,
    frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
    statement:
      "Compute/Silicon remains the sole front-page commercial first vertical; the Clinical Error Reduction orchestra lives in its own isolated vertical.",
  },
  orchestra: {
    stageOrder: ORCHESTRA_STAGE_ORDER,
    stages: [
      {
        stageId: "KNOW",
        botId: ORCHESTRA_BOT_BY_STAGE.KNOW,
        emits: "knowDigest",
        description:
          "Ingests structured case-safety criteria, clinical-error taxonomy and verified reference guidelines; emits uncertainty flags.",
      },
      {
        stageId: "KNOW_HOW",
        botId: ORCHESTRA_BOT_BY_STAGE.KNOW_HOW,
        emits: "knowHowDigest",
        description:
          "Maps differential verification protocols, escalation checklists and counterfactual safety checks.",
      },
      {
        stageId: "SHOW",
        botId: ORCHESTRA_BOT_BY_STAGE.SHOW,
        emits: "showDigest",
        description:
          "Constructs a reproducible, peer-reviewable evidence trace, audit provenance and the M213 shiyan-dap/founder-z topological anchor reference.",
      },
      {
        stageId: "DO",
        botId: ORCHESTRA_BOT_BY_STAGE.DO,
        emits: "doDigest",
        description:
          "Prepares a fail-closed clinician-gated action checklist and a marketplace-ready signed Evidence Pack; never auto-executes clinical orders.",
      },
    ],
    sequence: "KNOW -> KNOW_HOW -> SHOW -> DO",
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: ORCHESTRA_GATE_NON_OVERRIDE_INVARIANT,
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
  marketplaceEvidencePack: {
    schema: MARKETPLACE_EVIDENCE_PACK_SCHEMA,
    signature: "HMAC-SHA256",
    marketplaceReady: true,
    displayOnly: true,
    peerVisible: true,
    handoffSurfaces: ["/loop", "/marketplace"],
  },
  horizontalGovernance: {
    governanceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    fields: [
      "governanceEventId",
      "policyCheckPassed",
      "tenantId",
      "failClosedGateEnforced",
      "zeroPhiStored",
    ],
  },
  endogenousActorNetwork: {
    actors: [
      "know_sentinel",
      "know_how_protocol",
      "show_evidence",
      "do_action_gate",
      "WORKBENCH_B",
      "MARKETPLACE_REGISTRY_K",
    ],
    gateNonOverrideInvariant: true,
  },
  durability: {
    ledgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    survivesColdRestart: "Instance A -> SQL -> Instance B",
    tamperResponse: "409 LEDGER_TAMPER_DETECTED",
  },
  defaultCaseSafetyInput: DEFAULT_CASE_SAFETY_INPUT,
  safetyBoundary: CLINICAL_SAFETY_BOUNDARY,
  nonMedicalAdvice: true,
  clinicalDeploymentStatus: CLINICAL_DEPLOYMENT_STATUS,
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
    get: "public read-only clinical orchestra manifest (zero secrets)",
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
    clinicalOrderExecuted: false,
    acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  },
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  scopeLimits: CLINICAL_ORCHESTRA_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class ClinicalOrchestraRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: ClinicalOrchestraService;
  private readonly signingSecret: string;

  constructor(config?: ClinicalOrchestraRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new ClinicalOrchestraService(store, config?.instanceId);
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
    return jsonResponse({ ok: true, ...CLINICAL_ORCHESTRA_MANIFEST }, 200);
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
      const result = await this.service.runClinicalOrchestra({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        namer: typeof body.namer === "string" ? body.namer : body.namer === undefined ? undefined : String(body.namer),
        caseSafety: body.caseSafety,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: CLINICAL_ORCHESTRA_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof ClinicalOrchestraError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      return errorResponse(500, "INTERNAL_ERROR", "Unexpected error executing M219 clinical orchestra run.");
    }
  }
}

let activeRuntime: ClinicalOrchestraRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultClinicalOrchestraRuntime(): ClinicalOrchestraRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new ClinicalOrchestraRuntime();
  }
  return activeRuntime;
}

export function resetActiveClinicalOrchestraRuntime(
  config?: ClinicalOrchestraRuntimeConfig
): ClinicalOrchestraRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new ClinicalOrchestraRuntime(config);
  return activeRuntime;
}

export function resetDefaultClinicalOrchestraRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
