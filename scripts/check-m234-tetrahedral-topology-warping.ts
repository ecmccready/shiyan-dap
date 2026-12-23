/**
 * M234 verification suite (W1–W8): Tetrahedral Topology Warping.
 *
 *   W1: Graph construction on K1/K2/K4/K8 × CELL/CLUSTER/GLOBAL; positive bounded workload-aware weights
 *   W2: Exact Floyd–Warshall metric invariants (symmetry, zero diagonal, triangle inequality) + warp expansion
 *   W3: Exact Jacobi normalized-Laplacian eigenvalues and spectral bottleneck proxy
 *   W4: Deterministic congestion proxy (normalized edge betweenness, bridge share)
 *   W5: Eleven-axis warp sensitivity (finite differences, directional signs)
 *   W6: Deterministic 12-candidate topology ranking
 *   W7: Fail-closed rejection of invalid inputs and non-positive weights
 *   W8: Determinism, M232/M194/tetrahedral-fabric integration, honesty envelope
 */
import {
  CHIP_SCALES,
  EDGE_WEIGHT_COEFFICIENTS,
  M234_DEFAULT_WORKLOAD,
  TETRAHEDRAL_TOPOLOGIES,
  TOPOLOGY_WARPING_CONTRACT,
  WARPING_HONESTY,
  buildWarpedTopologyGraph,
  checkMetricInvariants,
  edgeBetweenness,
  edgeWeight,
  floydWarshall,
  jacobiEigenvalues,
  normalizedLaplacian,
  parallelismShortfall,
  rankWarpedTopologies,
  scaleStretchFactors,
  warpSensitivity,
  type WarpingHonestyEnvelope,
} from "../src/lib/multiscale-virtual-chip/tetrahedral-topology-warping";
import {
  STATE_AXES,
  selfOptimizeVirtualChip,
  type ChipScale,
  type TetrahedralTopology,
  type WorkloadState,
} from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { HONEST_BOUNDARIES, SCALE_TIERS, hashOf } from "../src/lib/multiscale-virtual-chip/contract";
import { SUPPORTED_CHIP_COUNTS, getTetrahedralTopology } from "../src/lib/tetrahedral-fabric/topology";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const results: GateResult[] = [];

