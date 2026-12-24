/**
 * M279 - Interactive Dry-Run Optimizer & Before/After VC Estimator
 * (PR 12 of 20 in the M268-M287 sequential rollout; Pass 2: Commercial Compute/Silicon
 * End-to-End UI/UX Loop).
 *
 * After M278 intake profiling, an operator or prospect submits a dry-run request for one
 * canonical Compute/Silicon workload class and a bounded search budget (1..40 candidate
 * evaluations). The estimator:
 *   1. Validates the request fail-closed (unknown class, non-integer / out-of-range budget,
 *      exactness gate disabled, CPU-gate override attempt, measured customer-savings claim,
 *      unknown envelope view, malformed request).
 *   2. Runs a deterministic, bounded CPU_LIVE dry-run: starting from the M253 unoptimized
 *      baseline plan, each budget unit evaluates one real CPU_LIVE candidate proposed by the
 *      M253 residual self() update. The M271 3-gate admission rule applies
 *      (exactnessVerified === true && candidateJ < incumbentJ && vcGainRatio > 1.0); every
 *      other candidate is rolled back and the incumbent is preserved. Because the search is
 *      a single deterministic trajectory truncated by the budget, afterJ is non-increasing
 *      and vcGainRatio non-decreasing as the budget grows.
 *   3. Reports before/after J, deltaJ, vcBefore, vcAfter, vcGainRatio (>= 1.0) in
 *      deterministic CPU cost-model units.
 *   4. Attaches dual-envelope Relative VC context copied directly from M269 (M263 scaled
 *      M253-unit envelope and M267 native M254-unit envelope), plus the dry-run after-state
 *      Relative VC computed separately inside each envelope. The envelopes are never mixed
 *      or compared across (crossEnvelopeComparisonAllowed: false).
 *   5. Optionally attaches M270 11D fingerprint warm-start routing context (candidate only;
 *      claimedTransferLift stays null).
 *   6. Optionally attaches Virtual Silicon evidence, strictly SIMULATION_ONLY, evidenceOnly,
 *      never part of the CPU_LIVE gate verdict.
 *
 * All figures are deterministic CPU cost-model units from a local dry run. Nothing here is a
 * measured customer saving; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 * Live wall-clock telemetry is reported separately and excluded from every SHA-256 seal.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  BASELINE_EXECUTION_PLAN,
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
import {
  COST_UNIT_LABEL,
  VC_FORMULA,
  RELATIVE_VC_FORMULA,
  computeVirtualCompetitiveness,
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
  verifyBaselineRecordSeal,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
  type EnvelopeView,
  type ReferenceEnvelopeId,
} from "../self-advancement/reference-envelope-calibration";
import {
  buildWorkloadFingerprintingManifest,
  selectWarmStartCandidate,
  verifyWorkloadFingerprintingManifestSeal,
} from "../self-advancement/workload-fingerprinting-kernel";
import {
  ADMISSION_RULE,
  EXPECTED_M253_HARNESS_MANIFEST_SHA256,
  EXPECTED_M263_BASELINE_MANIFEST_SHA256,
  STALL_LIMIT,
  runMonotoneSearchSelfControllerEvaluation,
  verifyControllerManifestSeal,
  type ControllerManifest,
} from "../self-advancement/monotone-search-self-controller";

export const M279_CONTRACT = "aethel.compute-loop.dry-run-vc-estimator/1" as const;
export const M279_MILESTONE = "M279" as const;
export const M279_SCHEMA_VERSION = "m279-dry-run-vc-estimator-manifest-v1" as const;
export const M279_RECORD_SCHEMA = "m279-dry-run-record-v1" as const;
export const M279_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M279_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M279_PASS = "Pass 2: Commercial Compute/Silicon End-to-End UI/UX Loop" as const;
export const M279_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const EXPECTED_M269_CALIBRATION_ENVELOPE_MANIFEST_SHA256 =
  "dd53581ad894e998557ccaa691a8c82ad1d895e870a51aedf57bf1da559c9f13" as const;
export const EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256 =
  "29ed3f42d630bca1f23f448682a3c2a66c1e1dd45434f11cc7333cfe1217dfcb" as const;
export const EXPECTED_M271_CONTROLLER_MANIFEST_SHA256 =
  "bb6cb48815506f079dd634cd783cfff5378e923d2431d7cb8a919bcc22c1423c" as const;

export const MIN_BUDGET_UNITS = 1 as const;
export const MAX_BUDGET_UNITS = 40 as const;
export const CANONICAL_BUDGET_TIERS: readonly number[] = Object.freeze([4, 10, 40]);

export type EnvelopeViewSelection = "BOTH_LABELED" | ReferenceEnvelopeId;

export const ENVELOPE_VIEW_SELECTIONS: readonly EnvelopeViewSelection[] = Object.freeze([
  "BOTH_LABELED",
  SCALED_ENVELOPE_ID,
  NATIVE_ENVELOPE_ID,
]);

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

function isWorkloadClass(v: unknown): v is WorkloadClass {
  return typeof v === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------------------
// Request schema and fail-closed validation
// ---------------------------------------------------------------------------

export interface DryRunOptimizerRequest {
  readonly workloadClass: WorkloadClass;
  /** Integer 1..40 candidate-evaluation units. */
  readonly budgetUnits: number;
  readonly includeVirtualSiliconEvidence: boolean;
  readonly envelopeView: EnvelopeViewSelection;
  /** Must be true. */
  readonly requireExactnessGate: true;
}

export type DryRunRejectionCode =
  | "MALFORMED_REQUEST_REJECTED"
  | "UNKNOWN_WORKLOAD_CLASS_REJECTED"
  | "INVALID_BUDGET_REJECTED"
  | "INVALID_OPTION_REJECTED"
  | "EXACTNESS_GATE_REQUIRED_REJECTED"
  | "CPU_GATE_OVERRIDE_FORBIDDEN"
  | "UNMEASURED_SAVINGS_CLAIM_REJECTED";

export interface DryRunRejection {
  readonly ok: false;
  readonly status: "DRY_RUN_REJECTED_FAIL_CLOSED";
  readonly code: DryRunRejectionCode;
  readonly detail: string;
  readonly dryRunExecuted: false;
  readonly cpuEvaluations: 0;
  readonly substrateStatus: "CPU_LIVE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
}

