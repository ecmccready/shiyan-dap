/**
 * M451: Compute/Silicon 4-Stage Commercial Pipeline Readiness Model.
 *
 * Commercial Launch Readiness (Compute/Silicon First Vertical), Pass 1, PR 4 of 5 (M448-M452).
 *
 * Models the 4-stage Compute/Silicon customer pipeline:
 *   1. ASSESSMENT    -> CPU_LIVE workload intake & baseline qualification
 *   2. PROOF         -> Deterministic CPU_LIVE replay + SHA-256 verification (Virtual Silicon / Virtual GPU as evidenceOnly)
 *   3. ACCEPTANCE    -> Buyer-signed acceptance on CPU_LIVE + honest non-win disclosure pack (Virtual Silicon / Virtual GPU as evidenceOnly)
 *   4. PILOT_LICENSE -> Paid pilot / license conversion (gated on live customer run; acquisition gate LOCKED 0 of 5)
 *
 * Strict invariants:
 *   - Virtual Silicon / Virtual GPU evidence appears ONLY in Proof and Acceptance, strictly evidenceOnly: true
 *   - canOverrideCpuGate: false across every stage
 *   - customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"
 *   - acquisitionGateLocked: true (0 of 5)
 */
import {
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM450CommercialValuePositionManifest } from "./m450-value-position";

export const M451_CONTRACT = "aethel.commercial-launch.m451-commercial-pipeline-readiness/1" as const;
export const M451_MILESTONE = "M451" as const;
export const M451_SEQUENCE = "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;
export const M451_PASS = "PASS_1_CONSISTENCY_OOD_VALUE_PIPELINE_GATE" as const;
export const M451_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type PipelineStageId = "ASSESSMENT" | "PROOF" | "ACCEPTANCE" | "PILOT_LICENSE";
export type StageReadinessState = "READY_FOR_CUSTOMER_INTAKE" | "READY_WITH_EVIDENCE_BOUNDARY" | "GATED_ON_CUSTOMER_RUN";

export interface PipelineStageGate {
  readonly stageOrder: 1 | 2 | 3 | 4;
  readonly stageId: PipelineStageId;
  readonly displayLabel: string;
  readonly surfaceRoute: string;
  readonly readinessState: StageReadinessState;
  readonly executionSubstrate: "CPU_LIVE";
  readonly virtualSiliconIncluded: boolean;
  readonly virtualGpuIncluded: boolean;
  readonly virtualEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly entryCriteria: readonly string[];
  readonly exitArtifacts: readonly string[];
  readonly blockingBoundary: string;
}

export interface AcquisitionGateStatus {
  readonly locked: true;
  readonly metCount: 0;
  readonly requiredCount: 5;
  readonly label: "LOCKED (0 of 5)";
  readonly unlockRequirements: readonly string[];
}

export interface M451CommercialPipelineReadinessManifest {
  readonly contract: typeof M451_CONTRACT;
  readonly milestone: typeof M451_MILESTONE;
  readonly sequence: typeof M451_SEQUENCE;
  readonly pass: typeof M451_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly valuePositionManifestSha256: string;
  readonly stageCount: 4;
  readonly stages: readonly PipelineStageGate[];
  readonly virtualEvidenceRestrictedToProofAndAcceptance: boolean;
  readonly acquisitionGate: AcquisitionGateStatus;
  readonly commercialPosture: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    evidenceOnlyForVirtualModels: true;
    canOverrideCpuGate: false;
    acquisitionGateLocked: true;
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M451_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m451CommercialPipelineReadinessManifestSha256: string;
}

export interface M451Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function buildM451CommercialPipelineReadinessManifest(): M451CommercialPipelineReadinessManifest {
  const valuePos = buildM450CommercialValuePositionManifest();

