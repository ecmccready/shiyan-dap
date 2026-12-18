/**
 * aethel.tetra-fabric/1 — 32-point FSD/EDE x 4-regime x 1/2/4/8-chip benchmark matrix
 * and Workspace A verified configuration selector.
 *
 * Workspace A never assumes more chips or EDE is always better: it evaluates verified
 * evidence across (engine, chipCount) and deterministically picks the configuration that
 * optimizes the requested objective (total compute cost efficiency or critical-path latency).
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import type { Scp4dEngineKind } from "./chip-node";
import { executeTetrahedralFabric, type TetrahedralExecutionResult } from "./coordinator";
import {
  ALL_WORKLOAD_REGIMES,
  buildCanonicalFourRegimeSuite,
  type FabricWorkloadSpec,
  type WorkloadRegimeKey,
} from "./partitioner";
import {
  SUPPORTED_CHIP_COUNTS,
  deepFreeze,
  type ChipCount,
} from "./topology";

export type WorkspaceASelectionObjective =
  | "verified_outcomes_per_total_compute_cost"
  | "min_critical_path_latency";

export interface MatrixBenchmarkPoint {
  readonly workloadId: string;
  readonly regime: WorkloadRegimeKey;
  readonly engine: Scp4dEngineKind;
  readonly chipCount: ChipCount;
  readonly verified: boolean;
  readonly exactMatchSingleChip: boolean;
  readonly exactMatchSemanticOracle: boolean;
  readonly maxChipCycles: number;
  readonly sumChipCycles: number;
  readonly interconnectCycles: number;
  readonly haloMessages: number;
  readonly totalInterconnectBytes: number;
  readonly communicationOverheadRatio: number;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
  readonly effectiveThroughputFramesPerKCycle: number;
  readonly verifiedOutcomesPerKCostCycle: number;
  readonly speedupVsSingleChipCriticalPath: number;
  readonly totalCostRatioVsSingleChip: number;
  readonly measuredCpuMs: number;
  readonly aggregatedDecisionsSha256: string;
  readonly executionSha256: string;
}

export interface EngineScalingVerdict {
  readonly regime: WorkloadRegimeKey;
  readonly engine: Scp4dEngineKind;
  readonly singleChipCriticalPathCycles: number;
  readonly bestCriticalPathChipCount: ChipCount;
  readonly bestCriticalPathCycles: number;
  readonly bestCriticalPathSpeedup: number;
  readonly moreChipsImprovedCriticalPath: boolean;
  readonly bestTotalCostChipCount: ChipCount;
  readonly bestTotalComputeCostCycles: number;
  readonly moreChipsImprovedTotalCost: boolean;
  readonly honestScalingNote: string;
}

export interface WorkspaceASelectionDecision {
  readonly regime: WorkloadRegimeKey;
  readonly objective: WorkspaceASelectionObjective;
  readonly selectedEngine: Scp4dEngineKind;
  readonly selectedChipCount: ChipCount;
  readonly selectedVerified: boolean;
  readonly selectedCriticalPathCycles: number;
  readonly selectedTotalComputeCostCycles: number;
  readonly selectedThroughputFramesPerKCycle: number;
  readonly selectedOutcomesPerKCostCycle: number;
  readonly selectedCommunicationOverheadRatio: number;
  readonly candidateCount: number;
  readonly verifiedCandidateCount: number;
  readonly runnerUp: {
    readonly engine: Scp4dEngineKind;
    readonly chipCount: ChipCount;
    readonly criticalPathCycles: number;
    readonly totalComputeCostCycles: number;
  } | null;
  readonly rationale: string;
  readonly selectionSha256: string;
}

export interface Full32PointMatrixResult {
  readonly totalPoints: number;
  readonly verifiedPoints: number;
  readonly allVerified: boolean;
  readonly points: readonly MatrixBenchmarkPoint[];
  readonly engineScalingVerdicts: readonly EngineScalingVerdict[];
  readonly workspaceASelectionsByCost: readonly WorkspaceASelectionDecision[];
  readonly workspaceASelectionsByLatency: readonly WorkspaceASelectionDecision[];
  readonly matrixSha256: string;
}

const ENGINES: readonly Scp4dEngineKind[] = Object.freeze(["FSD", "EDE"]);

function toMatrixPoint(res: TetrahedralExecutionResult): MatrixBenchmarkPoint {
  return {
    workloadId: res.workloadId,
    regime: res.regime,
    engine: res.engine,
    chipCount: res.chipCount,
    verified: res.verification.verified,
    exactMatchSingleChip: res.verification.exactMatchSingleChip,
    exactMatchSemanticOracle: res.verification.exactMatchSemanticOracle,
    maxChipCycles: res.performance.maxChipCycles,
    sumChipCycles: res.performance.sumChipCycles,
    interconnectCycles: res.interconnect.totalInterconnectCycles,
    haloMessages: res.interconnect.haloMessages,
    totalInterconnectBytes: res.interconnect.totalInterconnectBytes,
    communicationOverheadRatio: res.interconnect.communicationOverheadRatio,
    criticalPathCycles: res.performance.criticalPathCycles,
    totalComputeCostCycles: res.performance.totalComputeCostCycles,
    effectiveThroughputFramesPerKCycle: res.performance.effectiveThroughputFramesPerKCycle,
    verifiedOutcomesPerKCostCycle: res.performance.verifiedOutcomesPerKCostCycle,
    speedupVsSingleChipCriticalPath: res.performance.speedupVsSingleChipCriticalPath,
    totalCostRatioVsSingleChip: res.performance.totalCostRatioVsSingleChip,
    measuredCpuMs: res.performance.measuredCpuMs,
    aggregatedDecisionsSha256: res.aggregatedOutput.aggregatedDecisionsSha256,
    executionSha256: res.executionSha256,
  };
}

export function selectWorkspaceAConfiguration(
  points: readonly MatrixBenchmarkPoint[],
  regime: WorkloadRegimeKey,
  objective: WorkspaceASelectionObjective
): WorkspaceASelectionDecision {
  const regimeCandidates = points.filter((p) => p.regime === regime);
  const verifiedCandidates = regimeCandidates.filter((p) => p.verified);

  const sorted = [...verifiedCandidates].sort((a, b) => {
    if (objective === "verified_outcomes_per_total_compute_cost") {
      if (b.verifiedOutcomesPerKCostCycle !== a.verifiedOutcomesPerKCostCycle) {
        return b.verifiedOutcomesPerKCostCycle - a.verifiedOutcomesPerKCostCycle;
      }
      if (a.totalComputeCostCycles !== b.totalComputeCostCycles) {
        return a.totalComputeCostCycles - b.totalComputeCostCycles;
      }
      if (a.criticalPathCycles !== b.criticalPathCycles) {
        return a.criticalPathCycles - b.criticalPathCycles;
      }
    } else {
      if (a.criticalPathCycles !== b.criticalPathCycles) {
        return a.criticalPathCycles - b.criticalPathCycles;
      }
      if (a.totalComputeCostCycles !== b.totalComputeCostCycles) {
        return a.totalComputeCostCycles - b.totalComputeCostCycles;
      }
    }
    if (a.chipCount !== b.chipCount) return a.chipCount - b.chipCount;
    return a.engine.localeCompare(b.engine);
  });

  if (sorted.length === 0) {
    const core = {
      regime,
      objective,
      selectedEngine: "FSD" as Scp4dEngineKind,
      selectedChipCount: 1 as ChipCount,
      selectedVerified: false,
      selectedCriticalPathCycles: 0,
      selectedTotalComputeCostCycles: 0,
      selectedThroughputFramesPerKCycle: 0,
      selectedOutcomesPerKCostCycle: 0,
      selectedCommunicationOverheadRatio: 0,
      candidateCount: regimeCandidates.length,
      verifiedCandidateCount: 0,
      runnerUp: null,
      rationale: "no_verified_candidates_available",
    };
    return deepFreeze({ ...core, selectionSha256: hashOf(core) });
  }

  const winner = sorted[0];
  const second = sorted.length > 1 ? sorted[1] : null;
  const rationale =
    objective === "verified_outcomes_per_total_compute_cost"
      ? `Selected ${winner.engine} @ k=${winner.chipCount} for '${regime}' because it achieved the highest verified outcomes per compute-cost cycle (${winner.verifiedOutcomesPerKCostCycle}/k-cycle, totalCost=${winner.totalComputeCostCycles} cyc, commOverhead=${(winner.communicationOverheadRatio * 100).toFixed(1)}%).`
      : `Selected ${winner.engine} @ k=${winner.chipCount} for '${regime}' because it achieved the lowest verified critical-path latency (${winner.criticalPathCycles} cyc, throughput=${winner.effectiveThroughputFramesPerKCycle} frames/k-cycle, speedupVs1Chip=${winner.speedupVsSingleChipCriticalPath}x, commOverhead=${(winner.communicationOverheadRatio * 100).toFixed(1)}%).`;

  const core = {
    regime,
    objective,
    selectedEngine: winner.engine,
    selectedChipCount: winner.chipCount,
    selectedVerified: winner.verified,
    selectedCriticalPathCycles: winner.criticalPathCycles,
    selectedTotalComputeCostCycles: winner.totalComputeCostCycles,
    selectedThroughputFramesPerKCycle: winner.effectiveThroughputFramesPerKCycle,
    selectedOutcomesPerKCostCycle: winner.verifiedOutcomesPerKCostCycle,
    selectedCommunicationOverheadRatio: winner.communicationOverheadRatio,
    candidateCount: regimeCandidates.length,
    verifiedCandidateCount: verifiedCandidates.length,
    runnerUp: second
      ? {
          engine: second.engine,
          chipCount: second.chipCount,
          criticalPathCycles: second.criticalPathCycles,
          totalComputeCostCycles: second.totalComputeCostCycles,
        }
      : null,
    rationale,
  };

  return deepFreeze({
    ...core,
    selectionSha256: hashOf(core),
  });
}

export function runFull32PointMatrix(
  workloads: readonly FabricWorkloadSpec[] = buildCanonicalFourRegimeSuite()
): Full32PointMatrixResult {
  const points: MatrixBenchmarkPoint[] = [];

  for (const workload of workloads) {
    for (const engine of ENGINES) {
      // Run k=1 first to establish the verified single-chip reference
      const res1 = executeTetrahedralFabric({
        workload,
        engine,
        chipCount: 1,
      });
      points.push(toMatrixPoint(res1));

      const singleRef = {
        decisions: res1.aggregatedOutput.decisions,
        decisionsSha256: res1.aggregatedOutput.aggregatedDecisionsSha256,
        criticalPathCycles: res1.performance.criticalPathCycles,
        totalComputeCostCycles: res1.performance.totalComputeCostCycles,
      };

      for (const chipCount of SUPPORTED_CHIP_COUNTS) {
        if (chipCount === 1) continue;
        const resK = executeTetrahedralFabric({
          workload,
          engine,
          chipCount,
          singleChipReference: singleRef,
        });
        points.push(toMatrixPoint(resK));
      }
    }
  }

  const engineScalingVerdicts: EngineScalingVerdict[] = [];
  for (const regime of ALL_WORKLOAD_REGIMES) {
    for (const engine of ENGINES) {
      const subset = points.filter((p) => p.regime === regime && p.engine === engine && p.verified);
      const p1 = subset.find((p) => p.chipCount === 1);
      if (!p1) continue;

      let bestCp = p1;
      let bestCost = p1;
      for (const p of subset) {
        if (p.criticalPathCycles < bestCp.criticalPathCycles) bestCp = p;
        if (p.totalComputeCostCycles < bestCost.totalComputeCostCycles) bestCost = p;
      }

      const moreChipsImprovedCriticalPath = bestCp.chipCount > 1;
      const moreChipsImprovedTotalCost = bestCost.chipCount > 1;

      const honestScalingNote = moreChipsImprovedCriticalPath
        ? `${engine} on ${regime}: scaling to k=${bestCp.chipCount} reduced critical-path cycles from ${p1.criticalPathCycles} to ${bestCp.criticalPathCycles} (${bestCp.speedupVsSingleChipCriticalPath}x speedup), while total compute cost was lowest at k=${bestCost.chipCount} (${bestCost.totalComputeCostCycles} cyc).`
        : `${engine} on ${regime}: adding chips did NOT improve critical-path latency (k=1 stayed best at ${p1.criticalPathCycles} cyc because interconnect/halo overhead outweighed shard parallelism); total compute cost was also lowest at k=${bestCost.chipCount} (${bestCost.totalComputeCostCycles} cyc).`;

      engineScalingVerdicts.push({
        regime,
        engine,
        singleChipCriticalPathCycles: p1.criticalPathCycles,
        bestCriticalPathChipCount: bestCp.chipCount,
        bestCriticalPathCycles: bestCp.criticalPathCycles,
        bestCriticalPathSpeedup: bestCp.speedupVsSingleChipCriticalPath,
        moreChipsImprovedCriticalPath,
        bestTotalCostChipCount: bestCost.chipCount,
        bestTotalComputeCostCycles: bestCost.totalComputeCostCycles,
        moreChipsImprovedTotalCost,
        honestScalingNote,
      });
    }
  }

  const workspaceASelectionsByCost = ALL_WORKLOAD_REGIMES.map((regime) =>
    selectWorkspaceAConfiguration(points, regime, "verified_outcomes_per_total_compute_cost")
  );
  const workspaceASelectionsByLatency = ALL_WORKLOAD_REGIMES.map((regime) =>
    selectWorkspaceAConfiguration(points, regime, "min_critical_path_latency")
  );

  const verifiedPoints = points.filter((p) => p.verified).length;
  const allVerified = points.length === 32 && verifiedPoints === 32;

  const core = {
    totalPoints: points.length,
    verifiedPoints,
    allVerified,
    points,
    engineScalingVerdicts,
    workspaceASelectionsByCost,
    workspaceASelectionsByLatency,
  };

  const deterministicCore = {
    ...core,
    points: core.points.map((p) => ({ ...p, measuredCpuMs: 0 })),
  };
  return deepFreeze({
    ...core,
    matrixSha256: hashOf(deterministicCore),
  });
}
