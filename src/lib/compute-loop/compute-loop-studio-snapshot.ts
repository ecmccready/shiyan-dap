/**
 * M284 - Read-Only Commercial Loop Studio API snapshot
 * (PR 17 of 20 in the M268-M287 sequential rollout; Pass 2: Commercial Compute/Silicon
 * End-to-End UI/UX Loop).
 *
 * Builds one deterministic, sealed studio snapshot that powers the End-to-End
 * Compute/Silicon Commercial Loop Studio UI (M285 + M286). Every section is read from a
 * live origin/main module:
 *   - M268 constraint independence and recursive self-advancement (S_0 -> S_4).
 *   - M269 dual-envelope Relative VC clarity (M263 scaled and M267 native, never mixed).
 *   - M273 5-component CPU_LIVE cost attribution and CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY shift.
 *   - M276 compounding network curve (N = 1..8 anchored to M266 CPU_LIVE; N = 16, 32, 64 projected).
 *   - M278 commercial intake and 11D auto-profiler.
 *   - M279 interactive dry-run optimizer and before/after VC estimator.
 *   - M280 proprietary artifact catalog and tenant-safe exchange (summary only; no private payloads).
 *   - M281 7-stage Workspace A <-> Workbench B closed-loop pipeline.
 *
 * The deterministic base snapshot is cached in-module after the first build, so later
 * requests and interactive dry-run queries return without re-running M278/M281.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate; Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false); customer
 * savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; the physical board remains "needs real board".
 * Pure computation: no writes, no persistence, no network, no secrets.
 */
import { hashOf } from "../aethel-v1/sha256";
import { M253_HONESTY_FOOTER, WORKLOAD_CLASSES, type WorkloadClass } from "../production-execution/recursive-cost-harness";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
  verifySelfAdvancementStateSeal,
} from "../self-advancement/recursive-self-advancement";
import {
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
} from "../self-advancement/reference-envelope-calibration";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyClassAttributionRecordSeal,
  verifyCostAttributionManifestSeal,
  type AttributionComponent,
} from "../self-advancement/multiscale-cost-attribution";
import {
  runCompoundingNetworkSimulator,
  verifyCompoundingSimulatorManifestSeal,
  type ScaleProvenance,
} from "../self-advancement/compounding-network-simulator";
import {
  runCanonicalWorkloadIntakeSuite,
  verifyProfiledIntakeRecordSeal,
  verifyWorkloadIntakeManifestSeal,
} from "./workload-intake-profiler";
import {
  CANONICAL_BUDGET_TIERS,
  ENVELOPE_VIEW_SELECTIONS,
  MAX_BUDGET_UNITS,
  MIN_BUDGET_UNITS,
  runDryRunVcEstimator,
  runCanonicalDryRunEstimatorSuite,
  verifyDryRunEstimatorManifestSeal,
  verifyDryRunRecordSeal,
  type DryRunRecord,
} from "./dry-run-vc-estimator";
import {
  runArtifactCatalogExchangeEvaluation,
  verifyArtifactCatalogManifestSeal,
  verifyExchangeEntrySeal,
} from "./artifact-catalog-exchange";
import {
  PIPELINE_STAGES,
  buildPipelineStateMachineManifest,
  verifyPipelineStateMachineManifestSeal,
  type PipelineStage,
} from "./workspace-workbench-pipeline";

export const M284_CONTRACT = "aethel.compute-loop.compute-loop-studio/1" as const;
export const M284_MILESTONE = "M284" as const;
export const M284_SCHEMA_VERSION = "m284-compute-loop-studio-snapshot-v1" as const;
export const M284_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M284_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M284_PASS = "Pass 2: Commercial Compute/Silicon End-to-End UI/UX Loop" as const;
export const M284_ROUTE = "/api/v1/orchestrator/compute-loop-studio" as const;
export const M284_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M284_COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

export const STUDIO_INTERACTIVE_QUERY_KEYS: readonly string[] = Object.freeze([
  "workloadClass",
  "budgetUnits",
  "includeVirtualSiliconEvidence",
  "envelopeView",
]);

export const STUDIO_DEFAULT_INTERACTIVE_BUDGET_UNITS = 10 as const;

export interface StudioHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly cpuIsSoleLiveCustomerExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly readOnly: true;
  readonly mutationsOrWrites: false;
  readonly costUnitLabel: typeof M284_COST_UNIT_LABEL;
}

export const M284_HONESTY_POSTURE: StudioHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE" as const,
  cpuIsSoleLiveCustomerExecutionSubstrate: true as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  fourDScpStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  physicalBoardStatus: "needs real board" as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  readOnly: true as const,
  mutationsOrWrites: false as const,
  costUnitLabel: M284_COST_UNIT_LABEL,
});

export interface StudioUpstreamAnchor {
  readonly milestone: "M268" | "M269" | "M273" | "M276" | "M278" | "M279" | "M280" | "M281";
  readonly module: string;
  readonly manifestSha256: string;
  readonly manifestSealVerified: boolean;
}

export interface StudioConstraintIndependenceSection {
  readonly source: "M268_RECURSIVE_SELF_ADVANCEMENT";
  readonly stateEquation: string;
  readonly constraintIndependencePrinciple: string;
  readonly externalConstraints: readonly {
    readonly constraintId: string;
    readonly status: "UNAVAILABLE_EXTERNAL_CONSTRAINT";
    readonly blocksSystemProgress: false;
    readonly blockedObjective: string;
    readonly locallyAdvanceableAlternative: string;
  }[];
  readonly blockedObjectivesCount: number;
  readonly systemBlocked: boolean;
  readonly allExternalConstraintsUnavailable: boolean;
  readonly advanceableLocalFrontierCount: number;
  readonly trajectory: readonly {
    readonly label: string;
    readonly stepIndex: number;
    readonly verifiedCapabilitiesCount: number;
    readonly cumulativeVerifiedDeltaJ: number;
    readonly stateDigestSha256: string;
    readonly stateSealVerified: boolean;
  }[];
  readonly verifiedSteps: number;
  readonly allStepsAdvancedVerified: boolean;
  readonly strictlyMonotoneStateGrowth: boolean;
  readonly cumulativeVerifiedDeltaJ: number;
  readonly allFaultProbesRejectedAndPreserved: boolean;
}

