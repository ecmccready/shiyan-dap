/**
 * M195 Commercial Proof & Acceptance Dossier HTTP runtime & handlers
 * (aethel.commercial-proof-dossier/1).
 *
 * Additive route /api/v1/orchestrator/dossier/export:
 *   GET   dossier contract schema, export formats and honest boundaries
 *   POST  generate, seal and self-verify a signed Compute Optimization dossier
 *         (body: { tenantId?, format?: "json" | "markdown", includeVirtualSiliconAnnex?: boolean })
 *
 * Reuses M184's fail-closed HMAC-SHA256 bearer identity, RBAC and tenant isolation.
 * Read-only with respect to external systems: no outbound communication, no billing.
 */
import { NextResponse } from "next/server";
import {
  AgentIdentityRegistry,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
} from "../agent-orchestrator-api";
import {
  BOUNDARY_STRIP,
  COMMERCIAL_PROOF_DOSSIER_CONTRACT,
  CORE_VALUE_METRIC,
  DOSSIER_HONEST_SCOPE_LIMITS,
  HONEST_BOUNDARIES,
  type CommercialProofDossier,
} from "./contract";
import { CommercialProofDossierService, DossierError } from "./generator";

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { "Cache-Control": "no-store", "X-Aethel-Contract": COMMERCIAL_PROOF_DOSSIER_CONTRACT, ...extra };
}

function jsonResponse(body: Record<string, unknown>, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(extra) });
}

function errorResponse(status: number, code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse({ ok: false, contract: COMMERCIAL_PROOF_DOSSIER_CONTRACT, error: { code, message, detail } }, status);
}

function handleError(err: unknown): NextResponse {
  if (err instanceof DossierError) return errorResponse(err.httpStatus, err.code, err.message);
  return errorResponse(503, "DOSSIER_GENERATION_ERROR", err instanceof Error ? err.message : "Unexpected dossier error");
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

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export interface DossierRuntimeConfig {
  readonly signingSecret: string | null;
}

export const DOSSIER_CONTRACT_DESCRIPTION = Object.freeze({
  contract: COMMERCIAL_PROOF_DOSSIER_CONTRACT,
  route: "/api/v1/orchestrator/dossier/export",
  methods: ["GET", "POST"],
  vertical: "COMPUTE_SILICON",
  coreValueMetric: CORE_VALUE_METRIC,
  liveSubsystems: {
    M188: "aethel.inter-workbench-coordination/1",
    M189: "aethel.external-workbench-onboarding/1",
    M190: "aethel.acquisition-intelligence/1",
    M191: "aethel.commercial-progression/1",
  },
  requestBody: {
    tenantId: "optional; defaults to the authenticated tenant; a different tenant is rejected with 403",
    format: ["json", "markdown"],
    includeVirtualSiliconAnnex: "optional boolean (default true); false yields a CPU_LIVE-only dossier",
  },
  integrity: {
    dossierSha256: "canonical SHA-256 over the dossier payload",
    signature: "HMAC-SHA256 over dossierSha256 keyed by the platform signing secret",
    tamperCodes: ["DOSSIER_TAMPER_DETECTED", "INVALID_DOSSIER_SIGNATURE"],
  },
  externalInteractionPolicy: {
    outboundMessagesSent: 0,
    billingWrites: 0,
    stripeCalls: 0,
    commitmentsExecuted: false,
  },
  honestBoundaries: HONEST_BOUNDARIES,
  boundaryStrip: BOUNDARY_STRIP,
  honestScopeLimits: DOSSIER_HONEST_SCOPE_LIMITS,
});

export class CommercialProofDossierRuntime {
  readonly identity: AgentIdentityRegistry;
  readonly service: CommercialProofDossierService;
  readonly signingSecret: string | null;

  constructor(config: DossierRuntimeConfig) {
    this.signingSecret = config.signingSecret;
    this.identity = new AgentIdentityRegistry({ signingSecret: config.signingSecret });
    this.service = new CommercialProofDossierService();
  }

  private authenticate(request: Request): { ok: true; principal: AgentPrincipal } | { ok: false; response: NextResponse } {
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

  async handleExportGet(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const url = new URL(request.url);
    const targetTenant = url.searchParams.get("tenantId")?.trim() || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:read", undefined, targetTenant);
    if (denied) return denied;
    return jsonResponse({ ok: true, tenantId: targetTenant, ...DOSSIER_CONTRACT_DESCRIPTION }, 200);
  }

  async handleExportPost(request: Request): Promise<NextResponse> {
    const auth = this.authenticate(request);
    if (!auth.ok) return auth.response;
    const body = (await readJsonObject(request)) ?? {};
    const targetTenant = str(body.tenantId) || auth.principal.tenantId;
    const denied = this.authorize(auth.principal, "orchestrator:evidence", undefined, targetTenant);
    if (denied) return denied;
    const format = body.format === undefined ? "json" : str(body.format);
    if (format !== "json" && format !== "markdown") {
      return errorResponse(422, "INVALID_REQUEST", "format must be json or markdown.");
    }
    if (body.includeVirtualSiliconAnnex !== undefined && typeof body.includeVirtualSiliconAnnex !== "boolean") {
      return errorResponse(422, "INVALID_REQUEST", "includeVirtualSiliconAnnex must be a boolean.");
    }
    try {
      const generated = await this.service.generateDossier({
        tenantId: targetTenant,
        signingSecret: this.signingSecret,
        includeVirtualSiliconAnnex: body.includeVirtualSiliconAnnex !== false,
        workloadKind: body.workloadKind,
      });
      const verification = this.service.verifyDossier(generated.dossier, this.signingSecret);
      if (!verification.valid) {
        return errorResponse(500, verification.code, "Generated dossier failed self-verification.");
      }
      const dossier: CommercialProofDossier = generated.dossier;
      const common = {
        ok: true,
        contract: COMMERCIAL_PROOF_DOSSIER_CONTRACT,
        tenantId: targetTenant,
        format,
        verification,
        dossierSha256: dossier.dossierSha256,
        signature: dossier.signature,
      };
      if (format === "markdown") {
        return new NextResponse(generated.markdown, {
          status: 200,
          headers: baseHeaders({
            "Content-Type": "text/markdown; charset=utf-8",
            "X-Aethel-Dossier-Sha256": dossier.dossierSha256,
            "X-Aethel-Dossier-Signature": dossier.signature,
          }),
        });
      }
      return jsonResponse({ ...common, dossier, markdown: generated.markdown }, 200);
    } catch (err) {
      return handleError(err);
    }
  }
}

export function createCommercialProofDossierRuntime(config: DossierRuntimeConfig): CommercialProofDossierRuntime {
  return new CommercialProofDossierRuntime(config);
}

let activeRuntime: CommercialProofDossierRuntime | null = null;

export function getActiveCommercialProofDossierRuntime(): CommercialProofDossierRuntime {
  if (activeRuntime) return activeRuntime;
  activeRuntime = new CommercialProofDossierRuntime({
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return activeRuntime;
}

export function setActiveCommercialProofDossierRuntime(runtime: CommercialProofDossierRuntime | null): void {
  activeRuntime = runtime;
}
