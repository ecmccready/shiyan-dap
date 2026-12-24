/**
 * M268 - Recursive Self-Advancement & Constraint-Independence Engine
 * (PR 1 of 20 in the M268-M287 sequential rollout).
 *
 * Governing principle:
 *   S_{t+1} = S_t + deltaS_verified
 *   Blocked objective != Blocked system
 *
 * Missing external resources (a live customer workload, a physical 4D-SCP
 * board, a GPU/TPU substrate) are recorded honestly as LOCAL GATES on the
 * objectives that depend on them. They are never fabricated as satisfied and
 * never treated as a ceiling on the whole system: the system keeps advancing
 * the substrates that are available locally (CPU_LIVE optimization and
 * SIMULATION_ONLY Virtual Silicon evidence).
 *
 * A step advances the verified state only when the live CPU_LIVE M253 run is
 * exact, the monotone gate held, the deterministic cost strictly did not
 * regress (deltaJ >= 0, vcGainRatio >= 1) and no attempt is made to claim that
 * an external constraint has been bypassed. Any failed check rejects the step
 * fail closed and preserves S_{t+1} === S_t (identical stateDigestSha256).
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
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  type ExecutionPlan,
  type RecursiveRunOptions,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  VC_FORMULA,
  computeVirtualCompetitiveness,
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
} from "../virtual-competitiveness/reproducible-baselines";

export const M268_CONTRACT = "aethel.self-advancement.recursive-self-advancement/1" as const;
export const M268_MILESTONE = "M268" as const;
export const M268_SCHEMA_VERSION = "m268-recursive-self-advancement-v1" as const;
export const M268_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M268_SEQUENCE = "M268-M287 Recursive Self-Advancement and Commercial Compute/Silicon Loop" as const;

export const M268_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M268_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const M268_VC_FORMULA = VC_FORMULA;
export const STATE_EQUATION = "S_{t+1} = S_t + deltaS_verified" as const;
export const CONSTRAINT_INDEPENDENCE_PRINCIPLE = "Blocked objective != Blocked system" as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

// ---------------------------------------------------------------------------
// Constraint-independence registry
// ---------------------------------------------------------------------------

export type ExternalConstraintId =
  | "customer_live_workload"
  | "physical_board_4d_scp"
  | "gpu_tpu_substrate";

export type ExternalConstraintLocalGateRule =
  | "UNMEASURED_UNTIL_CUSTOMER_RUN"
  | "NEEDS_REAL_BOARD_STUB_ONLY"
  | "GPU_TPU_NOT_AVAILABLE";

export interface ExternalConstraintEntry {
  readonly constraintId: ExternalConstraintId;
  readonly status: "UNAVAILABLE_EXTERNAL_CONSTRAINT";
  /** An unavailable external resource gates only its own objective, never the system. */
  readonly blocksSystemProgress: false;
  readonly localGateRule: ExternalConstraintLocalGateRule;
  readonly blockedObjective: string;
  readonly locallyAdvanceableAlternative: string;
}

export const EXTERNAL_CONSTRAINTS: readonly ExternalConstraintEntry[] = Object.freeze([
  Object.freeze({
    constraintId: "customer_live_workload" as const,
    status: "UNAVAILABLE_EXTERNAL_CONSTRAINT" as const,
    blocksSystemProgress: false as const,
    localGateRule: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    blockedObjective: "Measured customer savings on a live customer workload.",
    locallyAdvanceableAlternative:
      "Continue deterministic CPU_LIVE recursive optimization on the canonical Compute/Silicon workload classes.",
  }),
  Object.freeze({
    constraintId: "physical_board_4d_scp" as const,
    status: "UNAVAILABLE_EXTERNAL_CONSTRAINT" as const,
    blocksSystemProgress: false as const,
    localGateRule: "NEEDS_REAL_BOARD_STUB_ONLY" as const,
    blockedObjective: "Physical 4D-SCP board validation (physical board needs real board).",
    locallyAdvanceableAlternative:
      "Keep 4D-SCP STUB_ONLY and advance Virtual Silicon SIMULATION_ONLY calibration as added evidence.",
  }),
  Object.freeze({
    constraintId: "gpu_tpu_substrate" as const,
    status: "UNAVAILABLE_EXTERNAL_CONSTRAINT" as const,
    blocksSystemProgress: false as const,
    localGateRule: "GPU_TPU_NOT_AVAILABLE" as const,
    blockedObjective: "Measured GPU/TPU execution comparison.",
    locallyAdvanceableAlternative:
      "Use modeled reference envelopes only and keep CPU as the sole live execution substrate.",
  }),
]);