export interface StudioDualEnvelopeSection {
  readonly source: "M269_REFERENCE_ENVELOPE_CALIBRATION";
  readonly envelopes: readonly {
    readonly envelopeId: string;
    readonly publishedBy: "M263" | "M267";
    readonly denominatorUnits: string;
    readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  }[];
  readonly meanScaledEnvelopeRelativeVC: number;
  readonly meanNativeEnvelopeRelativeVC: number;
  readonly meanEnvelopeConversionFactor: number;
  readonly allSameUnderlyingCpuLiveRun: boolean;
  readonly allBridgeConsistent: boolean;
  readonly crossEnvelopeComparisonAllowed: false;
  readonly classes: readonly {
    readonly classId: WorkloadClass;
    readonly scaledEnvelopeId: string;
    readonly scaledPublishedRelativeVC: number;
    readonly nativeEnvelopeId: string;
    readonly nativePublishedRelativeVC: number;
    readonly envelopeConversionFactor: number;
  }[];
}

export interface StudioMultiscaleCostSection {
  readonly source: "M273_MULTISCALE_COST_ATTRIBUTION";
  readonly substrate: "CPU_LIVE";
  readonly components: readonly AttributionComponent[];
  readonly classes: readonly {
    readonly classId: WorkloadClass;
    readonly baselineJ: number;
    readonly optimizedJ: number;
    readonly deltaJ: number;
    readonly baselineComponents: Readonly<Record<AttributionComponent, number>>;
    readonly optimizedComponents: Readonly<Record<AttributionComponent, number>>;
    readonly baselineConserved: boolean;
    readonly optimizedConserved: boolean;
    readonly deltaAttributionExact: boolean;
    readonly optimizedDominantBottleneck: AttributionComponent;
    readonly primaryReductionDriver: AttributionComponent;
    readonly multiscale: readonly {
      readonly tier: "CELL" | "CLUSTER" | "GLOBAL";
      readonly substrate: "SIMULATION_ONLY";
      readonly evidenceOnly: true;
      readonly canOverrideCpuGate: false;
      readonly physicalHardwareMeasurement: false;
      readonly dominantBottleneck: AttributionComponent;
    }[];
    readonly recordSealVerified: boolean;
  }[];
  readonly aggregateBaselineJ: number;
  readonly aggregateOptimizedJ: number;
  readonly aggregateDeltaJ: number;
  readonly allClassesShiftTowardCommunicationAtGlobal: boolean;
  readonly allMultiscaleTiersSimulationOnly: boolean;
}

export interface StudioCompoundingSection {
  readonly source: "M276_COMPOUNDING_NETWORK_SIMULATOR";
  readonly boundedModel: string;
  readonly points: readonly {
    readonly reuseCountN: number;
    readonly provenance: ScaleProvenance;
    readonly meanWarmNetworkLift: number;
    readonly meanWarmSearchCostPerWorkload: number;
    readonly marginalLiftFromPreviousDoubling: number | null;
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  }[];
  readonly saturationAsymptoteLMax: number;
  readonly meanLiftAtN8: number;
  readonly liftStrictlyIncreasing: boolean;
  readonly strictlyDiminishingMarginalReturns: boolean;
  readonly projectedScalePoints: readonly number[];
  readonly projectedScalePointsStatus: "SIMULATION_ONLY_BOUNDED_PROJECTION";
}

export interface StudioIntakeSection {
  readonly source: "M278_WORKLOAD_INTAKE_PROFILER";
  readonly commercialLoopStage: "COMMERCIAL_ENTRY_INTAKE";
  readonly records: readonly {
    readonly intakeId: string;
    readonly suiteRole: string;
    readonly workloadName: string;
    readonly kernelFamily: string;
    readonly warmStartDecision: string;
    readonly nearestWorkloadClass: WorkloadClass | null;
    readonly similarity: number | null;
    readonly claimedTransferLift: null;
    readonly requestedSubstrate: string;
    readonly routingDecision: string;
    readonly blocksSystemProgress: false;
    readonly fingerprintSha256: string;
    readonly recordSealVerified: boolean;
  }[];
  readonly totalProfiled: number;
  readonly commercialWorkloads: number;
  readonly warmStartMatched: number;
  readonly coldStartFallback: number;
  readonly redirectedSubstrateRequests: number;
}

export interface StudioDryRunSection {
  readonly source: "M279_DRY_RUN_VC_ESTIMATOR";
  readonly budgetBounds: { readonly min: number; readonly max: number };
  readonly canonicalBudgetTiers: readonly number[];
  readonly envelopeViewSelections: readonly string[];
  readonly records: readonly {
    readonly workloadClass: WorkloadClass;
    readonly budgetUnits: number;
    readonly beforeJ: number;
    readonly afterJ: number;
    readonly deltaJ: number;
    readonly vcGainRatio: number;
    readonly exactnessVerified: boolean;
    readonly cpuGatePassed: boolean;
    readonly dryRunRecordSha256: string;
    readonly recordSealVerified: boolean;
  }[];
  readonly recordCount: number;
  readonly budgetMonotonicityHeld: boolean;
  readonly interactiveDefaults: {
    readonly workloadClass: "CANONICAL_FOUR_CLASS_SUITE";
    readonly budgetUnits: typeof STUDIO_DEFAULT_INTERACTIVE_BUDGET_UNITS;
    readonly includeVirtualSiliconEvidence: true;
    readonly envelopeView: "BOTH_LABELED";
  };
}

