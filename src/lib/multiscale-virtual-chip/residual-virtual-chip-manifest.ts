/**
 * M238 - Read-only Recursive Residual Virtual Chip manifest composer
 * (aethel.residual-virtual-chip-manifest/1).
 *
 * Composes deterministic SIMULATION_ONLY snapshots from every Recursive Residual
 * Virtual Chip module present on origin/main:
 *   M232 recursive-self-optimizer.ts        (11D self() selection, modeled J)
 *   M233 residual-calibration.ts            (ridge residual calibration, held-out gate)
 *   M234 tetrahedral-topology-warping.ts    (workload-aware warped topology ranking)
 *   M235 pareto-multiscale-optimizer.ts     (constrained 5-objective Pareto front)
 * M236 / M237 are reported as PENDING_MERGE while their modules are absent from
 * origin/main; this composer never imports them, so it cannot break on their merge.
 *
 * Pure computation: no writes, no persistence, no network, no secrets.
 * Every value is SIMULATION_ONLY modeled evidence. No measured hardware advantage.
 */
import {
  STATE_AXES,
  selfOptimizeVirtualChip,
  type ChipScale,
  type StateAxis,
  type TetrahedralTopology,
  type WorkloadState,
} from "./recursive-self-optimizer";
import {
  M233_DEFAULT_WORKLOAD,
  RESIDUAL_HONESTY,
  recursiveSelfCalibratedOptimize,
  runResidualCalibrationEngine,
  type RecursiveSelfCalibrationReport,
} from "./residual-calibration";
import { rankWarpedTopologies } from "./tetrahedral-topology-warping";
import {
  M235_SWEEP_WORKLOADS,
  PARETO_HONESTY,
  VERIFICATION_COVERAGE_HARD_FLOOR,
  VERIFICATION_OVERHEAD_FLOOR,
  optimizeParetoFront,
} from "./pareto-multiscale-optimizer";
import { CORE_VALUE_METRIC, HONEST_BOUNDARIES, hashOf } from "./contract";
import { TETRA_FABRIC_PHYSICAL_BOARD_NOTE } from "../tetrahedral-fabric/topology";

export const RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT = "aethel.residual-virtual-chip-manifest/1" as const;
export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;

// ---------------------------------------------------------------------------
// Named preset workloads (strict allowlist)
// ---------------------------------------------------------------------------

export type WorkloadPresetId =
  | "default"
  | "compute-dense"
  | "memory-heavy"
  | "communication-heavy"
  | "verification-heavy"
  | "serial-small";

export interface WorkloadPreset {
  readonly workloadId: WorkloadPresetId;
  readonly state: WorkloadState;
  readonly source: "M235_SWEEP_WORKLOADS";
}

const PRESET_IDS: readonly WorkloadPresetId[] = Object.freeze([
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
]);

function isPresetId(value: string): value is WorkloadPresetId {
  return (PRESET_IDS as readonly string[]).includes(value);
}

/** Presets are taken verbatim from M235's deterministic sweep workloads. */
export const WORKLOAD_PRESETS: readonly WorkloadPreset[] = Object.freeze(
  PRESET_IDS.map((id) => {
    const found = M235_SWEEP_WORKLOADS.find((w) => w.workloadId === id);
    if (!found) throw new Error("M238_PRESET_MISSING:" + id);
    return Object.freeze({ workloadId: id, state: Object.freeze({ ...found.state }), source: "M235_SWEEP_WORKLOADS" as const });
  }),
);

export const WORKLOAD_PRESET_IDS: readonly WorkloadPresetId[] = PRESET_IDS;
export const DEFAULT_WORKLOAD_PRESET: WorkloadPresetId = "default";

export function resolveWorkloadPreset(value: string): WorkloadPreset | null {
  if (!isPresetId(value)) return null;
  return WORKLOAD_PRESETS.find((p) => p.workloadId === value) ?? null;
}

// ---------------------------------------------------------------------------
// Honesty envelope
// ---------------------------------------------------------------------------

