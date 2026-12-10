/**
 * ACVR-1 shared workload contract (TRC-1 workloads). A workload is an ordered sequence of 4^L library tokens; its outcome
 * is the ordered product of the tokens' leaf transformations over Z_p. Every arm, both environments, the oracle and the
 * durable store use this one contract; a retained result is admissible only under the same contract id.
 */
import { createHash } from "node:crypto";
import { stableJson } from "../hash";
import { DIM_TRC1, LIBRARY_ID_TRC1, LIBRARY_SIZE_TRC1, MOD_TRC1 } from "./algebra-trc1";

export type WorkloadContractTRC1 = { readonly schema: string; readonly version: number; readonly dim: number; readonly modulus: number; readonly library: string; readonly librarySize: number; readonly kernel: string; readonly outcome: string };
export const WORKLOAD_CONTRACT_TRC1: WorkloadContractTRC1 = {
  schema: "trc1.workload", version: 1, dim: DIM_TRC1, modulus: MOD_TRC1, library: LIBRARY_ID_TRC1, librarySize: LIBRARY_SIZE_TRC1,
  kernel: "leaf t -> G_t^E_t mod p (square-and-multiply), E_t = 262145 + 14t",
  outcome: "ordered product of the 4^L leaf transformations mod p (a 4x4 matrix)",
};
const byObject = new WeakMap<WorkloadContractTRC1, string>();
/** Contract id: sha256 of the stable JSON of the contract (cached per contract object; objects are immutable by type). */
export function contractIdTRC1(c: WorkloadContractTRC1): string {
  let id = byObject.get(c);
  if (!id) { id = createHash("sha256").update(stableJson(c)).digest("hex"); byObject.set(c, id); }
  return id;
}
export type WorkloadTRC1 = { readonly id: string; readonly family: string; readonly L: number; readonly tokens: Uint8Array; readonly contract: WorkloadContractTRC1 };

export function validateWorkloadTRC1(w: WorkloadTRC1): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (contractIdTRC1(w.contract) !== contractIdTRC1(WORKLOAD_CONTRACT_TRC1)) reasons.push("contract differs");
  if (!(Number.isInteger(w.L) && w.L >= 0 && w.tokens.length === 4 ** w.L)) reasons.push("length is not 4^L");
  for (let i = 0; i < w.tokens.length; i += 1) if (w.tokens[i]! >= LIBRARY_SIZE_TRC1) { reasons.push(`token outside the library at ${i}`); break; }
  return { ok: reasons.length === 0, reasons };
}
