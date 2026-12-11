/**
 * TRC-1 + ACVR-2 — P7 commercial packaging, limited to a repeatable customer-workload descriptor and run recipe. It
 * states what a workload must declare to be run through the same pipeline and what evidence comes back. No pricing,
 * revenue or customer claim is made or implied; the descriptor is validated against TRC-1's workload contract.
 */
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1, validateWorkloadTRC1, type WorkloadContractTRC1 } from "@/engine/trc1";

export type CustomerWorkloadDescriptorACVR2 = {
  readonly schema: "aethel-node/trc1-acvr2/workload-descriptor";
  readonly version: 1;
  readonly id: string;
  /** the workload contract it conforms to (TRC-1's: 4x4 products modulo a prime over a 64-token leaf library) */
  readonly contractId: string;
  /** token stream length 4^L, L in 4..9 */
  readonly L: number;
  /** a stream groups successive workloads that may share recurring structure; independent streams share nothing */
  readonly stream: string;
  readonly position: number;
  /** where the tokens come from: a file digest (customer data) or a generator spec (synthetic) */
  readonly source: { readonly kind: "file"; readonly sha256: string } | { readonly kind: "generator"; readonly family: string; readonly seed: number };
};

export const RUN_RECIPE_ACVR2: readonly string[] = [
  "1. Declare each workload with a CustomerWorkloadDescriptorACVR2 and check it with validateDescriptorACVR2 (contract id, size, stream, position).",
  "2. Learning (once): run the Workspace learning procedure (src/workspace/orchestration/learn-policy.ts) on a small development set of the same contract in the source environment; every cost goes to the ledger as CREATE; the Workspace approves the resulting policy into the policy memory.",
  "3. Serving: for every workload, the Workspace serves the approved policy (SERVE event, no relearning) and the Workbench executes the ACVR-2 engine plus the baseline arms it is compared with; every outcome is checked against an independent oracle.",
  "4. Restarts and recovery: every process start reloads and re-verifies both journals (units and policies); a mismatch refuses the journal whole; load costs are charged.",
  "5. Change control: a contract or grid change invalidates the policy (INVALIDATE); the next request relearns once (REFRESH, superseding version), charged in the ledger.",
  "6. Evidence returned: per-workload priced cost and correctness of every arm, the decision tally and predicted-vs-actual record, the ledger, the cumulative cost curve and the measured break-even volume (or 'not reached within N'), the audit trail and the two journal heads.",
];

export function validateDescriptorACVR2(d: CustomerWorkloadDescriptorACVR2, contract: WorkloadContractTRC1 = WORKLOAD_CONTRACT_TRC1): string[] {
  const r: string[] = [];
  if (d.schema !== "aethel-node/trc1-acvr2/workload-descriptor" || d.version !== 1) r.push("schema / version");
  if (d.contractId !== contractIdTRC1(contract)) r.push("contract id");
  if (!Number.isInteger(d.L) || d.L < 4 || d.L > 9) r.push("L outside 4..9");
  if (!d.stream || !Number.isInteger(d.position) || d.position < 0) r.push("stream / position");
  return r;
}
/** Tokens must also pass TRC-1's contract validation before any arm runs. */
export const validateTokensACVR2 = (id: string, L: number, tokens: Uint8Array) => validateWorkloadTRC1({ id, family: "customer", L, tokens, contract: WORKLOAD_CONTRACT_TRC1 });
