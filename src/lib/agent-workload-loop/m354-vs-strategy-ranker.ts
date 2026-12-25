/**
 * M354 Virtual Silicon Counterfactual Strategy Ranker (SIMULATION_ONLY)
 * (PR 7 of 20, M348-M367 Agent-Acquired Distributed Workload Loop; Pass 2: Strategy
 * Selection & Counterfactual Ranking).
 *
 * Loop stage: VIRTUAL_SILICON_COUNTERFACTUAL_STRATEGY_RANKING. Given the legal CPU_LIVE
 * execution strategy candidates for an agent-acquired distributed workload (the M353
 * strategy-space vocabulary, mirrored here by value), this module scores each candidate
 * counterfactually across the merged Virtual Silicon Foundry models:
 *   - M333 Foundry topology catalog (topology graph metrics and 5-term simulated cost),
 *   - M334 collective congestion simulator (collective latency and congestion),
 *   - M335 memory movement cost model (memory hierarchy movement cost),
 *   - M336 coordination fault envelope (checkpoint / straggler / barrier coordination),
 * at CELL, CLUSTER and GLOBAL scale, and produces a deterministic cross-scale ranking and a
 * top-K CPU_LIVE test queue per profile. The ranking ONLY prioritizes which candidates to
 * test first on CPU_LIVE. It never executes, never measures, and never declares a winner.
 *
 * Containment (every ranked result, scale evaluation, queue entry and manifest):
 *   executionMode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false,
 *   cpuLiveReverificationRequired: true, finalWinnerAuthorized: false.
 *
 * Independence: self-contained on origin/main. No unmerged M348-M353 module is imported;
 * the candidate catalog mirrors the M353 legal strategy space by value. Only merged
 * M328 / M333 / M334 / M335 / M336 modules are live-imported.
 *
 * Honesty: CPU is the sole live customer execution substrate; GPU/TPU/HBM/RDMA
 * NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; customer savings
 * UNMEASURED_UNTIL_CUSTOMER_RUN. Pure and deterministic: no clock, no randomness, no I/O.
 */
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  sha256Hex as m328Sha256Hex,
  sumFabricCostBreakdown,
  evaluateFabricValueEntry,
  type FabricCostBreakdown,
  type FabricScaleTier,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  M333_TOPOLOGIES,
  buildFoundryTopologyEntry,
  type FoundryTopologyId,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import { simulateCollectiveCell, type CollectiveId } from "../distributed-fabric/m334-collective-congestion-sim";
import {
  simulateMemoryHierarchyCell,
  type ArithmeticIntensityRegime,
  type MemoryTierId,
} from "../distributed-fabric/m335-memory-movement-cost-model";
import {
  simulateFaultEnvelopeCell,
  type ResiliencePolicyId,
} from "../distributed-fabric/m336-coordination-fault-envelope";

export const M354_CONTRACT = "aethel.agent-workload-loop.m354-vs-strategy-ranker/1" as const;
export const M354_RANKING_CONTRACT = "aethel.agent-workload-loop.m354-counterfactual-ranking/1" as const;
export const M354_MILESTONE = "M354" as const;
export const M354_PR_POSITION = "PR 7 of 20" as const;
export const M354_SEQUENCE =
  "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M354_LOOP_STAGE = "VIRTUAL_SILICON_COUNTERFACTUAL_STRATEGY_RANKING" as const;
export const M354_PREVIOUS_LOOP_STAGE = "STRATEGY_SPACE_SYNTHESIS" as const;
export const M354_NEXT_LOOP_STAGE = "CPU_LIVE_STRATEGY_SELECTION_AND_VERIFIED_EXECUTION" as const;
export const M354_VALUE_DEFINITION = M328_FORMULA;
export const M354_CANDIDATE_CATALOG_LABEL = "EXAMPLE_REFERENCE_CPU_LIVE_STRATEGY_CANDIDATES_MIRRORED_FROM_M353_BY_VALUE" as const;
export const M354_TOP_K = 5 as const;

export const M354_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m354-vs-strategy-ranker.ts",
  "scripts/check-m354-vs-strategy-ranker.ts",
]);

export const M354_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  executionMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveReverificationRequired: true,
  cpuLiveAlwaysGoverns: true,
  finalWinnerAuthorized: false,
  simulationDeclaresFinalWinner: false,
  candidateExecutedOnCpuLive: false,
  strategySelected: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  importsUnmergedUpstreamModules: false,
} as const);

export type M354HonestyBlock = typeof M354_HONESTY;

export const M354_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export const M354_CONTAINMENT = Object.freeze({
  executionMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveReverificationRequired: true,
  finalWinnerAuthorized: false,
} as const);

export type M354Containment = typeof M354_CONTAINMENT;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (merged M328 implementations, live-imported)
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}

export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Vocabulary (mirrors M353 strategy-space vocabulary by value)
// ---------------------------------------------------------------------------

export type M354ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export const M354_PROFILE_IDS: readonly M354ProfileId[] = Object.freeze([
  "compute_heavy_reduction",
  "memory_stride_kernel",
  "barrier_heavy_stencil",
  "mixed_pipeline_transform",
]);

export type M354ScaleTier = FabricScaleTier;
export const M354_SCALE_TIERS: readonly M354ScaleTier[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);

export type BottleneckClass =
  | "COMPUTE_BOUND"
  | "MEMORY_STRIDE_BOUND"
  | "COORDINATION_BARRIER_BOUND"
  | "IPC_TRANSPORT_BOUND"
  | "SPAWN_OVERHEAD_BOUND";

export type StrategyWorkerCount = 1 | 2 | 3 | 4 | 8;
export type PoolMode = "warm_pool" | "cold_spawn";
export type BarrierCadence = "per_stage" | "coalesced_2x" | "coalesced_4x" | "barrier_free_tree";
export type OverlapSchedule = "sequential" | "double_buffered_ipc" | "pipelined_chunks";
export type CandidateRole = "DETERMINISTIC_BASELINE" | "LEGAL_MUTATION";

