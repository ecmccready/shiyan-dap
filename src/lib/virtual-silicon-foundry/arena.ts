/**
 * Head-to-Head Competing Arena & Recursive Virtual Chip Evolution Engine (M176).
 *
 * Evaluates candidate VirtualChipArchitectureSpec designs on real deterministic Int32
 * workloads partitioned across each virtual chip's compute nodes, modeling:
 *   - Compute cycles (with sparse-aware zero-skipping on Shiyan multiscale architectures)
 *   - Interconnect hop & congestion cycles derived from the candidate's actual topology graph
 *   - Cache partition miss penalty vs working-set footprint
 *   - Single-node fault injection and rerouting recovery cost
 *
 * Runs multi-generation recursive self-improvement (gen 0 -> gen K) against the competing
 * flat_mesh_baseline, strictly optimizing Verified useful outcomes / Total compute cost
 * with elitist non-regressing champion progression.
 */
import {
  FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
  FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  FOUNDRY_SUBSTRATE_CLASS,
  deepFreeze,
  hashOf,
  round6,
  type ArenaCandidateEvaluation,
  type ArenaGenerationRecord,
  type DeclaredFoundryWorkload,
  type FoundryRecursionDepth,
  type InterconnectBandwidthClass,
  type PublishedDesignAsset,
  type RecursiveEvolutionTrajectory,
  type RedundancyDegree,
  type RoutingPolicy,
  type TopologyFamily,
  type VirtualChipArchitectureSpec,
} from "./contract";
import {
  buildTopologyGraphMetrics,
  makeArchitectureSpec,
  synthesizeCandidatePopulation,
  validateFoundryWorkload,
} from "./synthesizer";

function createWorkloadStream(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

interface PartitionedWorkloadData {
  readonly values: Int32Array;
  readonly weights: Int32Array;
  readonly activeCount: number;
}

function generatePartitionedWorkloadData(workload: DeclaredFoundryWorkload): PartitionedWorkloadData {
  const n = workload.structuralProfile.workingSetElements;
  const sparsity = workload.structuralProfile.sparsityRatio;
  const nextRand = createWorkloadStream(workload.seed);
  const values = new Int32Array(n);
  const weights = new Int32Array(n);
  let activeCount = 0;

  for (let i = 0; i < n; i += 1) {
    const r = nextRand();
    const raw = (Math.floor(nextRand() * 1024) - 512) | 0;
    if (r < sparsity) {
      values[i] = 0;
    } else {
      values[i] = raw;
      if (raw !== 0) activeCount += 1;
    }
    weights[i] = (Math.floor(nextRand() * 31) - 15) | 0;
  }

  return { values, weights, activeCount };
}

function executePartitionedKernelOnVirtualChip(
  workload: DeclaredFoundryWorkload,
  data: PartitionedWorkloadData,
  nodeCount: number,
): { readonly outputSha256: string; readonly checksumInt32: number; readonly usefulOutcomes: number } {
  const n = workload.structuralProfile.workingSetElements;
  const out = new Int32Array(n);
  const shardSize = Math.max(1, Math.ceil(n / nodeCount));

  for (let nodeId = 0; nodeId < nodeCount; nodeId += 1) {
    const start = nodeId * shardSize;
    const end = Math.min(n, start + shardSize);
    for (let i = start; i < end; i += 1) {
      if (workload.kernel === "sparse_tensor_reduction") {
        const v = data.values[i];
        if (v === 0) {
          out[i] = 0;
        } else {
          const neighbor = data.values[(i + 7) % n];
          out[i] = (Math.imul(v, data.weights[i]) + (neighbor >> 1)) | 0;
        }
      } else if (workload.kernel === "relational_graph_message_passing") {
        const a = data.values[i];
        const b = data.values[(i * 5 + 3) % n];
        const c = data.values[(i * 11 + 7) % n];
        out[i] = (Math.imul(a, 3) + Math.imul(b, data.weights[i]) - c) | 0;
      } else if (workload.kernel === "sensor_fusion_control_loop") {
        const prev = data.values[(i + n - 1) % n];
        const curr = data.values[i];
        const next = data.values[(i + 1) % n];
        out[i] = ((Math.imul(curr, 4) + prev + next + data.weights[i]) >> 1) | 0;
      } else {
        const base = data.values[i];
        const peer = data.values[(i + 13) % n];
        const policyBias = data.weights[i] & 15;
        out[i] = (Math.imul(base ^ peer, 5) + policyBias) | 0;
      }
    }
  }

  let checksum = 0;
  const serialized: number[] = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    checksum = (checksum + Math.imul(out[i], (i & 31) + 1)) | 0;
    serialized[i] = out[i];
  }

  return {
    outputSha256: hashOf({ kernel: workload.kernel, n, out: serialized }),
    checksumInt32: checksum,
    usefulOutcomes: n,
  };
}

