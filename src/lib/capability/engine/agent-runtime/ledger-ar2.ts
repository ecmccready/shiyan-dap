/**
 * AR-2 ledger: the AR-1 Meter (same pricing: numerator = totalOps + 2 x memoryOps, memory ops counted inside total ops)
 * with the AR-2 components and a per-entry workload tag. Charges made by unchanged AR-1 functions (retention, recall,
 * receipt exchange, tamper probe) land in the same ledger; inside a fault-recovery scope they are booked as fault-recovery.
 */
import { Meter, type LedgerEntry } from "./runtime-ar1";
import type { LedgerComponent } from "./runtime-ar1";

export const LEDGER_COMPONENTS_AR2 = ["dispatch", "decision", "learning", "delegation", "coordination", "execution", "verification", "memory-write", "memory-read", "fault-recovery", "refusal"] as const;
export type LedgerComponentAR2 = (typeof LEDGER_COMPONENTS_AR2)[number];

export const COST_RULE_AR2 =
  "One ledger per arm. Every charge is a pair (totalOps, memoryOps) with memoryOps counted inside totalOps, priced exactly as in V1.4 and AR-1: numerator = 1 x totalOps + 2 x memoryOps (proxy, not market price). Components: dispatch (order headers and permission gates), decision (evidence verification, plan replays, pricing, corrections, compares), learning (reading and updating the learning state), delegation (Workspace A load reads, permission scans, assignment writes, load updates), coordination (receipts through sealed Level 1 units), execution (the driver's measured numerator of the chosen arm), verification (the declared symmetric method plus the audits of memory records), memory-write and memory-read (the existing .self() store), fault-recovery (lost work of a failed attempt, reassignment, re-reads after a rejected record), refusal (declared probes and private-read attempts). An independent running tally must equal the sum of the entries.";

export class MeterAR2 extends Meter {
  readonly tags: string[] = [];
  scope = "workspace";
  #override: LedgerComponentAR2 | null = null;

  override charge(component: LedgerComponentAR2 | LedgerComponent, actor: string, label: string, totalOps: number, memoryOps: number): LedgerEntry {
    const booked = (this.#override ?? component) as LedgerComponent;
    if (!(LEDGER_COMPONENTS_AR2 as readonly string[]).includes(booked)) throw new Error(`component ${booked} is not an AR-2 ledger component`);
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

type Sum = { totalOps: number; memoryOps: number; numerator: number };
const add = (items: readonly LedgerEntry[]): Sum => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });

export function summarizeAR2(meter: MeterAR2) {
  const entries = meter.entries;
  const tags = [...new Set(meter.tags)];
  return {
    byComponent: LEDGER_COMPONENTS_AR2.map((component) => ({ component, ...add(entries.filter((item) => item.component === component)) })),
    byActor: [...new Set(entries.map((item) => item.actor))].map((actor) => ({ actor, ...add(entries.filter((item) => item.actor === actor)) })),
    byTag: tags.map((tag) => ({ tag, ...add(entries.filter((_, index) => meter.tags[index] === tag)) })),
    total: add(entries),
    tally: meter.tally(),
    entries: entries.length,
  };
}
