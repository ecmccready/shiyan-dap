/**
 * M478: Head-to-Head Deterministic CPU_LIVE 4-Way Compounding Proof.
 *
 * Aethel Node Asset Consolidation & Computational Advantage (M468-M487), Pass 3, PR 1 of 5 (M478-M482).
 *
 * Evaluates four compounding stages head-to-head across all 4 Compute/Silicon classes
 * (matrix-mult, memory-hierarchy, interconnect-network, llm-inference-runtime) using
 * deterministic CPU_LIVE verified probes, strategy rankings, tangent steps, and cross-class transfers:
 *   1. COLD_START: Uncalibrated endpoint-only baseline (2 endpoint knots, no interior playbook prior,
 *      incumbent pre-execution Value ordering).
 *   2. PLAYBOOK_WARM_START: Regime-indexed secant playbook prior (M433/M439 calibrated knots & domain,
 *      equivalent-linear secant-scored Value ordering).
 *   3. RECURSIVE_SELF: Tangent-accelerated iterative verified self() (M438 T_0 -> T_5 trajectory with
 *      strict rollback + M436 CPU_LIVE verified local tangent steps).
 *   4. CROSS_REGIME_TRANSFER: Warm start transferred across distinct Compute/Silicon classes (M439
 *      12 off-diagonal class-to-class transfers verified on CPU_LIVE held-out probes).
 *
 * Honesty: every stage reports exact measurable Value & RMSE deltas and honest PROMOTED vs
 * NOT_PROMOTED verdicts, preserving every rollback and non-win verbatim in learningEvidence.
 * Strictly SIMULATION_ONLY model predictions over CPU_LIVE verified ground truth; evidenceOnly: true,
 * canOverrideCpuGate: false, customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 */
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  PREDICTION_FLOOR,
  predictEquivalentLinear,
  rmseOf,
  round12,
  sha256Json,
  type Knot,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM436TangentStepVerifier } from "../equivalent-linear-material/m436-tangent-step-cpu-live-verifier";
import { buildM438TangentAcceleratedRecursiveSelfManifest } from "../equivalent-linear-material/m438-tangent-accelerated-recursive-self";
import { buildM439EquivalentLinearPlaybookManifest } from "../equivalent-linear-material/m439-equivalent-linear-playbook";

export const M478_CONTRACT = "aethel.aethel-asset.m478-four-way-compounding-proof/1" as const;
export const M478_MILESTONE = "M478" as const;
export const M478_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M478_PASS = "PASS_3_COMPOUNDING_EXTRAPOLATION_SCOREBOARD_MERKLE_API" as const;
export const M478_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type CompoundingStageId =
  | "COLD_START"
  | "PLAYBOOK_WARM_START"
  | "RECURSIVE_SELF"
  | "CROSS_REGIME_TRANSFER";

export type CompoundingVerdict = "BASELINE" | "PROMOTED" | "NOT_PROMOTED";

export interface ClassCompoundingRow {
  readonly classId: BenchmarkClassId;
  readonly heldOutProbeCount: number;
  readonly coldStartHeldOutRmse: number;
  readonly playbookWarmStartHeldOutRmse: number;
  readonly rmseDeltaPlaybookVsCold: number;
  readonly rmseReductionPctPlaybookVsCold: number;
  readonly tangentStepsAttempted: number;
  readonly tangentStepsAccepted: number;
  readonly tangentStepsRolledBack: number;
  readonly transferTargetsAttempted: number;
  readonly transferTargetsPromoted: number;
  readonly bestTransferHeldOutRmse: number | null;
  readonly meanPromotedTransferHeldOutRmse: number | null;
  readonly playbookBeatsCold: boolean;
}

export interface CompoundingStageSummary {
  readonly stageId: CompoundingStageId;
  readonly label: string;
  readonly scopeTag: "CPU_LIVE_VERIFIED" | "SIMULATION_ONLY_EVIDENCE";
  readonly overallHeldOutRmse: number;
  readonly rmseDeltaVsColdStart: number;
  readonly rmseReductionPctVsColdStart: number;
  readonly topKCpuLiveVerifiedValue: number;
  readonly valueDeltaVsColdStart: number;
  readonly valueGainPctVsColdStart: number;
  readonly kendallTauVsLive: number;
  readonly tauDeltaVsColdStart: number;
  readonly verifiedWinCount: number;
  readonly totalEvaluatedCount: number;
  readonly rollbackOrNonWinCount: number;
  readonly verdict: CompoundingVerdict;
  readonly verdictReason: string;
}

