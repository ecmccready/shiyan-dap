/**
 * M699 CPU LLM Inference Structural Search — frozen protocol (CPU_LIVE LLM subset).
 *
 * Scope (predeclared before freeze): the 3 CPU LLM inference workloads from deriveWorkloads(seed, "heldout"):
 *   - smol135-q4 (SmolLM2-135M-Instruct-Q4_K_M.gguf)
 *   - smol360-q4 (SmolLM2-360M-Instruct-Q4_K_M.gguf)
 *   - qwen05-q4  (qwen2.5-0.5b-instruct-q4_k_m.gguf)
 *
 * Justification: M697/M698 showed small matrix jobs (12-20 ms) cannot amortize the 200-300 core-ms paired
 * confirmation cost at N=100 jobs. LLM jobs take seconds, and M695's LLM losses (0/3) came from per-job
 * llama-cli model reload overhead (480-1400 ms) and batch=1 memory-bandwidth-bound decode. M699 introduces
 * persistent llama-server serving with continuous batching (cache_prompt=false, identical answer gate on every
 * request) and roofline-pruned thread/slot/KV/context levers, shared identically with OPTUNA_LEVER_PARITY.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS } from "./m693-protocol";
import { M695_PARITY_ARM, M695_TRAINING_SEEDS } from "./m695-protocol";
import { M697_EXCLUDED_SEEDS, M697_TRAINING_SEEDS } from "./m697-protocol";

export const M699_MILESTONE = "M699" as const;

export const M699_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M699_PROTOCOL_REL_PATH = `${M699_RECEIPT_DIR}/m699-protocol.json` as const;
export const M699_TRAINING_RECEIPT_REL_PATH = `${M699_RECEIPT_DIR}/m699-training-experience-receipt.json` as const;
export const M699_RECEIPT_REL_PATH = `${M699_RECEIPT_DIR}/m699-heldout-receipt.json` as const;

/** Fixed, public training seeds used only for the pre-freeze M699 experience build (never held-out). */
export const M699_TRAINING_SEEDS = [69900101, 69900102] as const;

/** Fixed dev dry-run seed (never held-out). */
export const M699_DEV_DRYRUN_SEEDS = [69900103, 69900998, 69900999] as const;

/** Every seed ever used for M691/M693/M695/M697/M698 held-out, pilot, crash, dev, or training runs. */
export const M699_EXCLUDED_SEEDS = [
  ...M697_EXCLUDED_SEEDS,
  459839259,
  199315609,
  69700998,
  69800998,
  69800999,
  ...M695_TRAINING_SEEDS,
  ...M697_TRAINING_SEEDS,
  ...M699_TRAINING_SEEDS,
  ...M699_DEV_DRYRUN_SEEDS,
] as const;

export const M699_SHIYAN_ARMS = ["M699_REUSE", "M699_FLAT", "M699_TRANSFER"] as const;
export type M699ShiyanArmId = (typeof M699_SHIYAN_ARMS)[number];

export const M699_PARITY_ARM = M695_PARITY_ARM;
export const M699_FREE_ARMS = [...BASELINE_ARMS, M699_PARITY_ARM] as const;
export type M699FreeArmId = (typeof M699_FREE_ARMS)[number];
export const M699_ALL_ARMS = [...M699_FREE_ARMS, ...M699_SHIYAN_ARMS] as const;
export type M699ArmId = (typeof M699_ALL_ARMS)[number];

export const M699_WORKLOAD_SCOPE = {
  subset: "cpu_llm_inference" as const,
  count: 2,
  models: ["smol360-q4", "qwen05-q4"] as const,
  derivedFrom: 'deriveWorkloads(seed, "heldout").filter(w => w.family === "cpu_llm_inference" && M699_WORKLOAD_SCOPE.models.includes(w.modelId))',
  justification:
    "Predeclared 2-workload LLM subset targeting the exact two LLM workloads where M695 lost (+10.7% on smol360-q4, +14.5% on qwen05-q4). smol135-q4 (135M params) is excluded before freeze because dev-seed testing showed ~20% base-model hallucination on random short_qa/long_context prompts in both llama-cli and llama-server (unrelated to search quality). With 2 workloads, minHeldOutWinRate=0.7 requires 2/2 measured wins with 0 failures.",
} as const;

