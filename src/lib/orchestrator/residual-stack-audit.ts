/**
 * M243 - Residual Calibration & Bridge Hardening Suite
 * (aethel.residual-stack-audit/1). Pass 1, PR 1 of the M243-M252 shore-up sequence.
 *
 * Deterministic, side-effect-free cross-module audit over the live Recursive
 * Residual Virtual Chip stack on origin/main:
 *   M233 residual-calibration.ts              (ridge residual calibration, held-out gate)
 *   M234 tetrahedral-topology-warping.ts      (workload-aware warped tetrahedral graphs)
 *   M235 pareto-multiscale-optimizer.ts       (constrained 5-objective Pareto front)
 *   M236 recursive-experiment-selector.ts     (Bayesian active experiment selection)
 *   M237 independent-workload-validation.ts   (disjoint held-out family validation)
 *   M238 residual-virtual-chip-manifest.ts    + /api/v1/orchestrator/residual-virtual-chip
 *   M239 residual-cpu-live-bridge.ts          (dual-lane CPU_LIVE <-> SIMULATION_ONLY bridge)
 *   M240 residual-workbench-infusion.ts       + /api/v1/orchestrator/residual-workbench-infusion
 *
 * The audit exercises all six canonical workload presets read directly from the
 * live M238 / M240 modules and checks replay determinism, numeric validity,
 * held-out disjointness, topology / Pareto invariants, dual-lane non-mixing with a
 * fail-closed negative proof, canonical anchor pinning and the honesty manifest.
 *
 * Determinism note: M239 Lane 1 measures wall-clock time on the live host CPU, so
 * its timing-derived numbers vary between runs. The audit digest therefore binds
 * only deterministic evidence: the simulation modules, the Lane 2 annex, the
 * discrete Lane 1 verdicts (gate, parity, provenance) and the guard outcomes.
 *
 * Pure computation: no writes, no persistence, no network. All simulation values
 * are SIMULATION_ONLY modeled evidence. No measured hardware advantage is claimed.
 */
import {
  runResidualCalibrationEngine,
  type ResidualCalibrationEngineReport,
} from "../multiscale-virtual-chip/residual-calibration";
import {
  buildWarpedTopologyGraph,
  rankWarpedTopologies,
} from "../multiscale-virtual-chip/tetrahedral-topology-warping";
import {
  DEFAULT_PARETO_CONSTRAINTS,
  VERIFICATION_COVERAGE_HARD_FLOOR,
  VERIFICATION_OVERHEAD_FLOOR,
  effectiveConstraints,
  optimizeParetoFront,
} from "../multiscale-virtual-chip/pareto-multiscale-optimizer";
import {
  buildExperimentPool,
  compareActiveVsSequential,
} from "../multiscale-virtual-chip/recursive-experiment-selector";
import { runDefaultIndependentWorkloadValidation } from "../multiscale-virtual-chip/independent-workload-validation";
import {
  WORKLOAD_PRESETS as M238_WORKLOAD_PRESETS,
  WORKLOAD_PRESET_IDS as M238_WORKLOAD_PRESET_IDS,
  composeResidualVirtualChipManifest,
  verifyManifestIntegrity,
  type WorkloadPresetId,
} from "../multiscale-virtual-chip/residual-virtual-chip-manifest";
import {
  ResidualBridgeError,
  assembleDualLaneResidualEvidencePacket,
  assertNonMixingInvariant,
  buildCpuLiveCommercialEvidence,
  buildDualLaneResidualEvidencePacket,
  buildSimulationOnlyResidualAnnex,
  cpuLiveLaneDigest,
  type CpuLiveCommercialEvidence,
  type CpuLiveCommercialEvidencePayload,
  type DualLaneResidualEvidencePacket,
} from "../multiscale-virtual-chip/residual-cpu-live-bridge";
import {
  WORKLOAD_PRESETS as M240_WORKLOAD_PRESETS,
  WORKLOAD_PRESET_IDS as M240_WORKLOAD_PRESET_IDS,
  canonicalAnchors,
  composeResidualWorkbenchInfusion,
  verifyInfusionIntegrity,
} from "../multiscale-virtual-chip/residual-workbench-infusion";
import * as residualVirtualChipRoute from "../../app/api/v1/orchestrator/residual-virtual-chip/route";
import * as residualWorkbenchInfusionRoute from "../../app/api/v1/orchestrator/residual-workbench-infusion/route";
import { hashOf } from "../multiscale-virtual-chip/contract";

export const RESIDUAL_STACK_AUDIT_CONTRACT = "aethel.residual-stack-audit/1" as const;
export const RESIDUAL_STACK_AUDIT_MILESTONE = "M243" as const;
export const EXPECTED_PRESET_COUNT = 6 as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

const VIRTUAL_CHIP_BASE = "http://localhost/api/v1/orchestrator/residual-virtual-chip";
const INFUSION_BASE = "http://localhost/api/v1/orchestrator/residual-workbench-infusion";

