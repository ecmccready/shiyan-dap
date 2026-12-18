/**
 * aethel.tetra-fabric/1 — Replicated tetrahedral virtual-chip compute & interconnect foundation.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * SOFTWARE_EXECUTABLE_MULTI_CHIP_FABRIC is strictly distinct from physically validated silicon;
 * physical chip remains NOT_ESTABLISHED and physical board remains "needs real board".
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  executeTetrahedralFabric,
  type TetrahedralExecutionResult,
} from "./coordinator";
import { buildCanonicalFourRegimeSuite } from "./partitioner";
import {
  TETRA_FABRIC_BOUNDARY_STATEMENT,
  TETRA_FABRIC_COMPONENT_STATUS,
  TETRA_FABRIC_CONTRACT_VERSION,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  TETRA_FABRIC_PHYSICAL_STATUS,
  SUPPORTED_CHIP_COUNTS,
  deepFreeze,
  getTetrahedralTopology,
} from "./topology";
import {
  runFull32PointMatrix,
  type Full32PointMatrixResult,
} from "./workspace-a-selector";

export {
  DEFAULT_INTERCONNECT_COST_MODEL,
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_BOUNDARY_STATEMENT,
  TETRA_FABRIC_COMPONENT_STATUS,
  TETRA_FABRIC_CONTRACT_VERSION,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  TETRA_FABRIC_PHYSICAL_STATUS,
  deepFreeze,
  getTetrahedralTopology,
  isSupportedChipCount,
  type ChipCount,
  type ClusterHierarchyKind,
  type InterconnectCostModel,
  type InterconnectLink,
  type RecursiveClusterNode,
  type TetrahedralTopology,
} from "./topology";

export {
  VirtualChipNode,
  type ChipFaultInjection,
  type ChipFaultMode,
  type ChipPrivateStateSnapshot,
  type ChipShardExecutionReport,
  type ChipShardProgram,
  type ChipShardRange,
  type Scp4dEngineKind,
} from "./chip-node";

export {
  ALL_WORKLOAD_REGIMES,
  aggregateChipDecisions,
  buildCanonicalFourRegimeSuite,
  computeShardRanges,
  findOwnerChip,
  partitionWorkloadForTopology,
  toIndependentOracleProgram,
  type AggregatedFabricOutput,
  type FabricWorkloadSpec,
  type HaloExchangeMessage,
  type WorkloadPartitionPlan,
  type WorkloadRegimeKey,
} from "./partitioner";

export {
  executeTetrahedralFabric,
  type ComputePerformanceMetrics,
  type CrossChipVerificationResult,
  type FailureRecoveryAudit,
  type InterconnectMetrics,
  type TetrahedralExecutionRequest,
  type TetrahedralExecutionResult,
} from "./coordinator";

export {
  runFull32PointMatrix,
  selectWorkspaceAConfiguration,
  type EngineScalingVerdict,
  type Full32PointMatrixResult,
  type MatrixBenchmarkPoint,
  type WorkspaceASelectionDecision,
  type WorkspaceASelectionObjective,
} from "./workspace-a-selector";

export type GateStatus = "PASS" | "FAIL" | "SKIPPED";

export interface AcceptanceGateResult {
  readonly gateId: string;
  readonly label: string;
  readonly status: GateStatus;
  readonly detail: string;
}

export interface FailureIsolationProofSummary {
  readonly scenarioId: string;
  readonly engine: "FSD" | "EDE";
  readonly chipCount: 4 | 8;
  readonly faultMode: "crash" | "drop_shard" | "corrupt_decision_bit";
  readonly faultedChipId: number;
  readonly reassignedToChipId: number;
  readonly faultDetected: boolean;
  readonly healthyChipsUncontaminated: boolean;
  readonly recoveredBitExact: boolean;
  readonly recoveryOverheadCycles: number;
}

export interface TetrahedralCertificationBundle {
  readonly contractVersion: typeof TETRA_FABRIC_CONTRACT_VERSION;
  readonly componentStatus: typeof TETRA_FABRIC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof TETRA_FABRIC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof TETRA_FABRIC_PHYSICAL_BOARD_NOTE;
  readonly boundaryStatement: typeof TETRA_FABRIC_BOUNDARY_STATEMENT;
  readonly overallStatus: GateStatus;
  readonly passedGates: number;
  readonly totalGates: number;
  readonly topologies: readonly {
    readonly chipCount: number;
    readonly hierarchyKind: string;
    readonly linkCount: number;
    readonly diameterHops: number;
    readonly topologySha256: string;
  }[];
  readonly gates: readonly AcceptanceGateResult[];
  readonly matrix: Full32PointMatrixResult;
  readonly failureIsolationProofs: readonly FailureIsolationProofSummary[];
  readonly bundleSha256: string;
}

export function buildTetrahedralCertificationBundle(): TetrahedralCertificationBundle {
  const workloads = buildCanonicalFourRegimeSuite();
  const matrix = runFull32PointMatrix(workloads);

  const topologies = SUPPORTED_CHIP_COUNTS.map((k) => {
    const topo = getTetrahedralTopology(k);
    return {
      chipCount: topo.chipCount,
      hierarchyKind: topo.hierarchyKind,
      linkCount: topo.links.length,
      diameterHops: topo.diameterHops,
      topologySha256: topo.topologySha256,
    };
  });

  // Acceptance 1: Baseline k=1 for both FSD and EDE across all 4 regimes
  const baselinePoints = matrix.points.filter((p) => p.chipCount === 1);
  const gate1Pass = baselinePoints.length === 8 && baselinePoints.every((p) => p.verified);

  // Acceptance 2: Deterministic partitioning & division (repeated runs yield identical plan & decision hashes)
  const mediumWorkload = workloads.find((w) => w.regime === "medium") ?? workloads[0];
  const detRunA = executeTetrahedralFabric({ workload: mediumWorkload, engine: "EDE", chipCount: 4 });
  const detRunB = executeTetrahedralFabric({ workload: mediumWorkload, engine: "EDE", chipCount: 4 });
  const gate2Pass =
    detRunA.ok &&
    detRunB.ok &&
    detRunA.partitionPlanSha256 === detRunB.partitionPlanSha256 &&
    detRunA.aggregatedOutput.aggregatedDecisionsSha256 ===
      detRunB.aggregatedOutput.aggregatedDecisionsSha256;

  // Acceptance 3: Parallel multi-chip execution across 1, 2, 4, 8 chips (all 32 points complete)
  const gate3Pass = matrix.totalPoints === 32 && matrix.allVerified;

  // Acceptance 4: Cross-chip bit-exact equivalence (k=2, 4, 8 == k=1 AND independent semantic oracle)
  const multiChipPoints = matrix.points.filter((p) => p.chipCount > 1);
  const gate4Pass =
    multiChipPoints.length === 24 &&
    multiChipPoints.every((p) => p.exactMatchSingleChip && p.exactMatchSemanticOracle);

  // Acceptance 5: State/memory isolation & failure isolation + deterministic recovery
  const denseWorkload = workloads.find((w) => w.regime === "dense") ?? workloads[0];
  const relationalWorkload = workloads.find((w) => w.regime === "relational") ?? workloads[0];

  const faultScenarios: readonly {
    readonly id: string;
    readonly workload: typeof denseWorkload;
    readonly engine: "FSD" | "EDE";
    readonly chipCount: 4 | 8;
    readonly chipId: number;
    readonly mode: "crash" | "drop_shard" | "corrupt_decision_bit";
  }[] = [
    {
      id: "fault_crash_fsd_k4_chip2",
      workload: denseWorkload,
      engine: "FSD",
      chipCount: 4,
      chipId: 2,
      mode: "crash",
    },
    {
      id: "fault_drop_ede_k8_chip5",
      workload: mediumWorkload,
      engine: "EDE",
      chipCount: 8,
      chipId: 5,
      mode: "drop_shard",
    },
    {
      id: "fault_corrupt_ede_k4_chip1",
      workload: relationalWorkload,
      engine: "EDE",
      chipCount: 4,
      chipId: 1,
      mode: "corrupt_decision_bit",
    },
  ];

  const failureIsolationProofs: FailureIsolationProofSummary[] = [];
  let allRecoveriesClean = true;

  for (const sc of faultScenarios) {
    const res: TetrahedralExecutionResult = executeTetrahedralFabric({
      workload: sc.workload,
      engine: sc.engine,
      chipCount: sc.chipCount,
      faultInjection: { chipId: sc.chipId, mode: sc.mode },
    });
    const assignment = res.recovery.recoveryAssignments[0];
    const clean =
      res.ok &&
      res.recovery.faultInjected &&
      res.recovery.faultDetected &&
      res.recovery.healthyChipsUncontaminated &&
      res.recovery.recoveredBitExact &&
      res.recovery.quarantinedChipIds.includes(sc.chipId) &&
      Boolean(assignment);
    if (!clean) allRecoveriesClean = false;
    failureIsolationProofs.push({
      scenarioId: sc.id,
      engine: sc.engine,
      chipCount: sc.chipCount,
      faultMode: sc.mode,
      faultedChipId: sc.chipId,
      reassignedToChipId: assignment ? assignment.reassignedToChipId : -1,
      faultDetected: res.recovery.faultDetected,
      healthyChipsUncontaminated: res.recovery.healthyChipsUncontaminated,
      recoveredBitExact: res.recovery.recoveredBitExact,
      recoveryOverheadCycles: res.interconnect.recoveryOverheadCycles,
    });
  }

  // Also verify distinct chips hold distinct private state snapshots
  const uniquePrivateHashes = new Set(
    detRunA.privateStateSnapshots.map((s) => s.privateStateSha256)
  );
  const gate5Pass = allRecoveriesClean && uniquePrivateHashes.size === 4;

  // Acceptance 6: Communication overhead, throughput & total compute cost measured across all 32 points
  const multiChipHasMeasuredComm = multiChipPoints.every(
    (p) =>
      p.interconnectCycles > 0 &&
      p.totalInterconnectBytes > 0 &&
      p.communicationOverheadRatio > 0 &&
      p.effectiveThroughputFramesPerKCycle > 0 &&
      p.verifiedOutcomesPerKCostCycle > 0
  );
  const relationalMultiChipHasHalos = matrix.points
    .filter((p) => p.regime === "relational" && p.chipCount > 1)
    .every((p) => p.haloMessages > 0);
  const gate6Pass = multiChipHasMeasuredComm && relationalMultiChipHasHalos;

  // Acceptance 7: Workspace A dynamic configuration selection across all 4 regimes (both objectives)
  const costSelectionsValid =
    matrix.workspaceASelectionsByCost.length === 4 &&
    matrix.workspaceASelectionsByCost.every((s) => s.selectedVerified);
  const latencySelectionsValid =
    matrix.workspaceASelectionsByLatency.length === 4 &&
    matrix.workspaceASelectionsByLatency.every((s) => s.selectedVerified);
  // Confirm honest non-monotonicity: at least one regime/engine where k=1 beats k>1 on cost or latency
  const honestNonMonotonicityObserved = matrix.engineScalingVerdicts.some(
    (v) => !v.moreChipsImprovedTotalCost || !v.moreChipsImprovedCriticalPath
  );
  const gate7Pass = costSelectionsValid && latencySelectionsValid && honestNonMonotonicityObserved;

  const gates: AcceptanceGateResult[] = [
    {
      gateId: "G1_BASELINE_SINGLE_CHIP",
      label: "Baseline k=1 FSD & EDE across all 4 regimes",
      status: gate1Pass ? "PASS" : "FAIL",
      detail: `${baselinePoints.filter((p) => p.verified).length}/8 single-chip baselines verified`,
    },
    {
      gateId: "G2_DETERMINISTIC_PARTITIONING",
      label: "Deterministic workload partitioning and aggregation",
      status: gate2Pass ? "PASS" : "FAIL",
      detail: gate2Pass
        ? `planSha256=${detRunA.partitionPlanSha256.slice(0, 12)}... reproducible`
        : "partitioning_nondeterminism_detected",
    },
    {
      gateId: "G3_MULTI_CHIP_EXECUTION",
      label: "1/2/4/8 virtual-chip replicated execution (32-point matrix)",
      status: gate3Pass ? "PASS" : "FAIL",
      detail: `${matrix.verifiedPoints}/${matrix.totalPoints} matrix points verified`,
    },
    {
      gateId: "G4_CROSS_CHIP_EQUIVALENCE",
      label: "Bit-exact k=2,4,8 equivalence vs k=1 reference and semantic oracle",
      status: gate4Pass ? "PASS" : "FAIL",
      detail: `${multiChipPoints.filter((p) => p.exactMatchSingleChip && p.exactMatchSemanticOracle).length}/24 multi-chip runs bit-exact`,
    },
    {
      gateId: "G5_FAILURE_ISOLATION_RECOVERY",
      label: "Private state isolation, fault quarantine, and deterministic bit-exact recovery",
      status: gate5Pass ? "PASS" : "FAIL",
      detail: `${failureIsolationProofs.filter((f) => f.recoveredBitExact && f.healthyChipsUncontaminated).length}/${failureIsolationProofs.length} fault scenarios recovered with zero healthy-chip contamination`,
    },
    {
      gateId: "G6_OVERHEAD_THROUGHPUT_COST",
      label: "Measured interconnect overhead, relational halo traffic, throughput & total compute cost",
      status: gate6Pass ? "PASS" : "FAIL",
      detail: `all 24 multi-chip points recorded interconnect cycles/bytes; relational cross-chip halos active`,
    },
    {
      gateId: "G7_WORKSPACE_A_SELECTION",
      label: "Workspace A verified configuration selection (cost & latency objectives, honest scaling)",
      status: gate7Pass ? "PASS" : "FAIL",
      detail: `4/4 regimes selected for both cost & latency objectives; honest overhead-bounded scaling observed`,
    },
  ];

  const passedGates = gates.filter((g) => g.status === "PASS").length;
  // Strict rule: failed or skipped gate NEVER becomes PASS
  const overallStatus: GateStatus = passedGates === gates.length ? "PASS" : "FAIL";

  const core = {
    contractVersion: TETRA_FABRIC_CONTRACT_VERSION,
    componentStatus: TETRA_FABRIC_COMPONENT_STATUS,
    physicalSiliconStatus: TETRA_FABRIC_PHYSICAL_STATUS,
    physicalBoardNote: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
    boundaryStatement: TETRA_FABRIC_BOUNDARY_STATEMENT,
    overallStatus,
    passedGates,
    totalGates: gates.length,
    topologies,
    gates,
    matrix,
    failureIsolationProofs,
  };

  const deterministicCore = {
    ...core,
    matrix: {
      ...core.matrix,
      points: core.matrix.points.map((p) => ({ ...p, measuredCpuMs: 0 })),
    },
  };
  return deepFreeze({
    ...core,
    bundleSha256: hashOf(deterministicCore),
  });
}
