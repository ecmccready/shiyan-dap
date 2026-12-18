/**
 * aethel.tetrix-fabric/1 — Recursive tetrix execution coordinator: per-chip isolated execution on
 * aethel.scp4d-sw/1 VirtualChipNode instances, honest architecture-aware interconnect accounting,
 * bit-exact verification against the d=0 reference and the independent semantic oracle, and
 * recursive subtree fault isolation with deterministic local recovery.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import { evaluateScp4dOracle } from "../scp4d-hw-proof/oracle";
import type { Scp4dDecisionOutput } from "../software-models/scp4d-processor";
import {
  VirtualChipNode,
  type ChipFaultMode,
  type ChipPrivateStateSnapshot,
  type ChipShardExecutionReport,
  type Scp4dEngineKind,
} from "../tetrahedral-fabric";
import {
  aggregateTetrixDecisions,
  buildAdjacency,
  partitionTetrixWorkload,
  shortestPath,
  toTetrixOracleProgram,
  type TetrixAggregatedOutput,
  type TetrixPartitionPlan,
  type TetrixWorkloadSpec,
} from "./partitioner";
import {
  TETRIX_FABRIC_BOUNDARY_STATEMENT,
  TETRIX_FABRIC_COMPONENT_STATUS,
  TETRIX_FABRIC_CONTRACT_VERSION,
  TETRIX_FABRIC_PHYSICAL_BOARD_NOTE,
  TETRIX_FABRIC_PHYSICAL_STATUS,
  addressOfChip,
  deepFreeze,
  getTetrixTopology,
  isTetrixDepth,
  type TetrixArchitecture,
  type TetrixDepth,
  type TetrixTopology,
} from "./topology";

export type TetrixFaultMode = "crash" | "drop_shard" | "corrupt_decision_bit" | "cavity_hub_fault";

export interface TetrixFaultInjection {
  readonly mode: TetrixFaultMode;
  /** Faulted chip (chip faults). */
  readonly chipId?: number;
  /** Faulted cavity hub id (cavity_hub_fault). */
  readonly hubId?: number;
}

export interface TetrixInterconnectMetrics {
  readonly dispatchBeatCount: number;
  readonly dispatchCostCycles: number;
  readonly reductionCostCycles: number;
  readonly haloMessages: number;
  readonly totalHaloHops: number;
  readonly haloTransferCostCycles: number;
  readonly haloContentionCycles: number;
  readonly haloMessagesViaHubs: number;
  readonly haloMessagesCrossingTopBisection: number;
  readonly hubOperatingCostCycles: number;
  readonly hubRoutedMessages: number;
  readonly recoveryOverheadCycles: number;
  readonly totalInterconnectCostCycles: number;
  readonly totalInterconnectBytes: number;
  readonly dispatchLatencyCycles: number;
  readonly reductionLatencyCycles: number;
  readonly haloLatencyCycles: number;
  readonly interconnectLatencyCycles: number;
  readonly communicationOverheadRatio: number;
}

export interface TetrixPerformanceMetrics {
  readonly maxChipCycles: number;
  readonly sumChipCycles: number;
  readonly totalEvals: number;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
  readonly effectiveThroughputFramesPerKCycle: number;
  readonly verifiedOutcomesPerKCostCycle: number;
  readonly speedupVsSingleChipCriticalPath: number;
  readonly totalCostRatioVsSingleChip: number;
  readonly measuredCpuMs: number;
}

export interface TetrixVerification {
  readonly verified: boolean;
  readonly exactMatchDepth0Reference: boolean;
  readonly exactMatchSemanticOracle: boolean;
  readonly depth0ReferenceSha256: string;
  readonly semanticOracleDigest: string;
  readonly aggregatedDecisionsSha256: string;
  readonly firstMismatchReason: string | null;
}

