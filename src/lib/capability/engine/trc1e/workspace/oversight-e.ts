/**
 * TRC-1 + ACVR-2 Amendment E — Workspace oversight with E3 causal global-bias prediction refinement. #113's
 * OversightACVR2 is imported read-only and extended: it still records every predicted-vs-actual pair, flags drift and
 * counts decision-order flips; only the refined model handed to the engine changes. E3 (protocol-e.ts E3_RULE): refined =
 * frozen x exp(g + b), g the shrunk running median of EARLIER workloads' log(actual / frozen), b an online ridge slope on
 * length. Prediction only.
 */
import { OversightACVR2 } from "@/workspace/oversight/oversight";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";
import { scaledModelC } from "@/lib/capability/engine/trc1c/workspace/oversight-c";

export const REFINE_MEDIAN_SHRINKAGE_E = 8;
export const REFINE_LENGTH_RIDGE_E = 20;
export type RefineEntryE = { readonly workload: string; readonly L: number; readonly logRatio: number };

const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
/** E3's log factor for a workload of length L given the earlier history (oldest first). */
export function logFactorE(history: readonly RefineEntryE[], L: number): { g: number; b: number } {
  const n = history.length;
  if (n === 0) return { g: 0, b: 0 };
  const xs = history.map((h) => h.logRatio);
  const g = (median(xs) * n) / (n + REFINE_MEDIAN_SHRINKAGE_E);
  if (n < 3) return { g, b: 0 };
  const Lm = history.reduce((s, h) => s + h.L, 0) / n;
  let sxy = 0, sxx = 0;
  for (const h of history) { sxy += (h.L - Lm) * (h.logRatio - g); sxx += (h.L - Lm) ** 2; }
  return { g, b: (sxy / (sxx + REFINE_LENGTH_RIDGE_E)) * (L - Lm) };
}
export function factorE(history: readonly RefineEntryE[], L: number): number { const f = logFactorE(history, L); return Math.exp(f.g + f.b); }

export class OversightE extends OversightACVR2 {
  /** log(actual / frozen-predicted) of completed primary workloads with their length, oldest first (carried across restarts). */
  history: RefineEntryE[] = [];
  lastFactor = 1;
  /** The refined model for a workload of length L, computed from earlier workloads only. */
  refinedForWorkload(frozen: CostModelACVR2, L: number): CostModelACVR2 {
    this.lastFactor = factorE(this.history, L);
    return scaledModelC(frozen, this.lastFactor);
  }
  observeE(workload: string, L: number, frozen: CostModelACVR2, p: PredictionACVR2): void {
    super.observe(workload, frozen, p);
    if (p.frozenNs > 0 && p.actualNs > 0 && Number.isFinite(Math.log(p.actualNs / p.frozenNs))) this.history.push({ workload, L, logRatio: Math.log(p.actualNs / p.frozenNs) });
    this.refined = scaledModelC(frozen, factorE(this.history, L));
  }
}