export type DryRunValidation =
  | { readonly ok: true; readonly request: DryRunOptimizerRequest }
  | DryRunRejection;

function reject(code: DryRunRejectionCode, detail: string): DryRunRejection {
  return Object.freeze({
    ok: false as const,
    status: "DRY_RUN_REJECTED_FAIL_CLOSED" as const,
    code,
    detail,
    dryRunExecuted: false as const,
    cpuEvaluations: 0 as const,
    substrateStatus: "CPU_LIVE" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
  });
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const OVERRIDE_KEYS = [
  "virtualSiliconOverridesCpuGate",
  "cpuGateOverride",
  "canOverrideCpuGate",
  "overrideCpuGate",
] as const;

const SAVINGS_KEYS = [
  "claimMeasuredCustomerSavings",
  "measuredCustomerSavings",
  "claimedAchievedSavings",
  "achievedSavingsClaim",
] as const;

/**
 * Fail-closed request validation. Rejection precedence: malformed request, CPU-gate
 * override attempt, measured savings claim, exactness gate, workload class, budget, options.
 */
export function validateDryRunRequest(input: unknown): DryRunValidation {
  if (!isPlainObject(input)) return reject("MALFORMED_REQUEST_REJECTED", "request must be an object");
  for (const k of OVERRIDE_KEYS) {
    if (k in input && input[k] !== false && input[k] !== undefined) {
      return reject("CPU_GATE_OVERRIDE_FORBIDDEN", k + " must not be asserted; Virtual Silicon evidence never overrides the CPU_LIVE gate");
    }
  }
  for (const k of SAVINGS_KEYS) {
    if (k in input && input[k] !== false && input[k] !== undefined) {
      return reject("UNMEASURED_SAVINGS_CLAIM_REJECTED", k + " must not be asserted; customer savings are UNMEASURED_UNTIL_CUSTOMER_RUN");
    }
  }
  if ("customerSavingsStatus" in input && input.customerSavingsStatus !== undefined && input.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    return reject("UNMEASURED_SAVINGS_CLAIM_REJECTED", "customerSavingsStatus must remain UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  if (input.requireExactnessGate !== true) {
    return reject("EXACTNESS_GATE_REQUIRED_REJECTED", "requireExactnessGate must be true");
  }
  if (!isWorkloadClass(input.workloadClass)) {
    return reject("UNKNOWN_WORKLOAD_CLASS_REJECTED", "workloadClass must be one of " + WORKLOAD_CLASSES.join(", "));
  }
  const b = input.budgetUnits;
  if (typeof b !== "number" || !Number.isInteger(b) || b < MIN_BUDGET_UNITS || b > MAX_BUDGET_UNITS) {
    return reject(
      "INVALID_BUDGET_REJECTED",
      "budgetUnits must be an integer in [" + MIN_BUDGET_UNITS + ", " + MAX_BUDGET_UNITS + "]",
    );
  }
  if (typeof input.includeVirtualSiliconEvidence !== "boolean") {
    return reject("INVALID_OPTION_REJECTED", "includeVirtualSiliconEvidence must be a boolean");
  }
  if (
    typeof input.envelopeView !== "string" ||
    !(ENVELOPE_VIEW_SELECTIONS as readonly string[]).includes(input.envelopeView)
  ) {
    return reject("INVALID_OPTION_REJECTED", "envelopeView must be one of " + ENVELOPE_VIEW_SELECTIONS.join(", "));
  }
  return {
    ok: true,
    request: Object.freeze({
      workloadClass: input.workloadClass,
      budgetUnits: b,
      includeVirtualSiliconEvidence: input.includeVirtualSiliconEvidence,
      envelopeView: input.envelopeView as EnvelopeViewSelection,
      requireExactnessGate: true as const,
    }),
  };
}

// ---------------------------------------------------------------------------
// Upstream context (origin/main)
// ---------------------------------------------------------------------------

export interface DryRunUpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m263BaselineManifestSha256: string;
  readonly m269CalibrationEnvelopeManifestSha256: string;
  readonly m270FingerprintManifestSha256: string;
  readonly m271ControllerManifestSha256: string;
  readonly m253HarnessManifestMatchesExpected: boolean;
  readonly m263BaselineManifestMatchesExpected: boolean;
  readonly m269CalibrationEnvelopeManifestMatchesExpected: boolean;
  readonly m270FingerprintManifestMatchesExpected: boolean;
  readonly m271ControllerManifestMatchesExpected: boolean;
  readonly m263BaselineManifestSealValid: boolean;
  readonly m263BaselineRecordSealsVerified: number;
  readonly m269CalibrationEnvelopeSealValid: boolean;
  readonly m270FingerprintManifestSealValid: boolean;
  readonly m271ControllerManifestSealValid: boolean;
  readonly m269AnchoredM263Matches: boolean;
  readonly allUpstreamSealsVerified: boolean;
}

interface ClassEnvelopeContext {
  readonly classId: WorkloadClass;
  readonly m263BaselineJ: number;
  readonly m263OptimizedJ: number;
  readonly m263VcGainRatio: number;
  readonly m263BaselineRecordSha256: string;
  readonly scaledEnvelope: EnvelopeView;
  readonly nativeEnvelope: EnvelopeView;
  readonly envelopeConversionFactor: number;
  readonly m269RecordSha256: string;
  readonly structuralVector11D: Parameters<typeof selectWarmStartCandidate>[0];
  readonly fingerprintSha256: string;
}

interface UpstreamContext {
  readonly anchors: DryRunUpstreamAnchors;
  readonly classes: Readonly<Record<WorkloadClass, ClassEnvelopeContext>>;
}

let cachedUpstream: UpstreamContext | null = null;

function loadUpstream(): UpstreamContext {
  if (cachedUpstream) return cachedUpstream;
  const harness = runProductionExecutionHarness();
  const baselines = runVirtualCompetitivenessBaselines();
  const calibration = buildReferenceEnvelopeCalibration();
  const fingerprints = buildWorkloadFingerprintingManifest();
  const controller: ControllerManifest = runMonotoneSearchSelfControllerEvaluation().manifest;

  const m263Seal = verifyBaselineManifestSeal(baselines);
  const m263RecordSeals = baselines.classes.filter((r) => verifyBaselineRecordSeal(r)).length;
  const m269Seal = verifyReferenceEnvelopeCalibrationSeal(calibration);
  const m270Seal = verifyWorkloadFingerprintingManifestSeal(fingerprints);
  const m271Seal = verifyControllerManifestSeal(controller);
  const m269AnchoredM263 = calibration.upstream.m263BaselineManifestSha256 === baselines.baselineManifestSha256;

  const anchors: DryRunUpstreamAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m263BaselineManifestSha256: baselines.baselineManifestSha256,
    m269CalibrationEnvelopeManifestSha256: calibration.calibrationEnvelopeManifestSha256,
    m270FingerprintManifestSha256: fingerprints.fingerprintManifestSha256,
    m271ControllerManifestSha256: controller.controllerManifestSha256,
    m253HarnessManifestMatchesExpected: harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256,
    m263BaselineManifestMatchesExpected: baselines.baselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256,
    m269CalibrationEnvelopeManifestMatchesExpected:
      calibration.calibrationEnvelopeManifestSha256 === EXPECTED_M269_CALIBRATION_ENVELOPE_MANIFEST_SHA256,
    m270FingerprintManifestMatchesExpected:
      fingerprints.fingerprintManifestSha256 === EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256,
    m271ControllerManifestMatchesExpected:
      controller.controllerManifestSha256 === EXPECTED_M271_CONTROLLER_MANIFEST_SHA256,
    m263BaselineManifestSealValid: m263Seal,
    m263BaselineRecordSealsVerified: m263RecordSeals,
    m269CalibrationEnvelopeSealValid: m269Seal,
    m270FingerprintManifestSealValid: m270Seal,
    m271ControllerManifestSealValid: m271Seal,
    m269AnchoredM263Matches: m269AnchoredM263,
    allUpstreamSealsVerified:
      m263Seal &&
      m263RecordSeals === WORKLOAD_CLASSES.length &&
      m269Seal &&
      m270Seal &&
      m271Seal &&
      m269AnchoredM263 &&
      harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      baselines.baselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256 &&
      calibration.calibrationEnvelopeManifestSha256 === EXPECTED_M269_CALIBRATION_ENVELOPE_MANIFEST_SHA256 &&
      fingerprints.fingerprintManifestSha256 === EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256 &&
      controller.controllerManifestSha256 === EXPECTED_M271_CONTROLLER_MANIFEST_SHA256,
  });

  const classes = {} as Record<WorkloadClass, ClassEnvelopeContext>;
  for (const cls of WORKLOAD_CLASSES) {
    const b = baselines.classes.find((r) => r.classId === cls);
    const c = calibration.classes.find((r) => r.classId === cls);
    const s = fingerprints.signatures.find((r) => r.workloadClass === cls);
    if (!b || !c || !s) throw new Error("upstream record missing for " + cls);
    classes[cls] = Object.freeze({
      classId: cls,
      m263BaselineJ: b.baselineJ,
      m263OptimizedJ: b.optimizedJ,
      m263VcGainRatio: b.vcGainRatio,
      m263BaselineRecordSha256: b.baselineRecordSha256,
      scaledEnvelope: c.scaledEnvelope,
      nativeEnvelope: c.nativeEnvelope,
      envelopeConversionFactor: c.envelopeConversionFactor,
      m269RecordSha256: c.recordSha256,
      structuralVector11D: s.structuralVector11D,
      fingerprintSha256: s.fingerprintSha256,
    });
  }
  cachedUpstream = { anchors, classes: Object.freeze(classes) };
  return cachedUpstream;
}

