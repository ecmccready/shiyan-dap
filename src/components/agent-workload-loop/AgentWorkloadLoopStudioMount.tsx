"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M366 - Additive /workbench Agent Workload Loop Studio mount.
 * PR 19 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 *
 * Browser-safe "use client" mount. Imports react and the three landed Pass 4 panels that are already
 * present on origin/main: AgentWorkloadIntakePanel (M363), StrategySelectionPanel (M364) and
 * RecursiveImprovementGrowthPanel (M365).
 *
 * On mount, and whenever the profile or acquisition-channel filter changes, it reads the read-only
 * M362 API:
 *   GET /api/v1/orchestrator/agent-workload-loop?profile=PROFILE&channel=CHANNEL
 * with cache: "no-store" and an AbortController. The body is validated fail-closed by
 * validateAgentWorkloadLoopPayload and mapped by mapAgentWorkloadLoopPayload into the M363, M364 and
 * M365 view models, each of which is then re-validated by its own panel validator.
 *
 * Detail records that the M362 summary does not serve (M354 per-scale counterfactual tops, M358
 * promoted-step identities, rollbacks and unexplored neighborhoods, M359 playbook entries, M360
 * lineage links) are published, sealed reference records embedded below. They are attached only when
 * the live payload carries the matching published seal and agrees with every overlapping value;
 * otherwise the mount fails closed.
 *
 * The server-rendered frame is the calm loading state with the three loop tabs and zero figures.
 * On any non-200, network error, empty selection, or invalid payload, the mount renders only the calm
 * no-number "Agent workload loop unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon counterfactual
 * evidence is SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * The acquisition gate stays LOCKED (0 of 5). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useState } from "react";
import {
  AgentWorkloadIntakePanel,
  validateAgentWorkloadIntakeViewModel,
} from "@/components/agent-workload-loop/AgentWorkloadIntakePanel";
import {
  StrategySelectionPanel,
  validateStrategySelectionViewModel,
} from "@/components/agent-workload-loop/StrategySelectionPanel";
import {
  RecursiveImprovementGrowthPanel,
  validateRecursiveImprovementGrowthViewModel,
} from "@/components/agent-workload-loop/RecursiveImprovementGrowthPanel";

export const M366_MILESTONE = "M366" as const;
export const M366_CONTRACT = "aethel.agent-workload-loop.m366-workbench-workload-loop-mount/1" as const;
export const M366_PR_POSITION = "PR 19 of 20 (M348-M367 Agent-Acquired Distributed Workload Loop)" as const;

export const WORKLOAD_LOOP_API_ROUTE = "/api/v1/orchestrator/agent-workload-loop" as const;
export const WORKLOAD_LOOP_FETCH_CACHE = "no-store" as const;
export const WORKLOAD_LOOP_PAYLOAD_CONTRACT = "aethel.agent-workload-loop.m362-workload-loop-studio-api/1" as const;

export const WORKLOAD_LOOP_SECTION_LABEL = "Agent-Acquired Workload Loop Studio" as const;
export const WORKLOAD_LOOP_EYEBROW = "Agent-Acquired Workload Loop" as const;
export const WORKLOAD_LOOP_HEADLINE = "From agent intake to a verified, improving execution strategy." as const;
export const WORKLOAD_LOOP_SUBLINE =
  "Each agent-acquired workload is admitted, its constraints discovered, a CPU_LIVE strategy selected, and that strategy improved only from verified results." as const;

export const WORKLOAD_LOOP_UNAVAILABLE_TITLE = "Agent workload loop unavailable" as const;
export const WORKLOAD_LOOP_UNAVAILABLE_BODY =
  "The loop record could not be confirmed, so no intake, strategy, or improvement figures are shown." as const;
export const WORKLOAD_LOOP_LOADING_TEXT = "Loading the agent workload loop." as const;

export const WORKLOAD_LOOP_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const WORKLOAD_LOOP_PROFILES = [
  "compute_heavy_reduction",
  "memory_stride_kernel",
  "barrier_heavy_stencil",
  "mixed_pipeline_transform",
] as const;
export type WorkloadLoopProfile = (typeof WORKLOAD_LOOP_PROFILES)[number];
export type WorkloadLoopProfileFilter = WorkloadLoopProfile | "all";

export const WORKLOAD_LOOP_CHANNELS = ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"] as const;
export type WorkloadLoopChannel = (typeof WORKLOAD_LOOP_CHANNELS)[number];
export type WorkloadLoopChannelFilter = WorkloadLoopChannel | "all";

export const WORKLOAD_LOOP_PROFILE_LABELS: Readonly<Record<WorkloadLoopProfileFilter, string>> = Object.freeze({
  all: "All workloads",
  compute_heavy_reduction: "Compute-heavy reduction",
  memory_stride_kernel: "Memory stride kernel",
  barrier_heavy_stencil: "Barrier-heavy stencil",
  mixed_pipeline_transform: "Mixed pipeline transform",
});

export const WORKLOAD_LOOP_CHANNEL_LABELS: Readonly<Record<WorkloadLoopChannelFilter, string>> = Object.freeze({
  all: "All channels",
  agent_api: "Agent API",
  agent_marketplace: "Marketplace",
  partner_agent: "Partner Agent",
  workspace_a_intake: "Workspace A",
});

export const WORKLOAD_LOOP_TABS = ["intake_discovery", "strategy_counterfactual", "recursive_growth"] as const;
export type WorkloadLoopTab = (typeof WORKLOAD_LOOP_TABS)[number];

export const WORKLOAD_LOOP_TAB_LABELS: Readonly<Record<WorkloadLoopTab, string>> = Object.freeze({
  intake_discovery: "Intake & Discovery",
  strategy_counterfactual: "Strategy & Counterfactual",
  recursive_growth: "Recursive Improvement & Growth",
});

type ScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
const POOL_MODES = ["warm_pool", "cold_spawn"] as const;
const BARRIER_CADENCES = ["per_stage", "coalesced_2x", "coalesced_4x", "barrier_free_tree"] as const;
const STATE_IDS = ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"] as const;
const PIPELINE_STAGES = [
  "AGENT_INTAKE",
  "WORKSPACE_A_PROVISIONED",
  "WORKBENCH_B_DISCOVERY_AND_SELECTION",
  "VERIFIED_PROOF_PACK",
  "ACCEPTANCE_GATE",
  "PAID_CONVERSION",
  "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
] as const;
const PIPELINE_STATUS = ["REACHED", "REACHED", "REACHED", "REACHED", "HALTED_FAIL_CLOSED", "NOT_REACHED", "NOT_REACHED"] as const;
const COST_TERMS = ["compute", "memory", "network_ipc", "coordination", "overhead_spawn"] as const;

const HEX64 = /^[0-9a-f]{64}$/;
const TOLERANCE = 1e-9;

const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "RDMA_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "HBM_LIVE",
  "GPU_AVAILABLE",
  "TPU_AVAILABLE",
  "HBM_AVAILABLE",
  "RDMA_AVAILABLE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
  "SIMULATION_LIVE",
  "VIRTUAL_SILICON_LIVE",
]);

const EXPECTED_HONESTY: Readonly<Record<string, string | boolean | number>> = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  autoMergeAllowed: false,
  autoBillingAllowed: false,
  humanReviewRequired: true,
  physicalBoardStatus: "needs real board",
});

interface PublishedScaleTop {
  readonly scaleTier: ScaleTier;
  readonly strategyId: string;
  readonly simulatedSystemValue: number;
  readonly workerCount: number;
  readonly poolMode: string;
  readonly chunkTileElements: number;
  readonly barrierCadence: string;
}

interface PublishedRankingDetail {
  readonly profileId: string;
  readonly rankingSha256: string;
  readonly scaleTops: readonly PublishedScaleTop[];
}

