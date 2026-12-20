/**
 * Workload-to-Virtual-Chip Synthesizer & Deterministic Topology Graph Builder (M176).
 *
 * Converts any valid DeclaredFoundryWorkload into a competing population of virtual
 * chip architecture specs (flat_mesh_baseline + Shiyan multiscale tetrahedral and
 * recursive Sierpinski tetrix architectures) with strict bounded resource guards.
 */
import {
  FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
  FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  FOUNDRY_PHYSICAL_CHIP_STATUS,
  FOUNDRY_SUBSTRATE_CLASS,
  FoundryError,
  deepFreeze,
  round6,
  sealArchitectureSpec,
  type DeclaredFoundryWorkload,
  type FoundryRecursionDepth,
  type InterconnectBandwidthClass,
  type PublishedDesignAsset,
  type RedundancyDegree,
  type RoutingPolicy,
  type TopologyFamily,
  type TopologyGraphMetrics,
  type VirtualChipArchitectureSpec,
} from "./contract";

export const FOUNDRY_MAX_ALLOWED_NODES = 64 as const;
export const FOUNDRY_MAX_ALLOWED_RECURSION_DEPTH: FoundryRecursionDepth = 3;
export const FOUNDRY_MAX_ALLOWED_WORKING_SET = 8192 as const;
export const FOUNDRY_MAX_ALLOWED_CYCLE_BUDGET = 2_000_000 as const;
export const FOUNDRY_MAX_ALLOWED_MEMORY_UNITS = 1_048_576 as const;

export function validateFoundryWorkload(workload: DeclaredFoundryWorkload): void {
  if (!workload || typeof workload.workloadId !== "string" || workload.workloadId.trim().length === 0) {
    throw new FoundryError("REJECTED_WORKLOAD_INVALID", "workloadId must be a non-empty string");
  }
  if (typeof workload.title !== "string" || workload.title.trim().length === 0) {
    throw new FoundryError("REJECTED_WORKLOAD_INVALID", "title must be a non-empty string");
  }
  if (!Number.isInteger(workload.seed) || workload.seed < 0) {
    throw new FoundryError("REJECTED_WORKLOAD_INVALID", "seed must be a non-negative integer");
  }

  const sp = workload.structuralProfile;
  const checkUnitInterval = (name: string, value: number): void => {
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new FoundryError("REJECTED_WORKLOAD_INVALID", name + " must be in [0, 1]");
    }
  };
  checkUnitInterval("communicationLocality", sp.communicationLocality);
  checkUnitInterval("sparsityRatio", sp.sparsityRatio);
  checkUnitInterval("relationalCoupling", sp.relationalCoupling);

  if (!Number.isInteger(sp.workingSetElements) || sp.workingSetElements < 16) {
    throw new FoundryError("REJECTED_WORKLOAD_INVALID", "workingSetElements must be an integer >= 16");
  }
  if (sp.workingSetElements > FOUNDRY_MAX_ALLOWED_WORKING_SET) {
    throw new FoundryError(
      "REJECTED_WORKLOAD_EXCEEDS_BOUNDS",
      "workingSetElements=" +
        String(sp.workingSetElements) +
        " exceeds max " +
        String(FOUNDRY_MAX_ALLOWED_WORKING_SET),
    );
  }

  const b = workload.resourceBudget;
  if (!Number.isInteger(b.maxNodes) || b.maxNodes < 4 || b.maxNodes > FOUNDRY_MAX_ALLOWED_NODES) {
    throw new FoundryError(
      "REJECTED_WORKLOAD_EXCEEDS_BOUNDS",
      "maxNodes=" + String(b.maxNodes) + " must be in [4, " + String(FOUNDRY_MAX_ALLOWED_NODES) + "]",
    );
  }
  if (
    !Number.isInteger(b.maxRecursionDepth) ||
    b.maxRecursionDepth < 0 ||
    b.maxRecursionDepth > FOUNDRY_MAX_ALLOWED_RECURSION_DEPTH
  ) {
    throw new FoundryError(
      "REJECTED_WORKLOAD_EXCEEDS_BOUNDS",
      "maxRecursionDepth=" +
        String(b.maxRecursionDepth) +
        " exceeds max " +
        String(FOUNDRY_MAX_ALLOWED_RECURSION_DEPTH),
    );
  }
  if (!Number.isInteger(b.maxCycleBudget) || b.maxCycleBudget < 1000 || b.maxCycleBudget > FOUNDRY_MAX_ALLOWED_CYCLE_BUDGET) {
    throw new FoundryError(
      "REJECTED_WORKLOAD_EXCEEDS_BOUNDS",
      "maxCycleBudget=" +
        String(b.maxCycleBudget) +
        " must be in [1000, " +
        String(FOUNDRY_MAX_ALLOWED_CYCLE_BUDGET) +
        "]",
    );
  }
  if (
    !Number.isInteger(b.maxMemoryUnits) ||
    b.maxMemoryUnits < 1024 ||
    b.maxMemoryUnits > FOUNDRY_MAX_ALLOWED_MEMORY_UNITS
  ) {
    throw new FoundryError(
      "REJECTED_WORKLOAD_EXCEEDS_BOUNDS",
      "maxMemoryUnits=" +
        String(b.maxMemoryUnits) +
        " must be in [1024, " +
        String(FOUNDRY_MAX_ALLOWED_MEMORY_UNITS) +
        "]",
    );
  }
}