export interface CpuLiveStrategyCandidate {
  readonly strategyId: string;
  readonly profileId: M354ProfileId;
  readonly candidateRole: CandidateRole;
  readonly substrate: "CPU_LIVE";
  readonly workerCount: StrategyWorkerCount;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly overlapSchedule: OverlapSchedule;
  readonly targetedBottleneck: BottleneckClass;
}

export interface ProfileCandidateCatalog {
  readonly profileId: M354ProfileId;
  readonly intakeWorkloadId: string;
  readonly problemSizeElements: number;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly candidates: readonly CpuLiveStrategyCandidate[];
}

type CandidateTuple = readonly [
  CandidateRole,
  StrategyWorkerCount,
  PoolMode,
  number,
  BarrierCadence,
  OverlapSchedule,
  BottleneckClass,
];

export function deriveStrategyId(
  profileId: string,
  workerCount: unknown,
  poolMode: unknown,
  tile: unknown,
  barrierCadence: unknown,
  overlapSchedule: unknown,
  targetedBottleneck: unknown,
): string {
  return [
    "m353",
    String(profileId),
    "w" + String(workerCount),
    String(poolMode),
    "tile" + String(tile),
    String(barrierCadence),
    String(overlapSchedule),
    String(targetedBottleneck).toLowerCase(),
  ].join(":");
}

function catalog(
  profileId: M354ProfileId,
  intakeWorkloadId: string,
  problemSizeElements: number,
  dominantBottleneck: BottleneckClass,
  secondaryBottleneck: BottleneckClass,
  tuples: readonly CandidateTuple[],
): ProfileCandidateCatalog {
  return Object.freeze({
    profileId,
    intakeWorkloadId,
    problemSizeElements,
    dominantBottleneck,
    secondaryBottleneck,
    candidates: Object.freeze(
      tuples.map((t) =>
        Object.freeze({
          strategyId: deriveStrategyId(profileId, t[1], t[2], t[3], t[4], t[5], t[6]),
          profileId,
          candidateRole: t[0],
          substrate: "CPU_LIVE" as const,
          workerCount: t[1],
          poolMode: t[2],
          chunkTileElements: t[3],
          barrierCadence: t[4],
          overlapSchedule: t[5],
          targetedBottleneck: t[6],
        }),
      ),
    ),
  });
}

const B = "DETERMINISTIC_BASELINE" as const;
const M = "LEGAL_MUTATION" as const;

