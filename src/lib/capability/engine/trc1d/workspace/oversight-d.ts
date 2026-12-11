/**
 * TRC-1 + ACVR-2 Amendment D — Workspace oversight with D3 structure-class prediction refinement. #113's
 * OversightACVR2 is imported read-only and extended: it still records every predicted-vs-actual pair, flags drift and
 * counts decision-order flips; only the refined model handed to the engine changes. D3 (protocol-d.ts D3_RULE): for a
 * workload of structure class c, refined = frozen x k with k = exp(S_c / (n_c + REFINE_SHRINKAGE_D)), S_c and n_c the
 * sum and count of log(actual / frozen) over EARLIER completed primary workloads of class c. Prediction only.
 */
import { OversightACVR2 } from "@/workspace/oversight/oversight";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";
import { scaledModelC } from "@/lib/capability/engine/trc1c/workspace/oversight-c";
import { structureClassD } from "../protocol-d";

export const REFINE_SHRINKAGE_D = 4;
export type RefineEntryD = { readonly cls: string; readonly logRatio: number };

/** D3's factor for a class given the earlier history (oldest first). */
export function factorD(history: readonly RefineEntryD[], cls: string, shrinkage = REFINE_SHRINKAGE_D): number {
  let s = 0, n = 0;
  for (const h of history) if (h.cls === cls) { s += h.logRatio; n += 1; }
  return Math.exp(s / (n + shrinkage));
}

export class OversightD extends OversightACVR2 {
  /** log(actual / frozen-predicted) of completed primary workloads with their structure class, oldest first (carried across restarts). */
  history: RefineEntryD[] = [];
  lastFactor = 1;
  /** The refined model for workload `workload`, computed from earlier workloads only. */
  refinedForWorkload(frozen: CostModelACVR2, workload: string): CostModelACVR2 {
    this.lastFactor = factorD(this.history, structureClassD(workload));
    return scaledModelC(frozen, this.lastFactor);
  }
  override observe(workload: string, frozen: CostModelACVR2, p: PredictionACVR2): void {
    super.observe(workload, frozen, p);
    if (p.frozenNs > 0 && p.actualNs > 0 && Number.isFinite(Math.log(p.actualNs / p.frozenNs))) this.history.push({ cls: structureClassD(workload), logRatio: Math.log(p.actualNs / p.frozenNs) });
    this.refined = scaledModelC(frozen, factorD(this.history, structureClassD(workload)));
  }
}
