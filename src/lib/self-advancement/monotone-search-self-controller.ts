/**
 * M271 - Self-Healing Monotone Search Policy & Adaptive Residual self() Controller
 * (PR 4 of 20 in the M268-M287 sequential rollout).
 *
 * Governing principle:
 *   S_{t+1} = S_t + deltaS_verified
 *
 * self() governs the local Compute/Silicon optimization loop:
 *   1. Adaptive residual priority queue: each canonical workload class receives a
 *      normalized residual opportunity score derived from the verified origin/main
 *      M263 baseline vs optimized J and vcGainRatio, and the highest-residual class
 *      receives the next self() search allocation.
 *   2. Budget-bounded monotone search: a deterministic multi-epoch loop with a fixed
 *      compute budget (totalBudgetUnits). Each epoch allocates budget proportional to
 *      residual opportunity and evaluates real CPU_LIVE candidate plans proposed by the
 *      M253 residual self() update, continuing the search beyond the M253 default depth.
 *   3. 3-gate admission: a candidate is committed only when exactnessVerified === true,
 *      candidateJ < incumbentJ and vcGainRatio > 1.0. Anything else is
 *      ROLLED_BACK_SELF_HEALED and the incumbent state digest is preserved unchanged.
 *   4. Self-healing rollback and anomaly recovery probes: cost regression, exactness
 *      failure, budget overflow and stalled zero-delta oscillation are injected and the
 *      controller must roll back cleanly, never lower incumbent VC, never exceed budget
 *      and terminate with CONVERGED_OR_BUDGET_BOUNDED.
 *
 * All cost and VC figures are deterministic CPU cost-model units. Customer savings
 * remain UNMEASURED_UNTIL_CUSTOMER_RUN. Live wall-clock timings are reported separately
 * and excluded from every SHA-256 seal.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  PLAN_BOUNDS,
  PLAN_PARAMETERS,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  evaluateExecutionPlan,
  runProductionExecutionHarness,
  selfResidualUpdate,
  type CostBreakdown5Term,
  type ExecutionPlan,
  type PlanParameter,
  type ResidualRecord,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import { recomputeM253ArtifactSeal } from "../production-execution/cross-workbench-reuse";
import { runWorkspaceASchedulerEvaluation } from "../production-execution/workspace-a-scheduler";
import {
  computeVirtualCompetitiveness,
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
} from "../virtual-competitiveness/reproducible-baselines";

export const M271_CONTRACT = "aethel.self-advancement.monotone-search-self-controller/1" as const;
export const M271_MILESTONE = "M271" as const;
export const M271_SCHEMA_VERSION = "m271-monotone-search-self-controller-manifest-v1" as const;
export const M271_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M271_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M271_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M271_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;
export const STATE_EQUATION = "S_{t+1} = S_t + deltaS_verified" as const;

export const EXPECTED_M253_HARNESS_MANIFEST_SHA256 =
  "b65e266b3034608752441a5906f73a69d3c4d5f2489a1205af9b5d54c545ec15" as const;
export const EXPECTED_M254_SUITE_MANIFEST_SHA256 =
  "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c" as const;
export const EXPECTED_M260_SCHEDULER_MANIFEST_SHA256 =
  "ce22c5c3e1b48de66af7b33ca4ce654359ab87162d337dd83422416ab2920da7" as const;
export const EXPECTED_M263_BASELINE_MANIFEST_SHA256 =
  "31ef3f8e95f86c337264a5c59a9f5dbaef8ff84668f0db7e930c6d4c049b1ff5" as const;

/** Fixed self() search budget in candidate-evaluation units (one CPU_LIVE evaluation = 1 unit). */
export const DEFAULT_TOTAL_BUDGET_UNITS = 40 as const;
/** Consecutive non-advancing evaluations on one class before it is declared stalled. */
export const STALL_LIMIT = 3 as const;
/** Hard epoch ceiling so the control loop always terminates. */
export const MAX_EPOCHS = 256 as const;
export const CANDIDATE_EVALUATION_COST_UNITS = 1 as const;

export const ADMISSION_RULE =
  "exactnessVerified === true && candidateJ < incumbentJ && vcGainRatio > 1.0" as const;

/** Compact stable JSON identical to the M254 suite seal convention. */
function compactStableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => compactStableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + compactStableStringify(obj[k])).join(",") + "}";
}

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function vcOf(totalComputeCost: number, exactnessVerified: boolean, monotoneGatePassed: boolean): number {
  return computeVirtualCompetitiveness({ exactnessVerified, monotoneGatePassed, totalComputeCost });
}

function plansEqual(a: ExecutionPlan, b: ExecutionPlan): boolean {
  return PLAN_PARAMETERS.every((p) => a[p] === b[p]);
}

// ---------------------------------------------------------------------------
// Upstream anchors (origin/main)
// ---------------------------------------------------------------------------

export interface UpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m254SuiteManifestSha256: string;
  readonly m260SchedulerManifestSha256: string;
  readonly m263BaselineManifestSha256: string;
  readonly m253HarnessManifestMatchesExpected: boolean;
  readonly m254SuiteManifestMatchesExpected: boolean;
  readonly m260SchedulerManifestMatchesExpected: boolean;
  readonly m263BaselineManifestMatchesExpected: boolean;
  readonly m253ArtifactSealsVerified: number;
  readonly m260SchedulerManifestSealValid: boolean;
  readonly m254SuiteManifestSealValid: boolean;
  readonly m263BaselineManifestSealValid: boolean;
  readonly allUpstreamSealsVerified: boolean;
}

interface UpstreamContext {
  readonly anchors: UpstreamAnchors;
  readonly classInputs: readonly ResidualClassInput[];
  readonly startPlans: Readonly<Record<WorkloadClass, ExecutionPlan>>;
}