/** 45 legal CPU_LIVE candidates (13 + 9 + 11 + 12), mirrored by value from the M353 strategy space. */
export const M354_REFERENCE_CANDIDATE_CATALOG: readonly ProfileCandidateCatalog[] = Object.freeze([
  catalog("compute_heavy_reduction", "wl-agent-reduction-bucket-262144", 262144, "COMPUTE_BOUND", "MEMORY_STRIDE_BOUND", [
    [B, 2, "warm_pool", 1024, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 3, "warm_pool", 1024, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_2x", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_4x", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "double_buffered_ipc", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "pipelined_chunks", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 2048, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 512, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 2, "cold_spawn", 1024, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 3, "warm_pool", 1024, "coalesced_2x", "pipelined_chunks", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "double_buffered_ipc", "MEMORY_STRIDE_BOUND"],
  ]),
  catalog("memory_stride_kernel", "wl-market-stride-gather-131072", 131072, "MEMORY_STRIDE_BOUND", "COMPUTE_BOUND", [
    [B, 1, "warm_pool", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 1, "warm_pool", 1024, "per_stage", "double_buffered_ipc", "MEMORY_STRIDE_BOUND"],
    [M, 1, "warm_pool", 1024, "per_stage", "pipelined_chunks", "MEMORY_STRIDE_BOUND"],
    [M, 1, "warm_pool", 2048, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 1, "warm_pool", 512, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 1, "cold_spawn", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 1, "warm_pool", 1024, "per_stage", "sequential", "COMPUTE_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_2x", "pipelined_chunks", "MEMORY_STRIDE_BOUND"],
  ]),
  catalog("barrier_heavy_stencil", "wl-partner-barrier-stencil-65536", 65536, "COORDINATION_BARRIER_BOUND", "MEMORY_STRIDE_BOUND", [
    [B, 2, "warm_pool", 1024, "per_stage", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_2x", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_4x", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "double_buffered_ipc", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "pipelined_chunks", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 2048, "per_stage", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 512, "per_stage", "sequential", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_2x", "pipelined_chunks", "COORDINATION_BARRIER_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "double_buffered_ipc", "MEMORY_STRIDE_BOUND"],
  ]),
  catalog("mixed_pipeline_transform", "wl-workspace-a-pipeline-transform-98304", 98304, "IPC_TRANSPORT_BOUND", "MEMORY_STRIDE_BOUND", [
    [B, 2, "warm_pool", 1024, "per_stage", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 3, "warm_pool", 1024, "per_stage", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_2x", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "coalesced_4x", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "double_buffered_ipc", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "pipelined_chunks", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 2048, "per_stage", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 512, "per_stage", "sequential", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "per_stage", "sequential", "MEMORY_STRIDE_BOUND"],
    [M, 3, "warm_pool", 1024, "coalesced_2x", "pipelined_chunks", "IPC_TRANSPORT_BOUND"],
    [M, 2, "warm_pool", 1024, "barrier_free_tree", "double_buffered_ipc", "MEMORY_STRIDE_BOUND"],
  ]),
]);

// ---------------------------------------------------------------------------
// Counterfactual model mapping (strategy knobs -> Foundry model inputs)
// ---------------------------------------------------------------------------

export const M354_BARRIER_TOPOLOGY: Readonly<Record<BarrierCadence, FoundryTopologyId>> = Object.freeze({
  per_stage: "ring",
  coalesced_2x: "torus_2d",
  coalesced_4x: "mesh_3d",
  barrier_free_tree: "fat_tree",
});

export const M354_BARRIER_FACTOR: Readonly<Record<BarrierCadence, number>> = Object.freeze({
  per_stage: 1,
  coalesced_2x: 0.62,
  coalesced_4x: 0.45,
  barrier_free_tree: 0.32,
});

export const M354_BARRIER_POLICY: Readonly<Record<BarrierCadence, ResiliencePolicyId>> = Object.freeze({
  per_stage: "naive_restart",
  coalesced_2x: "young_daly_checkpoint",
  coalesced_4x: "young_daly_checkpoint",
  barrier_free_tree: "adaptive_straggler_hedge",
});

export const M354_OVERLAP_FACTOR: Readonly<Record<OverlapSchedule, number>> = Object.freeze({
  sequential: 1,
  double_buffered_ipc: 0.78,
  pipelined_chunks: 0.66,
});

export const M354_POOL_OVERHEAD_FACTOR: Readonly<Record<PoolMode, number>> = Object.freeze({
  warm_pool: 1,
  cold_spawn: 2.4,
});

export const M354_PROFILE_COLLECTIVE: Readonly<Record<M354ProfileId, CollectiveId>> = Object.freeze({
  compute_heavy_reduction: "all_reduce",
  memory_stride_kernel: "point_to_point",
  barrier_heavy_stencil: "all_gather",
  mixed_pipeline_transform: "reduce_scatter",
});

export const M354_PROFILE_REGIME: Readonly<Record<M354ProfileId, ArithmeticIntensityRegime>> = Object.freeze({
  compute_heavy_reduction: "compute_bound_high_ai",
  memory_stride_kernel: "memory_bound_low_ai",
  barrier_heavy_stencil: "balanced_ridge_ai",
  mixed_pipeline_transform: "balanced_ridge_ai",
});

/** Amdahl-style parallel efficiency exponent per profile (analytical, SIMULATION_ONLY). */
export const M354_PROFILE_PARALLEL_EFFICIENCY: Readonly<Record<M354ProfileId, number>> = Object.freeze({
  compute_heavy_reduction: 0.9,
  memory_stride_kernel: 0.55,
  barrier_heavy_stencil: 0.42,
  mixed_pipeline_transform: 0.68,
});

/** Tile -> nominal memory tier. Only host-side tiers are used; no accelerator memory is claimed. */
export function memoryTierForTile(tile: number): MemoryTierId {
  if (tile <= 512) return "on_chip_sram";
  if (tile >= 2048) return "fabric_network";
  return "host_ddr";
}

export const M354_TILE_MEMORY_FACTOR: Readonly<Record<M354ProfileId, Readonly<Record<string, number>>>> = Object.freeze({
  compute_heavy_reduction: Object.freeze({ "512": 1.04, "1024": 1, "2048": 0.97 }),
  memory_stride_kernel: Object.freeze({ "512": 0.9, "1024": 1, "2048": 1.12 }),
  barrier_heavy_stencil: Object.freeze({ "512": 0.95, "1024": 1, "2048": 1.06 }),
  mixed_pipeline_transform: Object.freeze({ "512": 1.02, "1024": 1, "2048": 0.96 }),
});

export const M354_CROSS_SCALE_WEIGHTS: Readonly<Record<M354ScaleTier, number>> = Object.freeze({
  CELL: 0.5,
  CLUSTER: 0.3,
  GLOBAL: 0.2,
});

export interface FoundryLinkage {
  readonly m333EntryId: string;
  readonly m333Topology: FoundryTopologyId;
  readonly m333TotalCostUnits: number;
  readonly m333ConservationResidual: number;
  readonly m334CellId: string;
  readonly m334Collective: CollectiveId;
  readonly m334LatencyUs: number;
  readonly m334ConservationResidual: number;
  readonly m335CellId: string;
  readonly m335MemoryTier: MemoryTierId;
  readonly m335TotalCostUnits: number;
  readonly m335ConservationResidual: number;
  readonly m336CellId: string;
  readonly m336Policy: ResiliencePolicyId;
  readonly m336TotalCostUnits: number;
  readonly m336ConservationResidual: number;
  readonly m328LedgerAccepted: true;
  readonly m328ConservationResidual: number;
  readonly foundryProvenance: "SIMULATION_ONLY";
}

export interface ScaleCounterfactualEvaluation extends M354Containment {
  readonly scaleTier: M354ScaleTier;
  readonly verifiedUsefulComputation: number;
  readonly costBreakdown: FabricCostBreakdown;
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly simulatedSystemValue: number;
  readonly dominantCostComponent: string;
  readonly foundryLinkage: FoundryLinkage;
  readonly scaleEvaluationSha256: string;
}

export interface RankedStrategyResult extends M354Containment {
  readonly rank: number;
  readonly strategyId: string;
  readonly profileId: M354ProfileId;
  readonly candidateRole: CandidateRole;
  readonly candidateSubstrate: "CPU_LIVE";
  readonly workerCount: StrategyWorkerCount;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly overlapSchedule: OverlapSchedule;
  readonly targetedBottleneck: BottleneckClass;
  readonly scaleEvaluations: readonly ScaleCounterfactualEvaluation[];
  readonly crossScaleSimulatedScore: number;
  readonly conservationResidual: number;
  readonly inCpuLiveTestQueue: boolean;
  readonly cpuLiveTestQueuePosition: number | null;
  readonly testQueuePurpose: "ORDER_CPU_LIVE_TEST_QUEUE_ONLY";
  readonly rankedResultSha256: string;
}

export interface CpuLiveTestQueueEntry extends M354Containment {
  readonly queuePosition: number;
  readonly strategyId: string;
  readonly crossScaleSimulatedScore: number;
  readonly requiredNextStep: "EXECUTE_AND_VERIFY_ON_CPU_LIVE";
}

export interface CounterfactualRanking extends M354Containment {
  readonly rankingContract: typeof M354_RANKING_CONTRACT;
  readonly profileId: M354ProfileId;
  readonly intakeWorkloadId: string;
  readonly problemSizeElements: number;
  readonly dominantBottleneck: BottleneckClass;
  readonly candidateCatalogLabel: typeof M354_CANDIDATE_CATALOG_LABEL;
  readonly scaleTiers: readonly M354ScaleTier[];
  readonly crossScaleWeights: Readonly<Record<M354ScaleTier, number>>;
  readonly candidateCount: number;
  readonly rankedCandidates: readonly RankedStrategyResult[];
  readonly topK: number;
  readonly testQueueOrder: readonly string[];
  readonly cpuLiveTestQueue: readonly CpuLiveTestQueueEntry[];
  readonly baselineStrategyId: string;
  readonly baselineRank: number;
  readonly conservationResidual: number;
  readonly testQueuePurpose: "ORDER_CPU_LIVE_TEST_QUEUE_ONLY";
  readonly cpuLiveAlwaysGoverns: true;
  readonly rankingSha256: string;
}

function withoutKey(rec: Record<string, unknown>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(rec)) if (k !== key) out[k] = rec[k];
  return out;
}

