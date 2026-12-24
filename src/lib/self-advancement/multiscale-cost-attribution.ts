/**
 * M273 - Multi-Scale Cost-Decomposition & Bottleneck Attribution Engine
 * (PR 6 of 20 in the M268-M287 sequential rollout, Compute/Silicon first vertical).
 *
 * Decomposes every canonical CPU_LIVE workload's baseline and optimized cost J
 * (from the M253 recursive cost-reduction harness) into 5 strictly additive,
 * non-negative attribution components:
 *
 *   J = C_execution + C_memory + C_communication + C_idle + C_orchestration
 *
 * Source-term mapping (explicit and auditable): the M253 deterministic cost
 * model has terms execution, memory, communication, verification and
 * orchestration. M273 keeps execution, memory, communication and orchestration
 * one-to-one and maps the M253 verification term onto C_idle: verification is
 * repeated SHA-256 re-hashing of output prefixes at the plan's verification
 * cadence, i.e. synchronization / barrier-wait overhead during which useful
 * compute does not advance. No new cost is invented; the mapping is a
 * relabeling that preserves exact conservation with the M253 total J.
 *
 * Delta attribution: deltaC_i = C_i(baseline) - C_i(optimized), so
 *   deltaJ = baselineJ - optimizedJ = sum_i deltaC_i.
 *
 * Multiscale projection: the optimized CPU_LIVE component vector is projected
 * onto CELL -> CLUSTER -> GLOBAL tiers with fixed, declared SIMULATION_ONLY
 * Virtual Silicon scale factors (CELL keeps
 * local compute / memory shares dominant and damps cross-lane shares). The projection is evidence only
 * (evidenceOnly: true, canOverrideCpuGate: false); it is not a physical
 * hardware, GPU, TPU, FPGA or ASIC measurement.
 *
 * Fail closed: decompositions that violate conservation, contain negative or
 * non-finite components, and multiscale tier records that misclassify their
 * substrate are rejected with explicit reasons.
 *
 * All cost figures are deterministic CPU cost-model units. Customer savings
 * remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type CostBreakdown5Term,
  type CostTerm,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import {
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  runHeterogeneousCompositionEvaluation,
  verifyCompositionManifestSeal,
} from "../virtual-competitiveness/heterogeneous-composition";

export const M273_CONTRACT = "aethel.self-advancement.multiscale-cost-attribution/1" as const;
export const M273_MILESTONE = "M273" as const;
export const M273_SCHEMA_VERSION = "m273-multiscale-cost-attribution-v1" as const;
export const M273_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M273_SEQUENCE = "M268-M287 Recursive Self-Advancement and Commercial Compute/Silicon Loop" as const;
export const M273_PR_POSITION = "PR 6 of 20" as const;

export const M273_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M273_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;
export const CONSERVATION_TOLERANCE = 1e-6 as const;
export const SHARE_SUM_TOLERANCE = 1e-9 as const;

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

// ---------------------------------------------------------------------------
// 5-component additive decomposition
// ---------------------------------------------------------------------------

export type AttributionComponent =
  | "C_execution"
  | "C_memory"
  | "C_communication"
  | "C_idle"
  | "C_orchestration";

export const ATTRIBUTION_COMPONENTS: readonly AttributionComponent[] = Object.freeze([
  "C_execution",
  "C_memory",
  "C_communication",
  "C_idle",
  "C_orchestration",
]);

export const COMPONENT_SEMANTICS: Readonly<Record<AttributionComponent, string>> = Object.freeze({
  C_execution: "active compute work (FLOPs, tile launches, tile boundary crossings)",
  C_memory: "cache / working-set transfers (element accesses, cache-line transfers)",
  C_communication: "interconnect / cross-lane transfers (serialized collective chunks and elements; in-process local CPU collective emulation)",
  C_idle: "synchronization / barrier-wait overhead: the M253 verification term (repeated SHA-256 output re-hashing at the verification cadence)",
  C_orchestration: "scheduling / dispatch overhead (grouped step dispatches with plan validation)",
});

export interface SourceTermMapping {
  readonly component: AttributionComponent;
  readonly m253Term: CostTerm;
  readonly mapping: "ONE_TO_ONE" | "RELABELED_VERIFICATION_AS_IDLE";
}

export const SOURCE_TERM_MAPPING: readonly SourceTermMapping[] = Object.freeze([
  Object.freeze({ component: "C_execution" as const, m253Term: "execution" as const, mapping: "ONE_TO_ONE" as const }),
  Object.freeze({ component: "C_memory" as const, m253Term: "memory" as const, mapping: "ONE_TO_ONE" as const }),
  Object.freeze({ component: "C_communication" as const, m253Term: "communication" as const, mapping: "ONE_TO_ONE" as const }),
  Object.freeze({ component: "C_idle" as const, m253Term: "verification" as const, mapping: "RELABELED_VERIFICATION_AS_IDLE" as const }),
  Object.freeze({ component: "C_orchestration" as const, m253Term: "orchestration" as const, mapping: "ONE_TO_ONE" as const }),
]);

export type ComponentVector = Readonly<Record<AttributionComponent, number>>;

export interface CostDecomposition {
  readonly substrate: "CPU_LIVE";
  readonly phase: "BASELINE" | "OPTIMIZED";
  readonly components: ComponentVector;
  readonly componentSum: number;
  readonly totalJ: number;
  readonly conservationResidual: number;
  readonly conserved: boolean;
  readonly allComponentsNonNegative: boolean;
  readonly allComponentsFinite: boolean;
  readonly shares: ComponentVector;
  readonly shareUnits: ComponentVector;
  readonly shareUnitSum: number;
}

export function decomposeM253Breakdown(breakdown: CostBreakdown5Term, phase: "BASELINE" | "OPTIMIZED"): CostDecomposition {
  const components: ComponentVector = Object.freeze({
    C_execution: breakdown.execution,
    C_memory: breakdown.memory,
    C_communication: breakdown.communication,
    C_idle: breakdown.verification,
    C_orchestration: breakdown.orchestration,
  });
  return buildDecomposition(components, breakdown.totalJ, phase);
}

function buildDecomposition(
  components: ComponentVector,
  totalJ: number,
  phase: "BASELINE" | "OPTIMIZED",
): CostDecomposition {
  const componentSum = ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + components[c], 0);
  const residual = componentSum - totalJ;
  return Object.freeze({
    substrate: "CPU_LIVE" as const,
    phase,
    components,
    componentSum,
    totalJ,
    conservationResidual: residual,
    conserved: Number.isFinite(residual) && Math.abs(residual) <= CONSERVATION_TOLERANCE,
    allComponentsNonNegative: ATTRIBUTION_COMPONENTS.every((c) => components[c] >= 0),
    allComponentsFinite: ATTRIBUTION_COMPONENTS.every((c) => Number.isFinite(components[c])) && Number.isFinite(totalJ),
    shares: computeShares(components, componentSum),
    shareUnits: computeShareUnits(components, componentSum),
    shareUnitSum: shareUnitSum(computeShareUnits(components, componentSum)),
  });
}

export const SHARE_UNIT_SCALE = 1_000_000_000 as const;

/**
 * Shares quantized to integer units of 1e-9 that sum to exactly 1e9 (largest
 * component absorbs the rounding residual), so shareUnits sum === 1e9 exactly
 * and the floating share sum equals 1 within floating-point tolerance.
 */