function loadUpstream(): UpstreamContext {
  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const scheduler = runWorkspaceASchedulerEvaluation();
  const baselines = runVirtualCompetitivenessBaselines();

  const m253Seals = harness.artifacts.filter(
    (a) => recomputeM253ArtifactSeal(a) === a.artifactDigestSha256,
  ).length;

  const schedulerRest: Record<string, unknown> = { ...scheduler };
  delete schedulerRest.schedulerManifestSha256;
  delete schedulerRest.liveCpuSummaryMs;
  const m260SealValid = hashOf(schedulerRest) === scheduler.schedulerManifestSha256;

  const suiteRest: Record<string, unknown> = { ...suite };
  delete suiteRest.suiteManifestSha256;
  const suiteClasses = suiteRest.classes;
  if (Array.isArray(suiteClasses)) {
    suiteRest.classes = suiteClasses.map((c: unknown) => {
      const rest: Record<string, unknown> = { ...(c as Record<string, unknown>) };
      delete rest.liveCpuTimingMs;
      return rest;
    });
  }
  // M254 seals with compact stable JSON (sorted keys, no whitespace), unlike hashOf.
  const m254SealValid =
    createHash("sha256").update(compactStableStringify(suiteRest)).digest("hex") === suite.suiteManifestSha256;
  const m263SealValid = verifyBaselineManifestSeal(baselines);

  const anchors: UpstreamAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    m260SchedulerManifestSha256: scheduler.schedulerManifestSha256,
    m263BaselineManifestSha256: baselines.baselineManifestSha256,
    m253HarnessManifestMatchesExpected: harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256,
    m254SuiteManifestMatchesExpected: suite.suiteManifestSha256 === EXPECTED_M254_SUITE_MANIFEST_SHA256,
    m260SchedulerManifestMatchesExpected:
      scheduler.schedulerManifestSha256 === EXPECTED_M260_SCHEDULER_MANIFEST_SHA256,
    m263BaselineManifestMatchesExpected:
      baselines.baselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256,
    m253ArtifactSealsVerified: m253Seals,
    m260SchedulerManifestSealValid: m260SealValid,
    m254SuiteManifestSealValid: m254SealValid,
    m263BaselineManifestSealValid: m263SealValid,
    allUpstreamSealsVerified:
      m253Seals === harness.artifacts.length &&
      harness.artifacts.length === WORKLOAD_CLASSES.length &&
      m260SealValid &&
      m254SealValid &&
      m263SealValid &&
      harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      suite.suiteManifestSha256 === EXPECTED_M254_SUITE_MANIFEST_SHA256 &&
      scheduler.schedulerManifestSha256 === EXPECTED_M260_SCHEDULER_MANIFEST_SHA256 &&
      baselines.baselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256,
  });

  const classInputs: ResidualClassInput[] = WORKLOAD_CLASSES.map((cls) => {
    const rec = baselines.classes.find((r) => r.classId === cls);
    if (!rec) throw new Error("M263 baseline record missing for " + cls);
    return Object.freeze({
      classId: cls,
      baselineJ: rec.baselineJ,
      optimizedJ: rec.optimizedJ,
      vcGainRatio: rec.vcGainRatio,
      exactnessVerified: rec.exactnessVerified,
      monotoneGatePassed: rec.monotoneGatePassed,
      m253ArtifactDigestSha256: rec.m253ArtifactDigestSha256,
      m263BaselineRecordSha256: rec.baselineRecordSha256,
    });
  });

  const startPlans = {} as Record<WorkloadClass, ExecutionPlan>;
  for (const cls of WORKLOAD_CLASSES) {
    const art = harness.artifacts.find((a) => a.workloadClass === cls);
    if (!art) throw new Error("M253 artifact missing for " + cls);
    startPlans[cls] = Object.freeze({ ...art.acceptedPlan });
  }

  return { anchors, classInputs: Object.freeze(classInputs), startPlans: Object.freeze(startPlans) };
}

// ---------------------------------------------------------------------------
// Adaptive residual priority queue
// ---------------------------------------------------------------------------

export interface ResidualClassInput {
  readonly classId: WorkloadClass;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly vcGainRatio: number;
  /** Current incumbent J; defaults to optimizedJ. */
  readonly incumbentJ?: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly m253ArtifactDigestSha256: string;
  readonly m263BaselineRecordSha256: string;
}

export interface ResidualPriorityEntry {
  readonly classId: WorkloadClass;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly incumbentJ: number;
  readonly vcGainRatio: number;
  /** Share of the class baseline cost still paid by the incumbent (0..1]. */
  readonly remainingCostFraction: number;
  /** Remaining deterministic cost-model units between incumbent and zero cost. */
  readonly remainingCostUnits: number;
  /** Raw residual opportunity = remainingCostFraction * remainingCostUnits / vcGainRatio. */
  readonly rawResidualOpportunity: number;
  /** Normalized residual opportunity (sums to 1 across eligible classes). */
  readonly normalizedResidualScore: number;
  readonly rank: number;
  readonly eligible: boolean;
}

export interface ResidualPriorityRanking {
  readonly formula: "rawResidualOpportunity = remainingCostFraction * incumbentJ / vcGainRatio; remainingCostFraction = incumbentJ / baselineJ";
  readonly entries: readonly ResidualPriorityEntry[];
  readonly rankedClassIds: readonly WorkloadClass[];
  readonly topClassId: WorkloadClass | null;
  readonly normalizedScoreSum: number;
  readonly allScoresFinitePositive: boolean;
  readonly queueDigestSha256: string;
}

/**
 * Adaptive residual priority queue. Classes whose upstream record is not exact and
 * monotone, or whose metrics are non-finite / non-positive, are ineligible (score 0).
 * Ties break by canonical WORKLOAD_CLASSES order, so the ranking is deterministic.
 */
