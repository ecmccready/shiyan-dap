/**
 * M265 - Heterogeneous Allocation & Composition Optimizer
 * (PR 3 of 5 in the M263-M267 Virtual Competitive Benchmarking sequence).
 *
 * Shiyan DAP competes through intelligence applied to the allocation,
 * composition, execution and reuse of compute: delivering equivalent useful
 * outcomes at lower total cost without owning physical silicon. Blackwell is a
 * reference envelope only, never an imitation target.
 *
 * Virtual competitiveness:
 *   VC = Verified Useful Outcomes / Total Cost of Compute
 *
 * This module composes workload-class CPU execution plans under shared budget
 * constraints to raise VC, gated by the monotone acceptance rules
 *   VC_{t+1} >= VC_t   and   J_{t+1} <= J_t
 * with fail-closed rollback to the baseline profile whenever a candidate is
 * unverified, regresses, or exceeds its budget.
 *
 * Composition profiles (each executed live on CPU_LIVE through the M253
 * recursive cost-reduction harness):
 *   BASELINE_UNCOMPOSED              1 recursive iteration (baseline reference)
 *   MEMORY_TILE_COMPOSED             2 recursive iterations (tile / memory coalescing)
 *   INTERCONNECT_PIPELINE_COMPOSED   3 recursive iterations (communication + pipeline batching)
 *   FULL_HETEROGENEOUS_COMPOSED      4 recursive iterations (full 5-term recursive composition)
 *
 * A verified useful outcome counts only when the live CPU_LIVE run is exact AND
 * the monotone gate held; otherwise VC = 0 (fail closed).
 *
 * All cost and VC figures are deterministic CPU cost-model units. Customer
 * savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Live wall-clock timings are
 * reported separately and excluded from every SHA-256 seal.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  type ExecutionPlan,
  type RecursiveRunOptions,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";

export type WorkloadClassId = WorkloadClass;
export const CANONICAL_WORKLOAD_STATES_11D: Readonly<Record<WorkloadClassId, (typeof CANONICAL_WORKLOAD_SEEDS)[WorkloadClassId]>> =
  CANONICAL_WORKLOAD_SEEDS;
export const M265_WORKLOAD_CLASS_IDS: readonly WorkloadClassId[] = WORKLOAD_CLASSES;

export const M265_CONTRACT = "aethel.virtual-competitiveness.heterogeneous-composition/1" as const;
export const M265_MILESTONE = "M265" as const;
export const M265_SCHEMA_VERSION = "m265-heterogeneous-composition-v1" as const;
export const M265_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M265_SEQUENCE = "M263-M267 Virtual Competitive Benchmarking" as const;

export const M265_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M265_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const VC_FORMULA = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const MONOTONE_COST_GATE = "J_{t+1} <= J_t" as const;
export const MONOTONE_VC_GATE = "VC_{t+1} >= VC_t" as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

export const FULL_PORTFOLIO_BUDGET_UNITS = 250000 as const;
export const TIGHT_PORTFOLIO_BUDGET_UNITS = 100000 as const;

// ---------------------------------------------------------------------------
// Composition profiles
// ---------------------------------------------------------------------------

export type CompositionProfileId =
  | "BASELINE_UNCOMPOSED"
  | "MEMORY_TILE_COMPOSED"
  | "INTERCONNECT_PIPELINE_COMPOSED"
  | "FULL_HETEROGENEOUS_COMPOSED";

export interface CompositionProfile {
  readonly order: 0 | 1 | 2 | 3;
  readonly profileId: CompositionProfileId;
  readonly recursiveIterations: 1 | 2 | 3 | 4;
  readonly compositionFocus: string;
}

export const COMPOSITION_PROFILES: readonly CompositionProfile[] = Object.freeze([
  Object.freeze({
    order: 0 as const,
    profileId: "BASELINE_UNCOMPOSED" as const,
    recursiveIterations: 1 as const,
    compositionFocus: "Baseline reference: single recursive self() step on the uncomposed plan.",
  }),
  Object.freeze({
    order: 1 as const,
    profileId: "MEMORY_TILE_COMPOSED" as const,
    recursiveIterations: 2 as const,
    compositionFocus: "Tile and memory coalescing composition across two recursive steps.",
  }),
  Object.freeze({
    order: 2 as const,
    profileId: "INTERCONNECT_PIPELINE_COMPOSED" as const,
    recursiveIterations: 3 as const,
    compositionFocus: "Communication chunking and pipeline batching composition across three recursive steps.",
  }),
  Object.freeze({
    order: 3 as const,
    profileId: "FULL_HETEROGENEOUS_COMPOSED" as const,
    recursiveIterations: 4 as const,
    compositionFocus: "Full 5-term recursive composition (execution, memory, communication, verification, orchestration).",
  }),
]);

export type CompositionFaultInjection = "EXACTNESS_FAULT" | "COST_REGRESSION" | "BUDGET_EXCEEDED";
export const COMPOSITION_FAULT_INJECTIONS: readonly CompositionFaultInjection[] = Object.freeze([
  "EXACTNESS_FAULT",
  "COST_REGRESSION",
  "BUDGET_EXCEEDED",
]);

export type CompositionDecision = "ACCEPTED_COMPOSED" | "RETAINED_BASELINE" | "ROLLED_BACK_TO_BASELINE";

export type CompositionRejectionReason =
  | "EXACTNESS_UNVERIFIED"
  | "MONOTONE_COST_REGRESSION"
  | "VC_REGRESSION"
  | "BUDGET_CAP_EXCEEDED"
  | "NOT_HIGHEST_VC_PASSING_PROFILE";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function isPositiveFinite(value: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isWorkloadClassId(value: unknown): value is WorkloadClassId {
  return typeof value === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

export interface VcInput {
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly totalComputeCost: number;
}

/** VC = Verified Useful Outcomes / Total Cost of Compute; 0 (fail closed) when unverified or cost non-positive. */
export function computeVirtualCompetitiveness(input: VcInput): number {
  if (input.exactnessVerified !== true || input.monotoneGatePassed !== true) return 0;
  if (!isPositiveFinite(input.totalComputeCost)) return 0;
  return 1 / input.totalComputeCost;
}