function evaluateScale(
  profile: ProfileCandidateCatalog,
  c: CpuLiveStrategyCandidate,
  tier: M354ScaleTier,
): ScaleCounterfactualEvaluation {
  const topology = M354_BARRIER_TOPOLOGY[c.barrierCadence];
  const topo = buildFoundryTopologyEntry(topology, tier);
  const collective = M354_PROFILE_COLLECTIVE[profile.profileId];
  const coll = simulateCollectiveCell(collective, topology, tier);
  const memTier = memoryTierForTile(c.chunkTileElements);
  const mem = simulateMemoryHierarchyCell(memTier, M354_PROFILE_REGIME[profile.profileId]);
  const policy = M354_BARRIER_POLICY[c.barrierCadence];
  const coord = simulateFaultEnvelopeCell(policy, tier, "nominal_mtbf");

  const work = profile.problemSizeElements / 1024;
  const efficiency = M354_PROFILE_PARALLEL_EFFICIENCY[profile.profileId];
  const parallelDivisor = Math.pow(c.workerCount, efficiency);
  const tileFactor = M354_TILE_MEMORY_FACTOR[profile.profileId][String(c.chunkTileElements)] ?? 1;
  const targetAligned = c.targetedBottleneck === profile.dominantBottleneck ? 1 : 1.03;
  const logWorkers = Math.log2(c.workerCount);

  const costBreakdown: FabricCostBreakdown = {
    computeCostUnits: (work / parallelDivisor) * (1 + topo.costShares.compute) * targetAligned,
    memoryCostUnits: work * mem.costShares.memory * tileFactor * (1 + mem.relativeCostPerByteMoved / 40) * (c.workerCount > 1 ? 1 + 0.02 * logWorkers : 1),
    networkCostUnits:
      coll.costBreakdown.networkCostUnits * M354_OVERLAP_FACTOR[c.overlapSchedule] * (1 + topo.costShares.network) * Math.max(1, c.workerCount - 1) * 10,
    coordinationCostUnits:
      coord.costBreakdown.coordinationCostUnits * M354_BARRIER_FACTOR[c.barrierCadence] * (1 + logWorkers) * 0.1 +
      topo.costShares.coordination * work * 0.05 * Math.max(1, c.workerCount - 1),
    overheadCostUnits:
      (topo.costBreakdown.overheadCostUnits / topo.graph.nodeCount) * M354_POOL_OVERHEAD_FACTOR[c.poolMode] * 0.05 +
      (c.chunkTileElements < 1024 ? 0.5 : 0.25),
  };
  const total = sumFabricCostBreakdown(costBreakdown);
  const verified = work;
  const ledger = evaluateFabricValueEntry({
    entryId: "m354-" + c.strategyId + "-" + tier.toLowerCase(),
    workloadId: profile.intakeWorkloadId,
    scaleTier: tier,
    provenance: "SIMULATION_ONLY",
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: total,
    evidenceOnly: true,
    canOverrideCpuGate: false,
  });
  if (!ledger.ok) throw new Error("M354 ledger rejected " + c.strategyId + "/" + tier + ": " + ledger.rejectionCodes.join(","));
  const body = {
    ...M354_CONTAINMENT,
    scaleTier: tier,
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: ledger.entry.totalCostUnits,
    conservationResidual: ledger.entry.conservationResidual,
    simulatedSystemValue: ledger.entry.systemValue,
    dominantCostComponent: ledger.entry.dominantCostComponent as string,
    foundryLinkage: {
      m333EntryId: topo.entryId,
      m333Topology: topo.topology,
      m333TotalCostUnits: topo.totalCostUnits,
      m333ConservationResidual: topo.conservationResidual,
      m334CellId: coll.cellId,
      m334Collective: coll.collective,
      m334LatencyUs: coll.latencyUs,
      m334ConservationResidual: coll.conservationResidual,
      m335CellId: mem.cellId,
      m335MemoryTier: mem.tier,
      m335TotalCostUnits: mem.totalCostUnits,
      m335ConservationResidual: mem.conservationResidual,
      m336CellId: coord.cellId,
      m336Policy: coord.policy,
      m336TotalCostUnits: coord.totalCostUnits,
      m336ConservationResidual: coord.conservationResidual,
      m328LedgerAccepted: true as const,
      m328ConservationResidual: ledger.entry.conservationResidual,
      foundryProvenance: "SIMULATION_ONLY" as const,
    },
  };
  return { ...body, scaleEvaluationSha256: canonicalSha256(body) };
}

function compareRanked(
  a: { crossScaleSimulatedScore: number; strategyId: string },
  b: { crossScaleSimulatedScore: number; strategyId: string },
): number {
  if (b.crossScaleSimulatedScore !== a.crossScaleSimulatedScore) return b.crossScaleSimulatedScore - a.crossScaleSimulatedScore;
  return a.strategyId < b.strategyId ? -1 : a.strategyId > b.strategyId ? 1 : 0;
}