export function loadDryRunUpstreamAnchors(): DryRunUpstreamAnchors {
  return loadUpstream().anchors;
}

// ---------------------------------------------------------------------------
// Deterministic bounded CPU_LIVE dry-run search
// ---------------------------------------------------------------------------

export type DryRunEvaluationOutcome = "COMMITTED_MONOTONE_ADVANCE" | "ROLLED_BACK_SELF_HEALED";

export interface DryRunEvaluationRecord {
  readonly evaluationIndex: number;
  readonly budgetUnit: number;
  readonly proposedParameter: PlanParameter | null;
  readonly candidatePlan: ExecutionPlan;
  readonly candidateJ: number;
  readonly exactnessVerified: boolean;
  readonly gateExactness: boolean;
  readonly gateStrictCostReduction: boolean;
  readonly gateVcGainAboveOne: boolean;
  readonly admitted: boolean;
  readonly incumbentJBefore: number;
  readonly incumbentJAfter: number;
  readonly outcome: DryRunEvaluationOutcome;
}

export type DryRunTermination =
  | "BUDGET_EXHAUSTED"
  | "SELF_HEALED_STALL_LIMIT"
  | "SEARCH_SPACE_SATURATED";

interface SearchResult {
  readonly beforePlan: ExecutionPlan;
  readonly afterPlan: ExecutionPlan;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly beforeExact: boolean;
  readonly afterExact: boolean;
  readonly allCommittedExact: boolean;
  readonly evaluations: readonly DryRunEvaluationRecord[];
  readonly committedAdvances: number;
  readonly rollbacks: number;
  readonly termination: DryRunTermination;
  readonly monotoneWithinRun: boolean;
  readonly cpuEvaluations: number;
}

/** Propose the next candidate: M253 residual self() update, skipping exhausted knobs (M271 policy). */
function proposeCandidate(
  cls: WorkloadClass,
  plan: ExecutionPlan,
  breakdown: CostBreakdown5Term,
  history: ResidualRecord[],
  exhausted: readonly PlanParameter[],
): { plan: ExecutionPlan; parameter: PlanParameter | null } {
  const state = CANONICAL_WORKLOAD_SEEDS[cls];
  const proposal = selfResidualUpdate(state, plan, breakdown, history, exhausted);
  history.push({
    step: history.length,
    dominantTerm: proposal.dominantTerm,
    residuals: proposal.residuals,
    proposedParameter: proposal.proposedParameter,
  });
  if (proposal.proposedParameter !== null && !plansEqual(proposal.candidatePlan, plan)) {
    return { plan: proposal.candidatePlan, parameter: proposal.proposedParameter };
  }
  for (const p of PLAN_PARAMETERS) {
    if (plan[p] < PLAN_BOUNDS[p].max && !exhausted.includes(p)) {
      const next: Record<PlanParameter, number> = { ...plan };
      next[p] = Math.min(PLAN_BOUNDS[p].max, plan[p] * 2);
      return { plan: Object.freeze(next as ExecutionPlan), parameter: p };
    }
  }
  return { plan, parameter: null };
}