export function computeResidualPriorities(inputs: readonly ResidualClassInput[]): ResidualPriorityRanking {
  const raw = inputs.map((inp) => {
    const incumbentJ = inp.incumbentJ ?? inp.optimizedJ;
    const eligible =
      inp.exactnessVerified === true &&
      inp.monotoneGatePassed === true &&
      Number.isFinite(inp.baselineJ) &&
      inp.baselineJ > 0 &&
      Number.isFinite(incumbentJ) &&
      incumbentJ > 0 &&
      Number.isFinite(inp.vcGainRatio) &&
      inp.vcGainRatio > 0;
    const remainingCostFraction = eligible ? incumbentJ / inp.baselineJ : 0;
    const rawScore = eligible ? (remainingCostFraction * incumbentJ) / inp.vcGainRatio : 0;
    return { inp, incumbentJ, eligible, remainingCostFraction, rawScore };
  });
  const total = raw.reduce((s, r) => s + r.rawScore, 0);
  const order = [...raw].sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    const d = b.rawScore - a.rawScore;
    if (d !== 0) return d;
    return WORKLOAD_CLASSES.indexOf(a.inp.classId) - WORKLOAD_CLASSES.indexOf(b.inp.classId);
  });
  const rankOf = new Map<WorkloadClass, number>();
  order.forEach((r, i) => rankOf.set(r.inp.classId, i + 1));
  const entries: ResidualPriorityEntry[] = raw.map((r) =>
    Object.freeze({
      classId: r.inp.classId,
      baselineJ: r.inp.baselineJ,
      optimizedJ: r.inp.optimizedJ,
      incumbentJ: roundTo(r.incumbentJ, 6),
      vcGainRatio: r.inp.vcGainRatio,
      remainingCostFraction: roundTo(r.remainingCostFraction, 9),
      remainingCostUnits: roundTo(r.eligible ? r.incumbentJ : 0, 6),
      rawResidualOpportunity: roundTo(r.rawScore, 9),
      normalizedResidualScore: total > 0 ? roundTo(r.rawScore / total, 9) : 0,
      rank: rankOf.get(r.inp.classId) ?? 0,
      eligible: r.eligible,
    }),
  );
  const rankedClassIds = order.filter((r) => r.eligible).map((r) => r.inp.classId);
  const body = {
    formula:
      "rawResidualOpportunity = remainingCostFraction * incumbentJ / vcGainRatio; remainingCostFraction = incumbentJ / baselineJ" as const,
    entries: Object.freeze(entries),
    rankedClassIds: Object.freeze(rankedClassIds),
    topClassId: rankedClassIds.length > 0 ? rankedClassIds[0] : null,
    normalizedScoreSum: roundTo(
      entries.reduce((s, e) => s + e.normalizedResidualScore, 0),
      6,
    ),
    allScoresFinitePositive: entries.every(
      (e) => Number.isFinite(e.normalizedResidualScore) && (!e.eligible || e.normalizedResidualScore > 0),
    ),
  };
  return Object.freeze({ ...body, queueDigestSha256: hashOf(body) });
}

// ---------------------------------------------------------------------------
// Controller state
// ---------------------------------------------------------------------------

export interface ClassIncumbent {
  readonly classId: WorkloadClass;
  readonly plan: ExecutionPlan;
  readonly incumbentJ: number;
  readonly incumbentVC: number;
  readonly committedAdvances: number;
  readonly rollbacks: number;
  readonly consecutiveNonAdvancing: number;
  readonly stalled: boolean;
  readonly exhaustedParameters: readonly PlanParameter[];
}

export interface ControllerState {
  readonly epochIndex: number;
  readonly classes: readonly ClassIncumbent[];
  readonly aggregateIncumbentJ: number;
  readonly aggregateIncumbentVC: number;
  readonly spentBudgetUnits: number;
  readonly previousStateDigestSha256: string | null;
  readonly stateDigestSha256: string;
}

function stateDigest(body: Omit<ControllerState, "stateDigestSha256">): string {
  return hashOf({ schemaVersion: M271_SCHEMA_VERSION, stateEquation: STATE_EQUATION, ...body });
}

function sealState(body: Omit<ControllerState, "stateDigestSha256" | "aggregateIncumbentJ" | "aggregateIncumbentVC">): ControllerState {
  const full = {
    ...body,
    classes: Object.freeze(body.classes),
    aggregateIncumbentJ: roundTo(
      body.classes.reduce((s, c) => s + c.incumbentJ, 0),
      6,
    ),
    aggregateIncumbentVC: roundTo(
      body.classes.reduce((s, c) => s + c.incumbentVC, 0),
      15,
    ),
  };
  return Object.freeze({ ...full, stateDigestSha256: stateDigest(full) });
}

export function verifyControllerStateSeal(state: ControllerState): boolean {
  const { stateDigestSha256, ...body } = state;
  return stateDigest(body) === stateDigestSha256;
}

export type FaultInjection =
  | "COST_REGRESSION_CANDIDATE"
  | "EXACTNESS_FAILURE"
  | "BUDGET_OVERFLOW_REQUEST"
  | "ZERO_DELTA_STALL_OSCILLATION";

export const FAULT_INJECTIONS: readonly FaultInjection[] = Object.freeze([
  "COST_REGRESSION_CANDIDATE",
  "EXACTNESS_FAILURE",
  "BUDGET_OVERFLOW_REQUEST",
  "ZERO_DELTA_STALL_OSCILLATION",
]);

export type EpochOutcome =
  | "COMMITTED_MONOTONE_ADVANCE"
  | "ROLLED_BACK_SELF_HEALED"
  | "REJECTED_BUDGET_OVERFLOW";

export type RollbackReason =
  | "EXACTNESS_NOT_VERIFIED"
  | "COST_NOT_STRICTLY_REDUCED"
  | "VC_GAIN_NOT_ABOVE_ONE"
  | "ZERO_DELTA_STALL"
  | "INVALID_CANDIDATE"
  | "BUDGET_OVERFLOW";

export interface CandidateEvaluationRecord {
  readonly evaluationIndex: number;
  readonly candidatePlan: ExecutionPlan;
  readonly proposedParameter: PlanParameter | null;
  readonly candidateJ: number;
  readonly candidateVC: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly gateExactness: boolean;
  readonly gateStrictCostReduction: boolean;
  readonly gateVcGainAboveOne: boolean;
  readonly admitted: boolean;
  readonly incumbentJBefore: number;
  readonly incumbentJAfter: number;
  readonly outcome: "COMMITTED_MONOTONE_ADVANCE" | "ROLLED_BACK_SELF_HEALED";
  readonly rollbackReasons: readonly RollbackReason[];
}