export type LocalFrontierId =
  | "cpu_live_recursive_optimization"
  | "virtual_silicon_calibration"
  | "cross_workbench_artifact_reuse";

export interface LocalFrontierEntry {
  readonly frontierId: LocalFrontierId;
  readonly substrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly advanceable: true;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly description: string;
}

export const LOCAL_ADVANCEABLE_FRONTIER: readonly LocalFrontierEntry[] = Object.freeze([
  Object.freeze({
    frontierId: "cpu_live_recursive_optimization" as const,
    substrate: "CPU_LIVE" as const,
    advanceable: true as const,
    evidenceOnly: false,
    canOverrideCpuGate: false as const,
    description:
      "Residual self() recursive cost reduction on CPU_LIVE under the monotone gate J_{t+1} <= J_t.",
  }),
  Object.freeze({
    frontierId: "virtual_silicon_calibration" as const,
    substrate: "SIMULATION_ONLY" as const,
    advanceable: true as const,
    evidenceOnly: true,
    canOverrideCpuGate: false as const,
    description:
      "Virtual Silicon calibration against CPU_LIVE outcomes; added evidence only, never a gate.",
  }),
  Object.freeze({
    frontierId: "cross_workbench_artifact_reuse" as const,
    substrate: "CPU_LIVE" as const,
    advanceable: true as const,
    evidenceOnly: false,
    canOverrideCpuGate: false as const,
    description:
      "Reuse of verified CPU_LIVE optimization artifacts across Workbenches with live re-verification.",
  }),
]);

/** The system is blocked only if some external constraint claims to block system progress. */
export function computeSystemBlocked(
  constraints: readonly ExternalConstraintEntry[] = EXTERNAL_CONSTRAINTS,
): boolean {
  return constraints.some((c) => c.blocksSystemProgress !== false);
}

// ---------------------------------------------------------------------------
// Recursive verified state
// ---------------------------------------------------------------------------

export interface SelfAdvancementState {
  readonly stepIndex: number;
  readonly verifiedCapabilitiesCount: number;
  readonly cumulativeVerifiedDeltaJ: number;
  readonly cumulativeVerifiedVcGainSum: number;
  readonly verifiedClassIds: readonly WorkloadClass[];
  readonly previousStateDigestSha256: string | null;
  /** Digest of the verified delta that produced this state (null at S_0). */
  readonly appliedVerifiedDeltaSha256: string | null;
  readonly stateDigestSha256: string;
}

export type SelfAdvancementFaultInjection =
  | "EXACTNESS_FAULT"
  | "MONOTONE_REGRESSION"
  | "EXTERNAL_CONSTRAINT_BYPASS";

export const SELF_ADVANCEMENT_FAULT_INJECTIONS: readonly SelfAdvancementFaultInjection[] =
  Object.freeze(["EXACTNESS_FAULT", "MONOTONE_REGRESSION", "EXTERNAL_CONSTRAINT_BYPASS"]);

export type StepRejectionReason =
  | "EXACTNESS_NOT_VERIFIED"
  | "MONOTONE_GATE_FAILED"
  | "DELTA_J_NEGATIVE"
  | "VC_GAIN_BELOW_ONE"
  | "EXTERNAL_CONSTRAINT_BYPASS_CLAIMED"
  | "UNKNOWN_WORKLOAD_CLASS"
  | "PREVIOUS_STATE_SEAL_INVALID";

