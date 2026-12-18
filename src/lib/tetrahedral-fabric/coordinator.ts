/**
 * aethel.tetra-fabric/1 — Inter-chip coordination fabric, cross-chip verification,
 * failure isolation, deterministic recovery, and communication/cost measurement.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import { evaluateScp4dOracle } from "../scp4d-hw-proof/oracle";
import type { Scp4dDecisionOutput } from "../software-models/scp4d-processor";
import {
  VirtualChipNode,
  type ChipFaultInjection,
  type ChipFaultMode,
  type ChipPrivateStateSnapshot,
  type ChipShardExecutionReport,
  type Scp4dEngineKind,
} from "./chip-node";
import {
  aggregateChipDecisions,
  partitionWorkloadForTopology,
  toIndependentOracleProgram,
  type AggregatedFabricOutput,
  type FabricWorkloadSpec,
  type WorkloadPartitionPlan,
} from "./partitioner";
import {
  TETRA_FABRIC_BOUNDARY_STATEMENT,
  TETRA_FABRIC_COMPONENT_STATUS,
  TETRA_FABRIC_CONTRACT_VERSION,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  TETRA_FABRIC_PHYSICAL_STATUS,
  deepFreeze,
  getTetrahedralTopology,
  isSupportedChipCount,
  type ChipCount,
  type TetrahedralTopology,
} from "./topology";

export interface InterconnectMetrics {
  readonly dispatchMessages: number;
  readonly haloMessages: number;
  readonly totalHaloHops: number;
  readonly barrierMessages: number;
  readonly dispatchCycles: number;
  readonly haloCycles: number;
  readonly barrierCycles: number;
  readonly recoveryOverheadCycles: number;
  readonly totalInterconnectCycles: number;
  readonly totalInterconnectBytes: number;
  readonly communicationOverheadRatio: number;
}

export interface ComputePerformanceMetrics {
  readonly maxChipCycles: number;
  readonly sumChipCycles: number;
  readonly totalEvals: number;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
  readonly effectiveThroughputFramesPerKCycle: number;
  readonly verifiedOutcomesPerKCostCycle: number;
  readonly totalPrivateMemoryBytes: number;
  readonly measuredCpuMs: number;
  readonly speedupVsSingleChipCriticalPath: number;
  readonly totalCostRatioVsSingleChip: number;
}

export interface CrossChipVerificationResult {
  readonly verified: boolean;
  readonly exactMatchSingleChip: boolean;
  readonly exactMatchSemanticOracle: boolean;
  readonly singleChipReferenceSha256: string;
  readonly semanticOracleDigest: string;
  readonly aggregatedDecisionsSha256: string;
  readonly firstMismatchReason: string | null;
}

export interface FailureRecoveryAudit {
  readonly faultInjected: boolean;
  readonly faultDetected: boolean;
  readonly faultedChipIds: readonly number[];
  readonly faultModes: readonly ChipFaultMode[];
  readonly quarantinedChipIds: readonly number[];
  readonly recoveryAssignments: readonly {
    readonly failedChipId: number;
    readonly reassignedToChipId: number;
    readonly recoveryCycles: number;
  }[];
  readonly healthyChipsUncontaminated: boolean;
  readonly recoveredBitExact: boolean;
  readonly preRecoveryHealthyHashes: readonly { readonly chipId: number; readonly sha256: string }[];
  readonly postRecoveryHealthyHashes: readonly { readonly chipId: number; readonly sha256: string }[];
}

export interface TetrahedralExecutionResult {
  readonly ok: boolean;
  readonly contractVersion: typeof TETRA_FABRIC_CONTRACT_VERSION;
  readonly componentStatus: typeof TETRA_FABRIC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof TETRA_FABRIC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof TETRA_FABRIC_PHYSICAL_BOARD_NOTE;
  readonly boundaryStatement: typeof TETRA_FABRIC_BOUNDARY_STATEMENT;
  readonly workloadId: string;
  readonly regime: FabricWorkloadSpec["regime"];
  readonly engine: Scp4dEngineKind;
  readonly chipCount: ChipCount;
  readonly topology: TetrahedralTopology;
  readonly partitionPlanSha256: string;
  readonly chipReports: readonly ChipShardExecutionReport[];
  readonly privateStateSnapshots: readonly ChipPrivateStateSnapshot[];
  readonly aggregatedOutput: AggregatedFabricOutput;
  readonly interconnect: InterconnectMetrics;
  readonly performance: ComputePerformanceMetrics;
  readonly verification: CrossChipVerificationResult;
  readonly recovery: FailureRecoveryAudit;
  readonly executionSha256: string;
  readonly rejectionReason: string | null;
}

export interface TetrahedralExecutionRequest {
  readonly workload: FabricWorkloadSpec;
  readonly engine: Scp4dEngineKind;
  readonly chipCount: ChipCount;
  readonly faultInjection?: ChipFaultInjection;
  readonly singleChipReference?: {
    readonly decisions: readonly Scp4dDecisionOutput[];
    readonly decisionsSha256: string;
    readonly criticalPathCycles: number;
    readonly totalComputeCostCycles: number;
  };
}

function compareDecisionsExact(
  actual: readonly Scp4dDecisionOutput[],
  expected: readonly Scp4dDecisionOutput[]
): string | null {
  if (actual.length !== expected.length) {
    return `decision_count_mismatch:actual=${actual.length},expected=${expected.length}`;
  }
  for (let i = 0; i < actual.length; i += 1) {
    const a = actual[i];
    const b = expected[i];
    if (a.frameIndex !== b.frameIndex || a.elem !== b.elem || a.decision !== b.decision) {
      return `decision_mismatch_at_${i}:actual=(${a.frameIndex},${a.elem},${a.decision}),expected=(${b.frameIndex},${b.elem},${b.decision})`;
    }
  }
  return null;
}

function canonicalOracleDecisions(workload: FabricWorkloadSpec, engine: Scp4dEngineKind): {
  readonly ok: boolean;
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly digest: string;
} {
  const oracleProgram = toIndependentOracleProgram(workload);
  const oracleRes = evaluateScp4dOracle(engine, oracleProgram);
  if (!oracleRes.ok || oracleRes.err) {
    return { ok: false, decisions: [], digest: oracleRes.digest };
  }
  const flat: Scp4dDecisionOutput[] = [];
  for (let f = 0; f < oracleRes.canonicalEmissionsByFrame.length; f += 1) {
    const frameList = oracleRes.canonicalEmissionsByFrame[f];
    for (const em of frameList) {
      flat.push({ frameIndex: f, elem: em.elem, decision: em.decision });
    }
  }
  flat.sort((a, b) =>
    a.frameIndex !== b.frameIndex ? a.frameIndex - b.frameIndex : a.elem - b.elem
  );
  return { ok: true, decisions: flat, digest: oracleRes.digest };
}

function computeSingleChipReference(
  workload: FabricWorkloadSpec,
  engine: Scp4dEngineKind
): {
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly decisionsSha256: string;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
} {
  const topo1 = getTetrahedralTopology(1);
  const plan1 = partitionWorkloadForTopology(workload, engine, topo1);
  const node0 = new VirtualChipNode(plan1.shardRanges[0]);
  const report0 = node0.executeShard(plan1.shardPrograms[0]);
  const agg = aggregateChipDecisions([report0], plan1.frameCount);
  return {
    decisions: agg.decisions,
    decisionsSha256: agg.aggregatedDecisionsSha256,
    criticalPathCycles: report0.cycles,
    totalComputeCostCycles: report0.cycles,
  };
}

function computeInterconnectMetrics(
  plan: WorkloadPartitionPlan,
  topology: TetrahedralTopology,
  aggregatedEmissions: number,
  recoveryOverheadCycles: number
): InterconnectMetrics {
  const cm = topology.costModel;
  if (topology.chipCount === 1) {
    return deepFreeze({
      dispatchMessages: 0,
      haloMessages: 0,
      totalHaloHops: 0,
      barrierMessages: 0,
      dispatchCycles: 0,
      haloCycles: 0,
      barrierCycles: 0,
      recoveryOverheadCycles,
      totalInterconnectCycles: recoveryOverheadCycles,
      totalInterconnectBytes: 0,
      communicationOverheadRatio: 0,
    });
  }

  const dispatchMessages = plan.dispatchBeatCount;
  const haloMessages = plan.haloMessages.length;
  let totalHaloHops = 0;
  for (const h of plan.haloMessages) {
    totalHaloHops += h.hops;
  }
  const barrierMessages = plan.frameCount * topology.chipCount;

  // Dispatch overhead: frame setup + parallelized beat routing (divided across links, minimum 1)
  const dispatchCycles =
    plan.frameCount * cm.dispatchBaseCyclesPerFrame +
    Math.ceil((dispatchMessages * cm.dispatchCyclesPerBeat) / topology.chipCount);

  // Relational halo overhead: proportional to cross-chip halo messages and actual hop distances
  const haloCycles =
    haloMessages * cm.haloBaseCyclesPerMessage + totalHaloHops * cm.haloCyclesPerHop;

  // Deterministic per-frame barrier aggregation overhead
  const barrierCycles =
    plan.frameCount * (cm.barrierBaseCyclesPerFrame + topology.chipCount * cm.barrierCyclesPerChip);

  const totalInterconnectCycles =
    dispatchCycles + haloCycles + barrierCycles + recoveryOverheadCycles;

  const totalInterconnectBytes =
    dispatchMessages * cm.bytesPerDispatchBeat +
    haloMessages * cm.bytesPerHaloMessage +
    aggregatedEmissions * cm.bytesPerAggregationDecision +
    barrierMessages * cm.bytesPerBarrierControl;

  return deepFreeze({
    dispatchMessages,
    haloMessages,
    totalHaloHops,
    barrierMessages,
    dispatchCycles,
    haloCycles,
    barrierCycles,
    recoveryOverheadCycles,
    totalInterconnectCycles,
    totalInterconnectBytes,
    communicationOverheadRatio: 0,
  });
}

export function executeTetrahedralFabric(
  request: TetrahedralExecutionRequest
): TetrahedralExecutionResult {
  const tStart = performance.now();

  if (!request || !request.workload || !isSupportedChipCount(request.chipCount)) {
    const fallbackTopo = getTetrahedralTopology(1);
    const emptyAgg: AggregatedFabricOutput = {
      decisions: [],
      frameCount: 0,
      totalEmissions: 0,
      aggregatedDecisionsSha256: hashOf([]),
    };
    const core = {
      ok: false,
      contractVersion: TETRA_FABRIC_CONTRACT_VERSION,
      componentStatus: TETRA_FABRIC_COMPONENT_STATUS,
      physicalSiliconStatus: TETRA_FABRIC_PHYSICAL_STATUS,
      physicalBoardNote: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
      boundaryStatement: TETRA_FABRIC_BOUNDARY_STATEMENT,
      workloadId: request?.workload?.id ?? "invalid",
      regime: request?.workload?.regime ?? "sparse",
      engine: request?.engine ?? "FSD",
      chipCount: 1 as ChipCount,
      topology: fallbackTopo,
      partitionPlanSha256: hashOf("invalid"),
      chipReports: [],
      privateStateSnapshots: [],
      aggregatedOutput: emptyAgg,
      interconnect: {
        dispatchMessages: 0,
        haloMessages: 0,
        totalHaloHops: 0,
        barrierMessages: 0,
        dispatchCycles: 0,
        haloCycles: 0,
        barrierCycles: 0,
        recoveryOverheadCycles: 0,
        totalInterconnectCycles: 0,
        totalInterconnectBytes: 0,
        communicationOverheadRatio: 0,
      },
      performance: {
        maxChipCycles: 0,
        sumChipCycles: 0,
        totalEvals: 0,
        criticalPathCycles: 0,
        totalComputeCostCycles: 0,
        effectiveThroughputFramesPerKCycle: 0,
        verifiedOutcomesPerKCostCycle: 0,
        totalPrivateMemoryBytes: 0,
        measuredCpuMs: Math.max(0, performance.now() - tStart),
        speedupVsSingleChipCriticalPath: 0,
        totalCostRatioVsSingleChip: 0,
      },
      verification: {
        verified: false,
        exactMatchSingleChip: false,
        exactMatchSemanticOracle: false,
        singleChipReferenceSha256: "",
        semanticOracleDigest: "",
        aggregatedDecisionsSha256: emptyAgg.aggregatedDecisionsSha256,
        firstMismatchReason: "invalid_execution_request",
      },
      recovery: {
        faultInjected: false,
        faultDetected: false,
        faultedChipIds: [],
        faultModes: [],
        quarantinedChipIds: [],
        recoveryAssignments: [],
        healthyChipsUncontaminated: true,
        recoveredBitExact: false,
        preRecoveryHealthyHashes: [],
        postRecoveryHealthyHashes: [],
      },
      rejectionReason: "invalid_execution_request",
    };
    return deepFreeze({ ...core, executionSha256: hashOf(core) });
  }

  const { workload, engine, chipCount, faultInjection } = request;
  const topology = getTetrahedralTopology(chipCount);
  const plan = partitionWorkloadForTopology(workload, engine, topology);

  // Obtain single-chip reference & independent semantic oracle for cross-chip verification
  const ref = request.singleChipReference ?? computeSingleChipReference(workload, engine);
  const oracle = canonicalOracleDecisions(workload, engine);

  // Instantiate strictly isolated VirtualChipNode instances
  const nodes: VirtualChipNode[] = plan.shardRanges.map((range) => new VirtualChipNode(range));
  const reports: ChipShardExecutionReport[] = nodes.map((node, idx) =>
    node.executeShard(plan.shardPrograms[idx], faultInjection)
  );

  // Detect explicit faults (crash / drop_shard) OR silent corruption (corrupt_decision_bit)
  const faultedChipIds: number[] = [];
  const faultModes: ChipFaultMode[] = [];

  for (const r of reports) {
    if (!r.ok || r.faulted) {
      faultedChipIds.push(r.chipId);
      faultModes.push(r.faultMode);
    }
  }

  // Cross-check initial aggregation to catch silent corruption faults (e.g., corrupt_decision_bit)
  const initialAgg = aggregateChipDecisions(reports, plan.frameCount);
  const initialMismatch = compareDecisionsExact(initialAgg.decisions, ref.decisions);
  if (faultedChipIds.length === 0 && initialMismatch !== null) {
    // Deterministic per-shard isolation audit: pinpoint corrupted chip(s) using isolated standby check
    for (let idx = 0; idx < chipCount; idx += 1) {
      const auditNode = new VirtualChipNode(plan.shardRanges[idx]);
      const auditReport = auditNode.executeShard(plan.shardPrograms[idx]);
      if (compareDecisionsExact(reports[idx].decisions, auditReport.decisions) !== null) {
        faultedChipIds.push(idx);
        faultModes.push(reports[idx].faultMode !== "none" ? reports[idx].faultMode : "corrupt_decision_bit");
      }
    }
  }

  const faultInjected = Boolean(faultInjection && faultInjection.mode !== "none");
  const faultDetected = faultedChipIds.length > 0;
  const quarantinedChipIds: number[] = [];
  const recoveryAssignments: {
    readonly failedChipId: number;
    readonly reassignedToChipId: number;
    readonly recoveryCycles: number;
  }[] = [];

  const preRecoveryHealthyHashes: { readonly chipId: number; readonly sha256: string }[] = [];
  const postRecoveryHealthyHashes: { readonly chipId: number; readonly sha256: string }[] = [];
  let recoveryOverheadCycles = 0;

  if (faultDetected) {
    // 1. Snapshot all healthy chips' private state BEFORE recovery
    for (const node of nodes) {
      if (!faultedChipIds.includes(node.chipId)) {
        preRecoveryHealthyHashes.push({
          chipId: node.chipId,
          sha256: node.snapshotPrivateState().privateStateSha256,
        });
      }
    }

    // 2. Quarantine every faulted chip and deterministically reassign its shard
    for (const failedId of faultedChipIds) {
      nodes[failedId].quarantine();
      quarantinedChipIds.push(failedId);

      // Deterministic healthy target chip selection (ring-next healthy chip, or standby 0 for k=1)
      let targetChipId = 0;
      if (chipCount > 1) {
        for (let step = 1; step < chipCount; step += 1) {
          const candidate = (failedId + step) % chipCount;
          if (!faultedChipIds.includes(candidate)) {
            targetChipId = candidate;
            break;
          }
        }
      }

      // Execute reassigned shard in an isolated recovery execution context on targetChipId
      // so targetChipId's primary shard private state remains 100% untouched.
      const recoveryContextNode = new VirtualChipNode(plan.shardRanges[failedId]);
      const recoveredReport = recoveryContextNode.executeShard(plan.shardPrograms[failedId]);
      reports[failedId] = recoveredReport;

      const hops = chipCount > 1 ? topology.hopDistanceMatrix[failedId][targetChipId] : 0;
      const recCycles =
        topology.costModel.recoveryReassignCycles +
        hops * topology.costModel.haloCyclesPerHop +
        recoveredReport.cycles;
      recoveryOverheadCycles += recCycles;
      recoveryAssignments.push({
        failedChipId: failedId,
        reassignedToChipId: targetChipId,
        recoveryCycles: recCycles,
      });
    }

    // 3. Re-snapshot healthy chips' private state AFTER recovery to prove zero state contamination
    for (const node of nodes) {
      if (!faultedChipIds.includes(node.chipId)) {
        postRecoveryHealthyHashes.push({
          chipId: node.chipId,
          sha256: node.snapshotPrivateState().privateStateSha256,
        });
      }
    }
  }

  const healthyChipsUncontaminated =
    preRecoveryHealthyHashes.length === postRecoveryHealthyHashes.length &&
    preRecoveryHealthyHashes.every(
      (pre, i) =>
        pre.chipId === postRecoveryHealthyHashes[i].chipId &&
        pre.sha256 === postRecoveryHealthyHashes[i].sha256
    );

  // Final canonical aggregation & cross-chip verification
  const aggregatedOutput = aggregateChipDecisions(reports, plan.frameCount);
  const singleChipMismatch = compareDecisionsExact(aggregatedOutput.decisions, ref.decisions);
  const oracleMismatch = oracle.ok
    ? compareDecisionsExact(aggregatedOutput.decisions, oracle.decisions)
    : "independent_oracle_rejected";

  const exactMatchSingleChip = singleChipMismatch === null;
  const exactMatchSemanticOracle = oracleMismatch === null;
  const verified = exactMatchSingleChip && exactMatchSemanticOracle && healthyChipsUncontaminated;
  const firstMismatchReason = singleChipMismatch ?? oracleMismatch ?? (healthyChipsUncontaminated ? null : "healthy_chip_state_contaminated");

  const baseInterconnect = computeInterconnectMetrics(
    plan,
    topology,
    aggregatedOutput.totalEmissions,
    recoveryOverheadCycles
  );

  let maxChipCycles = 0;
  let sumChipCycles = 0;
  let totalEvals = 0;
  let totalPrivateMemoryBytes = 0;
  for (const r of reports) {
    if (r.cycles > maxChipCycles) maxChipCycles = r.cycles;
    sumChipCycles += r.cycles;
    totalEvals += r.evals;
    totalPrivateMemoryBytes += r.privateMemoryBytes;
  }

  const criticalPathCycles = maxChipCycles + baseInterconnect.totalInterconnectCycles;
  const totalComputeCostCycles = sumChipCycles + baseInterconnect.totalInterconnectCycles;
  const communicationOverheadRatio =
    criticalPathCycles > 0 ? baseInterconnect.totalInterconnectCycles / criticalPathCycles : 0;

  const interconnect: InterconnectMetrics = {
    ...baseInterconnect,
    communicationOverheadRatio: Number(communicationOverheadRatio.toFixed(6)),
  };

  const verifiedFrames = verified ? plan.frameCount : 0;
  const effectiveThroughputFramesPerKCycle =
    criticalPathCycles > 0 ? Number(((verifiedFrames * 1000) / criticalPathCycles).toFixed(4)) : 0;
  const verifiedOutcomesPerKCostCycle =
    totalComputeCostCycles > 0
      ? Number(((verifiedFrames * 1000) / totalComputeCostCycles).toFixed(4))
      : 0;

  const speedupVsSingleChipCriticalPath =
    criticalPathCycles > 0
      ? Number((ref.criticalPathCycles / criticalPathCycles).toFixed(4))
      : 0;
  const totalCostRatioVsSingleChip =
    ref.totalComputeCostCycles > 0
      ? Number((totalComputeCostCycles / ref.totalComputeCostCycles).toFixed(4))
      : 0;

  const measuredCpuMs = Number(Math.max(0, performance.now() - tStart).toFixed(4));
  const privateStateSnapshots = nodes.map((n) => n.snapshotPrivateState());

  const core = {
    ok: verified,
    contractVersion: TETRA_FABRIC_CONTRACT_VERSION,
    componentStatus: TETRA_FABRIC_COMPONENT_STATUS,
    physicalSiliconStatus: TETRA_FABRIC_PHYSICAL_STATUS,
    physicalBoardNote: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
    boundaryStatement: TETRA_FABRIC_BOUNDARY_STATEMENT,
    workloadId: workload.id,
    regime: workload.regime,
    engine,
    chipCount,
    topology,
    partitionPlanSha256: plan.planSha256,
    chipReports: reports,
    privateStateSnapshots,
    aggregatedOutput,
    interconnect,
    performance: {
      maxChipCycles,
      sumChipCycles,
      totalEvals,
      criticalPathCycles,
      totalComputeCostCycles,
      effectiveThroughputFramesPerKCycle,
      verifiedOutcomesPerKCostCycle,
      totalPrivateMemoryBytes,
      measuredCpuMs,
      speedupVsSingleChipCriticalPath,
      totalCostRatioVsSingleChip,
    },
    verification: {
      verified,
      exactMatchSingleChip,
      exactMatchSemanticOracle,
      singleChipReferenceSha256: ref.decisionsSha256,
      semanticOracleDigest: oracle.digest,
      aggregatedDecisionsSha256: aggregatedOutput.aggregatedDecisionsSha256,
      firstMismatchReason,
    },
    recovery: {
      faultInjected,
      faultDetected,
      faultedChipIds,
      faultModes,
      quarantinedChipIds,
      recoveryAssignments,
      healthyChipsUncontaminated,
      recoveredBitExact: faultDetected ? verified : false,
      preRecoveryHealthyHashes,
      postRecoveryHealthyHashes,
    },
    rejectionReason: verified ? null : firstMismatchReason,
  };

  const deterministicCore = {
    ...core,
    chipReports: core.chipReports.map((r) => ({ ...r, cpuMs: 0 })),
    performance: {
      ...core.performance,
      measuredCpuMs: 0,
    },
  };
  return deepFreeze({
    ...core,
    executionSha256: hashOf(deterministicCore),
  });
}