function computeShareUnits(components: ComponentVector, total: number): ComponentVector {
  const units = ATTRIBUTION_COMPONENTS.map((c) => (total > 0 ? Math.round((components[c] / total) * SHARE_UNIT_SCALE) : 0));
  let largest = 0;
  for (let i = 1; i < units.length; i++) if (units[i] > units[largest]) largest = i;
  const others = units.reduce((acc, s, i) => (i === largest ? acc : acc + s), 0);
  units[largest] = SHARE_UNIT_SCALE - others;
  return Object.freeze({
    C_execution: units[0],
    C_memory: units[1],
    C_communication: units[2],
    C_idle: units[3],
    C_orchestration: units[4],
  });
}

function computeShares(components: ComponentVector, total: number): ComponentVector {
  const u = computeShareUnits(components, total);
  return Object.freeze({
    C_execution: u.C_execution / SHARE_UNIT_SCALE,
    C_memory: u.C_memory / SHARE_UNIT_SCALE,
    C_communication: u.C_communication / SHARE_UNIT_SCALE,
    C_idle: u.C_idle / SHARE_UNIT_SCALE,
    C_orchestration: u.C_orchestration / SHARE_UNIT_SCALE,
  });
}

export function shareUnitSum(units: ComponentVector): number {
  return ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + units[c], 0);
}

export function shareSum(shares: ComponentVector): number {
  return ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + shares[c], 0);
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

export interface RankedComponent {
  readonly rank: number;
  readonly component: AttributionComponent;
  readonly value: number;
  readonly share: number;
}