export function rankProfileCounterfactually(profile: ProfileCandidateCatalog): CounterfactualRanking {
  const scored = profile.candidates.map((c) => {
    const scaleEvaluations = M354_SCALE_TIERS.map((t) => evaluateScale(profile, c, t));
    let weighted = 0;
    let residual = 0;
    for (const s of scaleEvaluations) {
      weighted += M354_CROSS_SCALE_WEIGHTS[s.scaleTier] * s.simulatedSystemValue;
      residual = Math.max(residual, Math.abs(s.conservationResidual));
    }
    return { candidate: c, scaleEvaluations, crossScaleSimulatedScore: weighted, conservationResidual: residual };
  });
  scored.sort((a, b) =>
    compareRanked(
      { crossScaleSimulatedScore: a.crossScaleSimulatedScore, strategyId: a.candidate.strategyId },
      { crossScaleSimulatedScore: b.crossScaleSimulatedScore, strategyId: b.candidate.strategyId },
    ),
  );
  const topK = Math.min(M354_TOP_K, scored.length);
  const rankedCandidates: RankedStrategyResult[] = scored.map((s, i) => {
    const c = s.candidate;
    const inQueue = i < topK;
    const body = {
      ...M354_CONTAINMENT,
      rank: i + 1,
      strategyId: c.strategyId,
      profileId: c.profileId,
      candidateRole: c.candidateRole,
      candidateSubstrate: "CPU_LIVE" as const,
      workerCount: c.workerCount,
      poolMode: c.poolMode,
      chunkTileElements: c.chunkTileElements,
      barrierCadence: c.barrierCadence,
      overlapSchedule: c.overlapSchedule,
      targetedBottleneck: c.targetedBottleneck,
      scaleEvaluations: s.scaleEvaluations,
      crossScaleSimulatedScore: s.crossScaleSimulatedScore,
      conservationResidual: s.conservationResidual,
      inCpuLiveTestQueue: inQueue,
      cpuLiveTestQueuePosition: inQueue ? i + 1 : null,
      testQueuePurpose: "ORDER_CPU_LIVE_TEST_QUEUE_ONLY" as const,
    };
    return { ...body, rankedResultSha256: canonicalSha256(body) };
  });
  const queue = rankedCandidates.slice(0, topK);
  const baseline = profile.candidates.find((c) => c.candidateRole === "DETERMINISTIC_BASELINE");
  const baselineStrategyId = baseline ? baseline.strategyId : "";
  const baselineRanked = rankedCandidates.find((r) => r.strategyId === baselineStrategyId);
  const body = {
    ...M354_CONTAINMENT,
    rankingContract: M354_RANKING_CONTRACT,
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    problemSizeElements: profile.problemSizeElements,
    dominantBottleneck: profile.dominantBottleneck,
    candidateCatalogLabel: M354_CANDIDATE_CATALOG_LABEL,
    scaleTiers: M354_SCALE_TIERS,
    crossScaleWeights: M354_CROSS_SCALE_WEIGHTS,
    candidateCount: rankedCandidates.length,
    rankedCandidates,
    topK,
    testQueueOrder: queue.map((r) => r.strategyId),
    cpuLiveTestQueue: queue.map((r, i) => ({
      ...M354_CONTAINMENT,
      queuePosition: i + 1,
      strategyId: r.strategyId,
      crossScaleSimulatedScore: r.crossScaleSimulatedScore,
      requiredNextStep: "EXECUTE_AND_VERIFY_ON_CPU_LIVE" as const,
    })),
    baselineStrategyId,
    baselineRank: baselineRanked ? baselineRanked.rank : 0,
    conservationResidual: rankedCandidates.reduce((acc, r) => Math.max(acc, r.conservationResidual), 0),
    testQueuePurpose: "ORDER_CPU_LIVE_TEST_QUEUE_ONLY" as const,
    cpuLiveAlwaysGoverns: true as const,
  };
  return { ...body, rankingSha256: canonicalSha256(body) };
}

export function buildAllCounterfactualRankings(): CounterfactualRanking[] {
  return M354_REFERENCE_CANDIDATE_CATALOG.map((p) => rankProfileCounterfactually(p));
}

// ---------------------------------------------------------------------------
// Fail-closed validator
// ---------------------------------------------------------------------------

export type RankingRejectionCode =
  | "REJECTED_MALFORMED_RANKING"
  | "REJECTED_RANKING_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_PROFILE_ID"
  | "REJECTED_EXECUTION_MODE_NOT_SIMULATION_ONLY"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_CPU_GATE_OVERRIDE_CLAIMED"
  | "REJECTED_CPU_LIVE_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_FINAL_WINNER_AUTHORIZED"
  | "REJECTED_NON_ZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_BROKEN_RANK_ORDER"
  | "REJECTED_BROKEN_TEST_QUEUE_ORDER"
  | "REJECTED_ACCELERATOR_LIVE_CLAIM"
  | "REJECTED_NON_FINITE_SCORE"
  | "REJECTED_NEGATIVE_SCORE"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_SCALE_COVERAGE_INCOMPLETE"
  | "REJECTED_CANDIDATE_NOT_CPU_LIVE"
  | "REJECTED_FORGED_DIGEST"
  | "REJECTED_RANKING_NOT_REPRODUCIBLE_FROM_FOUNDRY_MODELS";

export type CounterfactualRankingValidation =
  | { readonly valid: true; readonly profileId: M354ProfileId; readonly rejectionCodes: readonly [] }
  | { readonly valid: false; readonly profileId: string | null; readonly rejectionCodes: readonly RankingRejectionCode[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HONESTY_ACCELERATOR_KEYS: readonly string[] = ["gpuTpuStatus", "hbmStatus", "rdmaStatus"];
const FABRICATED_CLAIM = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|NVLINK|CUDA|PHYSICAL_CHIP_LIVE|SILICON_LIVE)/i;

export function scanAcceleratorClaims(v: unknown, pathLabel: string, hits: string[]): void {
  if (typeof v === "string") {
    if (FABRICATED_CLAIM.test(v) && !/NOT_AVAILABLE/.test(v)) hits.push(pathLabel);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanAcceleratorClaims(x, pathLabel + "[" + i + "]", hits));
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      if (FABRICATED_CLAIM.test(k) && !HONESTY_ACCELERATOR_KEYS.includes(k)) hits.push(pathLabel + "." + k);
      scanAcceleratorClaims(v[k], pathLabel + "." + k, hits);
    }
  }
}

interface ContainmentScan {
  executionMode: boolean;
  evidenceOnly: boolean;
  override: boolean;
  reverification: boolean;
  winner: boolean;
  residualNonZero: boolean;
  nonFinite: boolean;
  negativeScore: boolean;
  negativeCost: boolean;
  nonCpuCandidate: boolean;
}

