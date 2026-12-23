/**
 * M223 - Portable Grok/Hy4 Drop-In Namer Parity & Fail-Closed Calibration Harness HTTP Runtime
 * Contract: aethel.portable-model-parity/1
 *
 * Additive route: /api/v1/orchestrator/portable-model-parity
 *   GET   public read-only manifest describing the 3 drop-in namers, canonical
 *         portableModelRefDigest, M172 gate-non-override parity invariant,
 *         commercial first-vertical scope (COMPUTE_SILICON), honesty boundaries
 *         and auth requirements.
 *   POST  authenticated fail-closed Compute/Silicon paired namer parity run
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
  DEFAULT_MAX_CALIBRATION_SPREAD,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_PORTABLE_NAMER,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PARITY_DEFAULT_NAMERS,
  PARITY_GATE_NON_OVERRIDE_INVARIANT,
  PARITY_SCOPE_TAG,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA,
  PORTABLE_MODEL_PARITY_CONTRACT,
  PORTABLE_MODEL_PARITY_MATRIX_SCHEMA,
  PORTABLE_MODEL_PARITY_SCOPE_LIMITS,
  PORTABLE_NAMER_CONVENTION,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  buildPortableModelProfile,
} from "./contract";
import { PortableModelParityError, PortableModelParityService } from "./service";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": PORTABLE_MODEL_PARITY_CONTRACT,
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
      contract: PORTABLE_MODEL_PARITY_CONTRACT,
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

export interface PortableModelParityRuntimeConfig {
  readonly signingSecret: string | null;
  readonly durableStore?: DurableFeedbackDecisionStore;
  readonly instanceId?: string;
  readonly fetchImpl?: HfReadOnlyFetch;
}

const PORTABLE_MODEL_PROFILE = buildPortableModelProfile();

export const PORTABLE_MODEL_PARITY_MANIFEST = Object.freeze({
  contract: PORTABLE_MODEL_PARITY_CONTRACT,
  certificateSchema: PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA,
  matrixSchema: PORTABLE_MODEL_PARITY_MATRIX_SCHEMA,
  route: "/api/v1/orchestrator/portable-model-parity",
  methods: ["GET", "POST"],
  verticalId: FRONT_DOOR_VERTICAL,
  frontPageCommercialVertical: "COMPUTE_SILICON",
  coreValueMetric: CORE_VALUE_METRIC,
  commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
  dropInNamers: {
    namers: PARITY_DEFAULT_NAMERS,
    defaultNamer: DEFAULT_PORTABLE_NAMER,
    convention: PORTABLE_NAMER_CONVENTION,
    portableModelRefDigest: PORTABLE_MODEL_PROFILE.portableModelRefDigest,
    providerVendorLockIn: false,
    namerRole: "NAMES_Y_INSIDE_CONTROL_A_ONLY",
    verificationGateDependsOnNamer: false,
    pairedExecution: "One M218 portable Grok/Hy4 ANT run on CPU_LIVE per drop-in namer",
    upstreamContract: PORTABLE_GROK_HY4_ANT_CONTRACT,
    recursiveSelfContract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  },
  parityInvariants: {
    identicalPortableModelRefDigest: true,
    m172BitExactParityRequiredPassRate: 1,
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: PARITY_GATE_NON_OVERRIDE_INVARIANT,
    scopeTag: PARITY_SCOPE_TAG,
  },
  calibrationHarness: {
    defaultMaxCalibrationSpread: DEFAULT_MAX_CALIBRATION_SPREAD,
    requestFields: ["maxCalibrationSpread", "simulatedCalibrationSpread", "expectedPortableModelRefDigest"],
    failClosed: true,
    rejectionStatus: 409,
    rejectionCode: "CALIBRATION_DRIFT_REJECTED",
  },
  lineage: {
    durableLedgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    coldRestartContinuity: "Instance A -> M202 SQL -> Instance B",
  },
  cpuLive: {
    substrate: "CPU_LIVE",
    supportedFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES,
    defaultPortfolio: DEFAULT_MULTI_FAMILY_PORTFOLIO,
    defaultTrialsPerFamily: DEFAULT_TRIALS_PER_FAMILY,
  },
  supportedLicenses: VALID_DESIGN_LICENSES,
  defaultLicense: DEFAULT_DESIGN_LICENSE,
  minCycles: MIN_RECURSIVE_CYCLES,
  maxCycles: MAX_RECURSIVE_CYCLES,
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
    get: "public read-only portable model parity manifest (zero secrets)",
    post: "fail-closed HMAC-SHA256 bearer token (AETHEL_AGENT_TOKEN_SECRET); 503 AUTH_NOT_CONFIGURED when unset",
  },
  errorCodes: {
    400: ["VERTICAL_SEPARATION_VIOLATION", "INVALID_NAMER", "INVALID_REQUEST", "INVALID_LICENSE_ID", "INVALID_CYCLE_COUNT", "INVALID_CALIBRATION_THRESHOLD"],
    401: ["UNAUTHORIZED"],
    403: ["FORBIDDEN cross-tenant"],
    409: ["CALIBRATION_DRIFT_REJECTED", "LEDGER_TAMPER_DETECTED", "PARITY_NOT_VERIFIED"],
    503: ["AUTH_NOT_CONFIGURED"],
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
  scopeLimits: PORTABLE_MODEL_PARITY_SCOPE_LIMITS,
});

function createDefaultDurableStore(): DurableFeedbackDecisionStore {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    return new DurableFeedbackDecisionStore(new NeonPostgresExecutor(dbUrl));
  }
  return new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
}

export class PortableModelParityRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: PortableModelParityService;
  private readonly signingSecret: string;

  constructor(config?: PortableModelParityRuntimeConfig) {
    const secret =
      config && "signingSecret" in config
        ? config.signingSecret
        : (process.env.AETHEL_AGENT_TOKEN_SECRET ?? null);
    this.identity = new AgentIdentityRegistry({ signingSecret: secret });
    const store = config?.durableStore ?? createDefaultDurableStore();
    this.service = new PortableModelParityService(store, config?.instanceId, config?.fetchImpl);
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
    return jsonResponse({ ok: true, ...PORTABLE_MODEL_PARITY_MANIFEST }, 200);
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

    if (body.namers !== undefined && !Array.isArray(body.namers)) {
      return errorResponse(400, "INVALID_NAMER", "namers must be an array of portable model namers.", {
        allowedNamers: PARITY_DEFAULT_NAMERS,
      });
    }

    const workloadFamilies = Array.isArray(body.workloadFamilies)
      ? body.workloadFamilies.filter((x): x is CpuFamilyId => typeof x === "string")
      : undefined;

    try {
      const result = await this.service.runPortableModelParity({
        tenantId: targetTenant,
        vertical: typeof body.vertical === "string" ? body.vertical : undefined,
        verticalId: typeof body.verticalId === "string" ? body.verticalId : undefined,
        instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
        namers: Array.isArray(body.namers) ? (body.namers as readonly unknown[]) : undefined,
        workloadFamilies,
        trialsPerFamily: typeof body.trialsPerFamily === "number" ? body.trialsPerFamily : undefined,
        repeatsOverride: typeof body.repeatsOverride === "number" ? body.repeatsOverride : undefined,
        seedBase: typeof body.seedBase === "number" ? body.seedBase : undefined,
        cycles: typeof body.cycles === "number" ? body.cycles : undefined,
        licenseId: typeof body.licenseId === "string" ? body.licenseId : undefined,
        resolutionMode: typeof body.resolutionMode === "string" ? body.resolutionMode : undefined,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex === true,
        maxCalibrationSpread:
          typeof body.maxCalibrationSpread === "number" ? body.maxCalibrationSpread : undefined,
        simulatedCalibrationSpread:
          typeof body.simulatedCalibrationSpread === "number" ? body.simulatedCalibrationSpread : undefined,
        expectedPortableModelRefDigest:
          typeof body.expectedPortableModelRefDigest === "string"
            ? body.expectedPortableModelRefDigest
            : undefined,
        signingSecret: this.signingSecret,
      });

      const verification = this.service.verifyCertificate(result.certificate, this.signingSecret);
      return jsonResponse(
        {
          ok: true,
          contract: PORTABLE_MODEL_PARITY_CONTRACT,
          certificate: result.certificate,
          verification,
          markdown: result.markdown,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof PortableModelParityError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof DurableFeedbackDecisionError) {
        return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
      }
      if (err instanceof Error && "httpStatus" in err && "code" in err) {
        const e = err as Error & { httpStatus: unknown; code: unknown; detail?: unknown };
        if (typeof e.httpStatus === "number" && typeof e.code === "string") {
          const detail =
            typeof e.detail === "object" && e.detail !== null ? (e.detail as Record<string, unknown>) : {};
          return errorResponse(e.httpStatus, e.code, e.message, { ...detail });
        }
      }
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Unexpected error executing M223 portable model parity run."
      );
    }
  }
}

let activeRuntime: PortableModelParityRuntime | null = null;
let activeEnvSecret: string | undefined;

export function getDefaultPortableModelParityRuntime(): PortableModelParityRuntime {
  const currentSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  if (!activeRuntime || activeEnvSecret !== currentSecret) {
    activeEnvSecret = currentSecret;
    activeRuntime = new PortableModelParityRuntime();
  }
  return activeRuntime;
}

export function resetActivePortableModelParityRuntime(
  config?: PortableModelParityRuntimeConfig
): PortableModelParityRuntime {
  activeEnvSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
  activeRuntime = new PortableModelParityRuntime(config);
  return activeRuntime;
}

export function resetDefaultPortableModelParityRuntime(): void {
  activeRuntime = null;
  activeEnvSecret = undefined;
}