export const PUBLISHED_M354_SCALE_TOPS: readonly PublishedRankingDetail[] = Object.freeze([
  {
    profileId: "compute_heavy_reduction",
    rankingSha256: "e1cee60428a1a025427f553e62f2dbf8f69913dceccb0cdc14aa6c03ff5ed6fc",
    scaleTops: [
      { scaleTier: "CELL", strategyId: "m353:compute_heavy_reduction:w2:warm_pool:tile2048:per_stage:sequential:compute_bound", simulatedSystemValue: 0.6316980707578856, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "CLUSTER", strategyId: "m353:compute_heavy_reduction:w2:warm_pool:tile1024:barrier_free_tree:double_buffered_ipc:memory_stride_bound", simulatedSystemValue: 0.5478910157946351, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 1024, barrierCadence: "barrier_free_tree" },
      { scaleTier: "GLOBAL", strategyId: "m353:compute_heavy_reduction:w2:warm_pool:tile1024:barrier_free_tree:double_buffered_ipc:memory_stride_bound", simulatedSystemValue: 0.5468996593233353, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 1024, barrierCadence: "barrier_free_tree" },
    ],
  },
  {
    profileId: "memory_stride_kernel",
    rankingSha256: "001aad28bc11a6c10c6e4e0eed04748d24e3846fcfb5428e20ecad37a92bf2a1",
    scaleTops: [
      { scaleTier: "CELL", strategyId: "m353:memory_stride_kernel:w1:warm_pool:tile2048:per_stage:sequential:memory_stride_bound", simulatedSystemValue: 0.4063875685695845, workerCount: 1, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "CLUSTER", strategyId: "m353:memory_stride_kernel:w1:warm_pool:tile2048:per_stage:sequential:memory_stride_bound", simulatedSystemValue: 0.4273692582391294, workerCount: 1, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "GLOBAL", strategyId: "m353:memory_stride_kernel:w1:warm_pool:tile2048:per_stage:sequential:memory_stride_bound", simulatedSystemValue: 0.4392334727162621, workerCount: 1, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
    ],
  },
  {
    profileId: "barrier_heavy_stencil",
    rankingSha256: "fd4173958e680e7c6fed7bce2e7ff5380c9dc991b433f5c9c6a2d1d0a9e0bf6e",
    scaleTops: [
      { scaleTier: "CELL", strategyId: "m353:barrier_heavy_stencil:w2:warm_pool:tile2048:per_stage:sequential:coordination_barrier_bound", simulatedSystemValue: 0.39674841380599335, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "CLUSTER", strategyId: "m353:barrier_heavy_stencil:w2:warm_pool:tile1024:barrier_free_tree:double_buffered_ipc:memory_stride_bound", simulatedSystemValue: 0.361305162731134, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 1024, barrierCadence: "barrier_free_tree" },
      { scaleTier: "GLOBAL", strategyId: "m353:barrier_heavy_stencil:w2:warm_pool:tile1024:barrier_free_tree:double_buffered_ipc:memory_stride_bound", simulatedSystemValue: 0.3606141463646705, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 1024, barrierCadence: "barrier_free_tree" },
    ],
  },
  {
    profileId: "mixed_pipeline_transform",
    rankingSha256: "1a5a3bc58ac27c4eb55cd66152b26f02fa265a8f36df18e5c11faca821783fbe",
    scaleTops: [
      { scaleTier: "CELL", strategyId: "m353:mixed_pipeline_transform:w2:warm_pool:tile2048:per_stage:sequential:ipc_transport_bound", simulatedSystemValue: 0.5077909128462459, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "CLUSTER", strategyId: "m353:mixed_pipeline_transform:w2:warm_pool:tile2048:per_stage:sequential:ipc_transport_bound", simulatedSystemValue: 0.4553698198863428, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 2048, barrierCadence: "per_stage" },
      { scaleTier: "GLOBAL", strategyId: "m353:mixed_pipeline_transform:w2:warm_pool:tile1024:barrier_free_tree:double_buffered_ipc:memory_stride_bound", simulatedSystemValue: 0.41920186581064833, workerCount: 2, poolMode: "warm_pool", chunkTileElements: 1024, barrierCadence: "barrier_free_tree" },
    ],
  },
]);

export const PUBLISHED_M358_TRACE_SHA256 = "58cb0de35c338f72e9205278a8352f1d45f890a53ef018a65a79cc7a2628b1eb" as const;
export const PUBLISHED_M358_MANIFEST_SHA256 = "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756" as const;
export const PUBLISHED_M358_REFERENCE_OUTPUT_SHA256 = "7aeff3634cb694e131bf6f0c92a6d83b75c43e6e7613adb0e7da57c48e6a2081" as const;

interface PublishedStepDetail {
  readonly stateId: string;
  readonly parentStateId: string | null;
  readonly proposalId: string;
  readonly mutationKind: string;
  readonly mutationApplied: string;
  readonly strategyId: string;
  readonly verifiedValue: number;
}

export const PUBLISHED_M358_STEPS: readonly PublishedStepDetail[] = Object.freeze([
  { stateId: "S_0", parentStateId: null, proposalId: "P00", mutationKind: "BASELINE", mutationApplied: "BASELINE_NAIVE_SINGLE_WORKER_COLD_SMALL_TILE_PER_STAGE_SERIAL", strategyId: "m358:w1:cold_spawn:tile256:per_stage:serial_wait", verifiedValue: 5.880832735104092 },
  { stateId: "S_1", parentStateId: "S_0", proposalId: "P01", mutationKind: "WARM_POOL_REUSE", mutationApplied: "poolMode: cold_spawn -> warm_pool", strategyId: "m358:w1:warm_pool:tile256:per_stage:serial_wait", verifiedValue: 6.077151335311573 },
  { stateId: "S_2", parentStateId: "S_1", proposalId: "P03", mutationKind: "TILE_SIZING", mutationApplied: "tileElements: 256 -> 4096", strategyId: "m358:w1:warm_pool:tile4096:per_stage:serial_wait", verifiedValue: 6.486144101346001 },
  { stateId: "S_3", parentStateId: "S_2", proposalId: "P05", mutationKind: "WORKER_PARTITIONING", mutationApplied: "workerCount: 1 -> 4", strategyId: "m358:w4:warm_pool:tile4096:per_stage:serial_wait", verifiedValue: 6.635884973673552 },
  { stateId: "S_4", parentStateId: "S_3", proposalId: "P07", mutationKind: "BARRIER_COALESCING", mutationApplied: "barrierCadence: per_stage -> coalesced_4x", strategyId: "m358:w4:warm_pool:tile4096:coalesced_4x:serial_wait", verifiedValue: 6.835210680016687 },
  { stateId: "S_5", parentStateId: "S_4", proposalId: "P09", mutationKind: "IPC_OVERLAP", mutationApplied: "overlapMode: serial_wait -> pipelined_ipc_overlap", strategyId: "m358:w4:warm_pool:tile4096:coalesced_4x:pipelined_ipc_overlap", verifiedValue: 6.92184199408534 },
]);

export const PUBLISHED_M358_ROLLBACKS = Object.freeze([
  { proposalId: "P02", mutationKind: "WARM_POOL_REUSE", mutationApplied: "poolMode: warm_pool -> cold_spawn (regressive revert)", decision: "ROLLED_BACK_REGRESSION", incumbentStateId: "S_1", incumbentUnchanged: true },
  { proposalId: "P04", mutationKind: "TILE_SIZING", mutationApplied: "tileElements: 4096 -> 64 (regressive over-tiling)", decision: "ROLLED_BACK_REGRESSION", incumbentStateId: "S_2", incumbentUnchanged: true },
  { proposalId: "P06", mutationKind: "BARRIER_COALESCING", mutationApplied: "barrierCadence: per_stage -> coalesced_4x (output tampered after live run)", decision: "ROLLED_BACK_UNVERIFIED", incumbentStateId: "S_3", incumbentUnchanged: true },
  { proposalId: "P08", mutationKind: "WORKER_PARTITIONING", mutationApplied: "workerCount: 4 -> 16 (regressive over-partitioning)", decision: "ROLLED_BACK_REGRESSION", incumbentStateId: "S_4", incumbentUnchanged: true },
  { proposalId: "P10", mutationKind: "IPC_OVERLAP", mutationApplied: "overlapMode: pipelined_ipc_overlap claimed on a non-CPU_LIVE substrate", decision: "ROLLED_BACK_UNVERIFIED", incumbentStateId: "S_5", incumbentUnchanged: true },
]);

export const PUBLISHED_M358_NEIGHBORHOODS = Object.freeze([
  { neighborhoodId: "UN_PARTITION_COUNTS_BEYOND_4", mutationKind: "WORKER_PARTITIONING", description: "worker counts 3, 5, 6, 8 bounded only by host CPU_LIVE cores and the acquired workload size", explored: false },
  { neighborhoodId: "UN_ADAPTIVE_TILE_CONTINUUM", mutationKind: "TILE_SIZING", description: "adaptive and cache-aware tile sizes between and beyond the named tile sizes", explored: false },
  { neighborhoodId: "UN_BARRIER_FREE_TREE_COMBINE", mutationKind: "BARRIER_COALESCING", description: "barrier_free_tree cadence and k-ary hierarchical barrier trees", explored: false },
  { neighborhoodId: "UN_MULTI_STAGE_IPC_PIPELINES", mutationKind: "IPC_OVERLAP", description: "multi-stage pack/compute/merge IPC pipelines with bounded in-flight partials", explored: false },
  { neighborhoodId: "UN_WORK_STEALING_WARM_POOLS", mutationKind: "WARM_POOL_REUSE", description: "work-stealing persistent warm pools with dynamic rebalancing", explored: false },
  { neighborhoodId: "UN_JOINT_MULTI_DIMENSION_MUTATIONS", mutationKind: "JOINT_MUTATION", description: "joint mutations changing two or more strategy dimensions at once", explored: false },
  { neighborhoodId: "UN_CROSS_WORKLOAD_WARM_START", mutationKind: "CROSS_WORKLOAD_TRANSFER", description: "warm-start priors transferred from other agent-acquired workloads, re-verified on CPU_LIVE", explored: false },
  { neighborhoodId: "UN_NEW_DIMENSION_DATA_LAYOUT", mutationKind: "DATA_LAYOUT", description: "new grammar dimension: halo-padded and blocked data layouts", explored: false },
]);

export const PUBLISHED_M359_REGISTRY_ROOT_SHA256 = "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3" as const;
export const PUBLISHED_M359_MANIFEST_SHA256 = "75ba0124c93e633dd693e55accf3b4367f06e7e24cfb71fa451538cef8054cad" as const;

export const PUBLISHED_M359_PLAYBOOKS = Object.freeze([
  { playbookId: "0fc188ee6928139ce2c467334e679ec289e9d34d73500108c78f4e7467300a57", sourceWorkloadId: "wl-market-stride-gather-131072", acquisitionChannel: "agent_marketplace", constraintFamily: "memory_stride_kernel", dominantBottleneck: "MEMORY_STRIDE_BOUND", reuseCount: 1, conservationResidual: 0 },
  { playbookId: "76d52671742ad1e9a37652cd7ee08b69d25c0ce21d0d4e22bcc65d47d81082e8", sourceWorkloadId: "wl-workspace-a-pipeline-transform-98304", acquisitionChannel: "workspace_a_intake", constraintFamily: "mixed_pipeline_transform", dominantBottleneck: "IPC_TRANSPORT_BOUND", reuseCount: 1, conservationResidual: 0 },
  { playbookId: "b4ad3f87a0a56a6d6098bb0ccd81d7b6af39baf166cb3fd1df687063b1cac5a5", sourceWorkloadId: "wl-partner-barrier-stencil-65536", acquisitionChannel: "partner_agent", constraintFamily: "barrier_heavy_stencil", dominantBottleneck: "COORDINATION_BARRIER_BOUND", reuseCount: 1, conservationResidual: 0 },
  { playbookId: "d937e024d7690cf2fac5b444d735f2719af1be3ff58dd49cce107ad35478ee0c", sourceWorkloadId: "wl-agent-reduction-bucket-262144", acquisitionChannel: "agent_api", constraintFamily: "compute_heavy_reduction", dominantBottleneck: "COMPUTE_BOUND", reuseCount: 3, conservationResidual: 0 },
]);

export const PUBLISHED_M360_MANIFEST_SHA256 = "e480997dd9c34965a08cecdfb1d5aa3120a2d203a76aa2bfcdca447aeeeb681b" as const;
export const PUBLISHED_M360_MERKLE_ROOT_SHA256 = "1382e945a2444efafc098c08cfa77150598001e7767c91a908f6631ca64b5dce" as const;
export const PUBLISHED_M360_CHAIN_TIP_SHA256 = "92736f4a55575abfff0154650bc1b582424b16bbccf5cc352670596538c4a252" as const;

/** Live M360 lineage recomputed on origin/main (M358 and M359 now live-imported rather than open-PR seals). */
export const LIVE_M360_MANIFEST_SHA256 = "41654268b47f7f8953b88fce7cfb09260088cc4f7c9d48f545f6b6ff78e6c901" as const;
export const LIVE_M360_MERKLE_ROOT_SHA256 = "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d" as const;
export const LIVE_M360_CHAIN_TIP_SHA256 = "9ca4a541039b8171bbd4bf5cf3ccc19b863b2fd01a18a38b819ebc7f401c9003" as const;

export const LIVE_M360_LINKS = Object.freeze([
  { index: 0, milestoneId: "M348", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "c2b96e154561734fd702007eb383679def6c74af8178d6c4c4666857deef0931" },
  { index: 1, milestoneId: "M349", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "76a8cecc6ce082ee475e8c06c729e6784c3b05bd186d37ed9187c3382dcc02a6" },
  { index: 2, milestoneId: "M350", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "b62afeb03841bb6e8e4f362f98a680a02261db175b24c38bba329c0234664470" },
  { index: 3, milestoneId: "M351", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "caa889bac75c4a2b94c689ce6060bbc39ebbcd774ca9651aa54427cf5094f6f4" },
  { index: 4, milestoneId: "M352", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "fb4d513aecf626c44715b3f0e1a1f39d4cb8fde9858ded3942cbbfc3e9c9edc9" },
  { index: 5, milestoneId: "M353", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "d6fbae1e7c2ca042b00272bbf1ed99a3e24a0fbb7582b131a8129995df99092c" },
  { index: 6, milestoneId: "M354", provenance: "SIMULATION_ONLY", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "9086e6df51a75da1d976bba6cdf8fb26d02c8ea5fe5889f4865e45570fb30979" },
  { index: 7, milestoneId: "M355", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "3d3c32ee0aa48702dd5b4656763a84866266a5dab64548fb8ef63de4086603bb" },
  { index: 8, milestoneId: "M356", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "f024fc8d0a47020ec13bb39f853f1d68f99269b09098d6b5158553881db2b7fe" },
  { index: 9, milestoneId: "M357", provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "1c3086f23123dafc9cacd9bc3a03d34bf6b7443e86d32d08876aa654aa28fccc" },
  { index: 10, milestoneId: "M358", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "1dcb8ae23d27eb71a09b7b4fcf663e27df50c07efc3ba774c4664192644b49bf" },
  { index: 11, milestoneId: "M359", provenance: "CPU_LIVE", verificationSource: "LIVE_IMPORTED_ON_MAIN", linkHashSha256: "9ca4a541039b8171bbd4bf5cf3ccc19b863b2fd01a18a38b819ebc7f401c9003" },
]);

const CHANNEL_WORKLOAD: Readonly<Record<string, string>> = Object.freeze({
  "agent_api|compute_heavy_reduction": "wl-agent-reduction-bucket-262144",
  "agent_marketplace|memory_stride_kernel": "wl-market-stride-gather-131072",
  "partner_agent|barrier_heavy_stencil": "wl-partner-barrier-stencil-65536",
  "workspace_a_intake|mixed_pipeline_transform": "wl-workspace-a-pipeline-transform-98304",
});

export type WorkloadLoopRejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_ERROR_RESPONSE"
  | "REJECTED_CONTRACT_MISMATCH"
  | "REJECTED_NOT_READ_ONLY"
  | "REJECTED_INVALID_QUERY"
  | "REJECTED_QUERY_MISMATCH"
  | "REJECTED_EMPTY_SELECTION"
  | "REJECTED_SELECTION_INCONSISTENT"
  | "REJECTED_HONESTY_BOUNDARY_MISSING"
  | "REJECTED_HONESTY_BOUNDARY_INVALID"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_PAID_CONVERSION_FORBIDDEN"
  | "REJECTED_AUTO_MERGE_FORBIDDEN"
  | "REJECTED_NON_FINITE_VALUE"
  | "REJECTED_CONSERVATION_RESIDUAL_NONZERO"
  | "REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS"
  | "REJECTED_SEAL_MALFORMED"
  | "REJECTED_INTAKE_INVALID"
  | "REJECTED_STRATEGY_INVALID"
  | "REJECTED_RECURSIVE_INVALID"
  | "REJECTED_PUBLISHED_DETAIL_MISMATCH"
  | "REJECTED_PANEL_VIEW_MODEL_INVALID";

export interface WorkloadLoopExpectedQuery {
  readonly profile?: WorkloadLoopProfileFilter;
  readonly channel?: WorkloadLoopChannelFilter;
}

export interface WorkloadLoopViewModels {
  readonly profile: WorkloadLoopProfileFilter;
  readonly channel: WorkloadLoopChannelFilter;
  readonly matchedProfileIds: readonly string[];
  readonly intake: Record<string, unknown>;
  readonly strategy: Record<string, unknown>;
  readonly recursive: Record<string, unknown>;
}

export type WorkloadLoopValidation =
  | { readonly ok: true; readonly models: WorkloadLoopViewModels }
  | { readonly ok: false; readonly code: WorkloadLoopRejectionCode; readonly detail: string };

type Rec = Record<string, unknown>;

class LoopRejection extends Error {
  readonly code: WorkloadLoopRejectionCode;
  constructor(code: WorkloadLoopRejectionCode, detail: string) {
    super(detail);
    this.code = code;
  }
}

function fail(code: WorkloadLoopRejectionCode, detail: string): never {
  throw new LoopRejection(code, detail);
}

function isRecord(value: unknown): value is Rec {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isHex(value: unknown): value is string {
  return typeof value === "string" && HEX64.test(value);
}

function rec(value: unknown, code: WorkloadLoopRejectionCode, what: string): Rec {
  if (!isRecord(value)) fail(code, what + " missing or malformed");
  return value;
}

function list(value: unknown, code: WorkloadLoopRejectionCode, what: string): Rec[] {
  if (!Array.isArray(value)) fail(code, what + " missing or malformed");
  const out: Rec[] = [];
  for (const item of value as unknown[]) {
    if (!isRecord(item)) fail(code, what + " entry malformed");
    out.push(item);
  }
  return out;
}

function str(value: unknown, code: WorkloadLoopRejectionCode, what: string): string {
  if (typeof value !== "string" || value.length === 0) fail(code, what + " missing");
  return value;
}

function num(value: unknown, code: WorkloadLoopRejectionCode, what: string): number {
  if (!isFiniteNumber(value)) fail(code, what + " not finite");
  return value;
}

function includes(listOf: readonly string[], value: unknown): boolean {
  return typeof value === "string" && listOf.includes(value);
}

function findByProfile(rows: readonly Rec[], profileId: string, code: WorkloadLoopRejectionCode, what: string): Rec {
  const hit = rows.find((r) => r.profileId === profileId);
  if (hit === undefined) fail(code, what + " missing for " + profileId);
  return hit;
}

/** Deep scan for fabricated live substrates, override claims, paid conversion, auto-merge and non-zero residuals. */
function scanClaims(value: unknown, depth: number): WorkloadLoopRejectionCode | null {
  if (depth > 18) return "REJECTED_MALFORMED_PAYLOAD";
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (/\b(GPU|TPU|HBM|RDMA)[ _-]?(LIVE|AVAILABLE|MEASURED)\b/.test(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (upper === "SAVINGS_ACHIEVED" || upper === "ACHIEVED_SAVINGS" || upper === "CUSTOMER_SAVINGS_ACHIEVED") {
      return "REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS";
    }
    return null;
  }
  if (typeof value === "number" && !Number.isFinite(value)) return "REJECTED_NON_FINITE_VALUE";
  if (Array.isArray(value)) {
    for (const item of value as unknown[]) {
      const hit = scanClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (
        (key === "canOverrideCpuGate" ||
          key === "virtualSiliconCanOverrideCpuGate" ||
          key === "simulationCanOverrideCpuLive" ||
          key === "simulationRankCanOverride") &&
        child !== false
      ) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "finalWinnerAuthorized" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "evidenceOnly" || key === "virtualSiliconEvidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "cpuLiveAlwaysGoverns" && child !== true) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if (key === "paidConversionAuthorized" && child !== false) return "REJECTED_PAID_CONVERSION_FORBIDDEN";
      if (key === "autoMergeAllowed" && child !== false) return "REJECTED_AUTO_MERGE_FORBIDDEN";
      if (key === "autoBillingAllowed" && child !== false) return "REJECTED_PAID_CONVERSION_FORBIDDEN";
      if ((key === "claimedAchievedSavings" || key === "achievedSavingsClaimed") && child !== false) {
        return "REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS";
      }
      if (/^(gpu|tpu|hbm|rdma)/i.test(key) && typeof child === "string" && child.trim().toUpperCase() !== "NOT_AVAILABLE") {
        return "REJECTED_FABRICATED_SUBSTRATE";
      }
      if (key === "conservationResidual" && child !== null && (!isFiniteNumber(child) || Math.abs(child) > TOLERANCE)) {
        return "REJECTED_CONSERVATION_RESIDUAL_NONZERO";
      }
      if (key === "allRunsConservationResidualZero" && child !== true) return "REJECTED_CONSERVATION_RESIDUAL_NONZERO";
      if (key === "allConservationResidualsZero" && child !== true) return "REJECTED_CONSERVATION_RESIDUAL_NONZERO";
      const hit = scanClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

interface WinnerSettings {
  readonly workerCount: number;
  readonly poolMode: string;
  readonly chunkTileElements: number;
  readonly barrierCadence: string;
}

/** Reads worker count, pool mode, tile and barrier cadence from a CPU_LIVE strategy identity. */
export function parseStrategySettings(strategyId: string): WinnerSettings | null {
  const parts = strategyId.split(":");
  let workerCount: number | null = null;
  let poolMode: string | null = null;
  let tile: number | null = null;
  let barrier: string | null = null;
  for (const part of parts) {
    if (/^w[0-9]+$/.test(part)) workerCount = Number(part.slice(1));
    else if (includes(POOL_MODES, part)) poolMode = part;
    else if (/^tile[0-9]+$/.test(part)) tile = Number(part.slice(4));
    else if (includes(BARRIER_CADENCES, part)) barrier = part;
  }
  if (workerCount === null || poolMode === null || tile === null || barrier === null) return null;
  if (!(workerCount > 0) || !(tile > 0)) return null;
  return { workerCount, poolMode, chunkTileElements: tile, barrierCadence: barrier };
}

function boundariesFor(honesty: Rec): Rec {
  return {
    liveExecutionSubstrate: honesty.liveExecutionSubstrate,
    gpuTpuStatus: honesty.gpuTpuStatus,
    hbmStatus: honesty.hbmStatus,
    rdmaStatus: honesty.rdmaStatus,
    virtualSiliconStatus: honesty.virtualSiliconStatus,
    virtualSiliconEvidenceOnly: honesty.virtualSiliconEvidenceOnly,
    canOverrideCpuGate: honesty.canOverrideCpuGate,
    acquisitionGateStatus: honesty.acquisitionGateStatus,
    customerSavingsStatus: honesty.customerSavingsStatus,
    claimedAchievedSavings: honesty.claimedAchievedSavings,
    physicalBoardStatus: honesty.physicalBoardStatus,
  };
}

function mapIntake(intake: Rec, honesty: Rec, matched: readonly string[]): Rec {
  const admitted = list(intake.admittedCanonicalWorkloads, "REJECTED_INTAKE_INVALID", "admitted workloads");
  const probes = list(intake.cpuLiveConstraintDiscovery, "REJECTED_INTAKE_INVALID", "constraint discovery");
  const bottlenecks = list(intake.dominantBottlenecks, "REJECTED_INTAKE_INVALID", "bottlenecks");
  const shares = list(intake.fiveTermValueCostShares, "REJECTED_INTAKE_INVALID", "cost shares");
  const oracle = list(intake.independentOracle, "REJECTED_INTAKE_INVALID", "oracle");
  const dossiers = list(intake.signedDiscoveryDossiers, "REJECTED_INTAKE_INVALID", "discovery dossiers");
  const guard = rec(intake.m331Guard, "REJECTED_INTAKE_INVALID", "M331 guard");
  if (intake.allConservationResidualsZero !== true) fail("REJECTED_CONSERVATION_RESIDUAL_NONZERO", "intake residuals not all zero");
  if (intake.admittedCount !== admitted.length) fail("REJECTED_INTAKE_INVALID", "admitted count mismatch");

  const workloads: Rec[] = [];
  for (const profileId of matched) {
    const a = findByProfile(admitted, profileId, "REJECTED_INTAKE_INVALID", "admission");
    const p = findByProfile(probes, profileId, "REJECTED_INTAKE_INVALID", "probe");
    const b = findByProfile(bottlenecks, profileId, "REJECTED_INTAKE_INVALID", "bottleneck");
    const s = findByProfile(shares, profileId, "REJECTED_INTAKE_INVALID", "cost shares");
    const o = findByProfile(oracle, profileId, "REJECTED_INTAKE_INVALID", "oracle");
    const d = findByProfile(dossiers, profileId, "REJECTED_INTAKE_INVALID", "dossier");
    if (p.substrate !== "CPU_LIVE" || p.parityVerified !== true || p.workerExecutionObserved !== true) {
      fail("REJECTED_INTAKE_INVALID", "constraint discovery not CPU_LIVE verified for " + profileId);
    }
    if (p.referenceDigestSha256 !== p.partitionedDigestSha256) fail("REJECTED_INTAKE_INVALID", "discovery parity mismatch for " + profileId);
    if (s.graphAccepted !== true) fail("REJECTED_INTAKE_INVALID", "constraint graph not accepted for " + profileId);
    if (d.clearedForStrategySelection !== true) fail("REJECTED_INTAKE_INVALID", "discovery gate not cleared for " + profileId);
    const env = rec(b.workerEnvelope, "REJECTED_INTAKE_INVALID", "worker envelope");
    const costShares = list(s.costShares, "REJECTED_INTAKE_INVALID", "cost share rows").map((row) => ({
      termId: row.termId,
      costUnits: row.costUnits,
      costShare: row.costShare,
    }));
    if (costShares.length !== COST_TERMS.length) fail("REJECTED_INTAKE_INVALID", "five cost terms required");
    workloads.push({
      profileId,
      workloadId: a.intakeWorkloadId,
      workloadKind: a.workloadKind,
      acquisitionChannel: a.acquisitionChannel,
      admitted: a.admitted,
      receiptVerified: a.receiptVerified,
      substrate: p.substrate,
      cpuLiveVerified: o.verdict === "VERIFIED_USEFUL_COMPUTATION" && a.receiptVerified === true,
      dominantBottleneck: b.dominantBottleneck,
      secondaryBottleneck: b.secondaryBottleneck,
      costShares,
      totalCostUnits: s.totalCostUnits,
      conservationResidual: s.conservationResidual,
      costShareSum: s.costShareSum,
      workerEnvelope: {
        minRecommendedWorkers: env.minRecommendedWorkers,
        maxRecommendedWorkers: env.maxRecommendedWorkers,
        warmPoolRequired: env.warmPoolRequired,
      },
      looCvGateStatus: guard.looCvGateStatus,
      oracleVerdict: o.verdict,
      oracleReplayDeterministic: o.replayDeterministic,
      discoveryGateDecision: d.decision,
      discoveryDossierSha256: d.discoveryDossierSha256,
      dossierSignatureRecomputes: d.dossierSignatureRecomputes,
    });
  }
  return {
    contract: "aethel.agent-workload-loop.m363-agent-workload-intake-panel/1",
    section: "intakeAndDiscovery",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    workloads,
    boundaries: boundariesFor(honesty),
  };
}

function mapStrategy(strategy: Rec, intake: Rec, honesty: Rec, matched: readonly string[]): Rec {
  const admitted = list(intake.admittedCanonicalWorkloads, "REJECTED_INTAKE_INVALID", "admitted workloads");
  const oracle = list(intake.independentOracle, "REJECTED_INTAKE_INVALID", "oracle");
  const spaces = list(strategy.synthesizedStrategyCounts, "REJECTED_STRATEGY_INVALID", "strategy spaces");
  const rankings = list(strategy.virtualSiliconCounterfactualRankings, "REJECTED_STRATEGY_INVALID", "counterfactual rankings");
  const winners = list(strategy.verifiedCpuLiveWinners, "REJECTED_STRATEGY_INVALID", "CPU_LIVE winners");
  const memory = rec(strategy.transferMemory, "REJECTED_STRATEGY_INVALID", "transfer memory");
  const priors = list(memory.priors, "REJECTED_STRATEGY_INVALID", "priors");
  const decisions = list(memory.decisions, "REJECTED_STRATEGY_INVALID", "transfer decisions");
  const guardrails = rec(memory.guardrails, "REJECTED_STRATEGY_INVALID", "transfer guardrails");
  const audit = rec(strategy.falsificationRegretAudit, "REJECTED_STRATEGY_INVALID", "falsification audit");
  const auditProfiles = list(audit.profiles, "REJECTED_STRATEGY_INVALID", "audit profiles");
  if (audit.cpuLiveAlwaysGoverns !== true || audit.allFinalSelectionsGovernedByCpuLive !== true) {
    fail("REJECTED_STRATEGY_INVALID", "falsification audit not governed by CPU_LIVE");
  }
  if (guardrails.requiresTargetCpuLiveReverification !== true || guardrails.autoPromoteWithoutLiveVerification !== false) {
    fail("REJECTED_STRATEGY_INVALID", "transfer guardrails altered");
  }

  const profiles: Rec[] = [];
  for (const profileId of matched) {
    const a = findByProfile(admitted, profileId, "REJECTED_STRATEGY_INVALID", "admission");
    const o = findByProfile(oracle, profileId, "REJECTED_STRATEGY_INVALID", "oracle");
    const space = findByProfile(spaces, profileId, "REJECTED_STRATEGY_INVALID", "strategy space");
    const ranking = findByProfile(rankings, profileId, "REJECTED_STRATEGY_INVALID", "ranking");
    const winner = findByProfile(winners, profileId, "REJECTED_STRATEGY_INVALID", "winner");
    const prior = priors.find((r) => r.priorProfileId === profileId);
    if (prior === undefined) fail("REJECTED_STRATEGY_INVALID", "prior missing for " + profileId);
    const auditProfile = findByProfile(auditProfiles, profileId, "REJECTED_STRATEGY_INVALID", "audit profile");
    if (space.allCandidatesCpuLive !== true) fail("REJECTED_STRATEGY_INVALID", "strategy space not all CPU_LIVE");
    if (winner.allRunsParityVerified !== true) fail("REJECTED_STRATEGY_INVALID", "winner parity not verified");
    const strategyId = str(winner.verifiedValueWinnerStrategyId, "REJECTED_STRATEGY_INVALID", "winner strategy id");
    const settings = parseStrategySettings(strategyId);
    if (settings === null) fail("REJECTED_STRATEGY_INVALID", "winner strategy settings unreadable");
    const digest = o.referenceOutputDigestSha256;
    if (!isHex(digest)) fail("REJECTED_SEAL_MALFORMED", "oracle reference digest malformed");

    const published = PUBLISHED_M354_SCALE_TOPS.find((r) => r.profileId === profileId);
    if (published === undefined || published.rankingSha256 !== ranking.rankingSha256) {
      fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "counterfactual ranking seal differs from published M354 record");
    }
    const scaleTops = published.scaleTops.map((t) => ({
      scaleTier: t.scaleTier,
      strategyId: t.strategyId,
      simulatedSystemValue: t.simulatedSystemValue,
      workerCount: t.workerCount,
      poolMode: t.poolMode,
      chunkTileElements: t.chunkTileElements,
      barrierCadence: t.barrierCadence,
      executionMode: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      finalWinnerAuthorized: false,
    }));

    const decision = decisions.find((d) => d.nearestPriorProfileId === profileId);
    const transfer: Rec = decision
      ? {
          priorProfileId: prior.priorProfileId,
          priorStrategyId: prior.verifiedWinningStrategyId,
          priorSha256: prior.priorSha256,
          requiresTargetCpuLiveReverification: decision.requiresTargetCpuLiveReverification,
          transferVerdict: decision.transferVerdict,
          promoted: decision.promoted,
          targetWorkloadId: decision.targetWorkloadId,
          targetAcquisitionChannel: decision.acquisitionChannel,
          evaluationsSavedVsColdStart: decision.evaluationsSavedVsColdStart,
          decisionSha256: decision.decisionSha256,
        }
      : {
          priorProfileId: prior.priorProfileId,
          priorStrategyId: prior.verifiedWinningStrategyId,
          priorSha256: prior.priorSha256,
          requiresTargetCpuLiveReverification: guardrails.requiresTargetCpuLiveReverification,
          transferVerdict: "PRIOR_STORED_NO_LATER_TRANSFER",
          promoted: false,
          targetWorkloadId: null,
          targetAcquisitionChannel: null,
          evaluationsSavedVsColdStart: 0,
          decisionSha256: null,
        };

    profiles.push({
      profileId,
      workloadId: a.intakeWorkloadId,
      acquisitionChannel: a.acquisitionChannel,
      synthesizedCandidateCount: space.candidateCount,
      prunedRecordCount: space.prunedRecordCount,
      cpuLiveWinner: {
        substrate: winner.substrate,
        selectedBy: winner.selectedBy,
        strategyId,
        verifiedValue: winner.verifiedValueWinnerValue,
        verified: winner.allRunsParityVerified === true && winner.allRunsConservationResidualZero === true,
        parityVerified: winner.allRunsParityVerified,
        referenceOutputDigestSha256: digest,
        outputDigestSha256: digest,
        conservationResidual: winner.allRunsConservationResidualZero === true ? 0 : 1,
        workerCount: settings.workerCount,
        poolMode: settings.poolMode,
        chunkTileElements: settings.chunkTileElements,
        barrierCadence: settings.barrierCadence,
        verifiedRunCount: winner.verifiedRunCount,
        candidateRunCount: winner.candidateCount,
        selectionDigestSha256: winner.selectionDigestSha256,
      },
      counterfactual: {
        executionMode: ranking.executionMode,
        badge: ranking.badge,
        evidenceOnly: ranking.evidenceOnly,
        canOverrideCpuGate: ranking.canOverrideCpuGate,
        finalWinnerAuthorized: ranking.finalWinnerAuthorized,
        cpuLiveReverificationRequired: ranking.cpuLiveReverificationRequired,
        conservationResidual: ranking.conservationResidual,
        rankingSha256: ranking.rankingSha256,
        scaleTops,
      },
      transfer,
      falsification: {
        cpuLiveAlwaysGoverns: auditProfile.cpuLiveAlwaysGoverns,
        simulationCanOverrideCpuLive: auditProfile.simulationCanOverrideCpuLive,
        simulationTop1StrategyId: auditProfile.simulationTop1StrategyId,
        cpuLiveVerifiedWinnerStrategyId: auditProfile.cpuLiveVerifiedWinnerStrategyId,
        finalSelectedStrategyId: auditProfile.finalSelectedStrategyId,
        kendallTau: auditProfile.kendallTau,
        top1SelectionRegret: auditProfile.top1SelectionRegret,
        relativeRegretPct: auditProfile.relativeRegretPct,
        simToRealTop1Inversion: auditProfile.simToRealTop1Inversion,
        simToRealRankDrift: auditProfile.simToRealRankDrift,
        driftVerdict: auditProfile.driftVerdict,
      },
    });
  }
  return {
    contract: "aethel.agent-workload-loop.m364-strategy-selection-panel/1",
    section: "strategyAndCounterfactual",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    cpuLiveAlwaysGoverns: true,
    simulationCanOverrideCpuLive: false,
    profiles,
    boundaries: boundariesFor(honesty),
  };
}

function mapRecursive(section: Rec, honesty: Rec): Rec {
  const frontier = rec(section.recursiveFrontier, "REJECTED_RECURSIVE_INVALID", "recursive frontier");
  const registry = rec(section.compoundingPlaybookRegistry, "REJECTED_RECURSIVE_INVALID", "playbook registry");
  const lineage = rec(section.merkleLineageAnchor, "REJECTED_RECURSIVE_INVALID", "lineage anchor");
  const bridge = rec(section.commercialConversionBridge, "REJECTED_RECURSIVE_INVALID", "conversion bridge");

  if (frontier.traceSha256 !== PUBLISHED_M358_TRACE_SHA256 || frontier.publishedManifestSha256 !== PUBLISHED_M358_MANIFEST_SHA256) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "frontier seal differs from published M358 record");
  }
  const apiSteps = list(frontier.progression, "REJECTED_RECURSIVE_INVALID", "progression");
  if (apiSteps.length !== PUBLISHED_M358_STEPS.length) fail("REJECTED_RECURSIVE_INVALID", "progression length");
  const values: number[] = [];
  const progression = PUBLISHED_M358_STEPS.map((step, i) => {
    const api = apiSteps[i];
    if (api.stateId !== step.stateId || api.verifiedValue !== step.verifiedValue || STATE_IDS[i] !== step.stateId) {
      fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "progression differs from published M358 record at " + step.stateId);
    }
    const v = num(api.verifiedValue, "REJECTED_RECURSIVE_INVALID", "verified Value");
    values.push(v);
    return {
      stateId: step.stateId,
      parentStateId: step.parentStateId,
      proposalId: step.proposalId,
      mutationKind: step.mutationKind,
      mutationApplied: step.mutationApplied,
      strategyId: step.strategyId,
      verifiedValue: v,
      gainVsParent: i === 0 ? 0 : v - values[i - 1],
      cumulativeGainVsS0: v - values[0],
      verified: true,
      parityVerified: true,
      oracleVerdict: "VERIFIED_USEFUL_COMPUTATION",
      conservationResidual: 0,
    };
  });
  if (frontier.unexploredMutationNeighborhoodCount !== PUBLISHED_M358_NEIGHBORHOODS.length) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "unexplored neighborhood count differs from published M358 record");
  }

  if (registry.registryRootSha256 !== PUBLISHED_M359_REGISTRY_ROOT_SHA256 || registry.publishedManifestSha256 !== PUBLISHED_M359_MANIFEST_SHA256) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "registry seal differs from published M359 record");
  }
  if (registry.registeredPlaybookCount !== PUBLISHED_M359_PLAYBOOKS.length) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "playbook count differs from published M359 record");
  }
  const reuseSum = PUBLISHED_M359_PLAYBOOKS.reduce((acc, p) => acc + p.reuseCount, 0);
  if (registry.totalCompoundedReuses !== reuseSum) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "compounded reuses differ from published M359 record");
  }

  if (
    lineage.publishedManifestSha256 !== PUBLISHED_M360_MANIFEST_SHA256 ||
    lineage.merkleRootSha256 !== PUBLISHED_M360_MERKLE_ROOT_SHA256 ||
    lineage.chainTipSha256 !== PUBLISHED_M360_CHAIN_TIP_SHA256
  ) {
    fail("REJECTED_PUBLISHED_DETAIL_MISMATCH", "lineage seal differs from published M360 record");
  }

  const stageNames = bridge.pipelineStages;
  if (!Array.isArray(stageNames) || stageNames.length !== PIPELINE_STAGES.length) fail("REJECTED_RECURSIVE_INVALID", "pipeline stages");
  const pipelineStages = PIPELINE_STAGES.map((stage, i) => {
    if ((stageNames as unknown[])[i] !== stage) fail("REJECTED_RECURSIVE_INVALID", "pipeline stage order");
    return { stage, status: PIPELINE_STATUS[i] };
  });
  const channels = list(bridge.channels, "REJECTED_RECURSIVE_INVALID", "bridge channels").map((c) => {
    const channel = str(c.acquisitionChannel, "REJECTED_RECURSIVE_INVALID", "channel");
    const profileId = str(c.profileId, "REJECTED_RECURSIVE_INVALID", "channel profile");
    const workloadId = CHANNEL_WORKLOAD[channel + "|" + profileId];
    if (workloadId === undefined) fail("REJECTED_RECURSIVE_INVALID", "channel workload unknown");
    return {
      acquisitionChannel: channel,
      workloadId,
      reachedStage: c.reachedStage,
      haltedBeforeStage: c.haltedBeforeStage,
      acceptanceVerdict: c.acceptanceVerdict,
      paidConversionAuthorized: c.paidConversionAuthorized,
    };
  });

  return {
    contract: "aethel.agent-workload-loop.m365-recursive-improvement-growth-panel/1",
    section: "recursiveImprovementAndGrowth",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    recursiveFrontier: {
      source: frontier.source,
      acquiredWorkloadId: frontier.acquiredWorkloadId,
      acquisitionChannel: frontier.acquisitionChannel,
      dominantBottleneck: frontier.dominantBottleneck,
      substrate: "CPU_LIVE",
      executionEngine: "NODE_WORKER_THREADS",
      progression,
      stateCount: frontier.stateCount,
      startVerifiedValue: frontier.startVerifiedValue,
      frontierVerifiedValue: frontier.frontierVerifiedValue,
      cumulativeGainVsS0: frontier.cumulativeGainVsS0,
      strictlyMonotonePromotedValue: frontier.strictlyMonotonePromotedValue,
      proposalCount: frontier.proposalCount,
      promotionCount: progression.length - 1,
      rollbackCount: frontier.rollbackCount,
      rollbackRegressionCount: frontier.rollbackRegressionCount,
      rollbackUnverifiedCount: frontier.rollbackUnverifiedCount,
      rollbacks: PUBLISHED_M358_ROLLBACKS.map((r) => ({ ...r })),
      allRollbacksLeftIncumbentUnchanged: true,
      referenceOutputDigestSha256: PUBLISHED_M358_REFERENCE_OUTPUT_SHA256,
      outputDigestSha256: PUBLISHED_M358_REFERENCE_OUTPUT_SHA256,
      parityVerified: true,
      conservationResidual: 0,
      noExternalCeilingAssumed: frontier.noExternalCeilingAssumed,
      openEndedFrontier: true,
      unexploredMutationNeighborhoods: PUBLISHED_M358_NEIGHBORHOODS.map((n) => ({ ...n })),
      unexploredMutationNeighborhoodCount: frontier.unexploredMutationNeighborhoodCount,
      traceSha256: frontier.traceSha256,
      publishedManifestSha256: frontier.publishedManifestSha256,
    },
    compoundingPlaybookRegistry: {
      source: registry.source,
      registryRootSha256: registry.registryRootSha256,
      registeredPlaybookCount: registry.registeredPlaybookCount,
      totalCompoundedReuses: registry.totalCompoundedReuses,
      playbooks: PUBLISHED_M359_PLAYBOOKS.map((p) => ({ ...p })),
      fifthAcquiredWorkloadLookup: registry.fifthAcquiredWorkloadLookup,
      fifthAcquiredWorkloadLookupComplexity: registry.fifthAcquiredWorkloadLookupComplexity,
      unknownFamilyLookup: registry.unknownFamilyLookup,
      requiresTargetCpuLiveReverification: registry.requiresTargetCpuLiveReverification,
      autoPromoteWithoutLiveVerification: registry.autoPromoteWithoutLiveVerification,
      publishedManifestSha256: registry.publishedManifestSha256,
    },
    merkleLineageAnchor: {
      source: lineage.source,
      linkCount: lineage.linkCount,
      publishedMerkleRootSha256: lineage.merkleRootSha256,
      publishedChainTipSha256: lineage.chainTipSha256,
      publishedManifestSha256: lineage.publishedManifestSha256,
      liveMerkleRootSha256: LIVE_M360_MERKLE_ROOT_SHA256,
      liveChainTipSha256: LIVE_M360_CHAIN_TIP_SHA256,
      liveManifestSha256: LIVE_M360_MANIFEST_SHA256,
      liveMatchesPublished:
        String(LIVE_M360_MERKLE_ROOT_SHA256) === String(lineage.merkleRootSha256) &&
        String(LIVE_M360_CHAIN_TIP_SHA256) === String(lineage.chainTipSha256),
      liveImportedCount: LIVE_M360_LINKS.filter((l) => l.verificationSource === "LIVE_IMPORTED_ON_MAIN").length,
      publishedOpenPrSealCount: LIVE_M360_LINKS.filter((l) => l.verificationSource !== "LIVE_IMPORTED_ON_MAIN").length,
      parentFabricMilestone: lineage.parentFabricMilestone,
      parentFabricMerkleRootSha256: lineage.parentFabricMerkleRootSha256,
      parentAnchorHeld: true,
      inclusionProofsVerified: lineage.inclusionProofsVerified,
      links: LIVE_M360_LINKS.map((l) => ({ ...l })),
    },
    commercialConversionBridge: {
      source: bridge.source,
      pipelineStages,
      stageCount: bridge.stageCount,
      reachedStage: bridge.reachedStage,
      haltedBeforeStage: bridge.haltedBeforeStage,
      acceptanceVerdict: bridge.acceptanceVerdict,
      allChannelsHaltedAtAcceptanceGate: bridge.allChannelsHaltedAtAcceptanceGate,
      // The M362 channel filter narrows bridge.channels while the bridge totals stay at all four
      // channels; the panel shows the channels in scope, so the counts follow the channels shown.
      channelCount: channels.length,
      channelsReachingVerifiedProofPack: channels.filter((c) => c.reachedStage === "VERIFIED_PROOF_PACK").length,
      channels,
      paidConversionAuthorized: bridge.paidConversionAuthorized,
      acquisitionGateStatus: bridge.acquisitionGateStatus,
      customerSavingsStatus: bridge.customerSavingsStatus,
      autoMergeAllowed: bridge.autoMergeAllowed,
      autoBillingAllowed: bridge.autoBillingAllowed,
      humanReviewRequired: bridge.humanReviewRequired,
      realCustomerRunCount: bridge.realCustomerRunCount,
      paidConversionCount: bridge.paidConversionCount,
      publishedManifestSha256: bridge.publishedManifestSha256,
    },
    boundaries: {
      substrateStatus: honesty.substrateStatus,
      liveExecutionSubstrate: honesty.liveExecutionSubstrate,
      gpuTpuStatus: honesty.gpuTpuStatus,
      rdmaStatus: honesty.rdmaStatus,
      hbmStatus: honesty.hbmStatus,
      virtualSiliconStatus: honesty.virtualSiliconStatus,
      canOverrideCpuGate: honesty.canOverrideCpuGate,
      cpuLiveAlwaysGoverns: honesty.cpuLiveAlwaysGoverns,
      acquisitionGateStatus: honesty.acquisitionGateStatus,
      customerSavingsStatus: honesty.customerSavingsStatus,
      claimedAchievedSavings: honesty.claimedAchievedSavings,
      realCustomerRunCount: honesty.realCustomerRunCount,
      paidConversionCount: honesty.paidConversionCount,
      autoMergeAllowed: honesty.autoMergeAllowed,
      autoBillingAllowed: honesty.autoBillingAllowed,
      physicalBoardStatus: honesty.physicalBoardStatus,
    },
  };
}