export interface ResidualVirtualChipHonesty {
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly measuredHardwareAdvantageEstablished: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly scp4d: "STUB_ONLY";
  readonly referenceArchitecture: "BLACKWELL_CLASS_REFERENCE_ONLY";
  readonly serverWrites: false;
  readonly databaseCalls: false;
}

export const RESIDUAL_VIRTUAL_CHIP_HONESTY: ResidualVirtualChipHonesty = Object.freeze({
  substrateMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  cpuSoleLiveCustomerSubstrate: true,
  liveCustomerExecutionSubstrate: HONEST_BOUNDARIES.liveCustomerExecutionSubstrate,
  virtualSilicon: HONEST_BOUNDARIES.virtualSilicon,
  measuredHardwareAdvantageClaimed: false,
  measuredHardwareAdvantageEstablished: false,
  physicalChipStatus: HONEST_BOUNDARIES.physicalChip,
  physicalBoardStatus: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  scp4d: HONEST_BOUNDARIES.scp4d,
  referenceArchitecture: "BLACKWELL_CLASS_REFERENCE_ONLY",
  serverWrites: false,
  databaseCalls: false,
});

export interface CommercialPipelineFraming {
  readonly firstVertical: "COMPUTE_SILICON";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly pipeline: readonly string[];
  readonly virtualSiliconAnnex: {
    readonly status: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly mixedIntoCpuLiveMetrics: false;
    readonly role: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY";
  };
  readonly gateNonOverrideInvariant: true;
}

export const COMMERCIAL_PIPELINE_FRAMING: CommercialPipelineFraming = Object.freeze({
  firstVertical: "COMPUTE_SILICON",
  coreValueMetric: CORE_VALUE_METRIC,
  pipeline: Object.freeze([
    "Commercial Entry",
    "Workspace A",
    "Workbench B",
    "proof",
    "acceptance",
    "paid conversion",
    "back to Workspace A",
  ]),
  virtualSiliconAnnex: Object.freeze({
    status: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    mixedIntoCpuLiveMetrics: false as const,
    role: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY" as const,
  }),
  gateNonOverrideInvariant: true,
});

// ---------------------------------------------------------------------------
// Module slots
// ---------------------------------------------------------------------------

export type ModuleSlotStatus = "PRESENT_ON_MAIN" | "PENDING_MERGE";

export interface ModuleSlot {
  readonly milestone: "M232" | "M233" | "M234" | "M235" | "M236" | "M237";
  readonly module: string;
  readonly status: ModuleSlotStatus;
}

export const MODULE_SLOTS: readonly ModuleSlot[] = Object.freeze([
  Object.freeze({ milestone: "M232" as const, module: "src/lib/multiscale-virtual-chip/recursive-self-optimizer.ts", status: "PRESENT_ON_MAIN" as const }),
  Object.freeze({ milestone: "M233" as const, module: "src/lib/multiscale-virtual-chip/residual-calibration.ts", status: "PRESENT_ON_MAIN" as const }),
  Object.freeze({ milestone: "M234" as const, module: "src/lib/multiscale-virtual-chip/tetrahedral-topology-warping.ts", status: "PRESENT_ON_MAIN" as const }),
  Object.freeze({ milestone: "M235" as const, module: "src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer.ts", status: "PRESENT_ON_MAIN" as const }),
  Object.freeze({ milestone: "M236" as const, module: "src/lib/multiscale-virtual-chip/recursive-experiment-selector.ts", status: "PENDING_MERGE" as const }),
  Object.freeze({ milestone: "M237" as const, module: "src/lib/multiscale-virtual-chip/independent-workload-validation.ts", status: "PENDING_MERGE" as const }),
]);

export interface PendingModuleSummary {
  readonly milestone: "M236" | "M237";
  readonly status: "PENDING_MERGE";
  readonly module: string;
  readonly included: false;
  readonly note: string;
}

function round10(x: number): number {
  return Math.round(x * 1e10) / 1e10;
}

function candidateLabel(scale: ChipScale, topology: TetrahedralTopology): string {
  return scale + "/K" + String(topology);
}

// ---------------------------------------------------------------------------
// Per-module summaries
// ---------------------------------------------------------------------------

