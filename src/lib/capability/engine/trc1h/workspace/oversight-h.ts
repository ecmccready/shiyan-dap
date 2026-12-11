/**
 * TRC-1 + ACVR-2 Amendment H — Workspace oversight with H1, the process-aware hierarchical prediction refinement
 * (protocol-h.ts H1_RULE). #117's OversightE (history, drift flags, decision-order counts) and its length slope
 * (logFactorE(...).b, ridge 20) are imported read-only and unchanged; only the bias term handed to the engine changes:
 * refined = frozen x exp(g + p + b), g the globally shrunk median of earlier log(actual / frozen), p the same-process
 * deviation shrunk by the number of same-process workloads. The frozen model is never changed. Prediction only.
 */
import { OversightE, logFactorE, type RefineEntryE } from "@/lib/capability/engine/trc1e/workspace/oversight-e";
import { scaledModelC } from "@/lib/capability/engine/trc1c/workspace/oversight-c";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";

/** H1's shrinkage of the global median (n / (n + 64)). */
export const H1_GLOBAL_SHRINKAGE = 64;
/** H1's shrinkage of the same-process deviation (m / (m + 16)). */
export const H1_PROCESS_SHRINKAGE = 16;
export type RefineEntryH = RefineEntryE & { readonly process?: string };

const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
/** H1's log factor for a workload of length L in process `process`, from the earlier history only (oldest first). */
export function logFactorH(history: readonly RefineEntryH[], L: number, process: string): { g: number; p: number; b: number; m: number } {
  const n = history.length;
  if (n === 0) return { g: 0, p: 0, b: 0, m: 0 };
  const all = median(history.map((h) => h.logRatio));
  const g = (all * n) / (n + H1_GLOBAL_SHRINKAGE);
  const same = history.filter((h) => h.process === process).map((h) => h.logRatio);
  const m = same.length;
  const p = m > 0 ? ((median(same) - all) * m) / (m + H1_PROCESS_SHRINKAGE) : 0;
  const b = logFactorE(history, L).b; // #117's ridge slope on length, unchanged
  return { g, p, b, m };
}
export function factorH(history: readonly RefineEntryH[], L: number, process: string): number { const f = logFactorH(history, L, process); return Math.exp(f.g + f.p + f.b); }

/** OversightE with H1's refined model (history entries carry the process they were observed in). */
export class OversightProcessH extends OversightE {
  declare history: RefineEntryH[];
  /** The fresh-process phase this oversight instance runs in (P2a, P2b, P4, P5, P6 or P3). */
  process = "none";
  records: { workload: string; process: string; g: number; p: number; b: number; m: number; factor: number }[] = [];
  refinedForWorkload(frozen: CostModelACVR2, L: number): CostModelACVR2 {
    const f = logFactorH(this.history, L, this.process);
    this.lastFactor = Math.exp(f.g + f.p + f.b);
    this.pending = f;
    return scaledModelC(frozen, this.lastFactor);
  }
  private pending: { g: number; p: number; b: number; m: number } = { g: 0, p: 0, b: 0, m: 0 };
  noteRefinement(workload: string): void {
    this.records.push({ workload, process: this.process, ...this.pending, factor: this.lastFactor });
  }
  observeE(workload: string, L: number, frozen: CostModelACVR2, p: PredictionACVR2): void {
    const before = this.history.length;
    super.observeE(workload, L, frozen, p);
    if (this.history.length > before) this.history[this.history.length - 1] = { ...this.history[this.history.length - 1]!, process: this.process };
    this.refined = scaledModelC(frozen, factorH(this.history, L, this.process));
  }
}
