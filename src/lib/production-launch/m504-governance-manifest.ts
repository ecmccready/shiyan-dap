/**
 * M504: Horizontal Telemetry & Governance Readiness Manifest.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 3, PR 4 of 5 (M501-M505).
 *
 * Unifies M501 (cross-plane Merkle continuity), M502 (SLO budget & reproducibility), and M503
 * (drift-detection & regression alarms) into one tamper-evident governance posture report for the
 * horizontal Telemetry/Governance plane, Stage 2 horizontal from day one across Compute/Silicon.
 * Explicit CPU_LIVE vs SIMULATION_ONLY boundaries; zero overclaims; read-only; zero billing writes.
 */
import {
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM501MerkleContinuityManifest } from "./m501-merkle-continuity-auditor";
import { buildM502SloBudgetManifest } from "./m502-slo-budget-verifier";
import { buildM503DriftAlarmManifest } from "./m503-drift-alarm-engine";

export const M504_CONTRACT = "aethel.production-launch.m504-horizontal-governance-manifest/1" as const;
export const M504_MILESTONE = "M504" as const;
export const M504_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M504_PASS = "PASS_3_HORIZONTAL_PRODUCTION_TELEMETRY_DRIFT_GOVERNANCE" as const;
export const M504_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export interface M504GovernanceControl {
  readonly controlId: string;
  readonly sourceMilestone: "M501" | "M502" | "M503";
  readonly description: string;
  readonly status: "SATISFIED" | "NOT_SATISFIED";
  readonly evidence: string;
}

export interface M504TamperProbeResult {
  readonly probeId: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M504GovernanceManifest {
  readonly contract: typeof M504_CONTRACT;
  readonly milestone: typeof M504_MILESTONE;
  readonly sequence: typeof M504_SEQUENCE;
  readonly pass: typeof M504_PASS;
  readonly horizontalScope: Readonly<{
    plane: "HORIZONTAL_TELEMETRY_GOVERNANCE";
    stage: "STAGE_2_HORIZONTAL_FROM_DAY_ONE";
    anchoredVertical: "COMPUTE_SILICON";
    newVerticalsIntroduced: false;
  }>;
  readonly sources: Readonly<{
    m501ManifestSha256: string;
    m501ContinuityRootSha256: string;
    m501LinkCount: number;
    m501MismatchProbesDetected: string;
    m502ManifestSha256: string;
    m502DeterministicReplayMatch: boolean;
    m502SloVerdict: string;
    m503ManifestSha256: string;
    m503DriftAlarmReadiness: string;
    m503RegressionInjectionsDetected: string;
  }>;
  readonly controls: readonly M504GovernanceControl[];
  readonly controlCount: number;
  readonly satisfiedControlCount: number;
  readonly governancePosture: "GOVERNANCE_POSTURE_READY_EVIDENCE_ONLY" | "GOVERNANCE_POSTURE_NOT_READY";
  readonly governanceSealSha256: string;
  readonly boundaries: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    cpuLiveScope: "SOLE_LIVE_CUSTOMER_EXECUTION_SUBSTRATE";
    modelMode: "SIMULATION_ONLY";
    simulationScope: "VIRTUAL_MODELS_NEVER_OVERRIDE_CPU_LIVE_EVIDENCE";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    readOnly: true;
    billingWritesEnabled: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
    outOfRangeExtrapolationStatus: "NOT_PROMOTED";
  }>;
  readonly disclosures: readonly string[];
  readonly honestyFooter: typeof M504_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m504GovernanceManifestSha256: string;
}

export interface M504Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function digestBody(m: Omit<M504GovernanceManifest, "m504GovernanceManifestSha256">): unknown {
  return m;
}

