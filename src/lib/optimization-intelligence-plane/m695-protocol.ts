/**
 * M695 Shared Verified Experience Engine — frozen protocol (CPU_LIVE slice).
 *
 * Frontier thesis under test: reuse of sealed, verified CPU_LIVE experience + hardware-aligned pruning +
 * multi-fidelity proxies + domain-structure levers lets Shiyan beat the strongest free tools on held-out
 * workloads at N=100 jobs with every cost billed. CI validates these constants; it never runs the benchmark.
 */
import { BASELINE_ARMS, M691_STOPPING_RULES, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";
import { M693_AA_FIX_DOCUMENTATION, M693_BUDGETS, M693_EXCLUDED_SEEDS } from "./m693-protocol";

export const M695_MILESTONE = "M695" as const;

export const M695_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts" as const;
export const M695_PROTOCOL_REL_PATH = `${M695_RECEIPT_DIR}/m695-protocol.json` as const;
export const M695_TRAINING_RECEIPT_REL_PATH = `${M695_RECEIPT_DIR}/m695-training-experience-receipt.json` as const;
export const M695_RECEIPT_REL_PATH = `${M695_RECEIPT_DIR}/m695-heldout-receipt.json` as const;

/** Every seed ever used for an M691/M693 held-out or pilot draw. A new seed is drawn after the freeze commit. */
export const M695_EXCLUDED_SEEDS = [...M693_EXCLUDED_SEEDS, 121214465] as const;

/** Fixed, public training seeds used only for the pre-freeze experience build (never held-out). */
export const M695_TRAINING_SEEDS = [69500101, 69500102] as const;

export const M695_SHIYAN_ARMS = ["M695_REUSE", "M695_FLAT", "M695_TRANSFER"] as const;
export type M695ShiyanArmId = (typeof M695_SHIYAN_ARMS)[number];

/** Free arm with lever parity: Optuna TPE with real measured feedback over the SAME pruned lever space. */
export const M695_PARITY_ARM = "OPTUNA_LEVER_PARITY" as const;
export const M695_FREE_ARMS = [...BASELINE_ARMS, M695_PARITY_ARM] as const;
export type M695FreeArmId = (typeof M695_FREE_ARMS)[number];
export const M695_ALL_ARMS = [...M695_FREE_ARMS, ...M695_SHIYAN_ARMS] as const;
export type M695ArmId = (typeof M695_ALL_ARMS)[number];

export const M695_PRIMARY = {
  shiyanArm: "M695_REUSE" as const,
  jobCount: 100,
  /** Primary comparison set = the M693 strongest-free set (continuity with M693 0/7). */
  primaryFreeArms: BASELINE_ARMS,
  /** Predeclared secondary (strict) check: same rules, free set also includes OPTUNA_LEVER_PARITY. */
  strictFreeArms: M695_FREE_ARMS,
  ablationArms: ["M695_FLAT", "M695_TRANSFER"] as const,
  primaryCostRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" as const,
  secondaryCostRules: ["FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"] as const,
} as const;

export const M695_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: M693_BUDGETS.searchRepeatsPerWorkload,
  confirmationPairs: M693_BUDGETS.confirmationPairs,
  aaPairs: M693_BUDGETS.aaPairs,
  aaWarmupRuns: M693_BUDGETS.aaWarmupRuns,
  aaLlmThreadsMax: M693_BUDGETS.aaLlmThreadsMax,
  maxPairReruns: M693_BUDGETS.maxPairReruns,
  maxMeasuredTrialsPerSearchArm: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  parityOptunaTrials: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
  matrixProxySliceFraction: 0.1,
  llmProxyMaxTokens: 12,
  promoteTopFraction: 0.1,
  promoteMin: 1,
  residualDriftInvalidatePct: 25,
  earlyKillTimeoutMultiplier: 4,
  earlyKillMinTimeoutMsMatrix: 250,
  earlyKillMinTimeoutMsLlm: 3000,
  flatLlmPriorGainPct: 10,
  flatLlmPriorDecay: 0.5,
  llmCtxAlign: 256,
  llmCtxTemplatePadTokens: 64,
  llmLeverTrainingPairs: 3,
} as const;

