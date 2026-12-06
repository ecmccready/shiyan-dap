/**
 * AR-3 ledger: the AR-1 Meter (same pricing: numerator = totalOps + 2 x memoryOps, memory ops counted inside total ops)
 * with the AR-2 components plus `allocation` (Workspace A budget allocation), a per-entry scope tag (repeat and slot), and
 * the AR-2 fault-recovery override. Charges made by unchanged AR-1 and AR-2 functions land in the same ledger.
 */
import { Meter, type LedgerEntry, type LedgerComponent } from "./runtime-ar1";

export const LEDGER_COMPONENTS_AR3 = ["dispatch", "decision", "learning", "delegation", "allocation", "coordination", "execution", "verification", "memory-write", "memory-read", "fault-recovery", "refusal"] as const;
export type LedgerComponentAR3 = (typeof LEDGER_COMPONENTS_AR3)[number];

/** Components that are coordination overhead for the repayment measurement (the rest is work every system must do). */
export const OVERHEAD_COMPONENTS_AR3: readonly LedgerComponentAR3[] = ["learning", "delegation", "allocation", "coordination", "memory-write", "memory-read"];

export const COST_RULE_AR3 =
  "One ledger per system. Every charge is a pair (totalOps, memoryOps) with memoryOps counted inside totalOps, priced exactly as in V1.4, AR-1, and AR-2: numerator = 1 x totalOps + 2 x memoryOps (proxy, not market price). Components: dispatch (order headers and permission gates), decision (evidence verification, plan replays, pricing, corrections, compares, decision-record reuse checks), learning (reading and updating learning state), delegation (load reads, permission scans, assignment writes, load updates), allocation (Workspace A budget envelope, per-agent allocation words, allocation gates and debits, transfers), coordination (receipts through sealed Level 1 units), execution (the driver's measured numerator of the executed runs), verification (the declared symmetric method plus the audits of memory records), memory-write and memory-read (the existing .self() store and the Workspace A record words of shared experience), fault-recovery (lost work of a failed attempt, reassignment, re-reads after a rejected record), refusal (declared probes and private-read attempts). Every entry carries its repeat and slot; an independent running tally must equal the sum of the entries.";

export class MeterAR3 extends Meter {
  readonly tags: string[] = [];
  scope = "workspace";
  #override: LedgerComponentAR3 | null = null;

  override charge(component: LedgerComponentAR3 | LedgerComponent, actor: string, label: string, totalOps: number, memoryOps: number): LedgerEntry {
    const booked = (this.#override ?? component) as LedgerComponent;
    if (!(LEDGER_COMPONENTS_AR3 as readonly string[]).includes(booked)) throw new Error(`component ${booked} is not an AR-3 ledger component`);
    const entry = super.charge(booked, actor, label, totalOps, memoryOps);
    this.tags.push(this.scope);
    return entry;
  }

  /** Book every charge made inside `run` as fault-recovery. */
  recovering<T>(run: () => T): T {
    const previous = this.#override;
    this.#override = "fault-recovery";
    try {
      return run();
    } finally {
      this.#override = previous;
    }
  }
}

export type Sum = { totalOps: number; memoryOps: number; numerator: number };
const add = (items: readonly LedgerEntry[]): Sum => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });

/** Scope tags are "one-time evidence", "probes", or "q<repeat>/<slot>". */
export const repeatOfTag = (tag: string): number | null => { const m = /^q(\d+)\//.exec(tag); return m ? Number(m[1]) : null; };

export function summarizeAR3(meter: MeterAR3, repeats: number) {
  const entries = meter.entries;
  const tags = [...new Set(meter.tags)];
  const byRepeat = Array.from({ length: repeats }, (_, k) => ({ repeat: k + 1, ...add(entries.filter((_, index) => repeatOfTag(meter.tags[index]!) === k + 1)) }));
  return {
    byComponent: LEDGER_COMPONENTS_AR3.map((component) => ({ component, ...add(entries.filter((item) => item.component === component)) })),
    byActor: [...new Set(entries.map((item) => item.actor))].map((actor) => ({ actor, ...add(entries.filter((item) => item.actor === actor)) })),
    byTag: tags.map((tag) => ({ tag, ...add(entries.filter((_, index) => meter.tags[index] === tag)) })),
    byRepeat,
    unscoped: add(entries.filter((_, index) => repeatOfTag(meter.tags[index]!) === null)),
    byRepeatComponent: Array.from({ length: repeats }, (_, k) => ({ repeat: k + 1, components: Object.fromEntries(LEDGER_COMPONENTS_AR3.map((component) => [component, add(entries.filter((item, index) => item.component === component && repeatOfTag(meter.tags[index]!) === k + 1)).numerator])) })),
    total: add(entries),
    tally: meter.tally(),
    entries: entries.length,
  };
}