export interface M232Summary {
  readonly milestone: "M232";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: string;
  readonly stateDimension: 11;
  readonly stateAxes: readonly StateAxis[];
  readonly maxIterations: 12;
  readonly iterationsRun: number;
  readonly acceptedIterations: number;
  readonly selectedScale: ChipScale;
  readonly selectedTopology: TetrahedralTopology;
  readonly selectedCandidate: string;
  readonly selectedVerified: boolean;
  readonly modeledTotalCost: number;
  readonly modeledLatency: number;
  readonly modeledObjectiveJ: number;
  readonly initialScore: number;
  readonly finalScore: number;
  readonly nonIncreasing: boolean;
  readonly finalState: WorkloadState;
  readonly digestSha256: string;
}

export function summarizeM232(state: WorkloadState): M232Summary {
  const report = selfOptimizeVirtualChip(state, 12);
  const first = report.iterations[0];
  const last = report.iterations[report.iterations.length - 1];
  let nonIncreasing = true;
  for (const it of report.iterations) if (it.afterScore > it.beforeScore + 1e-8) nonIncreasing = false;
  const core = {
    milestone: "M232" as const,
    status: "PRESENT_ON_MAIN" as const,
    contract: report.contract,
    stateDimension: 11 as const,
    stateAxes: STATE_AXES,
    maxIterations: 12 as const,
    iterationsRun: report.iterations.length,
    acceptedIterations: report.iterations.filter((it) => it.accepted).length,
    selectedScale: report.selected.scale,
    selectedTopology: report.selected.topology,
    selectedCandidate: candidateLabel(report.selected.scale, report.selected.topology),
    selectedVerified: report.selected.verified,
    modeledTotalCost: report.selected.modeledTotalCost,
    modeledLatency: report.selected.modeledLatency,
    modeledObjectiveJ: round10(report.selected.modeledTotalCost + 0.25 * report.selected.modeledLatency),
    initialScore: first ? first.beforeScore : last ? last.afterScore : 0,
    finalScore: last ? last.afterScore : 0,
    nonIncreasing,
    finalState: report.finalState,
  };
  return { ...core, digestSha256: hashOf(core) };
}

export interface M233Summary {
  readonly milestone: "M233";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: string;
  readonly competenceLevel: string;
  readonly referenceClass: string;
  readonly featureDimension: number;
  readonly ridgeLambda: number;
  readonly trainObservationCount: number;
  readonly trainRmseBefore: number;
  readonly trainRmseAfter: number;
  readonly modelSha256: string;
  readonly heldOutCount: number;
  readonly heldOutRmseReference: number;
  readonly heldOutRmseCalibrated: number;
  readonly heldOutRmseImprovementRatio: number;
  readonly coverage95: number;
  readonly nonDegradationRate: number;
  readonly riskAdjustedRelativeAdvantageA: number;
  readonly advantageScope: string;
  readonly heldOutGateVerdict: "PASS" | "FAIL";
  readonly heldOutGateReasons: readonly string[];
  readonly heldOutDisjoint: boolean;
  readonly provenanceCounts: {
    readonly train: Readonly<Record<string, number>>;
    readonly heldOut: Readonly<Record<string, number>>;
  };
  readonly m232Parity: { readonly workloadStatesChecked: number; readonly mismatches: number; readonly parity: boolean };
  readonly recursiveSelfOnPreset: {
    readonly status: "COMPLETED" | "FAIL_CLOSED_NO_FEASIBLE_INITIAL_CANDIDATE";
    readonly initialUnifiedJ: number | null;
    readonly finalUnifiedJ: number | null;
    readonly steps: number;
    readonly acceptedCount: number;
    readonly monotonicNonIncreasing: boolean | null;
    readonly finalScale: ChipScale | null;
    readonly finalTopology: TetrahedralTopology | null;
  };
  readonly engineReportSha256: string;
  readonly digestSha256: string;
}