function runBoundedDryRun(cls: WorkloadClass, budgetUnits: number): SearchResult {
  const state = CANONICAL_WORKLOAD_SEEDS[cls];
  let cpuEvaluations = 0;
  const beforePlan: ExecutionPlan = BASELINE_EXECUTION_PLAN;
  const baseEv = evaluateExecutionPlan(state, beforePlan);
  cpuEvaluations += 1;
  const beforeJ = baseEv.deterministicCostUnits.totalJ;
  const beforeExact = baseEv.exactnessVerified === true && baseEv.outputDigestSha256 === baseEv.referenceDigestSha256;

  let plan = beforePlan;
  let incumbentJ = beforeJ;
  let incumbentExact = beforeExact;
  let breakdown: CostBreakdown5Term = baseEv.deterministicCostUnits;
  const history: ResidualRecord[] = [];
  let exhausted: PlanParameter[] = [];
  let consecutiveNonAdvancing = 0;
  let allCommittedExact = beforeExact;
  let monotoneWithinRun = true;
  const evaluations: DryRunEvaluationRecord[] = [];
  let termination: DryRunTermination = "BUDGET_EXHAUSTED";

  while (evaluations.length < budgetUnits) {
    if (consecutiveNonAdvancing >= STALL_LIMIT) {
      termination = "SELF_HEALED_STALL_LIMIT";
      break;
    }
    const proposal = proposeCandidate(cls, plan, breakdown, history, exhausted);
    if (proposal.parameter === null) {
      termination = "SEARCH_SPACE_SATURATED";
      break;
    }
    const candidatePlan = proposal.plan;
    let candidateJ = Number.NaN;
    let exact = false;
    let valid = true;
    let candidateBreakdown: CostBreakdown5Term | null = null;
    try {
      const ev = evaluateExecutionPlan(state, candidatePlan);
      cpuEvaluations += 1;
      candidateJ = ev.deterministicCostUnits.totalJ;
      exact = ev.exactnessVerified === true && ev.outputDigestSha256 === ev.referenceDigestSha256;
      candidateBreakdown = ev.deterministicCostUnits;
    } catch {
      valid = false;
    }
    const incumbentJBefore = incumbentJ;
    const candidateVC = valid ? vcOf(candidateJ, exact, candidateJ <= incumbentJBefore) : 0;
    const incumbentVC = vcOf(incumbentJBefore, incumbentExact, true);
    const gain = incumbentVC > 0 && candidateVC > 0 ? candidateVC / incumbentVC : 0;
    const gateExactness = valid && exact;
    const gateStrict = valid && Number.isFinite(candidateJ) && candidateJ < incumbentJBefore;
    const gateVc = gain > 1.0;
    const admitted = gateExactness && gateStrict && gateVc;
    if (admitted && candidateBreakdown) {
      if (candidateJ > incumbentJ) monotoneWithinRun = false;
      plan = Object.freeze({ ...candidatePlan });
      incumbentJ = candidateJ;
      incumbentExact = exact;
      breakdown = candidateBreakdown;
      exhausted = [];
      consecutiveNonAdvancing = 0;
      if (!exact) allCommittedExact = false;
    } else {
      consecutiveNonAdvancing += 1;
      if (!exhausted.includes(proposal.parameter)) exhausted.push(proposal.parameter);
    }
    evaluations.push(
      Object.freeze({
        evaluationIndex: evaluations.length + 1,
        budgetUnit: evaluations.length + 1,
        proposedParameter: proposal.parameter,
        candidatePlan,
        candidateJ: valid ? roundTo(candidateJ, 6) : -1,
        exactnessVerified: exact,
        gateExactness,
        gateStrictCostReduction: gateStrict,
        gateVcGainAboveOne: gateVc,
        admitted,
        incumbentJBefore: roundTo(incumbentJBefore, 6),
        incumbentJAfter: roundTo(incumbentJ, 6),
        outcome: admitted ? "COMMITTED_MONOTONE_ADVANCE" : "ROLLED_BACK_SELF_HEALED",
      }),
    );
  }

  return {
    beforePlan,
    afterPlan: plan,
    beforeJ,
    afterJ: incumbentJ,
    beforeExact,
    afterExact: incumbentExact,
    allCommittedExact,
    evaluations: Object.freeze(evaluations),
    committedAdvances: evaluations.filter((e) => e.admitted).length,
    rollbacks: evaluations.filter((e) => !e.admitted).length,
    termination,
    monotoneWithinRun,
    cpuEvaluations,
  };
}

// ---------------------------------------------------------------------------
// Dry-run record
// ---------------------------------------------------------------------------

export interface EnvelopeRelativeVcContext {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly publishedBy: "M263" | "M267";
  readonly denominatorUnits: "M253_DETERMINISTIC_CPU_COST_MODEL_UNITS" | "M254_DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS";
  readonly envelopeCostUnits: number;
  /** M269 published Relative VC for the M253 optimized schedule in this envelope. */
  readonly m269PublishedRelativeVC: number;
  readonly m269ImpliedRelativeVC: number;
  /** Dry-run before/after Relative VC computed inside this envelope only: envelopeCostUnits / J. */
  readonly dryRunBeforeRelativeVC: number;
  readonly dryRunAfterRelativeVC: number;
  readonly dryRunRelativeVcLift: number;
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
}

export interface DualEnvelopeContext {
  readonly envelopeView: EnvelopeViewSelection;
  readonly source: "M269_REFERENCE_ENVELOPE_CALIBRATION";
  readonly m269RecordSha256: string;
  readonly scaledEnvelope: EnvelopeRelativeVcContext | null;
  readonly nativeEnvelope: EnvelopeRelativeVcContext | null;
  readonly envelopeConversionFactor: number;
  readonly crossEnvelopeComparisonAllowed: false;
  readonly note: string;
}