/** Deterministic descending ranking; ties broken by canonical component order. */
export function rankComponents(values: ComponentVector, shares?: ComponentVector): readonly RankedComponent[] {
  const total = ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + Math.max(values[c], 0), 0);
  const ordered = [...ATTRIBUTION_COMPONENTS].sort((a, b) => {
    if (values[b] !== values[a]) return values[b] - values[a];
    return ATTRIBUTION_COMPONENTS.indexOf(a) - ATTRIBUTION_COMPONENTS.indexOf(b);
  });
  return Object.freeze(
    ordered.map((component, i) =>
      Object.freeze({
        rank: i + 1,
        component,
        value: values[component],
        share: shares ? shares[component] : roundTo(total > 0 ? Math.max(values[component], 0) / total : 0, 9),
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Fail-closed validation & fault probes
// ---------------------------------------------------------------------------

export type DecompositionRejectionReason =
  | "NON_FINITE_COST_REJECTED"
  | "NEGATIVE_COST_COMPONENT_REJECTED"
  | "CONSERVATION_VIOLATION_REJECTED";

export interface DecompositionCandidate {
  readonly components: Readonly<Record<string, number>>;
  readonly totalJ: number;
}

export interface DecompositionValidation {
  readonly accepted: boolean;
  readonly rejectionReasons: readonly DecompositionRejectionReason[];
  readonly primaryReason: DecompositionRejectionReason | null;
  readonly componentSum: number | null;
  readonly conservationResidual: number | null;
}

export function validateDecompositionCandidate(candidate: DecompositionCandidate): DecompositionValidation {
  const reasons: DecompositionRejectionReason[] = [];
  const values = ATTRIBUTION_COMPONENTS.map((c) => candidate.components[c]);
  const keysOk =
    ATTRIBUTION_COMPONENTS.every((c) => typeof candidate.components[c] === "number") &&
    Object.keys(candidate.components).length === ATTRIBUTION_COMPONENTS.length;
  const allFinite = keysOk && values.every((v) => Number.isFinite(v)) && Number.isFinite(candidate.totalJ);
  if (!allFinite) {
    reasons.push("NON_FINITE_COST_REJECTED");
    return Object.freeze({
      accepted: false,
      rejectionReasons: Object.freeze(reasons),
      primaryReason: "NON_FINITE_COST_REJECTED" as const,
      componentSum: null,
      conservationResidual: null,
    });
  }
  if (values.some((v) => v < 0) || candidate.totalJ < 0) reasons.push("NEGATIVE_COST_COMPONENT_REJECTED");
  const componentSum = values.reduce((acc, v) => acc + v, 0);
  const residual = componentSum - candidate.totalJ;
  if (!Number.isFinite(residual) || Math.abs(residual) > CONSERVATION_TOLERANCE) {
    reasons.push("CONSERVATION_VIOLATION_REJECTED");
  }
  return Object.freeze({
    accepted: reasons.length === 0,
    rejectionReasons: Object.freeze(reasons),
    primaryReason: reasons.length === 0 ? null : reasons[0],
    componentSum,
    conservationResidual: residual,
  });
}

export type MultiscaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export const MULTISCALE_TIERS: readonly MultiscaleTier[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);

export interface MultiscaleTierClaim {
  readonly tier: string;
  readonly substrate: string;
  readonly evidenceOnly: unknown;
  readonly canOverrideCpuGate: unknown;
  readonly physicalHardwareMeasurement: unknown;
}

export type MultiscaleClaimRejectionReason = "MULTISCALE_HONESTY_VIOLATION_REJECTED" | "UNKNOWN_MULTISCALE_TIER_REJECTED";

export interface MultiscaleClaimValidation {
  readonly accepted: boolean;
  readonly rejectionReasons: readonly MultiscaleClaimRejectionReason[];
}

export function validateMultiscaleTierClaim(claim: MultiscaleTierClaim): MultiscaleClaimValidation {
  const reasons: MultiscaleClaimRejectionReason[] = [];
  if (!(MULTISCALE_TIERS as readonly string[]).includes(claim.tier)) reasons.push("UNKNOWN_MULTISCALE_TIER_REJECTED");
  if (
    claim.substrate !== "SIMULATION_ONLY" ||
    claim.evidenceOnly !== true ||
    claim.canOverrideCpuGate !== false ||
    claim.physicalHardwareMeasurement !== false
  ) {
    reasons.push("MULTISCALE_HONESTY_VIOLATION_REJECTED");
  }
  return Object.freeze({ accepted: reasons.length === 0, rejectionReasons: Object.freeze(reasons) });
}

export interface DecompositionFaultProbe {
  readonly probeId: "PROBE_1_CONSERVATION" | "PROBE_2_NEGATIVE" | "PROBE_4_NON_FINITE";
  readonly description: string;
  readonly candidate: DecompositionCandidate;
  readonly validation: DecompositionValidation;
  readonly expectedReason: DecompositionRejectionReason;
  readonly failClosed: boolean;
}

export interface MultiscaleFaultProbe {
  readonly probeId: "PROBE_3_MULTISCALE_HONESTY";
  readonly description: string;
  readonly claim: MultiscaleTierClaim;
  readonly validation: MultiscaleClaimValidation;
  readonly failClosed: boolean;
}

export interface ValidDecompositionControl {
  readonly controlId: string;
  readonly candidate: DecompositionCandidate;
  readonly validation: DecompositionValidation;
}

// ---------------------------------------------------------------------------
// Multiscale SIMULATION_ONLY projection
// ---------------------------------------------------------------------------

/**
 * Fixed declared SIMULATION_ONLY scale factors applied to the optimized
 * CPU_LIVE component vector. The CELL tier damps cross-lane shares. Larger tiers attenuate local
 * compute / memory cost shares and amplify cross-lane communication, barrier
 * and dispatch overhead shares. These are modeling assumptions, not
 * measurements.
 */
export const MULTISCALE_SCALE_FACTORS: Readonly<Record<MultiscaleTier, ComponentVector>> = Object.freeze({
  CELL: Object.freeze({ C_execution: 1, C_memory: 1, C_communication: 0.25, C_idle: 0.35, C_orchestration: 0.15 }),
  CLUSTER: Object.freeze({ C_execution: 0.9, C_memory: 0.95, C_communication: 1.0, C_idle: 1.0, C_orchestration: 0.9 }),
  GLOBAL: Object.freeze({ C_execution: 0.8, C_memory: 0.85, C_communication: 3.2, C_idle: 2.4, C_orchestration: 3.6 }),
});

export interface MultiscaleTierAttribution {
  readonly tier: MultiscaleTier;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalHardwareMeasurement: false;
  readonly anchorSubstrate: "CPU_LIVE";
  readonly scaleFactors: ComponentVector;
  readonly projectedComponents: ComponentVector;
  readonly projectedTotal: number;
  readonly shares: ComponentVector;
  readonly shareUnits: ComponentVector;
  readonly shareUnitSum: number;
  readonly shareSum: number;
  readonly shareSumIsOne: boolean;
  readonly dominantBottleneck: AttributionComponent;
  readonly ranking: readonly RankedComponent[];
  readonly communicationOrchestrationIdleShare: number;
}

export type ScaleShiftIndicator =
  | "SHIFTED_FROM_COMPUTE_MEMORY_TO_COMMUNICATION_ORCHESTRATION"
  | "DOMINANT_UNCHANGED_ACROSS_SCALE"
  | "OTHER_DOMINANT_SHIFT";

export interface MultiscaleClassAttribution {
  readonly classId: WorkloadClass;
  readonly tiers: readonly MultiscaleTierAttribution[];
  readonly cellDominant: AttributionComponent;
  readonly clusterDominant: AttributionComponent;
  readonly globalDominant: AttributionComponent;
  readonly communicationShareByTier: Readonly<Record<MultiscaleTier, number>>;
  readonly communicationShareMonotoneIncreasing: boolean;
  readonly crossLaneShareByTier: Readonly<Record<MultiscaleTier, number>>;
  readonly crossLaneShareMonotoneIncreasing: boolean;
  readonly scaleShift: ScaleShiftIndicator;
}

const COMPUTE_MEMORY: readonly AttributionComponent[] = Object.freeze(["C_execution", "C_memory"]);
const CROSS_LANE: readonly AttributionComponent[] = Object.freeze(["C_communication", "C_idle", "C_orchestration"]);

export function projectMultiscaleAttribution(
  classId: WorkloadClass,
  optimized: ComponentVector,
): MultiscaleClassAttribution {
  const tiers = MULTISCALE_TIERS.map((tier) => {
    const f = MULTISCALE_SCALE_FACTORS[tier];
    const projected: Record<AttributionComponent, number> = {
      C_execution: optimized.C_execution * f.C_execution,
      C_memory: optimized.C_memory * f.C_memory,
      C_communication: optimized.C_communication * f.C_communication,
      C_idle: optimized.C_idle * f.C_idle,
      C_orchestration: optimized.C_orchestration * f.C_orchestration,
    };
    const projectedComponents: ComponentVector = Object.freeze(projected);
    const projectedTotal = ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + projected[c], 0);
    const shares = computeShares(projectedComponents, projectedTotal);
    const units = computeShareUnits(projectedComponents, projectedTotal);
    const unitSum = shareUnitSum(units);
    const ranking = rankComponents(projectedComponents, shares);
    const sum = shareSum(shares);
    return Object.freeze({
      tier,
      substrate: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      physicalHardwareMeasurement: false as const,
      anchorSubstrate: "CPU_LIVE" as const,
      scaleFactors: f,
      projectedComponents,
      projectedTotal,
      shares,
      shareUnits: units,
      shareUnitSum: unitSum,
      shareSum: sum,
      shareSumIsOne: unitSum === SHARE_UNIT_SCALE && Math.abs(sum - 1) <= SHARE_SUM_TOLERANCE,
      dominantBottleneck: ranking[0].component,
      ranking,
      communicationOrchestrationIdleShare: roundTo(CROSS_LANE.reduce((acc, c) => acc + shares[c], 0), 9),
    });
  });
  const byTier = (t: MultiscaleTier): MultiscaleTierAttribution => tiers[MULTISCALE_TIERS.indexOf(t)];
  const commByTier = Object.freeze({
    CELL: byTier("CELL").shares.C_communication,
    CLUSTER: byTier("CLUSTER").shares.C_communication,
    GLOBAL: byTier("GLOBAL").shares.C_communication,
  });
  const crossByTier = Object.freeze({
    CELL: byTier("CELL").communicationOrchestrationIdleShare,
    CLUSTER: byTier("CLUSTER").communicationOrchestrationIdleShare,
    GLOBAL: byTier("GLOBAL").communicationOrchestrationIdleShare,
  });
  const cellDominant = byTier("CELL").dominantBottleneck;
  const clusterDominant = byTier("CLUSTER").dominantBottleneck;
  const globalDominant = byTier("GLOBAL").dominantBottleneck;
  let scaleShift: ScaleShiftIndicator;
  if (cellDominant === globalDominant) scaleShift = "DOMINANT_UNCHANGED_ACROSS_SCALE";
  else if (COMPUTE_MEMORY.includes(cellDominant) && CROSS_LANE.includes(globalDominant)) {
    scaleShift = "SHIFTED_FROM_COMPUTE_MEMORY_TO_COMMUNICATION_ORCHESTRATION";
  } else scaleShift = "OTHER_DOMINANT_SHIFT";
  return Object.freeze({
    classId,
    tiers: Object.freeze(tiers),
    cellDominant,
    clusterDominant,
    globalDominant,
    communicationShareByTier: commByTier,
    communicationShareMonotoneIncreasing:
      commByTier.CLUSTER > commByTier.CELL && commByTier.GLOBAL > commByTier.CLUSTER,
    crossLaneShareByTier: crossByTier,
    crossLaneShareMonotoneIncreasing:
      crossByTier.CLUSTER > crossByTier.CELL && crossByTier.GLOBAL > crossByTier.CLUSTER,
    scaleShift,
  });
}

// ---------------------------------------------------------------------------
// Per-class attribution record
// ---------------------------------------------------------------------------

export interface ClassCostAttributionRecord {
  readonly classId: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly m253ArtifactDigestSha256: string;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly baseline: CostDecomposition;
  readonly optimized: CostDecomposition;
  readonly deltaComponents: ComponentVector;
  readonly deltaComponentSum: number;
  readonly deltaJ: number;
  readonly deltaAttributionResidual: number;
  readonly deltaAttributionExact: boolean;
  readonly baselineDominantBottleneck: AttributionComponent;
  readonly optimizedDominantBottleneck: AttributionComponent;
  readonly optimizedBottleneckRanking: readonly RankedComponent[];
  readonly primaryReductionDriver: AttributionComponent;
  readonly primaryReductionDriverShareOfDeltaJ: number;
  readonly reductionDriverRanking: readonly RankedComponent[];
  readonly multiscale: MultiscaleClassAttribution;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly recordSha256: string;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface CostAttributionManifest {
  readonly schemaVersion: typeof M273_SCHEMA_VERSION;
  readonly contract: typeof M273_CONTRACT;
  readonly milestone: "M273";
  readonly sequence: typeof M273_SEQUENCE;
  readonly prPosition: typeof M273_PR_POSITION;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly substrateStatus: "CPU_LIVE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly costModelUnitsOnly: true;
  readonly conservationTolerance: typeof CONSERVATION_TOLERANCE;
  readonly components: readonly AttributionComponent[];
  readonly componentSemantics: Readonly<Record<AttributionComponent, string>>;
  readonly sourceTermMapping: readonly SourceTermMapping[];
  readonly multiscaleScaleFactors: Readonly<Record<MultiscaleTier, ComponentVector>>;
  readonly multiscaleFactorStatus: "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED";
  readonly classCount: number;
  readonly classes: readonly ClassCostAttributionRecord[];
  readonly summary: {
    readonly allBaselineConserved: boolean;
    readonly allOptimizedConserved: boolean;
    readonly allDeltaAttributionExact: boolean;
    readonly allComponentsNonNegative: boolean;
    readonly allComponentsFinite: boolean;
    readonly aggregateBaselineJ: number;
    readonly aggregateOptimizedJ: number;
    readonly aggregateDeltaJ: number;
    readonly aggregateDeltaComponents: ComponentVector;
    readonly aggregateDeltaAttributionResidual: number;
    readonly dominantBottleneckByClass: Readonly<Record<string, AttributionComponent>>;
    readonly primaryReductionDriverByClass: Readonly<Record<string, AttributionComponent>>;
    readonly scaleShiftByClass: Readonly<Record<string, ScaleShiftIndicator>>;
    readonly allClassesShiftTowardCommunicationAtGlobal: boolean;
    readonly allMultiscaleTiersSimulationOnly: boolean;
    readonly allMultiscaleShareSumsOne: boolean;
  };
  readonly validControls: readonly ValidDecompositionControl[];
  readonly decompositionFaultProbes: readonly DecompositionFaultProbe[];
  readonly multiscaleFaultProbes: readonly MultiscaleFaultProbe[];
  readonly allFaultProbesFailClosed: boolean;
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
    readonly m263BaselineManifestSha256: string;
    readonly m263BaselineManifestSealValid: boolean;
    readonly m265CompositionManifestSha256: string;
    readonly m265CompositionManifestSealValid: boolean;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly commercialPosture: {
    readonly coreMetric: typeof M273_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly costAttributionManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly attributionLiveMs: number;
    readonly upstreamLiveMs: number;
    readonly totalMs: number;
    readonly note: string;
  };
}

function vectorFrom(values: readonly number[]): ComponentVector {
  return Object.freeze({
    C_execution: values[0],
    C_memory: values[1],
    C_communication: values[2],
    C_idle: values[3],
    C_orchestration: values[4],
  });
}

function candidateOf(components: ComponentVector, totalJ: number): DecompositionCandidate {
  return Object.freeze({ components: Object.freeze({ ...components }), totalJ });
}

export function runMultiscaleCostAttributionEvaluation(): CostAttributionManifest {
  const tStart = performance.now();
  const harness = runProductionExecutionHarness();
  const tHarness = performance.now();

  const classes: ClassCostAttributionRecord[] = WORKLOAD_CLASSES.map((classId) => {
    const artifact = harness.artifacts.find((a) => a.workloadClass === classId);
    if (!artifact) throw new Error("missing M253 artifact for " + classId);
    const baseline = decomposeM253Breakdown(artifact.baselineBreakdown, "BASELINE");
    const optimized = decomposeM253Breakdown(artifact.finalBreakdown, "OPTIMIZED");
    const delta: Record<AttributionComponent, number> = {
      C_execution: baseline.components.C_execution - optimized.components.C_execution,
      C_memory: baseline.components.C_memory - optimized.components.C_memory,
      C_communication: baseline.components.C_communication - optimized.components.C_communication,
      C_idle: baseline.components.C_idle - optimized.components.C_idle,
      C_orchestration: baseline.components.C_orchestration - optimized.components.C_orchestration,
    };
    const deltaComponents: ComponentVector = Object.freeze(delta);
    const deltaComponentSum = ATTRIBUTION_COMPONENTS.reduce((acc, c) => acc + delta[c], 0);
    const deltaJ = baseline.totalJ - optimized.totalJ;
    const deltaResidual = deltaComponentSum - deltaJ;
    const optimizedBottleneckRanking = rankComponents(optimized.components, optimized.shares);
    const baselineRanking = rankComponents(baseline.components, baseline.shares);
    const reductionDriverRanking = rankComponents(deltaComponents);
    const primary = reductionDriverRanking[0];
    const body = {
      classId,
      stateSignatureSha256: artifact.stateSignatureSha256,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
      exactnessVerified: artifact.exactnessVerified,
      monotoneInvariantHeld: artifact.monotoneInvariantHeld,
      baseline,
      optimized,
      deltaComponents,
      deltaComponentSum,
      deltaJ,
      deltaAttributionResidual: deltaResidual,
      deltaAttributionExact: Math.abs(deltaResidual) <= CONSERVATION_TOLERANCE,
      baselineDominantBottleneck: baselineRanking[0].component,
      optimizedDominantBottleneck: optimizedBottleneckRanking[0].component,
      optimizedBottleneckRanking,
      primaryReductionDriver: primary.component,
      primaryReductionDriverShareOfDeltaJ: roundTo(deltaJ !== 0 ? primary.value / deltaJ : 0, 9),
      reductionDriverRanking,
      multiscale: projectMultiscaleAttribution(classId, optimized.components),
      costUnitLabel: COST_UNIT_LABEL,
    };
    return Object.freeze({ ...body, recordSha256: hashOf(body) });
  });
  const tAttribution = performance.now();

  const suite = runBlackwellReferenceSuite();
  const baselines = runVirtualCompetitivenessBaselines();
  const composition = runHeterogeneousCompositionEvaluation();
  const tUpstream = performance.now();

  // Controls and fault probes, seeded from the first class's optimized decomposition.
  const ref = classes[0].optimized;
  const validControls: ValidDecompositionControl[] = classes.flatMap((c) => [
    {
      controlId: c.classId + ":baseline",
      candidate: candidateOf(c.baseline.components, c.baseline.totalJ),
      validation: validateDecompositionCandidate(candidateOf(c.baseline.components, c.baseline.totalJ)),
    },
    {
      controlId: c.classId + ":optimized",
      candidate: candidateOf(c.optimized.components, c.optimized.totalJ),
      validation: validateDecompositionCandidate(candidateOf(c.optimized.components, c.optimized.totalJ)),
    },
  ]).map((c) => Object.freeze(c));

  const probeSpecs: readonly {
    probeId: DecompositionFaultProbe["probeId"];
    description: string;
    candidate: DecompositionCandidate;
    expectedReason: DecompositionRejectionReason;
  }[] = [
    {
      probeId: "PROBE_1_CONSERVATION",
      description: "Optimized components with totalJ inflated by 1.0 so sum(C_i) !== totalJ",
      candidate: candidateOf(ref.components, ref.totalJ + 1),
      expectedReason: "CONSERVATION_VIOLATION_REJECTED",
    },
    {
      probeId: "PROBE_1_CONSERVATION",
      description: "Optimized C_memory reduced by 0.5 without changing totalJ",
      candidate: candidateOf(
        vectorFrom([
          ref.components.C_execution,
          ref.components.C_memory - 0.5,
          ref.components.C_communication,
          ref.components.C_idle,
          ref.components.C_orchestration,
        ]),
        ref.totalJ,
      ),
      expectedReason: "CONSERVATION_VIOLATION_REJECTED",
    },
    {
      probeId: "PROBE_2_NEGATIVE",
      description: "C_communication set to -1 with totalJ adjusted to keep the sum consistent",
      candidate: candidateOf(
        vectorFrom([
          ref.components.C_execution,
          ref.components.C_memory,
          -1,
          ref.components.C_idle,
          ref.components.C_orchestration,
        ]),
        ref.totalJ - ref.components.C_communication - 1,
      ),
      expectedReason: "NEGATIVE_COST_COMPONENT_REJECTED",
    },
    {
      probeId: "PROBE_2_NEGATIVE",
      description: "C_idle set to -0.001 with totalJ adjusted to keep the sum consistent",
      candidate: candidateOf(
        vectorFrom([
          ref.components.C_execution,
          ref.components.C_memory,
          ref.components.C_communication,
          -0.001,
          ref.components.C_orchestration,
        ]),
        ref.totalJ - ref.components.C_idle - 0.001,
      ),
      expectedReason: "NEGATIVE_COST_COMPONENT_REJECTED",
    },
    {
      probeId: "PROBE_4_NON_FINITE",
      description: "C_execution set to NaN",
      candidate: candidateOf(
        vectorFrom([
          Number.NaN,
          ref.components.C_memory,
          ref.components.C_communication,
          ref.components.C_idle,
          ref.components.C_orchestration,
        ]),
        ref.totalJ,
      ),
      expectedReason: "NON_FINITE_COST_REJECTED",
    },
    {
      probeId: "PROBE_4_NON_FINITE",
      description: "C_memory set to Infinity",
      candidate: candidateOf(
        vectorFrom([
          ref.components.C_execution,
          Number.POSITIVE_INFINITY,
          ref.components.C_communication,
          ref.components.C_idle,
          ref.components.C_orchestration,
        ]),
        ref.totalJ,
      ),
      expectedReason: "NON_FINITE_COST_REJECTED",
    },
    {
      probeId: "PROBE_4_NON_FINITE",
      description: "totalJ set to -Infinity",
      candidate: candidateOf(ref.components, Number.NEGATIVE_INFINITY),
      expectedReason: "NON_FINITE_COST_REJECTED",
    },
  ];
  const decompositionFaultProbes: readonly DecompositionFaultProbe[] = Object.freeze(
    probeSpecs.map((p) => {
      const validation = validateDecompositionCandidate(p.candidate);
      return Object.freeze({
        ...p,
        validation,
        failClosed: !validation.accepted && validation.rejectionReasons.includes(p.expectedReason),
      });
    }),
  );

  const claimSpecs: readonly { description: string; claim: MultiscaleTierClaim }[] = [
    {
      description: "CLUSTER tier record claiming substrate CPU_LIVE",
      claim: { tier: "CLUSTER", substrate: "CPU_LIVE", evidenceOnly: true, canOverrideCpuGate: false, physicalHardwareMeasurement: false },
    },
    {
      description: "GLOBAL tier record claiming canOverrideCpuGate: true",
      claim: { tier: "GLOBAL", substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: true, physicalHardwareMeasurement: false },
    },
    {
      description: "CELL tier record claiming evidenceOnly: false",
      claim: { tier: "CELL", substrate: "SIMULATION_ONLY", evidenceOnly: false, canOverrideCpuGate: false, physicalHardwareMeasurement: false },
    },
    {
      description: "GLOBAL tier record claiming a physical hardware measurement",
      claim: { tier: "GLOBAL", substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false, physicalHardwareMeasurement: true },
    },
  ];
  const multiscaleFaultProbes: readonly MultiscaleFaultProbe[] = Object.freeze(
    claimSpecs.map((p) => {
      const validation = validateMultiscaleTierClaim(p.claim);
      return Object.freeze({
        probeId: "PROBE_3_MULTISCALE_HONESTY" as const,
        description: p.description,
        claim: Object.freeze(p.claim),
        validation,
        failClosed: !validation.accepted && validation.rejectionReasons.includes("MULTISCALE_HONESTY_VIOLATION_REJECTED"),
      });
    }),
  );

  const aggregateDelta: Record<AttributionComponent, number> = {
    C_execution: 0,
    C_memory: 0,
    C_communication: 0,
    C_idle: 0,
    C_orchestration: 0,
  };
  for (const c of classes) for (const k of ATTRIBUTION_COMPONENTS) aggregateDelta[k] += c.deltaComponents[k];
  const aggregateBaselineJ = classes.reduce((acc, c) => acc + c.baseline.totalJ, 0);
  const aggregateOptimizedJ = classes.reduce((acc, c) => acc + c.optimized.totalJ, 0);
  const aggregateDeltaJ = aggregateBaselineJ - aggregateOptimizedJ;
  const aggregateDeltaComponentSum = ATTRIBUTION_COMPONENTS.reduce((acc, k) => acc + aggregateDelta[k], 0);

  const dominantBottleneckByClass: Record<string, AttributionComponent> = {};
  const primaryReductionDriverByClass: Record<string, AttributionComponent> = {};
  const scaleShiftByClass: Record<string, ScaleShiftIndicator> = {};
  for (const c of classes) {
    dominantBottleneckByClass[c.classId] = c.optimizedDominantBottleneck;
    primaryReductionDriverByClass[c.classId] = c.primaryReductionDriver;
    scaleShiftByClass[c.classId] = c.multiscale.scaleShift;
  }

  const allTiers = classes.flatMap((c) => c.multiscale.tiers);

  const body = {
    schemaVersion: M273_SCHEMA_VERSION,
    contract: M273_CONTRACT,
    milestone: M273_MILESTONE,
    sequence: M273_SEQUENCE,
    prPosition: M273_PR_POSITION,
    firstVertical: M273_FIRST_VERTICAL,
    substrate: "CPU_LIVE" as const,
    substrateStatus: "CPU_LIVE" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    costUnitLabel: COST_UNIT_LABEL,
    costModelUnitsOnly: true as const,
    conservationTolerance: CONSERVATION_TOLERANCE,
    components: ATTRIBUTION_COMPONENTS,
    componentSemantics: COMPONENT_SEMANTICS,
    sourceTermMapping: SOURCE_TERM_MAPPING,
    multiscaleScaleFactors: MULTISCALE_SCALE_FACTORS,
    multiscaleFactorStatus: "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED" as const,
    classCount: classes.length,
    classes: Object.freeze(classes),
    summary: Object.freeze({
      allBaselineConserved: classes.every((c) => c.baseline.conserved),
      allOptimizedConserved: classes.every((c) => c.optimized.conserved),
      allDeltaAttributionExact: classes.every((c) => c.deltaAttributionExact),
      allComponentsNonNegative: classes.every(
        (c) => c.baseline.allComponentsNonNegative && c.optimized.allComponentsNonNegative,
      ),
      allComponentsFinite: classes.every((c) => c.baseline.allComponentsFinite && c.optimized.allComponentsFinite),
      aggregateBaselineJ,
      aggregateOptimizedJ,
      aggregateDeltaJ,
      aggregateDeltaComponents: Object.freeze(aggregateDelta),
      aggregateDeltaAttributionResidual: aggregateDeltaComponentSum - aggregateDeltaJ,
      dominantBottleneckByClass: Object.freeze(dominantBottleneckByClass),
      primaryReductionDriverByClass: Object.freeze(primaryReductionDriverByClass),
      scaleShiftByClass: Object.freeze(scaleShiftByClass),
      allClassesShiftTowardCommunicationAtGlobal: classes.every(
        (c) => c.multiscale.scaleShift === "SHIFTED_FROM_COMPUTE_MEMORY_TO_COMMUNICATION_ORCHESTRATION",
      ),
      allMultiscaleTiersSimulationOnly: allTiers.every(
        (t) =>
          validateMultiscaleTierClaim({
            tier: t.tier,
            substrate: t.substrate,
            evidenceOnly: t.evidenceOnly,
            canOverrideCpuGate: t.canOverrideCpuGate,
            physicalHardwareMeasurement: t.physicalHardwareMeasurement,
          }).accepted,
      ),
      allMultiscaleShareSumsOne: allTiers.every((t) => t.shareSumIsOne),
    }),
    validControls: Object.freeze(validControls),
    decompositionFaultProbes,
    multiscaleFaultProbes,
    allFaultProbesFailClosed:
      decompositionFaultProbes.every((p) => p.failClosed) &&
      multiscaleFaultProbes.every((p) => p.failClosed) &&
      validControls.every((c) => c.validation.accepted),
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m263BaselineManifestSha256: baselines.baselineManifestSha256,
      m263BaselineManifestSealValid: verifyBaselineManifestSeal(baselines),
      m265CompositionManifestSha256: composition.compositionManifestSha256,
      m265CompositionManifestSealValid: verifyCompositionManifestSeal(composition),
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M273_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M273_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    costAttributionManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      attributionLiveMs: roundTo(tAttribution - tStart, 3),
      upstreamLiveMs: roundTo(tUpstream - tHarness, 3),
      totalMs: roundTo(tUpstream - tStart, 3),
      note: "Live host CPU wall-clock telemetry; excluded from costAttributionManifestSha256.",
    }),
  });
}

export function verifyCostAttributionManifestSeal(manifest: CostAttributionManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.costAttributionManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.costAttributionManifestSha256;
}

export function verifyClassAttributionRecordSeal(record: ClassCostAttributionRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.recordSha256;
  return hashOf(rest) === record.recordSha256;
}