export function summarizeM233(state: WorkloadState): M233Summary {
  const engine = runResidualCalibrationEngine();
  let selfRun: RecursiveSelfCalibrationReport | null = null;
  try {
    selfRun = recursiveSelfCalibratedOptimize(engine.model, state, { maxSteps: 12 });
  } catch (err) {
    if (!(err instanceof Error) || err.message !== "NO_FEASIBLE_INITIAL_CANDIDATE") throw err;
  }
  const core = {
    milestone: "M233" as const,
    status: "PRESENT_ON_MAIN" as const,
    contract: engine.contract,
    competenceLevel: engine.competenceLevel,
    referenceClass: engine.model.referenceClass,
    featureDimension: engine.model.featureNames.length,
    ridgeLambda: engine.model.lambda,
    trainObservationCount: engine.model.trainObservationCount,
    trainRmseBefore: engine.model.rmseBefore,
    trainRmseAfter: engine.model.rmseAfter,
    modelSha256: engine.model.modelSha256,
    heldOutCount: engine.heldOutGate.heldOutCount,
    heldOutRmseReference: engine.heldOutGate.heldOutRmseReference,
    heldOutRmseCalibrated: engine.heldOutGate.heldOutRmseCalibrated,
    heldOutRmseImprovementRatio: engine.heldOutGate.heldOutRmseImprovementRatio,
    coverage95: engine.heldOutGate.coverage95,
    nonDegradationRate: engine.heldOutGate.nonDegradationRate,
    riskAdjustedRelativeAdvantageA: engine.heldOutGate.riskAdjustedRelativeAdvantageA,
    advantageScope: engine.heldOutGate.advantageScope,
    heldOutGateVerdict: engine.heldOutGate.verdict,
    heldOutGateReasons: engine.heldOutGate.reasons,
    heldOutDisjoint: engine.heldOutGate.disjoint,
    provenanceCounts: {
      train: engine.model.provenanceCounts,
      heldOut: engine.heldOutGate.heldOutProvenanceCounts,
    },
    m232Parity: {
      workloadStatesChecked: engine.m232Parity.workloadStatesChecked,
      mismatches: engine.m232Parity.mismatches,
      parity: engine.m232Parity.parity,
    },
    recursiveSelfOnPreset: {
      status: selfRun === null ? ("FAIL_CLOSED_NO_FEASIBLE_INITIAL_CANDIDATE" as const) : ("COMPLETED" as const),
      initialUnifiedJ: selfRun === null ? null : selfRun.initialUnifiedJ,
      finalUnifiedJ: selfRun === null ? null : selfRun.finalUnifiedJ,
      steps: selfRun === null ? 0 : selfRun.steps.length,
      acceptedCount: selfRun === null ? 0 : selfRun.acceptedCount,
      monotonicNonIncreasing: selfRun === null ? null : selfRun.monotonicNonIncreasing,
      finalScale: selfRun === null ? null : selfRun.finalScale,
      finalTopology: selfRun === null ? null : selfRun.finalTopology,
    },
    engineReportSha256: engine.reportSha256,
  };
  return { ...core, digestSha256: hashOf(core) };
}

export interface WarpedRankingBrief {
  readonly rank: number;
  readonly candidate: string;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly selectionScore: number;
  readonly warpedCommunicationCost: number;
  readonly congestion: number;
  readonly algebraicConnectivity: number;
  readonly spectralHeadroom: number;
  readonly warpExpansionRatio: number;
  readonly graphSha256: string;
}

export interface M234Summary {
  readonly milestone: "M234";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: string;
  readonly candidateCount: number;
  readonly topologies: readonly string[];
  readonly topCandidate: WarpedRankingBrief;
  readonly bestConnected: WarpedRankingBrief;
  readonly ranking: readonly WarpedRankingBrief[];
  readonly topBottleneckAxes: readonly StateAxis[];
  readonly topReliefAxes: readonly StateAxis[];
  readonly bestConnectedBottleneckAxes: readonly StateAxis[];
  readonly reportSha256: string;
  readonly digestSha256: string;
}