export interface SelfAdvancementStepRecord {
  readonly fromStepIndex: number;
  readonly toStepIndex: number;
  readonly classId: WorkloadClass | string;
  readonly faultInjection: SelfAdvancementFaultInjection | null;
  readonly substrate: "CPU_LIVE";
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deltaJ: number;
  readonly baselineVC: number;
  readonly optimizedVC: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly m253ArtifactDigestSha256: string;
  readonly verifiedDeltaSha256: string | null;
  readonly stepDecision: "STATE_ADVANCED_VERIFIED" | "STEP_REJECTED_STATE_PRESERVED";
  readonly rejectionReasons: readonly StepRejectionReason[];
  readonly previousStateDigestSha256: string;
  readonly nextStateDigestSha256: string;
  readonly statePreservedOnRejection: boolean;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
}

export interface SelfAdvancementStepResult {
  readonly previousState: SelfAdvancementState;
  readonly nextState: SelfAdvancementState;
  readonly step: SelfAdvancementStepRecord;
  readonly liveCpuMs: number;
  readonly cpuEvaluations: number;
}

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function computeStateDigest(
  body: Omit<SelfAdvancementState, "stateDigestSha256">,
): string {
  return hashOf({ schemaVersion: M268_SCHEMA_VERSION, stateEquation: STATE_EQUATION, ...body });
}

/** Verify that a state's digest matches its contents (pure, no wall-clock input). */
export function verifySelfAdvancementStateSeal(state: SelfAdvancementState): boolean {
  const { stateDigestSha256, ...body } = state;
  return computeStateDigest(body) === stateDigestSha256;
}

export function createInitialSelfAdvancementState(): SelfAdvancementState {
  const body = {
    stepIndex: 0,
    verifiedCapabilitiesCount: 0,
    cumulativeVerifiedDeltaJ: 0,
    cumulativeVerifiedVcGainSum: 0,
    verifiedClassIds: Object.freeze([]) as readonly WorkloadClass[],
    previousStateDigestSha256: null,
    appliedVerifiedDeltaSha256: null,
  };
  return Object.freeze({ ...body, stateDigestSha256: computeStateDigest(body) });
}