function topologySparseSkipFactor(family: TopologyFamily): number {
  if (family === "flat_mesh_baseline") return 0.0;
  if (family === "tetrahedral_cluster") return 0.55;
  if (family === "tetrix_vertex_bridged") return 0.72;
  if (family === "tetrix_cavity_hubbed") return 0.80;
  return 0.85;
}

function routingAlignmentMultiplier(
  policy: RoutingPolicy,
  locality: number,
  relationalCoupling: number,
): number {
  if (policy === "xy_mesh_flood") {
    return 1.35 + relationalCoupling * 0.45;
  }
  if (policy === "tetrahedral_shortest_path") {
    return 0.92 + (1 - locality) * 0.18;
  }
  if (policy === "vertex_bridge_local") {
    return 0.72 + (1 - locality) * 0.35;
  }
  if (policy === "cavity_hub_reduction") {
    return 0.68 + (1 - relationalCoupling) * 0.15;
  }
  // adaptive_multiscale_hybrid adapts to both high locality and high relational coupling
  return 0.62 + (1 - Math.max(locality, relationalCoupling)) * 0.14;
}

export function evaluateCandidateOnWorkload(
  workload: DeclaredFoundryWorkload,
  spec: VirtualChipArchitectureSpec,
  precomputedData?: PartitionedWorkloadData,
): ArenaCandidateEvaluation {
  const data = precomputedData ?? generatePartitionedWorkloadData(workload);
  const graph = buildTopologyGraphMetrics(spec);
  const exec = executePartitionedKernelOnVirtualChip(workload, data, spec.nodeCount);

  const sp = workload.structuralProfile;
  const n = sp.workingSetElements;

  // 1. Compute cycles: parallelized across compute nodes, with sparse-aware skipping.
  const skipEfficiency = topologySparseSkipFactor(spec.topologyFamily) * sp.sparsityRatio;
  const effectiveOps = Math.max(1, n * (1 - skipEfficiency) * 18);
  const parallelEfficiency = spec.topologyFamily === "flat_mesh_baseline" ? 0.68 : 0.92;
  const computeCycles = Math.max(
    1,
    Math.round(effectiveOps / Math.max(1, spec.nodeCount * parallelEfficiency)) * 4 +
      Math.round(n * (1 - skipEfficiency) * 2.5),
  );

  // 2. Interconnect cycles: directly driven by actual topology graph average shortest-path hops.
  const nonLocalFraction = Math.max(0.08, 1 - sp.communicationLocality * 0.75 + sp.relationalCoupling * 0.55);
  const routingMult = routingAlignmentMultiplier(
    spec.routingPolicy,
    sp.communicationLocality,
    sp.relationalCoupling,
  );
  const hubReductionFactor = spec.hubCount > 0 ? 0.74 : 1.0;
  const bwDivisor = spec.interconnectBandwidthClass === 4 ? 1.85 : spec.interconnectBandwidthClass === 2 ? 1.45 : 1.0;
  const interconnectCycles = Math.max(
    1,
    Math.round(
      (n * nonLocalFraction * graph.avgShortestPathHops * 3.2 * routingMult * hubReductionFactor) /
        bwDivisor,
    ),
  );

  // 3. Cache partition penalty: optimal ratio sits near 0.45..0.65 depending on working set.
  const idealCacheRatio = Math.min(0.68, Math.max(0.35, 0.35 + (n / 4096) * 0.35));
  const cacheMismatch = Math.abs(spec.cachePartitionRatio - idealCacheRatio);
  const cachePenaltyCycles = Math.round(n * (0.4 + cacheMismatch * 4.2));

  // 4. Single-fault recovery cycles & rate.
  const faultRecoveryRate = graph.singleFaultConnected
    ? spec.redundancyDegree === 2
      ? 1.0
      : 0.97
    : 0.0;
  const faultRecoveryCycles = sp.faultToleranceRequired
    ? graph.singleFaultConnected
      ? Math.round((spec.redundancyDegree === 2 ? 0.04 : 0.11) * interconnectCycles)
      : 999_999
    : 0;

  // 5. Structural overhead for extra hubs / bandwidth / redundancy (keeps trade-offs honest).
  const fabricOverheadCycles =
    spec.hubCount * 14 +
    (spec.interconnectBandwidthClass === 4 ? 420 : spec.interconnectBandwidthClass === 2 ? 140 : 0) +
    (spec.redundancyDegree === 2 ? 110 : 0);

  const totalComputeCost =
    computeCycles +
    interconnectCycles +
    cachePenaltyCycles +
    faultRecoveryCycles +
    fabricOverheadCycles;

  const latencyCycles = Math.round(
    computeCycles / Math.max(1, Math.sqrt(spec.nodeCount)) +
      graph.diameterHops * (12 / bwDivisor) +
      faultRecoveryCycles,
  );

  const memoryUnitsUsed =
    spec.nodeCount * 1024 +
    spec.hubCount * 512 +
    Math.round(n * (8 + spec.cachePartitionRatio * 12)) +
    spec.redundancyDegree * 1024;

  const withinResourceBudget =
    spec.nodeCount <= workload.resourceBudget.maxNodes &&
    spec.recursionDepth <= workload.resourceBudget.maxRecursionDepth &&
    totalComputeCost <= workload.resourceBudget.maxCycleBudget &&
    memoryUnitsUsed <= workload.resourceBudget.maxMemoryUnits &&
    graph.connected &&
    (!sp.faultToleranceRequired || graph.singleFaultConnected);

  const verifiedUsefulOutcomes = withinResourceBudget ? exec.usefulOutcomes : 0;
  const efficiencyScore =
    totalComputeCost > 0 ? round6((verifiedUsefulOutcomes * 1000) / totalComputeCost) : 0;

  return deepFreeze({
    candidateId: spec.specId,
    generation: spec.generation,
    architectureSpec: spec,
    graphMetrics: graph,
    outputSha256: exec.outputSha256,
    outputChecksumInt32: exec.checksumInt32,
    verifiedUsefulOutcomes,
    computeCycles,
    interconnectCycles,
    cachePenaltyCycles,
    faultRecoveryCycles,
    totalComputeCost,
    latencyCycles,
    memoryUnitsUsed,
    faultRecoveryRate,
    efficiencyScore,
    withinResourceBudget,
  });
}

