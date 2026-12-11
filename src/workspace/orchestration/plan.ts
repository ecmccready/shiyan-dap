/**
 * TRC-1 + ACVR-2 — W5 orchestration (Workspace). The Workspace allocates each phase of the preregistered sequence to an
 * environment and a process, decides which arms the Workbench runs there, and where restarts happen. The Workbench only
 * executes what the plan assigns and returns evidence.
 */
export type PhaseIdACVR2 = "p1" | "p2a" | "p2b" | "p4" | "p3";
export type PhasePlanACVR2 = { readonly phase: PhaseIdACVR2; readonly environment: "A" | "B"; readonly pinned: boolean; readonly freshProcess: true; readonly restartBefore: boolean; readonly serves: string; readonly arms: string; readonly policy: string };
export const PHASE_PLAN_ACVR2: readonly PhasePlanACVR2[] = [
  { phase: "p1", environment: "A", pinned: false, freshProcess: true, restartBefore: false, serves: "development streams (3246 seeds)", arms: "A, B, key passes, induced sweep E″@d, then E″ retention pass", policy: "CREATE the stopping policy (full learning charged in the ledger), cost-model calibration, Workspace APPROVE; persisted to the policy memory" },
  { phase: "p2a", environment: "B", pinned: true, freshProcess: true, restartBefore: false, serves: "sequence S1, stream positions 1-2", arms: "A, B, C, D, E″ (as E), E″@0..L", policy: "LOAD + verify the persisted policy; SERVE it per workload (no relearning)" },
  { phase: "p2b", environment: "B", pinned: true, freshProcess: true, restartBefore: true, serves: "sequence S1, stream positions 3+ ; TRC-1 probes", arms: "same", policy: "restart 1: LOAD + verify again; SERVE per workload" },
  { phase: "p4", environment: "B", pinned: true, freshProcess: true, restartBefore: true, serves: "sequence S2 (independent fresh streams); policy-memory probes", arms: "same", policy: "restart 2: LOAD + verify again; SERVE per workload" },
  { phase: "p3", environment: "B", pinned: true, freshProcess: true, restartBefore: false, serves: "S1 then S2 in one fresh process (no restart): independent reproduction", arms: "same (deterministic outputs only)", policy: "LOAD from the P1 policy journal; replay must reproduce every deterministic output and both journal heads" },
];