// ---------------------------------------------------------------------------
// Honesty manifest
// ---------------------------------------------------------------------------

export interface ResidualStackAuditHonesty {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly evidenceOnly: true;
  readonly serverWrites: false;
  readonly databaseCalls: false;
}

export const RESIDUAL_STACK_AUDIT_HONESTY: ResidualStackAuditHonesty = Object.freeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerSubstrate: true,
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
  measuredHardwareAdvantageClaimed: false,
  evidenceOnly: true,
  serverWrites: false,
  databaseCalls: false,
});

// ---------------------------------------------------------------------------
// Report shapes
// ---------------------------------------------------------------------------

export interface AuditCheck {
  readonly id: string;
  readonly area: string;
  readonly ok: boolean;
  readonly detail: string;
}

export interface PresetAuditRecord {
  readonly workloadId: WorkloadPresetId;
  readonly presetSourceAgreement: boolean;
  readonly numericValuesChecked: number;
  readonly nonFiniteCount: number;
  readonly negativeMagnitudeCount: number;
  readonly m234: {
    readonly candidateCount: number;
    readonly graphsConnected: number;
    readonly graphsChecked: number;
    readonly allWeightsPositive: boolean;
    readonly minEdgeWeight: number;
    readonly bestConnectedCandidate: string;
    readonly bestConnectedTopology: number;
    readonly bestConnectedAlgebraicConnectivity: number;
    readonly bestConnectedGraphConnected: boolean;
    readonly reportSha256: string;
  };
  readonly m235: {
    readonly paretoStatus: "PARETO_FRONT_READY" | "FEASIBLE_FRONT_EMPTY";
    readonly feasibleCount: number;
    readonly hypervolume: number;
    readonly hypervolumeValid: boolean;
    readonly minVerificationCoverage: number;
    readonly verificationFloorHeld: boolean;
    readonly minFeasibleVerificationCoverage: number | null;
    readonly failClosedReasons: readonly string[];
    readonly reportSha256: string;
  };
  readonly m236: {
    readonly activeInfoGainNats: number;
    readonly baselineInfoGainNats: number;
    readonly informationGainRatio: number;
    readonly activeGreaterThanBaseline: boolean;
    readonly comparisonSha256: string;
  };
  readonly m238: {
    readonly manifestSha256: string;
    readonly integrity: boolean;
    readonly routeStatus: number;
    readonly routeManifestMatches: boolean;
  };
  readonly m240: {
    readonly infusionSha256: string;
    readonly integrity: boolean;
    readonly routeStatus: number;
    readonly routeInfusionMatches: boolean;
    readonly m237Verdict: string;
  };
  readonly allValid: boolean;
}

export interface HeldOutAudit {
  readonly m233: {
    readonly verdict: "PASS" | "FAIL";
    readonly disjoint: boolean;
    readonly leakedWorkloadIds: readonly string[];
    readonly zeroLeakage: boolean;
    readonly heldOutCount: number;
    readonly heldOutRmseReference: number;
    readonly heldOutRmseCalibrated: number;
    readonly heldOutRmseImprovementRatio: number;
    readonly positiveRmseReduction: boolean;
    readonly coverage95: number;
    readonly coverage95Valid: boolean;
    readonly nonDegradationRate: number;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly reportSha256: string;
  };
  readonly m237: {
    readonly verdict: "PASS" | "FAIL";
    readonly disjoint: boolean;
    readonly leakedWorkloadIdCount: number;
    readonly leakedCoordinateSignatureCount: number;
    readonly zeroLeakage: boolean;
    readonly heldOutRecordCount: number;
    readonly rmseReductionRatio: number;
    readonly positiveRmseReduction: boolean;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly coverage95: number;
    readonly coverage95Valid: boolean;
    readonly familyCount: number;
    readonly families: readonly {
      readonly family: string;
      readonly rmseReductionRatio: number;
      readonly nonDegradationRate: number;
      readonly riskAdjustedRelativeAdvantageA: number;
      readonly nonDegraded: boolean;
    }[];
    readonly allFamiliesNonDegraded: boolean;
    readonly liveCpuValidationCount: number;
    readonly competenceStage: string;
    readonly reportSha256: string;
  };
  readonly ok: boolean;
}

export interface DualLaneAudit {
  readonly lane1: {
    readonly substrateMode: string;
    readonly provenance: string;
    readonly pairCount: number;
    readonly allPairsBitExact: boolean;
    readonly cpuLiveGate: "PASS" | "FAIL";
    readonly commercialMetric: string;
    readonly timingDependentValuesExcludedFromDigest: true;
  };
  readonly lane2: {
    readonly substrateMode: string;
    readonly evidenceOnly: boolean;
    readonly mixedIntoCpuLiveMetrics: boolean;
    readonly heldOutGateVerdict: string;
    readonly annexSha256: string;
    readonly annexDeterministic: boolean;
  };
  readonly packet: {
    readonly mixedIntoCpuLiveMetrics: boolean;
    readonly commercialMetricSource: string;
    readonly gateNonOverrideInvariant: boolean;
    readonly simulationCanFlipCpuLiveFailToPass: boolean;
    readonly commercialReadinessVerdict: string;
    readonly nonMixingGuardPassed: boolean;
  };
  readonly negativeProof: {
    readonly failingLane1Gate: "PASS" | "FAIL";
    readonly lane2HeldOutVerdict: string;
    readonly combinedVerdict: string;
    readonly failingGateRemainsFail: boolean;
    readonly tamperedOverrideRejected: boolean;
    readonly tamperedMetricRejected: boolean;
    readonly tamperedMixingRejected: boolean;
    readonly simulationProvenanceRejected: boolean;
    readonly parityFaultRejected: boolean;
  };
  readonly ok: boolean;
}

