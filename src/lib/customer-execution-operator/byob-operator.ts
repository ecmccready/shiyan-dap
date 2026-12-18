/**
 * Customer Execution v1, Phase 9 — additive BYOB operator helpers for the operator console.
 *
 * Strictly separate from Shiyan-hosted metered CPU totals and Phase 8 CSV usage statements.
 * Never returns runner tokens, token hashes, or raw outputs.
 */
import { TENANT_ID_PATTERN } from "../../core/tenant-auth";
import { BYOB_PROVENANCE_LABEL, BYOB_RUNNER_ID_PATTERN, toPublicRunnerView, type ByobRunnerPublicView } from "../customer-execution-byob/contract";
import { configuredByobStore, type ByobOperatorSummary, type ByobStore } from "../customer-execution-byob/store";

type Env = Record<string, string | undefined>;

export const BYOB_OPERATOR_PANEL_ID = "operator-byob-panel";
export const BYOB_OPERATOR_READ_FAILED_MESSAGE = "BYOB storage is unavailable (migration 010 may not be applied yet).";
export const BYOB_OPERATOR_NOTE =
  "Customer-hosted BYOB CPU runners only. Verified runs carry '" +
  BYOB_PROVENANCE_LABEL +
  "', contribute 0 ms to Shiyan-hosted metered CPU, and are excluded from Phase 8 hosted CSV usage statements.";

export type ByobOperatorReadResult =
  | { readonly ok: true; readonly summary: ByobOperatorSummary }
  | { readonly ok: false; readonly reason: "locked" | "rate-limited" | "unavailable"; readonly message: string };

export type ByobOperatorRevokeResult =
  | { readonly ok: true; readonly runner: ByobRunnerPublicView; readonly summary: ByobOperatorSummary }
  | { readonly ok: false; readonly reason: "locked" | "rate-limited" | "invalid" | "not-found" | "unavailable"; readonly message: string };

export async function readByobOperatorSummaryFromStore(store: ByobStore, now: Date): Promise<ByobOperatorSummary> {
  return store.readOperatorSummary(now);
}

export async function readByobOperatorSummaryEnv(env: Env = process.env, now: Date = new Date()): Promise<ByobOperatorReadResult> {
  const storeRes = configuredByobStore(env);
  if (!storeRes.ok) {
    return { ok: false, reason: "unavailable", message: BYOB_OPERATOR_READ_FAILED_MESSAGE };
  }
  try {
    const summary = await readByobOperatorSummaryFromStore(storeRes.store, now);
    return { ok: true, summary };
  } catch {
    return { ok: false, reason: "unavailable", message: BYOB_OPERATOR_READ_FAILED_MESSAGE };
  }
}

export async function operatorRevokeByobRunnerFromStore(
  store: ByobStore,
  tenantId: string,
  runnerId: string,
  now: Date,
): Promise<ByobOperatorRevokeResult> {
  if (!TENANT_ID_PATTERN.test(tenantId) || !BYOB_RUNNER_ID_PATTERN.test(runnerId)) {
    return { ok: false, reason: "invalid", message: "Invalid tenant_id or runner_id." };
  }
  const revoked = await store.revokeRunner(tenantId, runnerId, now);
  if (!revoked) {
    return { ok: false, reason: "not-found", message: "Runner not found." };
  }
  const summary = await store.readOperatorSummary(now);
  return { ok: true, runner: toPublicRunnerView(revoked), summary };
}

export async function operatorRevokeByobRunnerEnv(
  tenantId: string,
  runnerId: string,
  env: Env = process.env,
  now: Date = new Date(),
): Promise<ByobOperatorRevokeResult> {
  const storeRes = configuredByobStore(env);
  if (!storeRes.ok) {
    return { ok: false, reason: "unavailable", message: BYOB_OPERATOR_READ_FAILED_MESSAGE };
  }
  try {
    return await operatorRevokeByobRunnerFromStore(storeRes.store, tenantId, runnerId, now);
  } catch {
    return { ok: false, reason: "unavailable", message: BYOB_OPERATOR_READ_FAILED_MESSAGE };
  }
}
