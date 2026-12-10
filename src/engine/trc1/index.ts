/**
 * TRC-1 + ACVR-2 (TRC-1 Amendment A): read-only facade over TRC-1. Every symbol is re-exported from the original TRC-1
 * files under src/lib/capability/engine/trc1/, which stay byte-identical to the TRC-1 head (pinned in the
 * preregistration). Nothing here re-implements or edits TRC-1; new code imports TRC-1 through this facade.
 */
export { OpsTRC1, MOD_TRC1, leafMatrixTRC1, matEqTRC1, matHashTRC1, matVecTRC1, prngTRC1, bigToMatTRC1, oracleProductTRC1 } from "@/lib/capability/engine/trc1/algebra-trc1";
export type { MatTRC1 } from "@/lib/capability/engine/trc1/algebra-trc1";
export { ACTIONS_TRC1, depthForTRC1, learnTauTRC1 } from "@/lib/capability/engine/trc1/acvr-trc1";
export type { ActionTRC1, LedgerTRC1 } from "@/lib/capability/engine/trc1/acvr-trc1";
export { WORKLOAD_CONTRACT_TRC1, contractIdTRC1, validateWorkloadTRC1 } from "@/lib/capability/engine/trc1/contract-trc1";
export type { WorkloadContractTRC1, WorkloadTRC1 } from "@/lib/capability/engine/trc1/contract-trc1";
export { BACKEND_A_TRC1, BACKEND_B_TRC1, ENV_B_TASKSET_TRC1, envOfProcessTRC1, priceTRC1 } from "@/lib/capability/engine/trc1/air2a-adapter-trc1";
export type { EnvTRC1 } from "@/lib/capability/engine/trc1/air2a-adapter-trc1";
export { runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1 } from "@/lib/capability/engine/trc1/arms-trc1";
export type { RunTRC1 } from "@/lib/capability/engine/trc1/arms-trc1";
export { generateTokensTRC1 } from "@/lib/capability/engine/trc1/workloads-trc1";
export { P2A_POSITIONS_TRC1, TAU_GRID_TRC1, WARMUP_WORKLOADS_TRC1, MIN_RELATIVE_MARGIN_TRC1, BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, NOISE_MEAN_MAX_TRC1, NOISE_MAX_MAX_TRC1 } from "@/lib/capability/engine/trc1/protocol-trc1";
export type { StreamDeclTRC1, WorkloadSpecTRC1 } from "@/lib/capability/engine/trc1/protocol-trc1";
export { evaluateTRC1, deterministicOfTRC1 } from "@/lib/capability/engine/trc1/evaluate-trc1";
export type { EvaluationTRC1, P1RawTRC1, P2RawTRC1, P3RawTRC1, ProbeTRC1, RoundTRC1, RunRecordTRC1, DeterministicTRC1, LoadEvidenceTRC1 } from "@/lib/capability/engine/trc1/evaluate-trc1";
export { contractAndDepthProbesTRC1 } from "@/lib/capability/engine/trc1/probes-trc1";