export interface AnchorAudit {
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveMatchesPinned: boolean;
  readonly portableModelMatchesPinned: boolean;
  readonly m225M226AnchorsAgree: boolean;
  readonly anchorsPreserved: boolean;
  readonly archiveReadOnly: boolean;
  readonly ok: boolean;
}

export interface ResidualStackAuditOptions {
  /** Run the live M239 Lane 1 CPU_LIVE paired measurement (default true). */
  readonly includeLiveCpuLane?: boolean;
}

export interface ResidualStackAuditReport {
  readonly contract: typeof RESIDUAL_STACK_AUDIT_CONTRACT;
  readonly milestone: typeof RESIDUAL_STACK_AUDIT_MILESTONE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly presetIds: readonly WorkloadPresetId[];
  readonly presetCount: number;
  readonly presets: readonly PresetAuditRecord[];
  readonly heldOut: HeldOutAudit;
  readonly dualLane: DualLaneAudit | null;
  readonly anchors: AnchorAudit;
  readonly checks: readonly AuditCheck[];
  readonly passedChecks: number;
  readonly failedChecks: number;
  readonly verdict: "PASS" | "FAIL";
  readonly honesty: ResidualStackAuditHonesty;
  readonly auditDigestSha256: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface NumericScan {
  checked: number;
  nonFinite: number;
  negativeMagnitude: number;
}

const NON_NEGATIVE_KEY = /(latency|rmse|energy|cost|hypervolume|count|coverage|diameter|weight|overhead)/i;
/* Signed partial derivatives (e.g. diameterSensitivity) may legitimately be negative. */
const SIGNED_DERIVATIVE_KEY = /(sensitivity|derivative|gradient)/i;

function scanNumbers(value: unknown, scan: NumericScan, key = ""): void {
  if (typeof value === "number") {
    scan.checked += 1;
    if (!Number.isFinite(value)) scan.nonFinite += 1;
    else if (value < 0 && NON_NEGATIVE_KEY.test(key) && !SIGNED_DERIVATIVE_KEY.test(key)) scan.negativeMagnitude += 1;
    return;
  }
  if (Array.isArray(value)) {
    for (const v of value) scanNumbers(v, scan, key);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) scanNumbers(v, scan, k);
  }
}

