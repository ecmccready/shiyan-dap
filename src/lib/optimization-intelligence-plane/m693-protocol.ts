/**
 * M693 Low-Setup-Cost Per-Workload Selector & A/A Noise Fix Protocol.
 * Frozen constants. CI validates these; it never runs the held-out benchmarks.
 */
import {
  BASELINE_ARMS,
  M691_STOPPING_RULES,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
} from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";

export const M693_MILESTONE = "M693" as const;

export const M693_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m693-protocol.json" as const;
export const M693_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m693-heldout-receipt.json" as const;
export const M693_RUNNER_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m693-heldout-receipt.runner-sealed.json" as const;
export const M693_PILOT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m693-pilot-receipt.json" as const;
export const M693_PILOT_RUNNER_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m693-pilot-receipt.runner-sealed.json" as const;

export const M693_EXCLUDED_SEEDS = [965759568, 842164275, 179974009] as const;

export const M693_SHIYAN_ARMS = [
  "M693_SELECTOR",
  "M693_SELECTOR_NO_PROBE",
] as const;
export type M693ShiyanArmId = (typeof M693_SHIYAN_ARMS)[number];

export const M693_ALL_ARMS = [...BASELINE_ARMS, ...M693_SHIYAN_ARMS] as const;
export type M693ArmId = (typeof M693_ALL_ARMS)[number];

export const M693_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: 5,
  matrixWorkloads: 4,
  llmWorkloads: 3,
  confirmationPairs: 8,
  aaPairs: 8,
  aaWarmupRuns: 1,
  aaLlmThreadsMax: 2,
  maxPairReruns: 2,
  matrixInnerRepeats: 4,
  matrixBatchSmall: 6000,
  matrixBatchMedium: 1500,
  maxMeasuredTrialsPerSearchArm: 6,
  llmCheapProbeMaxTokens: 12,
  experienceBuildCostCoreMs: 0,
} as const;

export const M693_PRIMARY = {
  shiyanArm: "M693_SELECTOR" as const,
  jobCount: 100,
  secondaryArms: ["M693_SELECTOR_NO_PROBE"] as const,
  secondaryJobCounts: [1, 10000] as const,
} as const;

export const M693_AA_FIX_DOCUMENTATION = {
  rootCause:
    "In M691 v2, measureAa ran defaults_llama with no -t flag inside taskset -c <trialCores>. llama-cli spawned all host threads (4 on the 4-core M691 v2 VM; 8 on an 8-core VM) onto fewer pinned trialCores (2 on 4-core; 6 on 8-core), causing thread oversubscription that spiked Linux PSI CPU pressure (psiCpuSomePct) above M675's 25% exclusion limit (~38% of LLM trials marked disturbed and all 3 LLM A/A checks < 5 clean pairs). Cold OS page-cache load on pair 0 also inflated first-pair variance.",
  fix:
    "Match A/A LLM thread count explicitly to aaThreads = min(2, trialCores.length) pinned to aaThreads dedicated trial cores so A/A never oversubscribes pinned cores, clamp explicit LLM candidate threads to <= trialCores.length, and run 1 untimed OS page-cache warmup before steady-state A/A measurement. Zero M675 exclusion thresholds were loosened.",
  m675ThresholdsChanged: false,
} as const;

export const M693_SELECTOR_DESIGN = {
  offlineExperienceBuildCostCoreMs: 0,
  amortizationPolicy:
    "Zero offline experience-build cost. Every live probe (including short-token LLM probes), compile, failed, discarded, and verification cost is billed directly to that workload's oneTimeCost.",
  smallMatrixPolicy:
    "Zero-compile per-workload selector over pre-compiled fast backends (libxsmm_jit, openblas_dgemm, defaults_naive fallback). Probes both fast backends (~35 core-ms one-time) instead of spending ~600+ core-ms compiling C kernels that cannot pay back at N=100.",
  cpuLlmPolicy:
    "Two-stage feature-guided cheap-probe portfolio selector. Stage 1 probes a 2-candidate core-efficient shortlist (t1 and t2 with Q8_0 KV and flash-attn on) at probeMaxTokens=12; Stage 2 runs a full-token verified trial on the Stage-1 core-ms winner, falling back to runner-up, expert_t4, or defaults_llama if the deterministic answer check fails. All probes are billed to searchCoreMs.",
  fairnessNote:
    "All baseline search arms (OPTUNA, RANDOM_SEARCH, FREE_PORTFOLIO) optimize the same declared cost unit (core_ms = wallMs * allocatedCores, where allocatedCores equals actual pinned cores used) under equal or larger trial budgets (6 full trials).",
} as const;

export const M693_PROTOCOL_BODY = {
  milestone: M693_MILESTONE,
  protocolVersion: 1,
  excludedSeeds: M693_EXCLUDED_SEEDS,
  costUnit: M691_COST_UNIT,
  costModel:
    "total(N) = oneTimeCost + N * perJobCost, where core_ms = wallMs * allocatedCores (actual pinned cores per candidate); best free option chosen per horizon",
  primary: M693_PRIMARY,
  arms: M693_ALL_ARMS,
  baselineArms: BASELINE_ARMS,
  shiyanArms: M693_SHIYAN_ARMS,
  budgets: M693_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  aaFix: M693_AA_FIX_DOCUMENTATION,
  selectorDesign: M693_SELECTOR_DESIGN,
  winRule:
    "Primary win: M693_SELECTOR beats the best free option including FREE_PORTFOLIO at N=100 jobs by at least 3% and more than A/A noise, with disjoint 95% bootstrap intervals on total(100), fresh paired confirmation BETTER on core_ms (or lower full cost with confirmed non-worse per-job core_ms), at least 70% of held-out workloads (5 of 7), and zero Shiyan answer failures.",
  zeroSearchFreeToolRule:
    "If M693_SELECTOR selects the exact same candidate as a zero-search free tool (DEFAULTS, EXPERT_SETUP, LIBXSMM_OR_OPENBLAS) and does not strictly beat it on total(100), the workload is labeled TIE (or MEASURED_NO_WIN if worse), never MEASURED_WIN.",
  llmPromptRule: "Held-out LLM prompts and answers are generated from the post-freeze seed.",
  singleHostDisclosure:
    "This test runs on one shared VM box, not an idle bare-metal host. Host loadavg and core reservation are recorded in the receipt; noisy cases remain INCONCLUSIVE.",
  substrate: PLANE_BOUNDARY.substrate,
  virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
  customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
  billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
  honestyFooter: PLANE_HONESTY_FOOTER,
  reproduceCommand: "bash hw/m686-intelligence-plane/run-m693.sh",
  ciNeverRunsBenchmarks: true,
} as const;

export const M693_PROTOCOL_SHA256 = sha256Canonical(M693_PROTOCOL_BODY);