export interface StudioCatalogExchangeSection {
  readonly source: "M280_ARTIFACT_CATALOG_EXCHANGE";
  readonly privateEntryCount: number;
  readonly exchangeEntryCount: number;
  readonly sameTenantPrivateGrants: number;
  readonly crossTenantPrivateDenials: number;
  readonly anonymizedExchangeGrants: number;
  readonly crossTenantPrivateArtifactsLeaked: number;
  readonly exchangeEntriesWithLeakage: number;
  readonly faultProbesRejected: number;
  readonly faultProbeCount: number;
  readonly exchangeEntries: readonly {
    readonly exchangeEntryId: string;
    readonly workloadClass: WorkloadClass;
    readonly requiresConsumerCpuLiveReverification: true;
    readonly claimedTransferLift: null;
    readonly exchangeEntrySealSha256: string;
    readonly exchangeEntrySealVerified: boolean;
  }[];
  readonly privatePayloadsIncluded: false;
}

export interface StudioPipelineSection {
  readonly source: "M281_WORKSPACE_WORKBENCH_PIPELINE";
  readonly stages: readonly {
    readonly stageIndex: number;
    readonly stage: PipelineStage;
    readonly m262CustomerPipelineLabel: string;
    readonly virtualSiliconEvidenceAllowed: boolean;
  }[];
  readonly classLoops: readonly {
    readonly classId: WorkloadClass;
    readonly completed: boolean;
    readonly chainVerified: boolean;
    readonly stagesTraversed: readonly PipelineStage[];
    readonly stageStateDigestsSha256: readonly string[];
    readonly virtualSiliconEvidenceStages: readonly PipelineStage[];
    readonly baselineJ: number;
    readonly finalJ: number;
    readonly deltaJ: number;
    readonly customerAcceptanceStatus: string;
    readonly paidConversionReadiness: string;
    readonly finalStageStateDigestSha256: string;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  }[];
  readonly classesCompletingClosedLoop: number;
  readonly allChainsVerified: boolean;
  readonly virtualSiliconEvidenceStagesObserved: readonly PipelineStage[];
  readonly virtualSiliconPlacementRuleHeld: boolean;
  readonly faultProbesRejected: number;
  readonly faultProbeCount: number;
}

export interface ComputeLoopStudioSnapshotBody {
  readonly schemaVersion: typeof M284_SCHEMA_VERSION;
  readonly contract: typeof M284_CONTRACT;
  readonly milestone: typeof M284_MILESTONE;
  readonly sequence: typeof M284_SEQUENCE;
  readonly pass: typeof M284_PASS;
  readonly firstVertical: typeof M284_FIRST_VERTICAL;
  readonly route: typeof M284_ROUTE;
  readonly method: "GET";
  readonly upstreamAnchors: readonly StudioUpstreamAnchor[];
  readonly allUpstreamSealsVerified: boolean;
  readonly constraintIndependence: StudioConstraintIndependenceSection;
  readonly dualEnvelope: StudioDualEnvelopeSection;
  readonly multiscaleCostAttribution: StudioMultiscaleCostSection;
  readonly compoundingNetworkCurve: StudioCompoundingSection;
  readonly commercialIntake: StudioIntakeSection;
  readonly dryRunEstimator: StudioDryRunSection;
  readonly catalogExchange: StudioCatalogExchangeSection;
  readonly pipeline: StudioPipelineSection;
  readonly honestyPosture: StudioHonestyPosture;
  readonly honestyFooter: string;
}

export interface ComputeLoopStudioSnapshot extends ComputeLoopStudioSnapshotBody {
  readonly studioSnapshotManifestSha256: string;
}

let cachedBaseSnapshot: ComputeLoopStudioSnapshot | null = null;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

