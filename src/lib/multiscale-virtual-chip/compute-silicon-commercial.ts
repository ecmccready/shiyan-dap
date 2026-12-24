/**
 * M244 - Compute/Silicon Commercial Opportunity & Unit-Economics Engine
 * (aethel.compute-silicon-commercial/1). Pass 1, PR 2 of the M243-M252 shore-up sequence.
 *
 * Deterministic, side-effect-free commercial engine for the first vertical:
 *
 *   1. First-vertical positioning and 3-stage sequencing with strict vertical separation:
 *        Stage 1  COMPUTE_SILICON        front-page owner (primary commercial wedge)
 *        Stage 2  TELEMETRY_GOVERNANCE   horizontal from day one (auditable evidence)
 *        Stage 3  PHYSICAL_AI_ROBOTICS   adjacent reuse path (existing verticals preserved)
 *
 *   2. 7-stage customer pipeline contract:
 *        COMMERCIAL_ENTRY -> WORKSPACE_A -> WORKBENCH_B -> PROOF -> ACCEPTANCE
 *        -> PAID_CONVERSION -> WORKSPACE_A_EXPANSION
 *      Virtual Silicon strengthens, never sacrifices, the customer pipeline and appears
 *      ONLY as added evidence in PROOF and ACCEPTANCE.
 *
 *   3. Core unit-economics metric "Verified useful outcomes / Total compute cost"
 *      under strictly non-mixing dual-lane accounting:
 *        Lane 1  CPU_LIVE commercial execution. Optional real customer-run measurement.
 *                When omitted: UNMEASURED_UNTIL_CUSTOMER_RUN, claimedAchievedSavings false.
 *                Simulation, GPU, TPU, FPGA or ASIC provenance is rejected fail-closed.
 *        Lane 2  SIMULATION_ONLY Virtual Silicon added-evidence annex hydrated from
 *                M233, M234, M235, M236 and M237 through the live M240 infusion
 *                composer across all six canonical workload presets, organized along
 *                CELL -> CLUSTER -> GLOBAL.
 *
 *   4. Commercial opportunity readiness with a fail-closed acquisition gate
 *      (LOCKED, 0 of 5), gateNonOverrideInvariant true, canonical anchor pinning
 *      and a deterministic commercialManifestSha256.
 *
 * Pure computation: no writes, no persistence, no network, no secrets.
 * No revenue, achieved savings or measured hardware advantage is claimed.
 */
import {
  CORE_VALUE_METRIC,
  HONEST_BOUNDARIES,
  SCALE_TIERS,
  deepFreeze,
  hashOf,
  type ScaleTier,
} from "./contract";
import {
  DEFAULT_WORKLOAD_PRESET,
  RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
  WORKLOAD_PRESET_IDS,
  canonicalAnchors,
  composeResidualWorkbenchInfusion,
  resolveWorkloadPreset,
  verifyInfusionIntegrity,
  type ResidualWorkbenchInfusionManifest,
  type WorkloadPresetId,
} from "./residual-workbench-infusion";
import { CORE_COMMERCIAL_METRIC, RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT } from "./residual-cpu-live-bridge";
import { TETRA_FABRIC_PHYSICAL_BOARD_NOTE } from "../tetrahedral-fabric/topology";

export const COMPUTE_SILICON_COMMERCIAL_CONTRACT = "aethel.compute-silicon-commercial/1" as const;
export const CORE_UNIT_ECONOMICS_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type CommercialFailureCode =
  | "LANE1_PROVENANCE_REJECTED"
  | "LANE1_INVALID_MEASUREMENT"
  | "UNKNOWN_WORKLOAD_PRESET"
  | "INVALID_OPTIONS";