const SCORE_KEYS = /^(crossScaleSimulatedScore|simulatedSystemValue|verifiedUsefulComputation|totalCostUnits)$/;
const COST_KEYS = /^(computeCostUnits|memoryCostUnits|networkCostUnits|coordinationCostUnits|overheadCostUnits)$/;

function scanContainment(v: unknown, s: ContainmentScan): void {
  if (typeof v === "number") return;
  if (Array.isArray(v)) {
    for (const x of v) scanContainment(x, s);
    return;
  }
  if (!isRecord(v)) return;
  if ("executionMode" in v && v.executionMode !== "SIMULATION_ONLY") s.executionMode = true;
  if ("evidenceOnly" in v && v.evidenceOnly !== true) s.evidenceOnly = true;
  if ("canOverrideCpuGate" in v && v.canOverrideCpuGate !== false) s.override = true;
  if ("cpuLiveReverificationRequired" in v && v.cpuLiveReverificationRequired !== true) s.reverification = true;
  if ("finalWinnerAuthorized" in v && v.finalWinnerAuthorized !== false) s.winner = true;
  if ("simulationDeclaresFinalWinner" in v && v.simulationDeclaresFinalWinner !== false) s.winner = true;
  if ("finalWinnerStrategyId" in v && v.finalWinnerStrategyId !== null) s.winner = true;
  if ("candidateSubstrate" in v && v.candidateSubstrate !== "CPU_LIVE") s.nonCpuCandidate = true;
  if ("rankedResultSha256" in v || "scaleEvaluationSha256" in v || "rankedCandidates" in v) {
    if (!("conservationResidual" in v)) s.residualNonZero = true;
  }
  if ("conservationResidual" in v) {
    const r = v.conservationResidual;
    if (typeof r !== "number" || !Number.isFinite(r) || r !== 0) s.residualNonZero = true;
  }
  for (const k of Object.keys(v)) {
    const x = v[k];
    if (SCORE_KEYS.test(k) || COST_KEYS.test(k)) {
      if (typeof x !== "number" || !Number.isFinite(x)) s.nonFinite = true;
      else if (x < 0) {
        if (COST_KEYS.test(k)) s.negativeCost = true;
        else s.negativeScore = true;
      }
    }
    scanContainment(x, s);
  }
}

function checkContainmentPresent(rec: Record<string, unknown>, s: ContainmentScan): void {
  if (rec.executionMode !== "SIMULATION_ONLY") s.executionMode = true;
  if (rec.evidenceOnly !== true) s.evidenceOnly = true;
  if (rec.canOverrideCpuGate !== false) s.override = true;
  if (rec.cpuLiveReverificationRequired !== true) s.reverification = true;
  if (rec.finalWinnerAuthorized !== false) s.winner = true;
}

export function computeRankingDigest(ranking: Record<string, unknown>): string {
  return canonicalSha256(withoutKey(ranking, "rankingSha256"));
}