function buildSnapshotUncached(): ComputeLoopStudioSnapshot {
  const m268 = runRecursiveSelfAdvancementEvaluation();
  const m269 = buildReferenceEnvelopeCalibration();
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m276 = runCompoundingNetworkSimulator();
  const m278 = runCanonicalWorkloadIntakeSuite();
  const m279 = runCanonicalDryRunEstimatorSuite().manifest;
  const m280 = runArtifactCatalogExchangeEvaluation().manifest;
  const m281 = buildPipelineStateMachineManifest();

  const upstreamAnchors: StudioUpstreamAnchor[] = [
    {
      milestone: "M268",
      module: "src/lib/self-advancement/recursive-self-advancement.ts",
      manifestSha256: m268.advancementManifestSha256,
      manifestSealVerified: verifySelfAdvancementManifestSeal(m268),
    },
    {
      milestone: "M269",
      module: "src/lib/self-advancement/reference-envelope-calibration.ts",
      manifestSha256: m269.calibrationEnvelopeManifestSha256,
      manifestSealVerified: verifyReferenceEnvelopeCalibrationSeal(m269),
    },
    {
      milestone: "M273",
      module: "src/lib/self-advancement/multiscale-cost-attribution.ts",
      manifestSha256: m273.costAttributionManifestSha256,
      manifestSealVerified: verifyCostAttributionManifestSeal(m273),
    },
    {
      milestone: "M276",
      module: "src/lib/self-advancement/compounding-network-simulator.ts",
      manifestSha256: m276.compoundingSimulatorManifestSha256,
      manifestSealVerified: verifyCompoundingSimulatorManifestSeal(m276),
    },
    {
      milestone: "M278",
      module: "src/lib/compute-loop/workload-intake-profiler.ts",
      manifestSha256: m278.workloadIntakeManifestSha256,
      manifestSealVerified: verifyWorkloadIntakeManifestSeal(m278),
    },
    {
      milestone: "M279",
      module: "src/lib/compute-loop/dry-run-vc-estimator.ts",
      manifestSha256: m279.dryRunEstimatorManifestSha256,
      manifestSealVerified: verifyDryRunEstimatorManifestSeal(m279),
    },
    {
      milestone: "M280",
      module: "src/lib/compute-loop/artifact-catalog-exchange.ts",
      manifestSha256: m280.artifactCatalogManifestSha256,
      manifestSealVerified: verifyArtifactCatalogManifestSeal(m280),
    },
    {
      milestone: "M281",
      module: "src/lib/compute-loop/workspace-workbench-pipeline.ts",
      manifestSha256: m281.pipelineStateMachineManifestSha256,
      manifestSealVerified: verifyPipelineStateMachineManifestSeal(m281),
    },
  ];

  const constraintIndependence: StudioConstraintIndependenceSection = {
    source: "M268_RECURSIVE_SELF_ADVANCEMENT",
    stateEquation: m268.stateEquation,
    constraintIndependencePrinciple: m268.constraintIndependencePrinciple,
    externalConstraints: m268.externalConstraints.map((c) => ({
      constraintId: c.constraintId,
      status: c.status,
      blocksSystemProgress: c.blocksSystemProgress,
      blockedObjective: c.blockedObjective,
      locallyAdvanceableAlternative: c.locallyAdvanceableAlternative,
    })),
    blockedObjectivesCount: m268.constraintSummary.blockedObjectivesCount,
    systemBlocked: m268.constraintSummary.systemBlocked,
    allExternalConstraintsUnavailable: m268.constraintSummary.allExternalConstraintsUnavailable,
    advanceableLocalFrontierCount: m268.constraintSummary.advanceableLocalFrontierCount,
    trajectory: m268.trajectory.map((t) => ({
      label: t.label,
      stepIndex: t.state.stepIndex,
      verifiedCapabilitiesCount: t.state.verifiedCapabilitiesCount,
      cumulativeVerifiedDeltaJ: t.state.cumulativeVerifiedDeltaJ,
      stateDigestSha256: t.state.stateDigestSha256,
      stateSealVerified: verifySelfAdvancementStateSeal(t.state),
    })),
    verifiedSteps: m268.summary.verifiedSteps,
    allStepsAdvancedVerified: m268.summary.allStepsAdvancedVerified,
    strictlyMonotoneStateGrowth: m268.summary.strictlyMonotoneStateGrowth,
    cumulativeVerifiedDeltaJ: m268.summary.cumulativeVerifiedDeltaJ,
    allFaultProbesRejectedAndPreserved: m268.summary.allFaultProbesRejectedAndPreserved,
  };

  const dualEnvelope: StudioDualEnvelopeSection = {
    source: "M269_REFERENCE_ENVELOPE_CALIBRATION",
    envelopes: m269.envelopes.map((e) => ({
      envelopeId: e.envelopeId,
      publishedBy: e.publishedBy,
      denominatorUnits: e.denominatorUnits,
      referenceEnvelopeStatus: e.referenceEnvelopeStatus,
    })),
    meanScaledEnvelopeRelativeVC: m269.aggregate.meanScaledEnvelopeRelativeVC,
    meanNativeEnvelopeRelativeVC: m269.aggregate.meanNativeEnvelopeRelativeVC,
    meanEnvelopeConversionFactor: m269.aggregate.meanEnvelopeConversionFactor,
    allSameUnderlyingCpuLiveRun: m269.aggregate.allSameUnderlyingCpuLiveRun,
    allBridgeConsistent: m269.aggregate.allBridgeConsistent,
    crossEnvelopeComparisonAllowed: false,
    classes: m269.classes.map((c) => ({
      classId: c.classId,
      scaledEnvelopeId: c.scaledEnvelope.envelopeId,
      scaledPublishedRelativeVC: c.scaledEnvelope.publishedRelativeVC,
      nativeEnvelopeId: c.nativeEnvelope.envelopeId,
      nativePublishedRelativeVC: c.nativeEnvelope.publishedRelativeVC,
      envelopeConversionFactor: c.envelopeConversionFactor,
    })),
  };

  const multiscaleCostAttribution: StudioMultiscaleCostSection = {
    source: "M273_MULTISCALE_COST_ATTRIBUTION",
    substrate: "CPU_LIVE",
    components: [...m273.components],
    classes: m273.classes.map((c) => ({
      classId: c.classId,
      baselineJ: c.baseline.totalJ,
      optimizedJ: c.optimized.totalJ,
      deltaJ: c.deltaJ,
      baselineComponents: c.baseline.components,
      optimizedComponents: c.optimized.components,
      baselineConserved: c.baseline.conserved,
      optimizedConserved: c.optimized.conserved,
      deltaAttributionExact: c.deltaAttributionExact,
      optimizedDominantBottleneck: c.optimizedDominantBottleneck,
      primaryReductionDriver: c.primaryReductionDriver,
      multiscale: c.multiscale.tiers.map((t) => ({
        tier: t.tier,
        substrate: t.substrate,
        evidenceOnly: t.evidenceOnly,
        canOverrideCpuGate: t.canOverrideCpuGate,
        physicalHardwareMeasurement: t.physicalHardwareMeasurement,
        dominantBottleneck: t.dominantBottleneck,
      })),
      recordSealVerified: verifyClassAttributionRecordSeal(c),
    })),
    aggregateBaselineJ: m273.summary.aggregateBaselineJ,
    aggregateOptimizedJ: m273.summary.aggregateOptimizedJ,
    aggregateDeltaJ: m273.summary.aggregateDeltaJ,
    allClassesShiftTowardCommunicationAtGlobal: m273.summary.allClassesShiftTowardCommunicationAtGlobal,
    allMultiscaleTiersSimulationOnly: m273.summary.allMultiscaleTiersSimulationOnly,
  };

  const compoundingNetworkCurve: StudioCompoundingSection = {
    source: "M276_COMPOUNDING_NETWORK_SIMULATOR",
    boundedModel: m276.boundedModel,
    points: m276.aggregateCurve.points.map((p) => ({
      reuseCountN: p.reuseCountN,
      provenance: p.provenance,
      meanWarmNetworkLift: p.meanWarmNetworkLift,
      meanWarmSearchCostPerWorkload: p.meanWarmSearchCostPerWorkload,
      marginalLiftFromPreviousDoubling: p.marginalLiftFromPreviousDoubling,
      evidenceOnly: true,
      canOverrideCpuGate: false,
    })),
    saturationAsymptoteLMax: m276.aggregateCurve.saturationAsymptoteLMax,
    meanLiftAtN8: m276.aggregateCurve.meanLiftAtN8,
    liftStrictlyIncreasing: m276.aggregateCurve.liftStrictlyIncreasing,
    strictlyDiminishingMarginalReturns: m276.aggregateCurve.strictlyDiminishingMarginalReturns,
    projectedScalePoints: [...m276.projectedScalePoints],
    projectedScalePointsStatus: "SIMULATION_ONLY_BOUNDED_PROJECTION",
  };

  const commercialIntake: StudioIntakeSection = {
    source: "M278_WORKLOAD_INTAKE_PROFILER",
    commercialLoopStage: m278.commercialLoopStage,
    records: m278.intakeRecords.map((r) => ({
      intakeId: r.intakeId,
      suiteRole: r.suiteRole,
      workloadName: r.workloadName,
      kernelFamily: r.kernelFamily,
      warmStartDecision: r.warmStart.decision,
      nearestWorkloadClass: r.warmStart.nearestWorkloadClass,
      similarity: r.warmStart.similarity,
      claimedTransferLift: null,
      requestedSubstrate: r.substrateRouting.requestedSubstrate,
      routingDecision: r.substrateRouting.routingDecision,
      blocksSystemProgress: r.substrateRouting.blocksSystemProgress,
      fingerprintSha256: r.fingerprintSha256,
      recordSealVerified: verifyProfiledIntakeRecordSeal(r),
    })),
    totalProfiled: m278.suiteSummary.totalProfiled,
    commercialWorkloads: m278.suiteSummary.commercialWorkloads,
    warmStartMatched: m278.suiteSummary.warmStartMatched,
    coldStartFallback: m278.suiteSummary.coldStartFallback,
    redirectedSubstrateRequests: m278.suiteSummary.redirectedSubstrateRequests,
  };

  const dryRunEstimator: StudioDryRunSection = {
    source: "M279_DRY_RUN_VC_ESTIMATOR",
    budgetBounds: { min: MIN_BUDGET_UNITS, max: MAX_BUDGET_UNITS },
    canonicalBudgetTiers: [...CANONICAL_BUDGET_TIERS],
    envelopeViewSelections: [...ENVELOPE_VIEW_SELECTIONS],
    records: m279.records.map((r) => ({
      workloadClass: r.workloadClass,
      budgetUnits: r.budgetUnits,
      beforeJ: r.beforeJ,
      afterJ: r.afterJ,
      deltaJ: r.deltaJ,
      vcGainRatio: r.vcGainRatio,
      exactnessVerified: r.exactnessVerified,
      cpuGatePassed: r.cpuGateVerdict.passed,
      dryRunRecordSha256: r.dryRunRecordSha256,
      recordSealVerified: verifyDryRunRecordSeal(r),
    })),
    recordCount: m279.recordCount,
    budgetMonotonicityHeld: m279.budgetMonotonicityHeld,
    interactiveDefaults: {
      workloadClass: "CANONICAL_FOUR_CLASS_SUITE",
      budgetUnits: STUDIO_DEFAULT_INTERACTIVE_BUDGET_UNITS,
      includeVirtualSiliconEvidence: true,
      envelopeView: "BOTH_LABELED",
    },
  };

  const catalogExchange: StudioCatalogExchangeSection = {
    source: "M280_ARTIFACT_CATALOG_EXCHANGE",
    privateEntryCount: m280.summary.privateEntryCount,
    exchangeEntryCount: m280.summary.exchangeEntryCount,
    sameTenantPrivateGrants: m280.summary.sameTenantPrivateGrants,
    crossTenantPrivateDenials: m280.summary.crossTenantPrivateDenials,
    anonymizedExchangeGrants: m280.summary.anonymizedExchangeGrants,
    crossTenantPrivateArtifactsLeaked: m280.summary.crossTenantPrivateArtifactsLeaked,
    exchangeEntriesWithLeakage: m280.summary.exchangeEntriesWithLeakage,
    faultProbesRejected: m280.summary.faultProbesRejected,
    faultProbeCount: m280.summary.faultProbeCount,
    exchangeEntries: m280.structuralExchangeCatalog.map((e) => ({
      exchangeEntryId: e.exchangeEntryId,
      workloadClass: e.workloadClass,
      requiresConsumerCpuLiveReverification: e.requiresConsumerCpuLiveReverification,
      claimedTransferLift: e.claimedTransferLift,
      exchangeEntrySealSha256: e.exchangeEntrySealSha256,
      exchangeEntrySealVerified: verifyExchangeEntrySeal(e),
    })),
    privatePayloadsIncluded: false,
  };

  const pipeline: StudioPipelineSection = {
    source: "M281_WORKSPACE_WORKBENCH_PIPELINE",
    stages: m281.stages.map((s) => ({
      stageIndex: s.stageIndex,
      stage: s.stage,
      m262CustomerPipelineLabel: s.m262CustomerPipelineLabel,
      virtualSiliconEvidenceAllowed: s.virtualSiliconEvidenceAllowed,
    })),
    classLoops: m281.classLoops.map((l) => ({
      classId: l.classId,
      completed: l.completed,
      chainVerified: l.chainVerified,
      stagesTraversed: [...l.stagesTraversed],
      stageStateDigestsSha256: l.ledger.map((e) => e.stageStateDigestSha256),
      virtualSiliconEvidenceStages: [...l.virtualSiliconEvidenceStages],
      baselineJ: l.cpuLiveProof.baselineJ,
      finalJ: l.cpuLiveProof.finalJ,
      deltaJ: l.cpuLiveProof.deltaJ,
      customerAcceptanceStatus: l.customerAcceptanceStatus,
      paidConversionReadiness: l.paidConversionReadiness,
      finalStageStateDigestSha256: l.finalStageStateDigestSha256,
      customerSavingsStatus: l.customerSavingsStatus,
    })),
    classesCompletingClosedLoop: m281.summary.classesCompletingClosedLoop,
    allChainsVerified: m281.summary.allChainsVerified,
    virtualSiliconEvidenceStagesObserved: [...m281.summary.virtualSiliconEvidenceStagesObserved],
    virtualSiliconPlacementRuleHeld: m281.summary.virtualSiliconPlacementRuleHeld,
    faultProbesRejected: m281.summary.faultProbesRejected,
    faultProbeCount: m281.summary.faultProbeCount,
  };

  const body: ComputeLoopStudioSnapshotBody = {
    schemaVersion: M284_SCHEMA_VERSION,
    contract: M284_CONTRACT,
    milestone: M284_MILESTONE,
    sequence: M284_SEQUENCE,
    pass: M284_PASS,
    firstVertical: M284_FIRST_VERTICAL,
    route: M284_ROUTE,
    method: "GET",
    upstreamAnchors,
    allUpstreamSealsVerified: upstreamAnchors.every((a) => a.manifestSealVerified),
    constraintIndependence,
    dualEnvelope,
    multiscaleCostAttribution,
    compoundingNetworkCurve,
    commercialIntake,
    dryRunEstimator,
    catalogExchange,
    pipeline,
    honestyPosture: M284_HONESTY_POSTURE,
    honestyFooter: M284_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, studioSnapshotManifestSha256: hashOf(body) });
}

