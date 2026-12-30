/**
 * M686–M691 Optimization intelligence plane protocol.
 * Frozen constants. CI validates these; it never runs the held-out benchmarks.
 */

export const M686_MILESTONE = "M686" as const;
export const M687_MILESTONE = "M687" as const;
export const M688_MILESTONE = "M688" as const;
export const M689_MILESTONE = "M689" as const;
export const M690_MILESTONE = "M690" as const;
export const M691_MILESTONE = "M691" as const;

export const PLANE_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const PLANE_BOUNDARY = {
  substrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  billingWritesEnabled: false as const,
  autoBillingAllowed: false as const,
  autoMergeAllowed: false as const,
};

export const ENGINE_IDS = [
  "OPTUNA",
  "LIBXSMM",
  "KERNEL_SEARCH",
  "VIRTUAL_SILICON",
] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

export const ENGINE_STATUSES = [
  "OK",
  "NOT_APPLICABLE",
  "SIMULATION_ONLY",
  "FAILED",
  "BUDGET_EXHAUSTED",
] as const;
export type EngineStatus = (typeof ENGINE_STATUSES)[number];

export const WORKLOAD_FAMILIES = ["small_matrix_kernel", "cpu_llm_inference"] as const;
export type WorkloadFamily = (typeof WORKLOAD_FAMILIES)[number];

export const BASELINE_ARMS = [
  "DEFAULTS",
  "EXPERT_SETUP",
  "OPTUNA",
  "LIBXSMM_OR_OPENBLAS",
  "RANDOM_SEARCH",
  "FREE_PORTFOLIO",
] as const;
export type BaselineArmId = (typeof BASELINE_ARMS)[number];

export const SHIYAN_ARMS = [
  "PLANE_NO_EXPERIENCE",
  "PLANE_WITH_EXPERIENCE",
  "PLANE_SCRAMBLED_EXPERIENCE",
  "PLANE_VS_ON",
  "PLANE_VS_OFF",
] as const;
export type ShiyanArmId = (typeof SHIYAN_ARMS)[number];

export const ALL_ARMS = [...BASELINE_ARMS, ...SHIYAN_ARMS] as const;
export type ArmId = (typeof ALL_ARMS)[number];

export const M691_THRESHOLDS = {
  minWinPct: 3.0,
  minHeldOutWinRate: 0.7,
  maxAnswerCheckFailures: 0,
  confirmationRequired: true,
  disjointIntervalsRequired: true,
  jobCounts: [1, 100, 10000] as const,
} as const;

export const M691_BUDGETS = {
  searchEvalsPerArm: 6,
  searchSeedsPerWorkload: 3,
  matrixWorkloads: 4,
  llmWorkloads: 3,
  confirmationPairs: 8,
  aaPairs: 8,
  matrixInnerRepeats: 4,
  matrixBatchSmall: 6000,
  matrixBatchMedium: 1500,
} as const;

export const M691_STOPPING_RULES = {
  stopWhenBudgetExhausted: true,
  stopWhenNoApplicableEngineRemains: true,
  virtualSiliconMayReceiveZeroBudget: true,
  virtualSiliconOutputIsNeverEvidence: true,
  keepBestFreeIncumbentUnlessVerifierAcceptsImprovement: true,
  noisyTrialsMarkedInconclusive: true,
  doNotDropNoisyCasesSilently: true,
} as const;

export const M682_REFERENCE_PRIOR_NOTE =
  "M682 reference prior: start from the best free setup on this workload, then spend remaining budget only on candidates that might improve it. This is not M671 adaptive stopping, not M672 cost-surface prediction, and not M674 cross-model transfer." as const;

export type ResultLabel =
  | "MEASURED_WIN"
  | "MEASURED_NO_WIN"
  | "INCONCLUSIVE"
  | "TIE"
  | "FAILED_ANSWER_CHECK"
  | "NOT_MEASURED_YET";

export interface MatrixWorkload {
  readonly family: "small_matrix_kernel";
  readonly workloadId: string;
  readonly kernelFamily: "batched_gemm" | "fused_gemm_bias_relu";
  readonly m: number;
  readonly n: number;
  readonly k: number;
  readonly batchCount: number;
  readonly inputSeed: number;
}

export interface LlmWorkload {
  readonly family: "cpu_llm_inference";
  readonly workloadId: string;
  readonly modelId: "smol135-q4" | "smol360-q4" | "qwen05-q4";
  readonly trafficPattern: string;
  readonly prompt: string;
  readonly maxTokens: number;
  readonly requiredSubstrings: readonly string[];
}

export type PlaneWorkload = MatrixWorkload | LlmWorkload;

export interface DecisionRecord {
  readonly step: number;
  readonly action: string;
  readonly reason: string;
  readonly evidence: string;
  readonly engineId: EngineId | "CONTROLLER" | "VERIFIER" | "BASELINE";
  readonly budgetRemaining: number;
}

export interface CandidateSpec {
  readonly candidateId: string;
  readonly family: WorkloadFamily;
  readonly engineId: EngineId | "DEFAULTS" | "EXPERT_SETUP" | "RANDOM_SEARCH" | "OPENBLAS" | "LIBXSMM" | "FREE_PORTFOLIO" | "PRIOR";
  readonly payload: Readonly<Record<string, string | number | boolean>>;
  readonly simulationOnly: boolean;
}

export interface CostBreakdown {
  readonly searchMs: number;
  readonly compileMs: number;
  readonly modelOrSimulatorMs: number;
  readonly lookupMs: number;
  readonly verificationMs: number;
  readonly failedAttemptMs: number;
  readonly discardedAttemptMs: number;
  readonly executionMs: number;
  readonly totalFullCostMs: number;
}

export interface EngineReport {
  readonly engineId: EngineId;
  readonly status: EngineStatus;
  readonly simulationOnly: boolean;
  readonly evidenceEligible: boolean;
  readonly chargedCostMs: number;
  readonly candidates: readonly CandidateSpec[];
  readonly note: string;
}

export function emptyCost(): CostBreakdown {
  return {
    searchMs: 0,
    compileMs: 0,
    modelOrSimulatorMs: 0,
    lookupMs: 0,
    verificationMs: 0,
    failedAttemptMs: 0,
    discardedAttemptMs: 0,
    executionMs: 0,
    totalFullCostMs: 0,
  };
}

export function sumCost(parts: CostBreakdown): number {
  return (
    parts.searchMs +
    parts.compileMs +
    parts.modelOrSimulatorMs +
    parts.lookupMs +
    parts.verificationMs +
    parts.failedAttemptMs +
    parts.discardedAttemptMs +
    parts.executionMs
  );
}

export function withTotal(parts: Omit<CostBreakdown, "totalFullCostMs">): CostBreakdown {
  const totalFullCostMs =
    parts.searchMs +
    parts.compileMs +
    parts.modelOrSimulatorMs +
    parts.lookupMs +
    parts.verificationMs +
    parts.failedAttemptMs +
    parts.discardedAttemptMs +
    parts.executionMs;
  return { ...parts, totalFullCostMs };
}
