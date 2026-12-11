/**
 * Aethel Node v1.0 — the Workspace A ⇄ Workbench B contract. Workspace A (the customer's workspace) issues an objective
 * contract; Workbench B (the execution bench) accepts it only if its hash verifies, plans it, and returns a result
 * contract that Workspace A verifies in turn. Both directions are canonical JSON with an embedded SHA-256, so a hand-off
 * round-trips losslessly and a changed byte is detected. Isomorphic: used by the /workbench/workspace section in the
 * browser through the Workbench B helper (workbench-b.ts) and by the acceptance drive.
 */
import { canonicalJson, hashOf } from "./sha256";
import type { CustomerObjective } from "./types";

export const OBJECTIVE_CONTRACT = "aethel-v1/workspace-a-objective@1" as const;
export const RESULT_CONTRACT = "aethel-v1/workbench-b-result@1" as const;

export type ObjectiveContract = { readonly contract: typeof OBJECTIVE_CONTRACT; readonly issuedBy: "workspace-a"; readonly objective: CustomerObjective; readonly contractHash: string };

export type ResultSummary = {
  readonly objectiveId: string;
  readonly accepted: boolean;
  readonly error: string | null;
  readonly planHash: string | null;
  readonly deliveredHashes: readonly string[];
  readonly verified: boolean;
  /** Ledger charges of this objective up to issuing this result (the final full-cost total, with the outer-timer residual, is in the ledger). */
  readonly chargedBeforeReportMs: number;
  readonly traceIds: readonly string[];
  readonly proposals: readonly { readonly proposalId: string; readonly action: string; readonly status: "PENDING_HUMAN_APPROVAL" }[];
};
export type ResultContract = { readonly contract: typeof RESULT_CONTRACT; readonly issuedBy: "workbench-b"; readonly objectiveContractHash: string; readonly result: ResultSummary; readonly contractHash: string };

export function issueObjectiveContract(objective: CustomerObjective): ObjectiveContract {
  const body = { contract: OBJECTIVE_CONTRACT, issuedBy: "workspace-a" as const, objective };
  return { ...body, contractHash: hashOf(body) };
}

export function serializeContract(c: ObjectiveContract | ResultContract): string {
  return canonicalJson(c);
}

export type Accepted<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

/** Workbench B side: parse and verify a Workspace A objective contract. */
export function acceptAtWorkbenchB(text: string): Accepted<ObjectiveContract> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "contract is not valid JSON" }; }
  const c = parsed as ObjectiveContract;
  if (!c || c.contract !== OBJECTIVE_CONTRACT || c.issuedBy !== "workspace-a" || !c.objective) return { ok: false, error: "not a Workspace A objective contract" };
  const { contractHash, ...body } = c;
  if (hashOf(body) !== contractHash) return { ok: false, error: "contract hash does not verify" };
  return { ok: true, value: c };
}

export function issueResultContract(objectiveContractHash: string, result: ResultSummary): ResultContract {
  const body = { contract: RESULT_CONTRACT, issuedBy: "workbench-b" as const, objectiveContractHash, result };
  return { ...body, contractHash: hashOf(body) };
}

/** Workspace A side: parse and verify a Workbench B result contract against the objective contract it answers. */
export function acceptAtWorkspaceA(text: string, objectiveContractHash: string): Accepted<ResultContract> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "result is not valid JSON" }; }
  const c = parsed as ResultContract;
  if (!c || c.contract !== RESULT_CONTRACT || c.issuedBy !== "workbench-b") return { ok: false, error: "not a Workbench B result contract" };
  const { contractHash, ...body } = c;
  if (hashOf(body) !== contractHash) return { ok: false, error: "result hash does not verify" };
  if (c.objectiveContractHash !== objectiveContractHash) return { ok: false, error: "result answers a different objective contract" };
  return { ok: true, value: c };
}

/** Lossless round trip: issue → serialize → accept at B → re-serialize gives identical bytes and hash. */
export function roundTripObjective(objective: CustomerObjective): { lossless: boolean; hash: string } {
  const c = issueObjectiveContract(objective);
  const text = serializeContract(c);
  const back = acceptAtWorkbenchB(text);
  return { lossless: back.ok && serializeContract(back.value) === text && back.value.contractHash === c.contractHash, hash: c.contractHash };
}