/** Builds the deterministic base snapshot on first call and returns the cached copy afterwards. */
export function buildComputeLoopStudioSnapshot(): ComputeLoopStudioSnapshot {
  if (cachedBaseSnapshot === null) cachedBaseSnapshot = buildSnapshotUncached();
  return cachedBaseSnapshot;
}

/** Rebuilds the snapshot from live origin/main modules without reading or writing the cache. */
export function buildComputeLoopStudioSnapshotFresh(): ComputeLoopStudioSnapshot {
  return buildSnapshotUncached();
}

export interface StudioSealVerification {
  readonly verified: boolean;
  readonly sealMatches: boolean;
  readonly honestyBoundariesHeld: boolean;
  readonly upstreamSealsVerified: boolean;
  readonly sectionsConsistent: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HEX64 = /^[0-9a-f]{64}$/;

/** Recursively scans for honesty-boundary breaches anywhere in the snapshot. */
function collectHonestyBreaches(value: unknown, pathLabel: string, out: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => collectHonestyBreaches(v, pathLabel + "[" + i + "]", out));
    return;
  }
  if (!isRecord(value)) return;
  for (const [k, v] of Object.entries(value)) {
    const here = pathLabel + "." + k;
    if ((k === "canOverrideCpuGate" || k === "virtualSiliconOverridesCpuGate" || k === "cpuGateOverride") && v !== false) {
      out.push(here + " must be false");
    }
    if (k === "evidenceOnly" && v !== true) out.push(here + " must be true");
    if (k === "claimedAchievedSavings" && v !== false) out.push(here + " must be false");
    if (k === "customerSavingsStatus" && v !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      out.push(here + " must be UNMEASURED_UNTIL_CUSTOMER_RUN");
    }
    if (k === "physicalBoardStatus" && v !== "needs real board") out.push(here + " must be \"needs real board\"");
    if (k === "acquisitionGate" && v !== "LOCKED (0 of 5)") out.push(here + " must be LOCKED (0 of 5)");
    if (k === "substrateStatus" && v !== "CPU_LIVE") out.push(here + " must be CPU_LIVE");
    if (k === "virtualSiliconMode" && v !== "SIMULATION_ONLY") out.push(here + " must be SIMULATION_ONLY");
    if (k === "crossEnvelopeComparisonAllowed" && v !== false) out.push(here + " must be false");
    if ((k === "measuredCustomerSavings" || k === "achievedSavings") && v !== null && v !== undefined) {
      out.push(here + " must not carry a measured customer savings value");
    }
    collectHonestyBreaches(v, here, out);
  }
}