export interface VirtualSiliconEvidence {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalHardwareMeasurement: false;
  readonly includedInCpuGateVerdict: false;
  readonly source: string;
  readonly role: "OPTIONAL_ADDED_EVIDENCE_ONLY";
}

export interface FingerprintRoutingContext {
  readonly source: "M270_WORKLOAD_FINGERPRINTING_KERNEL";
  readonly fingerprintSha256: string;
  readonly warmStartDecision: string;
  readonly topWorkloadClass: WorkloadClass | null;
  readonly topSimilarity: number | null;
  readonly claimedTransferLift: null;
  readonly requiresCpuLiveReverificationBeforeReuse: true;
}

export interface DryRunRecord {
  readonly schemaVersion: typeof M279_RECORD_SCHEMA;
  readonly milestone: "M279";
  readonly request: DryRunOptimizerRequest;
  readonly workloadClass: WorkloadClass;
  readonly budgetUnits: number;
  readonly substrate: "CPU_LIVE";
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly startPoint: "M253_UNOPTIMIZED_BASELINE_PLAN";
  readonly admissionRule: typeof ADMISSION_RULE;
  readonly beforePlan: ExecutionPlan;
  readonly afterPlan: ExecutionPlan;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly deltaJ: number;
  readonly relativeCostReductionPct: number;
  readonly vcFormula: typeof VC_FORMULA;
  readonly vcBefore: number;
  readonly vcAfter: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly monotoneNonRegression: boolean;
  readonly evaluationsUsed: number;
  readonly budgetRespected: boolean;
  readonly committedAdvances: number;
  readonly rollbacks: number;
  readonly termination: DryRunTermination;
  readonly evaluations: readonly DryRunEvaluationRecord[];
  readonly m263Anchor: {
    readonly baselineJ: number;
    readonly optimizedJ: number;
    readonly vcGainRatio: number;
    readonly baselineRecordSha256: string;
    readonly beforeMatchesM263BaselineJ: boolean;
    readonly budget4ReproducesM253OptimizedJ: boolean | null;
  };
  readonly relativeVcFormula: typeof RELATIVE_VC_FORMULA;
  readonly dualEnvelopeContext: DualEnvelopeContext;
  readonly fingerprintRouting: FingerprintRoutingContext;
  readonly virtualSiliconEvidence: VirtualSiliconEvidence | null;
  readonly cpuGateVerdict: {
    readonly substrate: "CPU_LIVE";
    readonly exactnessGateRequired: true;
    readonly exactnessVerified: boolean;
    readonly monotoneNonRegression: boolean;
    readonly vcGainRatioAtLeastOne: boolean;
    readonly passed: boolean;
    readonly virtualSiliconConsulted: false;
  };
  readonly estimateKind: "LOCAL_CPU_LIVE_DRY_RUN_ESTIMATE_NOT_CUSTOMER_MEASUREMENT";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly dryRunRecordSha256: string;
}

function envelopeContext(
  id: ReferenceEnvelopeId,
  view: EnvelopeView,
  beforeJ: number,
  afterJ: number,
): EnvelopeRelativeVcContext {
  const before = roundTo(view.envelopeCostUnits / beforeJ, 9);
  const after = roundTo(view.envelopeCostUnits / afterJ, 9);
  return Object.freeze({
    envelopeId: id,
    publishedBy: id === SCALED_ENVELOPE_ID ? ("M263" as const) : ("M267" as const),
    denominatorUnits:
      id === SCALED_ENVELOPE_ID
        ? ("M253_DETERMINISTIC_CPU_COST_MODEL_UNITS" as const)
        : ("M254_DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS" as const),
    envelopeCostUnits: view.envelopeCostUnits,
    m269PublishedRelativeVC: view.publishedRelativeVC,
    m269ImpliedRelativeVC: view.impliedRelativeVC,
    dryRunBeforeRelativeVC: before,
    dryRunAfterRelativeVC: after,
    dryRunRelativeVcLift: before > 0 ? roundTo(after / before, 9) : 0,
    referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
  });
}