export const M695_DESIGN = {
  experienceStore:
    "Built from sealed CPU_LIVE receipts already on main plus one pre-freeze sealed training receipt. An entry is admitted only if its source receipt seal recomputes, it is labelled CPU_LIVE, its answer check passed, and the host fingerprint and library/binary versions match the live host. Every rejection is counted with its reason.",
  invalidationTriggers: [
    "HOST_FINGERPRINT_CHANGED: cpuModel, cpuCount or SIMD ISA differ from the live host",
    "LIBRARY_VERSION_CHANGED: openblas/libxsmm/llama.cpp build/model file differ, or the structural-kernel source hash differs",
    "ABSOLUTE_RESIDUAL_DRIFT (multiscale level 1): |measured/predicted - 1| above residualDriftInvalidatePct on the first live full run invalidates the family's absolute calibration and recalibrates it from that measurement; ranking is retained",
    "RANK_DRIFT (multiscale level 2): if the experience top pick ends more than residualDriftInvalidatePct worse than a later-evaluated candidate, the family's entries are invalidated for the rest of the run (later seeds fall back to FLAT, billed)",
    "A failed or early-killed experience top pick falls back to FLAT (billed)",
  ],
  pruning:
    "Hard prunes only where justified: threads <= pinned trial cores (oversubscription root cause of M691 v2), ubatch <= batch, quantized V cache requires flash attention, KV context must cover a byte-level upper bound on prompt+generation tokens, 512-bit kernels require AVX-512, register tiles must fit 32 vector registers (MR*NV+NV+1 <= 32), vector tiles only for n <= 24, fusion levers collapse for non-fused families. Roofline (measured peak FLOP/s and stream bandwidth) and decode-is-bandwidth-bound heuristics are PREFERENCES that order candidates; they never delete a candidate.",
  multiFidelity:
    "Matrix: one proxy process runs every surviving structural variant once on a 10% batch slice with an in-process correctness-drift kill. LLM: 12-token proxy runs. The top 10% (at least 1) are promoted to full benchmarks, plus the expert seed. Full runs carry strict timeouts (4x best known wall, floor 250 ms matrix / 3000 ms LLM) and answer checks; killed or failed runs are billed. Proxy-vs-full Spearman rank correlation is measured from an audit pass that is not billed to any arm and not used for selection.",
  domainStructure:
    "Matrix: AVX-512 register-blocked micro-kernels (MR in 1/2/4), row-major vs packed-B layout, k-inner vs C-row-streaming loop order, bias+ReLU fused in registers vs a separate pass, all compiled once per host into the shared harness (compile billed). LLM: KV context sized to need (structural memory-layout lever) alongside threads and KV type. Search is seeded from the expert heuristic; every arm must still beat EXPERT_SETUP as a free baseline.",
  costAwareSearch:
    "REUSE/TRANSFER evaluate the next-ranked candidate only if predicted per-job saving x N exceeds its predicted evaluation cost. FLAT LLM proxies stop when prior expected gain (10%, halved after each non-improving proxy) x best full-cost estimate x N falls below the next proxy cost.",
  ablation:
    "M695_REUSE (primary, same-family experience), M695_FLAT (no experience: proxies + promotion), M695_TRANSFER (cross-family experience only: matrix batched_gemm <-> fused, LLM other models). All three share levers, pruning and verification so experience and transfer must earn their own cost.",
  amortization:
    "Primary (predeclared): each live experience cost component is split equally over the held-out workloads in THIS run that consumed it (matrix-only / 4, LLM-only / 3, shared / 7). No hypothetical future customers. Secondary: FULLY_CHARGED_LIVE charges the entire live experience cost to every workload; FULLY_CHARGED_INCLUDING_HISTORICAL additionally charges the original measurement cost of every admitted historical entry. Experience is built from Shiyan's own internal receipts; no customer is billed for another customer's optimization.",
  verification:
    "Every Shiyan arm pays its full paired confirmation (8 pairs, both sides) as one-time cost, exactly as in M693.",
  parityArm:
    "OPTUNA_LEVER_PARITY gives Optuna TPE the same pruned lever space with real measured core_ms feedback and an equal trial budget (6). M693 OPTUNA/RANDOM/FREE_PORTFOLIO are unchanged for continuity (M693 OPTUNA suggests without live feedback; disclosed).",
} as const;

export const M695_PROTOCOL_BODY = {
  milestone: M695_MILESTONE,
  protocolVersion: 1,
  excludedSeeds: M695_EXCLUDED_SEEDS,
  trainingSeeds: M695_TRAINING_SEEDS,
  costUnit: M691_COST_UNIT,
  costModel:
    "total(N) = oneTimeCost + N * perJobCost, core_ms = wallMs * allocatedCores. Shiyan oneTimeCost = search + probes + compile + early-killed/failed + verification + experience share (per cost rule).",
  primary: M695_PRIMARY,
  arms: M695_ALL_ARMS,
  freeArms: M695_FREE_ARMS,
  shiyanArms: M695_SHIYAN_ARMS,
  budgets: M695_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaFix: M693_AA_FIX_DOCUMENTATION,
  design: M695_DESIGN,
  workloadShape: "Same 7-workload generator as M691/M693 (deriveWorkloads): 4 small-matrix (2 batched_gemm, 2 fused_gemm_bias_relu) + 3 CPU LLM (smol135, smol360, qwen0.5b).",
  winRule:
    "Per workload: M695_REUSE must beat the best free option at N=100 by at least max(3%, A/A noise floor), with disjoint 95% bootstrap intervals on total(100), fresh paired confirmation BETTER on core_ms (or NO_CLEAR_DIFFERENCE when the best free option is a search arm), zero answer failures. Choosing the exact candidate of a zero-search free tool is TIE at best. Overall MEASURED_WIN needs at least 70% of held-out workloads (5 of 7) and zero Shiyan answer failures. Same rule for the strict set and for each ablation arm.",
  frontierWinRule:
    "A frontier win requires overall MEASURED_WIN under the primary cost rule AND under the strict free set (lever parity) with zero inconclusive workloads.",
  noTuningAfterHeldOut: true,
  llmPromptRule: "Held-out LLM prompts and answers are generated from the post-freeze seed.",
  singleHostDisclosure:
    "Runs on one shared 8-vCPU KVM VM, not an idle bare-metal host. Load average, steal/PSI exclusions and core reservation are recorded; noisy workloads stay INCONCLUSIVE.",
  substrate: PLANE_BOUNDARY.substrate,
  gpuTpuStatus: PLANE_BOUNDARY.gpuTpuStatus,
  virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
  ecp5BoardReadiness: PLANE_BOUNDARY.acquisitionGate,
  physicalBoardStatus: PLANE_BOUNDARY.physicalBoardStatus,
  customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
  billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
  honestyFooter: PLANE_HONESTY_FOOTER,
  reproduceCommand: "bash hw/m686-intelligence-plane/run-m695.sh",
  ciNeverRunsBenchmarks: true,
} as const;

export const M695_PROTOCOL_SHA256 = sha256Canonical(M695_PROTOCOL_BODY);