interface LiveCounter {
  liveMs: number;
  evaluations: number;
  runs: number;
}

function newCounter(): LiveCounter {
  return { liveMs: 0, evaluations: 0, runs: 0 };
}

function runProfile(
  classId: WorkloadClassId,
  profile: CompositionProfile,
  counter: LiveCounter,
  options: RecursiveRunOptions = {},
): VerifiedOptimizationArtifact {
  const artifact = runRecursiveCostReduction(CANONICAL_WORKLOAD_STATES_11D[classId], {
    ...options,
    iterations: profile.recursiveIterations,
  });
  counter.liveMs += artifact.liveCpuRunSummary.totalLiveMs;
  counter.evaluations += artifact.liveCpuRunSummary.evaluations;
  counter.runs += 1;
  return artifact;
}

// ---------------------------------------------------------------------------
// Monotone composition selector
// ---------------------------------------------------------------------------

export interface ProfileEvaluation {
  readonly profileId: CompositionProfileId;
  readonly recursiveIterations: number;
  readonly unoptimizedBaselineJ: number;
  readonly finalJ: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly vc: number;
  readonly vcGainVsUnoptimizedBaseline: number;
  readonly gateChecks: {
    readonly candidateJLteBaselineJ: boolean;
    readonly candidateVcGteBaselineVc: boolean;
    readonly candidateJLteBudgetCap: boolean;
    readonly exactnessVerified: boolean;
    readonly monotoneGatePassed: boolean;
  };
  readonly passesAcceptanceGate: boolean;
  readonly rejectionReasons: readonly CompositionRejectionReason[];
  readonly selected: boolean;
  readonly m253ArtifactDigestSha256: string;
}