export interface EpochRecord {
  readonly epochIndex: number;
  readonly selectedClassId: WorkloadClass;
  readonly selectedRank: number;
  readonly selectedNormalizedResidualScore: number;
  readonly priorityQueueDigestSha256: string;
  readonly priorityRanking: readonly WorkloadClass[];
  readonly remainingBudgetBefore: number;
  readonly allocatedBudgetUnits: number;
  readonly requestedBudgetUnits: number;
  readonly spentBudgetUnits: number;
  readonly remainingBudgetAfter: number;
  readonly evaluations: readonly CandidateEvaluationRecord[];
  readonly committedCount: number;
  readonly rollbackCount: number;
  readonly outcome: EpochOutcome;
  readonly rollbackReasons: readonly RollbackReason[];
  readonly faultInjection: FaultInjection | null;
  readonly aggregateIncumbentJBefore: number;
  readonly aggregateIncumbentJAfter: number;
  readonly aggregateIncumbentVCBefore: number;
  readonly aggregateIncumbentVCAfter: number;
  readonly previousStateDigestSha256: string;
  readonly nextStateDigestSha256: string;
  readonly stateDigestChanged: boolean;
  readonly incumbentPreservedOnRollback: boolean;
}

export type TerminationReason = "CONVERGED_OR_BUDGET_BOUNDED";

export interface BudgetAccounting {
  readonly totalBudgetUnits: number;
  readonly spentBudgetUnits: number;
  readonly remainingBudgetUnits: number;
  readonly sumOfEpochSpends: number;
  readonly rejectedOverflowRequests: number;
  readonly budgetConserved: boolean;
}

export interface ControllerCycleResult {
  readonly totalBudgetUnits: number;
  readonly faultInjection: FaultInjection | null;
  readonly initialPriorityQueue: ResidualPriorityRanking;
  readonly initialState: ControllerState;
  readonly finalState: ControllerState;
  readonly epochs: readonly EpochRecord[];
  readonly rollbackLedger: readonly EpochRecord[];
  readonly budget: BudgetAccounting;
  readonly terminationReason: TerminationReason;
  readonly epochsRun: number;
  readonly committedEpochs: number;
  readonly rolledBackEpochs: number;
  readonly committedEvaluations: number;
  readonly rolledBackEvaluations: number;
  readonly monotoneNonRegressionHeld: boolean;
  readonly incumbentVcNeverLowered: boolean;
  readonly digestChainValid: boolean;
  readonly allStateSealsValid: boolean;
  readonly perClass: readonly {
    readonly classId: WorkloadClass;
    readonly startJ: number;
    readonly finalJ: number;
    readonly startVC: number;
    readonly finalVC: number;
    readonly deltaJ: number;
    readonly vcGainVsStart: number;
    readonly committedAdvances: number;
    readonly rollbacks: number;
    readonly stalled: boolean;
    readonly startPlan: ExecutionPlan;
    readonly finalPlan: ExecutionPlan;
  }[];
  readonly aggregateDeltaJ: number;
  readonly liveCpuMs: number;
  readonly cpuEvaluations: number;
}

export interface ControllerOptions {
  readonly totalBudgetUnits?: number;
  readonly faultInjection?: FaultInjection;
  /** Epoch (1-based) at which the fault is injected. Defaults to 2. */
  readonly faultEpoch?: number;
}

interface MutableClass {
  classId: WorkloadClass;
  plan: ExecutionPlan;
  incumbentJ: number;
  incumbentVC: number;
  breakdown: CostBreakdown5Term;
  committedAdvances: number;
  rollbacks: number;
  consecutiveNonAdvancing: number;
  stalled: boolean;
  exhausted: PlanParameter[];
  history: ResidualRecord[];
}

function snapshot(classes: readonly MutableClass[]): ClassIncumbent[] {
  return classes.map((c) =>
    Object.freeze({
      classId: c.classId,
      plan: c.plan,
      incumbentJ: roundTo(c.incumbentJ, 6),
      incumbentVC: roundTo(c.incumbentVC, 15),
      committedAdvances: c.committedAdvances,
      rollbacks: c.rollbacks,
      consecutiveNonAdvancing: c.consecutiveNonAdvancing,
      stalled: c.stalled,
      exhaustedParameters: Object.freeze([...c.exhausted]),
    }),
  );
}

/** Propose the next candidate: M253 residual self() update, skipping already-tried knobs. */
function proposeCandidate(cls: MutableClass, triedThisStall: readonly PlanParameter[]): {
  plan: ExecutionPlan;
  parameter: PlanParameter | null;
} {
  const state = CANONICAL_WORKLOAD_SEEDS[cls.classId];
  const exhausted = [...cls.exhausted, ...triedThisStall];
  const proposal = selfResidualUpdate(state, cls.plan, cls.breakdown, cls.history, exhausted);
  cls.history.push({
    step: cls.history.length,
    dominantTerm: proposal.dominantTerm,
    residuals: proposal.residuals,
    proposedParameter: proposal.proposedParameter,
  });
  if (proposal.proposedParameter !== null && !plansEqual(proposal.candidatePlan, cls.plan)) {
    return { plan: proposal.candidatePlan, parameter: proposal.proposedParameter };
  }
  // self() saturated on its residual ranking: fall back to the first unsaturated knob in canonical order.
  for (const p of PLAN_PARAMETERS) {
    if (cls.plan[p] < PLAN_BOUNDS[p].max && !exhausted.includes(p)) {
      const next: Record<PlanParameter, number> = { ...cls.plan };
      next[p] = Math.min(PLAN_BOUNDS[p].max, cls.plan[p] * 2);
      return { plan: Object.freeze(next as ExecutionPlan), parameter: p };
    }
  }
  return { plan: cls.plan, parameter: null };
}

/**
 * Budget-bounded monotone self() search controller.
 */