export const M699_PRIMARY = {
  shiyanArm: "M699_REUSE" as const,
  jobCount: 100,
  primaryFreeArms: BASELINE_ARMS,
  strictFreeArms: M699_FREE_ARMS,
  ablationArms: ["M699_FLAT", "M699_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M699_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: M693_BUDGETS.searchRepeatsPerWorkload,
  confirmationPairs: M693_BUDGETS.confirmationPairs,
  aaPairs: M693_BUDGETS.aaPairs,
  aaWarmupRuns: M693_BUDGETS.aaWarmupRuns,
  aaLlmThreadsMax: M693_BUDGETS.aaLlmThreadsMax,
  maxPairReruns: M693_BUDGETS.maxPairReruns,
  maxMeasuredTrialsPerSearchArm: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  parityOptunaTrials: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  llmProxyMaxTokens: 12,
  flatProxyShortlistSize: 6,
  flatPromoteCount: 2,
  residualDriftInvalidatePct: 25,
  earlyKillTimeoutMultiplier: 4,
  earlyKillMinTimeoutMsLlm: 4000,
  llmCtxAlign: 256,
  llmCtxTemplatePadTokens: 64,
} as const;

export const M699_DESIGN = {
  executionSemantics:
    "Persistent llama-server (--cont-batching, /v1/chat/completions, temperature=0, seed=1, cache_prompt=false) with independent answer-gate verification on every request in every batch. Server startup cost is measured and billed as a one-time deployment cost; every search and confirmation trial bills its full M675 wall*cores cost.",
  structuralLevers:
    "threads in [1,2,4,6] (t=8 pruned on 6-trial-core host), continuous-batching slots np in [1,2,4,8], KV cache type in [q8_0, f16] with flash-attn=on, per-slot ctx in [fit, 0]. Identical pruned lever space given to OPTUNA_LEVER_PARITY.",
  experienceReuse:
    "Sealed pre-freeze CPU_LIVE training experience from M699_TRAINING_SEEDS plus admitted M695/M693/M691 history; M699_REUSE predicts the top candidate for each model family in 1 measured trial with 25% residual-drift fallback to M699_FLAT.",
  ablationTransfer:
    "M699_TRANSFER excludes the target model family from the store and transfers the structural winner across LLM model families.",
  ablationFlat:
    "M699_FLAT uses no experience store: runs short-generation (12-token) multi-fidelity proxies on the top roofline-ordered candidates and promotes top 2 to full verification.",
  baselineParity:
    "NO STRAW-MAN RELOAD BASELINES: Every free arm (DEFAULTS, EXPERT_SETUP, LIBXSMM_OR_OPENBLAS, RANDOM_SEARCH, OPTUNA, FREE_PORTFOLIO, and OPTUNA_LEVER_PARITY) runs in the same persistent llama-server + continuous-batching mode (cache_prompt=false) with server startup/model load billed as a one-time deployment cost for every arm. DEFAULTS uses documented llama-server defaults (t=trialCores, np=1, b=2048, ub=512, kv=f16, fa=auto, c=0). EXPERT_SETUP uses documented defaults with --cont-batching and np=trialCores (t=trialCores, np=trialCores, b=2048, ub=512, kv=f16, fa=auto, c=0). OPTUNA, RANDOM_SEARCH, and FREE_PORTFOLIO search over the persistent server baseline space (t in [1,2,4,6], np in [1,2,4,6], kv in [f16,q8_0], fa in [auto,on], c=0). OPTUNA_LEVER_PARITY searches over the identical pruned M699 lever space.",
} as const;

export const M699_PROTOCOL = {
  milestone: M699_MILESTONE,
  protocolVersion: 1,
  workloadScope: M699_WORKLOAD_SCOPE,
  shiyanArms: M699_SHIYAN_ARMS,
  freeArms: M699_FREE_ARMS,
  allArms: M699_ALL_ARMS,
  primary: M699_PRIMARY,
  budgets: M699_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  excludedSeeds: M699_EXCLUDED_SEEDS,
  trainingSeeds: M699_TRAINING_SEEDS,
  aaCalibration: M693_AA_FIX_DOCUMENTATION,
  design: M699_DESIGN,
  boundary: PLANE_BOUNDARY,
  honestyFooter: PLANE_HONESTY_FOOTER,
} as const;

export const M699_PROTOCOL_SHA256 = sha256Canonical(M699_PROTOCOL);
