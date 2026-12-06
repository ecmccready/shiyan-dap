/**
 * AR-5a: Workspace A's verified-outcome memory over job INSTANCES. The AR-5 memory (OutcomeMemoryAR5: the `.self()` store,
 * its encoding, its write gate) is used unchanged. AR-5's recall admits a remembered cost only if the record's output-hash
 * prefix equals the CURRENT job's reference; with fresh inputs in every AR-5a round that would refuse every earlier record,
 * so the AR-5 memory correction (POLICY_RULE_AR5, including the behaviour of AR-5 note N2) could never act. The one declared
 * change: each receipt's hash prefix is compared with the reference of the job instance it was WRITTEN FOR (Workspace A
 * keeps that reference prefix beside the receipt). Every other gate is the AR-5 one: the store's lookup and admission
 * (witness chain), the verified flag, the job index. The store keeps 32 records per job (least recently used eviction);
 * an evicted record's receipt finds no record and is refused.
 */
import { decodeOutcomeAR5, OutcomeMemoryAR5, type OutcomeAR5 } from "./policy-ar5";
import type { AllocationIdAR5 } from "./dispatch-ar5";
import { PersistentSelfStore } from "../virtual-silicon/persistent-memory-v10";

export const INSTANCE_RECALL_RULE_AR5A =
  "Recall over job instances (declared): the AR-5 store, encoding, and write gate are unchanged. For a job, every receipt Workspace A holds is looked up in the job's `.self()` store; a receipt's remembered cost is admitted only if the store returns a verified hit (witness chain re-derived), the decoded verified flag is set, the decoded job index matches, and the decoded output-hash prefix equals the reference prefix of the instance the record was written for (kept beside the receipt). AR-5's recall compared with the current instance's reference instead, which with fresh inputs every round would refuse every earlier record. The remembered costs feed decideAR5 unchanged (median per allocation replaces the calibrated prediction from the second measured round on). Store capacity 32 per job, least recently used eviction: an evicted record's receipt misses and is refused. The recall time is charged to the adaptive trial (memoryRead).";

export class InstanceOutcomeMemoryAR5A extends OutcomeMemoryAR5 {
  /** Per job: the reference prefix of the instance each receipt (same index) was written for. */
  readonly receiptReferences = new Map<number, string[]>();

  override write(o: OutcomeAR5, referenceSha256: string, completed: boolean): boolean {
    const ok = super.write(o, referenceSha256, completed);
    if (ok) this.receiptReferences.set(o.job, [...(this.receiptReferences.get(o.job) ?? []), referenceSha256.slice(0, 16)]);
    return ok;
  }

  recallInstances(job: number, round: number): Partial<Record<AllocationIdAR5, number[]>> {
    const image = this.images.get(job);
    const out: Partial<Record<AllocationIdAR5, number[]>> = {};
    if (!image) return out;
    const store = new PersistentSelfStore({ cheapVerify: true }, image);
    const references = this.receiptReferences.get(job) ?? [];
    const receipts = this.receipts.get(job) ?? [];
    for (let i = 0; i < receipts.length; i += 1) {
      const receipt = receipts[i]!;
      const found = store.lookup(receipt);
      const decoded = decodeOutcomeAR5(receipt);
      if (found.kind !== "hit" || !decoded.verified || decoded.hashPrefix !== references[i] || decoded.job !== job) {
        this.events.push({ kind: "recall-refused", job, allocation: decoded.allocation, round, detail: found.kind !== "hit" ? `store ${found.kind}${found.kind === "rejected" ? ` (${found.reasons.join(", ")})` : ""}` : "record does not match the reference of the instance it was written for" });
        continue;
      }
      (out[decoded.allocation] ??= []).push(decoded.cost);
    }
    if (Object.keys(out).length > 0) this.events.push({ kind: "recall", job, allocation: "inline", round, detail: Object.entries(out).map(([a, costs]) => `${a}: ${costs!.length}`).join(", ") });
    return out;
  }
}