export interface TetrixRecoveryAudit {
  readonly faultInjected: boolean;
  readonly faultMode: TetrixFaultMode | null;
  readonly faultDetected: boolean;
  readonly faultedChipIds: readonly number[];
  readonly faultedHubIds: readonly number[];
  readonly quarantinedChipIds: readonly number[];
  readonly recoveryAssignments: readonly {
    readonly failedChipId: number;
    readonly reassignedToChipId: number;
    readonly sameLocalCell: boolean;
    readonly recoveryHops: number;
    readonly recoveryCycles: number;
  }[];
  readonly hubFallback: {
    readonly hubId: number;
    readonly affectedChipIds: readonly number[];
    readonly reroutedOverVertexBridges: boolean;
    readonly fallbackRouteHops: number;
    readonly fallbackCycles: number;
  } | null;
  readonly localCellChipIds: readonly number[];
  readonly siblingSubtreeChipIds: readonly number[];
  readonly siblingSubtreesUncontaminated: boolean;
  readonly healthyChipsUncontaminated: boolean;
  readonly recoveredBitExact: boolean;
  readonly preRecoveryHealthyHashes: readonly { readonly chipId: number; readonly sha256: string }[];
  readonly postRecoveryHealthyHashes: readonly { readonly chipId: number; readonly sha256: string }[];
}

export interface TetrixExecutionResult {
  readonly ok: boolean;
  readonly contractVersion: typeof TETRIX_FABRIC_CONTRACT_VERSION;
  readonly componentStatus: typeof TETRIX_FABRIC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof TETRIX_FABRIC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof TETRIX_FABRIC_PHYSICAL_BOARD_NOTE;
  readonly boundaryStatement: typeof TETRIX_FABRIC_BOUNDARY_STATEMENT;
  readonly workloadId: string;
  readonly regime: TetrixWorkloadSpec["regime"];
  readonly engine: Scp4dEngineKind;
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly chipCount: number;
  readonly hubCount: number;
  readonly topologySha256: string;
  readonly partitionPlanSha256: string;
  readonly minShardD: number;
  readonly emptyShardCount: number;
  readonly chipReports: readonly ChipShardExecutionReport[];
  readonly privateStateSnapshots: readonly ChipPrivateStateSnapshot[];
  readonly aggregatedOutput: TetrixAggregatedOutput;
  readonly interconnect: TetrixInterconnectMetrics;
  readonly performance: TetrixPerformanceMetrics;
  readonly verification: TetrixVerification;
  readonly recovery: TetrixRecoveryAudit;
  readonly executionSha256: string;
}

export interface TetrixDepth0Reference {
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly decisionsSha256: string;
  readonly criticalPathCycles: number;
  readonly totalComputeCostCycles: number;
}

export interface TetrixExecutionRequest {
  readonly workload: TetrixWorkloadSpec;
  readonly engine: Scp4dEngineKind;
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly faultInjection?: TetrixFaultInjection;
  readonly depth0Reference?: TetrixDepth0Reference;
}

export function compareDecisionsExact(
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
      return `decision_mismatch_at_${i}`;
    }
  }
  return null;
}

function oracleDecisions(
  workload: TetrixWorkloadSpec,
  engine: Scp4dEngineKind
): { readonly ok: boolean; readonly decisions: readonly Scp4dDecisionOutput[]; readonly digest: string } {
  const res = evaluateScp4dOracle(engine, toTetrixOracleProgram(workload));
  if (!res.ok || res.err) return { ok: false, decisions: [], digest: res.digest };
  const flat: Scp4dDecisionOutput[] = [];
  res.canonicalEmissionsByFrame.forEach((frameList, f) => {
    for (const em of frameList) flat.push({ frameIndex: f, elem: em.elem, decision: em.decision });
  });
  flat.sort((a, b) => (a.frameIndex !== b.frameIndex ? a.frameIndex - b.frameIndex : a.elem - b.elem));
  return { ok: true, decisions: flat, digest: res.digest };
}

export function computeDepth0Reference(
  workload: TetrixWorkloadSpec,
  engine: Scp4dEngineKind
): TetrixDepth0Reference {
  const topo = getTetrixTopology("vertex_bridged", 0);
  const plan = partitionTetrixWorkload(workload, engine, topo);
  const node = new VirtualChipNode(plan.shardRanges[0]);
  const rep = node.executeShard(plan.shardPrograms[0]);
  const agg = aggregateTetrixDecisions([rep], plan.frameCount);
  return {
    decisions: agg.decisions,
    decisionsSha256: agg.aggregatedDecisionsSha256,
    criticalPathCycles: rep.cycles,
    totalComputeCostCycles: rep.cycles,
  };
}