export interface ClassCompositionResult {
  readonly classId: WorkloadClassId;
  readonly substrate: "CPU_LIVE";
  readonly budgetCapUnits: number;
  readonly effectiveBudgetCapUnits: number;
  readonly faultInjection: CompositionFaultInjection | null;
  readonly baselineProfileId: "BASELINE_UNCOMPOSED";
  readonly baselineJ: number;
  readonly baselineVC: number;
  readonly baselineExactnessVerified: boolean;
  readonly unoptimizedBaselineJ: number;
  readonly profiles: readonly ProfileEvaluation[];
  readonly candidateProfileId: CompositionProfileId;
  readonly activeProfile: CompositionProfileId;
  readonly activeJ: number;
  readonly activeVC: number;
  readonly activeExactnessVerified: boolean;
  readonly activeWithinBudgetCap: boolean;
  readonly vcGainRatio: number;
  readonly decision: CompositionDecision;
  readonly rollbackReason: CompositionRejectionReason | "FAULT_INJECTED_CANDIDATE_REJECTED" | null;
  readonly monotoneCostHeld: boolean;
  readonly monotoneVcHeld: boolean;
}

function artifactExact(a: VerifiedOptimizationArtifact): boolean {
  return a.exactnessVerified === true && a.stepTrace.every((s) => s.exactnessVerified === true);
}

function artifactMonotone(a: VerifiedOptimizationArtifact): boolean {
  return a.monotoneInvariantHeld === true && a.stepTrace.every((s) => s.monotoneHeld === true) && a.finalJ <= a.baselineJ;
}

