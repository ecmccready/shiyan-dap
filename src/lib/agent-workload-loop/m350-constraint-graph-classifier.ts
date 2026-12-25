/**
 * M350 Computational Constraint Graph & Bottleneck Classifier
 * (PR 3 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * Loop stage: Intake (M348) -> Constraint Discovery (M349) -> **Constraint Graph & Bottleneck
 * Classification (M350)** -> Strategy Selection -> Recursive Verified Improvement.
 *
 * Converts normalized CPU_LIVE constraint-probe observations into a structured Computational
 * Constraint Graph whose five nodes are the conserved M328 cost terms
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 * mapped to compute, memory, network_ipc, coordination, overhead_spawn. Cost units are integer
 * micro-cost units, so cost conservation and the share sum are checked with exact integer
 * arithmetic (conservationResidual === 0, zero tolerance for drift).
 *
 * Independent mergeability: the still-open M348 and M349 modules are NOT imported. The four
 * canonical profiles are referenced by identifier only, and the normalized reference
 * observations are sealed EXAMPLE_REFERENCE values (not customer measurements). M328
 * (system value ledger) and M331 (regime calibration analysis) are live-imported from
 * origin/main. The M331 global guard stays LOO_CV_CRITERIA_NOT_PASSED_BLOCKED and no graph
 * can unlock it (cannotUnlockGlobalGate: true).
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. Physical chip NOT_ESTABLISHED. Pure and deterministic:
 * no clock, no randomness, no I/O.
 */
import {
  M328_COST_COMPONENTS,
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  evaluateFabricValueEntry,
  sha256Hex as m328Sha256Hex,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
  type FabricCostComponent,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  M331_GLOBAL_GUARD_STATUS,
  M331_REGIME_ASSIGNMENTS,
  M331_REGIME_IDS,
  buildM331RegimeCalibrationReport,
  type WorkloadRegimeId,
} from "../distributed-fabric/m331-regime-calibration-analysis";

export const M350_CONTRACT = "aethel.agent-workload-loop.m350-constraint-graph-classifier/1" as const;
export const M350_MILESTONE = "M350" as const;
export const M350_PR_POSITION = "PR 3 of 20" as const;
export const M350_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M350_LOOP_STAGE = "CONSTRAINT_GRAPH_BOTTLENECK_CLASSIFICATION" as const;
export const M350_UPSTREAM_STAGES =
  "M348 Agent-Acquired Distributed Workload Intake and M349 CPU_LIVE Constraint Discovery Probe (referenced by identifier only; not imported)" as const;
export const M350_REFERENCE_OBSERVATION_LABEL = "EXAMPLE_REFERENCE_NORMALIZED_CPU_LIVE_OBSERVATION" as const;
export const M350_COST_UNIT = "INTEGER_MICRO_COST_UNITS" as const;
export const M350_LOO_CV_GATE_STATUS = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" as const;
export const M350_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts",
  "scripts/check-m350-constraint-graph-classifier.ts",
]);

export const M350_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  measurementLabel: "NORMALIZED_REFERENCE_OBSERVATION_NOT_CUSTOMER_DATA",
} as const);

export type M350HonestyBlock = typeof M350_HONESTY;

export const M350_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (M328 implementations, live-imported)
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}

export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Graph vocabulary
// ---------------------------------------------------------------------------

export type ConstraintTermId = "compute" | "memory" | "network_ipc" | "coordination" | "overhead_spawn";

export const M350_TERM_IDS: readonly ConstraintTermId[] = Object.freeze([
  "compute",
  "memory",
  "network_ipc",
  "coordination",
  "overhead_spawn",
]);

/** Mapping from M350 graph terms to the five conserved M328 cost components. */
export const M350_TERM_TO_M328_COMPONENT: Readonly<Record<ConstraintTermId, FabricCostComponent>> = Object.freeze({
  compute: "compute",
  memory: "memory",
  network_ipc: "network",
  coordination: "coordination",
  overhead_spawn: "overhead",
});

export type BottleneckClass =
  | "COMPUTE_BOUND"
  | "MEMORY_STRIDE_BOUND"
  | "COORDINATION_BARRIER_BOUND"
  | "IPC_TRANSPORT_BOUND"
  | "SPAWN_OVERHEAD_BOUND";

export const M350_BOTTLENECK_CLASSES: readonly BottleneckClass[] = Object.freeze([
  "COMPUTE_BOUND",
  "MEMORY_STRIDE_BOUND",
  "COORDINATION_BARRIER_BOUND",
  "IPC_TRANSPORT_BOUND",
  "SPAWN_OVERHEAD_BOUND",
]);

export const M350_TERM_TO_BOTTLENECK: Readonly<Record<ConstraintTermId, BottleneckClass>> = Object.freeze({
  compute: "COMPUTE_BOUND",
  memory: "MEMORY_STRIDE_BOUND",
  network_ipc: "IPC_TRANSPORT_BOUND",
  coordination: "COORDINATION_BARRIER_BOUND",
  overhead_spawn: "SPAWN_OVERHEAD_BOUND",
});

export type M350ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export type M350WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export interface M350ProfileDescriptor {
  readonly profileId: M350ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M350WorkloadKind;
  readonly m331RegimeId: WorkloadRegimeId;
  readonly m331RegimeRationale: string;
}

