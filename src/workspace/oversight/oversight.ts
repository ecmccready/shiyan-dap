/**
 * TRC-1 + ACVR-2 — W5 Workspace oversight (control plane). Supervises the Workbench: approves, serves, refreshes and
 * invalidates policies (W3), tracks predicted vs actual cost per workload (W2), refines the session cost model from
 * measured execution (learning from previous execution costs) and flags drift, charging every supervisory cost to the
 * ledger and recording every act in the audit trail. It never executes workload arithmetic itself.
 */
import { PolicyMemoryACVR2, policyIdACVR2, type CostModelACVR2, type PolicyBodyACVR2 } from "@/engine/memory/policy-memory";
import { refineCostModelACVR2, sameDecisionOrderACVR2 } from "@/engine/acvr2/cost-model";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";
import type { AuditTrailACVR2 } from "@/workspace/audit/audit-trail";

export type PredictionRecordACVR2 = { readonly workload: string; readonly frozenNs: number; readonly refinedNs: number; readonly actualNs: number; readonly ratioRefined: number; readonly ratioFrozen: number };
export const DRIFT_RATIO_ACVR2 = 2;
export const DRIFT_RUN_ACVR2 = 3;

export class OversightACVR2 {
  readonly memory: PolicyMemoryACVR2;
  readonly audit: AuditTrailACVR2;
  refined: CostModelACVR2 | null = null;
  readonly predictions: PredictionRecordACVR2[] = [];
  relearnAvoided = 0;
  relearns = 0;
  driftFlags = 0;
  decisionOrderFlips = 0;
  private driftRun = 0;
  constructor(memory: PolicyMemoryACVR2, audit: AuditTrailACVR2) { this.memory = memory; this.audit = audit; }

  approve(body: PolicyBodyACVR2): string {
    const id = policyIdACVR2(body);
    this.memory.append("APPROVE", id, `approved v${body.version} tau=${body.tau}`);
    this.audit.record("workspace", "APPROVE", id, `v${body.version}`);
    return id;
  }

  /**
   * Obtain the established decision for this contract and grid. If a valid approved policy exists it is returned and the
   * relearn is avoided (counted); only when none exists is relearn() called (counted; its cost is the caller's to charge).
   */
  obtain(contractId: string, grid: readonly number[], relearn: () => PolicyBodyACVR2): { id: string; body: PolicyBodyACVR2; relearned: boolean } {
    const have = this.memory.servable(contractId, grid);
    if (have) { this.relearnAvoided += 1; this.audit.record("workspace", "REUSE_POLICY", have.id, "established decision found; no relearning"); return { ...have, relearned: false }; }
    this.relearns += 1;
    const body = relearn();
    const id = policyIdACVR2(body);
    this.memory.append(body.supersedes ? "REFRESH" : "CREATE", id, `relearned v${body.version}`, body);
    this.audit.record("workspace", "RELEARN", id, `v${body.version}`);
    this.approve(body);
    return { id, body, relearned: true };
  }

  /** Serve the policy to one workload (journaled SERVE); null when no valid policy exists (the workload is then ABSTAINed, never a success). */
  serve(workload: string, contractId: string, grid: readonly number[]): { id: string; body: PolicyBodyACVR2 } | null {
    const have = this.memory.servable(contractId, grid);
    if (!have) { this.audit.record("workspace", "NO_POLICY", workload); return null; }
    this.memory.append("SERVE", have.id, workload);
    this.relearnAvoided += 1;
    if (!this.refined) this.refined = have.body.costModel;
    return have;
  }

  invalidate(id: string, reason: string): void {
    this.memory.append("INVALIDATE", id, reason);
    this.audit.record("workspace", "INVALIDATE", id, reason);
  }

  /** Predicted vs actual for one workload; refine the session model from its measured phases; flag drift (DRIFT_RUN_ACVR2 workloads in a row off by more than DRIFT_RATIO_ACVR2×). */
  observe(workload: string, frozen: CostModelACVR2, p: PredictionACVR2): void {
    const ratioRefined = p.refinedNs > 0 ? p.actualNs / p.refinedNs : Number.NaN;
    const ratioFrozen = p.frozenNs > 0 ? p.actualNs / p.frozenNs : Number.NaN;
    this.predictions.push({ workload, frozenNs: p.frozenNs, refinedNs: p.refinedNs, actualNs: p.actualNs, ratioRefined, ratioFrozen });
    const q = (a: number, b: number) => (b > 0 ? a / b : Number.NaN);
    const before = this.refined ?? frozen;
    this.refined = refineCostModelACVR2(before, { compose: q(p.phases.compose, p.predictedPhases.compose), fold: q(p.phases.fold, p.predictedPhases.fold), reconstruct: q(p.phases.reconstruct, p.predictedPhases.reconstruct), memory: q(p.phases.memory, p.predictedPhases.memory) });
    if (!sameDecisionOrderACVR2(frozen, this.refined)) { this.decisionOrderFlips += 1; this.audit.record("workspace", "DECISION_ORDER_FLIP", workload, "refined model would order candidates differently; policy refresh recommended (not applied mid-sequence)"); }
    const off = Number.isFinite(ratioRefined) && (ratioRefined > DRIFT_RATIO_ACVR2 || ratioRefined < 1 / DRIFT_RATIO_ACVR2);
    this.driftRun = off ? this.driftRun + 1 : 0;
    if (this.driftRun >= DRIFT_RUN_ACVR2) { this.driftFlags += 1; this.driftRun = 0; this.audit.record("workspace", "DRIFT", workload, `actual/predicted ${ratioRefined.toFixed(3)}`); }
  }
}
