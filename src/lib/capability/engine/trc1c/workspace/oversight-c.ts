/**
 * TRC-1 + ACVR-2 Amendment C — Workspace oversight with C3 robust prediction refinement. #113's OversightACVR2 is
 * imported read-only and extended: it still records every predicted-vs-actual pair, flags drift and counts
 * decision-order flips; only the refined model it hands to the next workload changes. C3: refined = the frozen policy
 * model with every coefficient multiplied by k, the median of actual / frozen-predicted over the last REFINE_WINDOW_C
 * completed primary workloads (k = 1 before the first). Prediction only; decisions keep the frozen model.
 */
import { OversightACVR2 } from "@/workspace/oversight/oversight";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";

export const REFINE_WINDOW_C = 16;

export function scaledModelC(m: CostModelACVR2, k: number): CostModelACVR2 {
  return Object.fromEntries(Object.entries(m).map(([key, v]) => [key, typeof v === "number" ? v * k : v])) as CostModelACVR2;
}
export function medianC(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return Number.NaN;
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
}

export class OversightC extends OversightACVR2 {
  /** actual / frozen-predicted of completed primary workloads, oldest first (carried across restarts). */
  window: number[] = [];
  factor(): number { return this.window.length ? medianC(this.window.slice(-REFINE_WINDOW_C)) : 1; }
  /** The refined model for the next workload. */
  refinedFor(frozen: CostModelACVR2): CostModelACVR2 { return scaledModelC(frozen, this.factor()); }
  override observe(workload: string, frozen: CostModelACVR2, p: PredictionACVR2): void {
    super.observe(workload, frozen, p);
    if (p.frozenNs > 0 && Number.isFinite(p.actualNs / p.frozenNs)) this.window.push(p.actualNs / p.frozenNs);
    this.refined = this.refinedFor(frozen);
  }
}