export function validateCounterfactualRanking(ranking: unknown): CounterfactualRankingValidation {
  const codes: RankingRejectionCode[] = [];
  const add = (c: RankingRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(ranking)) return { valid: false, profileId: null, rejectionCodes: ["REJECTED_MALFORMED_RANKING"] };
  const profileId = typeof ranking.profileId === "string" ? ranking.profileId : null;
  if (ranking.rankingContract !== M354_RANKING_CONTRACT) add("REJECTED_RANKING_CONTRACT_MISMATCH");
  if (profileId === null || !(M354_PROFILE_IDS as readonly string[]).includes(profileId)) add("REJECTED_UNKNOWN_PROFILE_ID");

  const scan: ContainmentScan = {
    executionMode: false,
    evidenceOnly: false,
    override: false,
    reverification: false,
    winner: false,
    residualNonZero: false,
    nonFinite: false,
    negativeScore: false,
    negativeCost: false,
    nonCpuCandidate: false,
  };
  checkContainmentPresent(ranking, scan);
  scanContainment(ranking, scan);

  const ranked = ranking.rankedCandidates;
  if (!Array.isArray(ranked) || ranked.length === 0) {
    add("REJECTED_MALFORMED_RANKING");
  } else {
    const ids = new Set<string>();
    let prevScore = Number.POSITIVE_INFINITY;
    let prevId = "";
    ranked.forEach((r, i) => {
      if (!isRecord(r)) {
        add("REJECTED_MALFORMED_RANKING");
        return;
      }
      checkContainmentPresent(r, scan);
      if (r.rank !== i + 1) add("REJECTED_BROKEN_RANK_ORDER");
      const sid = r.strategyId;
      if (typeof sid !== "string" || ids.has(sid)) add("REJECTED_BROKEN_RANK_ORDER");
      if (typeof sid === "string") ids.add(sid);
      const score = r.crossScaleSimulatedScore;
      if (typeof score === "number" && Number.isFinite(score)) {
        if (score > prevScore) add("REJECTED_BROKEN_RANK_ORDER");
        if (score === prevScore && typeof sid === "string" && sid < prevId) add("REJECTED_BROKEN_RANK_ORDER");
        prevScore = score;
        if (typeof sid === "string") prevId = sid;
      }
      const scales = r.scaleEvaluations;
      if (!Array.isArray(scales) || scales.length !== M354_SCALE_TIERS.length) {
        add("REJECTED_SCALE_COVERAGE_INCOMPLETE");
      } else {
        const tiers = scales.map((e) => (isRecord(e) ? e.scaleTier : null));
        if (!M354_SCALE_TIERS.every((t, j) => tiers[j] === t)) add("REJECTED_SCALE_COVERAGE_INCOMPLETE");
        for (const e of scales) {
          if (!isRecord(e)) continue;
          checkContainmentPresent(e, scan);
          const cb = e.costBreakdown;
          if (isRecord(cb)) {
            const bd: FabricCostBreakdown = {
              computeCostUnits: Number(cb.computeCostUnits),
              memoryCostUnits: Number(cb.memoryCostUnits),
              networkCostUnits: Number(cb.networkCostUnits),
              coordinationCostUnits: Number(cb.coordinationCostUnits),
              overheadCostUnits: Number(cb.overheadCostUnits),
            };
            const sum = sumFabricCostBreakdown(bd);
            if (Number.isFinite(sum) && typeof e.totalCostUnits === "number" && Math.abs(sum - e.totalCostUnits) !== 0) {
              add("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL");
            }
          } else {
            add("REJECTED_MALFORMED_RANKING");
          }
          if (typeof e.scaleEvaluationSha256 !== "string" || canonicalSha256(withoutKey(e, "scaleEvaluationSha256")) !== e.scaleEvaluationSha256) {
            add("REJECTED_FORGED_DIGEST");
          }
        }
      }
      if (typeof r.rankedResultSha256 !== "string" || canonicalSha256(withoutKey(r, "rankedResultSha256")) !== r.rankedResultSha256) {
        add("REJECTED_FORGED_DIGEST");
      }
    });
    if (ranking.candidateCount !== ranked.length) add("REJECTED_BROKEN_RANK_ORDER");

    const queue = ranking.testQueueOrder;
    const topK = ranking.topK;
    if (!Array.isArray(queue) || typeof topK !== "number" || !Number.isSafeInteger(topK) || topK < 1 || topK > ranked.length) {
      add("REJECTED_BROKEN_TEST_QUEUE_ORDER");
    } else {
      const expected = ranked.slice(0, topK).map((r) => (isRecord(r) ? r.strategyId : null));
      if (queue.length !== topK || !expected.every((id, i) => queue[i] === id)) add("REJECTED_BROKEN_TEST_QUEUE_ORDER");
      const entries = ranking.cpuLiveTestQueue;
      if (!Array.isArray(entries) || entries.length !== topK) {
        add("REJECTED_BROKEN_TEST_QUEUE_ORDER");
      } else {
        entries.forEach((q, i) => {
          if (!isRecord(q)) {
            add("REJECTED_BROKEN_TEST_QUEUE_ORDER");
            return;
          }
          checkContainmentPresent(q, scan);
          if (q.queuePosition !== i + 1 || q.strategyId !== expected[i]) add("REJECTED_BROKEN_TEST_QUEUE_ORDER");
          if (q.requiredNextStep !== "EXECUTE_AND_VERIFY_ON_CPU_LIVE") add("REJECTED_CPU_LIVE_REVERIFICATION_NOT_REQUIRED");
        });
      }
    }
  }

  const accel: string[] = [];
  scanAcceleratorClaims(ranking, "ranking", accel);
  if (accel.length > 0) add("REJECTED_ACCELERATOR_LIVE_CLAIM");

  if (scan.executionMode) add("REJECTED_EXECUTION_MODE_NOT_SIMULATION_ONLY");
  if (scan.evidenceOnly) add("REJECTED_NOT_EVIDENCE_ONLY");
  if (scan.override) add("REJECTED_CPU_GATE_OVERRIDE_CLAIMED");
  if (scan.reverification) add("REJECTED_CPU_LIVE_REVERIFICATION_NOT_REQUIRED");
  if (scan.winner) add("REJECTED_FINAL_WINNER_AUTHORIZED");
  if (scan.residualNonZero) add("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL");
  if (scan.nonFinite) add("REJECTED_NON_FINITE_SCORE");
  if (scan.negativeScore) add("REJECTED_NEGATIVE_SCORE");
  if (scan.negativeCost) add("REJECTED_NEGATIVE_COST");
  if (scan.nonCpuCandidate) add("REJECTED_CANDIDATE_NOT_CPU_LIVE");

  if (typeof ranking.rankingSha256 !== "string" || computeRankingDigest(ranking) !== ranking.rankingSha256) {
    add("REJECTED_FORGED_DIGEST");
  }

  // Reproducibility: the ranking must equal the live recomputation from the merged Foundry models.
  if (profileId !== null && (M354_PROFILE_IDS as readonly string[]).includes(profileId)) {
    const profile = M354_REFERENCE_CANDIDATE_CATALOG.find((p) => p.profileId === profileId);
    if (profile) {
      const fresh = rankProfileCounterfactually(profile);
      if (canonicalJson(fresh) !== canonicalJson(ranking)) add("REJECTED_RANKING_NOT_REPRODUCIBLE_FROM_FOUNDRY_MODELS");
    }
  }

  if (codes.length > 0) return { valid: false, profileId, rejectionCodes: codes };
  return { valid: true, profileId: profileId as M354ProfileId, rejectionCodes: [] };
}

// ---------------------------------------------------------------------------
// Foundry linkage summary (live)
// ---------------------------------------------------------------------------

export interface FoundryLinkageSummary {
  readonly m333TopologiesUsed: readonly string[];
  readonly m333CatalogTopologyCount: number;
  readonly m334CellsUsed: readonly string[];
  readonly m335CellsUsed: readonly string[];
  readonly m336CellsUsed: readonly string[];
  readonly scaleEvaluationCount: number;
  readonly allFoundryResidualsZero: boolean;
  readonly allM328LedgerResidualsZero: boolean;
  readonly allFoundryLinksMatchLiveRecomputation: boolean;
  readonly linkageSha256: string;
}