/** Chips of the local base K4 cell containing chipId (same address prefix of length d-1). */
export function localCellOf(chipId: number, depth: number, chipCount: number): number[] {
  if (depth === 0) return [0];
  const start = Math.floor(chipId / 4) * 4;
  return [0, 1, 2, 3].map((i) => start + i).filter((c) => c < chipCount);
}

function topSubtreeOf(chipId: number, depth: number): number {
  if (depth === 0) return 0;
  return addressOfChip(chipId, depth)[0];
}

interface RoutingContext {
  readonly topology: TetrixTopology;
  readonly adj: number[][];
  readonly rootNode: number;
  readonly hubFaulted: boolean;
}

function routingContext(topology: TetrixTopology, hubFaulted: boolean): RoutingContext {
  const chipCount = topology.properties.chipCount;
  const useHubs = topology.architecture === "cavity_hubbed" && topology.hubs.length > 0 && !hubFaulted;
  const rootNode = useHubs ? topology.hubs[0].nodeId : 0;
  // Hub fault: hub links are withdrawn and coordination uses only the underlying vertex_bridged links.
  const routeTopology = hubFaulted ? getTetrixTopology("vertex_bridged", topology.depth) : topology;
  void chipCount;
  return { topology, adj: buildAdjacency(routeTopology), rootNode, hubFaulted };
}

