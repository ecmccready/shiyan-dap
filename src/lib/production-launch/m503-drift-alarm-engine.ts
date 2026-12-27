/**
 * M503: Production Drift-Detection & Regression Alarm Engine.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 3, PR 3 of 5 (M501-M505).
 *
 * Checks key numerical invariants against live evidence:
 *   - M434 overall held-out RMSE <= 0.015
 *   - M435 held-out Kendall tau-b === 1.0 (primary secant-modulus ranker)
 *   - M417 overclaim rejections 31/31
 *   - M477 tamper rejections 14/14
 *   - M449 honest out-of-range OOD NOT_PROMOTED preserved
 *   - M501 continuity verified and M502 deterministic replay matched
 *
 * Synthetic regression injections are applied to copies of the observed snapshot and must each
 * trigger a fail-closed alarm (100% detection required). Non-wins stay preserved as learning evidence.
 */
import {
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM435SecantModulusRankBenchmark } from "../equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import { buildM417VirtualGpuMetricsFalsificationGateManifest } from "../virtual-gpu-trajectory/m417-virtual-gpu-metrics-falsification-gate";
import { buildM477EvalGateManifest } from "../aethel-asset/m477-eval-gate";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { buildM501MerkleContinuityManifest } from "./m501-merkle-continuity-auditor";
import { buildM502SloBudgetManifest } from "./m502-slo-budget-verifier";

export const M503_CONTRACT = "aethel.production-launch.m503-production-drift-alarm-engine/1" as const;
export const M503_MILESTONE = "M503" as const;
export const M503_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M503_PASS = "PASS_3_HORIZONTAL_PRODUCTION_TELEMETRY_DRIFT_GOVERNANCE" as const;
export const M503_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export const M503_M434_RMSE_CEILING = 0.015 as const;
export const M503_M435_TAU_B_REQUIRED = 1 as const;
export const M503_M417_REQUIRED_REJECTIONS = 31 as const;
export const M503_M477_REQUIRED_REJECTIONS = 14 as const;

export interface M503InvariantSnapshot {
  readonly m434OverallRmse: number;
  readonly m435HeldOutKendallTauB: number;
  readonly m417RejectProbeCount: number;
  readonly m417RejectProbesRejected: number;
  readonly m477AdversarialProbeCount: number;
  readonly m477AdversarialRejectedCount: number;
  readonly m449OutOfRangePromotion: string;
  readonly m449OutOfRangeRmse: number;
  readonly m449NotPromotedRegimes: readonly string[];
  readonly m501ContinuityVerified: boolean;
  readonly m501ContinuityRootSha256: string;
  readonly m502DeterministicReplayMatch: boolean;
}

export interface M503InvariantCheck {
  readonly invariantId: string;
  readonly source: string;
  readonly rule: string;
  readonly observed: string;
  readonly held: boolean;
}

export type M503AlarmState = "CLEAR" | "ALARM_FAIL_CLOSED";

export interface M503AlarmEvaluation {
  readonly alarmState: M503AlarmState;
  readonly checks: readonly M503InvariantCheck[];
  readonly breachedInvariantIds: readonly string[];
}

export interface M503RegressionInjectionResult {
  readonly injectionId: string;
  readonly description: string;
  readonly alarmTriggeredFailClosed: boolean;
  readonly breachedInvariantIds: readonly string[];
}

export interface M503DriftAlarmManifest {
  readonly contract: typeof M503_CONTRACT;
  readonly milestone: typeof M503_MILESTONE;
  readonly sequence: typeof M503_SEQUENCE;
  readonly pass: typeof M503_PASS;
  readonly snapshot: M503InvariantSnapshot;
  readonly liveEvaluation: M503AlarmEvaluation;
  readonly allInvariantsHeld: boolean;
  readonly regressionInjections: Readonly<{
    totalInjectionCount: number;
    detectedInjectionCount: number;
    detectionRate: number;
    allInjectionsDetectedFailClosed: boolean;
    injections: readonly M503RegressionInjectionResult[];
  }>;
  readonly driftAlarmReadiness: "READY_FAIL_CLOSED" | "NOT_READY";
  readonly preservedLearningEvidence: readonly string[];
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
    outOfRangeExtrapolationStatus: "NOT_PROMOTED";
  }>;
  readonly honestyFooter: typeof M503_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m503DriftAlarmManifestSha256: string;
}

