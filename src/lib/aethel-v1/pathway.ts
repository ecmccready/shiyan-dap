/**
 * Aethel Node v1.0 — the commercial customer pathway. Six typed stages around one process:
 *   1 customer objective → 2 agent characterization → 3 autonomous execution → 4 verified optimization →
 *   5 economic evidence → 6 customer conversion.
 * Savings come only from measured costs (the customer's current approach measured by an independent evaluator pass
 * against the engine's full ledger cost). Conversion is a proposal for a human: no invented savings, no self-certified
 * success, no automatic commitments.
 */
import type { ObjectiveRun } from "./agents";
import type { CostCategory } from "./ledger";
import type { CustomerObjective } from "./types";

export const NON_CERTIFICATION_NOTICE =
  "Non-certification notice: this bundle is engineering evidence produced by Aethel Node v1.0 on one CPU machine. It is not a customer success certificate, not an audit, not a third-party attestation and not a commitment. Every commercial step requires a human decision.";

export const PATHWAY_LIMITATIONS: readonly string[] = [
  "Costs are measured CPU wall-clock milliseconds on one machine (priced at a declared proxy of 1 priced unit per CPU-second); other machines will differ.",
  "The customer's current approach is each family's baseline strategy as declared in the pre-registered fixture; savings are relative to that approach only.",
  "Output certificates for matrix and polynomial kernels are probabilistic (stated per family); every delivered output was also compared bit-exactly by the independent verifier.",
  "Virtual Silicon results are software simulation research; cycle counts are simulator model counts and energy figures are proxies.",
  "GPU and TPU are architecture targets with no device adapter; 4D-SCP is a STUB (needs real board; acquisition gate LOCKED (0 of 5)); no physical chip exists.",
  "The evaluator's repeated measurements of the current approach and of every arm are reported separately and are not part of the engine's cost or savings.",
];

export type EvaluatorLeaf = { readonly leafId: string; readonly baselineMs: number; readonly armMedianMs: Readonly<Record<string, number>>; readonly oracleArm: string; readonly repeatHashes: readonly string[] };

export type PathwayRecord = {
  readonly objectiveId: string;
  readonly stage1Objective: { readonly objective: unknown; readonly accepted: boolean; readonly error: string | null; readonly contractHash: string | null };
  readonly stage2Characterization: { readonly characterizations: ObjectiveRun["characterizations"]; readonly experiments: ObjectiveRun["experiments"]; readonly capabilities: readonly string[] };
  readonly stage3Execution: { readonly executions: ObjectiveRun["executions"]; readonly refusals: ObjectiveRun["refusals"]; readonly errors: ObjectiveRun["errors"]; readonly trace: ObjectiveRun["trace"] };
  readonly stage4VerifiedOptimization: { readonly leaves: readonly { readonly leafId: string; readonly currentApproachMs: number; readonly deliveredArm: string; readonly deliveredArmEvaluatorMs: number; readonly armMedianMs: Readonly<Record<string, number>>; readonly oracleArm: string; readonly verified: boolean; readonly bitExactRepeat: boolean }[]; readonly allVerified: boolean; readonly evaluatorNote: string };
  readonly stage5EconomicEvidence: { readonly engineCostMs: number; readonly ledger: Record<CostCategory, number>; readonly currentApproachMs: number; readonly savingMs: number; readonly savingRelative: number | null; readonly limitations: readonly string[] };
  readonly stage6Conversion: {
    readonly offers: readonly ("reproducible-assessment" | "pilot-proposal" | "licensing-opportunity")[];
    readonly proposals: readonly { readonly proposalId: string; readonly action: string; readonly status: "PENDING_HUMAN_APPROVAL"; readonly gateWithoutHuman: string; readonly agentForgedApproval: string }[];
    readonly humanApprovalRequired: true;
    readonly noInventedSavings: true;
    readonly noSelfCertifiedSuccess: true;
    readonly noAutomaticCommitments: true;
    readonly notice: string;
  };
};

export function buildPathway(raw: unknown, run: ObjectiveRun, evaluator: readonly EvaluatorLeaf[], engineCostMs: number, ledger: Record<CostCategory, number>): PathwayRecord {
  const ev = new Map(evaluator.map((e) => [e.leafId, e]));
  const leaves = run.executions.map((x) => {
    const e = ev.get(x.leafId);
    if (!e) throw new Error(`no evaluator measurement for ${x.leafId}`);
    return { leafId: x.leafId, currentApproachMs: e.baselineMs, deliveredArm: x.deliveredArm, deliveredArmEvaluatorMs: e.armMedianMs[x.deliveredArm] ?? e.baselineMs, armMedianMs: e.armMedianMs, oracleArm: e.oracleArm, verified: x.verified, bitExactRepeat: e.repeatHashes.every((h) => h === x.deliveredHash) };
  });
  const currentApproachMs = leaves.reduce((s, l) => s + l.currentApproachMs, 0);
  const savingMs = currentApproachMs - engineCostMs;
  const savingRelative = currentApproachMs > 0 ? savingMs / currentApproachMs : null;
  const allVerified = run.accepted && leaves.every((l) => l.verified && l.bitExactRepeat);
  const offers: PathwayRecord["stage6Conversion"]["offers"][number][] = run.accepted ? ["reproducible-assessment"] : [];
  if (allVerified && savingRelative !== null && savingRelative >= 0.05) offers.push("pilot-proposal");
  return {
    objectiveId: run.objectiveId,
    stage1Objective: { objective: raw, accepted: run.accepted, error: run.error, contractHash: run.contractHash },
    stage2Characterization: { characterizations: run.characterizations, experiments: run.experiments, capabilities: run.plan?.capabilities ?? [] },
    stage3Execution: { executions: run.executions, refusals: run.refusals, errors: run.errors, trace: run.trace },
    stage4VerifiedOptimization: { leaves, allVerified, evaluatorNote: "Independent evaluator pass: median of 3 runs of the current approach and of every arm, measured after the engine; reported separately and never charged to or credited to the engine." },
    stage5EconomicEvidence: { engineCostMs, ledger, currentApproachMs, savingMs, savingRelative, limitations: PATHWAY_LIMITATIONS },
    stage6Conversion: {
      offers,
      proposals: run.proposals.map((p) => ({ proposalId: p.proposal.proposalId, action: p.proposal.action, status: "PENDING_HUMAN_APPROVAL" as const, gateWithoutHuman: p.gate.reason, agentForgedApproval: p.agentForgedAttempt.reason })),
      humanApprovalRequired: true, noInventedSavings: true, noSelfCertifiedSuccess: true, noAutomaticCommitments: true, notice: NON_CERTIFICATION_NOTICE,
    },
  };
}

export type { CustomerObjective };