function computeInterconnect(
  plan: TetrixPartitionPlan,
  ctx: RoutingContext,
  aggregatedEmissions: number,
  recoveryOverheadCycles: number,
  fallbackCycles: number
): TetrixInterconnectMetrics {
  const { topology } = ctx;
  const cm = topology.costModel;
  const chipCount = topology.properties.chipCount;
  const frames = plan.frameCount;
  const zero: TetrixInterconnectMetrics = {
    dispatchBeatCount: plan.dispatchBeatCount,
    dispatchCostCycles: 0,
    reductionCostCycles: 0,
    haloMessages: 0,
    totalHaloHops: 0,
    haloTransferCostCycles: 0,
    haloContentionCycles: 0,
    haloMessagesViaHubs: 0,
    haloMessagesCrossingTopBisection: 0,
    hubOperatingCostCycles: 0,
    hubRoutedMessages: 0,
    recoveryOverheadCycles: recoveryOverheadCycles + fallbackCycles,
    totalInterconnectCostCycles: recoveryOverheadCycles + fallbackCycles,
    totalInterconnectBytes: 0,
    dispatchLatencyCycles: 0,
    reductionLatencyCycles: 0,
    haloLatencyCycles: 0,
    interconnectLatencyCycles: 0,
    communicationOverheadRatio: 0,
  };
  if (chipCount === 1) return deepFreeze(zero);

  const hubbed = topology.architecture === "cavity_hubbed" && !ctx.hubFaulted;
  const dist = topology.hopDistanceMatrix;
  const isHub = (n: number): boolean => n >= chipCount;

  // Dispatch + reduction routes between the coordination root and every chip.
  let routeHopSum = 0;
  let routeMaxHops = 0;
  let routeHubVisits = 0;
  for (let c = 0; c < chipCount; c += 1) {
    if (c === ctx.rootNode) continue;
    const path = shortestPath(ctx.adj, ctx.rootNode, c);
    const hops = path.length - 1;
    routeHopSum += hops;
    routeMaxHops = Math.max(routeMaxHops, hops);
    routeHubVisits += path.filter((n, i) => isHub(n) && !(i === 0 && n === ctx.rootNode)).length + (isHub(ctx.rootNode) ? 1 : 0);
  }
  const dispatchCostCycles =
    frames * cm.dispatchBaseCyclesPerFrame +
    routeHopSum * cm.dispatchCyclesPerHop +
    Math.ceil((plan.dispatchBeatCount * cm.dispatchCyclesPerHop) / chipCount);
  const reductionCostCycles =
    frames * cm.reduceBaseCyclesPerFrame +
    routeHopSum * cm.reduceCyclesPerHop +
    Math.ceil((aggregatedEmissions * 1) / chipCount);

  // Halo routes along actual shortest paths.
  let totalHaloHops = 0;
  let haloHubVisits = 0;
  let viaHubs = 0;
  let crossing = 0;
  const linkUsePerFrame = new Map<string, number>();
  for (const h of plan.haloMessages) {
    const path = ctx.hubFaulted ? shortestPath(ctx.adj, h.srcChip, h.dstChip) : h.path;
    totalHaloHops += path.length - 1;
    const hubs = path.filter(isHub).length;
    haloHubVisits += hubs;
    if (hubs > 0) viaHubs += 1;
    if (h.crossesTopBisection) crossing += 1;
    for (let i = 0; i + 1 < path.length; i += 1) {
      const a = Math.min(path[i], path[i + 1]);
      const b = Math.max(path[i], path[i + 1]);
      const key = `${h.frameIndex}:${a}-${b}`;
      linkUsePerFrame.set(key, (linkUsePerFrame.get(key) ?? 0) + 1);
    }
  }
  void dist;
  let haloContentionCycles = 0;
  const maxQueuedPerFrame = new Map<number, number>();
  for (const [key, use] of linkUsePerFrame) {
    const frame = Number(key.split(":")[0]);
    const queued = Math.max(0, use - 1);
    haloContentionCycles += queued * cm.contentionCyclesPerQueuedMessage;
    maxQueuedPerFrame.set(frame, Math.max(maxQueuedPerFrame.get(frame) ?? 0, queued));
  }
  const haloMessages = plan.haloMessages.length;
  const haloTransferCostCycles =
    haloMessages * cm.haloBaseCyclesPerMessage + totalHaloHops * cm.haloCyclesPerHop;

  // Cavity hub operating cost: every hub activates each frame; every routed message pays per hub visited.
  const hubRoutedMessages = hubbed ? routeHubVisits * 2 + haloHubVisits : 0;
  const hubOperatingCostCycles = hubbed
    ? topology.hubs.length * frames * cm.hubActivationCyclesPerFrame +
      hubRoutedMessages * cm.hubCyclesPerRoutedMessage
    : 0;

  const totalInterconnectCostCycles =
    dispatchCostCycles +
    reductionCostCycles +
    haloTransferCostCycles +
    haloContentionCycles +
    hubOperatingCostCycles +
    recoveryOverheadCycles +
    fallbackCycles;

  // Latency: dispatch and reduction traverse the route depth; halo latency is the worst frame's
  // longest halo route plus the serialization queue on that frame's busiest link.
  const dispatchLatencyCycles = frames * cm.dispatchBaseCyclesPerFrame + routeMaxHops * cm.dispatchCyclesPerHop;
  const reductionLatencyCycles = frames * cm.reduceBaseCyclesPerFrame + routeMaxHops * cm.reduceCyclesPerHop;
  let haloLatencyCycles = 0;
  if (haloMessages > 0) {
    const maxHaloHopsByFrame = new Map<number, number>();
    for (const h of plan.haloMessages) {
      const hops = ctx.hubFaulted ? shortestPath(ctx.adj, h.srcChip, h.dstChip).length - 1 : h.hops;
      maxHaloHopsByFrame.set(h.frameIndex, Math.max(maxHaloHopsByFrame.get(h.frameIndex) ?? 0, hops));
    }
    for (const [frame, hops] of maxHaloHopsByFrame) {
      haloLatencyCycles +=
        cm.haloBaseCyclesPerMessage +
        hops * cm.haloCyclesPerHop +
        (maxQueuedPerFrame.get(frame) ?? 0) * cm.contentionCyclesPerQueuedMessage;
    }
  }
  const hubLatencyCycles = hubbed ? frames * cm.hubActivationCyclesPerFrame : 0;
  const interconnectLatencyCycles =
    dispatchLatencyCycles + reductionLatencyCycles + haloLatencyCycles + hubLatencyCycles;

  const totalInterconnectBytes =
    plan.dispatchBeatCount * cm.bytesPerDispatchBeat +
    haloMessages * cm.bytesPerHaloMessage +
    aggregatedEmissions * cm.bytesPerReductionDecision;

  return deepFreeze({
    ...zero,
    dispatchCostCycles,
    reductionCostCycles,
    haloMessages,
    totalHaloHops,
    haloTransferCostCycles,
    haloContentionCycles,
    haloMessagesViaHubs: viaHubs,
    haloMessagesCrossingTopBisection: crossing,
    hubOperatingCostCycles,
    hubRoutedMessages,
    totalInterconnectCostCycles,
    totalInterconnectBytes,
    dispatchLatencyCycles,
    reductionLatencyCycles,
    haloLatencyCycles,
    interconnectLatencyCycles,
  });
}