function evaluateClassInternal(
  classId: WorkloadClassId,
  budgetCapUnits: number,
  counter: LiveCounter,
  faultInjection?: CompositionFaultInjection,
): ClassCompositionResult {
  if (!isWorkloadClassId(classId)) throw new RangeError("Unknown workload class id");
  const fault = faultInjection ?? null;
  const baselineProfile = COMPOSITION_PROFILES[0];
  const baselineArtifact = runProfile(classId, baselineProfile, counter);
  const baselineExact = artifactExact(baselineArtifact);
  const baselineMonotone = artifactMonotone(baselineArtifact);
  const baselineJ = baselineArtifact.finalJ;
  const baselineVC = computeVirtualCompetitiveness({
    exactnessVerified: baselineExact,
    monotoneGatePassed: baselineMonotone,
    totalComputeCost: baselineJ,
  });
  const unoptimizedBaselineJ = baselineArtifact.baselineJ;

  const budgetValid = isPositiveFinite(budgetCapUnits);
  const effectiveBudgetCapUnits = fault === "BUDGET_EXCEEDED" ? baselineJ / 2 : budgetValid ? budgetCapUnits : 0;

  const raw: Array<{
    profile: CompositionProfile;
    artifact: VerifiedOptimizationArtifact;
    finalJ: number;
    exact: boolean;
    monotone: boolean;
    vc: number;
  }> = [];

  for (const profile of COMPOSITION_PROFILES) {
    if (profile.profileId === "BASELINE_UNCOMPOSED") {
      raw.push({
        profile,
        artifact: baselineArtifact,
        finalJ: baselineJ,
        exact: baselineExact,
        monotone: baselineMonotone,
        vc: baselineVC,
      });
      continue;
    }
    let options: RecursiveRunOptions = {};
    if (fault === "COST_REGRESSION") {
      // Fault probe: force a candidate that reverts to the uncomposed baseline plan,
      // producing a strictly higher J than the baseline profile (real CPU_LIVE run).
      options = {
        proposalOverride: (): ExecutionPlan =>
          Object.freeze({
            tileSize: 1,
            memoryStrideBlock: 1,
            commChunkSize: 16,
            verificationCadence: 1,
            batchGroupSize: 1,
          }),
      };
    }
    const artifact = runProfile(classId, profile, counter, options);
    let finalJ = artifact.finalJ;
    let exact = artifactExact(artifact);
    const monotone = artifactMonotone(artifact);
    if (fault === "EXACTNESS_FAULT") exact = false;
    if (fault === "COST_REGRESSION") finalJ = Math.max(finalJ, baselineJ * 1.25);
    const vc = computeVirtualCompetitiveness({ exactnessVerified: exact, monotoneGatePassed: monotone, totalComputeCost: finalJ });
    raw.push({ profile, artifact, finalJ, exact, monotone, vc });
  }

  const evaluations = raw.map((r) => {
    const isBaseline = r.profile.profileId === "BASELINE_UNCOMPOSED";
    const checks = {
      candidateJLteBaselineJ: r.finalJ <= baselineJ,
      candidateVcGteBaselineVc: r.vc >= baselineVC,
      candidateJLteBudgetCap: r.finalJ <= effectiveBudgetCapUnits,
      exactnessVerified: r.exact === true,
      monotoneGatePassed: r.monotone === true,
    };
    const reasons: CompositionRejectionReason[] = [];
    if (!isBaseline) {
      if (!checks.exactnessVerified) reasons.push("EXACTNESS_UNVERIFIED");
      if (!checks.monotoneGatePassed || !checks.candidateJLteBaselineJ) reasons.push("MONOTONE_COST_REGRESSION");
      if (checks.exactnessVerified && !checks.candidateVcGteBaselineVc) reasons.push("VC_REGRESSION");
      if (!checks.candidateJLteBudgetCap) reasons.push("BUDGET_CAP_EXCEEDED");
    } else if (!checks.candidateJLteBudgetCap) {
      reasons.push("BUDGET_CAP_EXCEEDED");
    }
    const passes = isBaseline
      ? checks.candidateJLteBudgetCap && checks.exactnessVerified && checks.monotoneGatePassed
      : reasons.length === 0;
    return { ...r, checks, reasons, passes, isBaseline };
  });

  const passing = evaluations.filter((e) => e.passes);
  let best: (typeof evaluations)[number] | null = null;
  for (const e of passing) {
    if (best === null || e.vc > best.vc || (e.vc === best.vc && e.profile.order > best.profile.order)) best = e;
  }

  const composedPassing = passing.filter((e) => !e.isBaseline && e.vc > baselineVC);
  const candidate = [...evaluations]
    .filter((e) => !e.isBaseline)
    .sort((a, b) => b.vc - a.vc || b.profile.order - a.profile.order)[0];

  let decision: CompositionDecision;
  let active: (typeof evaluations)[number];
  let rollbackReason: ClassCompositionResult["rollbackReason"] = null;

  if (fault !== null) {
    decision = "ROLLED_BACK_TO_BASELINE";
    active = evaluations[0];
    const rejectedComposed = evaluations.filter((e) => !e.isBaseline && !e.passes);
    rollbackReason = rejectedComposed.length > 0 ? rejectedComposed[0].reasons[0] ?? "FAULT_INJECTED_CANDIDATE_REJECTED" : "FAULT_INJECTED_CANDIDATE_REJECTED";
  } else if (best !== null && !best.isBaseline && composedPassing.length > 0) {
    decision = "ACCEPTED_COMPOSED";
    active = best;
  } else if (best !== null && best.isBaseline) {
    decision = "RETAINED_BASELINE";
    active = best;
    rollbackReason = candidate ? candidate.reasons[0] ?? null : null;
  } else {
    decision = "ROLLED_BACK_TO_BASELINE";
    active = evaluations[0];
    rollbackReason = candidate ? candidate.reasons[0] ?? null : null;
  }

  const activeVC = active.vc;
  const profiles: ProfileEvaluation[] = evaluations.map((e) => {
    const selected = e.profile.profileId === active.profile.profileId;
    const reasons = [...e.reasons];
    if (!selected && e.passes && !e.isBaseline && reasons.length === 0) reasons.push("NOT_HIGHEST_VC_PASSING_PROFILE");
    return Object.freeze({
      profileId: e.profile.profileId,
      recursiveIterations: e.profile.recursiveIterations,
      unoptimizedBaselineJ: e.artifact.baselineJ,
      finalJ: roundTo(e.finalJ, 9),
      exactnessVerified: e.exact,
      monotoneGatePassed: e.monotone,
      verifiedUsefulOutcomes: (e.vc > 0 ? 1 : 0) as 0 | 1,
      vc: roundTo(e.vc, 15),
      vcGainVsUnoptimizedBaseline: roundTo(
        e.artifact.baselineJ > 0 && e.vc > 0
          ? e.vc / computeVirtualCompetitiveness({ exactnessVerified: true, monotoneGatePassed: true, totalComputeCost: e.artifact.baselineJ })
          : 0,
        6,
      ),
      gateChecks: Object.freeze(e.checks),
      passesAcceptanceGate: e.passes,
      rejectionReasons: Object.freeze(reasons),
      selected,
      m253ArtifactDigestSha256: e.artifact.artifactDigestSha256,
    });
  });

  return Object.freeze({
    classId,
    substrate: "CPU_LIVE" as const,
    budgetCapUnits: Number.isFinite(budgetCapUnits) ? budgetCapUnits : -1,
    effectiveBudgetCapUnits: roundTo(effectiveBudgetCapUnits, 9),
    faultInjection: fault,
    baselineProfileId: "BASELINE_UNCOMPOSED" as const,
    baselineJ: roundTo(baselineJ, 9),
    baselineVC: roundTo(baselineVC, 15),
    baselineExactnessVerified: baselineExact,
    unoptimizedBaselineJ: roundTo(unoptimizedBaselineJ, 9),
    profiles: Object.freeze(profiles),
    candidateProfileId: candidate ? candidate.profile.profileId : "BASELINE_UNCOMPOSED",
    activeProfile: active.profile.profileId,
    activeJ: roundTo(active.finalJ, 9),
    activeVC: roundTo(activeVC, 15),
    activeExactnessVerified: active.exact,
    activeWithinBudgetCap: active.finalJ <= effectiveBudgetCapUnits,
    vcGainRatio: baselineVC > 0 ? roundTo(activeVC / baselineVC, 6) : 0,
    decision,
    rollbackReason,
    monotoneCostHeld: active.finalJ <= baselineJ,
    monotoneVcHeld: activeVC >= baselineVC,
  });
}