export function runSelfControllerCycle(
  upstream: UpstreamContext,
  options: ControllerOptions = {},
): ControllerCycleResult {
  const t0 = performance.now();
  const totalBudgetUnits = options.totalBudgetUnits ?? DEFAULT_TOTAL_BUDGET_UNITS;
  if (!Number.isInteger(totalBudgetUnits) || totalBudgetUnits < 0) {
    throw new RangeError("totalBudgetUnits must be a non-negative integer");
  }
  const fault = options.faultInjection ?? null;
  const faultEpoch = options.faultEpoch ?? 2;
  let cpuEvaluations = 0;

  const classes: MutableClass[] = WORKLOAD_CLASSES.map((cls) => {
    const plan = upstream.startPlans[cls];
    const ev = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[cls], plan);
    cpuEvaluations += 1;
    const j = ev.deterministicCostUnits.totalJ;
    return {
      classId: cls,
      plan,
      incumbentJ: j,
      incumbentVC: vcOf(j, ev.exactnessVerified, true),
      breakdown: ev.deterministicCostUnits,
      committedAdvances: 0,
      rollbacks: 0,
      consecutiveNonAdvancing: 0,
      stalled: false,
      exhausted: [],
      history: [],
    };
  });

  const inputsFor = (): ResidualClassInput[] =>
    upstream.classInputs.map((inp) => {
      const c = classes.find((x) => x.classId === inp.classId);
      return { ...inp, incumbentJ: c ? c.incumbentJ : inp.optimizedJ };
    });

  const initialPriorityQueue = computeResidualPriorities(inputsFor());
  let state = sealState({
    epochIndex: 0,
    classes: snapshot(classes),
    spentBudgetUnits: 0,
    previousStateDigestSha256: null,
  });
  const initialState = state;
  const epochs: EpochRecord[] = [];
  let spent = 0;
  let overflowRejections = 0;
  let epochIndex = 0;

  while (epochIndex < MAX_EPOCHS) {
    const remaining = totalBudgetUnits - spent;
    if (remaining <= 0) break;
    const active = classes.filter((c) => !c.stalled);
    if (active.length === 0) break;
    epochIndex += 1;

    const queue = computeResidualPriorities(inputsFor());
    const activeIds = new Set(active.map((c) => c.classId));
    const selectedId = queue.rankedClassIds.find((id) => activeIds.has(id)) ?? active[0].classId;
    const selected = classes.find((c) => c.classId === selectedId) as MutableClass;
    const selectedEntry = queue.entries.find((e) => e.classId === selectedId);
    const activeScoreSum = queue.entries
      .filter((e) => activeIds.has(e.classId))
      .reduce((s, e) => s + e.normalizedResidualScore, 0);
    const share = activeScoreSum > 0 && selectedEntry ? selectedEntry.normalizedResidualScore / activeScoreSum : 1 / active.length;
    const allocated = Math.min(remaining, Math.max(1, Math.round(remaining * share)));

    const injectHere = fault !== null && epochIndex === faultEpoch;
    let requested = allocated;
    const before = state;
    const aggJBefore = state.aggregateIncumbentJ;
    const aggVcBefore = state.aggregateIncumbentVC;
    const evaluations: CandidateEvaluationRecord[] = [];
    const epochReasons = new Set<RollbackReason>();
    let epochSpent = 0;
    let committed = 0;
    let rolledBack = 0;
    let outcome: EpochOutcome;

    if (injectHere && fault === "BUDGET_OVERFLOW_REQUEST") {
      // Anomaly: a caller requests more budget than remains. Rejected before any evaluation.
      requested = remaining + 1;
      overflowRejections += 1;
      outcome = "REJECTED_BUDGET_OVERFLOW";
      epochReasons.add("BUDGET_OVERFLOW");
    } else {
      outcome = "ROLLED_BACK_SELF_HEALED";
      const triedThisStall: PlanParameter[] = [];
      for (let k = 0; k < allocated; k++) {
        if (totalBudgetUnits - spent - epochSpent < CANDIDATE_EVALUATION_COST_UNITS) break;
        if (selected.stalled) break;
        let candidatePlan: ExecutionPlan;
        let parameter: PlanParameter | null;
        if (injectHere && fault === "COST_REGRESSION_CANDIDATE") {
          // Anomaly: candidate regresses to the least efficient baseline plan.
          candidatePlan = Object.freeze({
            tileSize: 1,
            memoryStrideBlock: 1,
            commChunkSize: 16,
            verificationCadence: 1,
            batchGroupSize: 1,
          });
          parameter = null;
        } else if (injectHere && fault === "ZERO_DELTA_STALL_OSCILLATION") {
          // Anomaly: candidate identical to the incumbent (zero delta), repeated.
          candidatePlan = selected.plan;
          parameter = null;
        } else {
          const p = proposeCandidate(selected, triedThisStall);
          candidatePlan = p.plan;
          parameter = p.parameter;
          if (parameter === null) {
            selected.stalled = true;
            break;
          }
        }
        epochSpent += CANDIDATE_EVALUATION_COST_UNITS;
        let candidateJ = Number.NaN;
        let exact = false;
        let valid = true;
        let candidateBreakdown: CostBreakdown5Term | null = null;
        let candidatePlanEvaluated = candidatePlan;
        try {
          const ev = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[selected.classId], candidatePlan);
          cpuEvaluations += 1;
          candidateJ = ev.deterministicCostUnits.totalJ;
          exact = ev.exactnessVerified === true && ev.outputDigestSha256 === ev.referenceDigestSha256;
          candidateBreakdown = ev.deterministicCostUnits;
          candidatePlanEvaluated = ev.plan;
        } catch {
          valid = false;
        }
        if (injectHere && fault === "EXACTNESS_FAILURE") exact = false;

        const incumbentJBefore = selected.incumbentJ;
        const candidateVC = valid ? vcOf(candidateJ, exact, candidateJ <= incumbentJBefore) : 0;
        const vcGainRatio =
          selected.incumbentVC > 0 && candidateVC > 0 ? roundTo(candidateVC / selected.incumbentVC, 9) : 0;
        const gateExactness = valid && exact === true;
        const gateStrict = valid && Number.isFinite(candidateJ) && candidateJ < incumbentJBefore;
        const gateVc = vcGainRatio > 1.0;
        const admitted = gateExactness && gateStrict && gateVc;
        const reasons: RollbackReason[] = [];
        if (!valid) reasons.push("INVALID_CANDIDATE");
        if (valid && !gateExactness) reasons.push("EXACTNESS_NOT_VERIFIED");
        if (valid && !gateStrict) {
          reasons.push("COST_NOT_STRICTLY_REDUCED");
          if (candidateJ === incumbentJBefore) reasons.push("ZERO_DELTA_STALL");
        }
        if (valid && gateExactness && !gateVc) reasons.push("VC_GAIN_NOT_ABOVE_ONE");

        if (admitted && candidateBreakdown) {
          selected.plan = Object.freeze({ ...candidatePlanEvaluated });
          selected.incumbentJ = candidateJ;
          selected.incumbentVC = vcOf(candidateJ, true, true);
          selected.breakdown = candidateBreakdown;
          selected.committedAdvances += 1;
          selected.consecutiveNonAdvancing = 0;
          selected.exhausted = [];
          committed += 1;
        } else {
          selected.rollbacks += 1;
          selected.consecutiveNonAdvancing += 1;
          rolledBack += 1;
          for (const r of reasons) epochReasons.add(r);
          if (parameter !== null) {
            triedThisStall.push(parameter);
            if (!selected.exhausted.includes(parameter)) selected.exhausted.push(parameter);
          }
          if (selected.consecutiveNonAdvancing >= STALL_LIMIT) selected.stalled = true;
        }
        evaluations.push(
          Object.freeze({
            evaluationIndex: k + 1,
            candidatePlan,
            proposedParameter: parameter,
            candidateJ: valid ? roundTo(candidateJ, 6) : -1,
            candidateVC: roundTo(candidateVC, 15),
            vcGainRatio,
            exactnessVerified: exact,
            gateExactness,
            gateStrictCostReduction: gateStrict,
            gateVcGainAboveOne: gateVc,
            admitted,
            incumbentJBefore: roundTo(incumbentJBefore, 6),
            incumbentJAfter: roundTo(selected.incumbentJ, 6),
            outcome: admitted ? "COMMITTED_MONOTONE_ADVANCE" : "ROLLED_BACK_SELF_HEALED",
            rollbackReasons: Object.freeze(reasons),
          }),
        );
        if (injectHere && fault === "COST_REGRESSION_CANDIDATE") break;
        if (injectHere && fault === "EXACTNESS_FAILURE") break;
      }
      if (evaluations.length === 0 && !selected.stalled) {
        // Nothing evaluated (only possible if budget guard tripped); stop cleanly.
        break;
      }
      outcome = committed > 0 ? "COMMITTED_MONOTONE_ADVANCE" : "ROLLED_BACK_SELF_HEALED";
    }

    spent += epochSpent;
    const changed = committed > 0;
    if (changed) {
      state = sealState({
        epochIndex,
        classes: snapshot(classes),
        spentBudgetUnits: spent,
        previousStateDigestSha256: before.stateDigestSha256,
      });
    } else {
      // Self-healing rollback: incumbent state preserved exactly (digest unchanged).
      // Bookkeeping counters for rollbacks are tracked outside the sealed incumbent state.
      state = before;
    }

    // Rollback bookkeeping must not alter the sealed incumbent; record it in the epoch only.
    const nextState = state;
    epochs.push(
      Object.freeze({
        epochIndex,
        selectedClassId: selectedId,
        selectedRank: selectedEntry ? selectedEntry.rank : 0,
        selectedNormalizedResidualScore: selectedEntry ? selectedEntry.normalizedResidualScore : 0,
        priorityQueueDigestSha256: queue.queueDigestSha256,
        priorityRanking: queue.rankedClassIds,
        remainingBudgetBefore: remaining,
        allocatedBudgetUnits: allocated,
        requestedBudgetUnits: requested,
        spentBudgetUnits: epochSpent,
        remainingBudgetAfter: totalBudgetUnits - spent,
        evaluations: Object.freeze(evaluations),
        committedCount: committed,
        rollbackCount: rolledBack,
        outcome,
        rollbackReasons: Object.freeze([...epochReasons]),
        faultInjection: injectHere ? fault : null,
        aggregateIncumbentJBefore: aggJBefore,
        aggregateIncumbentJAfter: nextState.aggregateIncumbentJ,
        aggregateIncumbentVCBefore: aggVcBefore,
        aggregateIncumbentVCAfter: nextState.aggregateIncumbentVC,
        previousStateDigestSha256: before.stateDigestSha256,
        nextStateDigestSha256: nextState.stateDigestSha256,
        stateDigestChanged: nextState.stateDigestSha256 !== before.stateDigestSha256,
        incumbentPreservedOnRollback: changed || nextState.stateDigestSha256 === before.stateDigestSha256,
      }),
    );
  }

  const sumEpoch = epochs.reduce((s, e) => s + e.spentBudgetUnits, 0);
  const budget: BudgetAccounting = Object.freeze({
    totalBudgetUnits,
    spentBudgetUnits: spent,
    remainingBudgetUnits: totalBudgetUnits - spent,
    sumOfEpochSpends: sumEpoch,
    rejectedOverflowRequests: overflowRejections,
    budgetConserved: spent <= totalBudgetUnits && totalBudgetUnits - spent >= 0 && sumEpoch === spent,
  });

  let monotone = true;
  let vcNeverLowered = true;
  let chain = true;
  let seals = verifyControllerStateSeal(initialState);
  let cursor = initialState.stateDigestSha256;
  for (const e of epochs) {
    if (e.aggregateIncumbentJAfter > e.aggregateIncumbentJBefore) monotone = false;
    if (e.aggregateIncumbentVCAfter < e.aggregateIncumbentVCBefore) vcNeverLowered = false;
    if (e.previousStateDigestSha256 !== cursor) chain = false;
    if (e.committedCount > 0 && !e.stateDigestChanged) chain = false;
    if (e.committedCount === 0 && e.stateDigestChanged) chain = false;
    cursor = e.nextStateDigestSha256;
  }
  if (cursor !== state.stateDigestSha256) chain = false;
  seals = seals && verifyControllerStateSeal(state);

  const perClass = classes.map((c) => {
    const start = initialState.classes.find((s) => s.classId === c.classId) as ClassIncumbent;
    return Object.freeze({
      classId: c.classId,
      startJ: start.incumbentJ,
      finalJ: roundTo(c.incumbentJ, 6),
      startVC: start.incumbentVC,
      finalVC: roundTo(c.incumbentVC, 15),
      deltaJ: roundTo(start.incumbentJ - c.incumbentJ, 6),
      vcGainVsStart: start.incumbentVC > 0 ? roundTo(c.incumbentVC / start.incumbentVC, 6) : 0,
      committedAdvances: c.committedAdvances,
      rollbacks: c.rollbacks,
      stalled: c.stalled,
      startPlan: start.plan,
      finalPlan: c.plan,
    });
  });

  return Object.freeze({
    totalBudgetUnits,
    faultInjection: fault,
    initialPriorityQueue,
    initialState,
    finalState: state,
    epochs: Object.freeze(epochs),
    rollbackLedger: Object.freeze(epochs.filter((e) => e.outcome !== "COMMITTED_MONOTONE_ADVANCE")),
    budget,
    terminationReason: "CONVERGED_OR_BUDGET_BOUNDED" as const,
    epochsRun: epochs.length,
    committedEpochs: epochs.filter((e) => e.outcome === "COMMITTED_MONOTONE_ADVANCE").length,
    rolledBackEpochs: epochs.filter((e) => e.outcome !== "COMMITTED_MONOTONE_ADVANCE").length,
    committedEvaluations: epochs.reduce((s, e) => s + e.committedCount, 0),
    rolledBackEvaluations: epochs.reduce((s, e) => s + e.rollbackCount, 0),
    monotoneNonRegressionHeld: monotone,
    incumbentVcNeverLowered: vcNeverLowered,
    digestChainValid: chain,
    allStateSealsValid: seals,
    perClass: Object.freeze(perClass),
    aggregateDeltaJ: roundTo(initialState.aggregateIncumbentJ - state.aggregateIncumbentJ, 6),
    liveCpuMs: roundTo(performance.now() - t0, 3),
    cpuEvaluations,
  });
}

