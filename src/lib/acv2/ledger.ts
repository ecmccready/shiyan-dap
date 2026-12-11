/**
 * ACV-2 — full-cost ledger. Every millisecond the engine spends on an objective is charged to one of six categories:
 * EXECUTION (the delivered strategy, including fallback execution), LEARNING (probe-scale exploration, re-measurement and
 * Virtual Silicon characterization runs whose output is not delivered), PLANNING_COORDINATION (Workspace intake, contracts,
 * planning, characterization, selection, governance and every unattributed millisecond inside the objective's outer timer),
 * VERIFICATION (certificates and equivalence checks), CONVERGENCE_CHECK (residual checks inside iterative strategies and
 * convergence bookkeeping) and MEMORY (persist, load and record). Nothing is uncharged: the ledger total of an objective
 * equals its outer wall-clock time by construction, and the residual charged as coordination is reported.
 */
export type CostCategory = "EXECUTION" | "LEARNING" | "PLANNING_COORDINATION" | "VERIFICATION" | "CONVERGENCE_CHECK" | "MEMORY";
export const COST_CATEGORIES: readonly CostCategory[] = ["EXECUTION", "LEARNING", "PLANNING_COORDINATION", "VERIFICATION", "CONVERGENCE_CHECK", "MEMORY"];

export type LedgerEntry = { readonly objectiveId: string; readonly category: CostCategory; readonly label: string; readonly ms: number };
export type Clock = () => number;

export class CostLedger {
  private rows: LedgerEntry[] = [];
  private current = "session";
  constructor(private readonly clock: Clock) {}

  now(): number {
    return this.clock();
  }
  setObjective(id: string): void {
    this.current = id;
  }
  charge(category: CostCategory, label: string, ms: number): void {
    if (!(ms >= 0) || !Number.isFinite(ms)) throw new Error(`invalid charge ${ms} for ${label}`);
    this.rows.push({ objectiveId: this.current, category, label, ms });
  }
  time<T>(category: CostCategory, label: string, fn: () => T): T {
    const t0 = this.clock();
    try {
      return fn();
    } finally {
      this.charge(category, label, this.clock() - t0);
    }
  }
  /** Run one objective under an outer timer; unattributed time is charged as PLANNING_COORDINATION "unattributed-overhead". */
  objective<T>(id: string, fn: () => T): { value: T; outerMs: number; unattributedMs: number } {
    const prev = this.current;
    this.current = id;
    const before = this.rows.length;
    const t0 = this.clock();
    try {
      const value = fn();
      const outerMs = this.clock() - t0;
      const inner = this.rows.slice(before).filter((r) => r.objectiveId === id).reduce((s, r) => s + r.ms, 0);
      const unattributedMs = Math.max(0, outerMs - inner);
      this.charge("PLANNING_COORDINATION", "unattributed-overhead", unattributedMs);
      return { value, outerMs: Math.max(outerMs, inner), unattributedMs };
    } finally {
      this.current = prev;
    }
  }
  entries(): readonly LedgerEntry[] {
    return this.rows;
  }
  totalFor(objectiveId: string): number {
    return this.rows.filter((r) => r.objectiveId === objectiveId).reduce((s, r) => s + r.ms, 0);
  }
  byCategory(objectiveId?: string): Record<CostCategory, number> {
    const out: Record<CostCategory, number> = { EXECUTION: 0, LEARNING: 0, PLANNING_COORDINATION: 0, VERIFICATION: 0, CONVERGENCE_CHECK: 0, MEMORY: 0 };
    for (const r of this.rows) if (objectiveId === undefined || r.objectiveId === objectiveId) out[r.category] += r.ms;
    return out;
  }
}