/**
 * Monotone composition selector for one workload class. Runs every composition
 * profile live on CPU_LIVE and accepts the highest-VC profile that satisfies
 * candidateJ <= baselineJ, candidateVC >= baselineVC, candidateJ <= budgetCapUnits
 * and exactnessVerified === true. Fault injection fails closed with
 * ROLLED_BACK_TO_BASELINE / BASELINE_UNCOMPOSED.
 */
export function evaluateHeterogeneousClassComposition(
  classId: WorkloadClassId,
  budgetCapUnits: number,
  faultInjection?: CompositionFaultInjection,
): ClassCompositionResult {
  return evaluateClassInternal(classId, budgetCapUnits, newCounter(), faultInjection);
}

// ---------------------------------------------------------------------------
// Shared-budget portfolio allocator
// ---------------------------------------------------------------------------

export type PortfolioAdmissionStatus = "ADMITTED_COMPOSED" | "DEFERRED_BUDGET_CAP";

export interface PortfolioAllocationEntry {
  readonly rank: number;
  readonly classId: WorkloadClassId;
  readonly priorityVcGainRatio: number;
  readonly marginalVcDensity: number;
  readonly selectedProfile: CompositionProfileId;
  readonly decision: CompositionDecision;
  readonly baselineJ: number;
  readonly baselineVC: number;
  readonly composedJ: number;
  readonly composedVC: number;
  readonly exactnessVerified: boolean;
  readonly monotoneCostHeld: boolean;
  readonly monotoneVcHeld: boolean;
  readonly admissionStatus: PortfolioAdmissionStatus;
  readonly spentBeforeUnits: number;
  readonly chargedUnits: number;
  readonly spentAfterUnits: number;
}

export interface PortfolioAllocation {
  readonly status: "ALLOCATED" | "REJECTED_INVALID_BUDGET";
  readonly failClosed: boolean;
  readonly totalBudgetUnits: number;
  readonly rankingRule: "DESC_PRIORITY_VC_GAIN_RATIO_THEN_LEXICAL_CLASS_ID";
  readonly ranking: readonly WorkloadClassId[];
  readonly entries: readonly PortfolioAllocationEntry[];
  readonly admittedCount: number;
  readonly deferredCount: number;
  readonly totalSpentUnits: number;
  readonly remainingBudgetUnits: number;
  readonly budgetOverrun: boolean;
  readonly portfolioBaselineJ: number;
  readonly portfolioActiveJ: number;
  readonly portfolioBaselineVC: number;
  readonly portfolioActiveVC: number;
  readonly portfolioVcGainRatio: number;
  readonly allAdmittedMonotone: boolean;
}