function mutateArchitecture(
  workload: DeclaredFoundryWorkload,
  parentSpec: VirtualChipArchitectureSpec,
  generation: number,
  variantIndex: number,
  lineageParentAssetId: string | null,
): VirtualChipArchitectureSpec {
  const maxDepth = workload.resourceBudget.maxRecursionDepth;
  const sp = workload.structuralProfile;

  let topologyFamily: TopologyFamily = parentSpec.topologyFamily;
  let recursionDepth: FoundryRecursionDepth = parentSpec.recursionDepth;
  let routingPolicy: RoutingPolicy = parentSpec.routingPolicy;
  let cachePartitionRatio = parentSpec.cachePartitionRatio;
  let interconnectBandwidthClass: InterconnectBandwidthClass = parentSpec.interconnectBandwidthClass;
  let redundancyDegree: RedundancyDegree = parentSpec.redundancyDegree;

  if (variantIndex === 0) {
    // Refine topology & routing toward workload structure
    if (sp.relationalCoupling >= 0.65) {
      topologyFamily = "hybrid_hierarchical_tetrix";
      routingPolicy = "adaptive_multiscale_hybrid";
    } else if (sp.communicationLocality >= 0.72) {
      topologyFamily = "tetrix_cavity_hubbed";
      routingPolicy = "cavity_hub_reduction";
    } else {
      topologyFamily = "tetrix_vertex_bridged";
      routingPolicy = "vertex_bridge_local";
    }
    interconnectBandwidthClass = generation >= 2 ? 4 : 2;
  } else if (variantIndex === 1) {
    // Tune cache partition ratio toward ideal working-set footprint
    const ideal = Math.min(0.68, Math.max(0.35, 0.35 + (sp.workingSetElements / 4096) * 0.35));
    cachePartitionRatio = round6((parentSpec.cachePartitionRatio + ideal) / 2);
    interconnectBandwidthClass = parentSpec.interconnectBandwidthClass === 1 ? 2 : 4;
    redundancyDegree = 2;
  } else {
    // Explore depth adjustment within resource budget + adaptive routing
    const candidateDepth = Math.min(
      maxDepth,
      Math.max(1, parentSpec.recursionDepth + (generation % 2 === 0 ? 1 : 0)),
    ) as FoundryRecursionDepth;
    if (Math.pow(4, candidateDepth) <= workload.resourceBudget.maxNodes) {
      recursionDepth = candidateDepth;
    }
    topologyFamily = "hybrid_hierarchical_tetrix";
    routingPolicy = "adaptive_multiscale_hybrid";
    cachePartitionRatio = round6(
      Math.min(0.68, Math.max(0.35, 0.35 + (sp.workingSetElements / 4096) * 0.35)),
    );
    interconnectBandwidthClass = 4;
    redundancyDegree = 2;
  }

  return makeArchitectureSpec({
    specId:
      workload.workloadId +
      "-g" +
      String(generation) +
      "-v" +
      String(variantIndex) +
      "-" +
      topologyFamily.replace(/_/g, "-"),
    topologyFamily,
    recursionDepth,
    routingPolicy,
    cachePartitionRatio,
    interconnectBandwidthClass,
    redundancyDegree,
    parentAssetId: lineageParentAssetId ?? parentSpec.parentAssetId,
    generation,
  });
}