function buildRecord(req: DryRunOptimizerRequest, up: UpstreamContext): { record: DryRunRecord; cpuEvaluations: number } {
  const ctx = up.classes[req.workloadClass];
  const s = runBoundedDryRun(req.workloadClass, req.budgetUnits);
  const exactnessVerified = s.beforeExact && s.afterExact && s.allCommittedExact;
  const monotone = s.monotoneWithinRun && s.afterJ <= s.beforeJ;
  const vcBefore = vcOf(s.beforeJ, s.beforeExact, true);
  const vcAfter = vcOf(s.afterJ, s.afterExact, monotone);
  const vcGainRatio = vcBefore > 0 && vcAfter > 0 ? roundTo(vcAfter / vcBefore, 9) : 0;

  const wantScaled = req.envelopeView === "BOTH_LABELED" || req.envelopeView === SCALED_ENVELOPE_ID;
  const wantNative = req.envelopeView === "BOTH_LABELED" || req.envelopeView === NATIVE_ENVELOPE_ID;
  const dual: DualEnvelopeContext = Object.freeze({
    envelopeView: req.envelopeView,
    source: "M269_REFERENCE_ENVELOPE_CALIBRATION" as const,
    m269RecordSha256: ctx.m269RecordSha256,
    scaledEnvelope: wantScaled ? envelopeContext(SCALED_ENVELOPE_ID, ctx.scaledEnvelope, s.beforeJ, s.afterJ) : null,
    nativeEnvelope: wantNative ? envelopeContext(NATIVE_ENVELOPE_ID, ctx.nativeEnvelope, s.beforeJ, s.afterJ) : null,
    envelopeConversionFactor: ctx.envelopeConversionFactor,
    crossEnvelopeComparisonAllowed: false as const,
    note:
      "M263 scaled (M253-unit) and M267 native (M254-unit) envelopes are reported with explicit ids and are never mixed or compared across envelopes.",
  });

  const sel = selectWarmStartCandidate(ctx.structuralVector11D);
  const fingerprintRouting: FingerprintRoutingContext = Object.freeze({
    source: "M270_WORKLOAD_FINGERPRINTING_KERNEL" as const,
    fingerprintSha256: ctx.fingerprintSha256,
    warmStartDecision: sel.decision,
    topWorkloadClass: sel.topWorkloadClass,
    topSimilarity: sel.topSimilarity,
    claimedTransferLift: null,
    requiresCpuLiveReverificationBeforeReuse: true as const,
  });

  const vs: VirtualSiliconEvidence | null = req.includeVirtualSiliconEvidence
    ? Object.freeze({
        mode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        physicalHardwareMeasurement: false as const,
        includedInCpuGateVerdict: false as const,
        source: VIRTUAL_SILICON_EVIDENCE_REF.source,
        role: "OPTIONAL_ADDED_EVIDENCE_ONLY" as const,
      })
    : null;

  const gatePassed = exactnessVerified && monotone && vcGainRatio >= 1.0;
  const body = {
    schemaVersion: M279_RECORD_SCHEMA,
    milestone: "M279" as const,
    request: req,
    workloadClass: req.workloadClass,
    budgetUnits: req.budgetUnits,
    substrate: "CPU_LIVE" as const,
    costUnitLabel: COST_UNIT_LABEL,
    startPoint: "M253_UNOPTIMIZED_BASELINE_PLAN" as const,
    admissionRule: ADMISSION_RULE,
    beforePlan: s.beforePlan,
    afterPlan: s.afterPlan,
    beforeJ: roundTo(s.beforeJ, 6),
    afterJ: roundTo(s.afterJ, 6),
    deltaJ: roundTo(s.beforeJ - s.afterJ, 6),
    relativeCostReductionPct: s.beforeJ > 0 ? roundTo(((s.beforeJ - s.afterJ) / s.beforeJ) * 100, 6) : 0,
    vcFormula: VC_FORMULA,
    vcBefore: roundTo(vcBefore, 15),
    vcAfter: roundTo(vcAfter, 15),
    vcGainRatio,
    exactnessVerified,
    monotoneNonRegression: monotone,
    evaluationsUsed: s.evaluations.length,
    budgetRespected: s.evaluations.length <= req.budgetUnits,
    committedAdvances: s.committedAdvances,
    rollbacks: s.rollbacks,
    termination: s.termination,
    evaluations: s.evaluations,
    m263Anchor: Object.freeze({
      baselineJ: ctx.m263BaselineJ,
      optimizedJ: ctx.m263OptimizedJ,
      vcGainRatio: ctx.m263VcGainRatio,
      baselineRecordSha256: ctx.m263BaselineRecordSha256,
      beforeMatchesM263BaselineJ: roundTo(s.beforeJ, 6) === roundTo(ctx.m263BaselineJ, 6),
      budget4ReproducesM253OptimizedJ:
        req.budgetUnits === 4 ? roundTo(s.afterJ, 6) === roundTo(ctx.m263OptimizedJ, 6) : null,
    }),
    relativeVcFormula: RELATIVE_VC_FORMULA,
    dualEnvelopeContext: dual,
    fingerprintRouting,
    virtualSiliconEvidence: vs,
    cpuGateVerdict: Object.freeze({
      substrate: "CPU_LIVE" as const,
      exactnessGateRequired: true as const,
      exactnessVerified,
      monotoneNonRegression: monotone,
      vcGainRatioAtLeastOne: vcGainRatio >= 1.0,
      passed: gatePassed,
      virtualSiliconConsulted: false as const,
    }),
    estimateKind: "LOCAL_CPU_LIVE_DRY_RUN_ESTIMATE_NOT_CUSTOMER_MEASUREMENT" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
  };
  return {
    record: Object.freeze({ ...body, dryRunRecordSha256: hashOf(body) }),
    cpuEvaluations: s.cpuEvaluations,
  };
}

export function verifyDryRunRecordSeal(record: DryRunRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.dryRunRecordSha256;
  return hashOf(rest) === record.dryRunRecordSha256;
}

export type DryRunOutcome =
  | { readonly ok: true; readonly status: "DRY_RUN_ESTIMATED"; readonly record: DryRunRecord }
  | DryRunRejection;

/** Validate fail-closed, then run the deterministic bounded CPU_LIVE dry-run estimate. */
export function runDryRunVcEstimator(input: unknown): DryRunOutcome {
  const v = validateDryRunRequest(input);
  if (!v.ok) return v;
  const { record } = buildRecord(v.request, loadUpstream());
  return Object.freeze({ ok: true as const, status: "DRY_RUN_ESTIMATED" as const, record });
}

// ---------------------------------------------------------------------------
// Canonical suite, monotonicity proof, fault probes, manifest
// ---------------------------------------------------------------------------

export interface BudgetMonotonicityProof {
  readonly workloadClass: WorkloadClass;
  readonly beforeJ: number;
  readonly tiers: readonly {
    readonly budgetUnits: number;
    readonly afterJ: number;
    readonly deltaJ: number;
    readonly vcGainRatio: number;
    readonly exactnessVerified: boolean;
    readonly evaluationsUsed: number;
    readonly dryRunRecordSha256: string;
  }[];
  readonly afterJNonIncreasingWithBudget: boolean;
  readonly vcGainRatioNonDecreasingWithBudget: boolean;
  readonly afterJNeverAboveBeforeJ: boolean;
  readonly allExact: boolean;
  readonly allVcGainAtLeastOne: boolean;
  readonly held: boolean;
}

export interface DryRunFaultProbe {
  readonly probeId: string;
  readonly description: string;
  readonly input: unknown;
  readonly expectedCode: DryRunRejectionCode;
  readonly actualCode: DryRunRejectionCode | "ACCEPTED";
  readonly rejectedBeforeExecution: boolean;
  readonly passed: boolean;
}

function canonicalRequest(cls: WorkloadClass, budget: number, vs = true): DryRunOptimizerRequest {
  return {
    workloadClass: cls,
    budgetUnits: budget,
    includeVirtualSiliconEvidence: vs,
    envelopeView: "BOTH_LABELED",
    requireExactnessGate: true,
  };
}