function rejectedPortfolio(totalBudgetUnits: number): PortfolioAllocation {
  return Object.freeze({
    status: "REJECTED_INVALID_BUDGET" as const,
    failClosed: true,
    totalBudgetUnits: Number.isFinite(totalBudgetUnits) ? totalBudgetUnits : -1,
    rankingRule: "DESC_PRIORITY_VC_GAIN_RATIO_THEN_LEXICAL_CLASS_ID" as const,
    ranking: Object.freeze([]),
    entries: Object.freeze([]),
    admittedCount: 0,
    deferredCount: 0,
    totalSpentUnits: 0,
    remainingBudgetUnits: 0,
    budgetOverrun: false,
    portfolioBaselineJ: 0,
    portfolioActiveJ: 0,
    portfolioBaselineVC: 0,
    portfolioActiveVC: 0,
    portfolioVcGainRatio: 0,
    allAdmittedMonotone: false,
  });
}

function allocateInternal(totalBudgetUnits: number, counter: LiveCounter): PortfolioAllocation {
  if (!isPositiveFinite(totalBudgetUnits)) return rejectedPortfolio(totalBudgetUnits);

  const results = WORKLOAD_CLASSES.map((classId) => evaluateClassInternal(classId, totalBudgetUnits, counter));
  const ranked = results
    .map((r) => {
      const x = { r };
      // Priority VC gain ratio: composed active VC relative to the unoptimized baseline plan VC,
      // matching the M263 vcGainRatio definition (deterministic CPU cost-model units).
      const unoptVC = x.r.unoptimizedBaselineJ > 0 ? 1 / x.r.unoptimizedBaselineJ : 0;
      return { r: x.r, priority: unoptVC > 0 ? x.r.activeVC / unoptVC : 0 };
    })
    .sort((a, b) => b.priority - a.priority || (a.r.classId < b.r.classId ? -1 : a.r.classId > b.r.classId ? 1 : 0));

  let spent = 0;
  const entries: PortfolioAllocationEntry[] = ranked.map(({ r, priority }, idx) => {
    const composed = r.decision === "ACCEPTED_COMPOSED";
    const fits = composed && spent + r.activeJ <= totalBudgetUnits;
    const before = spent;
    if (fits) spent += r.activeJ;
    const density = r.activeJ > r.baselineJ || r.activeJ <= 0 ? 0 : (r.activeVC - r.baselineVC) / r.activeJ;
    return Object.freeze({
      rank: idx + 1,
      classId: r.classId,
      priorityVcGainRatio: roundTo(priority, 6),
      marginalVcDensity: density,
      selectedProfile: fits ? r.activeProfile : "BASELINE_UNCOMPOSED",
      decision: r.decision,
      baselineJ: r.baselineJ,
      baselineVC: r.baselineVC,
      composedJ: r.activeJ,
      composedVC: fits ? r.activeVC : r.baselineVC,
      exactnessVerified: r.activeExactnessVerified,
      monotoneCostHeld: r.monotoneCostHeld,
      monotoneVcHeld: r.monotoneVcHeld,
      admissionStatus: fits ? ("ADMITTED_COMPOSED" as const) : ("DEFERRED_BUDGET_CAP" as const),
      spentBeforeUnits: roundTo(before, 9),
      chargedUnits: fits ? r.activeJ : 0,
      spentAfterUnits: roundTo(spent, 9),
    });
  });

  const admitted = entries.filter((e) => e.admissionStatus === "ADMITTED_COMPOSED");
  const portfolioBaselineJ = admitted.reduce((s, e) => s + e.baselineJ, 0);
  const portfolioActiveJ = admitted.reduce((s, e) => s + e.composedJ, 0);
  const portfolioBaselineVC = portfolioBaselineJ > 0 ? admitted.length / portfolioBaselineJ : 0;
  const portfolioActiveVC = portfolioActiveJ > 0 ? admitted.length / portfolioActiveJ : 0;

  return Object.freeze({
    status: "ALLOCATED" as const,
    failClosed: false,
    totalBudgetUnits,
    rankingRule: "DESC_PRIORITY_VC_GAIN_RATIO_THEN_LEXICAL_CLASS_ID" as const,
    ranking: Object.freeze(ranked.map((x) => x.r.classId)),
    entries: Object.freeze(entries),
    admittedCount: admitted.length,
    deferredCount: entries.length - admitted.length,
    totalSpentUnits: roundTo(spent, 9),
    remainingBudgetUnits: roundTo(totalBudgetUnits - spent, 9),
    budgetOverrun: spent > totalBudgetUnits,
    portfolioBaselineJ: roundTo(portfolioBaselineJ, 9),
    portfolioActiveJ: roundTo(portfolioActiveJ, 9),
    portfolioBaselineVC: roundTo(portfolioBaselineVC, 15),
    portfolioActiveVC: roundTo(portfolioActiveVC, 15),
    portfolioVcGainRatio: portfolioBaselineVC > 0 ? roundTo(portfolioActiveVC / portfolioBaselineVC, 6) : 0,
    allAdmittedMonotone:
      admitted.length > 0 && admitted.every((e) => e.monotoneCostHeld && e.monotoneVcHeld && e.composedJ <= e.baselineJ && e.composedVC >= e.baselineVC),
  });
}

