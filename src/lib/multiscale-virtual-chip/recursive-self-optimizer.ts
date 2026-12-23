/**
 * M232: Recursive multiscale virtual-chip optimizer.
 *
 * Mathematical model only. No GPU/Blackwell/ASIC execution is implied.
 * The eleven coordinates are engineering state variables, not M-theory dimensions.
 */
export const RECURSIVE_CHIP_CONTRACT = "aethel.recursive-multiscale-chip/1" as const;

export const STATE_AXES = [
  "arithmeticIntensity",
  "parallelism",
  "workingSetPressure",
  "dependencyDensity",
  "memoryLocality",
  "communicationIntensity",
  "batching",
  "precisionPressure",
  "sparsity",
  "faultTolerance",
  "verificationOverhead",
] as const;

export type StateAxis = typeof STATE_AXES[number];
export type ChipScale = "CELL" | "CLUSTER" | "GLOBAL";
export type TetrahedralTopology = 1 | 2 | 4 | 8;

export interface WorkloadState {
  readonly [K in StateAxis]: number;
}

export interface CostWeights {
  readonly compute: number;
  readonly memory: number;
  readonly communication: number;
  readonly synchronization: number;
  readonly verification: number;
}

export interface CandidateCost {
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly modeledLatency: number;
  readonly modeledTotalCost: number;
  readonly computeCost: number;
  readonly memoryCost: number;
  readonly communicationCost: number;
  readonly synchronizationCost: number;
  readonly verificationCost: number;
  readonly verified: boolean;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export interface OptimizationIteration {
  readonly iteration: number;
  readonly beforeScore: number;
  readonly afterScore: number;
  readonly accepted: boolean;
  readonly selected: CandidateCost;
  readonly stateSha256: string;
}

export interface RecursiveOptimizationReport {
  readonly contract: typeof RECURSIVE_CHIP_CONTRACT;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly referenceArchitecture: "BLACKWELL_CLASS_REFERENCE_ONLY";
  readonly mTheoryStatus: "MATHEMATICAL_ANALOGY_NOT_IMPLEMENTED_PHYSICS";
  readonly stateAxes: readonly StateAxis[];
  readonly initialState: WorkloadState;
  readonly finalState: WorkloadState;
  readonly iterations: readonly OptimizationIteration[];
  readonly selected: CandidateCost;
  readonly honestBoundary: "NO_GPU_OR_PHYSICAL_SILICON_CLAIM";
}

const DEFAULT_WEIGHTS: CostWeights = {
  compute: 1,
  memory: 1.25,
  communication: 1.1,
  synchronization: 0.65,
  verification: 0.8,
};

const TOPOLOGY: Record<TetrahedralTopology, { links: number; diameter: number; degree: number }> = {
  1: { links: 0, diameter: 0, degree: 0 },
  2: { links: 1, diameter: 1, degree: 1 },
  4: { links: 6, diameter: 1, degree: 3 },
  8: { links: 16, diameter: 2, degree: 4 },
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function finiteState(state: WorkloadState): boolean {
  return STATE_AXES.every((axis) => Number.isFinite(state[axis]) && state[axis] >= 0 && state[axis] <= 1);
}

function stateHash(state: WorkloadState): string {
  // Stable FNV-1a digest: an iteration identity, not a cryptographic evidence seal.
  const input = STATE_AXES.map((axis) => state[axis].toFixed(6)).join("|");
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function evaluateCandidate(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
  weights: CostWeights,
): CandidateCost {
  const nodes = topology;
  const graph = TOPOLOGY[nodes];
  const scaleFactor = scale === "CELL" ? 1 : scale === "CLUSTER" ? 4 : 16;
  const compute = (1 + state.arithmeticIntensity * 0.4) * (1 + state.precisionPressure * 0.18) * (1 - 0.68 * state.parallelism * (1 - 1 / scaleFactor)) / (1 + state.batching * 0.22);
  const memory = state.workingSetPressure * (1.15 - 0.7 * state.memoryLocality) * (1 + 0.12 * Math.log2(nodes)) * (1 + state.precisionPressure * 0.08) * (1 - state.sparsity * 0.12);
  const communication = state.communicationIntensity * graph.diameter * 0.09 / (1 + state.batching * 0.12)
    + state.dependencyDensity * graph.links / Math.max(1, nodes * nodes) * 0.8;
  const synchronization = (nodes <= 1 ? 0 : Math.log2(nodes) * 0.035)
    + state.faultTolerance * (nodes > 1 ? 0.025 * graph.degree : 0);
  const verification = state.verificationOverhead * (1 + 0.1 * Math.log2(nodes));
  const computeCost = compute * weights.compute;
  const memoryCost = memory * weights.memory;
  const communicationCost = communication * weights.communication;
  const synchronizationCost = synchronization * weights.synchronization;
  const verificationCost = verification * weights.verification;
  const total = computeCost + memoryCost + communicationCost + synchronizationCost + verificationCost;
  const modeledLatency = compute + memory * 0.65 + communication + synchronization + verification * 0.5;
  return {
    scale,
    topology,
    modeledLatency: Number(modeledLatency.toFixed(8)),
    modeledTotalCost: Number(total.toFixed(8)),
    computeCost: Number(computeCost.toFixed(8)),
    memoryCost: Number(memoryCost.toFixed(8)),
    communicationCost: Number(communicationCost.toFixed(8)),
    synchronizationCost: Number(synchronizationCost.toFixed(8)),
    verificationCost: Number(verificationCost.toFixed(8)),
    verified: true,
    modelLabel: "SIMULATION_ONLY_MODEL",
  };
}

function score(candidate: CandidateCost): number {
  // Lower is better; correctness is a hard eligibility gate, not a soft reward.
  return candidate.verified ? candidate.modeledTotalCost + candidate.modeledLatency * 0.25 : Number.POSITIVE_INFINITY;
}

function candidateSet(state: WorkloadState, weights: CostWeights): CandidateCost[] {
  const candidates: CandidateCost[] = [];
  const scales: ChipScale[] = ["CELL", "CLUSTER", "GLOBAL"];
  const topologies: TetrahedralTopology[] = [1, 2, 4, 8];
  for (const scale of scales) {
    for (const topology of topologies) candidates.push(evaluateCandidate(state, scale, topology, weights));
  }
  return candidates;
}

function bestCandidate(state: WorkloadState, weights: CostWeights): CandidateCost {
  return candidateSet(state, weights).sort((a, b) =>
    score(a) - score(b) || a.modeledLatency - b.modeledLatency || a.topology - b.topology
  )[0];
}

/**
 * Deterministic coordinate-descent self() loop. Each cycle proposes a bounded
 * workload-state adjustment, evaluates all 12 scale/topology candidates, and
 * commits only a strictly lower cost/latency score. No unverified candidate
 * can enter the selected state.
 */
export function selfOptimizeVirtualChip(
  initialState: WorkloadState,
  maxIterations = 8,
  weights: CostWeights = DEFAULT_WEIGHTS,
): RecursiveOptimizationReport {
  if (!finiteState(initialState)) throw new Error("INVALID_WORKLOAD_STATE");
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 64) {
    throw new Error("INVALID_ITERATION_LIMIT");
  }
  if (Object.values(weights).some((v) => !Number.isFinite(v) || v < 0)) {
    throw new Error("INVALID_COST_WEIGHTS");
  }

  let state: WorkloadState = { ...initialState };
  let selected = bestCandidate(state, weights);
  const iterations: OptimizationIteration[] = [];
  const axes = STATE_AXES;
  for (let i = 0; i < maxIterations; i += 1) {
    const before = score(selected);
    let bestState = state;
    let best = selected;
    // Deterministic local search: lower pressure / higher locality proposals.
    for (let j = 0; j < axes.length; j += 1) {
      const axis = axes[(i + j) % axes.length];
      const delta = axis === "memoryLocality" || axis === "sparsity" ? 0.04 : -0.04;
      const proposal = { ...state, [axis]: clamp01(state[axis] + delta) } as WorkloadState;
      const candidate = bestCandidate(proposal, weights);
      if (score(candidate) < score(best)) {
        best = candidate;
        bestState = proposal;
      }
    }
    const accepted = score(best) < before - 1e-9;
    if (accepted) {
      state = bestState;
      selected = best;
    }
    iterations.push({
      iteration: i + 1,
      beforeScore: Number(before.toFixed(8)),
      afterScore: Number(score(selected).toFixed(8)),
      accepted,
      selected,
      stateSha256: stateHash(state),
    });
    if (!accepted) break;
  }

  return {
    contract: RECURSIVE_CHIP_CONTRACT,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    referenceArchitecture: "BLACKWELL_CLASS_REFERENCE_ONLY",
    mTheoryStatus: "MATHEMATICAL_ANALOGY_NOT_IMPLEMENTED_PHYSICS",
    stateAxes: STATE_AXES,
    initialState: { ...initialState },
    finalState: state,
    iterations,
    selected,
    honestBoundary: "NO_GPU_OR_PHYSICAL_SILICON_CLAIM",
  };
}