export class ComputeSiliconCommercialError extends Error {
  readonly code: CommercialFailureCode;
  constructor(code: CommercialFailureCode, detail: string) {
    super(code + ": " + detail);
    this.name = "ComputeSiliconCommercialError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Honesty manifest
// ---------------------------------------------------------------------------

export interface CommercialHonestyManifest {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly achievedSavingsClaimed: false;
  readonly revenueClaimed: false;
  readonly serverWrites: false;
  readonly databaseCalls: false;
}

export const COMMERCIAL_HONESTY: CommercialHonestyManifest = deepFreeze({
  liveCustomerExecutionSubstrate: HONEST_BOUNDARIES.liveCustomerExecutionSubstrate,
  cpuSoleLiveCustomerSubstrate: true,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  virtualSilicon: HONEST_BOUNDARIES.virtualSilicon,
  scp4d: HONEST_BOUNDARIES.scp4d,
  physicalChip: HONEST_BOUNDARIES.physicalChip,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  physicalBoard: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  measuredHardwareAdvantageClaimed: false,
  achievedSavingsClaimed: false,
  revenueClaimed: false,
  serverWrites: false,
  databaseCalls: false,
});

// ---------------------------------------------------------------------------
// 1. First-vertical positioning and 3-stage sequencing
// ---------------------------------------------------------------------------

export type VerticalId = "COMPUTE_SILICON" | "TELEMETRY_GOVERNANCE" | "PHYSICAL_AI_ROBOTICS";

export interface VerticalSequencingStage {
  readonly stage: 1 | 2 | 3;
  readonly vertical: VerticalId;
  readonly label: string;
  readonly role: "FRONT_PAGE_OWNER" | "HORIZONTAL_FROM_DAY_ONE" | "ADJACENT_REUSE_PATH";
  readonly positioning: string;
  readonly ownVerticalAreaPreserved: true;
  readonly deleted: false;
}

export interface VerticalSequencing {
  readonly firstVertical: "COMPUTE_SILICON";
  readonly strictVerticalSeparation: true;
  readonly verticalsDeleted: false;
  readonly stages: readonly VerticalSequencingStage[];
}

export const VERTICAL_SEQUENCING: VerticalSequencing = deepFreeze({
  firstVertical: "COMPUTE_SILICON",
  strictVerticalSeparation: true,
  verticalsDeleted: false,
  stages: [
    {
      stage: 1,
      vertical: "COMPUTE_SILICON",
      label: "Compute / Silicon",
      role: "FRONT_PAGE_OWNER",
      positioning:
        "Primary commercial wedge solving the compute cost problem: demonstrate repeatable, independently verified net compute improvement.",
      ownVerticalAreaPreserved: true,
      deleted: false,
    },
    {
      stage: 2,
      vertical: "TELEMETRY_GOVERNANCE",
      label: "Telemetry / Governance",
      role: "HORIZONTAL_FROM_DAY_ONE",
      positioning:
        "Auditable evidence chains, fail-closed gates and verifiable provenance across every customer run.",
      ownVerticalAreaPreserved: true,
      deleted: false,
    },
    {
      stage: 3,
      vertical: "PHYSICAL_AI_ROBOTICS",
      label: "Physical AI / Robotics",
      role: "ADJACENT_REUSE_PATH",
      positioning:
        "Downstream reuse of the same verified compute and governance substrate; an expansion direction preserved in its own vertical area.",
      ownVerticalAreaPreserved: true,
      deleted: false,
    },
  ],
});

// ---------------------------------------------------------------------------
// 2. 7-stage customer pipeline contract
// ---------------------------------------------------------------------------

export type PipelineStageId =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A"
  | "WORKBENCH_B"
  | "PROOF"
  | "ACCEPTANCE"
  | "PAID_CONVERSION"
  | "WORKSPACE_A_EXPANSION";

export interface PipelineStage {
  readonly order: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly stage: PipelineStageId;
  readonly label: string;
  readonly routes: readonly string[];
  readonly virtualSiliconPresence: "NONE" | "ADDED_EVIDENCE_ONLY";
  readonly next: PipelineStageId;
}

export interface CustomerPipelineContract {
  readonly stages: readonly PipelineStage[];
  readonly stageOrder: readonly PipelineStageId[];
  readonly closedLoop: true;
  readonly virtualSiliconStrengthensPipeline: true;
  readonly virtualSiliconSacrificesPipeline: false;
  readonly virtualSiliconAppearsOnlyAsAddedEvidenceInProofAndAcceptance: true;
  readonly virtualSiliconSurfaces: readonly PipelineStageId[];
}

export const CUSTOMER_PIPELINE_CONTRACT: CustomerPipelineContract = deepFreeze({
  stages: [
    { order: 1, stage: "COMMERCIAL_ENTRY", label: "Commercial Entry", routes: ["/", "/marketplace"], virtualSiliconPresence: "NONE", next: "WORKSPACE_A" },
    { order: 2, stage: "WORKSPACE_A", label: "Workspace A", routes: ["/workbench"], virtualSiliconPresence: "NONE", next: "WORKBENCH_B" },
    { order: 3, stage: "WORKBENCH_B", label: "Workbench B", routes: ["/workbench/network", "/loop"], virtualSiliconPresence: "NONE", next: "PROOF" },
    { order: 4, stage: "PROOF", label: "Proof", routes: ["/workbench/proof"], virtualSiliconPresence: "ADDED_EVIDENCE_ONLY", next: "ACCEPTANCE" },
    { order: 5, stage: "ACCEPTANCE", label: "Acceptance", routes: ["/workbench/acceptance"], virtualSiliconPresence: "ADDED_EVIDENCE_ONLY", next: "PAID_CONVERSION" },
    { order: 6, stage: "PAID_CONVERSION", label: "Paid Conversion", routes: ["/workbench/convert", "/workbench/acquisition"], virtualSiliconPresence: "NONE", next: "WORKSPACE_A_EXPANSION" },
    { order: 7, stage: "WORKSPACE_A_EXPANSION", label: "Workspace A (expansion)", routes: ["/workbench"], virtualSiliconPresence: "NONE", next: "COMMERCIAL_ENTRY" },
  ],
  stageOrder: [
    "COMMERCIAL_ENTRY",
    "WORKSPACE_A",
    "WORKBENCH_B",
    "PROOF",
    "ACCEPTANCE",
    "PAID_CONVERSION",
    "WORKSPACE_A_EXPANSION",
  ],
  closedLoop: true,
  virtualSiliconStrengthensPipeline: true,
  virtualSiliconSacrificesPipeline: false,
  virtualSiliconAppearsOnlyAsAddedEvidenceInProofAndAcceptance: true,
  virtualSiliconSurfaces: ["PROOF", "ACCEPTANCE"],
});

// ---------------------------------------------------------------------------
// 3a. Lane 1: CPU_LIVE commercial execution
// ---------------------------------------------------------------------------

export interface CustomerRunMeasurementInput {
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostUsd: number;
  readonly substrate: "CPU_LIVE";
  readonly provenance?: "CPU_LIVE_MEASURED";
  readonly runId?: string;
}

export type Lane1MeasurementStatus = "UNMEASURED_UNTIL_CUSTOMER_RUN" | "CUSTOMER_RUN_MEASURED_CPU_LIVE";
export type Lane1CommercialGate = "UNMEASURED" | "PASS" | "FAIL";

export interface Lane1CpuLiveCommercialExecution {
  readonly lane: "LANE_1_CPU_LIVE_COMMERCIAL_EXECUTION";
  readonly vertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly provenance: "CPU_LIVE_MEASURED" | "NONE_SUPPLIED";
  readonly measurementStatus: Lane1MeasurementStatus;
  readonly commercialMetric: typeof CORE_UNIT_ECONOMICS_METRIC;
  readonly verifiedUsefulOutcomes: number | null;
  readonly totalComputeCostUsd: number | null;
  readonly verifiedUsefulOutcomesPerUsd: number | null;
  readonly runId: string | null;
  readonly lane1CommercialGate: Lane1CommercialGate;
  readonly lane1GateReasons: readonly string[];
  readonly claimedAchievedSavings: false;
  readonly claimedRevenue: false;
  readonly metricSource: "CPU_LIVE_CUSTOMER_RUN_ONLY";
  readonly inputsAccepted: readonly string[];
  readonly lane1Sha256: string;
}

const LANE1_FORBIDDEN_MARKERS: readonly string[] = Object.freeze([
  "simulationOnly",
  "evidenceOnly",
  "virtualSilicon",
  "annexSha256",
  "simulationOnlyResidualAnnex",
  "riskAdjustedRelativeAdvantageA",
  "mode",
]);

const LANE1_ALLOWED_KEYS: readonly string[] = Object.freeze([
  "verifiedUsefulOutcomes",
  "totalComputeCostUsd",
  "substrate",
  "provenance",
  "runId",
]);

function rejectProvenance(detail: string): never {
  throw new ComputeSiliconCommercialError("LANE1_PROVENANCE_REJECTED", detail);
}

/**
 * Fail-closed Lane 1 guard. Accepts only a CPU_LIVE customer-run measurement.
 * Rejects SIMULATION_ONLY, synthetic harness, Virtual Silicon, GPU, TPU, FPGA or
 * ASIC provenance, and any simulation marker carried on the record.
 */
export function assertLane1CustomerRun(input: unknown): asserts input is CustomerRunMeasurementInput {
  if (!isRecord(input)) {
    throw new ComputeSiliconCommercialError("LANE1_INVALID_MEASUREMENT", "customerRun must be an object");
  }
  if (input.substrate !== "CPU_LIVE") {
    rejectProvenance("Lane 1 substrate " + JSON.stringify(input.substrate) + " is not CPU_LIVE");
  }
  if (input.provenance !== undefined && input.provenance !== "CPU_LIVE_MEASURED") {
    rejectProvenance("Lane 1 provenance " + JSON.stringify(input.provenance) + " is not CPU_LIVE_MEASURED");
  }
  if (input.substrateMode !== undefined && input.substrateMode !== "CPU_LIVE") {
    rejectProvenance("Lane 1 substrateMode " + JSON.stringify(input.substrateMode) + " is not CPU_LIVE");
  }
  for (const marker of LANE1_FORBIDDEN_MARKERS) {
    if (marker in input) rejectProvenance("Lane 1 record carries non-CPU_LIVE marker " + marker);
  }
  for (const key of Object.keys(input)) {
    if (!LANE1_ALLOWED_KEYS.includes(key)) {
      throw new ComputeSiliconCommercialError("LANE1_INVALID_MEASUREMENT", "unexpected Lane 1 field " + key);
    }
  }
  const outcomes = input.verifiedUsefulOutcomes;
  const cost = input.totalComputeCostUsd;
  if (typeof outcomes !== "number" || !Number.isFinite(outcomes) || !Number.isInteger(outcomes) || outcomes < 0) {
    throw new ComputeSiliconCommercialError(
      "LANE1_INVALID_MEASUREMENT",
      "verifiedUsefulOutcomes must be a non-negative integer",
    );
  }
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost <= 0) {
    throw new ComputeSiliconCommercialError("LANE1_INVALID_MEASUREMENT", "totalComputeCostUsd must be a positive finite number");
  }
  if (input.runId !== undefined && (typeof input.runId !== "string" || input.runId.length === 0 || input.runId.length > 128)) {
    throw new ComputeSiliconCommercialError("LANE1_INVALID_MEASUREMENT", "runId must be a non-empty string of at most 128 chars");
  }
}

function round10(x: number): number {
  return Math.round(x * 1e10) / 1e10;
}

export function buildLane1CpuLiveCommercialExecution(customerRun?: unknown): Lane1CpuLiveCommercialExecution {
  let payload: Omit<Lane1CpuLiveCommercialExecution, "lane1Sha256">;
  if (customerRun === undefined) {
    payload = {
      lane: "LANE_1_CPU_LIVE_COMMERCIAL_EXECUTION",
      vertical: "COMPUTE_SILICON",
      substrate: "CPU_LIVE",
      provenance: "NONE_SUPPLIED",
      measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      commercialMetric: CORE_UNIT_ECONOMICS_METRIC,
      verifiedUsefulOutcomes: null,
      totalComputeCostUsd: null,
      verifiedUsefulOutcomesPerUsd: null,
      runId: null,
      lane1CommercialGate: "UNMEASURED",
      lane1GateReasons: ["NO_CUSTOMER_RUN_MEASUREMENT_SUPPLIED"],
      claimedAchievedSavings: false,
      claimedRevenue: false,
      metricSource: "CPU_LIVE_CUSTOMER_RUN_ONLY",
      inputsAccepted: LANE1_ALLOWED_KEYS,
    };
  } else {
    assertLane1CustomerRun(customerRun);
    const reasons: string[] = [];
    if (!(customerRun.verifiedUsefulOutcomes > 0)) reasons.push("ZERO_VERIFIED_USEFUL_OUTCOMES");
    payload = {
      lane: "LANE_1_CPU_LIVE_COMMERCIAL_EXECUTION",
      vertical: "COMPUTE_SILICON",
      substrate: "CPU_LIVE",
      provenance: "CPU_LIVE_MEASURED",
      measurementStatus: "CUSTOMER_RUN_MEASURED_CPU_LIVE",
      commercialMetric: CORE_UNIT_ECONOMICS_METRIC,
      verifiedUsefulOutcomes: customerRun.verifiedUsefulOutcomes,
      totalComputeCostUsd: customerRun.totalComputeCostUsd,
      verifiedUsefulOutcomesPerUsd: round10(customerRun.verifiedUsefulOutcomes / customerRun.totalComputeCostUsd),
      runId: customerRun.runId ?? null,
      lane1CommercialGate: reasons.length === 0 ? "PASS" : "FAIL",
      lane1GateReasons: reasons,
      claimedAchievedSavings: false,
      claimedRevenue: false,
      metricSource: "CPU_LIVE_CUSTOMER_RUN_ONLY",
      inputsAccepted: LANE1_ALLOWED_KEYS,
    };
  }
  return deepFreeze({ ...payload, lane1Sha256: hashOf(payload) });
}

// ---------------------------------------------------------------------------
// 3b. Lane 2: SIMULATION_ONLY Virtual Silicon added-evidence annex
// ---------------------------------------------------------------------------

export interface Lane2ScaleEntry {
  readonly scale: ScaleTier;
  readonly warpedCandidates: readonly string[];
  readonly paretoFrontIds: readonly string[];
}

export interface Lane2PresetEvidence {
  readonly workloadPreset: WorkloadPresetId;
  readonly infusionSha256: string;
  readonly infusionIntegrityVerified: boolean;
  readonly m233HeldOutGateVerdict: "PASS" | "FAIL";
  readonly m233RiskAdjustedRelativeAdvantageA: number;
  readonly m234TopCandidate: string;
  readonly m235ParetoStatus: string;
  readonly m235Hypervolume: number;
  readonly m235VerificationOverheadFloor: number;
  readonly m236InformationGainRatio: number;
  readonly perScale: readonly Lane2ScaleEntry[];
}

export interface Lane2SimulationOnlyAnnex {
  readonly lane: "LANE_2_SIMULATION_ONLY_ADDED_EVIDENCE_ANNEX";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly gateNonOverrideInvariant: true;
  readonly role: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY";
  readonly sourceContract: typeof RESIDUAL_WORKBENCH_INFUSION_CONTRACT;
  readonly multiscaleHierarchy: readonly ScaleTier[];
  readonly selectedPreset: WorkloadPresetId;
  readonly presets: readonly Lane2PresetEvidence[];
  readonly presetCount: number;
  readonly m233: {
    readonly milestone: "M233";
    readonly heldOutGateVerdict: "PASS" | "FAIL";
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly heldOutRmseReductionRatio: number;
    readonly coverage95: number;
    readonly engineReportSha256: string;
  };
  readonly m234: {
    readonly milestone: "M234";
    readonly warpedWinner: string;
    readonly bestConnected: string;
    readonly candidateCount: number;
    readonly reportSha256: string;
  };
  readonly m235: {
    readonly milestone: "M235";
    readonly paretoStatus: string;
    readonly hypervolume5d: number;
    readonly verificationOverheadFloor: number;
    readonly verificationCoverageHardFloor: number;
    readonly rank1Front: readonly string[];
    readonly reportSha256: string;
  };
  readonly m236: {
    readonly milestone: "M236";
    readonly informationGainRatio: number;
    readonly activeInfoGainNats: number;
    readonly baselineInfoGainNats: number;
    readonly activeShrinksUncertaintyFaster: boolean;
    readonly comparisonSha256: string;
  };
  readonly m237: {
    readonly milestone: "M237";
    readonly verdict: string;
    readonly familyCount: number;
    readonly disjoint: boolean;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly worstFamilyByAdvantageA: string | null;
    readonly worstFamilyAdvantageA: number | null;
    readonly advantageScope: string;
    readonly reportSha256: string;
  };
  readonly allPresetInfusionDigestsVerified: boolean;
  readonly annexSha256: string;
}

function presetEvidence(manifest: ResidualWorkbenchInfusionManifest): Lane2PresetEvidence {
  const src = manifest.residualSources;
  const perScale: Lane2ScaleEntry[] = SCALE_TIERS.map((scale) => ({
    scale,
    warpedCandidates: src.m234.ranking.map((r) => r.candidate).filter((c) => c.startsWith(scale + "/")),
    paretoFrontIds: src.m235.rank1Front.filter((id) => id.startsWith(scale + "/")),
  }));
  return {
    workloadPreset: manifest.workloadPreset.workloadId,
    infusionSha256: manifest.infusionSha256,
    infusionIntegrityVerified: verifyInfusionIntegrity(manifest),
    m233HeldOutGateVerdict: src.m233.heldOutGateVerdict,
    m233RiskAdjustedRelativeAdvantageA: src.m233.riskAdjustedRelativeAdvantageA,
    m234TopCandidate: src.m234.topCandidate,
    m235ParetoStatus: src.m235.paretoStatus,
    m235Hypervolume: src.m235.hypervolume,
    m235VerificationOverheadFloor: src.m235.nonBypassableVerificationOverheadFloor,
    m236InformationGainRatio: src.m236.informationGainRatio,
    perScale,
  };
}

export function buildLane2SimulationOnlyAnnex(presetId: WorkloadPresetId = DEFAULT_WORKLOAD_PRESET): Lane2SimulationOnlyAnnex {
  const manifests = WORKLOAD_PRESET_IDS.map((id) => composeResidualWorkbenchInfusion(id));
  const selected = manifests.find((m) => m.workloadPreset.workloadId === presetId);
  if (!selected) throw new ComputeSiliconCommercialError("UNKNOWN_WORKLOAD_PRESET", String(presetId));
  const src = selected.residualSources;
  const presets = manifests.map(presetEvidence);
  const payload: Omit<Lane2SimulationOnlyAnnex, "annexSha256"> = {
    lane: "LANE_2_SIMULATION_ONLY_ADDED_EVIDENCE_ANNEX",
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    mixedIntoCpuLiveMetrics: false,
    gateNonOverrideInvariant: true,
    role: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY",
    sourceContract: RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
    multiscaleHierarchy: SCALE_TIERS,
    selectedPreset: presetId,
    presets,
    presetCount: presets.length,
    m233: {
      milestone: "M233",
      heldOutGateVerdict: src.m233.heldOutGateVerdict,
      riskAdjustedRelativeAdvantageA: src.m233.riskAdjustedRelativeAdvantageA,
      heldOutRmseReductionRatio: src.m233.heldOutRmseReductionRatio,
      coverage95: src.m233.coverage95,
      engineReportSha256: src.m233.engineReportSha256,
    },
    m234: {
      milestone: "M234",
      warpedWinner: src.m234.topCandidate,
      bestConnected: src.m234.bestConnected,
      candidateCount: src.m234.candidateCount,
      reportSha256: src.m234.reportSha256,
    },
    m235: {
      milestone: "M235",
      paretoStatus: src.m235.paretoStatus,
      hypervolume5d: src.m235.hypervolume,
      verificationOverheadFloor: src.m235.nonBypassableVerificationOverheadFloor,
      verificationCoverageHardFloor: src.m235.verificationCoverageHardFloor,
      rank1Front: src.m235.rank1Front,
      reportSha256: src.m235.reportSha256,
    },
    m236: {
      milestone: "M236",
      informationGainRatio: src.m236.informationGainRatio,
      activeInfoGainNats: src.m236.activeInfoGainNats,
      baselineInfoGainNats: src.m236.baselineInfoGainNats,
      activeShrinksUncertaintyFaster: src.m236.activeShrinksUncertaintyFaster,
      comparisonSha256: src.m236.comparisonSha256,
    },
    m237: {
      milestone: "M237",
      verdict: src.m237.verdict,
      familyCount: src.m237.familyCount,
      disjoint: src.m237.disjoint,
      riskAdjustedRelativeAdvantageA: src.m237.aggregateRiskAdjustedRelativeAdvantageA,
      worstFamilyByAdvantageA: src.m237.worstFamilyByAdvantageA,
      worstFamilyAdvantageA: src.m237.worstFamilyAdvantageA,
      advantageScope: src.m237.advantageScope,
      reportSha256: src.m237.reportSha256,
    },
    allPresetInfusionDigestsVerified: presets.every((p) => p.infusionIntegrityVerified),
  };
  return deepFreeze({ ...payload, annexSha256: hashOf(payload) });
}

// ---------------------------------------------------------------------------
// 4. Commercial opportunity readiness and fail-closed acquisition gate
// ---------------------------------------------------------------------------

export type CommercialOpportunityStatus =
  | "OPPORTUNITY_OPEN_UNMEASURED_UNTIL_CUSTOMER_RUN"
  | "OPPORTUNITY_CPU_LIVE_CUSTOMER_RUN_RECORDED_ACQUISITION_LOCKED"
  | "OPPORTUNITY_CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION";

/** Pure rule: depends on the Lane 1 commercial gate only; Lane 2 never changes it. */
export function commercialOpportunityStatusFor(gate: Lane1CommercialGate): CommercialOpportunityStatus {
  if (gate === "PASS") return "OPPORTUNITY_CPU_LIVE_CUSTOMER_RUN_RECORDED_ACQUISITION_LOCKED";
  if (gate === "FAIL") return "OPPORTUNITY_CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION";
  return "OPPORTUNITY_OPEN_UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface AcquisitionGate {
  readonly status: "LOCKED";
  readonly metCriteria: 0;
  readonly totalCriteria: 5;
  readonly label: "LOCKED (0 of 5)";
  readonly unlockedBySimulationEvidence: false;
}

export const ACQUISITION_GATE: AcquisitionGate = deepFreeze({
  status: "LOCKED",
  metCriteria: 0,
  totalCriteria: 5,
  label: "LOCKED (0 of 5)",
  unlockedBySimulationEvidence: false,
});

export interface CommercialAnchors {
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootPinned: boolean;
  readonly portableModelRefPinned: boolean;
  readonly m225M226AnchorsAgree: boolean;
  readonly anchorsPreserved: boolean;
}

export function commercialAnchors(): CommercialAnchors {
  const a = canonicalAnchors();
  const archiveRootDigest = a.memoryArchive.archiveRootDigest;
  const portableModelRefDigest = a.portableModel.portableModelRefDigest;
  return deepFreeze({
    archiveRootDigest,
    portableModelRefDigest,
    archiveRootPinned: archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
    portableModelRefPinned: portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    m225M226AnchorsAgree: a.m225M226AnchorsAgree,
    anchorsPreserved:
      a.anchorsPreserved &&
      archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
      portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  });
}

export interface ComputeSiliconCommercialOptions {
  /** Optional real CPU_LIVE customer-run measurement. Omitted => UNMEASURED_UNTIL_CUSTOMER_RUN. */
  readonly customerRun?: CustomerRunMeasurementInput;
  /** One of the six canonical workload presets (default "default"). Selects which Lane 2 preset is highlighted. */
  readonly workloadPreset?: string;
}

export interface ComputeSiliconCommercialManifest {
  readonly ok: true;
  readonly contract: typeof COMPUTE_SILICON_COMMERCIAL_CONTRACT;
  readonly milestone: "M244";
  readonly readOnly: true;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly coreUnitEconomicsMetric: typeof CORE_UNIT_ECONOMICS_METRIC;
  readonly upstreamContracts: {
    readonly m239Bridge: typeof RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT;
    readonly m240Infusion: typeof RESIDUAL_WORKBENCH_INFUSION_CONTRACT;
    readonly coreMetricAgrees: boolean;
  };
  readonly verticalSequencing: VerticalSequencing;
  readonly customerPipeline: CustomerPipelineContract;
  readonly unitEconomics: {
    readonly metric: typeof CORE_UNIT_ECONOMICS_METRIC;
    readonly dualLaneNonMixing: true;
    readonly lane1: Lane1CpuLiveCommercialExecution;
    readonly lane2: Lane2SimulationOnlyAnnex;
    readonly laneSeparation: {
      readonly lane1DigestInputs: "LANE_1_ONLY";
      readonly lane2DigestInputs: "LANE_2_ONLY";
      readonly mixedIntoCpuLiveMetrics: false;
      readonly commercialMetricSource: "CPU_LIVE_CUSTOMER_RUN_ONLY";
    };
  };
  readonly readiness: {
    readonly commercialOpportunityStatus: CommercialOpportunityStatus;
    readonly lane1CommercialGate: Lane1CommercialGate;
    readonly lane2M233HeldOutGateVerdict: "PASS" | "FAIL";
    readonly lane2M237Verdict: string;
    readonly gateNonOverrideInvariant: true;
    readonly simulationCanOverrideUnmeasuredOrFailingLane1: false;
    readonly acquisitionGate: AcquisitionGate;
  };
  readonly anchors: CommercialAnchors;
  readonly honesty: CommercialHonestyManifest;
  readonly commercialManifestSha256: string;
}

function resolvePreset(value: string | undefined): WorkloadPresetId {
  if (value === undefined) return DEFAULT_WORKLOAD_PRESET;
  const preset = resolveWorkloadPreset(value);
  if (!preset) throw new ComputeSiliconCommercialError("UNKNOWN_WORKLOAD_PRESET", JSON.stringify(value));
  return preset.workloadId;
}

/**
 * Deterministic Compute/Silicon commercial opportunity and unit-economics manifest.
 * Fails closed on Lane 1 provenance contamination, invalid measurements and unknown presets.
 */
export function evaluateComputeSiliconCommercial(
  options: ComputeSiliconCommercialOptions = {},
): ComputeSiliconCommercialManifest {
  if (!isRecord(options)) throw new ComputeSiliconCommercialError("INVALID_OPTIONS", "options must be an object");
  const rawPreset: unknown = options.workloadPreset;
  if (rawPreset !== undefined && typeof rawPreset !== "string") {
    throw new ComputeSiliconCommercialError("UNKNOWN_WORKLOAD_PRESET", JSON.stringify(rawPreset));
  }
  const presetId = resolvePreset(rawPreset);
  const lane1 = buildLane1CpuLiveCommercialExecution(options.customerRun);
  const lane2 = buildLane2SimulationOnlyAnnex(presetId);
  const payload: Omit<ComputeSiliconCommercialManifest, "commercialManifestSha256"> = {
    ok: true,
    contract: COMPUTE_SILICON_COMMERCIAL_CONTRACT,
    milestone: "M244",
    readOnly: true,
    firstVertical: "COMPUTE_SILICON",
    coreUnitEconomicsMetric: CORE_UNIT_ECONOMICS_METRIC,
    upstreamContracts: {
      m239Bridge: RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT,
      m240Infusion: RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
      coreMetricAgrees: CORE_COMMERCIAL_METRIC === CORE_UNIT_ECONOMICS_METRIC && CORE_VALUE_METRIC === CORE_UNIT_ECONOMICS_METRIC,
    },
    verticalSequencing: VERTICAL_SEQUENCING,
    customerPipeline: CUSTOMER_PIPELINE_CONTRACT,
    unitEconomics: {
      metric: CORE_UNIT_ECONOMICS_METRIC,
      dualLaneNonMixing: true,
      lane1,
      lane2,
      laneSeparation: {
        lane1DigestInputs: "LANE_1_ONLY",
        lane2DigestInputs: "LANE_2_ONLY",
        mixedIntoCpuLiveMetrics: false,
        commercialMetricSource: "CPU_LIVE_CUSTOMER_RUN_ONLY",
      },
    },
    readiness: {
      commercialOpportunityStatus: commercialOpportunityStatusFor(lane1.lane1CommercialGate),
      lane1CommercialGate: lane1.lane1CommercialGate,
      lane2M233HeldOutGateVerdict: lane2.m233.heldOutGateVerdict,
      lane2M237Verdict: lane2.m237.verdict,
      gateNonOverrideInvariant: true,
      simulationCanOverrideUnmeasuredOrFailingLane1: false,
      acquisitionGate: ACQUISITION_GATE,
    },
    anchors: commercialAnchors(),
    honesty: COMMERCIAL_HONESTY,
  };
  const manifest = deepFreeze({ ...payload, commercialManifestSha256: hashOf(payload) });
  assertCommercialNonMixing(manifest);
  return manifest;
}

function stripLane1(lane: Lane1CpuLiveCommercialExecution): Omit<Lane1CpuLiveCommercialExecution, "lane1Sha256"> {
  const { lane1Sha256: _d, ...rest } = lane;
  void _d;
  return rest;
}

function stripLane2(annex: Lane2SimulationOnlyAnnex): Omit<Lane2SimulationOnlyAnnex, "annexSha256"> {
  const { annexSha256: _d, ...rest } = annex;
  void _d;
  return rest;
}

const LANE2_ONLY_KEYS: readonly string[] = Object.freeze([
  "annexSha256",
  "riskAdjustedRelativeAdvantageA",
  "hypervolume5d",
  "informationGainRatio",
  "m233",
  "m237",
]);

function collectKeys(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const v of value) collectKeys(v, out);
  } else if (isRecord(value)) {
    for (const k of Object.keys(value)) {
      out.add(k);
      collectKeys(value[k], out);
    }
  }
}