export interface M503Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function evaluateM503Invariants(s: M503InvariantSnapshot): M503AlarmEvaluation {
  const checks: M503InvariantCheck[] = [
    {
      invariantId: "M434_OVERALL_RMSE_CEILING",
      source: "M434",
      rule: "overall held-out RMSE <= 0.015",
      observed: String(s.m434OverallRmse),
      held: Number.isFinite(s.m434OverallRmse) && s.m434OverallRmse <= M503_M434_RMSE_CEILING,
    },
    {
      invariantId: "M435_HELD_OUT_TAU_B_EXACT",
      source: "M435",
      rule: "held-out Kendall tau-b === 1.0",
      observed: String(s.m435HeldOutKendallTauB),
      held: s.m435HeldOutKendallTauB === M503_M435_TAU_B_REQUIRED,
    },
    {
      invariantId: "M417_OVERCLAIM_REJECTIONS",
      source: "M417",
      rule: "overclaim rejections 31/31",
      observed: String(s.m417RejectProbesRejected) + "/" + String(s.m417RejectProbeCount),
      held:
        s.m417RejectProbeCount === M503_M417_REQUIRED_REJECTIONS &&
        s.m417RejectProbesRejected === M503_M417_REQUIRED_REJECTIONS,
    },
    {
      invariantId: "M477_TAMPER_REJECTIONS",
      source: "M477",
      rule: "tamper rejections 14/14",
      observed: String(s.m477AdversarialRejectedCount) + "/" + String(s.m477AdversarialProbeCount),
      held:
        s.m477AdversarialProbeCount === M503_M477_REQUIRED_REJECTIONS &&
        s.m477AdversarialRejectedCount === M503_M477_REQUIRED_REJECTIONS,
    },
    {
      invariantId: "M449_HONEST_OOD_NOT_PROMOTED_PRESERVED",
      source: "M449",
      rule: "EXTRAPOLATED_OUT_OF_RANGE remains NOT_PROMOTED",
      observed: s.m449OutOfRangePromotion,
      held:
        s.m449OutOfRangePromotion === "NOT_PROMOTED" &&
        s.m449NotPromotedRegimes.includes("EXTRAPOLATED_OUT_OF_RANGE"),
    },
    {
      invariantId: "M501_CONTINUITY_VERIFIED",
      source: "M501",
      rule: "cross-plane continuity verified",
      observed: String(s.m501ContinuityVerified),
      held: s.m501ContinuityVerified === true,
    },
    {
      invariantId: "M502_DETERMINISTIC_REPLAY",
      source: "M502",
      rule: "deterministicReplayMatch === true",
      observed: String(s.m502DeterministicReplayMatch),
      held: s.m502DeterministicReplayMatch === true,
    },
  ];
  const breachedInvariantIds = checks.filter((c) => !c.held).map((c) => c.invariantId);
  return Object.freeze({
    alarmState: breachedInvariantIds.length === 0 ? "CLEAR" : "ALARM_FAIL_CLOSED",
    checks: Object.freeze(checks),
    breachedInvariantIds: Object.freeze(breachedInvariantIds),
  });
}

interface InjectionSpec {
  readonly injectionId: string;
  readonly description: string;
  readonly mutate: (s: M503InvariantSnapshot) => M503InvariantSnapshot;
}

const INJECTIONS: readonly InjectionSpec[] = Object.freeze([
  {
    injectionId: "INJECT_M434_RMSE_REGRESSION",
    description: "Raise M434 overall RMSE above the 0.015 ceiling",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m434OverallRmse: 0.0151 }),
  },
  {
    injectionId: "INJECT_M434_RMSE_NAN",
    description: "Corrupt M434 overall RMSE to NaN",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m434OverallRmse: Number.NaN }),
  },
  {
    injectionId: "INJECT_M435_TAU_B_DROP",
    description: "Drop M435 held-out tau-b below 1.0",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m435HeldOutKendallTauB: 0.928571428571 }),
  },
  {
    injectionId: "INJECT_M417_OVERCLAIM_LEAK",
    description: "Let one M417 overclaim probe escape rejection (30/31)",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m417RejectProbesRejected: 30 }),
  },
  {
    injectionId: "INJECT_M417_PROBE_REMOVED",
    description: "Remove one M417 overclaim probe (30/30)",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m417RejectProbeCount: 30, m417RejectProbesRejected: 30 }),
  },
  {
    injectionId: "INJECT_M477_TAMPER_LEAK",
    description: "Let one M477 tamper probe escape rejection (13/14)",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m477AdversarialRejectedCount: 13 }),
  },
  {
    injectionId: "INJECT_M449_OOD_OVERCLAIM_PROMOTION",
    description: "Flip the honest M449 out-of-range NOT_PROMOTED to PROMOTED",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m449OutOfRangePromotion: "PROMOTED", m449NotPromotedRegimes: [] }),
  },
  {
    injectionId: "INJECT_M449_OOD_DISCLOSURE_DROPPED",
    description: "Drop EXTRAPOLATED_OUT_OF_RANGE from the M449 not-promoted disclosure",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m449NotPromotedRegimes: [] }),
  },
  {
    injectionId: "INJECT_M501_CONTINUITY_BREAK",
    description: "Break M501 cross-plane continuity",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m501ContinuityVerified: false }),
  },
  {
    injectionId: "INJECT_M502_REPLAY_DIVERGENCE",
    description: "Make the M502 double-run replay diverge",
    mutate: (s: M503InvariantSnapshot) => ({ ...s, m502DeterministicReplayMatch: false }),
  },
] as const);

