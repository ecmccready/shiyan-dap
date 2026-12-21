/**
 * M184 - Scoped Agent Identity, HMAC-SHA256 Token Signing & Permission Registry.
 *
 * Fail-closed design:
 *   - Missing signing secret -> rejects all bearer tokens with AUTH_NOT_CONFIGURED.
 *   - Missing, malformed, tampered, expired, or revoked token -> 401 with zero CPU execution.
 *   - Missing scope, wrong role, cross-tenant request, disallowed family/Workbench,
 *     or cost cap exceeded -> 403 with zero CPU execution.
 */
import crypto from "node:crypto";
import {
  AGENT_TOKEN_PREFIX,
  ALL_AGENT_SCOPES,
  DEFAULT_ROLE_SCOPES,
  VALID_CPU_FAMILIES,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
  type AuthErrorCode,
  type CpuFamilyId,
  type IssueAgentTokenInput,
  type IssuedAgentToken,
  type PermissionErrorCode,
} from "./contract";

interface SignedTokenPayload {
  readonly v: 1;
  readonly tid: string;
  readonly aid: string;
  readonly ten: string;
  readonly role: AgentRole;
  readonly scp: readonly AgentScope[];
  readonly fam: readonly CpuFamilyId[] | null;
  readonly wb: readonly string[] | null;
  readonly maxMs: number | null;
  readonly iat: number;
  readonly exp: number;
}

export type VerifyTokenResult =
  | { readonly ok: true; readonly principal: AgentPrincipal }
  | {
      readonly ok: false;
      readonly httpStatus: 401 | 503;
      readonly code: AuthErrorCode;
      readonly message: string;
      readonly tokenId: string | null;
      readonly agentId: string | null;
      readonly tenantId: string | null;
    };

export interface AuthorizationCheck {
  readonly requiredScope: AgentScope;
  readonly requiredRoles?: readonly AgentRole[];
  readonly targetTenantId?: string;
  readonly targetFamilyId?: CpuFamilyId;
  readonly targetWorkbenchId?: string;
  readonly requestedMaxCostMs?: number;
}

export type AuthorizationResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly httpStatus: 403;
      readonly code: PermissionErrorCode;
      readonly message: string;
    };