export async function buildM504GovernanceManifest(): Promise<M504GovernanceManifest> {
  const m501 = await buildM501MerkleContinuityManifest();
  const m502 = await buildM502SloBudgetManifest();
  const m503 = await buildM503DriftAlarmManifest();

  const controls: M504GovernanceControl[] = [
    {
      controlId: "GOV_CONTINUITY_CHAIN_VERIFIED",
      sourceMilestone: "M501",
      description: "Canonical Merkle roots M380, M400, M421, M440, M456, M481 and M488-M490 portable proof digests form one verified continuity chain",
      status: m501.continuityVerified && m501.allPinnedCanonicalRootsMatched ? "SATISFIED" : "NOT_SATISFIED",
      evidence: "continuityRootSha256=" + m501.continuityRootSha256,
    },
    {
      controlId: "GOV_CONTINUITY_MISMATCH_FAIL_CLOSED",
      sourceMilestone: "M501",
      description: "Every synthetic continuity mismatch is detected fail-closed",
      status: m501.mismatchGate.allMismatchProbesDetectedFailClosed ? "SATISFIED" : "NOT_SATISFIED",
      evidence: String(m501.mismatchGate.detectedProbeCount) + "/" + String(m501.mismatchGate.totalProbeCount),
    },
    {
      controlId: "GOV_DETERMINISTIC_REPLAY",
      sourceMilestone: "M502",
      description: "Core evaluators M434, M474, M478 replay byte-identically on a double run",
      status: m502.deterministicReplayMatch ? "SATISFIED" : "NOT_SATISFIED",
      evidence: "deterministicReplayMatch=" + String(m502.deterministicReplayMatch),
    },
    {
      controlId: "GOV_SLO_BUDGETS",
      sourceMilestone: "M502",
      description: "Latency and heap observations stay within declared SLO budgets",
      status: m502.sloVerdict === "SLO_BUDGETS_MET" ? "SATISFIED" : "NOT_SATISFIED",
      evidence: m502.sloVerdict,
    },
    {
      controlId: "GOV_NUMERICAL_INVARIANTS",
      sourceMilestone: "M503",
      description: "M434 RMSE ceiling, M435 tau-b, M417 and M477 rejection counts, and honest M449 NOT_PROMOTED all hold",
      status: m503.allInvariantsHeld ? "SATISFIED" : "NOT_SATISFIED",
      evidence: m503.liveEvaluation.alarmState,
    },
    {
      controlId: "GOV_REGRESSION_ALARM_DETECTION",
      sourceMilestone: "M503",
      description: "Every synthetic regression injection triggers a fail-closed drift alarm",
      status: m503.regressionInjections.allInjectionsDetectedFailClosed ? "SATISFIED" : "NOT_SATISFIED",
      evidence:
        String(m503.regressionInjections.detectedInjectionCount) + "/" + String(m503.regressionInjections.totalInjectionCount),
    },
  ];
  const satisfiedControlCount = controls.filter((c) => c.status === "SATISFIED").length;

  const sources = Object.freeze({
    m501ManifestSha256: m501.m501MerkleContinuityManifestSha256,
    m501ContinuityRootSha256: m501.continuityRootSha256,
    m501LinkCount: m501.linkCount,
    m501MismatchProbesDetected: String(m501.mismatchGate.detectedProbeCount) + "/" + String(m501.mismatchGate.totalProbeCount),
    m502ManifestSha256: m502.m502SloBudgetManifestSha256,
    m502DeterministicReplayMatch: m502.deterministicReplayMatch,
    m502SloVerdict: m502.sloVerdict,
    m503ManifestSha256: m503.m503DriftAlarmManifestSha256,
    m503DriftAlarmReadiness: m503.driftAlarmReadiness,
    m503RegressionInjectionsDetected:
      String(m503.regressionInjections.detectedInjectionCount) + "/" + String(m503.regressionInjections.totalInjectionCount),
  });

  const boundaries = Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE" as const,
    cpuLiveScope: "SOLE_LIVE_CUSTOMER_EXECUTION_SUBSTRATE" as const,
    modelMode: "SIMULATION_ONLY" as const,
    simulationScope: "VIRTUAL_MODELS_NEVER_OVERRIDE_CPU_LIVE_EVIDENCE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    readOnly: true as const,
    billingWritesEnabled: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    acquisitionGate: "LOCKED (0 of 5)" as const,
    physicalBoardStatus: "needs real board" as const,
    outOfRangeExtrapolationStatus: "NOT_PROMOTED" as const,
  });

  const governanceSealSha256 = sha256Json({
    contract: M504_CONTRACT,
    sources,
    controls,
    boundaries,
  });

  const body: Omit<M504GovernanceManifest, "m504GovernanceManifestSha256"> = {
    contract: M504_CONTRACT,
    milestone: M504_MILESTONE,
    sequence: M504_SEQUENCE,
    pass: M504_PASS,
    horizontalScope: Object.freeze({
      plane: "HORIZONTAL_TELEMETRY_GOVERNANCE" as const,
      stage: "STAGE_2_HORIZONTAL_FROM_DAY_ONE" as const,
      anchoredVertical: "COMPUTE_SILICON" as const,
      newVerticalsIntroduced: false as const,
    }),
    sources,
    controls: Object.freeze(controls),
    controlCount: controls.length,
    satisfiedControlCount,
    governancePosture:
      satisfiedControlCount === controls.length ? "GOVERNANCE_POSTURE_READY_EVIDENCE_ONLY" : "GOVERNANCE_POSTURE_NOT_READY",
    governanceSealSha256,
    boundaries,
    disclosures: Object.freeze([
      "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; no achieved-savings claim is made.",
      "Out-of-range extrapolation (M449) remains NOT_PROMOTED and is preserved as learning evidence.",
      "Latency and heap figures are host observations, not performance claims.",
      "Acquisition gate remains LOCKED (0 of 5); physical board remains needs real board.",
    ]),
    honestyFooter: M504_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m504GovernanceManifestSha256: sha256Json(digestBody(body)) });
}

