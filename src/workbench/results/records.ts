/**
 * TRC-1 + ACVR-2 — W5 Workbench results: the evidence records the Workbench hands to the Workspace. Run records keep
 * TRC-1's RunRecordTRC1 shape (so TRC-1's evaluateTRC1 can re-evaluate G1-G9 unchanged); the primary's ledger also
 * carries its decision tally and predicted-vs-actual record.
 */
import type { DeterministicTRC1, LoadEvidenceTRC1, ProbeTRC1, RoundTRC1, RunRecordTRC1 } from "@/engine/trc1";
import type { DecisionTallyACVR2 } from "@/engine/acvr2/engine-acvr2";
import type { LedgerEntryACVR2 } from "@/workspace/economics/ledger";
import type { AuditEntryACVR2 } from "@/workspace/audit/audit-trail";
import type { PredictionRecordACVR2 } from "@/workspace/oversight/oversight";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";

export type PolicyProbeACVR2 = { readonly group: "policy-memory"; readonly name: string; readonly pass: boolean; readonly detail?: string };
export type PolicyLoadACVR2 = { readonly ok: boolean; readonly reasons: string[]; readonly events: number; readonly head: string };
export type PhaseRawACVR2 = {
  readonly phase: string; readonly runs: RunRecordTRC1[]; readonly rounds: RoundTRC1[]; readonly price: number; readonly load: LoadEvidenceTRC1; readonly journalHeadEnd: string; readonly probes: ProbeTRC1[];
  readonly policyLoad: PolicyLoadACVR2; readonly policyHeadEnd: string; readonly policyKindsEnd: Record<string, number>; readonly policyMerkleEnd: string; readonly policyId: string;
  readonly ledger: LedgerEntryACVR2[]; readonly audit: AuditEntryACVR2[]; readonly predictions: PredictionRecordACVR2[]; readonly refinedModelEnd: CostModelACVR2 | null;
  readonly relearnAvoided: number; readonly relearns: number; readonly driftFlags: number; readonly decisionOrderFlips: number; readonly policyProbes: PolicyProbeACVR2[];
  readonly decisions: DecisionTallyACVR2;
};
export type DeterministicACVR2 = DeterministicTRC1 & { readonly decisions: Record<string, number> | null };