export const M350_PROFILE_DESCRIPTORS: readonly M350ProfileDescriptor[] = Object.freeze([
  Object.freeze({
    profileId: "compute_heavy_reduction",
    intakeWorkloadId: "wl-agent-reduction-bucket-262144",
    workloadKind: "partitioned_reduction",
    m331RegimeId: "dense_numeric_spectral",
    m331RegimeRationale: "Partitioned integer reduction is dense arithmetic over a contiguous numeric buffer.",
  }),
  Object.freeze({
    profileId: "memory_stride_kernel",
    intakeWorkloadId: "wl-market-stride-gather-131072",
    workloadKind: "stride_memory_kernel",
    m331RegimeId: "memory_interconnect_modeled",
    m331RegimeRationale: "Strided gather is dominated by CPU cache and main-memory data movement.",
  }),
  Object.freeze({
    profileId: "barrier_heavy_stencil",
    intakeWorkloadId: "wl-partner-barrier-stencil-65536",
    workloadKind: "iterative_barrier_stencil",
    m331RegimeId: "memory_interconnect_modeled",
    m331RegimeRationale: "Iterative stencil exchanges neighbour state across worker barriers (CPU_LIVE worker coordination).",
  }),
  Object.freeze({
    profileId: "mixed_pipeline_transform",
    intakeWorkloadId: "wl-workspace-a-pipeline-transform-98304",
    workloadKind: "pipeline_transform",
    m331RegimeId: "streaming_codec_compression",
    m331RegimeRationale: "Pipeline transform streams every element through successive stages, like a streaming codec scan.",
  }),
] as const);

export interface NormalizedCostUnits {
  readonly compute: number;
  readonly memory: number;
  readonly network_ipc: number;
  readonly coordination: number;
  readonly overhead_spawn: number;
}

/** Normalized CPU_LIVE constraint-probe observation (integer micro-cost units per term). */
export interface NormalizedConstraintObservation {
  readonly profileId: M350ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M350WorkloadKind;
  readonly substrate: "CPU_LIVE";
  readonly parityVerified: true;
  readonly observationLabel: typeof M350_REFERENCE_OBSERVATION_LABEL;
  readonly costUnit: typeof M350_COST_UNIT;
  readonly costUnits: NormalizedCostUnits;
  readonly declaredTotalCostUnits: number;
  readonly verifiedUsefulComputation: number;
  readonly availableCpuLiveWorkers: number;
}

/**
 * Sealed normalized reference observations for the four canonical agent-acquired profiles.
 * Integer micro-cost units; each profile has a distinct dominant term.
 */
export const M350_REFERENCE_OBSERVATIONS: readonly NormalizedConstraintObservation[] = Object.freeze([
  Object.freeze({
    profileId: "compute_heavy_reduction",
    intakeWorkloadId: "wl-agent-reduction-bucket-262144",
    workloadKind: "partitioned_reduction",
    substrate: "CPU_LIVE",
    parityVerified: true,
    observationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    costUnit: M350_COST_UNIT,
    costUnits: Object.freeze({ compute: 6400, memory: 1600, network_ipc: 800, coordination: 800, overhead_spawn: 400 }),
    declaredTotalCostUnits: 10000,
    verifiedUsefulComputation: 9600,
    availableCpuLiveWorkers: 4,
  }),
  Object.freeze({
    profileId: "memory_stride_kernel",
    intakeWorkloadId: "wl-market-stride-gather-131072",
    workloadKind: "stride_memory_kernel",
    substrate: "CPU_LIVE",
    parityVerified: true,
    observationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    costUnit: M350_COST_UNIT,
    costUnits: Object.freeze({ compute: 1600, memory: 5600, network_ipc: 800, coordination: 1200, overhead_spawn: 800 }),
    declaredTotalCostUnits: 10000,
    verifiedUsefulComputation: 7200,
    availableCpuLiveWorkers: 4,
  }),
  Object.freeze({
    profileId: "barrier_heavy_stencil",
    intakeWorkloadId: "wl-partner-barrier-stencil-65536",
    workloadKind: "iterative_barrier_stencil",
    substrate: "CPU_LIVE",
    parityVerified: true,
    observationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    costUnit: M350_COST_UNIT,
    costUnits: Object.freeze({ compute: 1200, memory: 1600, network_ipc: 800, coordination: 5200, overhead_spawn: 1200 }),
    declaredTotalCostUnits: 10000,
    verifiedUsefulComputation: 6400,
    availableCpuLiveWorkers: 4,
  }),
  Object.freeze({
    profileId: "mixed_pipeline_transform",
    intakeWorkloadId: "wl-workspace-a-pipeline-transform-98304",
    workloadKind: "pipeline_transform",
    substrate: "CPU_LIVE",
    parityVerified: true,
    observationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    costUnit: M350_COST_UNIT,
    costUnits: Object.freeze({ compute: 1600, memory: 2000, network_ipc: 4000, coordination: 1200, overhead_spawn: 1200 }),
    declaredTotalCostUnits: 10000,
    verifiedUsefulComputation: 8000,
    availableCpuLiveWorkers: 4,
  }),
] as const);

// ---------------------------------------------------------------------------
// Graph types
// ---------------------------------------------------------------------------

export interface ConstraintGraphNode {
  readonly termId: ConstraintTermId;
  readonly m328Component: FabricCostComponent;
  readonly costUnits: number;
  readonly costShare: number;
}

export type CouplingEdgeId =
  | "overhead_spawn->coordination"
  | "coordination->compute"
  | "memory->compute"
  | "network_ipc->coordination";

export interface ConstraintCouplingEdge {
  readonly edgeId: CouplingEdgeId;
  readonly from: ConstraintTermId;
  readonly to: ConstraintTermId;
  readonly weight: number;
  readonly basis: string;
}