/** Recomputes studioSnapshotManifestSha256 and verifies all honesty boundaries and section consistency. */
export function verifyComputeLoopStudioSnapshotSeal(snapshot: unknown): StudioSealVerification {
  const reasons: string[] = [];
  if (!isRecord(snapshot)) {
    return {
      verified: false,
      sealMatches: false,
      honestyBoundariesHeld: false,
      upstreamSealsVerified: false,
      sectionsConsistent: false,
      reasons: ["snapshot must be an object"],
    };
  }
  const rest: Record<string, unknown> = { ...snapshot };
  const claimed = rest.studioSnapshotManifestSha256;
  delete rest.studioSnapshotManifestSha256;
  let sealMatches = false;
  try {
    sealMatches = typeof claimed === "string" && HEX64.test(claimed) && hashOf(rest) === claimed;
  } catch {
    sealMatches = false;
  }
  if (!sealMatches) reasons.push("studioSnapshotManifestSha256 mismatch");

  const breaches: string[] = [];
  collectHonestyBreaches(snapshot, "snapshot", breaches);
  const hp = snapshot.honestyPosture;
  if (!isRecord(hp)) {
    breaches.push("honestyPosture missing");
  } else {
    const expected: Record<string, unknown> = { ...M284_HONESTY_POSTURE };
    for (const [k, v] of Object.entries(expected)) {
      if (hp[k] !== v) breaches.push("honestyPosture." + k + " mismatch");
    }
  }
  if (snapshot.honestyFooter !== M284_HONESTY_FOOTER) breaches.push("honestyFooter mismatch");
  if (snapshot.milestone !== M284_MILESTONE) breaches.push("milestone mismatch");
  const honestyBoundariesHeld = breaches.length === 0;
  reasons.push(...breaches);

  const anchors = snapshot.upstreamAnchors;
  const upstreamSealsVerified =
    Array.isArray(anchors) &&
    anchors.length === 8 &&
    anchors.every(
      (a) =>
        isRecord(a) &&
        a.manifestSealVerified === true &&
        typeof a.manifestSha256 === "string" &&
        HEX64.test(a.manifestSha256),
    ) &&
    snapshot.allUpstreamSealsVerified === true;
  if (!upstreamSealsVerified) reasons.push("upstream anchors not fully sealed");

  const s = snapshot as unknown as Partial<ComputeLoopStudioSnapshot>;
  const ci = s.constraintIndependence;
  const de = s.dualEnvelope;
  const mc = s.multiscaleCostAttribution;
  const cn = s.compoundingNetworkCurve;
  const it = s.commercialIntake;
  const dr = s.dryRunEstimator;
  const cx = s.catalogExchange;
  const pl = s.pipeline;
  const sectionsConsistent =
    !!ci &&
    ci.externalConstraints.length === 3 &&
    ci.externalConstraints.every((c) => c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT" && c.blocksSystemProgress === false) &&
    ci.systemBlocked === false &&
    ci.trajectory.length === 5 &&
    ci.trajectory.every((t) => t.stateSealVerified) &&
    !!de &&
    de.crossEnvelopeComparisonAllowed === false &&
    de.classes.length === WORKLOAD_CLASSES.length &&
    !!mc &&
    mc.classes.length === WORKLOAD_CLASSES.length &&
    mc.classes.every((c) => c.baselineConserved && c.optimizedConserved && c.deltaAttributionExact && c.recordSealVerified) &&
    !!cn &&
    cn.points.length === 7 &&
    cn.points.filter((p) => p.provenance === "SIMULATION_ONLY_BOUNDED_PROJECTION").length === 3 &&
    !!it &&
    it.records.length === it.totalProfiled &&
    it.records.every((r) => r.recordSealVerified) &&
    !!dr &&
    dr.records.length === dr.recordCount &&
    dr.records.every((r) => r.recordSealVerified && r.exactnessVerified) &&
    !!cx &&
    cx.crossTenantPrivateArtifactsLeaked === 0 &&
    cx.exchangeEntriesWithLeakage === 0 &&
    cx.privatePayloadsIncluded === false &&
    cx.exchangeEntries.every((e) => e.exchangeEntrySealVerified) &&
    !!pl &&
    pl.stages.length === PIPELINE_STAGES.length &&
    pl.classLoops.length === WORKLOAD_CLASSES.length &&
    pl.classLoops.every((l) => l.completed && l.chainVerified && l.stageStateDigestsSha256.length === PIPELINE_STAGES.length) &&
    pl.virtualSiliconPlacementRuleHeld === true;
  if (!sectionsConsistent) reasons.push("studio sections missing or internally inconsistent");

  return {
    verified: sealMatches && honestyBoundariesHeld && upstreamSealsVerified && sectionsConsistent,
    sealMatches,
    honestyBoundariesHeld,
    upstreamSealsVerified,
    sectionsConsistent,
    reasons,
  };
}

// ---------------------------------------------------------------------------
// Interactive dry-run query (live M279)
// ---------------------------------------------------------------------------

export type StudioQueryErrorCode =
  | "UNKNOWN_QUERY_PARAMETER_REJECTED"
  | "DUPLICATE_QUERY_PARAMETER_REJECTED"
  | "UNKNOWN_WORKLOAD_CLASS_REJECTED"
  | "INVALID_BUDGET_REJECTED"
  | "INVALID_BOOLEAN_REJECTED"
  | "INVALID_ENVELOPE_VIEW_REJECTED"
  | "DRY_RUN_REJECTED";

export interface StudioQueryError {
  readonly ok: false;
  readonly httpStatus: 400;
  readonly status: "STUDIO_QUERY_REJECTED_FAIL_CLOSED";
  readonly code: StudioQueryErrorCode;
  readonly parameter: string;
  readonly detail: string;
  readonly dryRunExecuted: false;
  readonly substrateStatus: "CPU_LIVE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly honestyFooter: string;
}

export interface StudioInteractiveDryRunResult {
  readonly workloadClass: WorkloadClass;
  readonly budgetUnits: number;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly deltaJ: number;
  readonly vcBefore: number;
  readonly vcAfter: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly cpuGatePassed: boolean;
  readonly virtualSiliconEvidence: DryRunRecord["virtualSiliconEvidence"];
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly record: DryRunRecord;
}

export interface StudioInteractiveSuccess {
  readonly ok: true;
  readonly httpStatus: 200;
  readonly status: "STUDIO_INTERACTIVE_DRY_RUN";
  readonly query: {
    readonly workloadClass: WorkloadClass | "CANONICAL_FOUR_CLASS_SUITE";
    readonly budgetUnits: number;
    readonly includeVirtualSiliconEvidence: boolean;
    readonly envelopeView: string;
    readonly defaultedParameters: readonly string[];
  };
  readonly results: readonly StudioInteractiveDryRunResult[];
  readonly studioSnapshotManifestSha256: string;
  readonly snapshot: ComputeLoopStudioSnapshot;
  readonly substrateStatus: "CPU_LIVE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly honestyFooter: string;
}

export interface StudioBaseSuccess {
  readonly ok: true;
  readonly httpStatus: 200;
  readonly status: "STUDIO_SNAPSHOT";
  readonly studioSnapshotManifestSha256: string;
  readonly snapshot: ComputeLoopStudioSnapshot;
}

export type StudioQueryOutcome = StudioBaseSuccess | StudioInteractiveSuccess | StudioQueryError;

export type StudioQueryParams =
  | URLSearchParams
  | Readonly<Record<string, string | readonly string[] | undefined>>;

function toEntries(params: StudioQueryParams): readonly (readonly [string, string])[] {
  if (params instanceof URLSearchParams) return [...params.entries()];
  const out: (readonly [string, string])[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) for (const x of v) out.push([k, x]);
    else out.push([k, v as string]);
  }
  return out;
}

