"use server";

import { headers } from "next/headers";
import { operatorAttemptAllowed, operatorCredentialMatches, operatorGateConfigured } from "@/lib/customer-execution-operator/operator-read";
import { readUsageStatement } from "@/lib/customer-execution-operator/statement-read";
import { OPERATOR_LOCKED_MESSAGE, OPERATOR_RATE_LIMITED_MESSAGE } from "@/lib/customer-execution-operator/operator-view";
import {
  STATEMENT_READ_FAILED_MESSAGE, parseStatementRequest, previewOf, statementCsvOf, statementFilenameOf, type StatementResult,
} from "@/lib/customer-execution-operator/usage-statement";

/**
 * Customer Execution v1, Phase 8 — the usage statement's server action (POST to the same page; not an API route).
 * Re-checks everything on every call, in the same order as the Phase 7 unlock: configured gate, attempt limiter, then the
 * existing operator credential (constant-time), before any read. Read-only: returns the CSV text and a preview; the browser
 * makes the file. The credential arrives as the action argument, is compared and dropped; it is never stored or echoed.
 */
export async function prepareUsageStatement(credential: string, request: unknown): Promise<StatementResult> {
  if (!operatorGateConfigured(process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  const h = await headers();
  const client = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  if (!operatorAttemptAllowed(client, Date.now())) return { ok: false, reason: "rate-limited", message: OPERATOR_RATE_LIMITED_MESSAGE };
  if (!operatorCredentialMatches(credential, process.env)) return { ok: false, reason: "locked", message: OPERATOR_LOCKED_MESSAGE };
  const parsed = parseStatementRequest(request);
  if (!parsed.ok) return { ok: false, reason: "invalid", message: parsed.message };
  try {
    const read = await readUsageStatement(process.env, parsed.range, new Date());
    if (!read.ok) return { ok: false, reason: "invalid", message: read.message };
    return { ok: true, preview: previewOf(read.statement), csv: statementCsvOf(read.statement), filename: statementFilenameOf(read.statement) };
  } catch {
    return { ok: false, reason: "read-failed", message: STATEMENT_READ_FAILED_MESSAGE };
  }
}
