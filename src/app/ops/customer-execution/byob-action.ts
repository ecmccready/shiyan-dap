"use server";

import { headers } from "next/headers";
import {
  operatorRevokeByobRunnerEnv,
  readByobOperatorSummaryEnv,
  type ByobOperatorReadResult,
  type ByobOperatorRevokeResult,
} from "@/lib/customer-execution-operator/byob-operator";
import {
  operatorAttemptAllowed,
  operatorCredentialMatches,
  operatorGateConfigured,
} from "@/lib/customer-execution-operator/operator-read";
import { OPERATOR_LOCKED_MESSAGE, OPERATOR_RATE_LIMITED_MESSAGE } from "@/lib/customer-execution-operator/operator-view";

/**
 * Customer Execution v1, Phase 9 — BYOB operator server actions under the existing LEDGER_ADMIN_SECRET gate.
 * Re-checks configured gate, attempt limiter, and constant-time credential match on every call before touching storage.
 */
async function checkOperatorGate(credential: string): Promise<{ ok: true } | { ok: false; reason: "locked" | "rate-limited"; message: string }> {
  if (!operatorGateConfigured(process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  const h = await headers();
  const client = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  if (!operatorAttemptAllowed(client, Date.now())) return { ok: false, reason: "rate-limited", message: OPERATOR_RATE_LIMITED_MESSAGE };
  if (!operatorCredentialMatches(credential, process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  return { ok: true };
}

export async function readByobOperatorSummary(credential: string): Promise<ByobOperatorReadResult> {
  const gate = await checkOperatorGate(credential);
  if (!gate.ok) return gate;
  return readByobOperatorSummaryEnv(process.env, new Date());
}

export async function revokeByobRunnerAsOperator(
  credential: string,
  tenantId: string,
  runnerId: string,
): Promise<ByobOperatorRevokeResult> {
  const gate = await checkOperatorGate(credential);
  if (!gate.ok) return gate;
  return operatorRevokeByobRunnerEnv(tenantId, runnerId, process.env, new Date());
}
