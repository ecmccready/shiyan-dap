/**
 * aethel.tetrix-fabric/1 — Head-to-head matrix (vertex_bridged vs cavity_hubbed) x (FSD, EDE) x
 * 4 regimes x d = 0..3, crossover analysis, and Workspace A verified (architecture, engine, depth)
 * selection under verified_outcomes_per_total_compute_cost and min_critical_path_latency.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import type { Scp4dEngineKind } from "../tetrahedral-fabric";
import {
  computeDepth0Reference,
  executeTetrixFabric,
  type TetrixExecutionResult,
} from "./coordinator";
import {
  ALL_TETRIX_REGIMES,
  buildTetrixFourRegimeSuite,
  type TetrixRegimeKey,
  type TetrixWorkloadSpec,
} from "./partitioner";
import {
  TETRIX_ARCHITECTURES,
  TETRIX_DEPTHS,
  deepFreeze,
  tetrixChipCount,
  type TetrixArchitecture,
  type TetrixDepth,
} from "./topology";

export type TetrixSelectionObjective =
  | "verified_outcomes_per_total_compute_cost"
  | "min_critical_path_latency";

export const TETRIX_ENGINES: readonly Scp4dEngineKind[] = Object.freeze(["FSD", "EDE"]);

export interface TetrixMatrixPoint {
  readonly regime: TetrixRegimeKey;
  readonly engine: Scp4dEngineKind;
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly chipCount: number;
  readonly hubCount: number;
  readonly verified: boolean;
  readonly exactMatchDepth0Reference: boolean;
  readonly exactMatchSemanticOracle: boolean;
  readonly minShardD: number;
  readonly maxChipCycles: number;
  readonly sumChipCycles: number;
  readonly dispatchCostCycles: number;
  readonly reductionCostCycles: number;
  readonly haloMessages: number;
  readonly haloTransferCostCycles: number;
  readonly haloContentionCycles: number;
  readonly hubOperatingCostCycles: number;
  readonly interconnectCostCycles: number;
  readonly interconnectLatencyCycles: number;
  readonly communicationOverheadRatio: number;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
  readonly speedupVsSingleChipCriticalPath: number;
  readonly verifiedOutcomesPerKCostCycle: number;
  readonly aggregatedDecisionsSha256: string;
  readonly executionSha256: string;
}

export interface TetrixHeadToHeadCell {
  readonly regime: TetrixRegimeKey;
  readonly engine: Scp4dEngineKind;
  readonly depth: TetrixDepth;
  readonly chipCount: number;
  readonly vertexBridgedTotalCost: number;
  readonly cavityHubbedTotalCost: number;
  readonly vertexBridgedCriticalPath: number;
  readonly cavityHubbedCriticalPath: number;
  readonly costWinner: TetrixArchitecture | "tie";
  readonly latencyWinner: TetrixArchitecture | "tie";
}

export interface TetrixSelection {
  readonly regime: TetrixRegimeKey;
  readonly objective: TetrixSelectionObjective;
  readonly selectedArchitecture: TetrixArchitecture;
  readonly selectedEngine: Scp4dEngineKind;
  readonly selectedDepth: TetrixDepth;
  readonly selectedChipCount: number;
  readonly selectedVerified: boolean;
  readonly selectedCriticalPathCycles: number;
  readonly selectedTotalComputeCostCycles: number;
  readonly selectedOutcomesPerKCostCycle: number;
  readonly candidateCount: number;
  readonly verifiedCandidateCount: number;
  readonly runnerUp: {
    readonly architecture: TetrixArchitecture;
    readonly engine: Scp4dEngineKind;
    readonly depth: TetrixDepth;
    readonly criticalPathCycles: number;
    readonly totalComputeCostCycles: number;
  } | null;
  readonly rationale: string;
  readonly selectionSha256: string;
}

export interface TetrixCrossoverAnalysis {
  readonly regime: TetrixRegimeKey;
  readonly engine: Scp4dEngineKind;
  readonly depth0TotalCost: number;
  readonly depth0CriticalPath: number;
  readonly bestLatencyDepthVertexBridged: TetrixDepth;
  readonly bestLatencyDepthCavityHubbed: TetrixDepth;
  readonly bestLatencyCriticalPath: number;
  readonly latencyCeilingSpeedupVsDepth0: number;
  readonly bestCostDepth: TetrixDepth;
  readonly hubbedBeatsVertexOnCostDepths: readonly TetrixDepth[];
  readonly vertexBeatsHubbedOnCostDepths: readonly TetrixDepth[];
  readonly hubbedBeatsVertexOnLatencyDepths: readonly TetrixDepth[];
  readonly vertexBeatsHubbedOnLatencyDepths: readonly TetrixDepth[];
  readonly depthsWhereLatencyBeatsDepth0: readonly TetrixDepth[];
  readonly note: string;
}

export interface TetrixMatrixResult {
  readonly totalPoints: number;
  readonly verifiedPoints: number;
  readonly allVerified: boolean;
  readonly points: readonly TetrixMatrixPoint[];
  readonly headToHead: readonly TetrixHeadToHeadCell[];
  readonly crossovers: readonly TetrixCrossoverAnalysis[];
  readonly workspaceASelectionsByCost: readonly TetrixSelection[];
  readonly workspaceASelectionsByLatency: readonly TetrixSelection[];
  readonly matrixSha256: string;
}

function toPoint(r: TetrixExecutionResult): TetrixMatrixPoint {
  const i = r.interconnect;
  return {
    regime: r.regime,
    engine: r.engine,
    architecture: r.architecture,
    depth: r.depth,
    chipCount: r.chipCount,
    hubCount: r.hubCount,
    verified: r.verification.verified,
    exactMatchDepth0Reference: r.verification.exactMatchDepth0Reference,
    exactMatchSemanticOracle: r.verification.exactMatchSemanticOracle,
    minShardD: r.minShardD,
    maxChipCycles: r.performance.maxChipCycles,
    sumChipCycles: r.performance.sumChipCycles,
    dispatchCostCycles: i.dispatchCostCycles,
    reductionCostCycles: i.reductionCostCycles,
    haloMessages: i.haloMessages,
    haloTransferCostCycles: i.haloTransferCostCycles,
    haloContentionCycles: i.haloContentionCycles,
    hubOperatingCostCycles: i.hubOperatingCostCycles,
    interconnectCostCycles: i.totalInterconnectCostCycles,
    interconnectLatencyCycles: i.interconnectLatencyCycles,
    communicationOverheadRatio: i.communicationOverheadRatio,
    criticalPathCycles: r.performance.criticalPathCycles,
    totalComputeCostCycles: r.performance.totalComputeCostCycles,
    speedupVsSingleChipCriticalPath: r.performance.speedupVsSingleChipCriticalPath,
    verifiedOutcomesPerKCostCycle: r.performance.verifiedOutcomesPerKCostCycle,
    aggregatedDecisionsSha256: r.aggregatedOutput.aggregatedDecisionsSha256,
    executionSha256: r.executionSha256,
  };
}

const ARCH_ORDER: Record<TetrixArchitecture, number> = { vertex_bridged: 0, cavity_hubbed: 1 };

export function selectWorkspaceATetrix(
  points: readonly TetrixMatrixPoint[],
  regime: TetrixRegimeKey,
  objective: TetrixSelectionObjective
): TetrixSelection {
  const candidates = points.filter((p) => p.regime === regime);
  const verified = candidates.filter((p) => p.verified);
  const sorted = [...verified].sort((a, b) => {
    if (objective === "verified_outcomes_per_total_compute_cost") {
      if (b.verifiedOutcomesPerKCostCycle !== a.verifiedOutcomesPerKCostCycle) {
        return b.verifiedOutcomesPerKCostCycle - a.verifiedOutcomesPerKCostCycle;
      }
      if (a.totalComputeCostCycles !== b.totalComputeCostCycles) return a.totalComputeCostCycles - b.totalComputeCostCycles;
      if (a.criticalPathCycles !== b.criticalPathCycles) return a.criticalPathCycles - b.criticalPathCycles;
    } else {
      if (a.criticalPathCycles !== b.criticalPathCycles) return a.criticalPathCycles - b.criticalPathCycles;
      if (a.totalComputeCostCycles !== b.totalComputeCostCycles) return a.totalComputeCostCycles - b.totalComputeCostCycles;
    }
    if (a.depth !== b.depth) return a.depth - b.depth;
    if (ARCH_ORDER[a.architecture] !== ARCH_ORDER[b.architecture]) return ARCH_ORDER[a.architecture] - ARCH_ORDER[b.architecture];
    return a.engine.localeCompare(b.engine);
  });
  const winner = sorted[0];
  const second = sorted.length > 1 ? sorted[1] : null;
  const fallbackArch: TetrixArchitecture = "vertex_bridged";
  const core = {
    regime,
    objective,
    selectedArchitecture: winner ? winner.architecture : fallbackArch,
    selectedEngine: winner ? winner.engine : ("FSD" as Scp4dEngineKind),
    selectedDepth: winner ? winner.depth : (0 as TetrixDepth),
    selectedChipCount: winner ? winner.chipCount : 1,
    selectedVerified: Boolean(winner),
    selectedCriticalPathCycles: winner ? winner.criticalPathCycles : 0,
    selectedTotalComputeCostCycles: winner ? winner.totalComputeCostCycles : 0,
    selectedOutcomesPerKCostCycle: winner ? winner.verifiedOutcomesPerKCostCycle : 0,
    candidateCount: candidates.length,
    verifiedCandidateCount: verified.length,
    runnerUp: second
      ? {
          architecture: second.architecture,
          engine: second.engine,
          depth: second.depth,
          criticalPathCycles: second.criticalPathCycles,
          totalComputeCostCycles: second.totalComputeCostCycles,
        }
      : null,
    rationale: winner
      ? objective === "verified_outcomes_per_total_compute_cost"
        ? `Selected ${winner.architecture} / ${winner.engine} / d=${winner.depth} (${winner.chipCount} chips) for '${regime}': highest verified outcomes per total-compute-cost cycle (${winner.verifiedOutcomesPerKCostCycle}, totalCost=${winner.totalComputeCostCycles} cyc).`
        : `Selected ${winner.architecture} / ${winner.engine} / d=${winner.depth} (${winner.chipCount} chips) for '${regime}': lowest verified critical-path latency (${winner.criticalPathCycles} cyc, speedupVsDepth0=${winner.speedupVsSingleChipCriticalPath}x, totalCost=${winner.totalComputeCostCycles} cyc).`
      : "no_verified_candidates_available",
  };
  return deepFreeze({ ...core, selectionSha256: hashOf(core) });
}

export function runTetrixHeadToHeadMatrix(
  workloads: readonly TetrixWorkloadSpec[] = buildTetrixFourRegimeSuite()
): TetrixMatrixResult {
  const points: TetrixMatrixPoint[] = [];
  for (const workload of workloads) {
    for (const engine of TETRIX_ENGINES) {
      const ref = computeDepth0Reference(workload, engine);
      for (const architecture of TETRIX_ARCHITECTURES) {
        for (const depth of TETRIX_DEPTHS) {
          points.push(
            toPoint(executeTetrixFabric({ workload, engine, architecture, depth, depth0Reference: ref }))
          );
        }
      }
    }
  }

  const find = (
    regime: TetrixRegimeKey,
    engine: Scp4dEngineKind,
    architecture: TetrixArchitecture,
    depth: TetrixDepth
  ): TetrixMatrixPoint | undefined =>
    points.find(
      (p) => p.regime === regime && p.engine === engine && p.architecture === architecture && p.depth === depth
    );

  const headToHead: TetrixHeadToHeadCell[] = [];
  const crossovers: TetrixCrossoverAnalysis[] = [];
  for (const regime of ALL_TETRIX_REGIMES) {
    for (const engine of TETRIX_ENGINES) {
      for (const depth of TETRIX_DEPTHS) {
        const v = find(regime, engine, "vertex_bridged", depth);
        const c = find(regime, engine, "cavity_hubbed", depth);
        if (!v || !c) continue;
        headToHead.push({
          regime,
          engine,
          depth,
          chipCount: tetrixChipCount(depth),
          vertexBridgedTotalCost: v.totalComputeCostCycles,
          cavityHubbedTotalCost: c.totalComputeCostCycles,
          vertexBridgedCriticalPath: v.criticalPathCycles,
          cavityHubbedCriticalPath: c.criticalPathCycles,
          costWinner:
            v.totalComputeCostCycles === c.totalComputeCostCycles
              ? "tie"
              : v.totalComputeCostCycles < c.totalComputeCostCycles
                ? "vertex_bridged"
                : "cavity_hubbed",
          latencyWinner:
            v.criticalPathCycles === c.criticalPathCycles
              ? "tie"
              : v.criticalPathCycles < c.criticalPathCycles
                ? "vertex_bridged"
                : "cavity_hubbed",
        });
      }
      const cells = headToHead.filter((h) => h.regime === regime && h.engine === engine);
      const d0 = cells.find((h) => h.depth === 0);
      if (!d0) continue;
      const bestLat = (arch: TetrixArchitecture): TetrixDepth => {
        let best: TetrixDepth = 0;
        let bestVal = Number.POSITIVE_INFINITY;
        for (const depth of TETRIX_DEPTHS) {
          const p = find(regime, engine, arch, depth);
          if (p && p.verified && p.criticalPathCycles < bestVal) {
            bestVal = p.criticalPathCycles;
            best = depth;
          }
        }
        return best;
      };
      const latOf = (arch: TetrixArchitecture, depth: TetrixDepth): number =>
        find(regime, engine, arch, depth)?.criticalPathCycles ?? 0;
      const bestLatV = bestLat("vertex_bridged");
      const bestLatC = bestLat("cavity_hubbed");
      const bestLatencyCriticalPath = Math.min(latOf("vertex_bridged", bestLatV), latOf("cavity_hubbed", bestLatC));
      let bestCostDepth: TetrixDepth = 0;
      let bestCost = Number.POSITIVE_INFINITY;
      for (const depth of TETRIX_DEPTHS) {
        for (const arch of TETRIX_ARCHITECTURES) {
          const p = find(regime, engine, arch, depth);
          if (p && p.verified && p.totalComputeCostCycles < bestCost) {
            bestCost = p.totalComputeCostCycles;
            bestCostDepth = depth;
          }
        }
      }
      const deeper = cells.filter((h) => h.depth > 0);
      const hubCost = deeper.filter((h) => h.costWinner === "cavity_hubbed").map((h) => h.depth);
      const vtxCost = deeper.filter((h) => h.costWinner === "vertex_bridged").map((h) => h.depth);
      const hubLat = deeper.filter((h) => h.latencyWinner === "cavity_hubbed").map((h) => h.depth);
      const vtxLat = deeper.filter((h) => h.latencyWinner === "vertex_bridged").map((h) => h.depth);
      const beatsD0 = deeper
        .filter((h) => Math.min(h.vertexBridgedCriticalPath, h.cavityHubbedCriticalPath) < d0.vertexBridgedCriticalPath)
        .map((h) => h.depth);
      const speedup = bestLatencyCriticalPath > 0 ? Number((d0.vertexBridgedCriticalPath / bestLatencyCriticalPath).toFixed(4)) : 0;
      const fmt = (xs: readonly number[]): string => (xs.length > 0 ? xs.map((x) => `d=${x}`).join(",") : "none");
      crossovers.push({
        regime,
        engine,
        depth0TotalCost: d0.vertexBridgedTotalCost,
        depth0CriticalPath: d0.vertexBridgedCriticalPath,
        bestLatencyDepthVertexBridged: bestLatV,
        bestLatencyDepthCavityHubbed: bestLatC,
        bestLatencyCriticalPath,
        latencyCeilingSpeedupVsDepth0: speedup,
        bestCostDepth,
        hubbedBeatsVertexOnCostDepths: hubCost,
        vertexBeatsHubbedOnCostDepths: vtxCost,
        hubbedBeatsVertexOnLatencyDepths: hubLat,
        vertexBeatsHubbedOnLatencyDepths: vtxLat,
        depthsWhereLatencyBeatsDepth0: beatsD0,
        note: `${engine}/${regime}: lowest total cost at d=${bestCostDepth}; best critical path ${bestLatencyCriticalPath} cyc (${speedup}x vs d=0 ${d0.vertexBridgedCriticalPath}); latency beats d=0 at ${fmt(beatsD0)}; cost: cavity_hubbed cheaper at ${fmt(hubCost)}, vertex_bridged cheaper at ${fmt(vtxCost)}; latency: cavity_hubbed faster at ${fmt(hubLat)}, vertex_bridged faster at ${fmt(vtxLat)}.`,
      });
    }
  }

  const verifiedPoints = points.filter((p) => p.verified).length;
  const core = {
    totalPoints: points.length,
    verifiedPoints,
    allVerified: points.length === 64 && verifiedPoints === 64,
    points,
    headToHead,
    crossovers,
    workspaceASelectionsByCost: ALL_TETRIX_REGIMES.map((r) =>
      selectWorkspaceATetrix(points, r, "verified_outcomes_per_total_compute_cost")
    ),
    workspaceASelectionsByLatency: ALL_TETRIX_REGIMES.map((r) =>
      selectWorkspaceATetrix(points, r, "min_critical_path_latency")
    ),
  };
  return deepFreeze({ ...core, matrixSha256: hashOf(core) });
}
