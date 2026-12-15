"use server";

import { headers } from "next/headers";
import { operatorAttemptAllowed, operatorCredentialMatches, operatorGateConfigured, readOperatorView } from "@/lib/customer-execution-operator/operator-read";
import {
  OPERATOR_LOCKED_MESSAGE, OPERATOR_RATE_LIMITED_MESSAGE, OPERATOR_READ_FAILED_MESSAGE, type OperatorResult,
} from "@/lib/customer-execution-operator/operator-view";

/**
 * Customer Execution v1, Phase 7 — the operator page's only server action (POST to the same page; not an API route).
 * Fails closed: unconfigured gate, rate limit or wrong credential => locked, before any tenant read. Read-only.
 * The credential arrives as the action argument (request body), is compared and dropped; it is never stored or echoed.
 */
export async function unlockOperatorView(credential: string): Promise<OperatorResult> {
  if (!operatorGateConfigured(process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  const h = await headers();
  const client = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  if (!operatorAttemptAllowed(client, Date.now())) return { ok: false, reason: "rate-limited", message: OPERATOR_RATE_LIMITED_MESSAGE };
  if (!operatorCredentialMatches(credential, process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  try {
    return { ok: true, view: await readOperatorView(process.env, new Date()) };
  } catch {
    return { ok: false, reason: "read-failed", message: OPERATOR_READ_FAILED_MESSAGE };
  }
}