/**
 * Shared-budget portfolio allocator across all 4 workload classes. Ranks classes
 * by VC gain ratio (highest first, lexical classId tiebreak) and greedily admits
 * composed allocations while spentUnits + classFinalJ <= totalBudgetUnits.
 * Non-positive or non-finite budgets are rejected fail closed.
 */
export function allocateHeterogeneousPortfolio(totalBudgetUnits: number): PortfolioAllocation {
  return allocateInternal(totalBudgetUnits, newCounter());
}

// ---------------------------------------------------------------------------
// Fault-injection rollback probes
// ---------------------------------------------------------------------------

export interface FaultRollbackProbe {
  readonly faultInjection: CompositionFaultInjection;
  readonly classId: WorkloadClassId;
  readonly budgetCapUnits: number;
  readonly decision: CompositionDecision;
  readonly activeProfile: CompositionProfileId;
  readonly activeJ: number;
  readonly baselineJ: number;
  readonly rollbackReason: ClassCompositionResult["rollbackReason"];
  readonly rejectedComposedProfiles: number;
  readonly failClosed: boolean;
}

// ---------------------------------------------------------------------------
// Canonical evaluation manifest
// ---------------------------------------------------------------------------

export interface LiveCpuSummaryMs {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly substrate: "CPU_LIVE";
  readonly m253LiveMs: number;
  readonly m253Evaluations: number;
  readonly m253Runs: number;
  readonly upstreamLiveMs: number;
  readonly totalMs: number;
  readonly note: string;
}

