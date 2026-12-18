/**
 * Customer Execution v1, Phase 9 — per-tenant, per-runner opaque bearer token & lease token primitives.
 *
 * Tokens are 256-bit (32 random bytes from crypto.randomBytes), stored only as SHA-256 hex digests, compared in
 * constant time, and never accepted in URLs or query parameters.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { BYOB_SHA256_PATTERN, BYOB_TOKEN_HEADER_PREFIX } from "./contract";

export type GeneratedRunnerToken = {
  readonly token: string;
  readonly token_prefix: string;
  readonly token_sha256: string;
};

export type GeneratedLeaseToken = {
  readonly lease_token: string;
  readonly lease_token_sha256: string;
};

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function newByobId(prefix: "br" | "bj" | "bl"): string {
  return `${prefix}-${randomBytes(16).toString("hex")}`;
}

export function generateRunnerToken(): GeneratedRunnerToken {
  const prefixHex = randomBytes(4).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const token = `${BYOB_TOKEN_HEADER_PREFIX}${prefixHex}_${secret}`;
  return {
    token,
    token_prefix: prefixHex,
    token_sha256: sha256Hex(token),
  };
}

export function generateLeaseToken(): GeneratedLeaseToken {
  const lease_token = randomBytes(32).toString("base64url");
  return {
    lease_token,
    lease_token_sha256: sha256Hex(lease_token),
  };
}

export function constantTimeSha256Match(presentedHex: string, storedHex: string): boolean {
  if (!BYOB_SHA256_PATTERN.test(presentedHex) || !BYOB_SHA256_PATTERN.test(storedHex)) return false;
  return timingSafeEqual(Buffer.from(presentedHex, "hex"), Buffer.from(storedHex, "hex"));
}

const RUNNER_BEARER_RE = /^Bearer (shiyan_byob_[0-9a-f]{8}_[A-Za-z0-9_-]{32,128})$/;

export function parseRunnerBearerHeader(authorization: string | null): string | null {
  if (!authorization) return null;
  const match = RUNNER_BEARER_RE.exec(authorization);
  return match ? match[1] : null;
}

const FORBIDDEN_QUERY_CREDENTIAL_KEYS = new Set([
  "token",
  "runner_token",
  "lease_token",
  "api_key",
  "apikey",
  "key",
  "authorization",
  "secret",
]);

export function hasForbiddenCredentialQueryParam(url: string): boolean {
  try {
    const parsed = new URL(url);
    for (const key of parsed.searchParams.keys()) {
      if (FORBIDDEN_QUERY_CREDENTIAL_KEYS.has(key.toLowerCase())) return true;
    }
    return false;
  } catch {
    return false;
  }
}