export type RevokeTokenResult =
  | {
      readonly ok: true;
      readonly tokenId: string;
      readonly revokedAtIso: string;
      readonly alreadyRevoked: boolean;
    }
  | {
      readonly ok: false;
      readonly httpStatus: 400 | 403;
      readonly code: PermissionErrorCode | "BAD_REQUEST";
      readonly message: string;
    };

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function fromBase64Url(input: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  try {
    return Buffer.from(input, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

function isValidRole(value: unknown): value is AgentRole {
  return (
    value === "ADMIN" ||
    value === "OPERATOR" ||
    value === "EXECUTOR" ||
    value === "AUDITOR" ||
    value === "RECOVERY_OPERATOR"
  );
}

function isValidScope(value: unknown): value is AgentScope {
  return typeof value === "string" && (ALL_AGENT_SCOPES as readonly string[]).includes(value);
}

function isValidFamily(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (VALID_CPU_FAMILIES as readonly string[]).includes(value);
}

function computeHmacSignature(secret: string, payloadB64: string): Buffer {
  return crypto
    .createHmac("sha256", secret)
    .update(AGENT_TOKEN_PREFIX + "." + payloadB64)
    .digest();
}

export interface AgentIdentityRegistryConfig {
  readonly signingSecret: string | null;
  readonly initialRevokedTokenIds?: readonly string[];
  readonly onRevoke?: (
    tokenId: string,
    revokedAtIso: string,
    revokedByAgentId: string,
    reason: string
  ) => void;
  readonly now?: () => number;
}

export class AgentIdentityRegistry {
  private readonly signingSecret: string | null;
  private readonly revokedTokenIds: Set<string>;
  private readonly issuedPrincipals = new Map<string, AgentPrincipal>();
  private readonly onRevoke?: (
    tokenId: string,
    revokedAtIso: string,
    revokedByAgentId: string,
    reason: string
  ) => void;
  private readonly now: () => number;

  constructor(config: AgentIdentityRegistryConfig) {
    this.signingSecret =
      config.signingSecret && config.signingSecret.trim().length >= 16
        ? config.signingSecret
        : null;
    this.revokedTokenIds = new Set(config.initialRevokedTokenIds ?? []);
    this.onRevoke = config.onRevoke;
    this.now = config.now ?? (() => Date.now());
  }

  isConfigured(): boolean {
    return this.signingSecret !== null;
  }

  issueToken(input: IssueAgentTokenInput): IssuedAgentToken {
    if (!this.signingSecret) {
      throw new Error("Cannot issue agent token: signing secret is not configured");
    }
    if (!input.agentId.trim() || !input.tenantId.trim()) {
      throw new Error("agentId and tenantId must be non-empty");
    }
    const tokenId =
      input.tokenId && input.tokenId.trim().length > 0
        ? input.tokenId.trim()
        : "tok_" + crypto.randomBytes(12).toString("hex");
    const ttlSeconds = input.ttlSeconds ?? 3600;
    const nowMs = this.now();
    const iatSec = Math.floor(nowMs / 1000);
    const expSec = iatSec + Math.floor(ttlSeconds);
    const scopes = Object.freeze(
      input.scopes ? [...input.scopes] : [...DEFAULT_ROLE_SCOPES[input.role]]
    );
    const allowedFamilies =
      input.allowedFamilies === undefined || input.allowedFamilies === null
        ? null
        : Object.freeze([...input.allowedFamilies]);
    const allowedWorkbenches =
      input.allowedWorkbenches === undefined || input.allowedWorkbenches === null
        ? null
        : Object.freeze([...input.allowedWorkbenches]);
    const maxCostMsPerIntent =
      input.maxCostMsPerIntent === undefined ? null : input.maxCostMsPerIntent;

    const payload: SignedTokenPayload = {
      v: 1,
      tid: tokenId,
      aid: input.agentId.trim(),
      ten: input.tenantId.trim(),
      role: input.role,
      scp: scopes,
      fam: allowedFamilies,
      wb: allowedWorkbenches,
      maxMs: maxCostMsPerIntent,
      iat: iatSec,
      exp: expSec,
    };

    const payloadB64 = toBase64Url(JSON.stringify(payload));
    const sigB64 = toBase64Url(computeHmacSignature(this.signingSecret, payloadB64));
    const token = AGENT_TOKEN_PREFIX + "." + payloadB64 + "." + sigB64;

    const principal: AgentPrincipal = Object.freeze({
      tokenId: payload.tid,
      agentId: payload.aid,
      tenantId: payload.ten,
      role: payload.role,
      scopes: payload.scp,
      allowedFamilies: payload.fam,
      allowedWorkbenches: payload.wb,
      maxCostMsPerIntent: payload.maxMs,
      issuedAt: new Date(payload.iat * 1000).toISOString(),
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      revoked: this.revokedTokenIds.has(payload.tid),
    });

    this.issuedPrincipals.set(tokenId, principal);
    return { token, principal };
  }

  verifyBearerHeader(authorizationHeader: string | null): VerifyTokenResult {
    if (!this.signingSecret) {
      return {
        ok: false,
        httpStatus: 503,
        code: "AUTH_NOT_CONFIGURED",
        message: "Agent token verification secret is not configured; endpoint is fail-closed.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_REQUIRED",
        message: "Missing or non-Bearer Authorization header.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const rawToken = authorizationHeader.slice("Bearer ".length).trim();
    if (!rawToken) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_REQUIRED",
        message: "Empty Bearer token.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const parts = rawToken.split(".");
    if (parts.length !== 3 || parts[0] !== AGENT_TOKEN_PREFIX) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Malformed agent bearer token.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const payloadB64 = parts[1];
    const sigB64 = parts[2];
    if (!/^[A-Za-z0-9_-]+$/.test(payloadB64) || !/^[A-Za-z0-9_-]+$/.test(sigB64)) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Malformed token encoding.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const expectedSig = computeHmacSignature(this.signingSecret, payloadB64);
    const providedSig = Buffer.from(sigB64, "base64url");
    if (
      providedSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(providedSig, expectedSig)
    ) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent bearer token signature verification failed.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const decodedJson = fromBase64Url(payloadB64);
    if (!decodedJson) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token payload could not be decoded.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(decodedJson);
    } catch {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token payload is not valid JSON.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    if (typeof parsed !== "object" || parsed === null) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token payload must be a JSON object.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    const rec = parsed as Record<string, unknown>;
    if (
      rec.v !== 1 ||
      typeof rec.tid !== "string" ||
      rec.tid.length === 0 ||
      typeof rec.aid !== "string" ||
      rec.aid.length === 0 ||
      typeof rec.ten !== "string" ||
      rec.ten.length === 0 ||
      !isValidRole(rec.role) ||
      !Array.isArray(rec.scp) ||
      !rec.scp.every(isValidScope) ||
      typeof rec.iat !== "number" ||
      typeof rec.exp !== "number"
    ) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token payload failed schema validation.",
        tokenId: null,
        agentId: null,
        tenantId: null,
      };
    }

    if (rec.fam !== null && (!Array.isArray(rec.fam) || !rec.fam.every(isValidFamily))) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token allowedFamilies claim is invalid.",
        tokenId: rec.tid,
        agentId: rec.aid,
        tenantId: rec.ten,
      };
    }

    if (
      rec.wb !== null &&
      (!Array.isArray(rec.wb) || !rec.wb.every((item) => typeof item === "string" && item.length > 0))
    ) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token allowedWorkbenches claim is invalid.",
        tokenId: rec.tid,
        agentId: rec.aid,
        tenantId: rec.ten,
      };
    }

    if (rec.maxMs !== null && (typeof rec.maxMs !== "number" || !Number.isFinite(rec.maxMs) || rec.maxMs <= 0)) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_INVALID_TOKEN",
        message: "Agent token maxCostMsPerIntent claim is invalid.",
        tokenId: rec.tid,
        agentId: rec.aid,
        tenantId: rec.ten,
      };
    }

    const nowSec = Math.floor(this.now() / 1000);
    if (nowSec >= rec.exp) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_TOKEN_EXPIRED",
        message: "Agent bearer token has expired.",
        tokenId: rec.tid,
        agentId: rec.aid,
        tenantId: rec.ten,
      };
    }

    if (this.revokedTokenIds.has(rec.tid)) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_TOKEN_REVOKED",
        message: "Agent bearer token has been revoked.",
        tokenId: rec.tid,
        agentId: rec.aid,
        tenantId: rec.ten,
      };
    }

    const principal: AgentPrincipal = Object.freeze({
      tokenId: rec.tid,
      agentId: rec.aid,
      tenantId: rec.ten,
      role: rec.role,
      scopes: Object.freeze([...(rec.scp as AgentScope[])]),
      allowedFamilies: rec.fam === null ? null : Object.freeze([...(rec.fam as CpuFamilyId[])]),
      allowedWorkbenches: rec.wb === null ? null : Object.freeze([...(rec.wb as string[])]),
      maxCostMsPerIntent: rec.maxMs === null ? null : (rec.maxMs as number),
      issuedAt: new Date(rec.iat * 1000).toISOString(),
      expiresAt: new Date(rec.exp * 1000).toISOString(),
      revoked: false,
    });

    return { ok: true, principal };
  }

  authorize(principal: AgentPrincipal, check: AuthorizationCheck): AuthorizationResult {
    if (!principal.scopes.includes(check.requiredScope)) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_SCOPE",
        message: "Principal lacks required scope: " + check.requiredScope,
      };
    }

    if (check.requiredRoles && !check.requiredRoles.includes(principal.role)) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_ROLE",
        message:
          "Principal role " +
          principal.role +
          " is not permitted for this operation (requires " +
          check.requiredRoles.join(" or ") +
          ").",
      };
    }

    if (check.targetTenantId !== undefined && check.targetTenantId !== principal.tenantId) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_TENANT",
        message: "Cross-tenant access denied.",
      };
    }

    if (
      check.targetFamilyId !== undefined &&
      principal.allowedFamilies !== null &&
      !principal.allowedFamilies.includes(check.targetFamilyId)
    ) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_FAMILY",
        message: "Family " + check.targetFamilyId + " is outside principal allowedFamilies.",
      };
    }

    if (
      check.targetWorkbenchId !== undefined &&
      principal.allowedWorkbenches !== null &&
      !principal.allowedWorkbenches.includes(check.targetWorkbenchId)
    ) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_WORKBENCH",
        message: "Workbench " + check.targetWorkbenchId + " is outside principal allowedWorkbenches.",
      };
    }

    if (
      check.requestedMaxCostMs !== undefined &&
      principal.maxCostMsPerIntent !== null &&
      check.requestedMaxCostMs > principal.maxCostMsPerIntent
    ) {
      return {
        ok: false,
        httpStatus: 403,
        code: "PERMISSION_DENIED_BUDGET_CAP",
        message:
          "Requested maxCostMs (" +
          check.requestedMaxCostMs +
          ") exceeds principal maxCostMsPerIntent (" +
          principal.maxCostMsPerIntent +
          ").",
      };
    }

    return { ok: true };
  }

  revokeToken(actor: AgentPrincipal, targetTokenId: string, reason: string): RevokeTokenResult {
    const authz = this.authorize(actor, {
      requiredScope: "orchestrator:identity:manage",
      requiredRoles: ["ADMIN"],
    });
    if (!authz.ok) {
      return {
        ok: false,
        httpStatus: 403,
        code: authz.code,
        message: authz.message,
      };
    }

    const trimmed = targetTokenId.trim();
    if (!trimmed) {
      return {
        ok: false,
        httpStatus: 400,
        code: "BAD_REQUEST",
        message: "tokenId must be a non-empty string.",
      };
    }

    const alreadyRevoked = this.revokedTokenIds.has(trimmed);
    const revokedAtIso = new Date(this.now()).toISOString();
    this.revokedTokenIds.add(trimmed);
    if (!alreadyRevoked && this.onRevoke) {
      this.onRevoke(trimmed, revokedAtIso, actor.agentId, reason);
    }

    const existing = this.issuedPrincipals.get(trimmed);
    if (existing) {
      this.issuedPrincipals.set(trimmed, Object.freeze({ ...existing, revoked: true }));
    }

    return {
      ok: true,
      tokenId: trimmed,
      revokedAtIso,
      alreadyRevoked,
    };
  }

  isRevoked(tokenId: string): boolean {
    return this.revokedTokenIds.has(tokenId);
  }

  inspectPrincipal(tokenId: string): AgentPrincipal | null {
    return this.issuedPrincipals.get(tokenId) ?? null;
  }
}
