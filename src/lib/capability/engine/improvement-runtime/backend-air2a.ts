/**
 * AIR-2A backends: AIR-2's backends, imported UNCHANGED (backend-air2.ts is pinned byte-identical). Environment A is
 * AIR-1A's CPU runtime (8 logical CPUs, affinity 0-7); Environment B is the same 4-CPU affinity-mask backend AIR-2
 * measured (taskset -c 0-3, N = 4). This module only gives AIR-2A's code AIR-2A names for the same objects.
 */
export {
  workersFor, STRATEGY_SEMANTICS_AIR2 as STRATEGY_SEMANTICS_AIR2A, makeBackendAIR2 as makeBackendAIR2A, BACKEND_A_AIR2 as BACKEND_A_AIR2A, BACKEND_B_AIR2 as BACKEND_B_AIR2A,
  backendOfAIR2 as backendOfAIR2A, cpusAllowedAIR2 as cpusAllowedAIR2A, envFingerprintAIR2 as envFingerprintAIR2A, assertEnvironmentAIR2 as assertEnvironmentAIR2A,
  costOfPhasesAIR2 as costOfPhasesAIR2A, coreSecondsAIR2 as coreSecondsAIR2A, wallOfPhasesAIR2 as wallOfPhasesAIR2A, costsOfAIR2 as costsOfAIR2A,
} from "./backend-air2";
export type { EnvIdAIR2 as EnvIdAIR2A, BackendAIR2 as BackendAIR2A, CostsAIR2 as CostsAIR2A } from "./backend-air2";