export const M350_COUPLING_EDGES: readonly { readonly from: ConstraintTermId; readonly to: ConstraintTermId; readonly basis: string }[] =
  Object.freeze([
    Object.freeze({
      from: "overhead_spawn",
      to: "coordination",
      basis: "Spawn overhead share relative to spawn plus coordination cost: cold worker start delays the first coordinated round.",
    }),
    Object.freeze({
      from: "coordination",
      to: "compute",
      basis: "Coordination share relative to coordination plus compute cost: barrier waits stall useful compute.",
    }),
    Object.freeze({
      from: "memory",
      to: "compute",
      basis: "Memory share relative to memory plus compute cost: stride data movement starves arithmetic.",
    }),
    Object.freeze({
      from: "network_ipc",
      to: "coordination",
      basis: "IPC transport share relative to IPC plus coordination cost: message transport extends each coordination round.",
    }),
  ] as const);

export interface WorkerCountEnvelope {
  readonly minRecommendedWorkers: number;
  readonly maxRecommendedWorkers: number;
  readonly warmPoolRequired: boolean;
  readonly availableCpuLiveWorkers: number;
  readonly rule: string;
}

export interface M331RegimeLink {
  readonly regimeId: WorkloadRegimeId;
  readonly regimeRationale: string;
  readonly regimeKnownToM331: boolean;
  readonly m331ClassIdsInRegime: readonly string[];
  readonly m331Contract: string;
  readonly m331RegimeCalibrationManifestSha256: string;
  readonly m331GlobalCalibrationStatus: string;
  readonly looCvGateStatus: typeof M350_LOO_CV_GATE_STATUS;
  readonly cannotUnlockGlobalGate: true;
  readonly regimeLinkIsInformationalOnly: true;
}

export interface M328LedgerLink {
  readonly formula: typeof M328_FORMULA;
  readonly m328EntryAccepted: boolean;
  readonly m328TotalCostUnits: number;
  readonly m328ConservationResidual: number;
  readonly m328SystemValue: number;
  readonly m328DominantCostComponent: FabricCostComponent;
  readonly m328CostComponents: readonly FabricCostComponent[];
}