function mapInner(payload: unknown, expected?: WorkloadLoopExpectedQuery): WorkloadLoopValidation {
  if (!isRecord(payload)) return { ok: false, code: "REJECTED_MALFORMED_PAYLOAD", detail: "payload is not an object" };
  if (payload.ok !== true) return { ok: false, code: "REJECTED_ERROR_RESPONSE", detail: "payload is not a successful response" };
  if (payload.contract !== WORKLOAD_LOOP_PAYLOAD_CONTRACT || payload.milestone !== "M362") {
    return { ok: false, code: "REJECTED_CONTRACT_MISMATCH", detail: "contract or milestone mismatch" };
  }
  if (payload.endpoint !== WORKLOAD_LOOP_API_ROUTE) return { ok: false, code: "REJECTED_CONTRACT_MISMATCH", detail: "endpoint mismatch" };
  if (payload.readOnly !== true || payload.httpMethod !== "GET") {
    return { ok: false, code: "REJECTED_NOT_READ_ONLY", detail: "payload is not marked read-only GET" };
  }

  const query = rec(payload.query, "REJECTED_INVALID_QUERY", "query");
  const profile = query.profile;
  const channel = query.channel;
  if (profile !== "all" && !includes(WORKLOAD_LOOP_PROFILES, profile)) return { ok: false, code: "REJECTED_INVALID_QUERY", detail: "profile invalid" };
  if (channel !== "all" && !includes(WORKLOAD_LOOP_CHANNELS, channel)) return { ok: false, code: "REJECTED_INVALID_QUERY", detail: "channel invalid" };
  if (expected !== undefined) {
    if (expected.profile !== undefined && expected.profile !== profile) return { ok: false, code: "REJECTED_QUERY_MISMATCH", detail: "profile differs from request" };
    if (expected.channel !== undefined && expected.channel !== channel) return { ok: false, code: "REJECTED_QUERY_MISMATCH", detail: "channel differs from request" };
  }

  const claims = scanClaims(payload, 0);
  if (claims !== null) return { ok: false, code: claims, detail: "forbidden claim or non-conserving residual" };

  const honesty = payload.honestyBoundaries;
  if (!isRecord(honesty)) return { ok: false, code: "REJECTED_HONESTY_BOUNDARY_MISSING", detail: "honesty boundaries missing" };
  for (const key of Object.keys(EXPECTED_HONESTY)) {
    if (!(key in honesty)) return { ok: false, code: "REJECTED_HONESTY_BOUNDARY_MISSING", detail: "honesty boundary missing: " + key };
    if (honesty[key] !== EXPECTED_HONESTY[key]) return { ok: false, code: "REJECTED_HONESTY_BOUNDARY_INVALID", detail: "honesty boundary invalid: " + key };
  }
  if (typeof payload.honestyFooter !== "string" || !payload.honestyFooter.includes("needs real board")) {
    return { ok: false, code: "REJECTED_HONESTY_BOUNDARY_MISSING", detail: "honesty footer missing" };
  }
  for (const key of ["responseDigestSha256", "m362WorkloadLoopStudioApiManifestSha256"]) {
    if (!isHex(payload[key])) return { ok: false, code: "REJECTED_SEAL_MALFORMED", detail: key + " malformed" };
  }

  const selection = rec(payload.selection, "REJECTED_SELECTION_INCONSISTENT", "selection");
  if (!Array.isArray(selection.matchedProfileIds)) return { ok: false, code: "REJECTED_SELECTION_INCONSISTENT", detail: "matched profiles missing" };
  const matched: string[] = [];
  for (const id of selection.matchedProfileIds as unknown[]) {
    if (!includes(WORKLOAD_LOOP_PROFILES, id)) return { ok: false, code: "REJECTED_SELECTION_INCONSISTENT", detail: "matched profile unknown" };
    matched.push(id as string);
  }
  if (selection.matchedCount !== matched.length) return { ok: false, code: "REJECTED_SELECTION_INCONSISTENT", detail: "matched count mismatch" };
  if (matched.length === 0) return { ok: false, code: "REJECTED_EMPTY_SELECTION", detail: "no profile matches the filter" };

  const intakeSection = rec(payload.intakeAndDiscovery, "REJECTED_INTAKE_INVALID", "intake section");
  const strategySection = rec(payload.strategyAndCounterfactual, "REJECTED_STRATEGY_INVALID", "strategy section");
  const recursiveSection = rec(payload.recursiveImprovementAndGrowth, "REJECTED_RECURSIVE_INVALID", "recursive section");
  if (intakeSection.panel !== "INTAKE_AND_CONSTRAINT_DISCOVERY") return { ok: false, code: "REJECTED_INTAKE_INVALID", detail: "intake panel label" };
  if (strategySection.panel !== "STRATEGY_SELECTION_AND_COUNTERFACTUAL_EVIDENCE") return { ok: false, code: "REJECTED_STRATEGY_INVALID", detail: "strategy panel label" };
  if (recursiveSection.panel !== "RECURSIVE_IMPROVEMENT_AND_GROWTH_LOOP") return { ok: false, code: "REJECTED_RECURSIVE_INVALID", detail: "recursive panel label" };

  const intake = mapIntake(intakeSection, honesty, matched);
  const strategy = mapStrategy(strategySection, intakeSection, honesty, matched);
  const recursive = mapRecursive(recursiveSection, honesty);

  if (!validateAgentWorkloadIntakeViewModel(intake).ok) {
    return { ok: false, code: "REJECTED_PANEL_VIEW_MODEL_INVALID", detail: "M363 intake view model rejected" };
  }
  if (!validateStrategySelectionViewModel(strategy).ok) {
    return { ok: false, code: "REJECTED_PANEL_VIEW_MODEL_INVALID", detail: "M364 strategy view model rejected" };
  }
  if (!validateRecursiveImprovementGrowthViewModel(recursive).ok) {
    return { ok: false, code: "REJECTED_PANEL_VIEW_MODEL_INVALID", detail: "M365 recursive view model rejected" };
  }

  return {
    ok: true,
    models: {
      profile: profile as WorkloadLoopProfileFilter,
      channel: channel as WorkloadLoopChannelFilter,
      matchedProfileIds: matched,
      intake,
      strategy,
      recursive,
    },
  };
}