export function buildCanonicalFoundryWorkloads(): readonly DeclaredFoundryWorkload[] {
  return deepFreeze([
    {
      workloadId: "compute-sparse-tensor-v1",
      title: "Sparse Multiscale Tensor Reduction",
      vertical: "compute_silicon",
      kernel: "sparse_tensor_reduction",
      structuralProfile: {
        communicationLocality: 0.78,
        sparsityRatio: 0.74,
        relationalCoupling: 0.35,
        workingSetElements: 1024,
        faultToleranceRequired: true,
      },
      seed: 17601,
      resourceBudget: {
        maxNodes: 64,
        maxRecursionDepth: 3,
        maxCycleBudget: 400_000,
        maxMemoryUnits: 262_144,
      },
    },
    {
      workloadId: "compute-relational-graph-v1",
      title: "Relational Graph Message Passing",
      vertical: "compute_silicon",
      kernel: "relational_graph_message_passing",
      structuralProfile: {
        communicationLocality: 0.42,
        sparsityRatio: 0.58,
        relationalCoupling: 0.86,
        workingSetElements: 768,
        faultToleranceRequired: true,
      },
      seed: 17602,
      resourceBudget: {
        maxNodes: 64,
        maxRecursionDepth: 3,
        maxCycleBudget: 450_000,
        maxMemoryUnits: 262_144,
      },
    },
    {
      workloadId: "robotics-sensor-fusion-v1",
      title: "Physical AI Multi-Sensor Control Fusion",
      vertical: "physical_ai_robotics",
      kernel: "sensor_fusion_control_loop",
      structuralProfile: {
        communicationLocality: 0.82,
        sparsityRatio: 0.45,
        relationalCoupling: 0.64,
        workingSetElements: 512,
        faultToleranceRequired: true,
      },
      seed: 17603,
      resourceBudget: {
        maxNodes: 32,
        maxRecursionDepth: 2,
        maxCycleBudget: 350_000,
        maxMemoryUnits: 196_608,
      },
    },
    {
      workloadId: "telematics-fleet-policy-v1",
      title: "Telematics Deterministic Fleet Policy Aggregation",
      vertical: "telematics_governance",
      kernel: "fleet_policy_state_aggregation",
      structuralProfile: {
        communicationLocality: 0.55,
        sparsityRatio: 0.62,
        relationalCoupling: 0.78,
        workingSetElements: 640,
        faultToleranceRequired: true,
      },
      seed: 17604,
      resourceBudget: {
        maxNodes: 32,
        maxRecursionDepth: 2,
        maxCycleBudget: 380_000,
        maxMemoryUnits: 196_608,
      },
    },
  ]);
}