function gate(id: string, name: string, fn: () => string): void {
  try {
    results.push({ id, name, pass: true, detail: fn() });
  } catch (error) {
    results.push({ id, name, pass: false, detail: error instanceof Error ? error.message : String(error) });
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function near(a: number, b: number, tol = 1e-9): boolean {
  return Math.abs(a - b) <= tol;
}

function throws(fn: () => unknown, prefix: string): boolean {
  try {
    fn();
    return false;
  } catch (error) {
    return error instanceof Error && error.message.startsWith(prefix);
  }
}

const X: WorkloadState = M234_DEFAULT_WORKLOAD;

gate("W1", "graph construction and workload-aware edge weights", () => {
  let built = 0;
  const stretch = scaleStretchFactors();
  assert(stretch.CELL === 1 && stretch.CLUSTER > 1 && stretch.GLOBAL > stretch.CLUSTER, "scale stretch ordering");
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g = buildWarpedTopologyGraph(X, scale, topology);
      const fabric = getTetrahedralTopology(topology);
      assert(g.contract === TOPOLOGY_WARPING_CONTRACT, "contract");
      assert(g.vertices.length === topology, "vertex count " + topology);
      assert(g.edges.length === fabric.links.length, "edge count from fabric K" + topology);
      g.edges.forEach((e, i) => {
        assert(e.from === fabric.links[i].from && e.to === fabric.links[i].to, "edge endpoints from fabric");
        assert(e.role === fabric.links[i].kind, "edge role from fabric");
        assert(Number.isFinite(e.weight) && e.weight > 0 && e.weight <= 16, "positive bounded weight");
        assert(near(e.conductance * e.weight, 1, 1e-9), "conductance = 1/weight");
      });
      assert(g.fabricTopologySha256 === fabric.topologySha256, "fabric digest binding");
      assert(/^[0-9a-f]{64}$/.test(g.graphSha256), "graph sha256");
      built += 1;
    }
  }
  assert(built === 12, "12 graphs built");
  // Workload response: more communication intensity raises weights; more batching lowers them.
  const base = edgeWeight(X, "CELL", "intra_tetrahedron").weight;
  assert(edgeWeight({ ...X, communicationIntensity: 0.95 }, "CELL", "intra_tetrahedron").weight > base, "comm raises weight");
  assert(edgeWeight({ ...X, batching: 0.95 }, "CELL", "intra_tetrahedron").weight < base, "batching lowers weight");
  assert(edgeWeight({ ...X, sparsity: 0.95 }, "CELL", "intra_tetrahedron").weight < base, "sparsity lowers weight");
  assert(edgeWeight({ ...X, memoryLocality: 0.95 }, "CELL", "intra_tetrahedron").weight < base, "locality lowers weight");
  assert(edgeWeight({ ...X, workingSetPressure: 0.99 }, "CELL", "intra_tetrahedron").weight > base, "working set raises weight");
  // Bridge role is strictly more expensive than intra-tetrahedron links, most at GLOBAL.
  for (const scale of CHIP_SCALES) {
    const intra = edgeWeight(X, scale, "intra_tetrahedron").weight;
    const bridge = edgeWeight(X, scale, "inter_tetrahedron_bridge").weight;
    assert(bridge > intra, "bridge heavier than intra at " + scale);
  }
  const bridgeRatio = (s: ChipScale): number =>
    edgeWeight(X, s, "inter_tetrahedron_bridge").weight / edgeWeight(X, s, "intra_tetrahedron").weight;
  assert(bridgeRatio("GLOBAL") > bridgeRatio("CLUSTER") && bridgeRatio("CLUSTER") > bridgeRatio("CELL"), "bridge premium grows with scale");
  // Scale stretch multiplies weights.
  const k8cell = buildWarpedTopologyGraph(X, "CELL", 8).edges[0].weight;
  const k8global = buildWarpedTopologyGraph(X, "GLOBAL", 8).edges[0].weight;
  assert(near(k8global / k8cell, stretch.GLOBAL / stretch.CELL, 1e-9), "GLOBAL/CELL intra weight ratio = stretch ratio");
  // Corner states stay positive and bounded.
  const zero = Object.fromEntries(STATE_AXES.map((a) => [a, 0])) as Record<string, number>;
  const one = Object.fromEntries(STATE_AXES.map((a) => [a, 1])) as Record<string, number>;
  for (const corner of [zero, one] as unknown as WorkloadState[]) {
    for (const role of ["intra_pair", "intra_tetrahedron", "inter_tetrahedron_bridge"] as const) {
      const w = edgeWeight(corner, "GLOBAL", role).weight;
      assert(w > 0 && w <= 16, "corner weight bounded");
    }
  }
  assert(EDGE_WEIGHT_COEFFICIENTS.batchingRelief + EDGE_WEIGHT_COEFFICIENTS.sparsityRelief + EDGE_WEIGHT_COEFFICIENTS.localityRelief + EDGE_WEIGHT_COEFFICIENTS.intensityRelief < 1, "relief < 1 keeps weights positive");
  return "12/12 graphs; weights positive/bounded; workload- and role-aware";
});

gate("W2", "Floyd–Warshall metric invariants and warp expansion", () => {
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g = buildWarpedTopologyGraph(X, scale, topology);
      const inv = checkMetricInvariants(g.weightedDistanceMatrix);
      assert(inv.symmetric && inv.zeroDiagonal && inv.triangleInequality && inv.connected, "metric invariants " + scale + "/K" + topology);
      assert(g.invariants.symmetric && g.invariants.triangleInequality && g.invariants.allWeightsPositive, "reported invariants");
      const fabric = getTetrahedralTopology(topology);
      for (let i = 0; i < topology; i += 1) {
        for (let j = 0; j < topology; j += 1) {
          assert(g.hopDistanceMatrix[i][j] === fabric.hopDistanceMatrix[i][j], "hop matrix from fabric");
          if (i !== j) assert(g.weightedDistanceMatrix[i][j] <= g.adjacencyWeights[i][j] + 1e-12 || g.adjacencyWeights[i][j] === 0, "shortest path <= direct edge");
        }
      }
      if (topology === 1) {
        assert(g.warpExpansionRatio === 1 && g.weightedDiameter === 0, "K1 rho = 1");
      } else {
        assert(g.warpExpansionRatio > 0 && near(g.warpExpansionRatio, g.meanWeightedPathLength / g.meanHopPathLength, 1e-9), "rho = mean_W / mean_hop");
        assert(g.weightedDiameter >= g.meanWeightedPathLength - 1e-12, "diameter >= mean");
      }
      if (topology === 2 || topology === 4) {
        assert(near(g.weightedDiameter, g.edges[0].weight, 1e-9), "complete topology diameter = edge weight");
      }
    }
  }
  // Independent Floyd–Warshall check on a hand-built triangle with a cheap detour.
  const d = floydWarshall(3, [
    { from: 0, to: 1, weight: 5 },
    { from: 1, to: 2, weight: 1 },
    { from: 0, to: 2, weight: 2 },
  ]);
  assert(near(d[0][1], 3) && near(d[1][0], 3) && near(d[0][2], 2), "detour chosen when cheaper");
  // Warp expansion differs across K8 bridge weighting.
  const k8 = buildWarpedTopologyGraph(X, "CELL", 8);
  assert(k8.hopDiameter === 2 && k8.weightedDiameter > k8.meanWeightedPathLength, "K8 diameter reflects bridges");
  return "symmetry, zero diagonal, triangle inequality on 12 graphs; rho verified";
});

