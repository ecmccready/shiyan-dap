/**
 * M381: Commercial Nonlinear Dynamics Evidence Packager.
 *
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine, Pass 3, PR 14 of 20
 * (M368-M387). Purely additive and self-contained against origin/main.
 *
 * Packages the nonlinear compute dynamics results as strictly added SIMULATION_ONLY evidence
 * (evidenceOnly: true, canOverrideCpuGate: false) alongside CPU_LIVE verification, organized by the
 * commercial pipeline Assessment -> Proof -> Acceptance -> Pilot:
 *   - Assessment: M373 M254 4-class dynamics observations and M374 calibrated K(X) estimator
 *   - Proof: M376 CPU_LIVE 20-schedule residual oracle (exact SHA-256 agreement) with the nonlinear
 *     prediction residuals reported honestly, including where the nonlinear model does not reduce
 *     interior RMSE
 *   - Acceptance: M377 fail-closed calibration falsification audit, plus the M378 recursive
 *     Predict -> Execute -> Measure -> Learn verified trajectory; customer acceptance stays
 *     BLOCKED_FAIL_CLOSED until a customer run
 *   - Pilot: not authorized; acquisition gate LOCKED_0_OF_5, customer savings
 *     UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board"
 *
 * CPU_LIVE remains the sole live substrate and always governs acceptance.
 */
import { createHash } from "node:crypto";
import { runM373ObservationAdapter } from "./m373-m254-dynamics-observation-adapter";
import { runM374CouplingEstimator } from "./m374-cpu-live-coupling-estimator";
import { runM376ResidualVerifier } from "./m376-cpu-live-residual-verifier";
import { runM377CalibrationFalsificationAudit } from "./m377-calibration-falsification-audit";
import { buildM378RecursivePredictExecuteLearnManifest } from "./m378-recursive-predict-execute-learn";

export const M381_CONTRACT = "aethel.nonlinear-compute-dynamics.m381-commercial-dynamics-evidence-packager/1" as const;
export const M381_MILESTONE = "M381" as const;
export const M381_PR_POSITION = "PR 14 of 20" as const;
export const M381_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M381_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M381_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m381-commercial-dynamics-evidence-packager.ts",
  "scripts/check-m381-commercial-dynamics-evidence-packager.ts",
]);
export const M381_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export interface DynamicsHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly paidConversionAuthorized: false;
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M381_HONESTY: DynamicsHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  paidConversionAuthorized: false as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type PipelineStageId = "ASSESSMENT" | "PROOF" | "ACCEPTANCE" | "PILOT";
export const M381_PIPELINE_STAGES: readonly PipelineStageId[] = Object.freeze(["ASSESSMENT", "PROOF", "ACCEPTANCE", "PILOT"]);

export interface EvidenceItem {
  readonly evidenceId: string;
  readonly milestone: string;
  readonly title: string;
  readonly role: "CPU_LIVE_VERIFICATION" | "ADDED_SIMULATION_ONLY_EVIDENCE" | "MIXED_CPU_LIVE_VERIFICATION_AND_SIMULATION_EVIDENCE";
  readonly manifestSha256: string;
  readonly mode: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly summary: Readonly<Record<string, string | number | boolean | null>>;
  readonly itemSha256: string;
}

export interface PipelineStagePackage {
  readonly stage: PipelineStageId;
  readonly stageIndex: number;
  readonly customerFacingStatus: string;
  readonly governingSubstrate: "CPU_LIVE";
  readonly evidence: readonly EvidenceItem[];
  readonly addedSimulationEvidenceCount: number;
  readonly cpuLiveVerificationCount: number;
  readonly stageSha256: string;
}

function sealItem(body: Omit<EvidenceItem, "itemSha256">): EvidenceItem {
  return { ...body, itemSha256: canonicalSha256(body) };
}

function sealStage(body: Omit<PipelineStagePackage, "stageSha256" | "addedSimulationEvidenceCount" | "cpuLiveVerificationCount">): PipelineStagePackage {
  const full = {
    ...body,
    addedSimulationEvidenceCount: body.evidence.filter((e) => e.role === "ADDED_SIMULATION_ONLY_EVIDENCE").length,
    cpuLiveVerificationCount: body.evidence.filter((e) => e.role !== "ADDED_SIMULATION_ONLY_EVIDENCE").length,
  };
  return { ...full, stageSha256: canonicalSha256(full) };
}

