/**
 * AR-4 ledger: the AR-3 Meter (same pricing: numerator = totalOps + 2 x memoryOps, memory ops counted inside total ops,
 * per-entry scope tags, fault-recovery override) with three more components: `supervision` (Workspace A monitoring every
 * return against its declared bound), `reallocation` (Workspace A moving refused or failed work to another agent), and
 * `pricing-summary` (the AR-3a warm-summary reads and writes, split out of memory read/write). Charges made by unchanged
 * AR-1, AR-2, AR-3, and AR-3a functions land in the same ledger.
 */
import { Meter, type LedgerEntry, type LedgerComponent } from "./runtime-ar1";
import { MeterAR3, repeatOfTag, type LedgerComponentAR3, type Sum } from "./ledger-ar3";

export const LEDGER_COMPONENTS_AR4 = ["dispatch", "decision", "learning", "supervision", "reallocation", "delegation", "allocation", "coordination", "execution", "verification", "memory-write", "memory-read", "pricing-summary", "fault-recovery", "refusal"] as const;
export type LedgerComponentAR4 = (typeof LEDGER_COMPONENTS_AR4)[number];

/** Components that are runtime overhead (the rest is work every system must do: dispatch, decision, execution, verification, fault recovery, refusal). */
export const OVERHEAD_COMPONENTS_AR4: readonly LedgerComponentAR4[] = ["learning", "supervision", "reallocation", "delegation", "allocation", "coordination", "memory-write", "memory-read", "pricing-summary"];

export const COST_RULE_AR4 =
  "One ledger per system. Every charge is a pair (totalOps, memoryOps) with memoryOps counted inside totalOps, priced exactly as in V1.4 and AR-1 to AR-3a: numerator = 1 x totalOps + 2 x memoryOps (proxy, not market price). Components: dispatch (order headers, permission and namespace gates), decision (evidence reads, plan replays, prior expected-cost pricing, candidate comparison, warm pricing windows), learning (observation reconstruction, observation admission and checksum, belief updates), supervision (Workspace A reading every return and comparing it with the declared bound), reallocation (moving refused or failed work to another agent), delegation, allocation (budget envelope and per-agent gates), coordination (sealed receipts both ways), execution (driver-measured), verification (the identical flat recompute of every task for every system, plus audits and budget checks), memory-write / memory-read (decision records, prior records, observation records, .self() and warm stores), pricing-summary (AR-3a warm-summary reads and writes), fault-recovery (every charge made while recovering from a declared fault), refusal (refused requests, plus the discarded work of an order cut at its bound). The ledger must reconcile: the sum of components equals an independent running tally kept by the meter.";

export class MeterAR4 extends MeterAR3 {
  #over: LedgerComponentAR4 | null = null;

  override charge(component: LedgerComponentAR4 | LedgerComponentAR3 | LedgerComponent, actor: string, label: string, totalOps: number, memoryOps: number): LedgerEntry {
    const booked = (this.#over ?? component) as LedgerComponent;
    if (!(LEDGER_COMPONENTS_AR4 as readonly string[]).includes(booked)) throw new Error(`component ${booked} is not an AR-4 ledger component`);
    const entry = Meter.prototype.charge.call(this, booked, actor, label, totalOps, memoryOps);
    this.tags.push(this.scope);
    return entry;
  }

  /** Book every charge made inside `run` as fault-recovery. */
  override recovering<T>(run: () => T): T {
    const previous = this.#over;
    this.#over = "fault-recovery";
    try {
      return run();
    } finally {
      this.#over = previous;
    }
  }
}

const add = (items: readonly LedgerEntry[]): Sum => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });

export function summarizeAR4(meter: MeterAR3, repeats: number) {
  const entries = meter.entries;
  const tags = [...new Set(meter.tags)];
  return {
    byComponent: LEDGER_COMPONENTS_AR4.map((component) => ({ component, ...add(entries.filter((item) => item.component === component)) })),
    byActor: [...new Set(entries.map((item) => item.actor))].map((actor) => ({ actor, ...add(entries.filter((item) => item.actor === actor)) })),
    byTag: tags.map((tag) => ({ tag, ...add(entries.filter((_, index) => meter.tags[index] === tag)) })),
    byRepeat: Array.from({ length: repeats }, (_, k) => ({ repeat: k + 1, ...add(entries.filter((_, index) => repeatOfTag(meter.tags[index]!) === k + 1)) })),
    unscoped: add(entries.filter((_, index) => repeatOfTag(meter.tags[index]!) === null)),
    byRepeatComponent: Array.from({ length: repeats }, (_, k) => ({ repeat: k + 1, components: Object.fromEntries(LEDGER_COMPONENTS_AR4.map((component) => [component, add(entries.filter((item, index) => item.component === component && repeatOfTag(meter.tags[index]!) === k + 1)).numerator])) })),
    total: add(entries),
    tally: meter.tally(),
    entries: entries.length,
  };
}
