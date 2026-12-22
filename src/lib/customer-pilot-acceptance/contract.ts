/**
 * M198 - Customer Pilot Intake, Baseline-vs-Optimized Acceptance Handshake
 * & Commercial Conversion Gate (aethel.customer-pilot-acceptance/1).
 *
 * Pure types, constants, canonical SHA-256 / HMAC-SHA256 sealing helpers,
 * and strict vertical-separation / honest-boundary definitions for Shiyan's
 * Compute / Silicon front-door commercial pilot workflow.
 *
 * Core value metric: Verified useful outcomes / Total compute cost.
 * All live execution is CPU_LIVE; Virtual Silicon is strictly SIMULATION_ONLY
 * and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { VALID_CPU_FAMILIES, type CommercialVertical } from "../commercial-progression/contract";
import type { ProofAcceptanceAnnex } from "../multiscale-virtual-chip/contract";

export const CUSTOMER_PILOT_ACCEPTANCE_CONTRACT = "aethel.customer-pilot-acceptance/1" as const;
export const CUSTOMER_PILOT_ACCEPTANCE_SCHEMA = "aethel.customer-pilot-acceptance-certificate/1" as const;
export const PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA = "aethel.pilot-human-commitment-approval/1" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const FRONT_DOOR_VERTICAL: CommercialVertical = "COMPUTE_SILICON";
export const ACQUISITION_GATE_NOTE = "Acquisition gate LOCKED (0 of 5)" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type PilotPipelineStage =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A_INTAKE"
  | "WORKBENCH_B_EXECUTION"
  | "PROOF_EVIDENCE"
  | "ACCEPTANCE_REVIEW"
  | "PAID_CONVERSION_APPROVAL"
  | "WORKSPACE_A_ACTIVE_LOOP";

export const PILOT_PIPELINE_STAGES: readonly PilotPipelineStage[] = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A_INTAKE",
  "WORKBENCH_B_EXECUTION",
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
  "PAID_CONVERSION_APPROVAL",
  "WORKSPACE_A_ACTIVE_LOOP",
]);

export const VIRTUAL_SILICON_ALLOWED_STAGES: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"] = Object.freeze([
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
]);

export interface HonestBoundaries {
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly physicalBoard: "needs real board";
}

export const HONEST_BOUNDARIES: HonestBoundaries = Object.freeze({
  boundaryStrip: BOUNDARY_STRIP,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: ACQUISITION_GATE_NOTE,
  physicalBoard: "needs real board",
});

export interface PilotAcquisitionGate {
  readonly gateState: "LOCKED";
  readonly verifiedExternalCustomerProofs: 0;
  readonly requiredExternalCustomerProofs: 5;
  readonly note: typeof ACQUISITION_GATE_NOTE;
}

export const PILOT_ACQUISITION_GATE: PilotAcquisitionGate = Object.freeze({
  gateState: "LOCKED",
  verifiedExternalCustomerProofs: 0,
  requiredExternalCustomerProofs: 5,
  note: ACQUISITION_GATE_NOTE,
});

export interface PilotFamilyCatalogEntry {
  readonly familyId: CpuFamilyId;
  readonly defaultSize: number;
  readonly minSize: number;
  readonly maxSize: number;
  readonly substrate: "CPU_LIVE";
  readonly verifier: "m172-independent-reference-oracle";
}

export const PILOT_WORKLOAD_CATALOG: readonly PilotFamilyCatalogEntry[] = Object.freeze([
  Object.freeze({ familyId: "int-matmul", defaultSize: 96, minSize: 16, maxSize: 256, substrate: "CPU_LIVE", verifier: "m172-independent-reference-oracle" }),
  Object.freeze({ familyId: "int-gram", defaultSize: 96, minSize: 16, maxSize: 256, substrate: "CPU_LIVE", verifier: "m172-independent-reference-oracle" }),
  Object.freeze({ familyId: "int-sort", defaultSize: 4096, minSize: 256, maxSize: 16384, substrate: "CPU_LIVE", verifier: "m172-independent-reference-oracle" }),
  Object.freeze({ familyId: "modp-convolution", defaultSize: 512, minSize: 64, maxSize: 2048, substrate: "CPU_LIVE", verifier: "m172-independent-reference-oracle" }),
  Object.freeze({ familyId: "modp-poly-square", defaultSize: 512, minSize: 64, maxSize: 2048, substrate: "CPU_LIVE", verifier: "m172-independent-reference-oracle" }),
]);

export const PILOT_VALID_FAMILIES: readonly CpuFamilyId[] = VALID_CPU_FAMILIES;

export type PilotWorkloadKind = "CONTROLLED_INTERNAL" | "EXTERNAL_CUSTOMER";

export interface PilotHumanCommitmentApprovalPayload {
  readonly schema: typeof PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA;
  readonly approvalId: string;
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly scope: "PAID_CONVERSION";
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly expectedProofBundleSha256?: string;
}

export interface PilotHumanCommitmentApproval extends PilotHumanCommitmentApprovalPayload {
  readonly signature: string;
}

export interface CustomerPilotIntakeInput {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical?: unknown;
  readonly workloadFamilies?: readonly unknown[];
  readonly repeats?: number;
  readonly seed?: number;
  readonly minVerifiedOutcomeRate?: number;
  readonly minEfficiencyRatio?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly workloadKind?: PilotWorkloadKind;
  readonly humanApproval?: PilotHumanCommitmentApproval | null;
  readonly signingSecret: string | null;
}

export interface ValidatedPilotIntakeSpec {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly repeats: number;
  readonly seed: number;
  readonly minVerifiedOutcomeRate: number;
  readonly minEfficiencyRatio: number;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly workloadKind: PilotWorkloadKind;
}

export interface StrategyExecutionTelemetry {
  readonly strategyId: string;
  readonly repeats: number;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly totalWallMs: number;
  readonly verifierCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly outputSha256: string;
  readonly expectedOracleSha256: string;
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
  readonly verifiedOutcomes: number;
  readonly outcomesPerSec: number;
}

export interface FamilyExecutionComparison {
  readonly familyId: CpuFamilyId;
  readonly substrate: "CPU_LIVE";
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly candidatesEvaluated: number;
  readonly baseline: StrategyExecutionTelemetry;
  readonly optimized: StrategyExecutionTelemetry;
  readonly parity: {
    readonly outputDigestEqual: boolean;
    readonly bothVerifiedBitExact: boolean;
    readonly verifiedOutcomeRate: number;
  };
  readonly measuredEfficiencyRatio: number;
  readonly measuredCpuMsRatio: number;
}

export interface AcceptanceEvaluation {
  readonly metricName: typeof CORE_VALUE_METRIC;
  readonly unit: "outcomes/s";
  readonly substrate: "CPU_LIVE";
  readonly familiesEvaluated: number;
  readonly allFamiliesVerifiedBitExact: boolean;
  readonly allFamiliesOutputParity: boolean;
  readonly verifiedOutcomeRate: number;
  readonly totalBaselineVerifiedOutcomes: number;
  readonly totalBaselineComputeCostCpuMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly totalOptimizedVerifiedOutcomes: number;
  readonly totalOptimizedComputeCostCpuMs: number;
  readonly optimizedOutcomesPerSec: number;
  readonly aggregateEfficiencyRatio: number;
  readonly thresholds: {
    readonly minVerifiedOutcomeRate: number;
    readonly minEfficiencyRatio: number;
  };
  readonly acceptancePassed: boolean;
  readonly proofBundleSha256: string;
  readonly evaluationNote: string;
}

export interface PilotVirtualSiliconAnnex {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesCpuLiveExecution: false;
  readonly gatesAcceptanceDecision: false;
  readonly substitutesForCpuLiveProof: false;
  readonly annex: ProofAcceptanceAnnex | null;
}

export type ConversionGateDecision =
  | "BLOCKED_HUMAN_APPROVAL_REQUIRED"
  | "BLOCKED_INVALID_APPROVAL"
  | "BLOCKED_ACCEPTANCE_CRITERIA_UNMET"
  | "ACCEPTED_RECORDED_NOT_EXECUTED";

export interface CommercialConversionGateRecord {
  readonly scope: "PAID_CONVERSION";
  readonly approvalProvided: boolean;
  readonly approvalVerified: boolean;
  readonly approvalId: string | null;
  readonly approvedBy: string | null;
  readonly decision: ConversionGateDecision;
  readonly executed: false;
  readonly externalCommsSent: 0;
  readonly invoicesIssued: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly reason: string;
  readonly acquisitionGate: PilotAcquisitionGate;
}

export interface PipelineStageTraceRow {
  readonly stage: PilotPipelineStage;
  readonly order: number;
  readonly status: "COMPLETED" | "BLOCKED_FAIL_CLOSED";
  readonly virtualSiliconAnnexAttached: boolean;
  readonly evidenceSha256: string;
  readonly note: string;
}

export interface CustomerPilotAcceptanceCertificatePayload {
  readonly schemaVersion: typeof CUSTOMER_PILOT_ACCEPTANCE_CONTRACT;
  readonly schema: typeof CUSTOMER_PILOT_ACCEPTANCE_SCHEMA;
  readonly pilotId: string;
  readonly generatedAt: string;
  readonly intake: ValidatedPilotIntakeSpec;
  readonly familyComparisons: readonly FamilyExecutionComparison[];
  readonly acceptance: AcceptanceEvaluation;
  readonly virtualSiliconAnnex: PilotVirtualSiliconAnnex;
  readonly conversionGate: CommercialConversionGateRecord;
  readonly pipelineTrace: readonly PipelineStageTraceRow[];
  readonly returnedToWorkspaceALoop: boolean;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface CustomerPilotAcceptanceCertificate extends CustomerPilotAcceptanceCertificatePayload {
  readonly certificateSha256: string;
  readonly signature: string;
}

export type CertificateVerificationCode =
  | "VERIFIED"
  | "CERTIFICATE_TAMPER_DETECTED"
  | "INVALID_CERTIFICATE_SIGNATURE"
  | "BOUNDARY_VIOLATION"
  | "SIGNING_NOT_CONFIGURED";

export interface CertificateVerificationResult {
  readonly valid: boolean;
  readonly code: CertificateVerificationCode;
  readonly recomputedCertificateSha256: string;
  readonly detail: string;
}

export const PILOT_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "All baseline and optimized measurements are live CPU_LIVE executions on the host CPU verified bit-exactly against the M172 independent reference oracle.",
  "Core value metric is strictly Verified useful outcomes / Total compute cost computed from real measured CPU durations; no performance or savings numbers are fabricated.",
  "Virtual Silicon annex is SIMULATION_ONLY and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW, and never alters CPU_LIVE execution or pass/fail acceptance.",
  "HumanCommitmentApproval is fail-closed: executed remains false, zero external messages/invoices/billing writes are issued, and Acquisition gate remains LOCKED (0 of 5).",
  'GPU/TPU NOT_AVAILABLE · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Physical board remains "needs real board".',
]);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(message: string): string {
  return isomorphicSha256Hex(message);
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

export function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

export function round6(x: number): number {
  return Math.round(x * 1_000_000) / 1_000_000;
}

export function outcomesPerComputeSecond(outcomes: number, cpuMs: number): number {
  if (!Number.isFinite(outcomes) || !Number.isFinite(cpuMs) || cpuMs <= 0) return 0;
  return round6((outcomes / cpuMs) * 1000);
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) {
      deepFreeze(v);
    }
  }
  return value;
}

export function signPilotHumanCommitmentApproval(
  secret: string,
  payload: PilotHumanCommitmentApprovalPayload
): PilotHumanCommitmentApproval {
  const payloadDigest = digestOf(payload);
  const signature = hmacSha256Hex(secret, "m198-human-approval:" + payloadDigest);
  return deepFreeze({ ...payload, signature });
}

export function verifyPilotHumanCommitmentApproval(
  secret: string | null,
  approval: unknown,
  expected: {
    readonly tenantId: string;
    readonly organizationHandle: string;
    readonly proofBundleSha256: string;
  }
): { readonly valid: boolean; readonly reason: string } {
  if (!secret || secret.trim().length < 16) {
    return { valid: false, reason: "SIGNING_NOT_CONFIGURED" };
  }
  if (!approval || typeof approval !== "object" || Array.isArray(approval)) {
    return { valid: false, reason: "INVALID_APPROVAL_OBJECT" };
  }
  const rec = approval as Record<string, unknown>;
  if (rec.schema !== PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA) {
    return { valid: false, reason: "INVALID_APPROVAL_SCHEMA" };
  }
  if (rec.scope !== "PAID_CONVERSION") {
    return { valid: false, reason: "INVALID_APPROVAL_SCOPE" };
  }
  if (rec.vertical !== FRONT_DOOR_VERTICAL) {
    return { valid: false, reason: "INVALID_APPROVAL_VERTICAL" };
  }
  if (rec.tenantId !== expected.tenantId) {
    return { valid: false, reason: "APPROVAL_TENANT_MISMATCH" };
  }
  if (rec.organizationHandle !== expected.organizationHandle) {
    return { valid: false, reason: "APPROVAL_ORG_MISMATCH" };
  }
  if (
    typeof rec.approvalId !== "string" ||
    rec.approvalId.trim().length < 3 ||
    typeof rec.approvedBy !== "string" ||
    rec.approvedBy.trim().length < 2 ||
    typeof rec.approvedAt !== "string" ||
    rec.approvedAt.trim().length < 8 ||
    typeof rec.signature !== "string" ||
    rec.signature.length !== 64
  ) {
    return { valid: false, reason: "MALFORMED_APPROVAL_FIELDS" };
  }
  if (
    rec.expectedProofBundleSha256 !== undefined &&
    rec.expectedProofBundleSha256 !== expected.proofBundleSha256
  ) {
    return { valid: false, reason: "APPROVAL_PROOF_BUNDLE_MISMATCH" };
  }
  const payload: PilotHumanCommitmentApprovalPayload = {
    schema: PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA,
    approvalId: rec.approvalId,
    tenantId: rec.tenantId,
    organizationHandle: rec.organizationHandle,
    vertical: "COMPUTE_SILICON",
    scope: "PAID_CONVERSION",
    approvedBy: rec.approvedBy,
    approvedAt: rec.approvedAt,
    ...(typeof rec.expectedProofBundleSha256 === "string"
      ? { expectedProofBundleSha256: rec.expectedProofBundleSha256 }
      : {}),
  };
  const expectedSig = hmacSha256Hex(secret, "m198-human-approval:" + digestOf(payload));
  if (!timingSafeHexEqual(rec.signature, expectedSig)) {
    return { valid: false, reason: "INVALID_APPROVAL_SIGNATURE" };
  }
  return { valid: true, reason: "AUTHORIZED_HUMAN_APPROVAL" };
}