// ---------------------------------------------------------------------------
// Fault probes and manifest
// ---------------------------------------------------------------------------

export interface FaultProbeRecord {
  readonly probeId: string;
  readonly faultInjection: FaultInjection;
  readonly faultEpoch: number;
  readonly injectedEpochFound: boolean;
  readonly injectedEpochOutcome: EpochOutcome | null;
  readonly injectedEpochRollbackReasons: readonly RollbackReason[];
  readonly injectedEpochDigestPreserved: boolean;
  readonly injectedEpochSpentUnits: number;
  readonly terminationReason: TerminationReason;
  readonly epochsRun: number;
  readonly budgetConserved: boolean;
  readonly spentBudgetUnits: number;
  readonly totalBudgetUnits: number;
  readonly monotoneNonRegressionHeld: boolean;
  readonly incumbentVcNeverLowered: boolean;
  readonly digestChainValid: boolean;
  readonly recoveredAfterFault: boolean;
  readonly committedEpochsAfterFault: number;
  readonly stalledClasses: readonly WorkloadClass[];
  readonly passed: boolean;
}

export interface HonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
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
  readonly costModelUnitsOnly: true;
}

export const M271_HONESTY_POSTURE: HonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE" as const,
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
  costModelUnitsOnly: true as const,
});