export interface ComputationalConstraintGraph extends M350HonestyBlock {
  readonly contract: typeof M350_CONTRACT;
  readonly milestone: typeof M350_MILESTONE;
  readonly loopStage: typeof M350_LOOP_STAGE;
  readonly profileId: M350ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M350WorkloadKind;
  readonly observationLabel: typeof M350_REFERENCE_OBSERVATION_LABEL;
  readonly costUnit: typeof M350_COST_UNIT;
  readonly nodes: readonly ConstraintGraphNode[];
  readonly edges: readonly ConstraintCouplingEdge[];
  readonly totalCostUnits: number;
  readonly declaredTotalCostUnits: number;
  readonly costConservationResidualUnits: number;
  readonly shareSum: number;
  readonly shareSumResidual: number;
  readonly conservationResidual: number;
  readonly verifiedUsefulComputation: number;
  readonly systemValue: number;
  readonly dominantTerm: ConstraintTermId;
  readonly secondaryTerm: ConstraintTermId;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly workerEnvelope: WorkerCountEnvelope;
  readonly m328: M328LedgerLink;
  readonly m331: M331RegimeLink;
  readonly graphSha256: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isPositiveSafeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function isNonNegativeSafeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

function termUnits(units: NormalizedCostUnits, t: ConstraintTermId): number {
  return units[t];
}

/** Descending cost order; ties broken by canonical term order for determinism. */
export function rankTermsByCost(units: NormalizedCostUnits): ConstraintTermId[] {
  return [...M350_TERM_IDS].sort((a, b) => {
    const d = termUnits(units, b) - termUnits(units, a);
    if (d !== 0) return d;
    return M350_TERM_IDS.indexOf(a) - M350_TERM_IDS.indexOf(b);
  });
}

export function couplingWeight(units: NormalizedCostUnits, from: ConstraintTermId, to: ConstraintTermId): number {
  const a = termUnits(units, from);
  const b = termUnits(units, to);
  return a + b === 0 ? 0 : a / (a + b);
}

export function deriveWorkerEnvelope(dominant: BottleneckClass, available: number): WorkerCountEnvelope {
  const cap = Math.max(1, Math.floor(available));
  switch (dominant) {
    case "COMPUTE_BOUND":
      return {
        minRecommendedWorkers: Math.min(2, cap),
        maxRecommendedWorkers: cap,
        warmPoolRequired: false,
        availableCpuLiveWorkers: cap,
        rule: "COMPUTE_BOUND: scale across all available CPU_LIVE workers; cold spawn amortized by arithmetic.",
      };
    case "MEMORY_STRIDE_BOUND":
      return {
        minRecommendedWorkers: 1,
        maxRecommendedWorkers: Math.max(1, Math.min(cap, Math.ceil(cap / 2))),
        warmPoolRequired: false,
        availableCpuLiveWorkers: cap,
        rule: "MEMORY_STRIDE_BOUND: cap workers at half the available CPU_LIVE workers to limit memory-bandwidth contention.",
      };
    case "COORDINATION_BARRIER_BOUND":
      return {
        minRecommendedWorkers: Math.min(2, cap),
        maxRecommendedWorkers: Math.max(Math.min(2, cap), Math.min(cap, Math.ceil(cap / 2))),
        warmPoolRequired: true,
        availableCpuLiveWorkers: cap,
        rule: "COORDINATION_BARRIER_BOUND: keep the worker count small and reuse a warm pool so barrier rounds are not multiplied.",
      };
    case "IPC_TRANSPORT_BOUND":
      return {
        minRecommendedWorkers: Math.min(2, cap),
        maxRecommendedWorkers: Math.max(Math.min(2, cap), Math.min(cap, cap - 1)),
        warmPoolRequired: true,
        availableCpuLiveWorkers: cap,
        rule: "IPC_TRANSPORT_BOUND: leave one CPU_LIVE worker of headroom and reuse a warm pool to bound message transport.",
      };
    case "SPAWN_OVERHEAD_BOUND":
      return {
        minRecommendedWorkers: 1,
        maxRecommendedWorkers: Math.max(1, Math.min(cap, Math.ceil(cap / 2))),
        warmPoolRequired: true,
        availableCpuLiveWorkers: cap,
        rule: "SPAWN_OVERHEAD_BOUND: a warm persistent pool is required; avoid repeated cold worker spawn.",
      };
  }
}

function toM328Breakdown(units: NormalizedCostUnits): FabricCostBreakdown {
  return {
    computeCostUnits: units.compute,
    memoryCostUnits: units.memory,
    networkCostUnits: units.network_ipc,
    coordinationCostUnits: units.coordination,
    overheadCostUnits: units.overhead_spawn,
  };
}

// ---------------------------------------------------------------------------
// M331 live regime context
// ---------------------------------------------------------------------------

export interface M331LiveContext {
  readonly m331Contract: string;
  readonly m331RegimeCalibrationManifestSha256: string;
  readonly globalCalibrationStatus: string;
  readonly globalGuardPreserved: boolean;
  readonly regimeIds: readonly WorkloadRegimeId[];
  readonly classIdsByRegime: Readonly<Record<WorkloadRegimeId, readonly string[]>>;
}

export async function loadM331LiveContext(): Promise<M331LiveContext> {
  const report = await buildM331RegimeCalibrationReport();
  const classIdsByRegime = {} as Record<WorkloadRegimeId, string[]>;
  for (const id of M331_REGIME_IDS) classIdsByRegime[id] = [];
  for (const a of M331_REGIME_ASSIGNMENTS) classIdsByRegime[a.regimeId].push(a.classId);
  return {
    m331Contract: report.contract,
    m331RegimeCalibrationManifestSha256: report.m331RegimeCalibrationManifestSha256,
    globalCalibrationStatus: report.m311.globalCalibrationStatus,
    globalGuardPreserved:
      report.m311.globalCalibrationStatus === M331_GLOBAL_GUARD_STATUS &&
      M331_GLOBAL_GUARD_STATUS === M350_LOO_CV_GATE_STATUS &&
      report.m311.globalGuardOverridden === false,
    regimeIds: M331_REGIME_IDS,
    classIdsByRegime,
  };
}

// ---------------------------------------------------------------------------
// Observation validation + graph construction
// ---------------------------------------------------------------------------

export type M350ObservationRejectionCode =
  | "REJECTED_MALFORMED_OBSERVATION"
  | "REJECTED_UNKNOWN_PROFILE"
  | "REJECTED_PROFILE_IDENTIFIER_MISMATCH"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_PARITY_NOT_VERIFIED"
  | "REJECTED_MALFORMED_COST_UNITS"
  | "REJECTED_NON_INTEGER_COST_UNITS"
  | "REJECTED_NEGATIVE_COST_UNITS"
  | "REJECTED_ZERO_TOTAL_COST"
  | "REJECTED_COST_CONSERVATION_MISMATCH"
  | "REJECTED_INVALID_USEFUL_COMPUTATION"
  | "REJECTED_INVALID_WORKER_CAPACITY"
  | "REJECTED_M331_GLOBAL_GUARD_NOT_PRESERVED";

export type ConstraintGraphBuildResult =
  | { ok: true; graph: ComputationalConstraintGraph }
  | { ok: false; rejectionCodes: M350ObservationRejectionCode[] };

export function validateNormalizedObservation(input: unknown): M350ObservationRejectionCode[] {
  const codes: M350ObservationRejectionCode[] = [];
  const add = (c: M350ObservationRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(input)) return ["REJECTED_MALFORMED_OBSERVATION"];
  const desc = M350_PROFILE_DESCRIPTORS.find((d) => d.profileId === input.profileId);
  if (!desc) add("REJECTED_UNKNOWN_PROFILE");
  else if (input.intakeWorkloadId !== desc.intakeWorkloadId || input.workloadKind !== desc.workloadKind) {
    add("REJECTED_PROFILE_IDENTIFIER_MISMATCH");
  }
  if (input.substrate !== "CPU_LIVE") add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (input.parityVerified !== true) add("REJECTED_PARITY_NOT_VERIFIED");
  const units = input.costUnits;
  if (!isRecord(units)) {
    add("REJECTED_MALFORMED_COST_UNITS");
  } else {
    let sum = 0;
    for (const t of M350_TERM_IDS) {
      const v = units[t];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        add("REJECTED_MALFORMED_COST_UNITS");
        continue;
      }
      if (!Number.isSafeInteger(v)) add("REJECTED_NON_INTEGER_COST_UNITS");
      if (v < 0) add("REJECTED_NEGATIVE_COST_UNITS");
      sum += v;
    }
    const declared = input.declaredTotalCostUnits;
    if (!isPositiveSafeInteger(declared)) add("REJECTED_COST_CONSERVATION_MISMATCH");
    else if (sum !== declared) add("REJECTED_COST_CONSERVATION_MISMATCH");
    if (!(sum > 0)) add("REJECTED_ZERO_TOTAL_COST");
  }
  const useful = input.verifiedUsefulComputation;
  if (typeof useful !== "number" || !Number.isFinite(useful) || !(useful > 0)) add("REJECTED_INVALID_USEFUL_COMPUTATION");
  if (!isPositiveSafeInteger(input.availableCpuLiveWorkers)) add("REJECTED_INVALID_WORKER_CAPACITY");
  return codes;
}