export function buildForkedScaledWorkload(): DeclaredFoundryWorkload {
  return deepFreeze({
    workloadId: "compute-sparse-tensor-scaled-v2",
    title: "Scaled Sparse Tensor Reduction with High Relational Coupling",
    vertical: "compute_silicon",
    kernel: "sparse_tensor_reduction",
    structuralProfile: {
      communicationLocality: 0.66,
      sparsityRatio: 0.81,
      relationalCoupling: 0.68,
      workingSetElements: 1536,
      faultToleranceRequired: true,
    },
    seed: 17699,
    resourceBudget: {
      maxNodes: 64,
      maxRecursionDepth: 3,
      maxCycleBudget: 500_000,
      maxMemoryUnits: 327_680,
    },
  });
}

export function computeNodeAndHubCounts(
  topologyFamily: TopologyFamily,
  recursionDepth: FoundryRecursionDepth,
): { readonly nodeCount: number; readonly hubCount: number } {
  const pow4 = Math.pow(4, recursionDepth);
  if (topologyFamily === "flat_mesh_baseline") {
    return { nodeCount: Math.max(4, pow4), hubCount: 0 };
  }
  if (topologyFamily === "tetrahedral_cluster") {
    return { nodeCount: Math.max(4, pow4), hubCount: 0 };
  }
  if (topologyFamily === "tetrix_vertex_bridged") {
    return { nodeCount: Math.max(4, pow4), hubCount: 0 };
  }
  if (topologyFamily === "tetrix_cavity_hubbed") {
    const hubs = recursionDepth === 0 ? 0 : Math.floor((pow4 - 1) / 3);
    return { nodeCount: Math.max(4, pow4), hubCount: hubs };
  }
  // hybrid_hierarchical_tetrix uses recursive cavity hubs plus top-level cross-bridges
  const hubs = recursionDepth === 0 ? 0 : Math.floor((pow4 - 1) / 3);
  return { nodeCount: Math.max(4, pow4), hubCount: hubs };
}

export function makeArchitectureSpec(params: {
  readonly specId: string;
  readonly topologyFamily: TopologyFamily;
  readonly recursionDepth: FoundryRecursionDepth;
  readonly routingPolicy: RoutingPolicy;
  readonly cachePartitionRatio: number;
  readonly interconnectBandwidthClass: InterconnectBandwidthClass;
  readonly redundancyDegree: RedundancyDegree;
  readonly parentAssetId: string | null;
  readonly generation: number;
}): VirtualChipArchitectureSpec {
  const { nodeCount, hubCount } = computeNodeAndHubCounts(
    params.topologyFamily,
    params.recursionDepth,
  );
  return sealArchitectureSpec({
    specId: params.specId,
    topologyFamily: params.topologyFamily,
    recursionDepth: params.recursionDepth,
    nodeCount,
    hubCount,
    routingPolicy: params.routingPolicy,
    cachePartitionRatio: round6(params.cachePartitionRatio),
    interconnectBandwidthClass: params.interconnectBandwidthClass,
    redundancyDegree: params.redundancyDegree,
    parentAssetId: params.parentAssetId,
    generation: params.generation,
    substrateClass: FOUNDRY_SUBSTRATE_CLASS,
    liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
    physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
    physicalChipStatus: FOUNDRY_PHYSICAL_CHIP_STATUS,
  });
}

function addUndirectedEdge(adj: Set<number>[], u: number, v: number): void {
  if (u === v) return;
  adj[u].add(v);
  adj[v].add(u);
}

function decodeBase4(index: number, depth: number): number[] {
  const digits = new Array<number>(depth).fill(0);
  let x = index;
  for (let i = depth - 1; i >= 0; i -= 1) {
    digits[i] = x % 4;
    x = Math.floor(x / 4);
  }
  return digits;
}