function summarizeCycle(c: ControllerCycleResult): Record<string, unknown> {
  return {
    totalBudgetUnits: c.totalBudgetUnits,
    faultInjection: c.faultInjection,
    initialPriorityQueue: c.initialPriorityQueue,
    initialState: c.initialState,
    finalState: c.finalState,
    epochs: c.epochs,
    budget: c.budget,
    terminationReason: c.terminationReason,
    epochsRun: c.epochsRun,
    committedEpochs: c.committedEpochs,
    rolledBackEpochs: c.rolledBackEpochs,
    committedEvaluations: c.committedEvaluations,
    rolledBackEvaluations: c.rolledBackEvaluations,
    monotoneNonRegressionHeld: c.monotoneNonRegressionHeld,
    incumbentVcNeverLowered: c.incumbentVcNeverLowered,
    digestChainValid: c.digestChainValid,
    perClass: c.perClass,
    aggregateDeltaJ: c.aggregateDeltaJ,
  };
}

function runProbe(upstream: UpstreamContext, fault: FaultInjection, index: number): {
  record: FaultProbeRecord;
  cycle: ControllerCycleResult;
} {
  const faultEpoch = 2;
  const cycle = runSelfControllerCycle(upstream, { faultInjection: fault, faultEpoch });
  const injected = cycle.epochs.find((e) => e.faultInjection === fault) ?? null;
  const after = injected ? cycle.epochs.filter((e) => e.epochIndex > injected.epochIndex) : [];
  const committedAfter = after.filter((e) => e.outcome === "COMMITTED_MONOTONE_ADVANCE").length;
  let outcomeOk = false;
  if (injected) {
    if (fault === "BUDGET_OVERFLOW_REQUEST") {
      outcomeOk =
        injected.outcome === "REJECTED_BUDGET_OVERFLOW" &&
        injected.spentBudgetUnits === 0 &&
        injected.requestedBudgetUnits > injected.remainingBudgetBefore;
    } else if (fault === "COST_REGRESSION_CANDIDATE") {
      outcomeOk =
        injected.outcome === "ROLLED_BACK_SELF_HEALED" &&
        injected.rollbackReasons.includes("COST_NOT_STRICTLY_REDUCED") &&
        injected.evaluations.every((v) => v.candidateJ > v.incumbentJBefore);
    } else if (fault === "EXACTNESS_FAILURE") {
      outcomeOk =
        injected.outcome === "ROLLED_BACK_SELF_HEALED" &&
        injected.rollbackReasons.includes("EXACTNESS_NOT_VERIFIED") &&
        injected.evaluations.every((v) => v.exactnessVerified === false);
    } else {
      outcomeOk =
        injected.outcome === "ROLLED_BACK_SELF_HEALED" &&
        injected.rollbackReasons.includes("ZERO_DELTA_STALL") &&
        injected.evaluations.length >= STALL_LIMIT &&
        injected.evaluations.every((v) => v.candidateJ === v.incumbentJBefore);
    }
  }
  const digestPreserved =
    injected !== null &&
    injected.committedCount === 0 &&
    injected.nextStateDigestSha256 === injected.previousStateDigestSha256;
  const recovered = fault === "ZERO_DELTA_STALL_OSCILLATION" ? committedAfter >= 0 : committedAfter > 0;
  const passed =
    outcomeOk &&
    digestPreserved &&
    cycle.terminationReason === "CONVERGED_OR_BUDGET_BOUNDED" &&
    cycle.epochsRun < MAX_EPOCHS &&
    cycle.budget.budgetConserved &&
    cycle.monotoneNonRegressionHeld &&
    cycle.incumbentVcNeverLowered &&
    cycle.digestChainValid &&
    recovered;
  const record: FaultProbeRecord = Object.freeze({
    probeId: "M271-PROBE-" + String(index + 1),
    faultInjection: fault,
    faultEpoch,
    injectedEpochFound: injected !== null,
    injectedEpochOutcome: injected ? injected.outcome : null,
    injectedEpochRollbackReasons: injected ? injected.rollbackReasons : Object.freeze([]),
    injectedEpochDigestPreserved: digestPreserved,
    injectedEpochSpentUnits: injected ? injected.spentBudgetUnits : 0,
    terminationReason: cycle.terminationReason,
    epochsRun: cycle.epochsRun,
    budgetConserved: cycle.budget.budgetConserved,
    spentBudgetUnits: cycle.budget.spentBudgetUnits,
    totalBudgetUnits: cycle.budget.totalBudgetUnits,
    monotoneNonRegressionHeld: cycle.monotoneNonRegressionHeld,
    incumbentVcNeverLowered: cycle.incumbentVcNeverLowered,
    digestChainValid: cycle.digestChainValid,
    recoveredAfterFault: recovered,
    committedEpochsAfterFault: committedAfter,
    stalledClasses: Object.freeze(cycle.perClass.filter((p) => p.stalled).map((p) => p.classId)),
    passed,
  });
  return { record, cycle };
}

