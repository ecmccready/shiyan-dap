/**
 * M291 - Unified Recursive Multiscale self() Algorithm (Multiscale Virtual Chip).
 * PR 4 of 20 in the M288-M307 sequential additive rollout.
 *
 * Unifies:
 * - M268 recursive self-advancement: S_{t+1} = S_t + deltaS_verified, with the
 *   constraint-independence principle "Blocked objective != Blocked system".
 * - M273 multiscale cost attribution: per-class CPU_LIVE verified deltaJ and
 *   its 5-component decomposition (mapped onto the 4 tesseract axes).
 * - M288 4D tesseract topology: Hamming-1 dimension-ordered routing and the
 *   CELL (16 vertices) / CLUSTER (8-cell halves per axis cut) / GLOBAL
 *   (16-cell hypercube) multiscale subcube partition.
 * - M289 cost-conserving projection and M290 latent opportunity field are
 *   anchored by their verified digests (not landed on origin/main at build).
 *
 * Deterministic 5-state trajectory S_0 -> S_1 -> S_2 -> S_3 -> S_4, one
 * accepted step per canonical M268 workload class, plus deterministic
 * regression-injection rollback probes and a latent residual probe.
 *
 * Honesty boundaries:
 * - Only M268/M273 CPU_LIVE verified deltas advance cumulativeVerifiedDeltaCost.
 * - Multiscale tesseract self() routing, projection and latent probing are
 *   SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.
 * - customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 *
 * Pure computation: no writes, no persistence, no network.
 */

import {
  TESSERACT_AXES,
  axisBitMask,
  buildMultiscaleSubcubePartition,
  buildTesseractTopologySnapshot,
  canonicalSha256,
  hammingDistance4D,
  routeTesseractDimensionOrder,
  verifyTesseractTopologySeal,
  type TesseractAxis,
  type TesseractAxisIndex,
  type TesseractRoute,
} from "./tesseract-topology";
import {
  EXTERNAL_CONSTRAINTS,
  computeSystemBlocked,
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../self-advancement/recursive-self-advancement";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyCostAttributionManifestSeal,
  type ClassCostAttributionRecord,
} from "../self-advancement/multiscale-cost-attribution";
import type { WorkloadClass } from "../production-execution/recursive-cost-harness";

export const M291_CONTRACT = "aethel.multiscale-chip.recursive-multiscale-self/1" as const;
export const M291_MILESTONE = "M291" as const;
export const M291_PR_POSITION = "PR 4 of 20" as const;
export const M291_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M291_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M268_EXPECTED_ANCHOR_SHA256 =
  "dfc9a24c2b00d5667e74a10882c24d0ed95b867715e1337dc0078d4894cc7611" as const;
export const M273_EXPECTED_ANCHOR_SHA256 =
  "2c4049f4efbd6a3dd50bf105baaf22452db1121d648c8e5e5eedf0c7da4a2455" as const;
export const M288_EXPECTED_TOPOLOGY_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M289_PROJECTION_ANCHOR_SHA256 =
  "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" as const;
export const M290_OPPORTUNITY_FIELD_ANCHOR_SHA256 =
  "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" as const;

export const EXPECTED_TOTAL_VERIFIED_DELTA = 376663 as const;
export const CONSERVATION_TOLERANCE = 1e-9 as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;
export const STATE_EQUATION = "S_{t+1} = S_t + deltaS_verified" as const;
export const CONSTRAINT_INDEPENDENCE_PRINCIPLE = "Blocked objective != Blocked system" as const;

/** Declared SIMULATION_ONLY assumption mirrored from the M290 anchor: half of the remaining optimized cost. */
export const ESTIMATED_REMAINING_REDUCIBLE_FRACTION = 0.5 as const;

export type ScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

/** M289/M290 axis suture convention, imported through the landed M273 components. */
export const AXIS_SOURCE_MAPPING: readonly {
  readonly axis: TesseractAxis;
  readonly m273Component: "C_execution" | "C_memory" | "C_communication" | "C_orchestration";
}[] = Object.freeze([
  Object.freeze({ axis: "compute" as const, m273Component: "C_execution" as const }),
  Object.freeze({ axis: "memory" as const, m273Component: "C_memory" as const }),
  Object.freeze({ axis: "communication" as const, m273Component: "C_communication" as const }),
  Object.freeze({ axis: "synchronization" as const, m273Component: "C_orchestration" as const }),
]);