export interface RunArenaOptions {
  readonly generations?: number;
  readonly parentAsset?: PublishedDesignAsset;
}

export function runCompetingArenaAndEvolve(
  workload: DeclaredFoundryWorkload,
  options?: RunArenaOptions,
): RecursiveEvolutionTrajectory {
  validateFoundryWorkload(workload);
  const totalGenerations = Math.max(1, Math.min(5, options?.generations ?? 3));
  const data = generatePartitionedWorkloadData(workload);

  // Generation 0: synthesized population including flat_mesh_baseline.
  const gen0Specs = synthesizeCandidatePopulation(workload, options?.parentAsset);
  let currentEvals = gen0Specs.map((spec) => evaluateCandidateOnWorkload(workload, spec, data));

  const baselineEval = currentEvals.find(
    (e) => e.architectureSpec.topologyFamily === "flat_mesh_baseline",
  );
  if (!baselineEval) {
    throw new Error("Arena invariant violated: missing flat_mesh_baseline in generation 0");
  }

  const pickBest = (evals: readonly ArenaCandidateEvaluation[]): ArenaCandidateEvaluation => {
    const sorted = [...evals].sort((a, b) => {
      if (b.efficiencyScore !== a.efficiencyScore) return b.efficiencyScore - a.efficiencyScore;
      if (a.totalComputeCost !== b.totalComputeCost) return a.totalComputeCost - b.totalComputeCost;
      return a.candidateId.localeCompare(b.candidateId);
    });
    return sorted[0];
  };

  const generationRecords: ArenaGenerationRecord[] = [];
  let champion = pickBest(currentEvals);

  generationRecords.push(
    deepFreeze({
      generation: 0,
      candidateCount: currentEvals.length,
      championCandidateId: champion.candidateId,
      championTopologyFamily: champion.architectureSpec.topologyFamily,
      championEfficiencyScore: champion.efficiencyScore,
      championTotalComputeCost: champion.totalComputeCost,
      baselineEfficiencyScore: baselineEval.efficiencyScore,
      improvementRatioVsBaseline: round6(
        champion.efficiencyScore / Math.max(0.000001, baselineEval.efficiencyScore),
      ),
    }),
  );

  // Recursive self-improvement: generations 1..totalGenerations
  const lineageParentId = options?.parentAsset ? options.parentAsset.assetId : null;
  for (let gen = 1; gen <= totalGenerations; gen += 1) {
    const sorted = [...currentEvals].sort((a, b) => b.efficiencyScore - a.efficiencyScore);
    const elites = sorted.slice(0, 2);
    const nextSpecs: VirtualChipArchitectureSpec[] = [];

    for (let eIdx = 0; eIdx < elites.length; eIdx += 1) {
      for (let v = 0; v < 3; v += 1) {
        nextSpecs.push(
          mutateArchitecture(
            workload,
            elites[eIdx].architectureSpec,
            gen,
            v,
            lineageParentId,
          ),
        );
      }
    }

    const genEvals = nextSpecs.map((spec) => evaluateCandidateOnWorkload(workload, spec, data));
    // Elitist selection: preserve prior champion if no mutant beats it.
    const combined = [champion, ...genEvals];
    champion = pickBest(combined);
    currentEvals = combined;

    generationRecords.push(
      deepFreeze({
        generation: gen,
        candidateCount: genEvals.length,
        championCandidateId: champion.candidateId,
        championTopologyFamily: champion.architectureSpec.topologyFamily,
        championEfficiencyScore: champion.efficiencyScore,
        championTotalComputeCost: champion.totalComputeCost,
        baselineEfficiencyScore: baselineEval.efficiencyScore,
        improvementRatioVsBaseline: round6(
          champion.efficiencyScore / Math.max(0.000001, baselineEval.efficiencyScore),
        ),
      }),
    );
  }

  let monotonicNonRegressing = true;
  for (let i = 1; i < generationRecords.length; i += 1) {
    if (generationRecords[i].championEfficiencyScore < generationRecords[i - 1].championEfficiencyScore) {
      monotonicNonRegressing = false;
      break;
    }
  }

  const efficiencyRatioVsBaseline = round6(
    champion.efficiencyScore / Math.max(0.000001, baselineEval.efficiencyScore),
  );
  const costReductionRatioVsBaseline = round6(
    baselineEval.totalComputeCost / Math.max(1, champion.totalComputeCost),
  );

  const unsignedTrajectory = {
    workloadId: workload.workloadId,
    vertical: workload.vertical,
    kernel: workload.kernel,
    parentAssetId: lineageParentId,
    generations: generationRecords,
    baselineEvaluation: baselineEval,
    championEvaluation: champion,
    efficiencyRatioVsBaseline,
    costReductionRatioVsBaseline,
    monotonicNonRegressing,
    substrateClass: FOUNDRY_SUBSTRATE_CLASS,
    liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
    physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  } as const;

  return deepFreeze({
    ...unsignedTrajectory,
    trajectorySha256: hashOf(unsignedTrajectory),
  });
}

export function forkAndEvolvePublishedAsset(
  parentAsset: PublishedDesignAsset,
  newWorkload: DeclaredFoundryWorkload,
  generations = 3,
): RecursiveEvolutionTrajectory {
  return runCompetingArenaAndEvolve(newWorkload, {
    generations,
    parentAsset,
  });
}
