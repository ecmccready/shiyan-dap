/**
 * AR-6: the DECLARED mapping of the Workspace A sub-agents A1, A2 and A3 onto existing Workspace A code. The role
 * definitions come from src/app/agents/page.tsx: "A1 planner", "A2 executor", "A3 evaluator", and "Sub-agents are
 * capabilities of A, not separate buyers". This module writes no new planning, execution or evaluation logic. It
 * re-exports and calls existing functions. Two thin pieces are new and declared: the ROE adapter (roe-adapter-ar6.ts), and
 * the A3 record-id audit below. The audit reads which .self() records the unchanged recall admitted. It mirrors the
 * recall's own admission tests with the store's public lookup and the AR-5 decoder, so P2's decisions can be traced to
 * loaded record ids. It decides nothing.
 */
import { executeAR5 } from "./dispatch-ar5";
import { decideAR5, boundNsAR5, deriveConstantsAR5, decodeOutcomeAR5 } from "./policy-ar5";
import { InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE } from "./runtime-ar2";
import { namespaceGateAR4, NAMESPACE_RULES_AR4 } from "./runtime-ar4";
import { MeterAR3 } from "./ledger-ar3";
import { assertV10SealRejectsPrivateRead } from "../virtual-silicon/hierarchy-v10";
import { PersistentSelfStore } from "../virtual-silicon/persistent-memory-v10";
import { sha256Text } from "../hash";
import { roeCompareAR6 } from "./roe-adapter-ar6";
import type { AllocationIdAR5 } from "./dispatch-ar5";

export const ROLE_SOURCE_AR6 = "src/app/agents/page.tsx";
/** The executor agent (AR-2's agent table, unchanged) and the AR-4 namespaces AR-6 uses. */
export const EXECUTOR_AGENT_AR6 = AGENTS_AR2[0]!.id; // "agent-1"
export const PLAN_NAMESPACE_AR6 = "shared/plans/ar6";
export const EXPERIENCE_NAMESPACE_AR6 = "shared/experience/ar6";

export type MappingRowAR6 = { readonly agent: "A1" | "A2" | "A3"; readonly role: string; readonly roleText: string; readonly step: string; readonly fn: string; readonly path: string; readonly origin: string };

export const MAPPING_AR6: readonly MappingRowAR6[] = [
  { agent: "A1", role: "planner", roleText: "A1 planner — forms Ĝ and hatΔB from M and B", step: "observe", fn: "InstanceOutcomeMemoryAR5A.recallInstances", path: "src/lib/capability/engine/agent-runtime/memory-ar5a.ts", origin: "AR-5a Workspace A verified-outcome memory (instance recall)" },
  { agent: "A1", role: "planner", roleText: "A1 planner — forms Ĝ and hatΔB from M and B", step: "plan", fn: "decideAR5", path: "src/lib/capability/engine/agent-runtime/policy-ar5.ts", origin: "AR-5 Workspace A resource-selection policy" },
  { agent: "A1", role: "planner", roleText: "A1 planner — forms Ĝ and hatΔB from M and B", step: "plan (bound)", fn: "boundNsAR5", path: "src/lib/capability/engine/agent-runtime/policy-ar5.ts", origin: "AR-5 declared bound rule" },
  { agent: "A1", role: "planner", roleText: "A1 planner — forms Ĝ and hatΔB from M and B", step: "plan (constants)", fn: "deriveConstantsAR5", path: "src/lib/capability/engine/agent-runtime/policy-ar5.ts", origin: "AR-5 calibration fit (P0); re-derived from the durable medians when loaded" },
  { agent: "A2", role: "executor", roleText: "A2 executor — emits y ∈ {EXPAND, HOLD, CONTRACT} into W", step: "delegate", fn: "namespaceGateAR4 (dispatch, read of shared/plans/ar6 by agent-1) + AGENTS_AR2", path: "src/lib/capability/engine/agent-runtime/runtime-ar4.ts, runtime-ar2.ts", origin: "AR-4 namespace gate, AR-2 agent table" },
  { agent: "A2", role: "executor", roleText: "A2 executor — emits y ∈ {EXPAND, HOLD, CONTRACT} into W", step: "dispatch", fn: "executeAR5", path: "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts", origin: "AR-5 / AR-5a real CPU dispatch (Workbench B)" },
  { agent: "A3", role: "evaluator", roleText: "A3 evaluator — computes e, V, z. Does not settle money.", step: "measure + verify", fn: "executeAR5 (reference SHA-256 check) ", path: "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts", origin: "AR-5 symmetric verification" },
  { agent: "A3", role: "evaluator", roleText: "A3 evaluator — computes e, V, z. Does not settle money.", step: "ROE compare", fn: "gatedImprovement via roeCompareAR6", path: "src/lib/level4/roe.ts (read-only) via src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts", origin: "ROE (Level 4, unchanged) + declared adapter" },
  { agent: "A3", role: "evaluator", roleText: "A3 evaluator — computes e, V, z. Does not settle money.", step: "retain (write gates)", fn: "namespaceGateAR4 (memory-write of shared/experience/ar6 by workspace-A) + OutcomeMemoryAR5.write", path: "src/lib/capability/engine/agent-runtime/runtime-ar4.ts, policy-ar5.ts", origin: "AR-4 namespace gate, AR-5 write gate" },
  { agent: "A3", role: "evaluator", roleText: "A3 evaluator — computes e, V, z. Does not settle money.", step: "admission on recall", fn: "PersistentSelfStore.lookup (witness chain)", path: "src/lib/capability/engine/virtual-silicon/persistent-memory-v10.ts", origin: "V1.0 .self() store" },
  { agent: "A3", role: "evaluator", roleText: "A3 evaluator — computes e, V, z. Does not settle money.", step: "private-read refusal", fn: "assertV10SealRejectsPrivateRead", path: "src/lib/capability/engine/virtual-silicon/hierarchy-v10.ts", origin: "V1.0 seal (AR-2 probe P1)" },
];