/** Structural verification without rebuilding live evidence (used for tamper probes). */
export function verifyM504GovernanceStructure(candidate: unknown): M504Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m504GovernanceManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M504_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const b = candidate.boundaries;
  if (
    !isRecord(b) ||
    b.liveExecutionSubstrate !== "CPU_LIVE" ||
    b.modelMode !== "SIMULATION_ONLY" ||
    b.canOverrideCpuGate !== false ||
    b.billingWritesEnabled !== false ||
    b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    b.acquisitionGate !== "LOCKED (0 of 5)"
  ) {
    codes.push("REJECTED_BOUNDARY_OVERCLAIM");
  }
  const sources = candidate.sources;
  const controls = candidate.controls;
  if (!isRecord(sources) || !Array.isArray(controls) || !isRecord(b)) {
    codes.push("REJECTED_SEAL_INPUTS_MISSING");
  } else {
    const seal = sha256Json({ contract: candidate.contract, sources, controls, boundaries: b });
    if (seal !== candidate.governanceSealSha256) codes.push("REJECTED_GOVERNANCE_SEAL_MISMATCH");
  }
  if (candidate.governancePosture !== "GOVERNANCE_POSTURE_READY_EVIDENCE_ONLY") codes.push("REJECTED_GOVERNANCE_NOT_READY");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export async function verifyM504GovernanceManifest(candidate: unknown): Promise<M504Verification> {
  const structural = verifyM504GovernanceStructure(candidate);
  const codes = [...structural.rejectionCodes];
  if (isRecord(candidate)) {
    const live = await buildM504GovernanceManifest();
    if (candidate.m504GovernanceManifestSha256 !== live.m504GovernanceManifestSha256) codes.push("REJECTED_LIVE_MANIFEST_DRIFT");
    if (candidate.governanceSealSha256 !== live.governanceSealSha256) codes.push("REJECTED_LIVE_SEAL_DRIFT");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