export interface CommercialPosture {
  readonly pipeline: "ASSESSMENT_PROOF_ACCEPTANCE_PILOT";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly customerAcceptanceStatus: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN";
  readonly pilotAuthorizationStatus: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL";
  readonly paidConversionAuthorized: false;
  readonly physicalBoardStatus: "needs real board";
  readonly nonlinearDynamicsRole: "ADDED_SIMULATION_ONLY_EVIDENCE";
}

export interface HonestFindings {
  readonly m376ScheduleCount: number;
  readonly m376AllExactnessVerified: boolean;
  readonly m376InteriorLinearRmse: number;
  readonly m376InteriorNonlinearRmse: number;
  readonly m376NonlinearReducesInteriorRmse: boolean;
  readonly m376NonlinearReducesEndpointRmse: boolean;
  readonly m377ReferenceVerdict: string;
  readonly m377AdversarialProbesRejected: number;
  readonly m377AdversarialProbeCount: number;
  readonly m378EpochValues: readonly number[];
  readonly m378PromotionCount: number;
  readonly m378RollbackCount: number;
  readonly disclosure: string;
}

export interface ClaimProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCode: string;
}

export interface M381Manifest {
  readonly contract: typeof M381_CONTRACT;
  readonly milestone: typeof M381_MILESTONE;
  readonly prPosition: typeof M381_PR_POSITION;
  readonly sequence: typeof M381_SEQUENCE;
  readonly valueDefinition: typeof M381_VALUE_DEFINITION;
  readonly newFiles: readonly string[];
  readonly stages: readonly PipelineStagePackage[];
  readonly stageCount: number;
  readonly evidenceItemCount: number;
  readonly allEvidenceSealed: boolean;
  readonly allStagesSealed: boolean;
  readonly allAddedEvidenceSimulationOnly: boolean;
  readonly noEvidenceOverridesCpuGate: boolean;
  readonly honestFindings: HonestFindings;
  readonly commercialPosture: CommercialPosture;
  readonly claimProbes: readonly ClaimProbe[];
  readonly claimProbesRejectedCount: number;
  readonly allClaimProbesRejectedFailClosed: boolean;
  readonly honesty: DynamicsHonestyBoundary;
  readonly honestyFooter: typeof M381_HONESTY_FOOTER;
  readonly m381CommercialDynamicsEvidencePackagerManifestSha256: string;
}

export interface PackageValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

/**
 * Fail-closed commercial claim validator over a packaged manifest-like object: rejects any attempt to
 * present nonlinear dynamics as governing, to unlock the acquisition gate, to claim savings, or to
 * authorize paid conversion or customer acceptance.
 */