function queryError(code: StudioQueryErrorCode, parameter: string, detail: string): StudioQueryError {
  return Object.freeze({
    ok: false as const,
    httpStatus: 400 as const,
    status: "STUDIO_QUERY_REJECTED_FAIL_CLOSED" as const,
    code,
    parameter,
    detail,
    dryRunExecuted: false as const,
    substrateStatus: "CPU_LIVE" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    physicalBoardStatus: "needs real board" as const,
    honestyFooter: M284_HONESTY_FOOTER,
  });
}

function isWorkloadClass(v: string): v is WorkloadClass {
  return (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

/**
 * Parses optional interactive query parameters and runs the live M279 dry-run estimator.
 * With no interactive parameters, returns the cached base snapshot. Invalid parameters fail
 * closed with a structured 400 payload before any CPU_LIVE dry-run executes.
 */
export function evaluateStudioInteractiveQuery(params: StudioQueryParams): StudioQueryOutcome {
  const entries = toEntries(params);
  const values = new Map<string, string>();
  for (const [k, v] of entries) {
    if (!STUDIO_INTERACTIVE_QUERY_KEYS.includes(k)) {
      return queryError("UNKNOWN_QUERY_PARAMETER_REJECTED", k, "unknown query parameter; allowed: " + STUDIO_INTERACTIVE_QUERY_KEYS.join(", "));
    }
    if (values.has(k)) return queryError("DUPLICATE_QUERY_PARAMETER_REJECTED", k, k + " may be specified at most once");
    values.set(k, v);
  }

  if (values.size === 0) {
    const snapshot = buildComputeLoopStudioSnapshot();
    return Object.freeze({
      ok: true as const,
      httpStatus: 200 as const,
      status: "STUDIO_SNAPSHOT" as const,
      studioSnapshotManifestSha256: snapshot.studioSnapshotManifestSha256,
      snapshot,
    });
  }

  const defaulted: string[] = [];

  let classes: readonly WorkloadClass[];
  let workloadLabel: WorkloadClass | "CANONICAL_FOUR_CLASS_SUITE";
  const wc = values.get("workloadClass");
  if (wc === undefined) {
    classes = WORKLOAD_CLASSES;
    workloadLabel = "CANONICAL_FOUR_CLASS_SUITE";
    defaulted.push("workloadClass");
  } else if (isWorkloadClass(wc)) {
    classes = [wc];
    workloadLabel = wc;
  } else {
    return queryError("UNKNOWN_WORKLOAD_CLASS_REJECTED", "workloadClass", "workloadClass must be one of " + WORKLOAD_CLASSES.join(", "));
  }

  let budgetUnits: number;
  const bu = values.get("budgetUnits");
  if (bu === undefined) {
    budgetUnits = STUDIO_DEFAULT_INTERACTIVE_BUDGET_UNITS;
    defaulted.push("budgetUnits");
  } else if (!/^[0-9]+$/.test(bu)) {
    return queryError("INVALID_BUDGET_REJECTED", "budgetUnits", "budgetUnits must be an integer in [" + MIN_BUDGET_UNITS + ", " + MAX_BUDGET_UNITS + "]");
  } else {
    budgetUnits = Number(bu);
    if (!Number.isInteger(budgetUnits) || budgetUnits < MIN_BUDGET_UNITS || budgetUnits > MAX_BUDGET_UNITS) {
      return queryError("INVALID_BUDGET_REJECTED", "budgetUnits", "budgetUnits must be an integer in [" + MIN_BUDGET_UNITS + ", " + MAX_BUDGET_UNITS + "]");
    }
  }

  let includeVs: boolean;
  const iv = values.get("includeVirtualSiliconEvidence");
  if (iv === undefined) {
    includeVs = true;
    defaulted.push("includeVirtualSiliconEvidence");
  } else if (iv === "true" || iv === "false") {
    includeVs = iv === "true";
  } else {
    return queryError("INVALID_BOOLEAN_REJECTED", "includeVirtualSiliconEvidence", "includeVirtualSiliconEvidence must be true or false");
  }

  let envelopeView: string;
  const ev = values.get("envelopeView");
  if (ev === undefined) {
    envelopeView = "BOTH_LABELED";
    defaulted.push("envelopeView");
  } else if ((ENVELOPE_VIEW_SELECTIONS as readonly string[]).includes(ev)) {
    envelopeView = ev;
  } else {
    return queryError("INVALID_ENVELOPE_VIEW_REJECTED", "envelopeView", "envelopeView must be one of " + ENVELOPE_VIEW_SELECTIONS.join(", "));
  }

  const results: StudioInteractiveDryRunResult[] = [];
  for (const workloadClass of classes) {
    const outcome = runDryRunVcEstimator({
      workloadClass,
      budgetUnits,
      includeVirtualSiliconEvidence: includeVs,
      envelopeView,
      requireExactnessGate: true,
    });
    if (!outcome.ok) return queryError("DRY_RUN_REJECTED", "dryRun", outcome.code + ": " + outcome.detail);
    const r = outcome.record;
    results.push({
      workloadClass: r.workloadClass,
      budgetUnits: r.budgetUnits,
      beforeJ: r.beforeJ,
      afterJ: r.afterJ,
      deltaJ: r.deltaJ,
      vcBefore: r.vcBefore,
      vcAfter: r.vcAfter,
      vcGainRatio: r.vcGainRatio,
      exactnessVerified: r.exactnessVerified,
      cpuGatePassed: r.cpuGateVerdict.passed,
      virtualSiliconEvidence: r.virtualSiliconEvidence,
      evidenceOnly: true,
      canOverrideCpuGate: false,
      record: r,
    });
  }

  const snapshot = buildComputeLoopStudioSnapshot();
  return deepFreeze({
    ok: true as const,
    httpStatus: 200 as const,
    status: "STUDIO_INTERACTIVE_DRY_RUN" as const,
    query: {
      workloadClass: workloadLabel,
      budgetUnits,
      includeVirtualSiliconEvidence: includeVs,
      envelopeView,
      defaultedParameters: defaulted,
    },
    results,
    studioSnapshotManifestSha256: snapshot.studioSnapshotManifestSha256,
    snapshot,
    substrateStatus: "CPU_LIVE" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    physicalBoardStatus: "needs real board" as const,
    honestyFooter: M284_HONESTY_FOOTER,
  });
}