export function buildFoundryLinkageSummary(rankings: readonly CounterfactualRanking[]): FoundryLinkageSummary {
  const t333 = new Set<string>();
  const c334 = new Set<string>();
  const c335 = new Set<string>();
  const c336 = new Set<string>();
  let count = 0;
  let residualsZero = true;
  let ledgerZero = true;
  let linksMatch = true;
  for (const rk of rankings) {
    for (const r of rk.rankedCandidates) {
      for (const s of r.scaleEvaluations) {
        count += 1;
        const l = s.foundryLinkage;
        t333.add(l.m333Topology);
        c334.add(l.m334CellId);
        c335.add(l.m335CellId);
        c336.add(l.m336CellId);
        if (l.m333ConservationResidual !== 0 || l.m334ConservationResidual !== 0 || l.m335ConservationResidual !== 0 || l.m336ConservationResidual !== 0) {
          residualsZero = false;
        }
        if (l.m328ConservationResidual !== 0 || s.conservationResidual !== 0) ledgerZero = false;
        const topo = buildFoundryTopologyEntry(l.m333Topology, s.scaleTier);
        const coll = simulateCollectiveCell(l.m334Collective, l.m333Topology, s.scaleTier);
        const mem = simulateMemoryHierarchyCell(l.m335MemoryTier, M354_PROFILE_REGIME[rk.profileId]);
        const coord = simulateFaultEnvelopeCell(l.m336Policy, s.scaleTier, "nominal_mtbf");
        if (
          topo.entryId !== l.m333EntryId ||
          topo.totalCostUnits !== l.m333TotalCostUnits ||
          coll.cellId !== l.m334CellId ||
          coll.latencyUs !== l.m334LatencyUs ||
          mem.cellId !== l.m335CellId ||
          mem.totalCostUnits !== l.m335TotalCostUnits ||
          coord.cellId !== l.m336CellId ||
          coord.totalCostUnits !== l.m336TotalCostUnits ||
          topo.provenance !== "SIMULATION_ONLY" ||
          coll.provenance !== "SIMULATION_ONLY" ||
          mem.provenance !== "SIMULATION_ONLY" ||
          coord.provenance !== "SIMULATION_ONLY"
        ) {
          linksMatch = false;
        }
      }
    }
  }
  const body = {
    m333TopologiesUsed: [...t333].sort(),
    m333CatalogTopologyCount: M333_TOPOLOGIES.length,
    m334CellsUsed: [...c334].sort(),
    m335CellsUsed: [...c335].sort(),
    m336CellsUsed: [...c336].sort(),
    scaleEvaluationCount: count,
    allFoundryResidualsZero: residualsZero,
    allM328LedgerResidualsZero: ledgerZero,
    allFoundryLinksMatchLiveRecomputation: linksMatch,
  };
  return { ...body, linkageSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M354ProfileRankingRecord extends M354Containment {
  readonly profileId: M354ProfileId;
  readonly candidateCount: number;
  readonly topK: number;
  readonly testQueueOrder: readonly string[];
  readonly baselineStrategyId: string;
  readonly baselineRank: number;
  readonly topCrossScaleSimulatedScore: number;
  readonly conservationResidual: number;
  readonly scaleTiersCovered: readonly M354ScaleTier[];
  readonly validationAccepted: boolean;
  readonly rankingSha256: string;
}

export function buildM354VsStrategyRankerManifest() {
  const rankings = buildAllCounterfactualRankings();
  const records: M354ProfileRankingRecord[] = rankings.map((rk) => ({
    ...M354_CONTAINMENT,
    profileId: rk.profileId,
    candidateCount: rk.candidateCount,
    topK: rk.topK,
    testQueueOrder: rk.testQueueOrder,
    baselineStrategyId: rk.baselineStrategyId,
    baselineRank: rk.baselineRank,
    topCrossScaleSimulatedScore: rk.rankedCandidates[0].crossScaleSimulatedScore,
    conservationResidual: rk.conservationResidual,
    scaleTiersCovered: M354_SCALE_TIERS,
    validationAccepted: validateCounterfactualRanking(rk).valid,
    rankingSha256: rk.rankingSha256,
  }));
  const linkage = buildFoundryLinkageSummary(rankings);
  const body = {
    ...M354_CONTAINMENT,
    contract: M354_CONTRACT,
    milestone: M354_MILESTONE,
    prPosition: M354_PR_POSITION,
    sequence: M354_SEQUENCE,
    loopStage: M354_LOOP_STAGE,
    previousLoopStage: M354_PREVIOUS_LOOP_STAGE,
    nextLoopStage: M354_NEXT_LOOP_STAGE,
    valueDefinition: M354_VALUE_DEFINITION,
    newFiles: M354_NEW_FILES,
    candidateCatalogLabel: M354_CANDIDATE_CATALOG_LABEL,
    liveImportedMergedModules: [
      "src/lib/distributed-fabric/m328-system-value-ledger.ts",
      "src/lib/distributed-fabric/m333-foundry-topology-catalog.ts",
      "src/lib/distributed-fabric/m334-collective-congestion-sim.ts",
      "src/lib/distributed-fabric/m335-memory-movement-cost-model.ts",
      "src/lib/distributed-fabric/m336-coordination-fault-envelope.ts",
    ],
    importsUnmergedUpstreamModules: false,
    profileCount: rankings.length,
    totalCandidateCount: rankings.reduce((a, r) => a + r.candidateCount, 0),
    profileRankings: records,
    rankings,
    profilesValidated: records.filter((r) => r.validationAccepted).length,
    allProfilesRankedAcrossScales:
      rankings.length === 4 &&
      records.every((r) => r.validationAccepted && r.conservationResidual === 0 && r.candidateCount >= M354_TOP_K),
    foundryLinkage: linkage,
    testQueuePurpose: "ORDER_CPU_LIVE_TEST_QUEUE_ONLY" as const,
    cpuLiveAlwaysGoverns: true as const,
    substrateStatus: M354_HONESTY.substrateStatus,
    gpuTpuStatus: M354_HONESTY.gpuTpuStatus,
    hbmStatus: M354_HONESTY.hbmStatus,
    rdmaStatus: M354_HONESTY.rdmaStatus,
    virtualSiliconStatus: M354_HONESTY.virtualSiliconStatus,
    scp4dStatus: M354_HONESTY.scp4dStatus,
    physicalChipStatus: M354_HONESTY.physicalChipStatus,
    acquisitionGateStatus: M354_HONESTY.acquisitionGateStatus,
    customerSavingsStatus: M354_HONESTY.customerSavingsStatus,
    physicalBoardStatus: M354_HONESTY.physicalBoardStatus,
    autoMergeAllowed: M354_HONESTY.autoMergeAllowed,
    honesty: M354_HONESTY,
    honestyFooter: M354_HONESTY_FOOTER,
  };
  return { ...body, m354VsStrategyRankerManifestSha256: canonicalSha256(body) };
}
