/**
 * Aethel Node v1.0 — Workbench B hand-off helper (isomorphic). Workspace A hands over a serialized objective contract;
 * Workbench B verifies its hash, runs Agents A–D on the CPU substrate and returns a hashed result contract for Workspace A
 * to verify. Memory is per instance and ephemeral (a sandbox, not acceptance evidence). Every governed action comes back
 * PENDING_HUMAN_APPROVAL: the helper never commits, spends or deploys. The /workbench/workspace section uses it in the
 * browser; the acceptance drive exercises the same contracts in Node.
 */
import { runObjective } from "./agents";
import { makeRegistry } from "./compute-abstraction";
import { AethelDecisionEngine } from "./decision-engine";
import { acceptAtWorkbenchB, serializeContract } from "./handoff";
import { CostLedger, type CostCategory } from "./ledger";
import { VerifiedMemory } from "./memory";
import { CostPredictor } from "./prediction";
import { ENGINE_CONFIG_BASE } from "./acv1-protocol";
import { leavesOf } from "./fixtures";

export const WORKBENCH_B_MAX_CONTRACT_BYTES = 64 * 1024;
export const WORKBENCH_B_MAX_LEAVES = 16;

export type WorkbenchBResponse = {
  readonly ok: boolean;
  readonly error: string | null;
  readonly resultContract: string | null;
  readonly trace: readonly { readonly hop: number; readonly agent: string; readonly action: string; readonly traceId: string }[];
  readonly executions: readonly { readonly leafId: string; readonly mode: string; readonly deliveredArm: string; readonly substrate: string; readonly verified: boolean; readonly fallback: boolean }[];
  readonly refusals: readonly { readonly substrate: string; readonly code: string; readonly timingMs: null; readonly message: string }[];
  readonly experiments: readonly { readonly substrate: string; readonly executed: boolean; readonly evidenceClass: string; readonly bitExactVsCpu: boolean | null; readonly boundary: string }[];
  readonly proposals: readonly { readonly proposalId: string; readonly action: string; readonly allowed: boolean; readonly status: "PENDING_HUMAN_APPROVAL" }[];
  readonly ledgerMs: Readonly<Record<CostCategory, number>> | null;
};

const refused = (error: string): WorkbenchBResponse => ({ ok: false, error, resultContract: null, trace: [], executions: [], refusals: [], experiments: [], proposals: [], ledgerMs: null });

export class WorkbenchB {
  readonly engine: AethelDecisionEngine;
  constructor(environment: string) {
    this.engine = new AethelDecisionEngine(new VerifiedMemory(), new CostLedger(), makeRegistry(() => globalThis.performance.now()), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment });
  }

  handle(contractText: string): WorkbenchBResponse {
    if (contractText.length > WORKBENCH_B_MAX_CONTRACT_BYTES) return refused("contract too large");
    const accepted = acceptAtWorkbenchB(contractText);
    if (!accepted.ok) return refused(accepted.error);
    const objective = accepted.value.objective;
    if (objective.workload && typeof objective.workload === "object" && leavesOf("handoff", objective.workload).length > WORKBENCH_B_MAX_LEAVES) return refused(`at most ${WORKBENCH_B_MAX_LEAVES} leaves per hand-off`);
    const e = this.engine;
    const run = e.ledger.objective(objective.objectiveId, () => runObjective(e, objective)).value;
    if (run.accepted && run.contractHash !== accepted.value.contractHash) return refused("re-issued contract hash differs");
    return {
      ok: run.accepted,
      error: run.error,
      resultContract: run.resultContract ? serializeContract(run.resultContract) : null,
      trace: run.trace,
      executions: run.executions.map((x) => ({ leafId: x.leafId, mode: x.decision.mode, deliveredArm: x.deliveredArm, substrate: x.substrateExecuted, verified: x.verified, fallback: x.fallback !== null })),
      refusals: run.refusals.map((r) => ({ substrate: r.substrate, code: r.code, timingMs: r.timingMs, message: r.message })),
      experiments: run.experiments.map((x) => ({ substrate: x.substrate, executed: x.executed, evidenceClass: x.evidenceClass, bitExactVsCpu: x.simulationBitExactVsCpu, boundary: x.boundary })),
      proposals: run.proposals.map((p) => ({ proposalId: p.proposal.proposalId, action: p.proposal.action, allowed: p.gate.allowed, status: "PENDING_HUMAN_APPROVAL" as const })),
      ledgerMs: e.ledger.byCategory(run.objectiveId),
    };
  }
}