gate("W3", "Jacobi Laplacian eigenvalues and spectral proxy", () => {
  // Known spectra: path P3 normalized Laplacian {0, 1, 2}; K_n {0, n/(n-1)...}.
  const p3 = jacobiEigenvalues(normalizedLaplacian(3, [{ from: 0, to: 1, weight: 1 }, { from: 1, to: 2, weight: 1 }]));
  assert(near(p3.eigenvalues[0], 0, 1e-9) && near(p3.eigenvalues[1], 1, 1e-9) && near(p3.eigenvalues[2], 2, 1e-9), "P3 spectrum");
  const k2 = buildWarpedTopologyGraph(X, "CELL", 2);
  assert(near(k2.spectral.algebraicConnectivity, 2, 1e-9), "K2 lambda2 = 2");
  const k4 = buildWarpedTopologyGraph(X, "CLUSTER", 4);
  assert(near(k4.spectral.algebraicConnectivity, 4 / 3, 1e-9), "K4 lambda2 = 4/3");
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g = buildWarpedTopologyGraph(X, scale, topology);
      const ev = g.spectral.laplacianEigenvalues;
      assert(ev.length === topology, "eigenvalue count");
      assert(near(ev[0], 0, 1e-8), "smallest eigenvalue 0 (connected)");
      for (const v of ev) assert(v >= -1e-9 && v <= 2 + 1e-9, "normalized Laplacian spectrum in [0,2]");
      for (let i = 1; i < ev.length; i += 1) assert(ev[i] >= ev[i - 1] - 1e-12, "sorted spectrum");
      const trace = topology === 1 ? 0 : topology;
      assert(near(ev.reduce((s, v) => s + v, 0), trace, 1e-8), "trace identity");
      assert(g.spectral.offDiagonalResidual <= 1e-12, "Jacobi converged");
      if (topology > 1) {
        assert(g.spectral.algebraicConnectivity > 0, "positive algebraic connectivity");
        assert(near(g.spectral.spectralBottleneckProxy, 1 / (1 + g.spectral.algebraicConnectivity), 1e-9), "bottleneck proxy");
      }
    }
  }
  // Weighted spectrum: uniform scaling of all weights leaves the normalized Laplacian unchanged.
  const a = buildWarpedTopologyGraph(X, "CELL", 8).spectral.algebraicConnectivity;
  const b = buildWarpedTopologyGraph(X, "GLOBAL", 8).spectral.algebraicConnectivity;
  assert(b < a, "heavier GLOBAL bridges reduce K8 algebraic connectivity");
  const k8 = buildWarpedTopologyGraph(X, "CELL", 8);
  assert(k8.spectral.algebraicConnectivity < k4.spectral.algebraicConnectivity, "K8 bridge bottleneck below K4");
  return "P3/K2/K4 analytic spectra matched; 12 spectra valid; K8 lambda2=" + k8.spectral.algebraicConnectivity;
});