function encodeBase4(digits: readonly number[]): number {
  let acc = 0;
  for (let i = 0; i < digits.length; i += 1) {
    acc = acc * 4 + digits[i];
  }
  return acc;
}

function buildTetrixBaseEdges(adj: Set<number>[], computeCount: number, depth: number): void {
  // Base K4 tetrahedra for every group of 4 compute nodes.
  for (let base = 0; base < computeCount; base += 4) {
    for (let i = 0; i < 4 && base + i < computeCount; i += 1) {
      for (let j = i + 1; j < 4 && base + j < computeCount; j += 1) {
        addUndirectedEdge(adj, base + i, base + j);
      }
    }
  }
  if (depth <= 1) return;

  // Recursive corner-vertex bridges across sibling sub-tetrahedra at each level.
  for (let level = 2; level <= depth; level += 1) {
    const prefixLen = depth - level;
    const prefixCount = Math.pow(4, prefixLen);
    for (let p = 0; p < prefixCount; p += 1) {
      const prefix = prefixLen > 0 ? decodeBase4(p, prefixLen) : [];
      for (let a = 0; a < 4; a += 1) {
        for (let b = a + 1; b < 4; b += 1) {
          const leftDigits = [...prefix, a, ...new Array<number>(level - 1).fill(b)];
          const rightDigits = [...prefix, b, ...new Array<number>(level - 1).fill(a)];
          const u = encodeBase4(leftDigits);
          const v = encodeBase4(rightDigits);
          if (u < computeCount && v < computeCount) {
            addUndirectedEdge(adj, u, v);
          }
        }
      }
    }
  }
}

function attachCavityHubs(adj: Set<number>[], computeCount: number, depth: number): void {
  if (depth === 0) return;
  // Level 1 hubs sit above each 4-node tetrahedron; higher-level hubs connect 4 child hubs.
  let nextHubId = computeCount;
  let childIds: number[] = [];
  for (let i = 0; i < computeCount; i += 1) {
    childIds.push(i);
  }
  for (let level = 1; level <= depth; level += 1) {
    const parentHubIds: number[] = [];
    for (let g = 0; g < childIds.length; g += 4) {
      const hubId = nextHubId;
      nextHubId += 1;
      parentHubIds.push(hubId);
      for (let k = 0; k < 4 && g + k < childIds.length; k += 1) {
        addUndirectedEdge(adj, hubId, childIds[g + k]);
      }
    }
    childIds = parentHubIds;
  }
}

function bfsDistances(adj: readonly Set<number>[], start: number, excludedNode: number): Int32Array {
  const n = adj.length;
  const dist = new Int32Array(n);
  dist.fill(-1);
  if (start === excludedNode) return dist;
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail] = start;
  tail += 1;
  while (head < tail) {
    const u = queue[head];
    head += 1;
    const nextDist = dist[u] + 1;
    for (const v of adj[u]) {
      if (v === excludedNode || dist[v] !== -1) continue;
      dist[v] = nextDist;
      queue[tail] = v;
      tail += 1;
    }
  }
  return dist;
}