export function buildConstraintGraph(observation: unknown, m331: M331LiveContext): ConstraintGraphBuildResult {
  const codes = validateNormalizedObservation(observation);
  if (!m331.globalGuardPreserved) codes.push("REJECTED_M331_GLOBAL_GUARD_NOT_PRESERVED");
  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  const obs = observation as NormalizedConstraintObservation;
  const desc = M350_PROFILE_DESCRIPTORS.find((d) => d.profileId === obs.profileId);
  if (!desc) return { ok: false, rejectionCodes: ["REJECTED_UNKNOWN_PROFILE"] };
  const units = obs.costUnits;
  const total = M350_TERM_IDS.reduce((a, t) => a + termUnits(units, t), 0);

  const nodes: ConstraintGraphNode[] = M350_TERM_IDS.map((t) => ({
    termId: t,
    m328Component: M350_TERM_TO_M328_COMPONENT[t],
    costUnits: termUnits(units, t),
    costShare: termUnits(units, t) / total,
  }));
  const edges: ConstraintCouplingEdge[] = M350_COUPLING_EDGES.map((e) => ({
    edgeId: (e.from + "->" + e.to) as CouplingEdgeId,
    from: e.from,
    to: e.to,
    weight: couplingWeight(units, e.from, e.to),
    basis: e.basis,
  }));

  const ranked = rankTermsByCost(units);
  const dominantTerm = ranked[0];
  const secondaryTerm = ranked[1];
  const dominantBottleneck = M350_TERM_TO_BOTTLENECK[dominantTerm];

  const breakdown = toM328Breakdown(units);
  const m328Eval = evaluateFabricValueEntry({
    entryId: "m350-constraint-graph-" + obs.profileId,
    workloadId: obs.intakeWorkloadId,
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: obs.verifiedUsefulComputation,
    costBreakdown: breakdown,
    totalCostUnits: obs.declaredTotalCostUnits,
  });
  const shareSum = nodes.reduce((a, n) => a + n.costShare, 0);
  const shareSumResidual = shareSum - 1;
  const costConservationResidualUnits = total - obs.declaredTotalCostUnits;

  const body = {
    ...M350_HONESTY,
    contract: M350_CONTRACT,
    milestone: M350_MILESTONE,
    loopStage: M350_LOOP_STAGE,
    profileId: obs.profileId,
    intakeWorkloadId: obs.intakeWorkloadId,
    workloadKind: obs.workloadKind,
    observationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    costUnit: M350_COST_UNIT,
    nodes,
    edges,
    totalCostUnits: total,
    declaredTotalCostUnits: obs.declaredTotalCostUnits,
    costConservationResidualUnits,
    shareSum,
    shareSumResidual,
    conservationResidual: Math.abs(costConservationResidualUnits) + Math.abs(shareSumResidual),
    verifiedUsefulComputation: obs.verifiedUsefulComputation,
    systemValue: obs.verifiedUsefulComputation / total,
    dominantTerm,
    secondaryTerm,
    dominantBottleneck,
    secondaryBottleneck: M350_TERM_TO_BOTTLENECK[secondaryTerm],
    workerEnvelope: deriveWorkerEnvelope(dominantBottleneck, obs.availableCpuLiveWorkers),
    m328: {
      formula: M328_FORMULA,
      m328EntryAccepted: m328Eval.ok,
      m328TotalCostUnits: sumFabricCostBreakdown(breakdown),
      m328ConservationResidual: m328Eval.ok ? m328Eval.entry.conservationResidual : Number.NaN,
      m328SystemValue: m328Eval.ok ? m328Eval.entry.systemValue : Number.NaN,
      m328DominantCostComponent: m328Eval.ok ? m328Eval.entry.dominantCostComponent : ("compute" as FabricCostComponent),
      m328CostComponents: M328_COST_COMPONENTS,
    },
    m331: {
      regimeId: desc.m331RegimeId,
      regimeRationale: desc.m331RegimeRationale,
      regimeKnownToM331: m331.regimeIds.includes(desc.m331RegimeId),
      m331ClassIdsInRegime: [...m331.classIdsByRegime[desc.m331RegimeId]],
      m331Contract: m331.m331Contract,
      m331RegimeCalibrationManifestSha256: m331.m331RegimeCalibrationManifestSha256,
      m331GlobalCalibrationStatus: m331.globalCalibrationStatus,
      looCvGateStatus: M350_LOO_CV_GATE_STATUS,
      cannotUnlockGlobalGate: true as const,
      regimeLinkIsInformationalOnly: true as const,
    },
  };
  return { ok: true, graph: { ...body, graphSha256: canonicalSha256(body) } };
}

// ---------------------------------------------------------------------------
// Fail-closed graph validator
// ---------------------------------------------------------------------------

export type M350GraphRejectionCode =
  | "REJECTED_MALFORMED_GRAPH"
  | "REJECTED_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_PROFILE"
  | "REJECTED_PROFILE_IDENTIFIER_MISMATCH"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_FABRICATED_ACCELERATOR_CLAIM"
  | "REJECTED_DISHONEST_STATUS_FIELD"
  | "REJECTED_CPU_GATE_OVERRIDE"
  | "REJECTED_MALFORMED_NODES"
  | "REJECTED_INVALID_COST_UNITS"
  | "REJECTED_INVALID_SHARE"
  | "REJECTED_SHARE_COST_MISMATCH"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_MALFORMED_EDGES"
  | "REJECTED_INVALID_COUPLING_WEIGHT"
  | "REJECTED_COUPLING_WEIGHT_MISMATCH"
  | "REJECTED_DOMINANT_BOTTLENECK_MISMATCH"
  | "REJECTED_SECONDARY_BOTTLENECK_MISMATCH"
  | "REJECTED_INVALID_WORKER_ENVELOPE"
  | "REJECTED_M328_LEDGER_MISMATCH"
  | "REJECTED_M331_REGIME_MISMATCH"
  | "REJECTED_LOO_CV_GATE_STATUS_MISMATCH"
  | "REJECTED_CANNOT_UNLOCK_GLOBAL_GATE_NOT_TRUE"
  | "REJECTED_INVALID_SYSTEM_VALUE"
  | "REJECTED_FORGED_DIGEST";