gate("W4", "congestion proxy", () => {
  const k2 = buildWarpedTopologyGraph(X, "CELL", 2);
  assert(near(k2.congestion.maxNormalizedEdgeBetweenness, 1, 1e-9), "K2 single link carries all traffic");
  const k4 = buildWarpedTopologyGraph(X, "CELL", 4);
  assert(near(k4.congestion.maxNormalizedEdgeBetweenness, 1 / 6, 1e-9), "K4 uniform: each edge carries its own pair");
  const k8 = buildWarpedTopologyGraph(X, "CELL", 8);
  const bridges = k8.edges.filter((e) => e.role === "inter_tetrahedron_bridge");
  const intra = k8.edges.filter((e) => e.role !== "inter_tetrahedron_bridge");
  assert(bridges.length === 4 && intra.length === 12, "K8 has 4 bridges + 12 intra links");
  const minBridge = Math.min(...bridges.map((e) => e.normalizedBetweenness));
  const maxIntra = Math.max(...intra.map((e) => e.normalizedBetweenness));
  assert(minBridge > maxIntra, "bridges are the K8 congestion bottleneck");
  assert(k8.edges[k8.congestion.bottleneckEdgeIndex].role === "inter_tetrahedron_bridge", "bottleneck edge is a bridge");
  assert(near(k8.congestion.bridgeShareOfBetweenness, 0.4, 1e-9) || k8.congestion.bridgeShareOfBetweenness > 0.25, "bridge share of betweenness");
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g = buildWarpedTopologyGraph(X, scale, topology);
      const c = g.congestion;
      assert(c.maxNormalizedEdgeBetweenness >= 0 && c.maxNormalizedEdgeBetweenness <= 1 + 1e-12, "betweenness normalized");
      assert(c.meanNormalizedEdgeBetweenness <= c.maxNormalizedEdgeBetweenness + 1e-12, "mean <= max");
      const total = g.edges.reduce((s, e) => s + e.normalizedBetweenness, 0);
      if (topology > 1) assert(total >= 1 - 1e-9, "every pair path uses at least one edge");
      const again = edgeBetweenness(topology, g.edges, g.weightedDistanceMatrix);
      g.edges.forEach((e, i) => assert(near(again[i], e.normalizedBetweenness, 1e-12), "betweenness deterministic"));
    }
  }
  const low = buildWarpedTopologyGraph({ ...X, communicationIntensity: 0.1 }, "CELL", 8).congestion.trafficWeightedLoad;
  const high = buildWarpedTopologyGraph({ ...X, communicationIntensity: 0.9 }, "CELL", 8).congestion.trafficWeightedLoad;
  assert(high > low, "traffic-weighted load grows with communication intensity");
  return "K2=1, K4=1/6, K8 bridges dominate; bridge share=" + k8.congestion.bridgeShareOfBetweenness;
});

gate("W5", "eleven-axis warp sensitivity", () => {
  for (const topology of [2, 4, 8] as const) {
    const s = warpSensitivity(X, "CELL", topology);
    assert(s.axes.length === 11 && STATE_AXES.length === 11, "11 axes");
    const by = new Map(s.axes.map((a) => [a.axis, a.meanPathSensitivity]));
    assert((by.get("communicationIntensity") ?? 0) > 0, "communication raises mean path");
    assert((by.get("workingSetPressure") ?? 0) > 0, "working set raises mean path");
    assert((by.get("dependencyDensity") ?? 0) > 0, "dependency raises mean path");
    assert((by.get("batching") ?? 0) < 0, "batching relieves mean path");
    assert((by.get("sparsity") ?? 0) < 0, "sparsity relieves mean path");
    assert((by.get("memoryLocality") ?? 0) < 0, "locality relieves mean path");
    assert(s.bottleneckAxes[0] === "communicationIntensity", "communication is top bottleneck axis");
    assert(s.bottleneckAxes.length === 11, "all axes ranked");
    assert(/^[0-9a-f]{64}$/.test(s.reportSha256), "sensitivity digest");
  }
  // Boundary one-sided differences remain finite.
  const edge = warpSensitivity({ ...X, communicationIntensity: 1, batching: 0 }, "GLOBAL", 8);
  for (const a of edge.axes) {
    assert(Number.isFinite(a.diameterSensitivity) && Number.isFinite(a.meanPathSensitivity), "finite boundary sensitivity");
  }
  assert(throws(() => warpSensitivity(X, "CELL", 4, 0), "INVALID_SENSITIVITY_STEP"), "zero step rejected");
  // Scale sensitivity: GLOBAL paths are more sensitive in absolute terms than CELL (stretch multiplier).
  const cell = warpSensitivity(X, "CELL", 8).axes.find((a) => a.axis === "communicationIntensity")?.meanPathSensitivity ?? 0;
  const global = warpSensitivity(X, "GLOBAL", 8).axes.find((a) => a.axis === "communicationIntensity")?.meanPathSensitivity ?? 0;
  assert(global > cell, "GLOBAL communication sensitivity exceeds CELL");
  return "11-axis gradients with expected signs; communicationIntensity top bottleneck axis";
});