export function buildTopologyGraphMetrics(spec: VirtualChipArchitectureSpec): TopologyGraphMetrics {
  const computeCount = spec.nodeCount;
  const hubCount = spec.hubCount;
  const totalNodes = computeCount + hubCount;
  const adj: Set<number>[] = Array.from({ length: totalNodes }, () => new Set<number>());

  if (spec.topologyFamily === "flat_mesh_baseline") {
    const side = Math.max(2, Math.round(Math.sqrt(computeCount)));
    for (let idx = 0; idx < computeCount; idx += 1) {
      const r = Math.floor(idx / side);
      const c = idx % side;
      if (c + 1 < side && idx + 1 < computeCount) addUndirectedEdge(adj, idx, idx + 1);
      if (r + 1 < side && idx + side < computeCount) addUndirectedEdge(adj, idx, idx + side);
    }
  } else if (spec.topologyFamily === "tetrahedral_cluster") {
    const cellCount = Math.max(1, Math.floor(computeCount / 4));
    for (let cell = 0; cell < cellCount; cell += 1) {
      const base = cell * 4;
      for (let i = 0; i < 4; i += 1) {
        for (let j = i + 1; j < 4; j += 1) {
          addUndirectedEdge(adj, base + i, base + j);
        }
      }
      if (cellCount > 1) {
        const nextBase = ((cell + 1) % cellCount) * 4;
        addUndirectedEdge(adj, base + 0, nextBase + 1);
        addUndirectedEdge(adj, base + 2, nextBase + 3);
      }
    }
  } else if (spec.topologyFamily === "tetrix_vertex_bridged") {
    buildTetrixBaseEdges(adj, computeCount, Math.max(1, spec.recursionDepth));
  } else if (spec.topologyFamily === "tetrix_cavity_hubbed") {
    buildTetrixBaseEdges(adj, computeCount, Math.max(1, spec.recursionDepth));
    attachCavityHubs(adj, computeCount, spec.recursionDepth);
  } else {
    // hybrid_hierarchical_tetrix: vertex bridges + cavity hubs + redundant cross-cluster ring
    buildTetrixBaseEdges(adj, computeCount, Math.max(1, spec.recursionDepth));
    attachCavityHubs(adj, computeCount, spec.recursionDepth);
    const step = Math.max(4, Math.floor(computeCount / 4));
    for (let i = 0; i < computeCount; i += step) {
      const next = (i + step) % computeCount;
      addUndirectedEdge(adj, i, next);
      if (i + 1 < computeCount && next + 1 < computeCount) {
        addUndirectedEdge(adj, i + 1, next + 1);
      }
    }
  }

  // If redundancyDegree === 2, add deterministic backup diagonal/chord links for resilience.
  if (spec.redundancyDegree === 2 && computeCount >= 4) {
    for (let i = 0; i < computeCount; i += 2) {
      addUndirectedEdge(adj, i, (i + 3) % computeCount);
    }
  }

  let edgeCountTwice = 0;
  for (let u = 0; u < totalNodes; u += 1) {
    edgeCountTwice += adj[u].size;
  }
  const edgeCount = Math.floor(edgeCountTwice / 2);

  let diameter = 0;
  let distSum = 0;
  let pairCount = 0;
  let connected = true;

  for (let u = 0; u < computeCount; u += 1) {
    const dist = bfsDistances(adj, u, -1);
    for (let v = u + 1; v < computeCount; v += 1) {
      const d = dist[v];
      if (d < 0) {
        connected = false;
      } else {
        if (d > diameter) diameter = d;
        distSum += d;
        pairCount += 1;
      }
    }
  }

  // Single-fault connectivity check: fault a central compute node (index 1).
  const faultedNodeId = computeCount > 1 ? 1 : 0;
  const faultStart = faultedNodeId === 0 ? 1 : 0;
  let singleFaultConnected = true;
  if (computeCount > 2) {
    const faultDist = bfsDistances(adj, faultStart, faultedNodeId);
    for (let v = 0; v < computeCount; v += 1) {
      if (v === faultedNodeId) continue;
      if (faultDist[v] < 0) {
        singleFaultConnected = false;
        break;
      }
    }
  }

  return deepFreeze({
    computeNodeCount: computeCount,
    hubNodeCount: hubCount,
    totalNodeCount: totalNodes,
    edgeCount,
    diameterHops: diameter,
    avgShortestPathHops: pairCount > 0 ? round6(distSum / pairCount) : 0,
    connected,
    singleFaultConnected,
    faultedNodeId,
  });
}

function chooseDepthWithinBudget(
  budget: DeclaredFoundryWorkload["resourceBudget"],
  preferred: FoundryRecursionDepth,
): FoundryRecursionDepth {
  const capped = Math.min(preferred, budget.maxRecursionDepth) as FoundryRecursionDepth;
  for (let d = capped; d >= 1; d -= 1) {
    if (Math.pow(4, d) <= budget.maxNodes) {
      return d as FoundryRecursionDepth;
    }
  }
  return 1;
}