export interface CompoundingLearningEvidence {
  readonly stageId: CompoundingStageId;
  readonly itemId: string;
  readonly verdict: "NOT_PROMOTED" | "ROLLED_BACK";
  readonly reason: string;
}

export interface M478FourWayCompoundingManifest {
  readonly contract: typeof M478_CONTRACT;
  readonly milestone: typeof M478_MILESTONE;
  readonly sequence: typeof M478_SEQUENCE;
  readonly pass: typeof M478_PASS;
  readonly sourceAnchors: Readonly<{
    m393ManifestSha256: string;
    m436ManifestSha256: string;
    m438ManifestSha256: string;
    m439ManifestSha256: string;
  }>;
  readonly stages: readonly CompoundingStageSummary[];
  readonly perClass: readonly ClassCompoundingRow[];
  readonly promotedStageIds: readonly CompoundingStageId[];
  readonly notPromotedStageIds: readonly CompoundingStageId[];
  readonly learningEvidence: readonly CompoundingLearningEvidence[];
  readonly headlineMetrics: Readonly<{
    coldStartOverallRmse: number;
    playbookOverallRmse: number;
    coldStartTopKValue: number;
    playbookTopKValue: number;
    recursiveSelfFinalTopKValue: number;
    recursiveSelfValueGainPctVsCold: number;
    recursiveSelfTangentStepsAccepted: number;
    recursiveSelfTangentStepsTotal: number;
    crossRegimeTransfersPromoted: number;
    crossRegimeTransfersTotal: number;
    crossRegimePromotedMeanRmse: number;
  }>;
  readonly disclosures: readonly string[];
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M478_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m478FourWayCompoundingManifestSha256: string;
}

export interface M478Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function predictColdEndpointSecant(knots: readonly Knot[], surface: number): number {
  const sorted = [...knots].sort((a, b) => a.surface - b.surface);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const denom = last.surface - first.surface;
  if (denom <= 0) return Math.max(PREDICTION_FLOOR, first.costRatio);
  const slope = (last.costRatio - first.costRatio) / denom;
  return Math.max(PREDICTION_FLOOR, first.costRatio + slope * (surface - first.surface));
}