  const stages: readonly PipelineStageGate[] = Object.freeze([
    Object.freeze({
      stageOrder: 1 as const,
      stageId: "ASSESSMENT" as const,
      displayLabel: "Assessment",
      surfaceRoute: "/",
      readinessState: "READY_FOR_CUSTOMER_INTAKE" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualSiliconIncluded: false,
      virtualGpuIncluded: false,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      entryCriteria: Object.freeze([
        "Customer Compute/Silicon workload specification and determinism scope",
        "Explicit acknowledgement that CPU_LIVE is the sole live execution substrate",
      ]),
      exitArtifacts: Object.freeze([
        "Qualified CPU_LIVE baseline profile",
        "Scoped proof plan with pre-execution SHA-256 commitment",
      ]),
      blockingBoundary: "No customer savings claimed at intake; Virtual Silicon is excluded from entry gating.",
    }),
    Object.freeze({
      stageOrder: 2 as const,
      stageId: "PROOF" as const,
      displayLabel: "Proof",
      surfaceRoute: "/workbench",
      readinessState: "READY_WITH_EVIDENCE_BOUNDARY" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualSiliconIncluded: true,
      virtualGpuIncluded: true,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      entryCriteria: Object.freeze([
        "Completed Assessment baseline on CPU_LIVE",
        "Deterministic replay harness with SHA-256 exactness verification",
      ]),
      exitArtifacts: Object.freeze([
        "CPU_LIVE verified cost & rank replay pack",
        "SIMULATION_ONLY Virtual GPU bottleneck & Equivalent-Linear evidence appendix (evidenceOnly: true)",
        "Explicit non-win & rollback disclosure ledger",
      ]),
      blockingBoundary: "Virtual Silicon and Virtual GPU outputs are strictly evidenceOnly: true and canOverrideCpuGate: false.",
    }),
    Object.freeze({
      stageOrder: 3 as const,
      stageId: "ACCEPTANCE" as const,
      displayLabel: "Acceptance",
      surfaceRoute: "/workbench/equivalent-linear",
      readinessState: "READY_WITH_EVIDENCE_BOUNDARY" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualSiliconIncluded: true,
      virtualGpuIncluded: true,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      entryCriteria: Object.freeze([
        "All CPU_LIVE Proof exactness checks verified by SHA-256",
        "Buyer review of honest non-win & OOD generalization disclosures",
      ]),
      exitArtifacts: Object.freeze([
        "Signed CPU_LIVE acceptance record",
        "Cryptographically sealed Merkle provenance bundle (M380 -> M400 -> M421 -> M440)",
      ]),
      blockingBoundary: "Acceptance depends strictly on verified CPU_LIVE criteria; simulated projections never override the CPU gate.",
    }),
    Object.freeze({
      stageOrder: 4 as const,
      stageId: "PILOT_LICENSE" as const,
      displayLabel: "Pilot / License",
      surfaceRoute: "/launch",
      readinessState: "GATED_ON_CUSTOMER_RUN" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualSiliconIncluded: false,
      virtualGpuIncluded: false,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      entryCriteria: Object.freeze([
        "Signed Acceptance artifact on customer CPU_LIVE workload",
        "Verified customer-run economics replacing UNMEASURED_UNTIL_CUSTOMER_RUN",
      ]),
      exitArtifacts: Object.freeze([
        "Paid Compute/Silicon pilot or license agreement",
        "Return handoff into Workspace A for recurring verified runs",
      ]),
      blockingBoundary: "Acquisition gate remains LOCKED (0 of 5) and customerSavingsStatus remains UNMEASURED_UNTIL_CUSTOMER_RUN until live customer runs complete.",
    }),
  ]);

  const virtualEvidenceRestrictedToProofAndAcceptance = stages.every((s) => {
    const expectsVirtual = s.stageId === "PROOF" || s.stageId === "ACCEPTANCE";
    return s.virtualSiliconIncluded === expectsVirtual && s.virtualGpuIncluded === expectsVirtual;
  });

  const acquisitionGate: AcquisitionGateStatus = Object.freeze({
    locked: true as const,
    metCount: 0 as const,
    requiredCount: 5 as const,
    label: HONESTY_POSTURE.commercialPosture.acquisitionGate,
    unlockRequirements: Object.freeze([
      "1. External customer CPU_LIVE baseline completed",
      "2. Verified Proof replay signed by customer",
      "3. Customer Acceptance criteria satisfied on CPU_LIVE",
      "4. Measured customer savings recorded from live customer run",
      "5. Paid pilot or license conversion executed",
    ]),
  });

  const body = {
    contract: M451_CONTRACT,
    milestone: M451_MILESTONE,
    sequence: M451_SEQUENCE,
    pass: M451_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    valuePositionManifestSha256: valuePos.m450CommercialValuePositionManifestSha256,
    stageCount: 4 as const,
    stages,
    virtualEvidenceRestrictedToProofAndAcceptance,
    acquisitionGate,
    commercialPosture: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      claimedAchievedSavings: false as const,
      evidenceOnlyForVirtualModels: true as const,
      canOverrideCpuGate: false as const,
      acquisitionGateLocked: true as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M451_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m451CommercialPipelineReadinessManifestSha256: sha256Json(body),
  });
}

export function verifyM451CommercialPipelineReadinessManifest(candidate: unknown): M451Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m451CommercialPipelineReadinessManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM451CommercialPipelineReadinessManifest();
  if (claimed !== live.m451CommercialPipelineReadinessManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.virtualEvidenceRestrictedToProofAndAcceptance !== true) {
    codes.push("REJECTED_VIRTUAL_EVIDENCE_SCOPE_VIOLATION");
  }
  const cp = isRecord(candidate.commercialPosture) ? candidate.commercialPosture : {};
  if (
    cp.canOverrideCpuGate !== false ||
    cp.evidenceOnlyForVirtualModels !== true ||
    cp.acquisitionGateLocked !== true ||
    cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN"
  ) {
    codes.push("REJECTED_COMMERCIAL_BOUNDARY_VIOLATION");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