export type ConstraintGraphValidation =
  | { accepted: true; rejectionCodes: [] ; graphSha256: string }
  | { accepted: false; rejectionCodes: M350GraphRejectionCode[] };

const HONESTY_ACCELERATOR_KEYS: readonly string[] = ["gpuTpuStatus", "hbmStatus", "rdmaStatus"];

const FABRICATED_CLAIM = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|NVLINK|PHYSICAL_CHIP_LIVE|SILICON_LIVE)/i;

function scanFabricatedClaims(v: unknown, pathLabel: string, hits: string[]): void {
  if (typeof v === "string") {
    if (FABRICATED_CLAIM.test(v) && !/NOT_AVAILABLE/.test(v)) hits.push(pathLabel);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanFabricatedClaims(x, pathLabel + "[" + i + "]", hits));
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      if (FABRICATED_CLAIM.test(k) && !HONESTY_ACCELERATOR_KEYS.includes(k)) hits.push(pathLabel + "." + k);
      scanFabricatedClaims(v[k], pathLabel + "." + k, hits);
    }
  }
}

export function validateConstraintGraph(graph: unknown): ConstraintGraphValidation {
  const codes: M350GraphRejectionCode[] = [];
  const add = (c: M350GraphRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(graph)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_GRAPH"] };

  if (graph.contract !== M350_CONTRACT || graph.milestone !== M350_MILESTONE) add("REJECTED_CONTRACT_MISMATCH");
  const desc = M350_PROFILE_DESCRIPTORS.find((d) => d.profileId === graph.profileId);
  if (!desc) add("REJECTED_UNKNOWN_PROFILE");
  else if (graph.intakeWorkloadId !== desc.intakeWorkloadId || graph.workloadKind !== desc.workloadKind) {
    add("REJECTED_PROFILE_IDENTIFIER_MISMATCH");
  }

  if (graph.substrate !== "CPU_LIVE" || graph.substrateStatus !== "CPU_LIVE_SOLE_LIVE") add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  const hits: string[] = [];
  scanFabricatedClaims(graph, "graph", hits);
  if (hits.length > 0) add("REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  if (
    graph.gpuTpuStatus !== "NOT_AVAILABLE" ||
    graph.hbmStatus !== "NOT_AVAILABLE" ||
    graph.rdmaStatus !== "NOT_AVAILABLE" ||
    graph.virtualSiliconStatus !== "SIMULATION_ONLY" ||
    graph.virtualSiliconEvidenceOnly !== true ||
    graph.cpuLiveAlwaysGoverns !== true ||
    graph.physicalChipStatus !== "NOT_ESTABLISHED" ||
    graph.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    graph.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    graph.claimedAchievedSavings !== false ||
    graph.physicalBoardStatus !== "needs real board"
  ) {
    add("REJECTED_DISHONEST_STATUS_FIELD");
  }
  if (graph.canOverrideCpuGate !== false) add("REJECTED_CPU_GATE_OVERRIDE");

  // Nodes and conservation
  let units: NormalizedCostUnits | null = null;
  const rawNodes = graph.nodes;
  if (!Array.isArray(rawNodes) || rawNodes.length !== M350_TERM_IDS.length) {
    add("REJECTED_MALFORMED_NODES");
  } else {
    const collected: Record<ConstraintTermId, number> = { compute: 0, memory: 0, network_ipc: 0, coordination: 0, overhead_spawn: 0 };
    let unitsOk = true;
    let shareFloatSum = 0;
    let sharesOk = true;
    rawNodes.forEach((n: unknown, i: number) => {
      const expectedTerm = M350_TERM_IDS[i];
      if (!isRecord(n) || n.termId !== expectedTerm || n.m328Component !== M350_TERM_TO_M328_COMPONENT[expectedTerm]) {
        add("REJECTED_MALFORMED_NODES");
        unitsOk = false;
        sharesOk = false;
        return;
      }
      const c = n.costUnits;
      if (!isNonNegativeSafeInteger(c)) {
        add("REJECTED_INVALID_COST_UNITS");
        unitsOk = false;
      } else {
        collected[expectedTerm] = c;
      }
      const s = n.costShare;
      if (typeof s !== "number" || !Number.isFinite(s) || s < 0 || s > 1) {
        add("REJECTED_INVALID_SHARE");
        sharesOk = false;
      } else {
        shareFloatSum += s;
      }
    });
    const total = typeof graph.totalCostUnits === "number" ? graph.totalCostUnits : Number.NaN;
    const declared = typeof graph.declaredTotalCostUnits === "number" ? graph.declaredTotalCostUnits : Number.NaN;
    if (unitsOk) {
      const sum = M350_TERM_IDS.reduce((a, t) => a + collected[t], 0);
      if (!(sum > 0) || !isPositiveSafeInteger(total) || !isPositiveSafeInteger(declared)) {
        add("REJECTED_INVALID_COST_UNITS");
        unitsOk = false;
      } else if (sum !== total || sum !== declared || graph.costConservationResidualUnits !== 0) {
        add("REJECTED_NONZERO_CONSERVATION_RESIDUAL");
      }
      if (unitsOk) units = { ...collected };
    }
    if (sharesOk && unitsOk && units) {
      const sum = total;
      for (let i = 0; i < rawNodes.length; i++) {
        const n = rawNodes[i] as Record<string, unknown>;
        if (n.costShare !== collected[M350_TERM_IDS[i]] / sum) add("REJECTED_SHARE_COST_MISMATCH");
      }
      if (shareFloatSum !== 1 || graph.shareSum !== 1 || graph.shareSumResidual !== 0 || graph.conservationResidual !== 0) {
        add("REJECTED_NONZERO_CONSERVATION_RESIDUAL");
      }
    } else if (graph.conservationResidual !== 0) {
      add("REJECTED_NONZERO_CONSERVATION_RESIDUAL");
    }
  }

  // Edges
  const rawEdges = graph.edges;
  if (!Array.isArray(rawEdges) || rawEdges.length !== M350_COUPLING_EDGES.length) {
    add("REJECTED_MALFORMED_EDGES");
  } else {
    rawEdges.forEach((e: unknown, i: number) => {
      const spec = M350_COUPLING_EDGES[i];
      if (!isRecord(e) || e.from !== spec.from || e.to !== spec.to || e.edgeId !== spec.from + "->" + spec.to) {
        add("REJECTED_MALFORMED_EDGES");
        return;
      }
      const w = e.weight;
      if (typeof w !== "number" || !Number.isFinite(w) || w < 0 || w > 1) {
        add("REJECTED_INVALID_COUPLING_WEIGHT");
        return;
      }
      if (units && w !== couplingWeight(units, spec.from, spec.to)) add("REJECTED_COUPLING_WEIGHT_MISMATCH");
    });
  }

  // Bottlenecks
  if (units) {
    const ranked = rankTermsByCost(units);
    if (graph.dominantTerm !== ranked[0] || graph.dominantBottleneck !== M350_TERM_TO_BOTTLENECK[ranked[0]]) {
      add("REJECTED_DOMINANT_BOTTLENECK_MISMATCH");
    }
    if (
      graph.secondaryTerm !== ranked[1] ||
      graph.secondaryBottleneck !== M350_TERM_TO_BOTTLENECK[ranked[1]] ||
      graph.secondaryBottleneck === graph.dominantBottleneck
    ) {
      add("REJECTED_SECONDARY_BOTTLENECK_MISMATCH");
    }
    if (typeof graph.dominantBottleneck === "string" && !(M350_BOTTLENECK_CLASSES as readonly string[]).includes(graph.dominantBottleneck)) {
      add("REJECTED_DOMINANT_BOTTLENECK_MISMATCH");
    }
  }

  // Worker envelope
  const env = graph.workerEnvelope;
  if (!isRecord(env)) {
    add("REJECTED_INVALID_WORKER_ENVELOPE");
  } else {
    const mn = env.minRecommendedWorkers;
    const mx = env.maxRecommendedWorkers;
    const av = env.availableCpuLiveWorkers;
    if (
      !isPositiveSafeInteger(mn) ||
      !isPositiveSafeInteger(mx) ||
      !isPositiveSafeInteger(av) ||
      mn > mx ||
      mx > av ||
      typeof env.warmPoolRequired !== "boolean"
    ) {
      add("REJECTED_INVALID_WORKER_ENVELOPE");
    } else if (units && typeof graph.dominantBottleneck === "string" && (M350_BOTTLENECK_CLASSES as readonly string[]).includes(graph.dominantBottleneck)) {
      const expected = deriveWorkerEnvelope(graph.dominantBottleneck as BottleneckClass, av);
      if (
        expected.minRecommendedWorkers !== mn ||
        expected.maxRecommendedWorkers !== mx ||
        expected.warmPoolRequired !== env.warmPoolRequired
      ) {
        add("REJECTED_INVALID_WORKER_ENVELOPE");
      }
    }
  }

  // System value
  const useful = graph.verifiedUsefulComputation;
  if (
    typeof useful !== "number" ||
    !Number.isFinite(useful) ||
    !(useful > 0) ||
    typeof graph.systemValue !== "number" ||
    !Number.isFinite(graph.systemValue) ||
    typeof graph.totalCostUnits !== "number" ||
    graph.systemValue !== useful / graph.totalCostUnits
  ) {
    add("REJECTED_INVALID_SYSTEM_VALUE");
  }

  // M328 link
  const m328 = graph.m328;
  if (!isRecord(m328) || !units) {
    add("REJECTED_M328_LEDGER_MISMATCH");
  } else {
    const re = evaluateFabricValueEntry({
      entryId: "m350-constraint-graph-" + String(graph.profileId),
      workloadId: String(graph.intakeWorkloadId),
      scaleTier: "CELL",
      provenance: "CPU_LIVE",
      verifiedUsefulComputation: useful,
      costBreakdown: toM328Breakdown(units),
      totalCostUnits: graph.declaredTotalCostUnits,
    });
    if (
      !re.ok ||
      m328.m328EntryAccepted !== true ||
      m328.m328ConservationResidual !== 0 ||
      m328.m328TotalCostUnits !== graph.totalCostUnits ||
      m328.m328SystemValue !== re.entry.systemValue ||
      m328.m328DominantCostComponent !== re.entry.dominantCostComponent ||
      (typeof graph.dominantTerm === "string" &&
        (M350_TERM_IDS as readonly string[]).includes(graph.dominantTerm) &&
        re.entry.dominantCostComponent !== M350_TERM_TO_M328_COMPONENT[graph.dominantTerm as ConstraintTermId])
    ) {
      add("REJECTED_M328_LEDGER_MISMATCH");
    }
  }

  // M331 link
  const m331 = graph.m331;
  if (!isRecord(m331)) {
    add("REJECTED_M331_REGIME_MISMATCH");
  } else {
    if (
      !desc ||
      m331.regimeId !== desc.m331RegimeId ||
      !(M331_REGIME_IDS as readonly unknown[]).includes(m331.regimeId) ||
      m331.regimeKnownToM331 !== true ||
      typeof m331.m331RegimeCalibrationManifestSha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(m331.m331RegimeCalibrationManifestSha256)
    ) {
      add("REJECTED_M331_REGIME_MISMATCH");
    }
    if (m331.looCvGateStatus !== M350_LOO_CV_GATE_STATUS || m331.m331GlobalCalibrationStatus !== M350_LOO_CV_GATE_STATUS) {
      add("REJECTED_LOO_CV_GATE_STATUS_MISMATCH");
    }
    if (m331.cannotUnlockGlobalGate !== true) add("REJECTED_CANNOT_UNLOCK_GLOBAL_GATE_NOT_TRUE");
  }

  // Digest
  const { graphSha256, ...rest } = graph;
  if (typeof graphSha256 !== "string" || graphSha256 !== canonicalSha256(rest)) add("REJECTED_FORGED_DIGEST");

  if (codes.length > 0) return { accepted: false, rejectionCodes: codes };
  return { accepted: true, rejectionCodes: [], graphSha256: graphSha256 as string };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M350ConstraintGraphManifestBody {
  readonly contract: typeof M350_CONTRACT;
  readonly milestone: typeof M350_MILESTONE;
  readonly prPosition: typeof M350_PR_POSITION;
  readonly sequence: typeof M350_SEQUENCE;
  readonly loopStage: typeof M350_LOOP_STAGE;
  readonly upstreamStages: typeof M350_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: typeof M328_FORMULA;
  readonly termIds: readonly ConstraintTermId[];
  readonly bottleneckClasses: readonly BottleneckClass[];
  readonly referenceObservationLabel: typeof M350_REFERENCE_OBSERVATION_LABEL;
  readonly referenceObservations: readonly NormalizedConstraintObservation[];
  readonly graphs: readonly ComputationalConstraintGraph[];
  readonly graphCount: number;
  readonly distinctDominantBottleneckCount: number;
  readonly allConservationResidualsZero: boolean;
  readonly allGraphsAccepted: boolean;
  readonly m331: {
    readonly m331Contract: string;
    readonly m331RegimeCalibrationManifestSha256: string;
    readonly globalCalibrationStatus: string;
    readonly globalGuardPreserved: boolean;
    readonly looCvGateStatus: typeof M350_LOO_CV_GATE_STATUS;
    readonly cannotUnlockGlobalGate: true;
  };
  readonly honesty: M350HonestyBlock;
  readonly honestyFooter: typeof M350_HONESTY_FOOTER;
}

export interface M350ConstraintGraphManifest extends M350ConstraintGraphManifestBody {
  readonly m350ConstraintGraphManifestSha256: string;
}

export async function buildM350ReferenceGraphs(): Promise<{ graphs: ComputationalConstraintGraph[]; m331: M331LiveContext }> {
  const m331 = await loadM331LiveContext();
  const graphs: ComputationalConstraintGraph[] = [];
  for (const obs of M350_REFERENCE_OBSERVATIONS) {
    const r = buildConstraintGraph(obs, m331);
    if (!r.ok) throw new Error("M350 reference observation rejected: " + obs.profileId + " " + r.rejectionCodes.join(","));
    graphs.push(r.graph);
  }
  return { graphs, m331 };
}

export async function buildM350ConstraintGraphManifest(): Promise<M350ConstraintGraphManifest> {
  const { graphs, m331 } = await buildM350ReferenceGraphs();
  const body: M350ConstraintGraphManifestBody = {
    contract: M350_CONTRACT,
    milestone: M350_MILESTONE,
    prPosition: M350_PR_POSITION,
    sequence: M350_SEQUENCE,
    loopStage: M350_LOOP_STAGE,
    upstreamStages: M350_UPSTREAM_STAGES,
    newFiles: M350_NEW_FILES,
    formula: M328_FORMULA,
    termIds: M350_TERM_IDS,
    bottleneckClasses: M350_BOTTLENECK_CLASSES,
    referenceObservationLabel: M350_REFERENCE_OBSERVATION_LABEL,
    referenceObservations: M350_REFERENCE_OBSERVATIONS,
    graphs,
    graphCount: graphs.length,
    distinctDominantBottleneckCount: new Set(graphs.map((g) => g.dominantBottleneck)).size,
    allConservationResidualsZero: graphs.every((g) => g.conservationResidual === 0 && g.costConservationResidualUnits === 0),
    allGraphsAccepted: graphs.every((g) => validateConstraintGraph(g).accepted),
    m331: {
      m331Contract: m331.m331Contract,
      m331RegimeCalibrationManifestSha256: m331.m331RegimeCalibrationManifestSha256,
      globalCalibrationStatus: m331.globalCalibrationStatus,
      globalGuardPreserved: m331.globalGuardPreserved,
      looCvGateStatus: M350_LOO_CV_GATE_STATUS,
      cannotUnlockGlobalGate: true,
    },
    honesty: M350_HONESTY,
    honestyFooter: M350_HONESTY_FOOTER,
  };
  return { ...body, m350ConstraintGraphManifestSha256: canonicalSha256(body) };
}