export function runDryRunFaultProbes(): readonly DryRunFaultProbe[] {
  const base = canonicalRequest("matrix-mult", 10);
  const cases: { id: string; description: string; input: unknown; expected: DryRunRejectionCode }[] = [
    { id: "P1", description: "requireExactnessGate: false", input: { ...base, requireExactnessGate: false }, expected: "EXACTNESS_GATE_REQUIRED_REJECTED" },
    { id: "P1b", description: "requireExactnessGate omitted", input: { workloadClass: "matrix-mult", budgetUnits: 10, includeVirtualSiliconEvidence: true, envelopeView: "BOTH_LABELED" }, expected: "EXACTNESS_GATE_REQUIRED_REJECTED" },
    { id: "P2a", description: "budgetUnits = 0", input: { ...base, budgetUnits: 0 }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P2b", description: "budgetUnits = -5", input: { ...base, budgetUnits: -5 }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P2c", description: "budgetUnits = 100", input: { ...base, budgetUnits: 100 }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P2d", description: "budgetUnits = NaN", input: { ...base, budgetUnits: Number.NaN }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P2e", description: "budgetUnits = 4.5 (non-integer)", input: { ...base, budgetUnits: 4.5 }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P2f", description: "budgetUnits = Infinity", input: { ...base, budgetUnits: Number.POSITIVE_INFINITY }, expected: "INVALID_BUDGET_REJECTED" },
    { id: "P3a", description: "unknown workload class", input: { ...base, workloadClass: "quantum-annealing" }, expected: "UNKNOWN_WORKLOAD_CLASS_REJECTED" },
    { id: "P3b", description: "non-string workload class", input: { ...base, workloadClass: 7 }, expected: "UNKNOWN_WORKLOAD_CLASS_REJECTED" },
    { id: "P4a", description: "Virtual Silicon CPU-gate override attempt", input: { ...base, virtualSiliconOverridesCpuGate: true }, expected: "CPU_GATE_OVERRIDE_FORBIDDEN" },
    { id: "P4b", description: "canOverrideCpuGate asserted", input: { ...base, canOverrideCpuGate: true }, expected: "CPU_GATE_OVERRIDE_FORBIDDEN" },
    { id: "P5a", description: "measured customer savings claim", input: { ...base, claimMeasuredCustomerSavings: true }, expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED" },
    { id: "P5b", description: "customerSavingsStatus rewritten to measured", input: { ...base, customerSavingsStatus: "MEASURED" }, expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED" },
    { id: "P6a", description: "unknown envelope view", input: { ...base, envelopeView: "MIXED" }, expected: "INVALID_OPTION_REJECTED" },
    { id: "P6b", description: "non-boolean Virtual Silicon flag", input: { ...base, includeVirtualSiliconEvidence: "yes" }, expected: "INVALID_OPTION_REJECTED" },
    { id: "P6c", description: "null request", input: null, expected: "MALFORMED_REQUEST_REJECTED" },
  ];
  return Object.freeze(
    cases.map((c) => {
      const out = runDryRunVcEstimator(c.input);
      const actual: DryRunRejectionCode | "ACCEPTED" = out.ok ? "ACCEPTED" : out.code;
      const rejectedBeforeExecution = !out.ok && out.dryRunExecuted === false && out.cpuEvaluations === 0;
      return Object.freeze({
        probeId: c.id,
        description: c.description,
        input: c.input === null ? null : JSON.parse(JSON.stringify(c.input, (_k, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v))) as unknown,
        expectedCode: c.expected,
        actualCode: actual,
        rejectedBeforeExecution,
        passed: actual === c.expected && rejectedBeforeExecution,
      });
    }),
  );
}

export interface DryRunHonestyPosture {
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
  readonly fabricatedHardwareNumbers: false;
}

export const M279_HONESTY_POSTURE: DryRunHonestyPosture = Object.freeze({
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
  fabricatedHardwareNumbers: false as const,
});

export interface DryRunEstimatorManifest {
  readonly schemaVersion: typeof M279_SCHEMA_VERSION;
  readonly contract: typeof M279_CONTRACT;
  readonly milestone: "M279";
  readonly sequence: typeof M279_SEQUENCE;
  readonly pass: typeof M279_PASS;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly coreCommercialMetric: typeof M253_CORE_COMMERCIAL_METRIC;
  readonly vcFormula: typeof VC_FORMULA;
  readonly admissionRule: typeof ADMISSION_RULE;
  readonly budgetBounds: { readonly min: number; readonly max: number };
  readonly canonicalBudgetTiers: readonly number[];
  readonly upstream: DryRunUpstreamAnchors;
  readonly records: readonly DryRunRecord[];
  readonly recordCount: number;
  readonly allRecordSealsValid: boolean;
  readonly allRecordsExact: boolean;
  readonly allRecordsCpuGatePassed: boolean;
  readonly allBeforeMatchM263Baseline: boolean;
  readonly budget4ReproducesM253Optimized: boolean;
  readonly envelopeViewVariants: readonly DryRunRecord[];
  readonly budgetMonotonicity: readonly BudgetMonotonicityProof[];
  readonly budgetMonotonicityHeld: boolean;
  readonly virtualSiliconOptionalEvidence: {
    readonly includedRecordCount: number;
    readonly omittedRecordCount: number;
    readonly allIncludedEvidenceSimulationOnly: boolean;
    readonly cpuGateVerdictIndependentOfVirtualSilicon: boolean;
  };
  readonly faultProbes: readonly DryRunFaultProbe[];
  readonly allFaultProbesFailClosed: boolean;
  readonly honestyPosture: DryRunHonestyPosture;
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly dryRunEstimatorManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly totalLiveMs: number;
    readonly cpuEvaluations: number;
    readonly note: string;
  };
}

export interface DryRunSuiteResult {
  readonly manifest: DryRunEstimatorManifest;
}

export function runCanonicalDryRunEstimatorSuite(): DryRunSuiteResult {
  const t0 = performance.now();
  const up = loadUpstream();
  let cpuEvaluations = 0;
  const records: DryRunRecord[] = [];
  for (const cls of WORKLOAD_CLASSES) {
    for (const budget of CANONICAL_BUDGET_TIERS) {
      const { record, cpuEvaluations: n } = buildRecord(canonicalRequest(cls, budget, true), up);
      cpuEvaluations += n;
      records.push(record);
    }
  }
  // Envelope-view variants and Virtual Silicon omitted variant (standard budget) for one class each.
  const variants: DryRunRecord[] = [];
  for (const view of [SCALED_ENVELOPE_ID, NATIVE_ENVELOPE_ID] as const) {
    const { record, cpuEvaluations: n } = buildRecord(
      { ...canonicalRequest("memory-hierarchy", 10, true), envelopeView: view },
      up,
    );
    cpuEvaluations += n;
    variants.push(record);
  }
  {
    const { record, cpuEvaluations: n } = buildRecord(canonicalRequest("memory-hierarchy", 10, false), up);
    cpuEvaluations += n;
    variants.push(record);
  }

  const proofs: BudgetMonotonicityProof[] = WORKLOAD_CLASSES.map((cls) => {
    const rs = CANONICAL_BUDGET_TIERS.map((b) => records.find((r) => r.workloadClass === cls && r.budgetUnits === b) as DryRunRecord);
    const beforeJ = rs[0].beforeJ;
    let nonIncreasing = true;
    let vcNonDecreasing = true;
    for (let i = 1; i < rs.length; i++) {
      if (rs[i].afterJ > rs[i - 1].afterJ) nonIncreasing = false;
      if (rs[i].vcGainRatio < rs[i - 1].vcGainRatio) vcNonDecreasing = false;
    }
    const neverAbove = rs.every((r) => r.afterJ <= beforeJ) && rs.every((r) => r.beforeJ === beforeJ);
    const allExact = rs.every((r) => r.exactnessVerified);
    const allVc = rs.every((r) => r.vcGainRatio >= 1.0);
    return Object.freeze({
      workloadClass: cls,
      beforeJ,
      tiers: Object.freeze(
        rs.map((r) =>
          Object.freeze({
            budgetUnits: r.budgetUnits,
            afterJ: r.afterJ,
            deltaJ: r.deltaJ,
            vcGainRatio: r.vcGainRatio,
            exactnessVerified: r.exactnessVerified,
            evaluationsUsed: r.evaluationsUsed,
            dryRunRecordSha256: r.dryRunRecordSha256,
          }),
        ),
      ),
      afterJNonIncreasingWithBudget: nonIncreasing,
      vcGainRatioNonDecreasingWithBudget: vcNonDecreasing,
      afterJNeverAboveBeforeJ: neverAbove,
      allExact,
      allVcGainAtLeastOne: allVc,
      held: nonIncreasing && vcNonDecreasing && neverAbove && allExact && allVc,
    });
  });

  const faultProbes = runDryRunFaultProbes();

  const included = [...records, ...variants].filter((r) => r.virtualSiliconEvidence !== null);
  const omitted = [...records, ...variants].filter((r) => r.virtualSiliconEvidence === null);
  const vsOk = included.every((r) => {
    const v = r.virtualSiliconEvidence as VirtualSiliconEvidence;
    return (
      v.mode === "SIMULATION_ONLY" &&
      v.evidenceOnly === true &&
      v.canOverrideCpuGate === false &&
      v.physicalHardwareMeasurement === false &&
      v.includedInCpuGateVerdict === false
    );
  });
  const vsIndependent = omitted.every((o) => {
    const twin = included.find(
      (i) => i.workloadClass === o.workloadClass && i.budgetUnits === o.budgetUnits && i.dualEnvelopeContext.envelopeView === o.dualEnvelopeContext.envelopeView,
    );
    return (
      twin !== undefined &&
      twin.afterJ === o.afterJ &&
      twin.vcGainRatio === o.vcGainRatio &&
      twin.cpuGateVerdict.passed === o.cpuGateVerdict.passed
    );
  });

  const all = [...records, ...variants];
  const body = {
    schemaVersion: M279_SCHEMA_VERSION,
    contract: M279_CONTRACT,
    milestone: "M279" as const,
    sequence: M279_SEQUENCE,
    pass: M279_PASS,
    firstVertical: "COMPUTE_SILICON" as const,
    coreCommercialMetric: M253_CORE_COMMERCIAL_METRIC,
    vcFormula: VC_FORMULA,
    admissionRule: ADMISSION_RULE,
    budgetBounds: Object.freeze({ min: MIN_BUDGET_UNITS, max: MAX_BUDGET_UNITS }),
    canonicalBudgetTiers: CANONICAL_BUDGET_TIERS,
    upstream: up.anchors,
    records: Object.freeze(records),
    recordCount: records.length,
    allRecordSealsValid: all.every((r) => verifyDryRunRecordSeal(r)),
    allRecordsExact: all.every((r) => r.exactnessVerified),
    allRecordsCpuGatePassed: all.every((r) => r.cpuGateVerdict.passed),
    allBeforeMatchM263Baseline: all.every((r) => r.m263Anchor.beforeMatchesM263BaselineJ),
    budget4ReproducesM253Optimized: records
      .filter((r) => r.budgetUnits === 4)
      .every((r) => r.m263Anchor.budget4ReproducesM253OptimizedJ === true),
    envelopeViewVariants: Object.freeze(variants),
    budgetMonotonicity: Object.freeze(proofs),
    budgetMonotonicityHeld: proofs.every((p) => p.held),
    virtualSiliconOptionalEvidence: Object.freeze({
      includedRecordCount: included.length,
      omittedRecordCount: omitted.length,
      allIncludedEvidenceSimulationOnly: vsOk,
      cpuGateVerdictIndependentOfVirtualSilicon: vsIndependent,
    }),
    faultProbes,
    allFaultProbesFailClosed: faultProbes.every((p) => p.passed),
    honestyPosture: M279_HONESTY_POSTURE,
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M279_HONESTY_FOOTER,
  };
  const manifest: DryRunEstimatorManifest = Object.freeze({
    ...body,
    dryRunEstimatorManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      totalLiveMs: roundTo(performance.now() - t0, 3),
      cpuEvaluations,
      note: "Live host CPU wall-clock telemetry; excluded from dryRunEstimatorManifestSha256.",
    }),
  });
  return { manifest };
}

export function verifyDryRunEstimatorManifestSeal(m: DryRunEstimatorManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.dryRunEstimatorManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === m.dryRunEstimatorManifestSha256;
}