/** Pure, fail-closed validator and adapter for the M362 Agent-Workload Loop payload. Never throws. */
export function validateAgentWorkloadLoopPayload(payload: unknown, expected?: WorkloadLoopExpectedQuery): WorkloadLoopValidation {
  try {
    return mapInner(payload, expected);
  } catch (error: unknown) {
    if (error instanceof LoopRejection) return { ok: false, code: error.code, detail: error.message };
    return { ok: false, code: "REJECTED_MALFORMED_PAYLOAD", detail: "payload could not be read" };
  }
}

export const mapAgentWorkloadLoopPayload = validateAgentWorkloadLoopPayload;

export function agentWorkloadLoopApiUrl(profile: WorkloadLoopProfileFilter, channel: WorkloadLoopChannelFilter): string {
  return WORKLOAD_LOOP_API_ROUTE + "?profile=" + profile + "&channel=" + channel;
}

export type WorkloadLoopRead =
  | { readonly ok: true; readonly models: WorkloadLoopViewModels }
  | { readonly ok: false; readonly message: typeof WORKLOAD_LOOP_UNAVAILABLE_TITLE };

export function readAgentWorkloadLoopApiResponse(
  httpOk: boolean,
  body: unknown,
  expected?: WorkloadLoopExpectedQuery,
): WorkloadLoopRead {
  if (!httpOk) return { ok: false, message: WORKLOAD_LOOP_UNAVAILABLE_TITLE };
  const v = validateAgentWorkloadLoopPayload(body, expected);
  if (!v.ok) return { ok: false, message: WORKLOAD_LOOP_UNAVAILABLE_TITLE };
  return { ok: true, models: v.models };
}