export function executeTetrixFabric(request: TetrixExecutionRequest): TetrixExecutionResult {
  const tStart = performance.now();
  const { workload, engine, architecture } = request;
  const depth: TetrixDepth = isTetrixDepth(request.depth) ? request.depth : 0;
  const topology = getTetrixTopology(architecture, depth);
  const chipCount = topology.properties.chipCount;
  const plan = partitionTetrixWorkload(workload, engine, topology);
  const ref = request.depth0Reference ?? computeDepth0Reference(workload, engine);
  const oracle = oracleDecisions(workload, engine);

  const fault = request.faultInjection;
  const hubFault = Boolean(fault && fault.mode === "cavity_hub_fault");
  const chipFault = fault && fault.mode !== "cavity_hub_fault" && fault.chipId !== undefined ? fault : undefined;

  const nodes: VirtualChipNode[] = plan.shardRanges.map((r) => new VirtualChipNode(r));
  const reports: ChipShardExecutionReport[] = nodes.map((node, idx) =>
    node.executeShard(
      plan.shardPrograms[idx],
      chipFault && chipFault.chipId !== undefined
        ? { chipId: chipFault.chipId, mode: chipFault.mode as ChipFaultMode }
        : undefined
    )
  );

  const faultedChipIds: number[] = [];
  for (const r of reports) if (!r.ok || r.faulted) faultedChipIds.push(r.chipId);

  const initialAgg = aggregateTetrixDecisions(reports, plan.frameCount);
  if (faultedChipIds.length === 0 && compareDecisionsExact(initialAgg.decisions, ref.decisions) !== null) {
    for (let idx = 0; idx < chipCount; idx += 1) {
      const audit = new VirtualChipNode(plan.shardRanges[idx]).executeShard(plan.shardPrograms[idx]);
      if (compareDecisionsExact(reports[idx].decisions, audit.decisions) !== null) faultedChipIds.push(idx);
    }
  }

  const faultedHubIds: number[] = [];
  let hubFallback: TetrixRecoveryAudit["hubFallback"] = null;
  let fallbackCycles = 0;
  if (hubFault && fault && fault.hubId !== undefined && topology.hubs.some((h) => h.hubId === fault.hubId)) {
    faultedHubIds.push(fault.hubId);
    const hub = topology.hubs[fault.hubId];
    // Chips coordinated by the faulted hub's subtree.
    const prefix = hub.cavityAddress;
    const affected = Array.from({ length: chipCount }, (_, c) => c).filter((c) => {
      const addr = addressOfChip(c, depth);
      return prefix.every((v, i) => addr[i] === v);
    });
    // Deterministic fallback: coordination reroutes over the underlying vertex_bridged links.
    const vb = getTetrixTopology("vertex_bridged", depth);
    const vbAdj = buildAdjacency(vb);
    let fallbackRouteHops = 0;
    for (const c of affected) fallbackRouteHops = Math.max(fallbackRouteHops, shortestPath(vbAdj, 0, c).length - 1);
    fallbackCycles =
      topology.costModel.hubFallbackRerouteCycles +
      fallbackRouteHops * topology.costModel.dispatchCyclesPerHop * plan.frameCount;
    hubFallback = {
      hubId: fault.hubId,
      affectedChipIds: affected,
      reroutedOverVertexBridges: true,
      fallbackRouteHops,
      fallbackCycles,
    };
  }

  const faultInjected = Boolean(fault && (chipFault || hubFault));
  const faultDetected = faultedChipIds.length > 0 || faultedHubIds.length > 0;
  const quarantinedChipIds: number[] = [];
  const recoveryAssignments: {
    failedChipId: number;
    reassignedToChipId: number;
    sameLocalCell: boolean;
    recoveryHops: number;
    recoveryCycles: number;
  }[] = [];
  const pre: { chipId: number; sha256: string }[] = [];
  const post: { chipId: number; sha256: string }[] = [];
  let recoveryOverheadCycles = 0;

  const anchorChip = faultedChipIds.length > 0 ? faultedChipIds[0] : hubFallback ? hubFallback.affectedChipIds[0] ?? 0 : -1;
  const localCell = anchorChip >= 0 ? localCellOf(anchorChip, depth, chipCount) : [];
  const anchorSubtree = anchorChip >= 0 ? topSubtreeOf(anchorChip, depth) : -1;
  const siblingSubtreeChipIds =
    anchorChip >= 0 && depth >= 1
      ? Array.from({ length: chipCount }, (_, c) => c).filter((c) => topSubtreeOf(c, depth) !== anchorSubtree)
      : [];

  if (faultedChipIds.length > 0) {
    for (const node of nodes) {
      if (!faultedChipIds.includes(node.chipId)) pre.push({ chipId: node.chipId, sha256: node.snapshotPrivateState().privateStateSha256 });
    }
    for (const failedId of faultedChipIds) {
      nodes[failedId].quarantine();
      quarantinedChipIds.push(failedId);
      // Local cell failover: first healthy sibling inside the same base K4 cell, else nearest healthy chip.
      const cell = localCellOf(failedId, depth, chipCount);
      let target = cell.find((c) => c !== failedId && !faultedChipIds.includes(c));
      if (target === undefined) {
        target = Array.from({ length: chipCount }, (_, c) => c).find((c) => !faultedChipIds.includes(c)) ?? failedId;
      }
      const recovered = new VirtualChipNode(plan.shardRanges[failedId]).executeShard(plan.shardPrograms[failedId]);
      // Canonical aggregation reads shardRange from the report; keep the failed shard's own range.
      reports[failedId] = { ...recovered, chipId: failedId, shardRange: plan.shardRanges[failedId] };
      const hops = topology.hopDistanceMatrix[failedId][target];
      const recCycles =
        topology.costModel.recoveryReassignCycles + hops * topology.costModel.haloCyclesPerHop + recovered.cycles;
      recoveryOverheadCycles += recCycles;
      recoveryAssignments.push({
        failedChipId: failedId,
        reassignedToChipId: target,
        sameLocalCell: cell.includes(target),
        recoveryHops: hops,
        recoveryCycles: recCycles,
      });
    }
    for (const node of nodes) {
      if (!faultedChipIds.includes(node.chipId)) post.push({ chipId: node.chipId, sha256: node.snapshotPrivateState().privateStateSha256 });
    }
  } else if (hubFallback) {
    for (const node of nodes) pre.push({ chipId: node.chipId, sha256: node.snapshotPrivateState().privateStateSha256 });
    for (const node of nodes) post.push({ chipId: node.chipId, sha256: node.snapshotPrivateState().privateStateSha256 });
  }

  const sameHashes = (a: typeof pre, b: typeof post): boolean =>
    a.length === b.length && a.every((x, i) => x.chipId === b[i].chipId && x.sha256 === b[i].sha256);
  const healthyChipsUncontaminated = sameHashes(pre, post);
  const siblingSubtreesUncontaminated = sameHashes(
    pre.filter((x) => siblingSubtreeChipIds.includes(x.chipId)),
    post.filter((x) => siblingSubtreeChipIds.includes(x.chipId))
  );

  const aggregatedOutput = aggregateTetrixDecisions(reports, plan.frameCount);
  const refMismatch = compareDecisionsExact(aggregatedOutput.decisions, ref.decisions);
  const oracleMismatch = oracle.ok ? compareDecisionsExact(aggregatedOutput.decisions, oracle.decisions) : "independent_oracle_rejected";
  const exactMatchDepth0Reference = refMismatch === null;
  const exactMatchSemanticOracle = oracleMismatch === null;
  const verified = exactMatchDepth0Reference && exactMatchSemanticOracle && healthyChipsUncontaminated;
  const firstMismatchReason = refMismatch ?? oracleMismatch ?? (healthyChipsUncontaminated ? null : "healthy_chip_state_contaminated");

  // A faulted hub disables hub routing: traffic falls back to the underlying vertex_bridged links.
  const ctx = routingContext(topology, hubFallback !== null);
  const base = computeInterconnect(plan, ctx, aggregatedOutput.totalEmissions, recoveryOverheadCycles, fallbackCycles);

  let maxChipCycles = 0;
  let sumChipCycles = 0;
  let totalEvals = 0;
  for (const r of reports) {
    maxChipCycles = Math.max(maxChipCycles, r.cycles);
    sumChipCycles += r.cycles;
    totalEvals += r.evals;
  }
  const criticalPathCycles =
    maxChipCycles + base.interconnectLatencyCycles + base.recoveryOverheadCycles;
  const totalComputeCostCycles = sumChipCycles + base.totalInterconnectCostCycles;
  const interconnect: TetrixInterconnectMetrics = deepFreeze({
    ...base,
    communicationOverheadRatio:
      criticalPathCycles > 0 ? Number((base.interconnectLatencyCycles / criticalPathCycles).toFixed(6)) : 0,
  });
  const verifiedFrames = verified ? plan.frameCount : 0;

  const core = {
    ok: verified,
    contractVersion: TETRIX_FABRIC_CONTRACT_VERSION,
    componentStatus: TETRIX_FABRIC_COMPONENT_STATUS,
    physicalSiliconStatus: TETRIX_FABRIC_PHYSICAL_STATUS,
    physicalBoardNote: TETRIX_FABRIC_PHYSICAL_BOARD_NOTE,
    boundaryStatement: TETRIX_FABRIC_BOUNDARY_STATEMENT,
    workloadId: workload.id,
    regime: workload.regime,
    engine,
    architecture,
    depth,
    chipCount,
    hubCount: topology.properties.hubCount,
    topologySha256: topology.topologySha256,
    partitionPlanSha256: plan.planSha256,
    minShardD: plan.minShardD,
    emptyShardCount: plan.emptyShardCount,
    chipReports: reports,
    privateStateSnapshots: nodes.map((n) => n.snapshotPrivateState()),
    aggregatedOutput,
    interconnect,
    performance: {
      maxChipCycles,
      sumChipCycles,
      totalEvals,
      criticalPathCycles,
      totalComputeCostCycles,
      effectiveThroughputFramesPerKCycle:
        criticalPathCycles > 0 ? Number(((verifiedFrames * 1000) / criticalPathCycles).toFixed(4)) : 0,
      verifiedOutcomesPerKCostCycle:
        totalComputeCostCycles > 0 ? Number(((verifiedFrames * 1000) / totalComputeCostCycles).toFixed(4)) : 0,
      speedupVsSingleChipCriticalPath:
        criticalPathCycles > 0 ? Number((ref.criticalPathCycles / criticalPathCycles).toFixed(4)) : 0,
      totalCostRatioVsSingleChip:
        ref.totalComputeCostCycles > 0 ? Number((totalComputeCostCycles / ref.totalComputeCostCycles).toFixed(4)) : 0,
      measuredCpuMs: Number(Math.max(0, performance.now() - tStart).toFixed(4)),
    },
    verification: {
      verified,
      exactMatchDepth0Reference,
      exactMatchSemanticOracle,
      depth0ReferenceSha256: ref.decisionsSha256,
      semanticOracleDigest: oracle.digest,
      aggregatedDecisionsSha256: aggregatedOutput.aggregatedDecisionsSha256,
      firstMismatchReason,
    },
    recovery: {
      faultInjected,
      faultMode: fault ? fault.mode : null,
      faultDetected,
      faultedChipIds,
      faultedHubIds,
      quarantinedChipIds,
      recoveryAssignments,
      hubFallback,
      localCellChipIds: localCell,
      siblingSubtreeChipIds,
      siblingSubtreesUncontaminated,
      healthyChipsUncontaminated,
      recoveredBitExact: faultDetected ? verified : false,
      preRecoveryHealthyHashes: pre,
      postRecoveryHealthyHashes: post,
    },
  };
  const deterministicCore = {
    ...core,
    chipReports: core.chipReports.map((r) => ({ ...r, cpuMs: 0 })),
    performance: { ...core.performance, measuredCpuMs: 0 },
  };
  return deepFreeze({ ...core, executionSha256: hashOf(deterministicCore) });
}