/**
 * Structural + cryptographic non-mixing guard:
 *  - Lane 1 and Lane 2 digests recompute from their own payloads,
 *  - Lane 1 carries no Lane 2 keys and stays CPU_LIVE,
 *  - Lane 2 is SIMULATION_ONLY, evidenceOnly, not mixed,
 *  - the Lane 1 metric equals verifiedUsefulOutcomes / totalComputeCostUsd from Lane 1 alone,
 *  - the opportunity status is a pure function of the Lane 1 gate,
 *  - the acquisition gate stays LOCKED (0 of 5),
 *  - the manifest digest recomputes.
 */
export function assertCommercialNonMixing(manifest: ComputeSiliconCommercialManifest): void {
  const fail = (detail: string): never => {
    throw new ComputeSiliconCommercialError("LANE1_PROVENANCE_REJECTED", "NON_MIXING: " + detail);
  };
  const lane1 = manifest.unitEconomics.lane1;
  const lane2 = manifest.unitEconomics.lane2;
  if (hashOf(stripLane1(lane1)) !== lane1.lane1Sha256) fail("Lane 1 digest does not recompute from Lane 1 payload");
  if (hashOf(stripLane2(lane2)) !== lane2.annexSha256) fail("Lane 2 digest does not recompute from Lane 2 payload");
  if (lane1.substrate !== "CPU_LIVE") fail("Lane 1 substrate is not CPU_LIVE");
  const keys = new Set<string>();
  collectKeys(lane1, keys);
  for (const k of LANE2_ONLY_KEYS) if (keys.has(k)) fail("Lane 1 contains Lane 2 key " + k);
  if (lane2.mode !== "SIMULATION_ONLY" || lane2.evidenceOnly !== true || lane2.mixedIntoCpuLiveMetrics !== false) {
    fail("Lane 2 is not an isolated SIMULATION_ONLY annex");
  }
  if (lane1.measurementStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    if (lane1.verifiedUsefulOutcomesPerUsd !== null || lane1.lane1CommercialGate !== "UNMEASURED") {
      fail("unmeasured Lane 1 must not carry a computed metric");
    }
  } else if (
    lane1.verifiedUsefulOutcomes === null ||
    lane1.totalComputeCostUsd === null ||
    lane1.verifiedUsefulOutcomesPerUsd !== round10(lane1.verifiedUsefulOutcomes / lane1.totalComputeCostUsd)
  ) {
    fail("Lane 1 metric is not derived from Lane 1 customer-run inputs alone");
  }
  if (lane1.claimedAchievedSavings !== false || lane1.claimedRevenue !== false) fail("Lane 1 claims savings or revenue");
  if (manifest.readiness.commercialOpportunityStatus !== commercialOpportunityStatusFor(lane1.lane1CommercialGate)) {
    fail("opportunity status is not a pure function of the Lane 1 gate");
  }
  const gate = manifest.readiness.acquisitionGate;
  if (gate.status !== "LOCKED" || gate.metCriteria !== 0 || gate.totalCriteria !== 5) fail("acquisition gate is not LOCKED (0 of 5)");
  const { commercialManifestSha256, ...payload } = manifest;
  if (hashOf(payload) !== commercialManifestSha256) fail("commercialManifestSha256 does not recompute");
}

/** True only if the manifest digest recomputes and the non-mixing guard holds. */
export function verifyCommercialManifestIntegrity(manifest: ComputeSiliconCommercialManifest): boolean {
  try {
    assertCommercialNonMixing(manifest);
    return true;
  } catch {
    return false;
  }
}