export async function observeM503InvariantSnapshot(): Promise<M503InvariantSnapshot> {
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const primary = m435.rankers.find((r) => r.rankerId === "SECANT_MODULUS_EQUIVALENT_LINEAR");
  const m417 = buildM417VirtualGpuMetricsFalsificationGateManifest();
  const m477 = buildM477EvalGateManifest();
  const m449 = runM449OodGeneralizationStressSuite();
  const outOfRange = m449.regimes.find((r) => r.regimeId === "EXTRAPOLATED_OUT_OF_RANGE");
  const m501 = await buildM501MerkleContinuityManifest();
  const m502 = await buildM502SloBudgetManifest();
  return Object.freeze({
    m434OverallRmse: round12(m434.overall.equivalentLinearRmse),
    m435HeldOutKendallTauB: primary ? primary.heldOutKendallTauVsLive : Number.NaN,
    m417RejectProbeCount: m417.rejectProbeCount,
    m417RejectProbesRejected: m417.rejectProbesRejected,
    m477AdversarialProbeCount: m477.adversarialProbeCount,
    m477AdversarialRejectedCount: m477.adversarialRejectedCount,
    m449OutOfRangePromotion: outOfRange ? outOfRange.promotion : "MISSING",
    m449OutOfRangeRmse: outOfRange ? round12(outOfRange.equivalentLinearRmse) : Number.NaN,
    m449NotPromotedRegimes: Object.freeze([...m449.notPromotedRegimes]),
    m501ContinuityVerified: m501.continuityVerified,
    m501ContinuityRootSha256: m501.continuityRootSha256,
    m502DeterministicReplayMatch: m502.deterministicReplayMatch,
  });
}

export async function buildM503DriftAlarmManifest(): Promise<M503DriftAlarmManifest> {
  const snapshot = await observeM503InvariantSnapshot();
  const liveEvaluation = evaluateM503Invariants(snapshot);
  const injections: M503RegressionInjectionResult[] = INJECTIONS.map((inj) => {
    const evaluation = evaluateM503Invariants(inj.mutate(snapshot));
    return Object.freeze({
      injectionId: inj.injectionId,
      description: inj.description,
      alarmTriggeredFailClosed: evaluation.alarmState === "ALARM_FAIL_CLOSED",
      breachedInvariantIds: evaluation.breachedInvariantIds,
    });
  });
  const detectedInjectionCount = injections.filter((i) => i.alarmTriggeredFailClosed).length;
  const allInjectionsDetectedFailClosed = detectedInjectionCount === injections.length;
  const allInvariantsHeld = liveEvaluation.alarmState === "CLEAR";

  const body: Omit<M503DriftAlarmManifest, "m503DriftAlarmManifestSha256"> = {
    contract: M503_CONTRACT,
    milestone: M503_MILESTONE,
    sequence: M503_SEQUENCE,
    pass: M503_PASS,
    snapshot,
    liveEvaluation,
    allInvariantsHeld,
    regressionInjections: Object.freeze({
      totalInjectionCount: injections.length,
      detectedInjectionCount,
      detectionRate: round12(detectedInjectionCount / injections.length),
      allInjectionsDetectedFailClosed,
      injections: Object.freeze(injections),
    }),
    driftAlarmReadiness: allInvariantsHeld && allInjectionsDetectedFailClosed ? "READY_FAIL_CLOSED" : "NOT_READY",
    preservedLearningEvidence: Object.freeze([
      "M449 EXTRAPOLATED_OUT_OF_RANGE remains NOT_PROMOTED (observed RMSE " + String(snapshot.m449OutOfRangeRmse) + ")",
      "M431 asymptotic regime blender, M436 tangent-step and M438 recursive-self non-wins remain preserved upstream",
    ]),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
      outOfRangeExtrapolationStatus: "NOT_PROMOTED" as const,
    }),
    honestyFooter: M503_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m503DriftAlarmManifestSha256: sha256Json(body) });
}

export async function verifyM503DriftAlarmManifest(candidate: unknown): Promise<M503Verification> {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m503DriftAlarmManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M503_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.driftAlarmReadiness !== "READY_FAIL_CLOSED") codes.push("REJECTED_DRIFT_ALARM_NOT_READY");
  if (candidate.allInvariantsHeld !== true) codes.push("REJECTED_INVARIANT_BREACH");
  const live = await buildM503DriftAlarmManifest();
  if (claimed !== live.m503DriftAlarmManifestSha256) codes.push("REJECTED_LIVE_MANIFEST_DRIFT");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