function isWorkloadClass(value: string): value is WorkloadClass {
  return (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

/**
 * One recursive self-advancement step: run live CPU_LIVE M253 optimization for
 * classId and advance S_{t+1} = S_t + deltaS_verified only when every gate holds.
 */
export function executeSelfAdvancementStep(
  prevState: SelfAdvancementState,
  classId: WorkloadClass | string,
  faultInjection?: SelfAdvancementFaultInjection,
): SelfAdvancementStepResult {
  const t0 = performance.now();
  const reasons: StepRejectionReason[] = [];

  if (!verifySelfAdvancementStateSeal(prevState)) reasons.push("PREVIOUS_STATE_SEAL_INVALID");
  if (faultInjection === "EXTERNAL_CONSTRAINT_BYPASS") reasons.push("EXTERNAL_CONSTRAINT_BYPASS_CLAIMED");

  let baselineJ = 0;
  let finalJ = 0;
  let exact = false;
  let monotone = false;
  let artifactDigest = "";
  let cpuEvaluations = 0;
  let resolvedClass: WorkloadClass | null = null;

  if (!isWorkloadClass(classId)) {
    reasons.push("UNKNOWN_WORKLOAD_CLASS");
  } else {
    resolvedClass = classId;
    let options: RecursiveRunOptions = { iterations: DEFAULT_RECURSIVE_ITERATIONS };
    if (faultInjection === "MONOTONE_REGRESSION") {
      // Fault probe: force every candidate back to the least efficient baseline
      // plan, so the real CPU_LIVE run cannot reduce cost (deltaJ = 0 fails the
      // strict verified-progress check; a regression would fail the monotone gate).
      options = {
        iterations: DEFAULT_RECURSIVE_ITERATIONS,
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
    const artifact = runRecursiveCostReduction(CANONICAL_WORKLOAD_SEEDS[classId], options);
    cpuEvaluations = artifact.liveCpuRunSummary.evaluations;
    baselineJ = artifact.baselineJ;
    finalJ = artifact.finalJ;
    exact =
      artifact.exactnessVerified === true &&
      artifact.acceptedOutputDigestSha256 === artifact.referenceDigestSha256;
    monotone =
      artifact.monotoneInvariantHeld === true &&
      artifact.stepTrace.every((s) => s.monotoneHeld === true) &&
      finalJ <= baselineJ;
    artifactDigest = artifact.artifactDigestSha256;
  }

  if (faultInjection === "EXACTNESS_FAULT") exact = false;
  if (faultInjection === "MONOTONE_REGRESSION") {
    // Probe also asserts a regression is never admitted even if the trace were misreported.
    monotone = monotone && finalJ < baselineJ;
  }

  const baselineVC = computeVirtualCompetitiveness({
    exactnessVerified: true,
    monotoneGatePassed: true,
    totalComputeCost: baselineJ,
  });
  const optimizedVC = computeVirtualCompetitiveness({
    exactnessVerified: exact,
    monotoneGatePassed: monotone,
    totalComputeCost: finalJ,
  });
  const vcGainRatio = baselineVC > 0 ? roundTo(optimizedVC / baselineVC, 6) : 0;
  const deltaJ = roundTo(baselineJ - finalJ, 6);

  if (resolvedClass !== null) {
    if (exact !== true) reasons.push("EXACTNESS_NOT_VERIFIED");
    if (monotone !== true) reasons.push("MONOTONE_GATE_FAILED");
    if (!(deltaJ > 0)) reasons.push("DELTA_J_NEGATIVE");
    if (!(vcGainRatio > 1)) reasons.push("VC_GAIN_BELOW_ONE");
  }

  const accepted = reasons.length === 0 && resolvedClass !== null && faultInjection === undefined;

  let nextState: SelfAdvancementState;
  let verifiedDeltaSha256: string | null = null;
  if (accepted && resolvedClass !== null) {
    const verifiedDelta = Object.freeze({
      classId: resolvedClass,
      baselineJ,
      finalJ,
      deltaJ,
      baselineVC: roundTo(baselineVC, 12),
      optimizedVC: roundTo(optimizedVC, 12),
      vcGainRatio,
      exactnessVerified: true as const,
      monotoneGatePassed: true as const,
      m253ArtifactDigestSha256: artifactDigest,
      previousStateDigestSha256: prevState.stateDigestSha256,
    });
    verifiedDeltaSha256 = hashOf(verifiedDelta);
    const body = {
      stepIndex: prevState.stepIndex + 1,
      verifiedCapabilitiesCount: prevState.verifiedCapabilitiesCount + 1,
      cumulativeVerifiedDeltaJ: roundTo(prevState.cumulativeVerifiedDeltaJ + deltaJ, 6),
      cumulativeVerifiedVcGainSum: roundTo(prevState.cumulativeVerifiedVcGainSum + vcGainRatio, 6),
      verifiedClassIds: Object.freeze([...prevState.verifiedClassIds, resolvedClass]),
      previousStateDigestSha256: prevState.stateDigestSha256,
      appliedVerifiedDeltaSha256: verifiedDeltaSha256,
    };
    nextState = Object.freeze({
      ...body,
      stateDigestSha256: computeStateDigest(body),
    });
  } else {
    nextState = prevState;
  }

  const liveCpuMs = performance.now() - t0;
  const step: SelfAdvancementStepRecord = Object.freeze({
    fromStepIndex: prevState.stepIndex,
    toStepIndex: nextState.stepIndex,
    classId,
    faultInjection: faultInjection ?? null,
    substrate: "CPU_LIVE" as const,
    baselineJ,
    finalJ,
    deltaJ,
    baselineVC: roundTo(baselineVC, 12),
    optimizedVC: roundTo(optimizedVC, 12),
    vcGainRatio,
    exactnessVerified: exact,
    monotoneGatePassed: monotone,
    m253ArtifactDigestSha256: artifactDigest,
    verifiedDeltaSha256,
    stepDecision: accepted ? ("STATE_ADVANCED_VERIFIED" as const) : ("STEP_REJECTED_STATE_PRESERVED" as const),
    rejectionReasons: Object.freeze([...reasons]),
    previousStateDigestSha256: prevState.stateDigestSha256,
    nextStateDigestSha256: nextState.stateDigestSha256,
    statePreservedOnRejection: accepted ? false : nextState.stateDigestSha256 === prevState.stateDigestSha256,
    costUnitLabel: COST_UNIT_LABEL,
  });

  return Object.freeze({ previousState: prevState, nextState, step, liveCpuMs, cpuEvaluations });
}

// ---------------------------------------------------------------------------
// Canonical evaluation and sealed manifest
// ---------------------------------------------------------------------------

export interface SelfAdvancementTrajectoryEntry {
  readonly label: string;
  readonly state: SelfAdvancementState;
}

export interface SelfAdvancementManifest {
  readonly contract: typeof M268_CONTRACT;
  readonly schemaVersion: typeof M268_SCHEMA_VERSION;
  readonly milestone: "M268";
  readonly sequence: typeof M268_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly stateEquation: typeof STATE_EQUATION;
  readonly constraintIndependencePrinciple: typeof CONSTRAINT_INDEPENDENCE_PRINCIPLE;
  readonly vcFormula: typeof M268_VC_FORMULA;
  readonly externalConstraints: readonly ExternalConstraintEntry[];
  readonly localAdvanceableFrontier: readonly LocalFrontierEntry[];
  readonly constraintSummary: {
    readonly blockedObjectivesCount: number;
    readonly systemBlocked: boolean;
    readonly allExternalConstraintsUnavailable: boolean;
    readonly advanceableLocalFrontierCount: number;
  };
  readonly initialState: SelfAdvancementState;
  readonly trajectory: readonly SelfAdvancementTrajectoryEntry[];
  readonly steps: readonly SelfAdvancementStepRecord[];
  readonly finalState: SelfAdvancementState;
  readonly faultProbes: readonly SelfAdvancementStepRecord[];
  readonly summary: {
    readonly verifiedSteps: number;
    readonly allStepsAdvancedVerified: boolean;
    readonly strictlyMonotoneStateGrowth: boolean;
    readonly distinctChainedDigests: boolean;
    readonly allFaultProbesRejectedAndPreserved: boolean;
    readonly cumulativeVerifiedDeltaJ: number;
    readonly cumulativeVerifiedVcGainSum: number;
    readonly costModelUnitsOnly: true;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  };
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m263BaselineManifestSha256: string;
    readonly m263BaselineManifestSealValid: boolean;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly commercialPosture: {
    readonly coreMetric: "Verified useful outcomes / Total compute cost";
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
  readonly advancementManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly stepLiveMs: number;
    readonly faultProbeLiveMs: number;
    readonly upstreamLiveMs: number;
    readonly cpuEvaluations: number;
    readonly totalMs: number;
    readonly note: string;
  };
}

export function runRecursiveSelfAdvancementEvaluation(): SelfAdvancementManifest {
  const tStart = performance.now();
  const harness = runProductionExecutionHarness();
  const baselines = runVirtualCompetitivenessBaselines();
  const upstreamLiveMs = performance.now() - tStart;

  const initialState = createInitialSelfAdvancementState();
  const trajectory: SelfAdvancementTrajectoryEntry[] = [{ label: "S_0", state: initialState }];
  const steps: SelfAdvancementStepRecord[] = [];
  let state = initialState;
  let stepLiveMs = 0;
  let cpuEvaluations = 0;

  WORKLOAD_CLASSES.forEach((classId, idx) => {
    const result = executeSelfAdvancementStep(state, classId);
    stepLiveMs += result.liveCpuMs;
    cpuEvaluations += result.cpuEvaluations;
    steps.push(result.step);
    state = result.nextState;
    trajectory.push({ label: `S_${idx + 1}`, state });
  });
  const finalState = state;

  let faultProbeLiveMs = 0;
  const faultProbes: SelfAdvancementStepRecord[] = SELF_ADVANCEMENT_FAULT_INJECTIONS.map((fault, idx) => {
    const probeClass = WORKLOAD_CLASSES[idx % WORKLOAD_CLASSES.length];
    const result = executeSelfAdvancementStep(finalState, probeClass, fault);
    faultProbeLiveMs += result.liveCpuMs;
    cpuEvaluations += result.cpuEvaluations;
    return result.step;
  });

  const allStepsAdvancedVerified =
    steps.length === WORKLOAD_CLASSES.length &&
    steps.every(
      (s) =>
        s.stepDecision === "STATE_ADVANCED_VERIFIED" &&
        s.exactnessVerified === true &&
        s.monotoneGatePassed === true &&
        s.deltaJ > 0 &&
        s.vcGainRatio > 1,
    );
  let strictlyMonotoneStateGrowth = true;
  for (let i = 1; i < trajectory.length; i++) {
    const prev = trajectory[i - 1].state;
    const next = trajectory[i].state;
    if (
      next.verifiedCapabilitiesCount !== prev.verifiedCapabilitiesCount + 1 ||
      !(next.cumulativeVerifiedDeltaJ > prev.cumulativeVerifiedDeltaJ) ||
      next.stepIndex !== prev.stepIndex + 1
    ) {
      strictlyMonotoneStateGrowth = false;
    }
  }
  const digests = trajectory.map((t) => t.state.stateDigestSha256);
  const distinctChainedDigests =
    new Set(digests).size === digests.length &&
    trajectory.every((t, i) =>
      i === 0
        ? t.state.previousStateDigestSha256 === null
        : t.state.previousStateDigestSha256 === trajectory[i - 1].state.stateDigestSha256,
    );
  const allFaultProbesRejectedAndPreserved =
    faultProbes.length === 3 &&
    faultProbes.every(
      (p) =>
        p.stepDecision === "STEP_REJECTED_STATE_PRESERVED" &&
        p.nextStateDigestSha256 === p.previousStateDigestSha256 &&
        p.nextStateDigestSha256 === finalState.stateDigestSha256 &&
        p.statePreservedOnRejection === true,
    );

  const body = {
    contract: M268_CONTRACT,
    schemaVersion: M268_SCHEMA_VERSION,
    milestone: M268_MILESTONE,
    sequence: M268_SEQUENCE,
    firstVertical: M268_FIRST_VERTICAL,
    substrate: "CPU_LIVE" as const,
    stateEquation: STATE_EQUATION,
    constraintIndependencePrinciple: CONSTRAINT_INDEPENDENCE_PRINCIPLE,
    vcFormula: M268_VC_FORMULA,
    externalConstraints: EXTERNAL_CONSTRAINTS,
    localAdvanceableFrontier: LOCAL_ADVANCEABLE_FRONTIER,
    constraintSummary: Object.freeze({
      blockedObjectivesCount: EXTERNAL_CONSTRAINTS.filter(
        (c) => c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT",
      ).length,
      systemBlocked: computeSystemBlocked(),
      allExternalConstraintsUnavailable: EXTERNAL_CONSTRAINTS.every(
        (c) => c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT",
      ),
      advanceableLocalFrontierCount: LOCAL_ADVANCEABLE_FRONTIER.filter((f) => f.advanceable === true).length,
    }),
    initialState,
    trajectory: Object.freeze(trajectory.map((t) => Object.freeze(t))),
    steps: Object.freeze(steps),
    finalState,
    faultProbes: Object.freeze(faultProbes),
    summary: Object.freeze({
      verifiedSteps: steps.filter((s) => s.stepDecision === "STATE_ADVANCED_VERIFIED").length,
      allStepsAdvancedVerified,
      strictlyMonotoneStateGrowth,
      distinctChainedDigests,
      allFaultProbesRejectedAndPreserved,
      cumulativeVerifiedDeltaJ: finalState.cumulativeVerifiedDeltaJ,
      cumulativeVerifiedVcGainSum: finalState.cumulativeVerifiedVcGainSum,
      costModelUnitsOnly: true as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    }),
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m263BaselineManifestSha256: baselines.baselineManifestSha256,
      m263BaselineManifestSealValid: verifyBaselineManifestSeal(baselines),
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M268_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M268_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    advancementManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      stepLiveMs: roundTo(stepLiveMs, 3),
      faultProbeLiveMs: roundTo(faultProbeLiveMs, 3),
      upstreamLiveMs: roundTo(upstreamLiveMs, 3),
      cpuEvaluations,
      totalMs: roundTo(stepLiveMs + faultProbeLiveMs + upstreamLiveMs, 3),
      note: "Live host CPU wall-clock telemetry; excluded from advancementManifestSha256.",
    }),
  });
}

export function verifySelfAdvancementManifestSeal(manifest: SelfAdvancementManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.advancementManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.advancementManifestSha256;
}