export function summarizeM234(state: WorkloadState): M234Summary {
  const report = rankWarpedTopologies(state);
  const brief = (r: (typeof report.ranking)[number]): WarpedRankingBrief => ({
    rank: r.rank,
    candidate: candidateLabel(r.scale, r.topology),
    scale: r.scale,
    topology: r.topology,
    selectionScore: r.selectionScore,
    warpedCommunicationCost: r.warpedCommunicationCost,
    congestion: r.congestion,
    algebraicConnectivity: r.algebraicConnectivity,
    spectralHeadroom: r.spectralHeadroom,
    warpExpansionRatio: r.warpExpansionRatio,
    graphSha256: r.graphSha256,
  });
  const topAxes = report.selectedSensitivity.bottleneckAxes;
  const core = {
    milestone: "M234" as const,
    status: "PRESENT_ON_MAIN" as const,
    contract: report.contract,
    candidateCount: report.candidateCount,
    topologies: Object.freeze(["K1", "K2", "K4", "K8"]),
    topCandidate: brief(report.selected),
    bestConnected: brief(report.bestConnected),
    ranking: report.ranking.map(brief),
    topBottleneckAxes: topAxes.slice(0, 3),
    topReliefAxes: topAxes.slice().reverse().slice(0, 3),
    bestConnectedBottleneckAxes: report.bestConnectedSensitivity.bottleneckAxes.slice(0, 3),
    reportSha256: report.reportSha256,
  };
  return { ...core, digestSha256: hashOf(core) };
}

export interface M235Summary {
  readonly milestone: "M235";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: string;
  readonly paretoStatus: "PARETO_FRONT_READY" | "FEASIBLE_FRONT_EMPTY";
  readonly candidateCount: number;
  readonly feasibleCount: number;
  readonly infeasibleCount: number;
  readonly frontCount: number;
  readonly rank1Front: readonly string[];
  readonly kneePointId: string | null;
  readonly kneeUtopiaDistance: number | null;
  readonly commercialSelectionId: string | null;
  readonly commercialUsefulOutcomePerCost: number | null;
  readonly commercialMetric: typeof CORE_VALUE_METRIC;
  readonly hypervolume: number;
  readonly nonBypassableVerificationOverheadFloor: number;
  readonly verificationCoverageHardFloor: number;
  readonly verificationFloorRaised: boolean;
  readonly failClosedReasons: readonly string[];
  readonly reportSha256: string;
  readonly digestSha256: string;
}

export function summarizeM235(state: WorkloadState): M235Summary {
  const report = optimizeParetoFront(state);
  const core = {
    milestone: "M235" as const,
    status: "PRESENT_ON_MAIN" as const,
    contract: report.contract,
    paretoStatus: report.status,
    candidateCount: report.candidates.length,
    feasibleCount: report.feasibleCount,
    infeasibleCount: report.infeasibleCount,
    frontCount: report.fronts.length,
    rank1Front: report.paretoFront,
    kneePointId: report.kneePoint ? report.kneePoint.candidateId : null,
    kneeUtopiaDistance: report.kneePoint ? report.kneePoint.utopiaDistance : null,
    commercialSelectionId: report.commercialSelection ? report.commercialSelection.candidateId : null,
    commercialUsefulOutcomePerCost: report.commercialSelection ? report.commercialSelection.usefulOutcomePerCost : null,
    commercialMetric: CORE_VALUE_METRIC,
    hypervolume: report.hypervolume.hypervolume,
    nonBypassableVerificationOverheadFloor: VERIFICATION_OVERHEAD_FLOOR,
    verificationCoverageHardFloor: VERIFICATION_COVERAGE_HARD_FLOOR,
    verificationFloorRaised: report.constraints.verificationFloorRaised,
    failClosedReasons: report.failClosedReasons,
    reportSha256: report.reportSha256,
  };
  return { ...core, digestSha256: hashOf(core) };
}

// ---------------------------------------------------------------------------
// Unified manifest
// ---------------------------------------------------------------------------

