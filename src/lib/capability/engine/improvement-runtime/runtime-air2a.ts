/**
 * AIR-2A runtime: AIR-2's environment-parameterised cycles and segment runner, imported UNCHANGED (runtime-air2.ts is
 * pinned byte-identical). The only runtime difference in AIR-2A is the transferred arm's decider (transfer-air2a.ts);
 * every trial is still executed, measured and priced by the backend itself.
 */
export {
  neutralContractAIR2 as neutralContractAIR2A, fixedTrialAIR2 as fixedTrialAIR2A, coldDevCycleAIR2 as coldDevCycleAIR2A, air1aDeciderAIR2 as air1aDeciderAIR2A,
  heldAdaptiveCycleAIR2 as heldAdaptiveCycleAIR2A, globalRoundAIR2 as globalRoundAIR2A, runSegmentAIR2 as runSegmentAIR2A, conditionKeyOfAIR2 as conditionKeyOfAIR2A,
} from "./runtime-air2";
export type { ProcTagAIR2 as ProcTagAIR2A, TrialAIR2 as TrialAIR2A, ColdDevContextAIR2 as ColdDevContextAIR2A, HeldDeciderAIR2 as HeldDeciderAIR2A, HeldContextAIR2 as HeldContextAIR2A, RoundAIR2 as RoundAIR2A } from "./runtime-air2";