export function synthesizeCandidatePopulation(
  workload: DeclaredFoundryWorkload,
  parentAsset?: PublishedDesignAsset,
): readonly VirtualChipArchitectureSpec[] {
  validateFoundryWorkload(workload);

  const preferredDepth: FoundryRecursionDepth =
    workload.structuralProfile.workingSetElements >= 768 ? 3 : 2;
  const depth = chooseDepthWithinBudget(workload.resourceBudget, preferredDepth);
  const compactDepth = chooseDepthWithinBudget(
    workload.resourceBudget,
    Math.max(1, depth - 1) as FoundryRecursionDepth,
  );
  const parentId = parentAsset ? parentAsset.assetId : null;

  const candidates: VirtualChipArchitectureSpec[] = [
    makeArchitectureSpec({
      specId: workload.workloadId + "-g0-flat-mesh-baseline",
      topologyFamily: "flat_mesh_baseline",
      recursionDepth: depth,
      routingPolicy: "xy_mesh_flood",
      cachePartitionRatio: 0.25,
      interconnectBandwidthClass: 1,
      redundancyDegree: 1,
      parentAssetId: null,
      generation: 0,
    }),
    makeArchitectureSpec({
      specId: workload.workloadId + "-g0-tetrahedral-cluster",
      topologyFamily: "tetrahedral_cluster",
      recursionDepth: depth,
      routingPolicy: "tetrahedral_shortest_path",
      cachePartitionRatio: 0.35,
      interconnectBandwidthClass: 2,
      redundancyDegree: 1,
      parentAssetId: parentId,
      generation: 0,
    }),
    makeArchitectureSpec({
      specId: workload.workloadId + "-g0-tetrix-vertex-bridged",
      topologyFamily: "tetrix_vertex_bridged",
      recursionDepth: depth,
      routingPolicy: "vertex_bridge_local",
      cachePartitionRatio: 0.45,
      interconnectBandwidthClass: 2,
      redundancyDegree: 1,
      parentAssetId: parentId,
      generation: 0,
    }),
    makeArchitectureSpec({
      specId: workload.workloadId + "-g0-tetrix-cavity-hubbed",
      topologyFamily: "tetrix_cavity_hubbed",
      recursionDepth: depth,
      routingPolicy: "cavity_hub_reduction",
      cachePartitionRatio: 0.5,
      interconnectBandwidthClass: 2,
      redundancyDegree: 2,
      parentAssetId: parentId,
      generation: 0,
    }),
    makeArchitectureSpec({
      specId: workload.workloadId + "-g0-hybrid-tetrix-compact",
      topologyFamily: "hybrid_hierarchical_tetrix",
      recursionDepth: compactDepth,
      routingPolicy: "adaptive_multiscale_hybrid",
      cachePartitionRatio: 0.55,
      interconnectBandwidthClass: 2,
      redundancyDegree: 2,
      parentAssetId: parentId,
      generation: 0,
    }),
  ];

  if (parentAsset) {
    const inheritedDepth = chooseDepthWithinBudget(
      workload.resourceBudget,
      parentAsset.architectureSpec.recursionDepth,
    );
    candidates.push(
      makeArchitectureSpec({
        specId: workload.workloadId + "-g0-forked-parent",
        topologyFamily: parentAsset.architectureSpec.topologyFamily,
        recursionDepth: inheritedDepth,
        routingPolicy: parentAsset.architectureSpec.routingPolicy,
        cachePartitionRatio: parentAsset.architectureSpec.cachePartitionRatio,
        interconnectBandwidthClass: parentAsset.architectureSpec.interconnectBandwidthClass,
        redundancyDegree: parentAsset.architectureSpec.redundancyDegree,
        parentAssetId: parentAsset.assetId,
        generation: 0,
      }),
    );
  }

  return deepFreeze(candidates);
}
