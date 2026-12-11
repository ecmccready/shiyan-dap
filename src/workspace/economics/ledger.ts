/**
 * TRC-1 + ACVR-2 — W1 learning-cost ledger (Workspace economics). Every cost of establishing, keeping and changing a
 * learned policy is an explicit, priced entry: CREATE (the full initial learning, itemized), LOAD (policy memory and unit
 * journal load + verification at each process start: restart and recovery), COORDINATION (per-workload policy serving
 * and oversight), COSTMODEL_REFRESH, REFRESH (relearning a policy) and INVALIDATE. Entries are hash-chained so the ledger
 * itself is tamper-evident. Totals feed the amortized accounting; nothing is assumed about future volume.
 */
import { hash } from "node:crypto";

export type LedgerKindACVR2 = "CREATE" | "LOAD" | "COORDINATION" | "COSTMODEL_REFRESH" | "REFRESH" | "INVALIDATE";
export type LedgerEntryACVR2 = { readonly seq: number; readonly kind: LedgerKindACVR2; readonly phase: string; readonly item: string; readonly ns: number; readonly priced: number; readonly workload: string | null; readonly prev: string; readonly hash: string };
const sha = (s: string) => hash("sha256", s, "hex");
const entryHash = (e: Omit<LedgerEntryACVR2, "hash">) => sha(`ledger|${e.seq}|${e.prev}|${e.kind}|${e.phase}|${e.item}|${e.ns}|${e.priced}|${e.workload ?? ""}`);

export class LearningLedgerACVR2 {
  readonly entries: LedgerEntryACVR2[];
  constructor(entries: readonly LedgerEntryACVR2[] = []) { this.entries = [...entries]; }
  get head(): string { return this.entries.length ? this.entries[this.entries.length - 1]!.hash : "genesis"; }
  add(kind: LedgerKindACVR2, phase: string, item: string, ns: number, price: number, workload: string | null = null): LedgerEntryACVR2 {
    const base = { seq: this.entries.length, kind, phase, item, ns: Math.round(ns), priced: (Math.round(ns) * price) / 1e9, workload, prev: this.head };
    const e = Object.freeze({ ...base, hash: entryHash(base) });
    this.entries.push(e);
    return e;
  }
  /** Append an already priced entry (e.g. measured arm runs of the learning sweep, priced by the run itself). */
  addPriced(kind: LedgerKindACVR2, phase: string, item: string, ns: number, priced: number, workload: string | null = null): LedgerEntryACVR2 {
    const base = { seq: this.entries.length, kind, phase, item, ns: Math.round(ns), priced, workload, prev: this.head };
    const e = Object.freeze({ ...base, hash: entryHash(base) });
    this.entries.push(e);
    return e;
  }
  static verify(entries: readonly LedgerEntryACVR2[]): { ok: boolean; reasons: string[] } {
    let prev = "genesis";
    const reasons: string[] = [];
    entries.forEach((e, i) => {
      if (e.seq !== i) reasons.push(`entry ${i} seq ${e.seq}`);
      if (e.prev !== prev) reasons.push(`entry ${i} chain`);
      if (entryHash({ seq: e.seq, kind: e.kind, phase: e.phase, item: e.item, ns: e.ns, priced: e.priced, workload: e.workload, prev: e.prev }) !== e.hash) reasons.push(`entry ${i} hash`);
      prev = e.hash;
    });
    return { ok: reasons.length === 0, reasons };
  }
  total(kind?: LedgerKindACVR2): number { return this.entries.filter((e) => !kind || e.kind === kind).reduce((s, e) => s + e.priced, 0); }
  byKind(): Record<LedgerKindACVR2, { n: number; priced: number }> {
    const out: Record<LedgerKindACVR2, { n: number; priced: number }> = { CREATE: { n: 0, priced: 0 }, LOAD: { n: 0, priced: 0 }, COORDINATION: { n: 0, priced: 0 }, COSTMODEL_REFRESH: { n: 0, priced: 0 }, REFRESH: { n: 0, priced: 0 }, INVALIDATE: { n: 0, priced: 0 } };
    for (const e of this.entries) { out[e.kind].n += 1; out[e.kind].priced += e.priced; }
    return out;
  }
}