export interface ResidualVirtualChipManifest {
  readonly ok: true;
  readonly contract: typeof RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT;
  readonly milestone: "M238";
  readonly route: typeof RESIDUAL_VIRTUAL_CHIP_ROUTE;
  readonly readOnly: true;
  readonly workloadPreset: {
    readonly workloadId: WorkloadPresetId;
    readonly state: WorkloadState;
    readonly allowedPresets: readonly WorkloadPresetId[];
  };
  readonly moduleSlots: readonly ModuleSlot[];
  readonly modules: {
    readonly m232: M232Summary;
    readonly m233: M233Summary;
    readonly m234: M234Summary;
    readonly m235: M235Summary;
    readonly m236: PendingModuleSummary;
    readonly m237: PendingModuleSummary;
  };
  readonly crossModuleConsistency: {
    readonly m233MirrorsM232Objective: boolean;
    readonly heldOutGatePassed: boolean;
    readonly paretoFrontReady: boolean;
  };
  readonly commercial: CommercialPipelineFraming;
  readonly competenceLevel: "RESIDUAL_VIRTUAL_CHIP_MANIFEST_SIMULATION_ONLY_PARTIAL_PENDING_M236_M237";
  readonly honesty: ResidualVirtualChipHonesty;
  readonly moduleHonestyAgreement: boolean;
  readonly manifestSha256: string;
}

function pending(milestone: "M236" | "M237", module: string): PendingModuleSummary {
  return {
    milestone,
    status: "PENDING_MERGE",
    module,
    included: false,
    note: "Module not present on origin/main at M238 composition; slot reserved and excluded from computation.",
  };
}

/** Deterministic unified snapshot for one allowlisted workload preset. */
export function composeResidualVirtualChipManifest(
  presetId: WorkloadPresetId = DEFAULT_WORKLOAD_PRESET,
): ResidualVirtualChipManifest {
  const preset = resolveWorkloadPreset(presetId);
  if (!preset) throw new Error("UNKNOWN_WORKLOAD_PRESET");
  const state = preset.state;
  const m232 = summarizeM232(state);
  const m233 = summarizeM233(state);
  const m234 = summarizeM234(state);
  const m235 = summarizeM235(state);
  const moduleHonestyAgreement =
    RESIDUAL_HONESTY.substrateMode === "SIMULATION_ONLY" &&
    PARETO_HONESTY.substrateMode === "SIMULATION_ONLY" &&
    RESIDUAL_HONESTY.measuredHardwareAdvantageClaimed === false &&
    PARETO_HONESTY.measuredHardwareAdvantageClaimed === false &&
    RESIDUAL_HONESTY.physicalBoardStatus === "needs real board";
  const payload = {
    ok: true as const,
    contract: RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
    milestone: "M238" as const,
    route: RESIDUAL_VIRTUAL_CHIP_ROUTE,
    readOnly: true as const,
    workloadPreset: {
      workloadId: preset.workloadId,
      state: { ...state },
      allowedPresets: WORKLOAD_PRESET_IDS,
    },
    moduleSlots: MODULE_SLOTS,
    modules: {
      m232,
      m233,
      m234,
      m235,
      m236: pending("M236", "src/lib/multiscale-virtual-chip/recursive-experiment-selector.ts"),
      m237: pending("M237", "src/lib/multiscale-virtual-chip/independent-workload-validation.ts"),
    },
    crossModuleConsistency: {
      m233MirrorsM232Objective: m233.m232Parity.parity && m233.m232Parity.mismatches === 0,
      heldOutGatePassed: m233.heldOutGateVerdict === "PASS",
      paretoFrontReady: m235.paretoStatus === "PARETO_FRONT_READY",
    },
    commercial: COMMERCIAL_PIPELINE_FRAMING,
    competenceLevel: "RESIDUAL_VIRTUAL_CHIP_MANIFEST_SIMULATION_ONLY_PARTIAL_PENDING_M236_M237" as const,
    honesty: RESIDUAL_VIRTUAL_CHIP_HONESTY,
    moduleHonestyAgreement,
  };
  return { ...payload, manifestSha256: hashOf(payload) };
}

/** Recomputes the manifest digest; true only if the manifest is untampered. */
export function verifyManifestIntegrity(manifest: ResidualVirtualChipManifest): boolean {
  const { manifestSha256, ...payload } = manifest;
  return hashOf(payload) === manifestSha256;
}

export { M233_DEFAULT_WORKLOAD };