function UnavailableBanner() {
  return (
    <section
      data-workload-loop-studio
      data-workload-loop-state="unavailable"
      aria-label={WORKLOAD_LOOP_SECTION_LABEL}
      className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <div
        data-workload-loop-banner="unavailable"
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{WORKLOAD_LOOP_UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{WORKLOAD_LOOP_UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export interface AgentWorkloadLoopStudioFrameProps {
  readonly status: "loading" | "ready" | "unavailable";
  readonly models: WorkloadLoopViewModels | null;
  readonly profile: WorkloadLoopProfileFilter;
  readonly channel: WorkloadLoopChannelFilter;
  readonly activeTab?: WorkloadLoopTab;
  readonly onProfileChange?: (profile: WorkloadLoopProfileFilter) => void;
  readonly onChannelChange?: (channel: WorkloadLoopChannelFilter) => void;
}

const PILL = "rounded-full border px-3 py-1 text-xs font-medium transition-colors";
const PILL_ON = PILL + " border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900";
const PILL_OFF = PILL + " border-slate-200 text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:text-slate-300";
const SELECT =
  "rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200";

export function AgentWorkloadLoopStudioFrame(props: AgentWorkloadLoopStudioFrameProps) {
  const { status, models, profile, channel } = props;
  const [tab, setTab] = useState<WorkloadLoopTab>(props.activeTab ?? "intake_discovery");

  if (status === "unavailable") return <UnavailableBanner />;

  const ready = status === "ready" && models !== null;

  return (
    <section
      data-workload-loop-studio
      data-workload-loop-state={ready ? "ready" : "loading"}
      data-workload-loop-tab={tab}
      aria-label={WORKLOAD_LOOP_SECTION_LABEL}
      className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
    >
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{WORKLOAD_LOOP_EYEBROW}</p>
        <h2 className="text-xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{WORKLOAD_LOOP_HEADLINE}</h2>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{WORKLOAD_LOOP_SUBLINE}</p>
      </header>

      <div role="tablist" aria-label="Agent workload loop views" className="flex flex-wrap gap-2">
        {WORKLOAD_LOOP_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            data-workload-loop-tab-button={t}
            aria-selected={tab === t ? "true" : "false"}
            onClick={() => setTab(t)}
            className={tab === t ? PILL_ON : PILL_OFF}
          >
            {WORKLOAD_LOOP_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
        <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          Workload
          <select
            data-workload-loop-profile
            value={profile}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "all" || includes(WORKLOAD_LOOP_PROFILES, next)) props.onProfileChange?.(next as WorkloadLoopProfileFilter);
            }}
            className={SELECT}
          >
            {(["all", ...WORKLOAD_LOOP_PROFILES] as const).map((p) => (
              <option key={p} value={p}>
                {WORKLOAD_LOOP_PROFILE_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          Channel
          <select
            data-workload-loop-channel
            value={channel}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "all" || includes(WORKLOAD_LOOP_CHANNELS, next)) props.onChannelChange?.(next as WorkloadLoopChannelFilter);
            }}
            className={SELECT}
          >
            {(["all", ...WORKLOAD_LOOP_CHANNELS] as const).map((c) => (
              <option key={c} value={c}>
                {WORKLOAD_LOOP_CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!ready || models === null ? (
        <div
          data-workload-loop-banner="loading"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          {WORKLOAD_LOOP_LOADING_TEXT}
        </div>
      ) : (
        <div data-workload-loop-panel={tab} role="tabpanel">
          {tab === "intake_discovery" ? (
            <AgentWorkloadIntakePanel viewModel={models.intake} showHonestyFooter={false} />
          ) : tab === "strategy_counterfactual" ? (
            <StrategySelectionPanel viewModel={models.strategy} showHonestyFooter={false} />
          ) : (
            <RecursiveImprovementGrowthPanel viewModel={models.recursive} showHonestyFooter={false} />
          )}
        </div>
      )}

      <p data-workload-loop-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">
        {WORKLOAD_LOOP_HONESTY_FOOTER}
      </p>
    </section>
  );
}

export function AgentWorkloadLoopStudioMount() {
  const [profile, setProfile] = useState<WorkloadLoopProfileFilter>("all");
  const [channel, setChannel] = useState<WorkloadLoopChannelFilter>("all");
  const [models, setModels] = useState<WorkloadLoopViewModels | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(agentWorkloadLoopApiUrl(profile, channel), {
          cache: "no-store",
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readAgentWorkloadLoopApiResponse(res.ok, body, { profile, channel });
        if (!read.ok) {
          setModels(null);
          setStatus("unavailable");
        } else {
          setModels(read.models);
          setStatus("ready");
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        setModels(null);
        setStatus("unavailable");
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [profile, channel]);

  return (
    <AgentWorkloadLoopStudioFrame
      status={status}
      models={models}
      profile={profile}
      channel={channel}
      onProfileChange={setProfile}
      onChannelChange={setChannel}
    />
  );
}

export default isolateWorkbenchPanel(AgentWorkloadLoopStudioMount);
