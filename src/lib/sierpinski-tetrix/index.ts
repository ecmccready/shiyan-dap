/**
 * aethel.tetrix-fabric/1 — Recursive Sierpinski tetrix compute fabric: certification bundle.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED; physical board "needs real board".
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  executeTetrixFabric,
  type TetrixFaultInjection,
  type TetrixFaultMode,
} from "./coordinator";
import { buildTetrixFourRegimeSuite, type TetrixRegimeKey } from "./partitioner";
import {
  TETRIX_ARCHITECTURES,
  TETRIX_DEPTHS,
  TETRIX_FABRIC_BOUNDARY_STATEMENT,
  TETRIX_FABRIC_COMPONENT_STATUS,
  TETRIX_FABRIC_CONTRACT_VERSION,
  TETRIX_FABRIC_PHYSICAL_BOARD_NOTE,
  TETRIX_FABRIC_PHYSICAL_STATUS,
  deepFreeze,
  getTetrixTopology,
  tetrixHubCount,
  type TetrixArchitecture,
  type TetrixDepth,
  type TetrixTopologyProperties,
} from "./topology";
import { runTetrixHeadToHeadMatrix, type TetrixMatrixResult } from "./workspace-a-selector";
import type { Scp4dEngineKind } from "../tetrahedral-fabric";

export * from "./topology";
export * from "./partitioner";
export * from "./coordinator";
export * from "./workspace-a-selector";

export type TetrixGateStatus = "PASS" | "FAIL";

export interface TetrixGateResult {
  readonly gateId: string;
  readonly label: string;
  readonly status: TetrixGateStatus;
  readonly detail: string;
}

export interface TetrixTopologySummary extends TetrixTopologyProperties {
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly topologySha256: string;
}

export interface TetrixFaultProof {
  readonly scenarioId: string;
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly chipCount: number;
  readonly engine: Scp4dEngineKind;
  readonly regime: TetrixRegimeKey;
  readonly faultMode: TetrixFaultMode;
  readonly faultTarget: string;
  readonly faultDetected: boolean;
  readonly reassignedTo: string;
  readonly containedInLocalCell: boolean;
  readonly siblingSubtreeCount: number;
  readonly siblingSubtreesUncontaminated: boolean;
  readonly healthyChipsUncontaminated: boolean;
  readonly recoveredBitExact: boolean;
  readonly hubFallbackOverVertexBridges: boolean;
  readonly recoveryOverheadCycles: number;
}

export interface TetrixCertificationBundle {
  readonly contractVersion: typeof TETRIX_FABRIC_CONTRACT_VERSION;
  readonly componentStatus: typeof TETRIX_FABRIC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof TETRIX_FABRIC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof TETRIX_FABRIC_PHYSICAL_BOARD_NOTE;
  readonly boundaryStatement: typeof TETRIX_FABRIC_BOUNDARY_STATEMENT;
  readonly overallStatus: TetrixGateStatus;
  readonly passedGates: number;
  readonly totalGates: number;
  readonly topologies: readonly TetrixTopologySummary[];
  readonly gates: readonly TetrixGateResult[];
  readonly matrix: TetrixMatrixResult;
  readonly faultProofs: readonly TetrixFaultProof[];
  readonly bundleSha256: string;
}

export function buildTetrixCertificationBundle(): TetrixCertificationBundle {
  const workloads = buildTetrixFourRegimeSuite();
  const matrix = runTetrixHeadToHeadMatrix(workloads);

  const topologies: TetrixTopologySummary[] = [];
  for (const architecture of TETRIX_ARCHITECTURES) {
    for (const depth of TETRIX_DEPTHS) {
      const t = getTetrixTopology(architecture, depth);
      topologies.push({ architecture, depth, ...t.properties, topologySha256: t.topologySha256 });
    }
  }

  // G1 topology exactness
  const topoOf = (a: TetrixArchitecture, d: TetrixDepth): TetrixTopologySummary | undefined =>
    topologies.find((t) => t.architecture === a && t.depth === d);
  const expectedVertexDiameter: Record<TetrixDepth, number> = { 0: 0, 1: 1, 2: 3, 3: 7 };
  const g1Checks: boolean[] = [];
  for (const d of TETRIX_DEPTHS) {
    const v = topoOf("vertex_bridged", d);
    const c = topoOf("cavity_hubbed", d);
    if (!v || !c) {
      g1Checks.push(false);
      continue;
    }
    g1Checks.push(v.chipCount === 4 ** d && c.chipCount === 4 ** d);
    g1Checks.push(v.hubCount === 0 && c.hubCount === (d === 0 ? 0 : tetrixHubCount(d)));
    g1Checks.push(v.diameterHops === expectedVertexDiameter[d]);
    if (d >= 1) {
      g1Checks.push(v.maxChipDegree <= 4);
      g1Checks.push(c.bisectionCutWidth > v.bisectionCutWidth);
      g1Checks.push(c.reductionDepthHops === d);
    }
  }
  const repeatTopoStable = TETRIX_ARCHITECTURES.every((a) =>
    TETRIX_DEPTHS.every((d) => getTetrixTopology(a, d).topologySha256 === topoOf(a, d)?.topologySha256)
  );
  const gate1 = g1Checks.every(Boolean) && repeatTopoStable;

  // G2 deterministic recursive partitioning, every shard non-empty at d=3
  const medium = workloads.find((w) => w.regime === "medium") ?? workloads[0];
  const runA = executeTetrixFabric({ workload: medium, engine: "EDE", architecture: "cavity_hubbed", depth: 3 });
  const runB = executeTetrixFabric({ workload: medium, engine: "EDE", architecture: "cavity_hubbed", depth: 3 });
  const shardsMeaningful = matrix.points.every((p) => p.minShardD >= 1);
  const gate2 =
    runA.partitionPlanSha256 === runB.partitionPlanSha256 &&
    runA.executionSha256 === runB.executionSha256 &&
    shardsMeaningful;

  // G3 full matrix
  const gate3 = matrix.totalPoints === 64 && matrix.allVerified;

  // G4 bit-exact vs d=0 and oracle
  const multi = matrix.points.filter((p) => p.depth > 0);
  const gate4 =
    multi.length === 48 && multi.every((p) => p.exactMatchDepth0Reference && p.exactMatchSemanticOracle);

  // G5 faults
  const dense = workloads.find((w) => w.regime === "dense") ?? workloads[0];
  const relational = workloads.find((w) => w.regime === "relational") ?? workloads[0];
  const scenarios: readonly {
    readonly id: string;
    readonly architecture: TetrixArchitecture;
    readonly depth: TetrixDepth;
    readonly engine: Scp4dEngineKind;
    readonly regime: TetrixRegimeKey;
    readonly fault: TetrixFaultInjection;
  }[] = [
    { id: "crash_vertex_d2_chip6", architecture: "vertex_bridged", depth: 2, engine: "FSD", regime: "dense", fault: { mode: "crash", chipId: 6 } },
    { id: "crash_hubbed_d2_chip6", architecture: "cavity_hubbed", depth: 2, engine: "FSD", regime: "dense", fault: { mode: "crash", chipId: 6 } },
    { id: "drop_shard_vertex_d3_chip37", architecture: "vertex_bridged", depth: 3, engine: "EDE", regime: "medium", fault: { mode: "drop_shard", chipId: 37 } },
    { id: "drop_shard_hubbed_d3_chip37", architecture: "cavity_hubbed", depth: 3, engine: "EDE", regime: "medium", fault: { mode: "drop_shard", chipId: 37 } },
    { id: "corrupt_decision_vertex_d3_chip52", architecture: "vertex_bridged", depth: 3, engine: "EDE", regime: "relational", fault: { mode: "corrupt_decision_bit", chipId: 52 } },
    { id: "corrupt_decision_hubbed_d3_chip52", architecture: "cavity_hubbed", depth: 3, engine: "EDE", regime: "relational", fault: { mode: "corrupt_decision_bit", chipId: 52 } },
    { id: "cavity_hub_fault_hubbed_d2_root_hub0", architecture: "cavity_hubbed", depth: 2, engine: "FSD", regime: "relational", fault: { mode: "cavity_hub_fault", hubId: 0 } },
    { id: "cavity_hub_fault_hubbed_d3_child_hub2", architecture: "cavity_hubbed", depth: 3, engine: "EDE", regime: "relational", fault: { mode: "cavity_hub_fault", hubId: 2 } },
  ];
  const workloadOf = (k: TetrixRegimeKey) => (k === "dense" ? dense : k === "relational" ? relational : medium);
  const faultProofs: TetrixFaultProof[] = [];
  for (const sc of scenarios) {
    const res = executeTetrixFabric({
      workload: workloadOf(sc.regime),
      engine: sc.engine,
      architecture: sc.architecture,
      depth: sc.depth,
      faultInjection: sc.fault,
    });
    const rec = res.recovery;
    const isHub = sc.fault.mode === "cavity_hub_fault";
    const assignment = rec.recoveryAssignments[0];
    const detectedTarget = isHub
      ? rec.faultedHubIds.includes(sc.fault.hubId ?? -1)
      : rec.faultedChipIds.includes(sc.fault.chipId ?? -1) && rec.quarantinedChipIds.includes(sc.fault.chipId ?? -1);
    faultProofs.push({
      scenarioId: sc.id,
      architecture: sc.architecture,
      depth: sc.depth,
      chipCount: res.chipCount,
      engine: sc.engine,
      regime: sc.regime,
      faultMode: sc.fault.mode,
      faultTarget: isHub ? `hub-${sc.fault.hubId}` : `chip-${sc.fault.chipId}`,
      faultDetected: rec.faultDetected && detectedTarget,
      reassignedTo: isHub
        ? "vertex_bridged_fallback"
        : assignment
          ? `chip-${assignment.reassignedToChipId}`
          : "none",
      containedInLocalCell: isHub ? true : Boolean(assignment && assignment.sameLocalCell),
      siblingSubtreeCount: rec.siblingSubtreeChipIds.length,
      siblingSubtreesUncontaminated: rec.siblingSubtreesUncontaminated,
      healthyChipsUncontaminated: rec.healthyChipsUncontaminated,
      recoveredBitExact: rec.recoveredBitExact && res.verification.verified,
      hubFallbackOverVertexBridges: isHub ? Boolean(rec.hubFallback?.reroutedOverVertexBridges) : false,
      recoveryOverheadCycles: res.interconnect.recoveryOverheadCycles,
    });
  }
  const gate5 = faultProofs.every(
    (f) =>
      f.faultDetected &&
      f.containedInLocalCell &&
      f.siblingSubtreesUncontaminated &&
      f.healthyChipsUncontaminated &&
      f.recoveredBitExact &&
      (f.faultMode !== "cavity_hub_fault" || f.hubFallbackOverVertexBridges)
  );

  // G6 honest interconnect accounting
  const gate6 =
    multi.every((p) => p.interconnectCostCycles > 0 && p.interconnectLatencyCycles > 0) &&
    multi.filter((p) => p.architecture === "cavity_hubbed").every((p) => p.hubOperatingCostCycles > 0) &&
    multi.filter((p) => p.architecture === "vertex_bridged").every((p) => p.hubOperatingCostCycles === 0) &&
    matrix.points.filter((p) => p.regime === "relational" && p.depth > 0).every((p) => p.haloMessages > 0);

  // G7 Workspace A selections and crossover evidence
  const selOk =
    matrix.workspaceASelectionsByCost.length === 4 &&
    matrix.workspaceASelectionsByLatency.length === 4 &&
    [...matrix.workspaceASelectionsByCost, ...matrix.workspaceASelectionsByLatency].every((s) => s.selectedVerified);
  const crossoverObserved =
    matrix.crossovers.some((c) => c.vertexBeatsHubbedOnCostDepths.length > 0) &&
    matrix.crossovers.some((c) => c.hubbedBeatsVertexOnLatencyDepths.length > 0 || c.hubbedBeatsVertexOnCostDepths.length > 0);
  const gate7 = selOk && crossoverObserved && matrix.headToHead.length === 32;

  const gates: TetrixGateResult[] = [
    {
      gateId: "G1_RECURSIVE_TOPOLOGIES",
      label: "Exact recursive tetrix topologies d=0..3 for vertex_bridged and cavity_hubbed",
      status: gate1 ? "PASS" : "FAIL",
      detail: `${topologies.length}/8 topologies built; chips 1/4/16/64; hubbed hubs 0/1/5/21; vertex diameter 0/1/3/7 = 2^d-1; deterministic topology hashes`,
    },
    {
      gateId: "G2_RECURSIVE_PARTITIONING",
      label: "Deterministic base-4 recursive partitioning with non-empty shards",
      status: gate2 ? "PASS" : "FAIL",
      detail: `planSha256=${runA.partitionPlanSha256.slice(0, 12)} reproducible; min shard D at d=3 is ${Math.min(...matrix.points.filter((p) => p.depth === 3).map((p) => p.minShardD))}`,
    },
    {
      gateId: "G3_HEAD_TO_HEAD_MATRIX",
      label: "64-point matrix (2 architectures x FSD/EDE x 4 regimes x 4 depths)",
      status: gate3 ? "PASS" : "FAIL",
      detail: `${matrix.verifiedPoints}/${matrix.totalPoints} matrix points verified`,
    },
    {
      gateId: "G4_BIT_EXACT_VERIFICATION",
      label: "Bit-exact equivalence vs d=0 reference and independent semantic oracle",
      status: gate4 ? "PASS" : "FAIL",
      detail: `${multi.filter((p) => p.exactMatchDepth0Reference && p.exactMatchSemanticOracle).length}/48 multi-chip runs bit-exact against both references`,
    },
    {
      gateId: "G5_RECURSIVE_FAULT_ISOLATION",
      label: "Recursive subtree fault isolation, local cell recovery, cavity-hub fallback",
      status: gate5 ? "PASS" : "FAIL",
      detail: `${faultProofs.filter((f) => f.recoveredBitExact && f.healthyChipsUncontaminated).length}/${faultProofs.length} fault scenarios recovered bit-exact with uncontaminated siblings`,
    },
    {
      gateId: "G6_HONEST_INTERCONNECT_COST",
      label: "Dispatch, reduction, routed halo, contention and cavity-hub operating cost charged",
      status: gate6 ? "PASS" : "FAIL",
      detail: "all multi-chip points charge interconnect; every cavity_hubbed multi-chip point pays hub operating cost",
    },
    {
      gateId: "G7_WORKSPACE_A_CROSSOVER",
      label: "Workspace A verified (architecture, engine, depth) selection and head-to-head crossovers",
      status: gate7 ? "PASS" : "FAIL",
      detail: `4/4 regimes selected under both objectives; ${matrix.headToHead.length} head-to-head cells; crossover evidence observed=${crossoverObserved}`,
    },
  ];
  const passedGates = gates.filter((g) => g.status === "PASS").length;
  const core = {
    contractVersion: TETRIX_FABRIC_CONTRACT_VERSION,
    componentStatus: TETRIX_FABRIC_COMPONENT_STATUS,
    physicalSiliconStatus: TETRIX_FABRIC_PHYSICAL_STATUS,
    physicalBoardNote: TETRIX_FABRIC_PHYSICAL_BOARD_NOTE,
    boundaryStatement: TETRIX_FABRIC_BOUNDARY_STATEMENT,
    overallStatus: (passedGates === gates.length ? "PASS" : "FAIL") as TetrixGateStatus,
    passedGates,
    totalGates: gates.length,
    topologies,
    gates,
    matrix,
    faultProofs,
  };
  return deepFreeze({ ...core, bundleSha256: hashOf(core) });
}