export interface HeterogeneousCompositionManifest {
  readonly schemaVersion: typeof M265_SCHEMA_VERSION;
  readonly contract: typeof M265_CONTRACT;
  readonly milestone: "M265";
  readonly sequence: typeof M265_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly costModelUnitsOnly: true;
  readonly vcFormula: typeof VC_FORMULA;
  readonly monotoneCostGate: typeof MONOTONE_COST_GATE;
  readonly monotoneVcGate: typeof MONOTONE_VC_GATE;
  readonly compositionProfiles: readonly CompositionProfile[];
  readonly blackwellPosture: {
    readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
    readonly role: "REFERENCE_ENVELOPE_NOT_IMITATION";
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly fabricatedHardwareNumbers: false;
    readonly measuredBlackwellMetrics: null;
  };
  readonly classSelections: readonly ClassCompositionResult[];
  readonly fullBudgetPortfolio: PortfolioAllocation;
  readonly tightBudgetPortfolio: PortfolioAllocation;
  readonly faultRollbackProbes: readonly FaultRollbackProbe[];
  readonly allFaultProbesRolledBack: boolean;
  readonly invalidBudgetProbes: readonly { readonly input: number | "NaN" | "POSITIVE_INFINITY"; readonly status: string; readonly failClosed: boolean }[];
  readonly allInvalidBudgetsRejected: boolean;
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly commercialPosture: {
    readonly coreMetric: typeof M265_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: string;
  readonly compositionManifestSha256: string;
  readonly liveCpuSummaryMs: LiveCpuSummaryMs;
}

export function runHeterogeneousCompositionEvaluation(): HeterogeneousCompositionManifest {
  const counter = newCounter();
  const t0 = performance.now();
  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const upstreamLiveMs = performance.now() - t0;

  const classSelections = WORKLOAD_CLASSES.map((classId) =>
    evaluateClassInternal(classId, FULL_PORTFOLIO_BUDGET_UNITS, counter),
  );
  const fullBudgetPortfolio = allocateInternal(FULL_PORTFOLIO_BUDGET_UNITS, counter);
  const tightBudgetPortfolio = allocateInternal(TIGHT_PORTFOLIO_BUDGET_UNITS, counter);

  const faultClasses: readonly WorkloadClassId[] = ["matrix-mult", "memory-hierarchy", "interconnect-network"];
  const faultRollbackProbes: FaultRollbackProbe[] = COMPOSITION_FAULT_INJECTIONS.map((fault, i) => {
    const classId = faultClasses[i];
    const r = evaluateClassInternal(classId, FULL_PORTFOLIO_BUDGET_UNITS, counter, fault);
    const rejected = r.profiles.filter((p) => p.profileId !== "BASELINE_UNCOMPOSED" && !p.passesAcceptanceGate).length;
    return Object.freeze({
      faultInjection: fault,
      classId,
      budgetCapUnits: r.budgetCapUnits,
      decision: r.decision,
      activeProfile: r.activeProfile,
      activeJ: r.activeJ,
      baselineJ: r.baselineJ,
      rollbackReason: r.rollbackReason,
      rejectedComposedProfiles: rejected,
      failClosed:
        r.decision === "ROLLED_BACK_TO_BASELINE" &&
        r.activeProfile === "BASELINE_UNCOMPOSED" &&
        r.activeJ === r.baselineJ &&
        rejected === 3,
    });
  });

  const invalidInputs: ReadonlyArray<{ readonly label: number | "NaN" | "POSITIVE_INFINITY"; readonly value: number }> = [
    { label: 0, value: 0 },
    { label: -1, value: -1 },
    { label: "NaN", value: Number.NaN },
    { label: "POSITIVE_INFINITY", value: Number.POSITIVE_INFINITY },
  ];
  const invalidBudgetProbes = invalidInputs.map(({ label, value }) => {
    const p = allocateInternal(value, counter);
    return Object.freeze({
      input: label,
      status: p.status,
      failClosed: p.failClosed && p.status === "REJECTED_INVALID_BUDGET" && p.admittedCount === 0 && p.totalSpentUnits === 0,
    });
  });

  const body = {
    schemaVersion: M265_SCHEMA_VERSION,
    contract: M265_CONTRACT,
    milestone: M265_MILESTONE,
    sequence: M265_SEQUENCE,
    firstVertical: M265_FIRST_VERTICAL,
    substrate: "CPU_LIVE" as const,
    costUnitLabel: COST_UNIT_LABEL,
    costModelUnitsOnly: true as const,
    vcFormula: VC_FORMULA,
    monotoneCostGate: MONOTONE_COST_GATE,
    monotoneVcGate: MONOTONE_VC_GATE,
    compositionProfiles: COMPOSITION_PROFILES,
    blackwellPosture: Object.freeze({
      referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
      role: "REFERENCE_ENVELOPE_NOT_IMITATION" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
    }),
    classSelections: Object.freeze(classSelections),
    fullBudgetPortfolio,
    tightBudgetPortfolio,
    faultRollbackProbes: Object.freeze(faultRollbackProbes),
    allFaultProbesRolledBack: faultRollbackProbes.length === 3 && faultRollbackProbes.every((p) => p.failClosed),
    invalidBudgetProbes: Object.freeze(invalidBudgetProbes),
    allInvalidBudgetsRejected: invalidBudgetProbes.every((p) => p.failClosed),
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M265_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M265_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    compositionManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      m253LiveMs: roundTo(counter.liveMs, 3),
      m253Evaluations: counter.evaluations,
      m253Runs: counter.runs,
      upstreamLiveMs: roundTo(upstreamLiveMs, 3),
      totalMs: roundTo(counter.liveMs + upstreamLiveMs, 3),
      note: "Live host CPU wall-clock telemetry; excluded from compositionManifestSha256.",
    }),
  });
}

export function verifyCompositionManifestSeal(manifest: HeterogeneousCompositionManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.compositionManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.compositionManifestSha256;
}