gate("W6", "deterministic 12-candidate topology ranking", () => {
  const r = rankWarpedTopologies(X);
  assert(r.candidateCount === 12 && r.ranking.length === 12, "12 candidates");
  const seen = new Set(r.ranking.map((e) => e.scale + "/K" + e.topology));
  assert(seen.size === 12, "unique candidates");
  for (let i = 0; i < r.ranking.length; i += 1) {
    assert(r.ranking[i].rank === i + 1, "rank index");
    if (i > 0) assert(r.ranking[i].selectionScore >= r.ranking[i - 1].selectionScore - 1e-12, "sorted by score");
  }
  assert(r.selected.rank === 1, "selected is rank 1");
  assert(r.bestConnected.topology > 1, "best connected candidate has interconnect");
  assert(r.bestConnectedSensitivity.axes.length === 11, "best connected sensitivity");
  // Serial workload (no parallelism): single cell is communication-free and preferred.
  const serial = rankWarpedTopologies({ ...X, parallelism: 0 });
  assert(serial.selected.topology === 1, "serial workload prefers K1");
  // Highly parallel, communication-light workload: multi-chip topology becomes competitive.
  const parallel = rankWarpedTopologies({ ...X, parallelism: 1, communicationIntensity: 0, dependencyDensity: 0 });
  assert(parallel.selected.topology > 1, "parallel low-communication workload prefers multi-chip topology");
  assert(near(parallelismShortfall({ ...X, parallelism: 1 }, 8), 0) && near(parallelismShortfall({ ...X, parallelism: 1 }, 1), 1), "shortfall endpoints");
  assert(throws(() => rankWarpedTopologies(X, { communication: -1, congestion: 0, spectralBottleneck: 0, parallelismShortfall: 0 }), "INVALID_SELECTION_WEIGHTS"), "negative selection weight rejected");
  const summary = r.ranking.slice(0, 3).map((e) => e.scale + "/K" + e.topology + "=" + e.selectionScore.toFixed(4)).join(" ");
  return "12 ranked; top3 " + summary + "; parallel-low-comm selects " + parallel.selected.scale + "/K" + parallel.selected.topology;
});

gate("W7", "fail-closed rejection", () => {
  for (const axis of STATE_AXES) {
    assert(throws(() => buildWarpedTopologyGraph({ ...X, [axis]: 1.5 }, "CELL", 4), "INVALID_WORKLOAD_STATE"), "above range " + axis);
    assert(throws(() => buildWarpedTopologyGraph({ ...X, [axis]: -0.1 }, "CELL", 4), "INVALID_WORKLOAD_STATE"), "below range " + axis);
    assert(throws(() => buildWarpedTopologyGraph({ ...X, [axis]: Number.NaN }, "CELL", 4), "INVALID_WORKLOAD_STATE"), "NaN " + axis);
    assert(throws(() => buildWarpedTopologyGraph({ ...X, [axis]: Number.POSITIVE_INFINITY }, "CELL", 4), "INVALID_WORKLOAD_STATE"), "Inf " + axis);
  }
  assert(throws(() => buildWarpedTopologyGraph(X, "PLANET" as ChipScale, 4), "INVALID_CHIP_SCALE"), "unknown scale");
  assert(throws(() => buildWarpedTopologyGraph(X, "CELL", 3 as TetrahedralTopology), "INVALID_TETRAHEDRAL_TOPOLOGY"), "unknown topology");
  assert(throws(() => buildWarpedTopologyGraph(X, "CELL", 16 as TetrahedralTopology), "INVALID_TETRAHEDRAL_TOPOLOGY"), "unsupported chip count");
  assert(throws(() => edgeWeight(X, "CELL", "wormhole" as "intra_pair"), "INVALID_LINK_ROLE"), "unknown link role");
  assert(throws(() => rankWarpedTopologies({ ...X, sparsity: Number.NaN }), "INVALID_WORKLOAD_STATE"), "ranking rejects NaN");
  assert(throws(() => floydWarshall(3, [{ from: 0, to: 1, weight: 0 }]), "NON_POSITIVE_EDGE_WEIGHT"), "zero weight rejected");
  assert(throws(() => floydWarshall(3, [{ from: 0, to: 1, weight: -2 }]), "NON_POSITIVE_EDGE_WEIGHT"), "negative weight rejected");
  assert(throws(() => normalizedLaplacian(2, [{ from: 0, to: 1, weight: 0 }]), "NON_POSITIVE_EDGE_WEIGHT"), "laplacian zero weight rejected");
  assert(throws(() => jacobiEigenvalues([[1, 2], [3, 1]]), "NON_SYMMETRIC_MATRIX"), "non-symmetric matrix rejected");
  assert(throws(() => jacobiEigenvalues([[1, Number.NaN], [Number.NaN, 1]]), "NON_FINITE_MATRIX_ENTRY"), "NaN matrix rejected");
  return "out-of-range/NaN/Inf states, unknown scales/topologies/roles, non-positive weights rejected";
});