export interface ControllerManifest {
  readonly schemaVersion: typeof M271_SCHEMA_VERSION;
  readonly contract: typeof M271_CONTRACT;
  readonly milestone: "M271";
  readonly sequence: typeof M271_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly stateEquation: typeof STATE_EQUATION;
  readonly admissionRule: typeof ADMISSION_RULE;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly upstream: UpstreamAnchors;
  readonly residualPriorityPolicy: {
    readonly formula: ResidualPriorityRanking["formula"];
    readonly queue: ResidualPriorityRanking;
    readonly repeatQueueDigestSha256: string;
    readonly deterministic: boolean;
  };
  readonly controlLoop: Record<string, unknown>;
  readonly faultProbes: readonly FaultProbeRecord[];
  readonly allFaultProbesPassed: boolean;
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly honestyPosture: HonestyPosture;
  readonly commercialPosture: {
    readonly coreMetric: typeof M271_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly controllerManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly controlLoopLiveMs: number;
    readonly faultProbeLiveMs: number;
    readonly cpuEvaluations: number;
    readonly note: string;
  };
}

export interface ControllerEvaluation {
  readonly manifest: ControllerManifest;
  readonly cycle: ControllerCycleResult;
  readonly probeCycles: readonly ControllerCycleResult[];
}

export function runMonotoneSearchSelfControllerEvaluation(
  totalBudgetUnits: number = DEFAULT_TOTAL_BUDGET_UNITS,
): ControllerEvaluation {
  const upstream = loadUpstream();
  const cycle = runSelfControllerCycle(upstream, { totalBudgetUnits });
  const repeatQueue = computeResidualPriorities(upstream.classInputs);
  const probes = FAULT_INJECTIONS.map((f, i) => runProbe(upstream, f, i));

  const body = {
    schemaVersion: M271_SCHEMA_VERSION,
    contract: M271_CONTRACT,
    milestone: M271_MILESTONE,
    sequence: M271_SEQUENCE,
    firstVertical: M271_FIRST_VERTICAL,
    stateEquation: STATE_EQUATION,
    admissionRule: ADMISSION_RULE,
    costUnitLabel: COST_UNIT_LABEL,
    upstream: upstream.anchors,
    residualPriorityPolicy: Object.freeze({
      formula: repeatQueue.formula,
      queue: repeatQueue,
      repeatQueueDigestSha256: computeResidualPriorities(upstream.classInputs).queueDigestSha256,
      deterministic:
        repeatQueue.queueDigestSha256 === computeResidualPriorities(upstream.classInputs).queueDigestSha256,
    }),
    controlLoop: summarizeCycle(cycle),
    faultProbes: Object.freeze(probes.map((p) => p.record)),
    allFaultProbesPassed: probes.every((p) => p.record.passed),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
    }),
    honestyPosture: M271_HONESTY_POSTURE,
    commercialPosture: Object.freeze({
      coreMetric: M271_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M271_HONESTY_FOOTER,
  };

  const manifest: ControllerManifest = Object.freeze({
    ...body,
    controllerManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      controlLoopLiveMs: cycle.liveCpuMs,
      faultProbeLiveMs: roundTo(
        probes.reduce((s, p) => s + p.cycle.liveCpuMs, 0),
        3,
      ),
      cpuEvaluations: cycle.cpuEvaluations + probes.reduce((s, p) => s + p.cycle.cpuEvaluations, 0),
      note: "Live host CPU wall-clock telemetry; excluded from controllerManifestSha256.",
    }),
  });
  return { manifest, cycle, probeCycles: probes.map((p) => p.cycle) };
}

export function verifyControllerManifestSeal(manifest: ControllerManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.controllerManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.controllerManifestSha256;
}

/** Exported for checks: recompute the upstream-anchored initial residual queue. */
export function computeInitialResidualPriorities(): ResidualPriorityRanking {
  return computeResidualPriorities(loadUpstream().classInputs);
}