function sha256Ok(v: unknown): boolean {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function round10(x: number): number {
  return Math.round(x * 1e10) / 1e10;
}

function bridgeErrorCode(err: unknown): string {
  return err instanceof ResidualBridgeError ? err.code : "OTHER";
}

function expectBridgeCode(fn: () => unknown, code: string): boolean {
  try {
    fn();
    return false;
  } catch (err) {
    return bridgeErrorCode(err) === code;
  }
}

async function routeJson(
  handler: (request: Request) => Promise<Response>,
  url: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await handler(new Request(url));
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function auditHeldOut(
  engine: ResidualCalibrationEngineReport,
  validation: ReturnType<typeof runDefaultIndependentWorkloadValidation>,
): HeldOutAudit {
  const g = engine.heldOutGate;
  const m233ZeroLeakage = g.disjoint && g.leakedWorkloadIds.length === 0;
  const m233 = {
    verdict: g.verdict,
    disjoint: g.disjoint,
    leakedWorkloadIds: g.leakedWorkloadIds,
    zeroLeakage: m233ZeroLeakage,
    heldOutCount: g.heldOutCount,
    heldOutRmseReference: g.heldOutRmseReference,
    heldOutRmseCalibrated: g.heldOutRmseCalibrated,
    heldOutRmseImprovementRatio: g.heldOutRmseImprovementRatio,
    positiveRmseReduction: g.heldOutRmseCalibrated < g.heldOutRmseReference && g.heldOutRmseImprovementRatio > 0,
    coverage95: g.coverage95,
    coverage95Valid: g.coverage95 >= 0.8 && g.coverage95 <= 1,
    nonDegradationRate: g.nonDegradationRate,
    riskAdjustedRelativeAdvantageA: g.riskAdjustedRelativeAdvantageA,
    reportSha256: engine.reportSha256,
  };
  const r = validation.report;
  const families = r.families.map((f) => ({
    family: String(f.family),
    rmseReductionRatio: f.rmseReductionRatio,
    nonDegradationRate: f.tail.nonDegradationRate,
    riskAdjustedRelativeAdvantageA: f.riskAdjustedRelativeAdvantageA,
    nonDegraded: f.rmseReductionRatio > 0 && f.tail.nonDegradationRate >= 0.75 && f.riskAdjustedRelativeAdvantageA > 0,
  }));
  const d = r.disjointness;
  const m237 = {
    verdict: r.verdict,
    disjoint: d.disjoint,
    leakedWorkloadIdCount: d.leakedWorkloadIds.length,
    leakedCoordinateSignatureCount: d.leakedCoordinateSignatures.length,
    zeroLeakage: d.disjoint && d.leakedWorkloadIds.length === 0 && d.leakedCoordinateSignatures.length === 0,
    heldOutRecordCount: r.heldOutRecordCount,
    rmseReductionRatio: r.aggregate.rmseReductionRatio,
    positiveRmseReduction:
      r.aggregate.rmseCalibrated < r.aggregate.rmseReference && r.aggregate.rmseReductionRatio > 0,
    riskAdjustedRelativeAdvantageA: r.aggregate.riskAdjustedRelativeAdvantageA,
    coverage95: r.aggregate.coverage95,
    coverage95Valid: r.aggregate.coverage95 >= 0.8 && r.aggregate.coverage95 <= 1,
    familyCount: r.familyCount,
    families,
    allFamiliesNonDegraded: families.length > 0 && families.every((f) => f.nonDegraded),
    liveCpuValidationCount: r.provenanceSeparation.liveCpuValidationCount,
    competenceStage: r.competenceStage,
    reportSha256: r.reportSha256,
  };
  const ok =
    m233.verdict === "PASS" &&
    m233.zeroLeakage &&
    m233.positiveRmseReduction &&
    m233.coverage95Valid &&
    m233.riskAdjustedRelativeAdvantageA > 0 &&
    m233.nonDegradationRate >= 0.75 &&
    m237.verdict === "PASS" &&
    m237.zeroLeakage &&
    m237.positiveRmseReduction &&
    m237.coverage95Valid &&
    m237.riskAdjustedRelativeAdvantageA > 0 &&
    m237.allFamiliesNonDegraded &&
    m237.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY";
  return { m233, m237, ok };
}

async function auditPreset(
  preset: (typeof M238_WORKLOAD_PRESETS)[number],
  pool: ReturnType<typeof buildExperimentPool>,
): Promise<PresetAuditRecord> {
  const state = preset.state;
  const twin = M240_WORKLOAD_PRESETS.find((p) => p.workloadId === preset.workloadId);
  const presetSourceAgreement = twin !== undefined && JSON.stringify(twin.state) === JSON.stringify(state);

  const topology = rankWarpedTopologies(state);
  const graphs = topology.ranking.map((entry) => buildWarpedTopologyGraph(state, entry.scale, entry.topology));
  const bestGraph = buildWarpedTopologyGraph(state, topology.bestConnected.scale, topology.bestConnected.topology);
  const edgeWeights = graphs.flatMap((g) => g.edges.map((e) => e.weight));
  const pareto = optimizeParetoFront(state);
  const feasible = pareto.candidates.filter((c) => c.feasible);
  const comparison = compareActiveVsSequential(pool, { incumbentWorkload: state });
  const manifest = composeResidualVirtualChipManifest(preset.workloadId);
  const infusion = composeResidualWorkbenchInfusion(preset.workloadId);
  const route238 = await routeJson(
    residualVirtualChipRoute.GET,
    VIRTUAL_CHIP_BASE + "?workload=" + encodeURIComponent(preset.workloadId),
  );
  const route240 = await routeJson(
    residualWorkbenchInfusionRoute.GET,
    INFUSION_BASE + "?workload=" + encodeURIComponent(preset.workloadId),
  );

  const scan: NumericScan = { checked: 0, nonFinite: 0, negativeMagnitude: 0 };
  scanNumbers(topology, scan);
  scanNumbers(graphs, scan);
  scanNumbers(pareto, scan);
  scanNumbers(comparison, scan);
  scanNumbers(manifest, scan);
  scanNumbers(infusion, scan);

  const hv = pareto.hypervolume.hypervolume;
  const hypervolumeValid =
    Number.isFinite(hv) &&
    hv >= 0 &&
    hv <= 1 &&
    (pareto.status === "PARETO_FRONT_READY" ? hv > 0 && pareto.feasibleCount > 0 : hv === 0 && pareto.feasibleCount === 0);
  const baseline = comparison.baselineCumulativeInfoGain;
  const ratio = baseline > 0 ? comparison.activeCumulativeInfoGain / baseline : 0;
  const minFeasCov = feasible.length > 0 ? Math.min(...feasible.map((c) => c.objectives.verificationCoverage)) : null;
  const verificationFloorHeld =
    pareto.constraints.minVerificationCoverage >= VERIFICATION_COVERAGE_HARD_FLOOR &&
    feasible.every(
      (c) =>
        c.objectives.verificationCoverage >= VERIFICATION_COVERAGE_HARD_FLOOR - 1e-12 &&
        c.objectives.verificationOverhead >= VERIFICATION_OVERHEAD_FLOOR - 1e-12,
    );

  const m234 = {
    candidateCount: topology.candidateCount,
    graphsConnected: graphs.filter((g) => g.invariants.connected).length,
    graphsChecked: graphs.length,
    allWeightsPositive: graphs.every((g) => g.invariants.allWeightsPositive) && edgeWeights.every((w) => w > 0),
    minEdgeWeight: edgeWeights.length > 0 ? Math.min(...edgeWeights) : 0,
    bestConnectedCandidate: topology.bestConnected.scale + "/K" + String(topology.bestConnected.topology),
    bestConnectedTopology: topology.bestConnected.topology,
    bestConnectedAlgebraicConnectivity: topology.bestConnected.algebraicConnectivity,
    bestConnectedGraphConnected: bestGraph.invariants.connected,
    reportSha256: topology.reportSha256,
  };
  const m235 = {
    paretoStatus: pareto.status,
    feasibleCount: pareto.feasibleCount,
    hypervolume: hv,
    hypervolumeValid,
    minVerificationCoverage: pareto.constraints.minVerificationCoverage,
    verificationFloorHeld,
    minFeasibleVerificationCoverage: minFeasCov,
    failClosedReasons: pareto.failClosedReasons,
    reportSha256: pareto.reportSha256,
  };
  const m236 = {
    activeInfoGainNats: round10(comparison.activeCumulativeInfoGain),
    baselineInfoGainNats: round10(baseline),
    informationGainRatio: round10(ratio),
    activeGreaterThanBaseline: comparison.activeCumulativeInfoGain > baseline && ratio > 1,
    comparisonSha256: comparison.comparisonSha256,
  };
  const m238 = {
    manifestSha256: manifest.manifestSha256,
    integrity: verifyManifestIntegrity(manifest),
    routeStatus: route238.status,
    routeManifestMatches: route238.status === 200 && route238.body.manifestSha256 === manifest.manifestSha256,
  };
  const m240 = {
    infusionSha256: infusion.infusionSha256,
    integrity: verifyInfusionIntegrity(infusion),
    routeStatus: route240.status,
    routeInfusionMatches: route240.status === 200 && route240.body.infusionSha256 === infusion.infusionSha256,
    m237Verdict: infusion.residualSources.m237.verdict,
  };
  const allValid =
    presetSourceAgreement &&
    scan.nonFinite === 0 &&
    scan.negativeMagnitude === 0 &&
    m234.graphsChecked === m234.candidateCount &&
    m234.graphsConnected === m234.graphsChecked &&
    m234.allWeightsPositive &&
    m234.bestConnectedGraphConnected &&
    m234.bestConnectedTopology > 1 &&
    m234.bestConnectedAlgebraicConnectivity > 0 &&
    hypervolumeValid &&
    verificationFloorHeld &&
    m236.activeGreaterThanBaseline &&
    m238.integrity &&
    m238.routeManifestMatches &&
    m240.integrity &&
    m240.routeInfusionMatches &&
    m240.m237Verdict === "PASS" &&
    [m234.reportSha256, m235.reportSha256, m236.comparisonSha256, m238.manifestSha256, m240.infusionSha256].every(sha256Ok);
  return {
    workloadId: preset.workloadId,
    presetSourceAgreement,
    numericValuesChecked: scan.checked,
    nonFiniteCount: scan.nonFinite,
    negativeMagnitudeCount: scan.negativeMagnitude,
    m234,
    m235,
    m236,
    m238,
    m240,
    allValid,
  };
}

function auditDualLane(packet: DualLaneResidualEvidencePacket): DualLaneAudit {
  const lane1 = packet.cpuLiveCommercialEvidence;
  const lane2 = packet.simulationOnlyResidualAnnex;
  let nonMixingGuardPassed = true;
  try {
    assertNonMixingInvariant(packet);
  } catch {
    nonMixingGuardPassed = false;
  }
  const annexAgain = packet.simulationOnlyResidualAnnex.annexSha256;
  const lane2Again = buildDualLaneAnnexDigest();

  // Negative proof: a Lane 1 whose CPU_LIVE gate is FAIL, re-signed with the Lane 1 digest rule,
  // assembled with the passing Lane 2 annex. The combined verdict must stay failed.
  const { digest: _laneDigest, ...lanePayload } = lane1;
  void _laneDigest;
  const failingUseful = Math.max(0, lane1.verifiedUsefulOutcomes - 1);
  const failingPayload: CpuLiveCommercialEvidencePayload = {
    ...lanePayload,
    verifiedUsefulOutcomes: failingUseful,
    usefulOutcomesPerComputeCost:
      lane1.totalComputeCostUnits > 0 ? Math.round((failingUseful / lane1.totalComputeCostUnits) * 1e6) / 1e6 : 0,
    cpuLiveGate: "FAIL",
    cpuLiveGateReasons: ["UNVERIFIED_OUTCOME_PRESENT"],
  };
  const failingLane: CpuLiveCommercialEvidence = { ...failingPayload, digest: cpuLiveLaneDigest(failingPayload) };
  const failingPacket = assembleDualLaneResidualEvidencePacket(failingLane, lane2);
  const failingGateRemainsFail =
    lane2.residualCalibration.heldOutGateVerdict === "PASS" &&
    failingPacket.cpuLiveCommercialEvidence.cpuLiveGate === "FAIL" &&
    failingPacket.commercialReadinessVerdict === "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION" &&
    failingPacket.gateNonOverride.simulationCanFlipCpuLiveFailToPass === false;

  // Tamper proofs against the non-mixing guard.
  const tamperedOverride: DualLaneResidualEvidencePacket = {
    ...failingPacket,
    commercialReadinessVerdict: "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED",
  };
  const tamperedMetric: DualLaneResidualEvidencePacket = {
    ...packet,
    cpuLiveCommercialEvidence: { ...lane1, usefulOutcomesPerComputeCost: lane1.usefulOutcomesPerComputeCost * 2 },
  };
  const tamperedMixing = {
    ...packet,
    simulationOnlyResidualAnnex: { ...lane2, mixedIntoCpuLiveMetrics: true },
  } as unknown as DualLaneResidualEvidencePacket;
  const tamperedOverrideRejected = expectBridgeCode(
    () => assertNonMixingInvariant(tamperedOverride),
    "NON_MIXING_INVARIANT_VIOLATED",
  );
  const tamperedMetricRejected = expectBridgeCode(
    () => assertNonMixingInvariant(tamperedMetric),
    "NON_MIXING_INVARIANT_VIOLATED",
  );
  const tamperedMixingRejected = expectBridgeCode(
    () => assertNonMixingInvariant(tamperedMixing),
    "NON_MIXING_INVARIANT_VIOLATED",
  );
  const simulationProvenanceRejected = expectBridgeCode(
    () => buildCpuLiveCommercialEvidence({ declaredProvenance: "SIMULATION_ONLY" }),
    "PROVENANCE_CONTAMINATION_REJECTED",
  );
  const firstPair = lane1.records[0];
  const parityFaultRejected =
    firstPair !== undefined &&
    expectBridgeCode(
      () => buildCpuLiveCommercialEvidence({ injectParityFaultForPairId: firstPair.pairId }),
      "CPU_LIVE_PARITY_FAILED",
    );

  const negativeProof = {
    failingLane1Gate: failingPacket.cpuLiveCommercialEvidence.cpuLiveGate,
    lane2HeldOutVerdict: lane2.residualCalibration.heldOutGateVerdict,
    combinedVerdict: failingPacket.commercialReadinessVerdict,
    failingGateRemainsFail,
    tamperedOverrideRejected,
    tamperedMetricRejected,
    tamperedMixingRejected,
    simulationProvenanceRejected,
    parityFaultRejected,
  };
  const lane1View = {
    substrateMode: lane1.substrateMode,
    provenance: lane1.provenance,
    pairCount: lane1.pairCount,
    allPairsBitExact: lane1.allPairsBitExact,
    cpuLiveGate: lane1.cpuLiveGate,
    commercialMetric: lane1.commercialMetric,
    timingDependentValuesExcludedFromDigest: true as const,
  };
  const lane2View = {
    substrateMode: lane2.substrateMode,
    evidenceOnly: lane2.evidenceOnly,
    mixedIntoCpuLiveMetrics: lane2.mixedIntoCpuLiveMetrics,
    heldOutGateVerdict: lane2.residualCalibration.heldOutGateVerdict,
    annexSha256: lane2.annexSha256,
    annexDeterministic: annexAgain === lane2Again,
  };
  const packetView = {
    mixedIntoCpuLiveMetrics: packet.laneSeparation.mixedIntoCpuLiveMetrics,
    commercialMetricSource: packet.laneSeparation.commercialMetricSource,
    gateNonOverrideInvariant: packet.gateNonOverride.gateNonOverrideInvariant,
    simulationCanFlipCpuLiveFailToPass: packet.gateNonOverride.simulationCanFlipCpuLiveFailToPass,
    commercialReadinessVerdict: packet.commercialReadinessVerdict,
    nonMixingGuardPassed,
  };
  const ok =
    lane1View.substrateMode === "CPU_LIVE" &&
    lane1View.provenance === "CPU_LIVE_MEASURED" &&
    lane1View.allPairsBitExact &&
    lane1View.cpuLiveGate === "PASS" &&
    lane2View.substrateMode === "SIMULATION_ONLY" &&
    lane2View.evidenceOnly === true &&
    lane2View.mixedIntoCpuLiveMetrics === false &&
    lane2View.annexDeterministic &&
    packetView.mixedIntoCpuLiveMetrics === false &&
    packetView.commercialMetricSource === "CPU_LIVE_MEASURED_ONLY" &&
    packetView.gateNonOverrideInvariant === true &&
    packetView.simulationCanFlipCpuLiveFailToPass === false &&
    packetView.nonMixingGuardPassed &&
    negativeProof.failingGateRemainsFail &&
    negativeProof.tamperedOverrideRejected &&
    negativeProof.tamperedMetricRejected &&
    negativeProof.tamperedMixingRejected &&
    negativeProof.simulationProvenanceRejected &&
    negativeProof.parityFaultRejected;
  return { lane1: lane1View, lane2: lane2View, packet: packetView, negativeProof, ok };
}

function buildDualLaneAnnexDigest(): string {
  return buildSimulationOnlyResidualAnnex().annexSha256;
}

function auditAnchors(): AnchorAudit {
  const a = canonicalAnchors();
  const archiveRootDigest = a.memoryArchive.archiveRootDigest;
  const portableModelRefDigest = a.portableModel.portableModelRefDigest;
  const archiveMatchesPinned = archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST;
  const portableModelMatchesPinned = portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  const ok =
    archiveMatchesPinned &&
    portableModelMatchesPinned &&
    a.m225M226AnchorsAgree &&
    a.anchorsPreserved &&
    a.memoryArchive.archiveReadOnly === true;
  return {
    archiveRootDigest,
    portableModelRefDigest,
    archiveMatchesPinned,
    portableModelMatchesPinned,
    m225M226AnchorsAgree: a.m225M226AnchorsAgree,
    anchorsPreserved: a.anchorsPreserved,
    archiveReadOnly: a.memoryArchive.archiveReadOnly,
    ok,
  };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Runs the cross-module residual stack audit. Deterministic for all
 * simulation evidence; Lane 1 live timing is exercised but excluded from the digest.
 */
export async function runResidualStackAudit(
  options: ResidualStackAuditOptions = {},
): Promise<ResidualStackAuditReport> {
  const includeLiveCpuLane = options.includeLiveCpuLane ?? true;
  const presets = M238_WORKLOAD_PRESETS;
  const pool = buildExperimentPool(presets.map((p) => ({ workloadId: "preset-" + p.workloadId, state: p.state })));

  const engine = runResidualCalibrationEngine();
  const validation = runDefaultIndependentWorkloadValidation();
  const heldOut = auditHeldOut(engine, validation);

  const presetRecords: PresetAuditRecord[] = [];
  for (const p of presets) presetRecords.push(await auditPreset(p, pool));

  const dualLane = includeLiveCpuLane ? auditDualLane(buildDualLaneResidualEvidencePacket()) : null;
  const anchors = auditAnchors();

  const weakFloor = effectiveConstraints({ ...DEFAULT_PARETO_CONSTRAINTS, minVerificationCoverage: 0 });
  const route238Unknown = await routeJson(residualVirtualChipRoute.GET, VIRTUAL_CHIP_BASE + "?workload=not-a-preset");
  const route240Unknown = await routeJson(residualWorkbenchInfusionRoute.GET, INFUSION_BASE + "?workload=not-a-preset");
  const mutationExportsAbsent =
    ["POST", "PUT", "PATCH", "DELETE"].every(
      (m) => !(m in residualVirtualChipRoute) && !(m in residualWorkbenchInfusionRoute),
    ) && "GET" in residualVirtualChipRoute && "GET" in residualWorkbenchInfusionRoute;

  const presetIds = presets.map((p) => p.workloadId);
  const idsAgree =
    JSON.stringify(M238_WORKLOAD_PRESET_IDS) === JSON.stringify(M240_WORKLOAD_PRESET_IDS) &&
    JSON.stringify(M238_WORKLOAD_PRESET_IDS) === JSON.stringify(presetIds);
  const h = RESIDUAL_STACK_AUDIT_HONESTY;

  const checks: AuditCheck[] = [
    {
      id: "PRESETS",
      area: "canonical presets",
      ok: presets.length === EXPECTED_PRESET_COUNT && idsAgree && presetRecords.every((p) => p.presetSourceAgreement),
      detail:
        "presets=" + presetIds.join(",") + " count=" + String(presets.length) + " m238M240Agree=" + String(idsAgree),
    },
    {
      id: "FINITE",
      area: "numeric validity",
      ok: presetRecords.every((p) => p.nonFiniteCount === 0 && p.negativeMagnitudeCount === 0),
      detail:
        "valuesChecked=" +
        String(presetRecords.reduce((a, p) => a + p.numericValuesChecked, 0)) +
        " nonFinite=" +
        String(presetRecords.reduce((a, p) => a + p.nonFiniteCount, 0)) +
        " negativeMagnitudes=" +
        String(presetRecords.reduce((a, p) => a + p.negativeMagnitudeCount, 0)),
    },
    {
      id: "HELD_OUT",
      area: "M233 + M237 held-out calibration and disjointness",
      ok: heldOut.ok,
      detail:
        "m233=" +
        heldOut.m233.verdict +
        " zeroLeakage=" +
        String(heldOut.m233.zeroLeakage) +
        " A=" +
        String(heldOut.m233.riskAdjustedRelativeAdvantageA) +
        " m237=" +
        heldOut.m237.verdict +
        " zeroLeakage=" +
        String(heldOut.m237.zeroLeakage) +
        " A=" +
        String(heldOut.m237.riskAdjustedRelativeAdvantageA) +
        " familiesNonDegraded=" +
        String(heldOut.m237.allFamiliesNonDegraded),
    },
    {
      id: "TOPOLOGY_PARETO",
      area: "M234 + M235 topology and Pareto invariants",
      ok:
        presetRecords.every(
          (p) =>
            p.m234.graphsConnected === p.m234.graphsChecked &&
            p.m234.bestConnectedGraphConnected &&
            p.m234.allWeightsPositive &&
            p.m235.hypervolumeValid &&
            p.m235.verificationFloorHeld,
        ) &&
        weakFloor.minVerificationCoverage === VERIFICATION_COVERAGE_HARD_FLOOR &&
        weakFloor.verificationFloorRaised,
      detail:
        "connectedGraphs=" +
        presetRecords.map((p) => String(p.m234.graphsConnected) + "/" + String(p.m234.graphsChecked)).join(",") +
        " hypervolumes=" +
        presetRecords.map((p) => String(p.m235.hypervolume)).join(",") +
        " weakFloorRaisedTo=" +
        String(weakFloor.minVerificationCoverage),
    },
    {
      id: "INFO_GAIN",
      area: "M236 Bayesian information gain",
      ok: presetRecords.every((p) => p.m236.activeGreaterThanBaseline),
      detail: presetRecords.map((p) => p.workloadId + "=" + String(p.m236.informationGainRatio)).join(","),
    },
    {
      id: "ROUTES",
      area: "M238 + M240 read-only routes",
      ok:
        presetRecords.every((p) => p.m238.routeManifestMatches && p.m240.routeInfusionMatches) &&
        route238Unknown.status === 400 &&
        route240Unknown.status === 400 &&
        mutationExportsAbsent,
      detail:
        "unknownPreset=" +
        String(route238Unknown.status) +
        "/" +
        String(route240Unknown.status) +
        " mutationExportsAbsent=" +
        String(mutationExportsAbsent),
    },
    {
      id: "DUAL_LANE",
      area: "M239 dual-lane non-mixing and fail-closed guard",
      ok: dualLane === null ? false : dualLane.ok,
      detail:
        dualLane === null
          ? "live CPU lane skipped"
          : "lane1=" +
            dualLane.lane1.substrateMode +
            "/" +
            dualLane.lane1.cpuLiveGate +
            " lane2=" +
            dualLane.lane2.substrateMode +
            " failingLane1Combined=" +
            dualLane.negativeProof.combinedVerdict +
            " tamperRejected=" +
            String(
              dualLane.negativeProof.tamperedOverrideRejected &&
                dualLane.negativeProof.tamperedMetricRejected &&
                dualLane.negativeProof.tamperedMixingRejected,
            ),
    },
    {
      id: "ANCHORS",
      area: "canonical anchor digest pinning",
      ok: anchors.ok,
      detail:
        "archive=" + anchors.archiveRootDigest.slice(0, 8) + " portableModel=" + anchors.portableModelRefDigest.slice(0, 8),
    },
    {
      id: "HONESTY",
      area: "honesty boundary manifest",
      ok:
        h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
        h.gpuTpu === "NOT_AVAILABLE" &&
        h.virtualSilicon === "SIMULATION_ONLY" &&
        h.scp4d === "STUB_ONLY" &&
        h.physicalChip === "NOT_ESTABLISHED" &&
        h.acquisitionGate === "LOCKED (0 of 5)" &&
        h.physicalBoard === "needs real board" &&
        h.measuredHardwareAdvantageClaimed === false,
      detail:
        "CPU_LIVE sole live · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board needs real board",
    },
  ];

  const passedChecks = checks.filter((c) => c.ok).length;
  const failedChecks = checks.length - passedChecks;

  const digestPayload = {
    contract: RESIDUAL_STACK_AUDIT_CONTRACT,
    milestone: RESIDUAL_STACK_AUDIT_MILESTONE,
    presetIds,
    presets: presetRecords,
    heldOut,
    dualLane,
    anchors,
    checks: checks.map((c) => ({ id: c.id, ok: c.ok })),
    honesty: h,
  };
  return {
    contract: RESIDUAL_STACK_AUDIT_CONTRACT,
    milestone: RESIDUAL_STACK_AUDIT_MILESTONE,
    firstVertical: "COMPUTE_SILICON",
    presetIds,
    presetCount: presets.length,
    presets: presetRecords,
    heldOut,
    dualLane,
    anchors,
    checks,
    passedChecks,
    failedChecks,
    verdict: failedChecks === 0 && presetRecords.every((p) => p.allValid) ? "PASS" : "FAIL",
    honesty: h,
    auditDigestSha256: hashOf(digestPayload),
  };
}
