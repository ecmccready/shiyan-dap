/**
 * TRC-1 + ACVR-2 Amendment G — Workspace oversight: #117's E3 refinement (OversightE, its factor and its hyperparameters,
 * imported read-only from #117's sealed oversight-e.ts and pinned byte-identical; no swap, no re-selection, no tuning of
 * E3) with G4, a pre-registered acceptance threshold in front of it (owner direction t156u): the refinement is used for a
 * workload only when E3's correction is at least G4_MIN_ABS_LOG_FACTOR in log terms; otherwise the frozen prediction is
 * kept exactly. The frozen model is never changed. Prediction only (decisions use the frozen model, as before).
 */
export { OversightE as OversightG, factorE as factorG, logFactorE as logFactorG, REFINE_LENGTH_RIDGE_E as REFINE_LENGTH_RIDGE_G, REFINE_MEDIAN_SHRINKAGE_E as REFINE_MEDIAN_SHRINKAGE_G, type RefineEntryE as RefineEntryG } from "@/lib/capability/engine/trc1e/workspace/oversight-e";
import { OversightE, factorE } from "@/lib/capability/engine/trc1e/workspace/oversight-e";
import { scaledModelC } from "@/lib/capability/engine/trc1c/workspace/oversight-c";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";

/** G4: E3's refinement is accepted for a workload only if its log correction is at least this large (about 5%); otherwise the frozen prediction is kept exactly. */
export const G4_MIN_ABS_LOG_FACTOR = 0.05;
/** G4 acceptance applied to E3's factor (E3's factor itself is #117's factorE, unchanged). */
export function acceptedFactorG(rawFactor: number): { factor: number; accepted: boolean } {
  const accepted = Math.abs(Math.log(rawFactor)) >= G4_MIN_ABS_LOG_FACTOR;
  return { factor: accepted ? rawFactor : 1, accepted };
}
/**
 * OversightE (unchanged history, drift flags and decision-order counts) with G4's acceptance threshold in front of the
 * refined model it hands to the engine for prediction. E3's history still records log(actual / frozen) of every workload.
 */
export class OversightRefineControlG extends OversightE {
  rawFactor = 1;
  lastAccepted = false;
  accepted = 0;
  rejected = 0;
  acceptance: { workload: string; rawFactor: number; accepted: boolean }[] = [];
  refinedForWorkload(frozen: CostModelACVR2, L: number): CostModelACVR2 {
    this.rawFactor = factorE(this.history, L);
    const a = acceptedFactorG(this.rawFactor);
    this.lastFactor = a.factor;
    this.lastAccepted = a.accepted;
    return scaledModelC(frozen, a.factor);
  }
  noteAcceptance(workload: string): void {
    const accepted = this.lastAccepted;
    this.acceptance.push({ workload, rawFactor: this.rawFactor, accepted });
    if (accepted) this.accepted += 1; else this.rejected += 1;
  }
  observeE(workload: string, L: number, frozen: CostModelACVR2, p: PredictionACVR2): void {
    super.observeE(workload, L, frozen, p);
    this.refined = scaledModelC(frozen, acceptedFactorG(factorE(this.history, L)).factor);
  }
}