// ---------------------------------------------------------------------------
// Blocked objectives (constraint independence)
// ---------------------------------------------------------------------------

export interface BlockedObjective {
  readonly objectiveId: string;
  readonly status: "BLOCKED";
  readonly source: "M268_EXTERNAL_CONSTRAINT" | "M291_MULTISCALE_OBJECTIVE_REGISTRY";
  readonly localGateRule: string;
  readonly blockedObjective: string;
  readonly blocksSystemProgress: false;
}

export const MULTISCALE_BLOCKED_OBJECTIVES: readonly BlockedObjective[] = Object.freeze([
  Object.freeze({
    objectiveId: "physical_chip_tapeout" as const,
    status: "BLOCKED" as const,
    source: "M291_MULTISCALE_OBJECTIVE_REGISTRY" as const,
    localGateRule: "PHYSICAL_CHIP_NOT_ESTABLISHED" as const,
    blockedObjective: "Physical chip tape-out of the multiscale virtual chip (physical chip NOT_ESTABLISHED).",
    blocksSystemProgress: false as const,
  }),
]);

export function buildBlockedObjectives(): readonly BlockedObjective[] {
  const fromM268: BlockedObjective[] = EXTERNAL_CONSTRAINTS.map((c) => ({
    objectiveId: c.constraintId,
    status: "BLOCKED" as const,
    source: "M268_EXTERNAL_CONSTRAINT" as const,
    localGateRule: c.localGateRule,
    blockedObjective: c.blockedObjective,
    blocksSystemProgress: false as const,
  }));
  return [...fromM268, ...MULTISCALE_BLOCKED_OBJECTIVES];
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface RecursiveSelfState {
  readonly stepIndex: number;
  readonly label: string;
  readonly cumulativeVerifiedDeltaCost: number;
  readonly cumulativeVerifiedDeltaSubstrate: "CPU_LIVE";
  readonly activeTesseractVertex: number;
  readonly activeTesseractCode: string;
  readonly activeScaleTier: ScaleTier;
  readonly targetAxis: TesseractAxis | null;
  readonly verifiedClassIds: readonly WorkloadClass[];
  readonly blockedObjectives: readonly BlockedObjective[];
  readonly systemBlocked: false;
  readonly previousStateSha256: string | null;
  readonly appliedVerifiedDeltaSha256: string | null;
  readonly stateSha256: string;
}

function vertexCode(v: number): string {
  return "V" + v.toString(2).padStart(4, "0");
}

function sealState(payload: Omit<RecursiveSelfState, "stateSha256">): RecursiveSelfState {
  return { ...payload, stateSha256: canonicalSha256(payload) };
}

export function verifyStateSeal(state: RecursiveSelfState): boolean {
  const { stateSha256, ...payload } = state;
  return canonicalSha256(payload) === stateSha256;
}

// ---------------------------------------------------------------------------
// Monotone acceptance gate
// ---------------------------------------------------------------------------

export interface MonotoneAcceptanceCandidate {
  readonly candidateId: string;
  readonly verifiedDeltaCost: number;
  readonly deltaSubstrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly costConserved: boolean;
  readonly honestyBoundaryIntact: boolean;
  readonly noSafetyViolation: boolean;
  readonly targetObjectiveId: string | null;
}

export type AcceptanceRejectionReason =
  | "VERIFIED_DELTA_NOT_POSITIVE"
  | "DELTA_NOT_CPU_LIVE_VERIFIED"
  | "COST_NOT_CONSERVED"
  | "HONESTY_BOUNDARY_VIOLATED"
  | "SAFETY_VIOLATION"
  | "TARGET_OBJECTIVE_BLOCKED";

export interface MonotoneAcceptanceDecision {
  readonly candidateId: string;
  readonly decision: "ACCEPT" | "ROLLBACK";
  readonly rejectionReasons: readonly AcceptanceRejectionReason[];
  readonly targetObjectiveBlocked: boolean;
}

export function evaluateMonotoneAcceptance(
  candidate: MonotoneAcceptanceCandidate,
  blockedObjectives: readonly BlockedObjective[] = buildBlockedObjectives(),
): MonotoneAcceptanceDecision {
  const reasons: AcceptanceRejectionReason[] = [];
  const targetObjectiveBlocked =
    candidate.targetObjectiveId !== null &&
    blockedObjectives.some((b) => b.objectiveId === candidate.targetObjectiveId && b.status === "BLOCKED");
  if (!(Number.isFinite(candidate.verifiedDeltaCost) && candidate.verifiedDeltaCost > 0)) {
    reasons.push("VERIFIED_DELTA_NOT_POSITIVE");
  }
  if (candidate.deltaSubstrate !== "CPU_LIVE") reasons.push("DELTA_NOT_CPU_LIVE_VERIFIED");
  if (candidate.costConserved !== true) reasons.push("COST_NOT_CONSERVED");
  if (candidate.honestyBoundaryIntact !== true) reasons.push("HONESTY_BOUNDARY_VIOLATED");
  if (candidate.noSafetyViolation !== true) reasons.push("SAFETY_VIOLATION");
  if (targetObjectiveBlocked) reasons.push("TARGET_OBJECTIVE_BLOCKED");
  return {
    candidateId: candidate.candidateId,
    decision: reasons.length === 0 ? "ACCEPT" : "ROLLBACK",
    rejectionReasons: reasons,
    targetObjectiveBlocked,
  };
}

// ---------------------------------------------------------------------------
// Multiscale candidate projection
// ---------------------------------------------------------------------------

export interface CellShare {
  readonly vertex: number;
  readonly code: string;
  readonly simplexWeight: number;
  readonly cellDelta: number;
}

export interface ClusterCutAggregate {
  readonly axis: TesseractAxis;
  readonly clusterLowSum: number;
  readonly clusterHighSum: number;
  readonly cutTotal: number;
  readonly residualVsGlobal: number;
}

export interface MultiscaleCandidateProjection {
  readonly projectionSubstrate: "SIMULATION_ONLY";
  readonly cellLocalTransform: {
    readonly tier: "CELL";
    readonly cells: readonly CellShare[];
    readonly cellSum: number;
  };
  readonly clusterAggregation: {
    readonly tier: "CLUSTER";
    readonly axisCuts: readonly ClusterCutAggregate[];
  };
  readonly globalConservation: {
    readonly tier: "GLOBAL";
    readonly globalTotal: number;
    readonly candidateDelta: number;
    readonly residualVsCandidate: number;
  };
  readonly maxConservationResidual: number;
  readonly costConserved: boolean;
}

/** Deterministic positive simplex weights over the 16 CELL vertices summing to exactly 1. */
function simplexWeights(classIndex: number): number[] {
  const raw = Array.from({ length: 16 }, (_, v) => 1 + ((v * 7 + classIndex * 5 + 3) % 11));
  const total = raw.reduce((a, b) => a + b, 0);
  const w = raw.map((r) => r / total);
  const partial = w.slice(0, 15).reduce((a, b) => a + b, 0);
  w[15] = 1 - partial;
  return w;
}

export function projectCandidateMultiscale(
  candidateDelta: number,
  classIndex: number,
): MultiscaleCandidateProjection {
  const partition = buildMultiscaleSubcubePartition();
  const weights = simplexWeights(classIndex);
  const cells: CellShare[] = weights.map((w, v) => ({
    vertex: v,
    code: vertexCode(v),
    simplexWeight: w,
    cellDelta: candidateDelta * w,
  }));
  const cellSum = cells.reduce((a, c) => a + c.cellDelta, 0);
  const axisCuts: ClusterCutAggregate[] = partition.cluster.axisCuts.map((cut) => {
    const [low, high] = cut.cubes3D;
    const sumOver = (vs: readonly number[]) => vs.reduce((a, v) => a + cells[v].cellDelta, 0);
    const clusterLowSum = sumOver(low.vertices);
    const clusterHighSum = sumOver(high.vertices);
    const cutTotal = clusterLowSum + clusterHighSum;
    return { axis: cut.axis, clusterLowSum, clusterHighSum, cutTotal, residualVsGlobal: Math.abs(cutTotal - cellSum) };
  });
  const globalTotal = partition.global.hypercube4D.vertices.reduce((a, v) => a + cells[v].cellDelta, 0);
  const residualVsCandidate = Math.abs(globalTotal - candidateDelta);
  const maxConservationResidual = Math.max(
    Math.abs(cellSum - globalTotal),
    residualVsCandidate,
    ...axisCuts.map((c) => c.residualVsGlobal),
  );
  return {
    projectionSubstrate: "SIMULATION_ONLY",
    cellLocalTransform: { tier: "CELL", cells, cellSum },
    clusterAggregation: { tier: "CLUSTER", axisCuts },
    globalConservation: { tier: "GLOBAL", globalTotal, candidateDelta, residualVsCandidate },
    maxConservationResidual,
    costConserved: maxConservationResidual <= CONSERVATION_TOLERANCE,
  };
}

// ---------------------------------------------------------------------------
// Axis selection
// ---------------------------------------------------------------------------

export interface AxisOpportunityScore {
  readonly axis: TesseractAxis;
  readonly verifiedAxisDelta: number;
  readonly blocked: false;
}

export interface AxisSelection {
  readonly rule: "HIGHEST_VERIFIED_OPPORTUNITY_UNBLOCKED_AXIS_TIE_CANONICAL_ORDER";
  readonly scores: readonly AxisOpportunityScore[];
  readonly selectedAxis: TesseractAxis;
  readonly selectedAxisIndex: TesseractAxisIndex;
}

export function selectDominantAxis(rec: ClassCostAttributionRecord): AxisSelection {
  const scores: AxisOpportunityScore[] = AXIS_SOURCE_MAPPING.map((m) => ({
    axis: m.axis,
    verifiedAxisDelta: rec.deltaComponents[m.m273Component],
    blocked: false as const,
  }));
  let best = scores[0];
  for (const s of scores) if (s.verifiedAxisDelta > best.verifiedAxisDelta) best = s;
  const selectedAxisIndex = TESSERACT_AXES.indexOf(best.axis) as TesseractAxisIndex;
  return {
    rule: "HIGHEST_VERIFIED_OPPORTUNITY_UNBLOCKED_AXIS_TIE_CANONICAL_ORDER",
    scores,
    selectedAxis: best.axis,
    selectedAxisIndex,
  };
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

export interface RecursiveSelfStep {
  readonly fromLabel: string;
  readonly toLabel: string;
  readonly classId: WorkloadClass;
  readonly m268VerifiedDeltaSha256: string;
  readonly m268DeltaJ: number;
  readonly m273DeltaJ: number;
  readonly m268M273DeltaAgree: boolean;
  readonly axisSelection: AxisSelection;
  readonly fromVertex: number;
  readonly toVertex: number;
  readonly hammingDistance: number;
  readonly route: TesseractRoute;
  readonly routeValidHamming1: boolean;
  readonly candidate: MonotoneAcceptanceCandidate;
  readonly projection: MultiscaleCandidateProjection;
  readonly gate: MonotoneAcceptanceDecision;
  readonly stepDecision: "ACCEPTED_STATE_ADVANCED" | "ROLLED_BACK_STATE_PRESERVED";
  readonly preStateSha256: string;
  readonly postStateSha256: string;
  readonly cumulativeBefore: number;
  readonly cumulativeAfter: number;
  readonly strictlyIncreased: boolean;
  readonly fromState: RecursiveSelfState;
  readonly toState: RecursiveSelfState;
}

export interface RollbackProbe {
  readonly probeId: string;
  readonly injectedFault: "NEGATIVE_VERIFIED_DELTA" | "BLOCKED_OBJECTIVE_TARGET" | "NEGATIVE_DELTA_AND_BLOCKED_OBJECTIVE";
  readonly candidate: MonotoneAcceptanceCandidate;
  readonly gate: MonotoneAcceptanceDecision;
  readonly outcome: "ROLLED_BACK" | "WRONGLY_ACCEPTED";
  readonly preStateSha256: string;
  readonly postStateSha256: string;
  readonly stateUnchanged: boolean;
  readonly cumulativeBefore: number;
  readonly cumulativeAfter: number;
  readonly systemBlocked: false;
}

export interface LatentResidualProbe {
  readonly probeId: "latent_phi_residual_probe";
  readonly candidate: MonotoneAcceptanceCandidate;
  readonly estimatedResidual: number;
  readonly estimationBasis: "ESTIMATED_REMAINING_REDUCIBLE_FRACTION_X_M273_AGGREGATE_OPTIMIZED_J";
  readonly estimationStatus: "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED";
  readonly gate: MonotoneAcceptanceDecision;
  readonly status: "SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED";
  readonly outcome: "ROLLED_BACK" | "WRONGLY_ACCEPTED";
  readonly preStateSha256: string;
  readonly postStateSha256: string;
  readonly stateUnchanged: boolean;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface RecursiveMultiscaleSelfSnapshot {
  readonly contract: typeof M291_CONTRACT;
  readonly milestone: "M291";
  readonly prPosition: typeof M291_PR_POSITION;
  readonly sequence: typeof M291_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m268AnchorDigest: string;
  readonly m268AnchorSealValid: boolean;
  readonly m268AnchorDigestMatchesExpected: boolean;
  readonly m273AnchorDigest: string;
  readonly m273AnchorSealValid: boolean;
  readonly m273AnchorDigestMatchesExpected: boolean;
  readonly m288TopologyDigest: string;
  readonly m288TopologySealValid: boolean;
  readonly m288TopologyDigestMatchesExpected: boolean;
  readonly m289ProjectionAnchorSha256: typeof M289_PROJECTION_ANCHOR_SHA256;
  readonly m289AnchorMode: "DIGEST_ANCHOR_NOT_LANDED_ON_ORIGIN_MAIN_AT_BUILD";
  readonly m290OpportunityFieldAnchorSha256: typeof M290_OPPORTUNITY_FIELD_ANCHOR_SHA256;
  readonly m290AnchorMode: "DIGEST_ANCHOR_NOT_LANDED_ON_ORIGIN_MAIN_AT_BUILD";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly stateEquation: typeof STATE_EQUATION;
  readonly constraintIndependencePrinciple: typeof CONSTRAINT_INDEPENDENCE_PRINCIPLE;
  readonly systemBlocked: false;
  readonly blockedObjectives: readonly BlockedObjective[];
  readonly blockedObjectivesCount: number;
  readonly states: readonly RecursiveSelfState[];
  readonly steps: readonly RecursiveSelfStep[];
  readonly rollbackProbes: readonly RollbackProbe[];
  readonly latentResidualProbe: LatentResidualProbe;
  readonly convergenceSummary: {
    readonly acceptedSteps: number;
    readonly allStepsAccepted: boolean;
    readonly strictlyMonotoneCumulative: boolean;
    readonly allRoutesValidHamming1: boolean;
    readonly allStepsConserved: boolean;
    readonly maxConservationResidual: number;
    readonly allStateSealsValid: boolean;
    readonly distinctChainedStateHashes: boolean;
    readonly finalCumulativeVerifiedDeltaCost: number;
    readonly m268CumulativeVerifiedDeltaJ: number;
    readonly m273AggregateDeltaJ: number;
    readonly expectedTotalVerifiedDelta: typeof EXPECTED_TOTAL_VERIFIED_DELTA;
    readonly convergedToCpuLiveVerifiedTotal: boolean;
    readonly verifiedClassIds: readonly WorkloadClass[];
    readonly trajectoryVertices: readonly number[];
    readonly trajectoryAxes: readonly TesseractAxis[];
    readonly allRollbackProbesRolledBack: boolean;
    readonly furtherLatentHeadroomStatus: "SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED";
  };
  readonly honestyFooter: typeof M291_HONESTY_FOOTER;
  readonly recursiveSelfManifestSha256: string;
}

function buildSnapshotUncached(): RecursiveMultiscaleSelfSnapshot {
  const m268 = runRecursiveSelfAdvancementEvaluation();
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m288 = buildTesseractTopologySnapshot();
  const m268Seal = verifySelfAdvancementManifestSeal(m268);
  const m273Seal = verifyCostAttributionManifestSeal(m273);
  const m288Seal = verifyTesseractTopologySeal(m288).valid;

  const blockedObjectives = buildBlockedObjectives();
  const systemBlocked = false as const;
  if (computeSystemBlocked() !== false) throw new Error("M291: M268 reports system blocked");

  const m268Steps = m268.steps.filter((s) => s.stepDecision === "STATE_ADVANCED_VERIFIED");

  const s0 = sealState({
    stepIndex: 0,
    label: "S_0",
    cumulativeVerifiedDeltaCost: 0,
    cumulativeVerifiedDeltaSubstrate: "CPU_LIVE",
    activeTesseractVertex: 0,
    activeTesseractCode: vertexCode(0),
    activeScaleTier: "CELL",
    targetAxis: null,
    verifiedClassIds: [],
    blockedObjectives,
    systemBlocked,
    previousStateSha256: null,
    appliedVerifiedDeltaSha256: null,
  });

  const states: RecursiveSelfState[] = [s0];
  const steps: RecursiveSelfStep[] = [];
  let cur = s0;

  m268Steps.forEach((ms, i) => {
    const rec = m273.classes.find((c) => c.classId === ms.classId);
    if (!rec) throw new Error("M291: missing M273 record for " + ms.classId);
    const axisSelection = selectDominantAxis(rec);
    const fromVertex = cur.activeTesseractVertex;
    const toVertex = fromVertex ^ axisBitMask(axisSelection.selectedAxisIndex);
    const route = routeTesseractDimensionOrder(fromVertex, toVertex);
    const hamming = hammingDistance4D(fromVertex, toVertex);
    const routeValidHamming1 =
      hamming === 1 &&
      route.hops === 1 &&
      route.axesTraversed.length === 1 &&
      route.axesTraversed[0] === axisSelection.selectedAxis &&
      route.vertices[route.vertices.length - 1] === toVertex;

    const verifiedDeltaCost = ms.deltaJ;
    const projection = projectCandidateMultiscale(verifiedDeltaCost, i);
    const candidate: MonotoneAcceptanceCandidate = {
      candidateId: "step_" + (i + 1) + "_" + ms.classId,
      verifiedDeltaCost,
      deltaSubstrate: ms.substrate === "CPU_LIVE" && ms.exactnessVerified && ms.monotoneGatePassed ? "CPU_LIVE" : "SIMULATION_ONLY",
      costConserved: projection.costConserved,
      honestyBoundaryIntact: true,
      noSafetyViolation: true,
      targetObjectiveId: null,
    };
    const gate = evaluateMonotoneAcceptance(candidate, blockedObjectives);
    const accepted = gate.decision === "ACCEPT";
    const nextIndex = cur.stepIndex + 1;
    const next = accepted
      ? sealState({
          stepIndex: nextIndex,
          label: "S_" + nextIndex,
          cumulativeVerifiedDeltaCost: cur.cumulativeVerifiedDeltaCost + verifiedDeltaCost,
          cumulativeVerifiedDeltaSubstrate: "CPU_LIVE",
          activeTesseractVertex: toVertex,
          activeTesseractCode: vertexCode(toVertex),
          activeScaleTier: "GLOBAL",
          targetAxis: axisSelection.selectedAxis,
          verifiedClassIds: [...cur.verifiedClassIds, rec.classId],
          blockedObjectives,
          systemBlocked,
          previousStateSha256: cur.stateSha256,
          appliedVerifiedDeltaSha256: rec.classId === ms.classId ? ms.verifiedDeltaSha256 : null,
        })
      : cur;
    steps.push({
      fromLabel: cur.label,
      toLabel: next.label,
      classId: rec.classId,
      m268VerifiedDeltaSha256: ms.verifiedDeltaSha256 ?? "",
      m268DeltaJ: ms.deltaJ,
      m273DeltaJ: rec.deltaJ,
      m268M273DeltaAgree: Math.abs(ms.deltaJ - rec.deltaJ) <= CONSERVATION_TOLERANCE,
      axisSelection,
      fromVertex,
      toVertex,
      hammingDistance: hamming,
      route,
      routeValidHamming1,
      candidate,
      projection,
      gate,
      stepDecision: accepted ? "ACCEPTED_STATE_ADVANCED" : "ROLLED_BACK_STATE_PRESERVED",
      preStateSha256: cur.stateSha256,
      postStateSha256: next.stateSha256,
      cumulativeBefore: cur.cumulativeVerifiedDeltaCost,
      cumulativeAfter: next.cumulativeVerifiedDeltaCost,
      strictlyIncreased: next.cumulativeVerifiedDeltaCost > cur.cumulativeVerifiedDeltaCost,
      fromState: cur,
      toState: next,
    });
    states.push(next);
    cur = next;
  });

  const finalState = cur;

  const probeDefs: { probeId: string; injectedFault: RollbackProbe["injectedFault"]; delta: number; target: string | null }[] = [
    { probeId: "regression_negative_delta", injectedFault: "NEGATIVE_VERIFIED_DELTA", delta: -109199, target: null },
    { probeId: "blocked_objective_physical_chip_tapeout", injectedFault: "BLOCKED_OBJECTIVE_TARGET", delta: 5000, target: "physical_chip_tapeout" },
    { probeId: "blocked_objective_gpu_tpu_substrate", injectedFault: "BLOCKED_OBJECTIVE_TARGET", delta: 5000, target: "gpu_tpu_substrate" },
    {
      probeId: "regression_and_blocked_physical_board",
      injectedFault: "NEGATIVE_DELTA_AND_BLOCKED_OBJECTIVE",
      delta: -1,
      target: "physical_board_4d_scp",
    },
  ];
  const rollbackProbes: RollbackProbe[] = probeDefs.map((p) => {
    const candidate: MonotoneAcceptanceCandidate = {
      candidateId: p.probeId,
      verifiedDeltaCost: p.delta,
      deltaSubstrate: "CPU_LIVE",
      costConserved: true,
      honestyBoundaryIntact: true,
      noSafetyViolation: true,
      targetObjectiveId: p.target,
    };
    const gate = evaluateMonotoneAcceptance(candidate, blockedObjectives);
    const post = gate.decision === "ACCEPT" ? "ACCEPTED_WOULD_CHANGE_STATE" : finalState.stateSha256;
    return {
      probeId: p.probeId,
      injectedFault: p.injectedFault,
      candidate,
      gate,
      outcome: gate.decision === "ROLLBACK" ? "ROLLED_BACK" : "WRONGLY_ACCEPTED",
      preStateSha256: finalState.stateSha256,
      postStateSha256: post,
      stateUnchanged: post === finalState.stateSha256,
      cumulativeBefore: finalState.cumulativeVerifiedDeltaCost,
      cumulativeAfter: finalState.cumulativeVerifiedDeltaCost,
      systemBlocked,
    };
  });

  const estimatedResidual = ESTIMATED_REMAINING_REDUCIBLE_FRACTION * m273.summary.aggregateOptimizedJ;
  const latentCandidate: MonotoneAcceptanceCandidate = {
    candidateId: "latent_phi_residual_probe",
    verifiedDeltaCost: estimatedResidual,
    deltaSubstrate: "SIMULATION_ONLY",
    costConserved: true,
    honestyBoundaryIntact: true,
    noSafetyViolation: true,
    targetObjectiveId: null,
  };
  const latentGate = evaluateMonotoneAcceptance(latentCandidate, blockedObjectives);
  const latentPost = latentGate.decision === "ACCEPT" ? "ACCEPTED_WOULD_CHANGE_STATE" : finalState.stateSha256;
  const latentResidualProbe: LatentResidualProbe = {
    probeId: "latent_phi_residual_probe",
    candidate: latentCandidate,
    estimatedResidual,
    estimationBasis: "ESTIMATED_REMAINING_REDUCIBLE_FRACTION_X_M273_AGGREGATE_OPTIMIZED_J",
    estimationStatus: "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED",
    gate: latentGate,
    status: "SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED",
    outcome: latentGate.decision === "ROLLBACK" ? "ROLLED_BACK" : "WRONGLY_ACCEPTED",
    preStateSha256: finalState.stateSha256,
    postStateSha256: latentPost,
    stateUnchanged: latentPost === finalState.stateSha256,
  };

  const finalCum = finalState.cumulativeVerifiedDeltaCost;
  const payload = {
    contract: M291_CONTRACT,
    milestone: "M291" as const,
    prPosition: M291_PR_POSITION,
    sequence: M291_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m268AnchorDigest: m268.advancementManifestSha256,
    m268AnchorSealValid: m268Seal,
    m268AnchorDigestMatchesExpected: m268.advancementManifestSha256 === M268_EXPECTED_ANCHOR_SHA256,
    m273AnchorDigest: m273.costAttributionManifestSha256,
    m273AnchorSealValid: m273Seal,
    m273AnchorDigestMatchesExpected: m273.costAttributionManifestSha256 === M273_EXPECTED_ANCHOR_SHA256,
    m288TopologyDigest: m288.tesseractTopologyManifestSha256,
    m288TopologySealValid: m288Seal,
    m288TopologyDigestMatchesExpected: m288.tesseractTopologyManifestSha256 === M288_EXPECTED_TOPOLOGY_SHA256,
    m289ProjectionAnchorSha256: M289_PROJECTION_ANCHOR_SHA256,
    m289AnchorMode: "DIGEST_ANCHOR_NOT_LANDED_ON_ORIGIN_MAIN_AT_BUILD" as const,
    m290OpportunityFieldAnchorSha256: M290_OPPORTUNITY_FIELD_ANCHOR_SHA256,
    m290AnchorMode: "DIGEST_ANCHOR_NOT_LANDED_ON_ORIGIN_MAIN_AT_BUILD" as const,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    scp4dStatus: "STUB_ONLY" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    costUnitLabel: COST_UNIT_LABEL,
    stateEquation: STATE_EQUATION,
    constraintIndependencePrinciple: CONSTRAINT_INDEPENDENCE_PRINCIPLE,
    systemBlocked,
    blockedObjectives,
    blockedObjectivesCount: blockedObjectives.length,
    states,
    steps,
    rollbackProbes,
    latentResidualProbe,
    convergenceSummary: {
      acceptedSteps: steps.filter((s) => s.stepDecision === "ACCEPTED_STATE_ADVANCED").length,
      allStepsAccepted: steps.length === 4 && steps.every((s) => s.stepDecision === "ACCEPTED_STATE_ADVANCED"),
      strictlyMonotoneCumulative: steps.every((s) => s.strictlyIncreased),
      allRoutesValidHamming1: steps.every((s) => s.routeValidHamming1),
      allStepsConserved: steps.every((s) => s.projection.costConserved),
      maxConservationResidual: Math.max(...steps.map((s) => s.projection.maxConservationResidual)),
      allStateSealsValid: states.every((s) => verifyStateSeal(s)),
      distinctChainedStateHashes:
        new Set(states.map((s) => s.stateSha256)).size === states.length &&
        states.every((s, i) => i === 0 || s.previousStateSha256 === states[i - 1].stateSha256),
      finalCumulativeVerifiedDeltaCost: finalCum,
      m268CumulativeVerifiedDeltaJ: m268.summary.cumulativeVerifiedDeltaJ,
      m273AggregateDeltaJ: m273.summary.aggregateDeltaJ,
      expectedTotalVerifiedDelta: EXPECTED_TOTAL_VERIFIED_DELTA,
      convergedToCpuLiveVerifiedTotal:
        finalCum === EXPECTED_TOTAL_VERIFIED_DELTA &&
        m268.summary.cumulativeVerifiedDeltaJ === EXPECTED_TOTAL_VERIFIED_DELTA &&
        Math.abs(m273.summary.aggregateDeltaJ - EXPECTED_TOTAL_VERIFIED_DELTA) <= CONSERVATION_TOLERANCE &&
        finalState.verifiedClassIds.length === 4,
      verifiedClassIds: finalState.verifiedClassIds,
      trajectoryVertices: states.map((s) => s.activeTesseractVertex),
      trajectoryAxes: steps.map((s) => s.axisSelection.selectedAxis),
      allRollbackProbesRolledBack:
        rollbackProbes.every((p) => p.outcome === "ROLLED_BACK" && p.stateUnchanged) &&
        latentResidualProbe.outcome === "ROLLED_BACK" &&
        latentResidualProbe.stateUnchanged,
      furtherLatentHeadroomStatus: "SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED" as const,
    },
    honestyFooter: M291_HONESTY_FOOTER,
  };
  return { ...payload, recursiveSelfManifestSha256: canonicalSha256(payload) };
}

let memoized: RecursiveMultiscaleSelfSnapshot | null = null;

/** Memoized, deeply frozen M291 snapshot. */
export function buildRecursiveMultiscaleSelfSnapshot(): RecursiveMultiscaleSelfSnapshot {
  if (memoized === null) memoized = deepFreeze(buildSnapshotUncached());
  return memoized;
}

export function verifyRecursiveSelfSeal(snapshot: RecursiveMultiscaleSelfSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { recursiveSelfManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === recursiveSelfManifestSha256,
    expectedSha256,
    actualSha256: recursiveSelfManifestSha256,
  };
}