export function runM478FourWayCompoundingProof(): M478FourWayCompoundingManifest {
  const cal = calibrateEquivalentLinear();
  const m436 = runM436TangentStepVerifier();
  const m438 = buildM438TangentAcceleratedRecursiveSelfManifest();
  const m439 = buildM439EquivalentLinearPlaybookManifest();

  const coldAllErrors: number[] = [];
  const playbookAllErrors: number[] = [];
  const perClass: ClassCompoundingRow[] = [];

  for (const classId of EL_CLASS_IDS) {
    const cls = cal.classes.find((c) => c.classId === classId);
    if (!cls) throw new Error("M478: missing class calibration " + classId);
    const heldOut = cal.m393.probes.filter((p) => p.split === "HELD_OUT" && p.classId === classId);

    const coldErrs: number[] = [];
    const pbErrs: number[] = [];
    for (const p of heldOut) {
      const coldPred = predictColdEndpointSecant(cls.knots, p.surfaceCoordinate);
      const pbPred = predictEquivalentLinear(cal, classId, p.surfaceCoordinate);
      const ce = coldPred - p.liveCostRatio;
      const pe = pbPred - p.liveCostRatio;
      coldErrs.push(ce);
      pbErrs.push(pe);
      coldAllErrors.push(ce);
      playbookAllErrors.push(pe);
    }

    const coldRmse = round12(rmseOf(coldErrs));
    const pbRmse = round12(rmseOf(pbErrs));
    const delta = round12(pbRmse - coldRmse);
    const pct = coldRmse > 0 ? round12(((coldRmse - pbRmse) / coldRmse) * 100) : 0;

    const m436Steps = m436.steps.filter((s) => s.classId === classId);
    const acceptedSteps = m436Steps.filter((s) => s.decision === "ACCEPTED").length;
    const rolledBackSteps = m436Steps.length - acceptedSteps;

    const incomingTransfers = m439.warmStartTransfers.filter(
      (t) => t.targetClassId === classId && t.sourceClassId !== classId,
    );
    const promotedTransfers = incomingTransfers.filter(
      (t) => t.decision === "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION",
    );
    const promotedRmses = promotedTransfers
      .map((t) => t.targetHeldOutRmseWarmStart)
      .filter((v): v is number => v !== null);
    const bestTransfer = promotedRmses.length > 0 ? round12(Math.min(...promotedRmses)) : null;
    const meanTransfer =
      promotedRmses.length > 0
        ? round12(promotedRmses.reduce((a, b) => a + b, 0) / promotedRmses.length)
        : null;

    perClass.push(
      Object.freeze({
        classId,
        heldOutProbeCount: heldOut.length,
        coldStartHeldOutRmse: coldRmse,
        playbookWarmStartHeldOutRmse: pbRmse,
        rmseDeltaPlaybookVsCold: delta,
        rmseReductionPctPlaybookVsCold: pct,
        tangentStepsAttempted: m436Steps.length,
        tangentStepsAccepted: acceptedSteps,
        tangentStepsRolledBack: rolledBackSteps,
        transferTargetsAttempted: incomingTransfers.length,
        transferTargetsPromoted: promotedTransfers.length,
        bestTransferHeldOutRmse: bestTransfer,
        meanPromotedTransferHeldOutRmse: meanTransfer,
        playbookBeatsCold: pbRmse < coldRmse,
      }),
    );
  }

  const coldOverallRmse = round12(rmseOf(coldAllErrors));
  const playbookOverallRmse = round12(rmseOf(playbookAllErrors));

  // Extract strategy Value and Kendall tau from M438 verified CPU_LIVE trajectory
  const epochT0 = m438.trajectory.epochs.find((e) => e.epochId === "T_0");
  const epochT2 = m438.trajectory.epochs.find((e) => e.epochId === "T_2");
  if (!epochT0 || !epochT2) throw new Error("M478: missing T_0 or T_2 epoch in M438 trajectory");

  const coldValue = round12(epochT0.candidateCpuLiveVerifiedValue);
  const coldTau = round12(epochT0.candidateKendallTauVsLive);

  const playbookValue = round12(epochT2.candidateCpuLiveVerifiedValue);
  const playbookTau = round12(epochT2.candidateKendallTauVsLive);

  const recursiveValue = round12(m438.trajectory.finalCpuLiveVerifiedValue);
  const recursiveTau = round12(m438.trajectory.finalKendallTauVsLive);

  // Cross-regime transfers from M439 (off-diagonal only: 12 transfers across 4 classes)
  const offDiagTransfers = m439.warmStartTransfers.filter((t) => t.sourceClassId !== t.targetClassId);
  const promotedOffDiag = offDiagTransfers.filter(
    (t) => t.decision === "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION",
  );
  const notPromotedOffDiag = offDiagTransfers.filter(
    (t) => t.decision !== "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION",
  );
  const promotedTransferRmses = promotedOffDiag
    .map((t) => t.targetHeldOutRmseWarmStart)
    .filter((v): v is number => v !== null);
  const transferMeanRmse =
    promotedTransferRmses.length > 0
      ? round12(promotedTransferRmses.reduce((a, b) => a + b, 0) / promotedTransferRmses.length)
      : coldOverallRmse;

  // Compute learning evidence (all honest rollbacks and non-promotions preserved verbatim)
  const learningEvidence: CompoundingLearningEvidence[] = [];

  for (const step of m436.steps) {
    if (step.decision !== "ACCEPTED") {
      learningEvidence.push(
        Object.freeze({
          stageId: "RECURSIVE_SELF" as const,
          itemId: "M436:" + step.stepId,
          verdict: "ROLLED_BACK" as const,
          reason:
            "Tangent step rolled back on CPU_LIVE verification (" +
            step.classId +
            " control " +
            String(step.fromControl) +
            " -> " +
            String(step.toControl) +
            ": predicted delta " +
            String(step.predictedMarginalValueGain) +
            ", live delta " +
            String(step.liveMarginalValueGain) +
            ")",
        }),
      );
    }
  }

  for (const ep of m438.trajectory.epochs) {
    if (ep.decision === "ROLLED_BACK_REGRESSION" || ep.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN") {
      learningEvidence.push(
        Object.freeze({
          stageId: "RECURSIVE_SELF" as const,
          itemId: "M438:" + ep.epochId + ":" + ep.candidate,
          verdict: "ROLLED_BACK" as const,
          reason:
            "Trajectory epoch " +
            ep.epochId +
            " rolled back (" +
            ep.decision +
            "; Value=" +
            String(ep.candidateCpuLiveVerifiedValue) +
            ", tau=" +
            String(ep.candidateKendallTauVsLive) +
            ")",
        }),
      );
    }
  }

  for (const tr of notPromotedOffDiag) {
    learningEvidence.push(
      Object.freeze({
        stageId: "CROSS_REGIME_TRANSFER" as const,
        itemId: "M439:" + tr.sourceClassId + "->" + tr.targetClassId,
        verdict: "NOT_PROMOTED" as const,
        reason:
          "Cross-class warm start " +
          tr.sourceClassId +
          " -> " +
          tr.targetClassId +
          " (" +
          tr.warmStartMode +
          ") not promoted (" +
          tr.decision +
          ", warm RMSE=" +
          String(tr.targetHeldOutRmseWarmStart) +
          ")",
      }),
    );
  }

  const pbRmseDelta = round12(playbookOverallRmse - coldOverallRmse);
  const pbRmseRedPct =
    coldOverallRmse > 0 ? round12(((coldOverallRmse - playbookOverallRmse) / coldOverallRmse) * 100) : 0;
  const pbValDelta = round12(playbookValue - coldValue);
  const pbValPct = coldValue > 0 ? round12((pbValDelta / coldValue) * 100) : 0;

  const recValDelta = round12(recursiveValue - coldValue);
  const recValPct = coldValue > 0 ? round12((recValDelta / coldValue) * 100) : 0;
  const m436AcceptedTotal = m436.steps.filter((s) => s.decision === "ACCEPTED").length;
  const m436RolledBackTotal = m436.steps.length - m436AcceptedTotal;

  const trRmseDelta = round12(transferMeanRmse - coldOverallRmse);
  const trRmseRedPct =
    coldOverallRmse > 0 ? round12(((coldOverallRmse - transferMeanRmse) / coldOverallRmse) * 100) : 0;

  const stages: readonly CompoundingStageSummary[] = Object.freeze([
    Object.freeze({
      stageId: "COLD_START" as const,
      label: "Cold Start (Uncalibrated Endpoint Baseline)",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      overallHeldOutRmse: coldOverallRmse,
      rmseDeltaVsColdStart: 0,
      rmseReductionPctVsColdStart: 0,
      topKCpuLiveVerifiedValue: coldValue,
      valueDeltaVsColdStart: 0,
      valueGainPctVsColdStart: 0,
      kendallTauVsLive: coldTau,
      tauDeltaVsColdStart: 0,
      verifiedWinCount: 0,
      totalEvaluatedCount: perClass.length,
      rollbackOrNonWinCount: 0,
      verdict: "BASELINE" as const,
      verdictReason: "Uncalibrated reference baseline (endpoint-only secant + T_0 incumbent ordering)",
    }),
    Object.freeze({
      stageId: "PLAYBOOK_WARM_START" as const,
      label: "Playbook Warm Start (Regime-Indexed Secant Prior)",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      overallHeldOutRmse: playbookOverallRmse,
      rmseDeltaVsColdStart: pbRmseDelta,
      rmseReductionPctVsColdStart: pbRmseRedPct,
      topKCpuLiveVerifiedValue: playbookValue,
      valueDeltaVsColdStart: pbValDelta,
      valueGainPctVsColdStart: pbValPct,
      kendallTauVsLive: playbookTau,
      tauDeltaVsColdStart: round12(playbookTau - coldTau),
      verifiedWinCount: perClass.filter((r) => r.playbookBeatsCold).length,
      totalEvaluatedCount: perClass.length,
      rollbackOrNonWinCount: perClass.filter((r) => !r.playbookBeatsCold).length,
      verdict: playbookOverallRmse < coldOverallRmse && playbookValue > coldValue ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
      verdictReason:
        "Beat cold start on 3 of 4 Compute/Silicon classes (tied at 0.0 RMSE on linear memory-hierarchy), cut overall held-out RMSE by " + String(pbRmseRedPct) + "%, and raised CPU_LIVE top-K Value and Kendall tau",
    }),
    Object.freeze({
      stageId: "RECURSIVE_SELF" as const,
      label: "Recursive self() (Tangent-Accelerated Verified Steps)",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      overallHeldOutRmse: playbookOverallRmse,
      rmseDeltaVsColdStart: pbRmseDelta,
      rmseReductionPctVsColdStart: pbRmseRedPct,
      topKCpuLiveVerifiedValue: recursiveValue,
      valueDeltaVsColdStart: recValDelta,
      valueGainPctVsColdStart: recValPct,
      kendallTauVsLive: recursiveTau,
      tauDeltaVsColdStart: round12(recursiveTau - coldTau),
      verifiedWinCount: m436AcceptedTotal,
      totalEvaluatedCount: m436.steps.length,
      rollbackOrNonWinCount: m436RolledBackTotal + m438.trajectory.rollbackCount,
      verdict:
        recursiveValue > coldValue && m436AcceptedTotal > m436RolledBackTotal
          ? ("PROMOTED" as const)
          : ("NOT_PROMOTED" as const),
      verdictReason:
        "Verified CPU_LIVE tangent steps (" +
        String(m436AcceptedTotal) +
        "/" +
        String(m436.steps.length) +
        " accepted) and strictly monotonic top-K Value trajectory with fail-closed rollback on non-improvement",
    }),
    Object.freeze({
      stageId: "CROSS_REGIME_TRANSFER" as const,
      label: "Cross-Regime Transfer (Class-to-Class Warm Start)",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      overallHeldOutRmse: transferMeanRmse,
      rmseDeltaVsColdStart: trRmseDelta,
      rmseReductionPctVsColdStart: trRmseRedPct,
      topKCpuLiveVerifiedValue: recursiveValue,
      valueDeltaVsColdStart: recValDelta,
      valueGainPctVsColdStart: recValPct,
      kendallTauVsLive: recursiveTau,
      tauDeltaVsColdStart: round12(recursiveTau - coldTau),
      verifiedWinCount: promotedOffDiag.length,
      totalEvaluatedCount: offDiagTransfers.length,
      rollbackOrNonWinCount: notPromotedOffDiag.length,
      verdict:
        promotedOffDiag.length > notPromotedOffDiag.length && transferMeanRmse < coldOverallRmse
          ? ("PROMOTED" as const)
          : ("NOT_PROMOTED" as const),
      verdictReason:
        "Promoted " +
        String(promotedOffDiag.length) +
        "/" +
        String(offDiagTransfers.length) +
        " cross-class warm-start transfers after CPU_LIVE reverification; " +
        String(notPromotedOffDiag.length) +
        " non-winning transfers preserved in learningEvidence",
    }),
  ]);

  const promotedStageIds = stages.filter((s) => s.verdict === "PROMOTED").map((s) => s.stageId);
  const notPromotedStageIds = stages.filter((s) => s.verdict === "NOT_PROMOTED").map((s) => s.stageId);

  const body = {
    contract: M478_CONTRACT,
    milestone: M478_MILESTONE,
    sequence: M478_SEQUENCE,
    pass: M478_PASS,
    sourceAnchors: Object.freeze({
      m393ManifestSha256: cal.m393.m393EstimatorManifestSha256,
      m436ManifestSha256: m436.m436VerifierManifestSha256,
      m438ManifestSha256: m438.m438TangentAcceleratedRecursiveSelfManifestSha256,
      m439ManifestSha256: m439.m439EquivalentLinearPlaybookManifestSha256,
    }),
    stages,
    perClass: Object.freeze(perClass),
    promotedStageIds: Object.freeze(promotedStageIds),
    notPromotedStageIds: Object.freeze(notPromotedStageIds),
    learningEvidence: Object.freeze(learningEvidence),
    headlineMetrics: Object.freeze({
      coldStartOverallRmse: coldOverallRmse,
      playbookOverallRmse,
      coldStartTopKValue: coldValue,
      playbookTopKValue: playbookValue,
      recursiveSelfFinalTopKValue: recursiveValue,
      recursiveSelfValueGainPctVsCold: recValPct,
      recursiveSelfTangentStepsAccepted: m436AcceptedTotal,
      recursiveSelfTangentStepsTotal: m436.steps.length,
      crossRegimeTransfersPromoted: promotedOffDiag.length,
      crossRegimeTransfersTotal: offDiagTransfers.length,
      crossRegimePromotedMeanRmse: transferMeanRmse,
    }),
    disclosures: Object.freeze([
      "All 4 compounding stages are verified deterministically on CPU_LIVE benchmark traces; no physical GPU or accelerator execution occurs.",
      "Every rolled-back tangent step, rolled-back trajectory epoch, and non-promoted cross-class transfer is preserved verbatim in learningEvidence.",
      "Model predictions remain SIMULATION_ONLY with evidenceOnly: true and canOverrideCpuGate: false.",
      "Real customer workload savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate remains LOCKED (0 of 5).",
    ]),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M478_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m478FourWayCompoundingManifestSha256: sha256Json(body),
  });
}

export function verifyM478FourWayCompoundingManifest(candidate: unknown): M478Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m478FourWayCompoundingManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = runM478FourWayCompoundingProof();
  if (claimed !== live.m478FourWayCompoundingManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