export const MAPPING_DISCLOSURE_AR6 =
  "AR-2 to AR-4 delegate by calling a module-private function `delegate()`, which picks the least-loaded permitted agent. It is not exported, and the AR-2 to AR-4 files are frozen, so AR-6 does not call it. AR-6 has ONE executor agent (agent-1 from the unchanged AR-2 agent table). With one eligible agent, `delegate()` would return that agent. A2's delegation step is the exported AR-4 namespace gate: agent-1 must be a permitted reader of the plan namespace shared/plans/ar6. The gate is checked and timed on every integrated trial. A1/A2/A3 are capabilities of Workspace A, not separate processes.";

/** A1 plan step and A2 delegation gate (existing functions, timed by the caller). */
export function delegationGateAR6(meter: MeterAR3, label: string): string | null {
  return namespaceGateAR4(meter, "dispatch", EXECUTOR_AGENT_AR6, "read", PLAN_NAMESPACE_AR6, label);
}
/** A3 write gate: only Workspace A may write the experience namespace (AR-4 rule shared/experience/*). */
export function experienceWriteGateAR6(meter: MeterAR3, actor: string, label: string, name: string = EXPERIENCE_NAMESPACE_AR6): string | null {
  return namespaceGateAR4(meter, "memory-write", actor, "write", name, label);
}

/** Record id of a .self() receipt: sha256 over job, receipt words, and the reference prefix of the instance it was written for. */
export function recordIdAR6(job: number, receipt: readonly number[], referencePrefix: string): string {
  return sha256Text(`ar6-record|${job}|${receipt.join(",")}|${referencePrefix}`).slice(0, 16);
}

/** A3 record-id audit: which held receipts the unchanged recall admits (same tests as recallInstances, via public APIs; no side effects). */
export function admittedRecordIdsAR6(memory: InstanceOutcomeMemoryAR5A, job: number): { ids: string[]; costs: Partial<Record<AllocationIdAR5, number[]>> } {
  const image = memory.images.get(job);
  const out: Partial<Record<AllocationIdAR5, number[]>> = {};
  const ids: string[] = [];
  if (!image) return { ids, costs: out };
  const store = new PersistentSelfStore({ cheapVerify: true }, image);
  const references = memory.receiptReferences.get(job) ?? [];
  const receipts = memory.receipts.get(job) ?? [];
  for (let i = 0; i < receipts.length; i += 1) {
    const receipt = receipts[i]!;
    const found = store.lookup(receipt);
    const decoded = decodeOutcomeAR5(receipt);
    if (found.kind !== "hit" || !decoded.verified || decoded.hashPrefix !== references[i] || decoded.job !== job) continue;
    (out[decoded.allocation] ??= []).push(decoded.cost);
    ids.push(recordIdAR6(job, receipt, references[i]!));
  }
  return { ids, costs: out };
}

export { executeAR5, decideAR5, boundNsAR5, deriveConstantsAR5, roeCompareAR6, assertV10SealRejectsPrivateRead, MeterAR3, NAMESPACE_RULES_AR4, WORKSPACE_PRIVATE_NAMESPACE };
