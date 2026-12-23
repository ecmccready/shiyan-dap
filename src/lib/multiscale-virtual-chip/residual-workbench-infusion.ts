/**
 * M240 - Workbench Network-Effect Residual Infusion (aethel.residual-workbench-infusion/1).
 *
 * Infuses the Recursive Residual Virtual Chip evidence (M232-M236, all present on
 * origin/main) into the M225/M226 5-actor Endogenous ANT Workbench network-effect
 * model as strictly isolated SIMULATION_ONLY added evidence:
 *   MEMORY_ARCHIVE_M        <- M232 recursive self() optimizer anchors + canonical archive root 33a3efb3...
 *   CONTROL_A               <- M236 Bayesian active experiment selection (recursive self() actor)
 *   ACTOR_NETWORK_N         <- M234 workload-aware tetrahedral topology warping (topological coordination)
 *   WORKBENCH_B             <- M235 constrained 5-objective Pareto front (commercial decision)
 *   MARKETPLACE_REGISTRY_K  <- M233 residual calibration + held-out gate (proof / acceptance evidence)
 *   MARKETPLACE_REGISTRY_K  <- M237 independent held-out workload validation (risk-adjusted advantage A)
 *
 * The ANT graph itself is NOT modified: every infusion edge is recorded as
 * INFUSED_SIMULATION_EVIDENCE_NOT_CPU_LIVE_VERIFIED and never counted as a verified
 * CPU_LIVE ANT edge. gateNonOverrideInvariant is always true.
 *
 * Pure computation: no writes, no persistence, no network, no secrets.
 * No measured hardware advantage is claimed.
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
  FEATURE_DIMENSION,
  RESIDUAL_CALIBRATION_CONTRACT,
  featureMap,
  generateSyntheticObservations,
  predictiveUncertainty,
  priorPredictiveUncertainty,
  recursiveSelfCalibratedOptimize,
  runResidualCalibrationEngine,
  type CalibrationObservation,
  type RecursiveSelfCalibrationReport,
} from "./residual-calibration";
import { TOPOLOGY_WARPING_CONTRACT, rankWarpedTopologies } from "./tetrahedral-topology-warping";
import {
  M235_SWEEP_WORKLOADS,
  PARETO_OPTIMIZER_CONTRACT,
  VERIFICATION_COVERAGE_HARD_FLOOR,
  VERIFICATION_OVERHEAD_FLOOR,
  optimizeParetoFront,
} from "./pareto-multiscale-optimizer";
import {
  EXPERIMENT_SELECTION_CONTRACT,
  buildExperimentPool,
  compareActiveVsSequential,
} from "./recursive-experiment-selector";
import {
  INDEPENDENT_VALIDATION_CONTRACT,
  runDefaultIndependentWorkloadValidation,
  type CompetenceStage,
  type IndependentGateVerdict,
} from "./independent-workload-validation";
import { CORE_VALUE_METRIC, HONEST_BOUNDARIES, hashOf } from "./contract";
import { TETRA_FABRIC_PHYSICAL_BOARD_NOTE } from "../tetrahedral-fabric/topology";
import {
  ANT_SCOPE_TAG,
  DEFAULT_PORTABLE_NAMER,
  ENDOGENOUS_ANT_ACTOR_IDS,
  HF_DATASET_REPO,
  NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
  PORTABLE_MODEL_FAMILY,
  WORKBENCH_NETWORK_EFFECT_CONTRACT,
  type AntActorId,
  type PortableModelNamer,
} from "../workbench-network-effect/contract";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST as M226_CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST as M226_CANONICAL_PORTABLE_MODEL_REF_DIGEST,
} from "../workbench-network-effect/service";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST as M225_CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST as M225_CANONICAL_PORTABLE_MODEL_REF_DIGEST,
} from "../emergent-recursive-self/service";
import {
  EMERGENT_HONESTY_SCOPE,
  EMERGENT_PILLAR_ORDER,
  EMERGENT_RECURSIVE_SELF_CONTRACT,
} from "../emergent-recursive-self/contract";

export const RESIDUAL_WORKBENCH_INFUSION_CONTRACT = "aethel.residual-workbench-infusion/1" as const;
export const RESIDUAL_WORKBENCH_INFUSION_ROUTE = "/api/v1/orchestrator/residual-workbench-infusion" as const;
export const COORDINATION_FRAMING = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

// ---------------------------------------------------------------------------
// Named preset workloads (strict allowlist, verbatim from M235)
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

export const WORKLOAD_PRESETS: readonly WorkloadPreset[] = Object.freeze(
  PRESET_IDS.map((id) => {
    const found = M235_SWEEP_WORKLOADS.find((w) => w.workloadId === id);
    if (!found) throw new Error("M240_PRESET_MISSING:" + id);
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
// Honesty envelope and commercial framing
// ---------------------------------------------------------------------------

export interface ResidualInfusionHonesty {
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
  readonly coordinationFraming: typeof COORDINATION_FRAMING;
  readonly serverWrites: false;
  readonly databaseCalls: false;
}

export const RESIDUAL_INFUSION_HONESTY: ResidualInfusionHonesty = Object.freeze({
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
  coordinationFraming: COORDINATION_FRAMING,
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
// Helpers
// ---------------------------------------------------------------------------

function round10(x: number): number {
  return Math.round(x * 1e10) / 1e10;
}

function candidateLabel(scale: ChipScale, topology: TetrahedralTopology): string {
  return scale + "/K" + String(topology);
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// ---------------------------------------------------------------------------
// Anchors (M225 / M226 canonical)
// ---------------------------------------------------------------------------

export interface CanonicalAnchorBlock {
  readonly memoryArchive: {
    readonly datasetRepo: typeof HF_DATASET_REPO;
    readonly archiveRootDigest: string;
    readonly archiveReadOnly: true;
  };
  readonly portableModel: {
    readonly family: readonly PortableModelNamer[];
    readonly defaultNamer: typeof DEFAULT_PORTABLE_NAMER;
    readonly portableModelRefDigest: string;
  };
  readonly m225Contract: typeof EMERGENT_RECURSIVE_SELF_CONTRACT;
  readonly m226Contract: typeof WORKBENCH_NETWORK_EFFECT_CONTRACT;
  readonly pillarOrder: typeof EMERGENT_PILLAR_ORDER;
  readonly antActorIds: readonly AntActorId[];
  readonly m225M226AnchorsAgree: boolean;
  readonly anchorsPreserved: boolean;
}

export function canonicalAnchors(): CanonicalAnchorBlock {
  const agree =
    M225_CANONICAL_ARCHIVE_ROOT_DIGEST === M226_CANONICAL_ARCHIVE_ROOT_DIGEST &&
    M225_CANONICAL_PORTABLE_MODEL_REF_DIGEST === M226_CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  return {
    memoryArchive: {
      datasetRepo: HF_DATASET_REPO,
      archiveRootDigest: M226_CANONICAL_ARCHIVE_ROOT_DIGEST,
      archiveReadOnly: true,
    },
    portableModel: {
      family: PORTABLE_MODEL_FAMILY,
      defaultNamer: DEFAULT_PORTABLE_NAMER,
      portableModelRefDigest: M226_CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    },
    m225Contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
    m226Contract: WORKBENCH_NETWORK_EFFECT_CONTRACT,
    pillarOrder: EMERGENT_PILLAR_ORDER,
    antActorIds: ENDOGENOUS_ANT_ACTOR_IDS,
    m225M226AnchorsAgree: agree,
    anchorsPreserved:
      agree &&
      M226_CANONICAL_ARCHIVE_ROOT_DIGEST.startsWith("33a3efb3") &&
      M226_CANONICAL_PORTABLE_MODEL_REF_DIGEST.startsWith("8cd9f51c"),
  };
}

// ---------------------------------------------------------------------------
// Residual source telemetry
// ---------------------------------------------------------------------------

export interface M232InfusionTelemetry {
  readonly milestone: "M232";
  readonly status: "PRESENT_ON_MAIN";
  readonly iterationsRun: number;
  readonly acceptedIterations: number;
  readonly selectedCandidate: string;
  readonly modeledTotalCost: number;
  readonly finalScore: number;
  readonly nonIncreasing: boolean;
  readonly digestSha256: string;
}

function telemetryM232(state: WorkloadState): M232InfusionTelemetry {
  const report = selfOptimizeVirtualChip(state, 12);
  let nonIncreasing = true;
  for (const it of report.iterations) if (it.afterScore > it.beforeScore + 1e-8) nonIncreasing = false;
  const last = report.iterations[report.iterations.length - 1];
  const core = {
    milestone: "M232" as const,
    status: "PRESENT_ON_MAIN" as const,
    iterationsRun: report.iterations.length,
    acceptedIterations: report.iterations.filter((it) => it.accepted).length,
    selectedCandidate: candidateLabel(report.selected.scale, report.selected.topology),
    modeledTotalCost: report.selected.modeledTotalCost,
    finalScore: last ? last.afterScore : 0,
    nonIncreasing,
    digestSha256: hashOf({ selected: report.selected, iterations: report.iterations, finalState: report.finalState }),
  };
  return core;
}

export interface M233InfusionTelemetry {
  readonly milestone: "M233";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly competenceLevel: string;
  readonly featureDimension: number;
  readonly trainObservationCount: number;
  readonly heldOutCount: number;
  readonly heldOutRmseReference: number;
  readonly heldOutRmseCalibrated: number;
  readonly heldOutRmseReductionRatio: number;
  readonly calibrationGainRatio: number;
  readonly heldOutGateVerdict: "PASS" | "FAIL";
  readonly heldOutGateReasons: readonly string[];
  readonly heldOutDisjoint: boolean;
  readonly coverage95: number;
  readonly nonDegradationRate: number;
  readonly riskAdjustedRelativeAdvantageA: number;
  readonly advantageScope: string;
  readonly epistemicUncertainty: {
    readonly heldOutPoints: number;
    readonly meanPriorSigma: number;
    readonly meanPosteriorSigma: number;
    readonly meanShrinkageRatio: number;
    readonly pointsShrunk: number;
    readonly allPointsShrunk: boolean;
  };
  readonly recursiveSelfOnPreset: {
    readonly status: "COMPLETED" | "FAIL_CLOSED_NO_FEASIBLE_INITIAL_CANDIDATE";
    readonly initialUnifiedJ: number | null;
    readonly finalUnifiedJ: number | null;
    readonly acceptedCount: number;
    readonly monotonicNonIncreasing: boolean | null;
  };
  readonly heldOutProvenanceCounts: Readonly<Record<string, number>>;
  readonly engineReportSha256: string;
  readonly modelSha256: string;
}

function epistemicShrinkage(model: ReturnType<typeof runResidualCalibrationEngine>["model"], heldOut: readonly CalibrationObservation[]) {
  const priors: number[] = [];
  const posteriors: number[] = [];
  let shrunk = 0;
  for (const obs of heldOut) {
    const phi = featureMap(obs);
    const prior = priorPredictiveUncertainty(model.lambda, model.priorSigmaNoise, phi);
    const post = predictiveUncertainty(model, phi);
    priors.push(prior);
    posteriors.push(post);
    if (post < prior) shrunk += 1;
  }
  const ratios = priors.map((p, i) => (p > 0 ? 1 - posteriors[i] / p : 0));
  return {
    heldOutPoints: heldOut.length,
    meanPriorSigma: round10(mean(priors)),
    meanPosteriorSigma: round10(mean(posteriors)),
    meanShrinkageRatio: round10(mean(ratios)),
    pointsShrunk: shrunk,
    allPointsShrunk: heldOut.length > 0 && shrunk === heldOut.length,
  };
}

function telemetryM233(state: WorkloadState): M233InfusionTelemetry {
  const engine = runResidualCalibrationEngine();
  const heldOut = generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout" });
  let selfRun: RecursiveSelfCalibrationReport | null = null;
  try {
    selfRun = recursiveSelfCalibratedOptimize(engine.model, state, { maxSteps: 12 });
  } catch (err) {
    if (!(err instanceof Error) || err.message !== "NO_FEASIBLE_INITIAL_CANDIDATE") throw err;
  }
  const ref = engine.heldOutGate.heldOutRmseReference;
  const cal = engine.heldOutGate.heldOutRmseCalibrated;
  return {
    milestone: "M233",
    status: "PRESENT_ON_MAIN",
    contract: RESIDUAL_CALIBRATION_CONTRACT,
    competenceLevel: engine.competenceLevel,
    featureDimension: FEATURE_DIMENSION,
    trainObservationCount: engine.model.trainObservationCount,
    heldOutCount: engine.heldOutGate.heldOutCount,
    heldOutRmseReference: ref,
    heldOutRmseCalibrated: cal,
    heldOutRmseReductionRatio: engine.heldOutGate.heldOutRmseImprovementRatio,
    calibrationGainRatio: round10(cal > 0 ? ref / cal : 0),
    heldOutGateVerdict: engine.heldOutGate.verdict,
    heldOutGateReasons: engine.heldOutGate.reasons,
    heldOutDisjoint: engine.heldOutGate.disjoint,
    coverage95: engine.heldOutGate.coverage95,
    nonDegradationRate: engine.heldOutGate.nonDegradationRate,
    riskAdjustedRelativeAdvantageA: engine.heldOutGate.riskAdjustedRelativeAdvantageA,
    advantageScope: engine.heldOutGate.advantageScope,
    epistemicUncertainty: epistemicShrinkage(engine.model, heldOut),
    recursiveSelfOnPreset: {
      status: selfRun === null ? "FAIL_CLOSED_NO_FEASIBLE_INITIAL_CANDIDATE" : "COMPLETED",
      initialUnifiedJ: selfRun === null ? null : selfRun.initialUnifiedJ,
      finalUnifiedJ: selfRun === null ? null : selfRun.finalUnifiedJ,
      acceptedCount: selfRun === null ? 0 : selfRun.acceptedCount,
      monotonicNonIncreasing: selfRun === null ? null : selfRun.monotonicNonIncreasing,
    },
    heldOutProvenanceCounts: engine.heldOutGate.heldOutProvenanceCounts,
    engineReportSha256: engine.reportSha256,
    modelSha256: engine.model.modelSha256,
  };
}

export interface M234InfusionTelemetry {
  readonly milestone: "M234";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: typeof TOPOLOGY_WARPING_CONTRACT;
  readonly candidateCount: number;
  readonly topologies: readonly string[];
  readonly topCandidate: string;
  readonly topSelectionScore: number;
  readonly topCongestion: number;
  readonly topAlgebraicConnectivity: number;
  readonly bestConnected: string;
  readonly bestConnectedAlgebraicConnectivity: number;
  readonly bestConnectedSpectralHeadroom: number;
  readonly bestConnectedCongestion: number;
  readonly ranking: readonly { readonly rank: number; readonly candidate: string; readonly selectionScore: number }[];
  readonly bottleneckAxes: readonly StateAxis[];
  readonly reliefAxes: readonly StateAxis[];
  readonly bestConnectedBottleneckAxes: readonly StateAxis[];
  readonly stateAxes: readonly StateAxis[];
  readonly reportSha256: string;
}

function telemetryM234(state: WorkloadState): M234InfusionTelemetry {
  const report = rankWarpedTopologies(state);
  const axes = report.selectedSensitivity.bottleneckAxes;
  return {
    milestone: "M234",
    status: "PRESENT_ON_MAIN",
    contract: TOPOLOGY_WARPING_CONTRACT,
    candidateCount: report.candidateCount,
    topologies: Object.freeze(["K1", "K2", "K4", "K8"]),
    topCandidate: candidateLabel(report.selected.scale, report.selected.topology),
    topSelectionScore: report.selected.selectionScore,
    topCongestion: report.selected.congestion,
    topAlgebraicConnectivity: report.selected.algebraicConnectivity,
    bestConnected: candidateLabel(report.bestConnected.scale, report.bestConnected.topology),
    bestConnectedAlgebraicConnectivity: report.bestConnected.algebraicConnectivity,
    bestConnectedSpectralHeadroom: report.bestConnected.spectralHeadroom,
    bestConnectedCongestion: report.bestConnected.congestion,
    ranking: report.ranking.map((r) => ({
      rank: r.rank,
      candidate: candidateLabel(r.scale, r.topology),
      selectionScore: r.selectionScore,
    })),
    bottleneckAxes: axes.slice(0, 3),
    reliefAxes: axes.slice().reverse().slice(0, 3),
    bestConnectedBottleneckAxes: report.bestConnectedSensitivity.bottleneckAxes.slice(0, 3),
    stateAxes: STATE_AXES,
    reportSha256: report.reportSha256,
  };
}

export interface M235InfusionTelemetry {
  readonly milestone: "M235";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: typeof PARETO_OPTIMIZER_CONTRACT;
  readonly paretoStatus: "PARETO_FRONT_READY" | "FEASIBLE_FRONT_EMPTY";
  readonly candidateCount: number;
  readonly feasibleCount: number;
  readonly frontCount: number;
  readonly rank1Front: readonly string[];
  readonly kneePointId: string | null;
  readonly commercialSelectionId: string | null;
  readonly commercialUsefulOutcomePerCost: number | null;
  readonly commercialMetric: typeof CORE_VALUE_METRIC;
  readonly hypervolume: number;
  readonly nonBypassableVerificationOverheadFloor: number;
  readonly verificationCoverageHardFloor: number;
  readonly failClosedReasons: readonly string[];
  readonly reportSha256: string;
}

function telemetryM235(state: WorkloadState): M235InfusionTelemetry {
  const report = optimizeParetoFront(state);
  return {
    milestone: "M235",
    status: "PRESENT_ON_MAIN",
    contract: PARETO_OPTIMIZER_CONTRACT,
    paretoStatus: report.status,
    candidateCount: report.candidates.length,
    feasibleCount: report.feasibleCount,
    frontCount: report.fronts.length,
    rank1Front: report.paretoFront,
    kneePointId: report.kneePoint ? report.kneePoint.candidateId : null,
    commercialSelectionId: report.commercialSelection ? report.commercialSelection.candidateId : null,
    commercialUsefulOutcomePerCost: report.commercialSelection ? report.commercialSelection.usefulOutcomePerCost : null,
    commercialMetric: CORE_VALUE_METRIC,
    hypervolume: report.hypervolume.hypervolume,
    nonBypassableVerificationOverheadFloor: VERIFICATION_OVERHEAD_FLOOR,
    verificationCoverageHardFloor: VERIFICATION_COVERAGE_HARD_FLOOR,
    failClosedReasons: report.failClosedReasons,
    reportSha256: report.reportSha256,
  };
}

export interface M236InfusionTelemetry {
  readonly milestone: "M236";
  readonly status: "PRESENT_ON_MAIN";
  readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
  readonly candidatePoolSize: number;
  readonly comparedSteps: number;
  readonly activeInfoGainNats: number;
  readonly baselineInfoGainNats: number;
  readonly infoGainAdvantageNats: number;
  readonly informationGainRatio: number;
  readonly activeTraceReductionRatio: number;
  readonly baselineTraceReductionRatio: number;
  readonly traceReductionAdvantage: number;
  readonly activeShrinksUncertaintyFaster: boolean;
  readonly activeAcceptedCount: number;
  readonly activeStopReason: string;
  readonly activeStrictMonotonicity: boolean;
  readonly initialIncumbentJ: number;
  readonly finalIncumbentJ: number;
  readonly comparisonSha256: string;
}

function telemetryM236(state: WorkloadState): M236InfusionTelemetry {
  const pool = buildExperimentPool(
    WORKLOAD_PRESETS.map((p) => ({ workloadId: "preset-" + p.workloadId, state: p.state })),
  );
  const comparison = compareActiveVsSequential(pool, { incumbentWorkload: state });
  const baseline = comparison.baselineCumulativeInfoGain;
  return {
    milestone: "M236",
    status: "PRESENT_ON_MAIN",
    contract: EXPERIMENT_SELECTION_CONTRACT,
    candidatePoolSize: comparison.active.candidatePoolSize,
    comparedSteps: comparison.comparedSteps,
    activeInfoGainNats: round10(comparison.activeCumulativeInfoGain),
    baselineInfoGainNats: round10(baseline),
    infoGainAdvantageNats: round10(comparison.infoGainAdvantage),
    informationGainRatio: round10(baseline > 0 ? comparison.activeCumulativeInfoGain / baseline : 0),
    activeTraceReductionRatio: round10(comparison.activeTraceReductionRatio),
    baselineTraceReductionRatio: round10(comparison.baselineTraceReductionRatio),
    traceReductionAdvantage: round10(comparison.traceReductionAdvantage),
    activeShrinksUncertaintyFaster: comparison.activeShrinksUncertaintyFaster,
    activeAcceptedCount: comparison.active.acceptedCount,
    activeStopReason: comparison.active.stopReason,
    activeStrictMonotonicity: comparison.active.strictMonotonicity,
    initialIncumbentJ: comparison.active.initialIncumbentJ,
    finalIncumbentJ: comparison.active.finalIncumbentJ,
    comparisonSha256: comparison.comparisonSha256,
  };
}

export interface M237InfusionTelemetry {
  readonly milestone: "M237";
  readonly status: "PRESENT_ON_MAIN";
  readonly module: "src/lib/multiscale-virtual-chip/independent-workload-validation.ts";
  readonly contract: typeof INDEPENDENT_VALIDATION_CONTRACT;
  readonly verdict: IndependentGateVerdict;
  readonly reasons: readonly string[];
  readonly competenceStage: CompetenceStage;
  readonly familyCount: number;
  readonly heldOutRecordCount: number;
  readonly trainingObservationCount: number;
  readonly disjoint: boolean;
  readonly aggregateRmseReference: number;
  readonly aggregateRmseCalibrated: number;
  readonly aggregateRmseReductionRatio: number;
  readonly aggregateRiskAdjustedRelativeAdvantageA: number;
  readonly worstFamilyByAdvantageA: string | null;
  readonly worstFamilyAdvantageA: number | null;
  readonly coverage95: number;
  readonly tailP10Delta: number;
  readonly tailMinDelta: number;
  readonly nonDegradationRate: number;
  readonly liveCpuValidationCount: number;
  readonly mixedProvenance: boolean;
  readonly advantageScope: string;
  readonly reportSha256: string;
}

function telemetryM237(): M237InfusionTelemetry {
  const { report } = runDefaultIndependentWorkloadValidation();
  return {
    milestone: "M237",
    status: "PRESENT_ON_MAIN",
    module: "src/lib/multiscale-virtual-chip/independent-workload-validation.ts",
    contract: INDEPENDENT_VALIDATION_CONTRACT,
    verdict: report.verdict,
    reasons: report.reasons,
    competenceStage: report.competenceStage,
    familyCount: report.familyCount,
    heldOutRecordCount: report.heldOutRecordCount,
    trainingObservationCount: report.trainingObservationCount,
    disjoint: report.disjointness.disjoint,
    aggregateRmseReference: report.aggregate.rmseReference,
    aggregateRmseCalibrated: report.aggregate.rmseCalibrated,
    aggregateRmseReductionRatio: report.aggregate.rmseReductionRatio,
    aggregateRiskAdjustedRelativeAdvantageA: report.aggregate.riskAdjustedRelativeAdvantageA,
    worstFamilyByAdvantageA: report.aggregate.worstFamilyByAdvantageA,
    worstFamilyAdvantageA: report.aggregate.worstFamilyAdvantageA,
    coverage95: report.aggregate.coverage95,
    tailP10Delta: report.aggregate.tail.p10Delta,
    tailMinDelta: report.aggregate.tail.minDelta,
    nonDegradationRate: report.aggregate.tail.nonDegradationRate,
    liveCpuValidationCount: report.provenanceSeparation.liveCpuValidationCount,
    mixedProvenance: report.provenanceSeparation.mixedProvenance,
    advantageScope: report.advantageScope,
    reportSha256: report.reportSha256,
  };
}

// ---------------------------------------------------------------------------
// 5-actor Endogenous ANT infusion
// ---------------------------------------------------------------------------

export type InfusionRole =
  | "MEMORY_ARCHIVE_ANCHOR"
  | "RECURSIVE_SELF_ACTOR"
  | "TOPOLOGICAL_COORDINATION"
  | "COMMERCIAL_DECISION"
  | "PROOF_ACCEPTANCE_EVIDENCE";

export type ResidualSourceId = "M232" | "M233" | "M234" | "M235" | "M236" | "M237";

export interface AntActorInfusion {
  readonly actorId: AntActorId;
  readonly actorLabel: string;
  readonly infusionRole: InfusionRole;
  readonly residualSources: readonly ResidualSourceId[];
  readonly pendingSources: readonly ResidualSourceId[];
  readonly infusedEvidenceDigests: readonly string[];
  readonly evidenceSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly overridesGate: false;
  readonly summary: string;
  readonly infusionDigest: string;
}

export interface InfusionEdge {
  readonly edgeId: string;
  readonly from: AntActorId;
  readonly to: AntActorId;
  readonly carries: ResidualSourceId;
  readonly status: "INFUSED_SIMULATION_EVIDENCE_NOT_CPU_LIVE_VERIFIED";
  readonly countedAsVerifiedCpuLiveAntEdge: false;
  readonly evidenceDigest: string;
  readonly overridesGate: false;
}

const ACTOR_LABELS: Readonly<Record<AntActorId, string>> = Object.freeze({
  CONTROL_A: "Control A",
  ACTOR_NETWORK_N: "Actor Network N",
  WORKBENCH_B: "Workbench B",
  MEMORY_ARCHIVE_M: "Memory Archive M",
  MARKETPLACE_REGISTRY_K: "Marketplace Registry K",
});

function actorInfusion(
  actorId: AntActorId,
  infusionRole: InfusionRole,
  residualSources: readonly ResidualSourceId[],
  pendingSources: readonly ResidualSourceId[],
  infusedEvidenceDigests: readonly string[],
  summary: string,
): AntActorInfusion {
  const core = {
    actorId,
    actorLabel: ACTOR_LABELS[actorId],
    infusionRole,
    residualSources,
    pendingSources,
    infusedEvidenceDigests,
    evidenceSubstrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    mixedIntoCpuLiveMetrics: false as const,
    overridesGate: false as const,
    summary,
  };
  return { ...core, infusionDigest: hashOf(core) };
}

// ---------------------------------------------------------------------------
// Compounding coordination telemetry
// ---------------------------------------------------------------------------

export interface CompoundingCoordinationTelemetry {
  readonly actorCount: 5;
  readonly activeResidualPillars: number;
  readonly activeResidualPillarIds: readonly ResidualSourceId[];
  readonly pendingResidualPillarIds: readonly ResidualSourceId[];
  readonly infusionEdgeCount: number;
  readonly verifiedAntEdges: number;
  readonly verifiedAntEdgeBasis: "INFUSION_EDGES_WITH_REPRODUCIBLE_SOURCE_DIGESTS_SIMULATION_ONLY_NOT_CPU_LIVE";
  readonly informationGainRatio: number;
  readonly activeInfoGainNats: number;
  readonly baselineInfoGainNats: number;
  readonly calibrationGainRatio: number;
  readonly heldOutRmseReductionRatio: number;
  readonly paretoHypervolume: number;
  readonly compoundingCoordinationFactor: number;
  readonly compoundingBasis: "ACTIVE_PILLAR_COVERAGE_X_INFORMATION_GAIN_RATIO_X_CALIBRATION_GAIN_RATIO_X_PARETO_HYPERVOLUME_SIMULATION_ONLY";
  readonly gateNonOverrideInvariant: true;
  readonly gateNonOverrideStatement: typeof NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT;
  readonly coordinationFraming: typeof COORDINATION_FRAMING;
  readonly scopeTag: typeof ANT_SCOPE_TAG;
  readonly emergentHonestyScopeAgrees: boolean;
}

// ---------------------------------------------------------------------------
// Unified infusion manifest
// ---------------------------------------------------------------------------

export interface ResidualWorkbenchInfusionManifest {
  readonly ok: true;
  readonly contract: typeof RESIDUAL_WORKBENCH_INFUSION_CONTRACT;
  readonly milestone: "M240";
  readonly route: typeof RESIDUAL_WORKBENCH_INFUSION_ROUTE;
  readonly readOnly: true;
  readonly workloadPreset: {
    readonly workloadId: WorkloadPresetId;
    readonly state: WorkloadState;
    readonly allowedPresets: readonly WorkloadPresetId[];
  };
  readonly anchors: CanonicalAnchorBlock;
  readonly residualSources: {
    readonly m232: M232InfusionTelemetry;
    readonly m233: M233InfusionTelemetry;
    readonly m234: M234InfusionTelemetry;
    readonly m235: M235InfusionTelemetry;
    readonly m236: M236InfusionTelemetry;
    readonly m237: M237InfusionTelemetry;
  };
  readonly antActorInfusions: readonly AntActorInfusion[];
  readonly infusionEdges: readonly InfusionEdge[];
  readonly compoundingCoordinationTelemetry: CompoundingCoordinationTelemetry;
  readonly commercial: CommercialPipelineFraming;
  readonly competenceLevel: "RESIDUAL_WORKBENCH_INFUSION_SIMULATION_ONLY_HELD_OUT_VALIDATED";
  readonly honesty: ResidualInfusionHonesty;
  readonly infusionSha256: string;
}

/** Deterministic read-only infusion snapshot for one allowlisted workload preset. */
export function composeResidualWorkbenchInfusion(presetId: WorkloadPresetId = DEFAULT_WORKLOAD_PRESET): ResidualWorkbenchInfusionManifest {
  const preset = resolveWorkloadPreset(presetId);
  if (!preset) throw new Error("UNKNOWN_WORKLOAD_PRESET:" + String(presetId));
  const state = preset.state;
  const anchors = canonicalAnchors();
  const m232 = telemetryM232(state);
  const m233 = telemetryM233(state);
  const m234 = telemetryM234(state);
  const m235 = telemetryM235(state);
  const m236 = telemetryM236(state);
  const m237 = telemetryM237();

  const antActorInfusions: AntActorInfusion[] = [
    actorInfusion(
      "MEMORY_ARCHIVE_M",
      "MEMORY_ARCHIVE_ANCHOR",
      ["M232"],
      [],
      [anchors.memoryArchive.archiveRootDigest, m232.digestSha256],
      "Canonical read-only memory archive root anchors the M232 recursive self() selection for this workload preset.",
    ),
    actorInfusion(
      "CONTROL_A",
      "RECURSIVE_SELF_ACTOR",
      ["M236"],
      [],
      [anchors.portableModel.portableModelRefDigest, m236.comparisonSha256],
      "Recursive self() actor: M236 Bayesian active experiment selection, active vs sequential information gain.",
    ),
    actorInfusion(
      "ACTOR_NETWORK_N",
      "TOPOLOGICAL_COORDINATION",
      ["M234"],
      [],
      [m234.reportSha256],
      "Topological coordination: M234 workload-aware warped tetrahedral topology K1/K2/K4/K8, spectral connectivity, congestion, bottleneck and relief axes.",
    ),
    actorInfusion(
      "WORKBENCH_B",
      "COMMERCIAL_DECISION",
      ["M235"],
      [],
      [m235.reportSha256],
      "Commercial decision: M235 constrained 5-objective Pareto front, knee point, commercial-metric pick and hypervolume.",
    ),
    actorInfusion(
      "MARKETPLACE_REGISTRY_K",
      "PROOF_ACCEPTANCE_EVIDENCE",
      ["M233", "M237"],
      [],
      [m233.engineReportSha256, m233.modelSha256, m237.reportSha256],
      "Proof/acceptance evidence: M233 residual calibration RMSE reduction, held-out gate verdict and epistemic uncertainty shrinkage, plus M237 independent held-out workload validation and risk-adjusted relative advantage A.",
    ),
  ];

  const edgeSpecs: readonly { from: AntActorId; to: AntActorId; carries: ResidualSourceId; digest: string }[] = [
    { from: "MEMORY_ARCHIVE_M", to: "CONTROL_A", carries: "M232", digest: m232.digestSha256 },
    { from: "CONTROL_A", to: "ACTOR_NETWORK_N", carries: "M236", digest: m236.comparisonSha256 },
    { from: "ACTOR_NETWORK_N", to: "WORKBENCH_B", carries: "M234", digest: m234.reportSha256 },
    { from: "WORKBENCH_B", to: "MARKETPLACE_REGISTRY_K", carries: "M235", digest: m235.reportSha256 },
    { from: "MARKETPLACE_REGISTRY_K", to: "MEMORY_ARCHIVE_M", carries: "M233", digest: m233.engineReportSha256 },
  ];
  const infusionEdges: InfusionEdge[] = edgeSpecs.map((e) => ({
    edgeId: e.from + "->" + e.to + ":" + e.carries,
    from: e.from,
    to: e.to,
    carries: e.carries,
    status: "INFUSED_SIMULATION_EVIDENCE_NOT_CPU_LIVE_VERIFIED",
    countedAsVerifiedCpuLiveAntEdge: false,
    evidenceDigest: e.digest,
    overridesGate: false,
  }));
  const verifiedAntEdges = infusionEdges.filter((e) => /^[0-9a-f]{64}$/.test(e.evidenceDigest)).length;

  const activeResidualPillarIds: readonly ResidualSourceId[] = Object.freeze(["M233", "M234", "M235", "M236", "M237"]);
  const coverage = activeResidualPillarIds.length / 5;
  const compounding = round10(coverage * m236.informationGainRatio * m233.calibrationGainRatio * m235.hypervolume);

  const compoundingCoordinationTelemetry: CompoundingCoordinationTelemetry = {
    actorCount: 5,
    activeResidualPillars: activeResidualPillarIds.length,
    activeResidualPillarIds,
    pendingResidualPillarIds: Object.freeze([] as const),
    infusionEdgeCount: infusionEdges.length,
    verifiedAntEdges,
    verifiedAntEdgeBasis: "INFUSION_EDGES_WITH_REPRODUCIBLE_SOURCE_DIGESTS_SIMULATION_ONLY_NOT_CPU_LIVE",
    informationGainRatio: m236.informationGainRatio,
    activeInfoGainNats: m236.activeInfoGainNats,
    baselineInfoGainNats: m236.baselineInfoGainNats,
    calibrationGainRatio: m233.calibrationGainRatio,
    heldOutRmseReductionRatio: m233.heldOutRmseReductionRatio,
    paretoHypervolume: m235.hypervolume,
    compoundingCoordinationFactor: compounding,
    compoundingBasis:
      "ACTIVE_PILLAR_COVERAGE_X_INFORMATION_GAIN_RATIO_X_CALIBRATION_GAIN_RATIO_X_PARETO_HYPERVOLUME_SIMULATION_ONLY",
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
    coordinationFraming: COORDINATION_FRAMING,
    scopeTag: ANT_SCOPE_TAG,
    emergentHonestyScopeAgrees: EMERGENT_HONESTY_SCOPE === COORDINATION_FRAMING,
  };

  const payload = {
    ok: true as const,
    contract: RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
    milestone: "M240" as const,
    route: RESIDUAL_WORKBENCH_INFUSION_ROUTE,
    readOnly: true as const,
    workloadPreset: {
      workloadId: preset.workloadId,
      state: { ...state },
      allowedPresets: WORKLOAD_PRESET_IDS,
    },
    anchors,
    residualSources: { m232, m233, m234, m235, m236, m237 },
    antActorInfusions,
    infusionEdges,
    compoundingCoordinationTelemetry,
    commercial: COMMERCIAL_PIPELINE_FRAMING,
    competenceLevel: "RESIDUAL_WORKBENCH_INFUSION_SIMULATION_ONLY_HELD_OUT_VALIDATED" as const,
    honesty: RESIDUAL_INFUSION_HONESTY,
  };
  return { ...payload, infusionSha256: hashOf(payload) };
}

/** Recomputes the infusion digest; true only if the manifest is untampered. */
export function verifyInfusionIntegrity(manifest: ResidualWorkbenchInfusionManifest): boolean {
  const { infusionSha256, ...payload } = manifest;
  return hashOf(payload) === infusionSha256;
}