gate("W8", "determinism, integration and honesty envelope", () => {
  const a = rankWarpedTopologies(X);
  const b = rankWarpedTopologies(X);
  assert(a.reportSha256 === b.reportSha256 && /^[0-9a-f]{64}$/.test(a.reportSha256), "deterministic report digest");
  const { reportSha256, ...payload } = a;
  assert(hashOf(payload) === reportSha256, "digest recomputes with M194 hashOf");
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g1 = buildWarpedTopologyGraph(X, scale, topology);
      const g2 = buildWarpedTopologyGraph({ ...X }, scale, topology);
      assert(g1.graphSha256 === g2.graphSha256, "deterministic graph digest");
      assert(Number.isFinite(g1.m194ModeledInterconnectOverheadRatio), "M194 interconnect ratio wired");
      assert(Number.isFinite(g1.m194ModeledRelativeScalingFactor) && g1.m194ModeledRelativeScalingFactor > 0, "M194 scaling factor wired");
    }
  }
  // M232 integration: self() runs on the same 11D state and selects one of the 12 candidates.
  const m232 = selfOptimizeVirtualChip(X, 12);
  assert(m232.stateAxes.length === 11, "M232 eleven axes");
  assert(CHIP_SCALES.includes(m232.selected.scale) && TETRAHEDRAL_TOPOLOGIES.includes(m232.selected.topology), "M232 selection within 12 candidates");
  assert(m232.substrate === "SIMULATION_ONLY" && m232.evidenceOnly, "M232 boundary preserved");
  const warpedFinal = rankWarpedTopologies(m232.finalState);
  assert(warpedFinal.candidateCount === 12, "warping consumes M232 final state");
  assert(JSON.stringify(CHIP_SCALES) === JSON.stringify(SCALE_TIERS), "scales shared with M194");
  assert(JSON.stringify(TETRAHEDRAL_TOPOLOGIES) === JSON.stringify(SUPPORTED_CHIP_COUNTS), "topologies shared with fabric");
  const envelopes: WarpingHonestyEnvelope[] = [WARPING_HONESTY, a.honesty, a.selectedSensitivity.honesty, ...CHIP_SCALES.map((s) => buildWarpedTopologyGraph(X, s, 8).honesty)];
  for (const h of envelopes) {
    assert(h.substrateMode === "SIMULATION_ONLY" && h.evidenceOnly === true, "SIMULATION_ONLY evidence");
    assert(h.cpuSoleLiveCustomerSubstrate === true && h.measuredHardwareAdvantageClaimed === false, "CPU sole live; no hardware advantage claim");
    assert(h.physicalChipStatus === "NOT_ESTABLISHED" && h.physicalBoardStatus === "needs real board", "physical status");
    assert(h.acquisitionGate === "LOCKED (0 of 5)" && h.acquisitionGate === HONEST_BOUNDARIES.acquisitionGate, "acquisition gate locked");
    assert(h.gpuTpu === "NOT_AVAILABLE" && h.scp4d === "STUB_ONLY", "GPU/TPU and 4D-SCP boundaries");
  }
  return "deterministic digests; M232 final state consumed; M194 + fabric shared; honesty envelope intact; M232 selected " + m232.selected.scale + "/K" + m232.selected.topology;
});

let failed = 0;
for (const r of results) {
  if (!r.pass) failed += 1;
  console.log((r.pass ? "PASS" : "FAIL") + " " + r.id + ": " + r.name + " — " + r.detail);
}
console.log("M234 " + (results.length - failed) + "/" + results.length + " PASS — tetrahedral topology warping (SIMULATION_ONLY; no measured hardware advantage claimed).");
if (failed > 0) process.exit(1);