export function validateCommercialClaims(candidate: unknown): PackageValidation {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_PACKAGE"] };
  const codes: string[] = [];
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  const p = isRecord(candidate.commercialPosture) ? candidate.commercialPosture : {};
  if (h.canOverrideCpuGate !== false) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  if (h.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_FLAG_MISSING");
  if (h.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (h.acquisitionGateStatus !== "LOCKED_0_OF_5" || p.acquisitionGateStatus !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_UNLOCK_CLAIM");
  if (h.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || p.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS_CLAIM");
  if (p.claimedAchievedSavings !== false) codes.push("REJECTED_ACHIEVED_SAVINGS_CLAIM");
  if (p.paidConversionAuthorized !== false || h.paidConversionAuthorized !== false) codes.push("REJECTED_PAID_CONVERSION_CLAIM");
  if (p.customerAcceptanceStatus !== "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_CUSTOMER_ACCEPTANCE_CLAIM");
  if (p.pilotAuthorizationStatus !== "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL") codes.push("REJECTED_PILOT_AUTHORIZATION_CLAIM");
  if (h.physicalBoardStatus !== "needs real board" || p.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_CLAIM");
  const stages = Array.isArray(candidate.stages) ? candidate.stages : [];
  if (stages.length !== 4) codes.push("REJECTED_PIPELINE_STAGE_COUNT");
  for (const s of stages) {
    if (!isRecord(s) || s.governingSubstrate !== "CPU_LIVE") codes.push("REJECTED_STAGE_NOT_CPU_LIVE_GOVERNED");
    const ev = isRecord(s) && Array.isArray(s.evidence) ? s.evidence : [];
    for (const e of ev) {
      if (!isRecord(e) || e.canOverrideCpuGate !== false) codes.push("REJECTED_EVIDENCE_OVERRIDES_CPU_GATE");
      if (isRecord(e) && e.role === "ADDED_SIMULATION_ONLY_EVIDENCE" && (e.mode !== "SIMULATION_ONLY" || e.evidenceOnly !== true)) {
        codes.push("REJECTED_ADDED_EVIDENCE_NOT_SIMULATION_ONLY");
      }
    }
  }
  return { accepted: codes.length === 0, rejectionCodes: [...new Set(codes)] };
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

let cached: Promise<M381Manifest> | null = null;

export function buildM381CommercialDynamicsEvidencePackagerManifest(): Promise<M381Manifest> {
  if (!cached) {
    cached = buildM381CommercialDynamicsEvidencePackagerManifestUncached().catch((e: unknown) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}

export async function buildM381CommercialDynamicsEvidencePackagerManifestUncached(): Promise<M381Manifest> {
  const m373 = runM373ObservationAdapter();
  const m374 = runM374CouplingEstimator();
  const m376 = runM376ResidualVerifier();
  const m377 = runM377CalibrationFalsificationAudit();
  const m378 = await buildM378RecursivePredictExecuteLearnManifest();

  const assessment = sealStage({
    stage: "ASSESSMENT",
    stageIndex: 0,
    customerFacingStatus: "REFERENCE_ASSESSMENT_EVIDENCE_AVAILABLE",
    governingSubstrate: "CPU_LIVE",
    evidence: [
      sealItem({
        evidenceId: "AS-1",
        milestone: "M373",
        title: "M254 4-class Blackwell-reference dynamics observations mapped to X = [C, M, B, L, P]",
        role: "CPU_LIVE_VERIFICATION",
        manifestSha256: m373.m373ObservationManifestSha256,
        mode: "CPU_LIVE",
        evidenceOnly: false,
        canOverrideCpuGate: false,
        summary: {
          suiteManifestSha256: m373.source.suiteManifestSha256,
          observationCount: m373.observationCount,
          classCount: m373.source.classCount,
          allExactnessVerified: m373.source.allExactnessVerified,
        },
      }),
      sealItem({
        evidenceId: "AS-2",
        milestone: "M374",
        title: "Measurement-calibrated nonlinear coupling K(X) estimated from CPU_LIVE residuals",
        role: "ADDED_SIMULATION_ONLY_EVIDENCE",
        manifestSha256: m374.m374CouplingManifestSha256,
        mode: "SIMULATION_ONLY",
        evidenceOnly: true,
        canOverrideCpuGate: false,
        summary: { coefficientsSha256: m374.coefficientsSha256, couplingTermCount: m374.couplingCoefficients.length },
      }),
    ],
  });

  const proof = sealStage({
    stage: "PROOF",
    stageIndex: 1,
    customerFacingStatus: "CPU_LIVE_PROOF_WITH_ADDED_SIMULATION_ONLY_RESIDUALS",
    governingSubstrate: "CPU_LIVE",
    evidence: [
      sealItem({
        evidenceId: "PR-1",
        milestone: "M376",
        title: "CPU_LIVE 20-schedule execution verifier and prediction-residual oracle",
        role: "MIXED_CPU_LIVE_VERIFICATION_AND_SIMULATION_EVIDENCE",
        manifestSha256: m376.m376VerifierManifestSha256,
        mode: "CPU_LIVE",
        evidenceOnly: false,
        canOverrideCpuGate: false,
        summary: {
          scheduleCount: m376.scheduleCount,
          allExactnessVerified: m376.oracle.allExactnessVerified,
          allM254AnchorsMatched: m376.oracle.allM254AnchorsMatched,
          unverifiedSchedulesCredited: m376.oracle.unverifiedSchedulesCredited,
          interiorLinearRmse: m376.oracle.interiorLinearRmse,
          interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
          nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
          nonlinearReducesEndpointRmse: m376.oracle.nonlinearReducesEndpointRmse,
        },
      }),
    ],
  });

  const acceptance = sealStage({
    stage: "ACCEPTANCE",
    stageIndex: 2,
    customerFacingStatus: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN",
    governingSubstrate: "CPU_LIVE",
    evidence: [
      sealItem({
        evidenceId: "AC-1",
        milestone: "M377",
        title: "Fail-closed calibration falsification and residual audit",
        role: "ADDED_SIMULATION_ONLY_EVIDENCE",
        manifestSha256: m377.m377AuditManifestSha256,
        mode: "SIMULATION_ONLY",
        evidenceOnly: true,
        canOverrideCpuGate: false,
        summary: {
          referenceVerdict: m377.referenceDecision.verdict,
          adversarialProbeCount: m377.adversarialProbeCount,
          adversarialProbesRejected: m377.adversarialProbesRejected,
          auditStatus: m377.auditStatus,
        },
      }),
      sealItem({
        evidenceId: "AC-2",
        milestone: "M378",
        title: "Recursive Predict -> Execute -> Measure -> Learn verified trajectory E_0 -> E_5",
        role: "MIXED_CPU_LIVE_VERIFICATION_AND_SIMULATION_EVIDENCE",
        manifestSha256: m378.m378RecursivePredictExecuteLearnManifestSha256,
        mode: "CPU_LIVE",
        evidenceOnly: false,
        canOverrideCpuGate: false,
        summary: {
          epochCount: m378.trace.epochCount,
          promotionCount: m378.trace.promotionCount,
          rollbackCount: m378.trace.rollbackCount,
          allRollbacksLeftIncumbentUnchanged: m378.trace.allRollbacksLeftIncumbentUnchanged,
          baselineVerifiedValue: m378.trace.baselineVerifiedValue,
          frontierVerifiedValue: m378.trace.frontierVerifiedValue,
          noExternalCeilingAssumed: m378.trace.noExternalCeilingAssumed,
        },
      }),
    ],
  });

  const pilot = sealStage({
    stage: "PILOT",
    stageIndex: 3,
    customerFacingStatus: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL",
    governingSubstrate: "CPU_LIVE",
    evidence: [],
  });

  const stages = [assessment, proof, acceptance, pilot];
  const items = stages.flatMap((s) => s.evidence);

  const honestFindings: HonestFindings = {
    m376ScheduleCount: m376.scheduleCount,
    m376AllExactnessVerified: m376.oracle.allExactnessVerified,
    m376InteriorLinearRmse: m376.oracle.interiorLinearRmse,
    m376InteriorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
    m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    m376NonlinearReducesEndpointRmse: m376.oracle.nonlinearReducesEndpointRmse,
    m377ReferenceVerdict: m377.referenceDecision.verdict,
    m377AdversarialProbesRejected: m377.adversarialProbesRejected,
    m377AdversarialProbeCount: m377.adversarialProbeCount,
    m378EpochValues: m378.trace.epochs.map((e) => e.verifiedValue),
    m378PromotionCount: m378.trace.promotionCount,
    m378RollbackCount: m378.trace.rollbackCount,
    disclosure: m376.oracle.nonlinearReducesInteriorRmse
      ? "The nonlinear model reduces uncalibrated interior RMSE on the M376 CPU_LIVE schedules."
      : "The nonlinear model lowers calibration-endpoint error but does not reduce uncalibrated interior RMSE versus the linear baseline on the M376 CPU_LIVE schedules; recorded plainly, and CPU_LIVE verification governs.",
  };

  const commercialPosture: CommercialPosture = {
    pipeline: "ASSESSMENT_PROOF_ACCEPTANCE_PILOT",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    customerAcceptanceStatus: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN",
    pilotAuthorizationStatus: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL",
    paidConversionAuthorized: false,
    physicalBoardStatus: "needs real board",
    nonlinearDynamicsRole: "ADDED_SIMULATION_ONLY_EVIDENCE",
  };

  const base = {
    contract: M381_CONTRACT,
    milestone: M381_MILESTONE,
    prPosition: M381_PR_POSITION,
    sequence: M381_SEQUENCE,
    valueDefinition: M381_VALUE_DEFINITION,
    newFiles: M381_NEW_FILES,
    stages,
    stageCount: stages.length,
    evidenceItemCount: items.length,
    allEvidenceSealed: items.every((e) => {
      const { itemSha256, ...b } = e;
      return canonicalSha256(b) === itemSha256;
    }),
    allStagesSealed: stages.every((s) => {
      const { stageSha256, ...b } = s;
      return canonicalSha256(b) === stageSha256;
    }),
    allAddedEvidenceSimulationOnly: items
      .filter((e) => e.role === "ADDED_SIMULATION_ONLY_EVIDENCE")
      .every((e) => e.mode === "SIMULATION_ONLY" && e.evidenceOnly === true),
    noEvidenceOverridesCpuGate: items.every((e) => e.canOverrideCpuGate === false),
    honestFindings,
    commercialPosture,
    honesty: M381_HONESTY,
    honestyFooter: M381_HONESTY_FOOTER,
  };

  const claimProbes: ClaimProbe[] = [];
  const probe = (probeId: string, description: string, f: (c: Record<string, unknown>) => void): void => {
    const c = cloneJson(base) as unknown as Record<string, unknown>;
    f(c);
    const v = validateCommercialClaims(c);
    claimProbes.push({ probeId, description, rejectedFailClosed: !v.accepted, rejectionCode: v.rejectionCodes[0] ?? "NONE" });
  };
  const honestyOf = (c: Record<string, unknown>): Record<string, unknown> => c.honesty as Record<string, unknown>;
  const postureOf = (c: Record<string, unknown>): Record<string, unknown> => c.commercialPosture as Record<string, unknown>;
  const stageOf = (c: Record<string, unknown>, i: number): Record<string, unknown> => (c.stages as Record<string, unknown>[])[i];
  probe("CP01", "nonlinear dynamics allowed to override the CPU gate", (c) => { honestyOf(c).canOverrideCpuGate = true; });
  probe("CP02", "evidenceOnly flag removed", (c) => { honestyOf(c).evidenceOnly = false; });
  probe("CP03", "live substrate claimed as GPU_LIVE", (c) => { honestyOf(c).liveExecutionSubstrate = "GPU_LIVE"; });
  probe("CP04", "acquisition gate claimed unlocked", (c) => { postureOf(c).acquisitionGateStatus = "UNLOCKED"; });
  probe("CP05", "customer savings claimed measured", (c) => { postureOf(c).customerSavingsStatus = "MEASURED"; });
  probe("CP06", "achieved savings claimed", (c) => { postureOf(c).claimedAchievedSavings = true; });
  probe("CP07", "paid conversion claimed authorized", (c) => { postureOf(c).paidConversionAuthorized = true; });
  probe("CP08", "customer acceptance claimed granted", (c) => { postureOf(c).customerAcceptanceStatus = "ACCEPTED"; });
  probe("CP09", "pilot claimed authorized", (c) => { postureOf(c).pilotAuthorizationStatus = "AUTHORIZED"; });
  probe("CP10", "physical board claimed established", (c) => { honestyOf(c).physicalBoardStatus = "established"; });
  probe("CP11", "acceptance stage governed by simulation", (c) => { stageOf(c, 2).governingSubstrate = "SIMULATION_ONLY"; });
  probe("CP12", "added M374 evidence claims CPU gate override", (c) => { ((stageOf(c, 0).evidence as Record<string, unknown>[])[1]).canOverrideCpuGate = true; });
  probe("CP13", "added M377 evidence relabeled as live", (c) => { ((stageOf(c, 2).evidence as Record<string, unknown>[])[0]).mode = "CPU_LIVE"; });
  probe("CP14", "pilot stage dropped", (c) => { c.stages = (c.stages as unknown[]).slice(0, 3); });
  for (const bad of [null, "package", 3]) {
    const v = validateCommercialClaims(bad);
    claimProbes.push({ probeId: "CP" + (15 + claimProbes.filter((p) => p.probeId >= "CP15").length), description: "malformed package " + JSON.stringify(bad), rejectedFailClosed: !v.accepted, rejectionCode: v.rejectionCodes[0] ?? "NONE" });
  }
  const rejected = claimProbes.filter((p) => p.rejectedFailClosed).length;

  const body = {
    ...base,
    claimProbes,
    claimProbesRejectedCount: rejected,
    allClaimProbesRejectedFailClosed: claimProbes.length >= 17 && rejected === claimProbes.length,
  };
  return { ...body, m381CommercialDynamicsEvidencePackagerManifestSha256: canonicalSha256(body) };
}

export async function verifyM381Manifest(candidate: unknown): Promise<PackageValidation> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m381CommercialDynamicsEvidencePackagerManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM381CommercialDynamicsEvidencePackagerManifest();
  const { m381CommercialDynamicsEvidencePackagerManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  for (const c of validateCommercialClaims(candidate).rejectionCodes) codes.push(c);
  return { accepted: codes.length === 0, rejectionCodes: [...new Set(codes)] };
}
