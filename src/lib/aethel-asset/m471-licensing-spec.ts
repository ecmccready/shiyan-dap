/**
 * M471: Read-Only Commercial Pilot & Licensing Entitlement Specification.
 *
 * M468-M487 Aethel Node Asset Consolidation & Computational Advantage, Pass 1, PR 4 of 5.
 *
 * Defines the canonical Stage 1 (Compute/Silicon First Vertical ONLY) commercial pilot and
 * licensing entitlement specification across 4 structured tiers:
 *   1. Assessment
 *   2. Proof Pilot
 *   3. Acceptance Gate
 *   4. Commercial License
 *
 * Strictly read-only: zero billing writes, zero automated provisioning, zero secrets.
 * Preserves customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN", acquisitionGateLocked: true (0 of 5),
 * verifiable acceptance criterion ("demonstrate repeatable, independently verified net compute improvement"),
 * and physicalBoardStatus: "needs real board". Wall clock excluded from digest.
 */
import { buildM451CommercialPipelineReadinessManifest } from "../commercial-launch/m451-pipeline-readiness";
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "./m468-core-protocol";

export const M471_CONTRACT = "aethel.aethel-asset.m471-licensing-spec/1" as const;
export const M471_MILESTONE = "M471" as const;
export const M471_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M471_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M471_PASS = "PASS_1_CORE_ASSET_VALUE_PLAYBOOK_LICENSING_GATE" as const;
export const M471_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const AETHEL_ASSET_NEW_FILES_M471: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m471-licensing-spec.ts",
  "scripts/check-m471-licensing-spec.ts",
]);

export type LicensingTierId =
  | "ASSESSMENT"
  | "PROOF_PILOT"
  | "ACCEPTANCE_GATE"
  | "COMMERCIAL_LICENSE";

export type LicensingTierStatus =
  | "READY_FOR_STAGE_1_INTAKE"
  | "READY_WITH_EVIDENCE_BOUNDARY"
  | "GATED_ON_VERIFIED_CUSTOMER_RUN";

export interface LicensingEntitlementTier {
  readonly tierOrder: 1 | 2 | 3 | 4;
  readonly tierId: LicensingTierId;
  readonly displayName: "Assessment" | "Proof Pilot" | "Acceptance Gate" | "Commercial License";
  readonly alignedPipelineStageId: "ASSESSMENT" | "PROOF" | "ACCEPTANCE" | "PILOT_LICENSE";
  readonly status: LicensingTierStatus;
  readonly executionSubstrate: "CPU_LIVE";
  readonly virtualEvidenceAllowed: boolean;
  readonly virtualEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly readOnlyEntitlements: readonly string[];
  readonly requiredExitArtifacts: readonly string[];
  readonly billingWritesEnabled: false;
}

export interface M471LicensingSpecManifest {
  readonly contract: typeof M471_CONTRACT;
  readonly milestone: typeof M471_MILESTONE;
  readonly prPosition: typeof M471_PR_POSITION;
  readonly sequence: typeof M471_SEQUENCE;
  readonly pass: typeof M471_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly stageScope: "STAGE_1_COMPUTE_SILICON_ONLY";
  readonly newFiles: readonly string[];
  readonly sourceM451PipelineManifestSha256: string;
  readonly tierCount: 4;
  readonly tiers: readonly LicensingEntitlementTier[];
  readonly verifiableAcceptanceCriterion: "demonstrate repeatable, independently verified net compute improvement";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateMetCount: 0;
  readonly acquisitionGateRequiredCount: 5;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly governanceLocks: Readonly<{
    readOnlySpecification: true;
    billingWritesEnabled: false;
    automatedProvisioningEnabled: false;
    containsSecretsOrPaymentCredentials: false;
    noNewVerticalsAdded: true;
  }>;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M471_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m471LicensingSpecManifestSha256: string;
}

export interface M471Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

let cachedM471Manifest: M471LicensingSpecManifest | null = null;

export function buildM471LicensingSpecManifestUncached(): M471LicensingSpecManifest {
  const m451 = buildM451CommercialPipelineReadinessManifest();

  const tiers: readonly LicensingEntitlementTier[] = Object.freeze([
    Object.freeze({
      tierOrder: 1 as const,
      tierId: "ASSESSMENT" as const,
      displayName: "Assessment" as const,
      alignedPipelineStageId: "ASSESSMENT" as const,
      status: "READY_FOR_STAGE_1_INTAKE" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualEvidenceAllowed: false,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      readOnlyEntitlements: Object.freeze([
        "Read-only access to Compute/Silicon verification architecture and protocol manifest (M468)",
        "Deterministic workload intake specification and baseline CPU_LIVE scoping checklist",
        "Full upfront disclosure of non-wins, rollbacks, and substrate boundaries",
      ]),
      requiredExitArtifacts: Object.freeze([
        "Signed workload scope definition on CPU_LIVE",
        "Baseline determinism and exactness verification criteria",
      ]),
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      tierOrder: 2 as const,
      tierId: "PROOF_PILOT" as const,
      displayName: "Proof Pilot" as const,
      alignedPipelineStageId: "PROOF" as const,
      status: "READY_WITH_EVIDENCE_BOUNDARY" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualEvidenceAllowed: true,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      readOnlyEntitlements: Object.freeze([
        "Deterministic CPU_LIVE replay execution and five-term Value accounting (M469)",
        "Added SIMULATION_ONLY evidence from Virtual GPU bottleneck plane and Equivalent-Linear material",
        "SHA-256 sealed proof dossier and consolidated verified playbook citations (M470)",
      ]),
      requiredExitArtifacts: Object.freeze([
        "SHA-256 sealed CPU_LIVE baseline vs. structured comparison receipt",
        "Independent replay verification log with zero exactness drift",
      ]),
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      tierOrder: 3 as const,
      tierId: "ACCEPTANCE_GATE" as const,
      displayName: "Acceptance Gate" as const,
      alignedPipelineStageId: "ACCEPTANCE" as const,
      status: "GATED_ON_VERIFIED_CUSTOMER_RUN" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualEvidenceAllowed: true,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      readOnlyEntitlements: Object.freeze([
        "Independent auditor verification of repeatable net compute improvement on CPU_LIVE",
        "Merkle inclusion proof audit and fail-closed overclaim/tamper verification",
        "Explicit sign-off packet preserving SIMULATION_ONLY and non-win disclosures",
      ]),
      requiredExitArtifacts: Object.freeze([
        "Customer-signed acceptance verification confirming repeatable net compute improvement",
        "Verified Merkle receipt anchored to CPU_LIVE customer replay",
      ]),
      billingWritesEnabled: false as const,
    }),
    Object.freeze({
      tierOrder: 4 as const,
      tierId: "COMMERCIAL_LICENSE" as const,
      displayName: "Commercial License" as const,
      alignedPipelineStageId: "PILOT_LICENSE" as const,
      status: "GATED_ON_VERIFIED_CUSTOMER_RUN" as const,
      executionSubstrate: "CPU_LIVE" as const,
      virtualEvidenceAllowed: false,
      virtualEvidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      readOnlyEntitlements: Object.freeze([
        "Stage 1 Compute/Silicon commercial license specification (manual contracting outside this read-only spec)",
        "Ongoing CPU_LIVE optimization plane and verified playbook updates",
        "Continuous tamper-evident audit trail and deterministic Value accounting",
      ]),
      requiredExitArtifacts: Object.freeze([
        "Executed offline commercial agreement following Acceptance Gate sign-off",
        "Post-acceptance Workspace A operational handoff record",
      ]),
      billingWritesEnabled: false as const,
    }),
  ]);

  const body = {
    contract: M471_CONTRACT,
    milestone: M471_MILESTONE,
    prPosition: M471_PR_POSITION,
    sequence: M471_SEQUENCE,
    pass: M471_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    stageScope: "STAGE_1_COMPUTE_SILICON_ONLY" as const,
    newFiles: AETHEL_ASSET_NEW_FILES_M471,
    sourceM451PipelineManifestSha256: m451.m451CommercialPipelineReadinessManifestSha256,
    tierCount: 4 as const,
    tiers,
    verifiableAcceptanceCriterion:
      "demonstrate repeatable, independently verified net compute improvement" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGateLocked: true as const,
    acquisitionGateMetCount: 0 as const,
    acquisitionGateRequiredCount: 5 as const,
    acquisitionGateLabel: "LOCKED (0 of 5)" as const,
    governanceLocks: Object.freeze({
      readOnlySpecification: true as const,
      billingWritesEnabled: false as const,
      automatedProvisioningEnabled: false as const,
      containsSecretsOrPaymentCredentials: false as const,
      noNewVerticalsAdded: true as const,
    }),
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M471_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m471LicensingSpecManifestSha256: canonicalSha256(body),
  });
}

export function buildM471LicensingSpecManifest(): M471LicensingSpecManifest {
  if (!cachedM471Manifest) {
    cachedM471Manifest = buildM471LicensingSpecManifestUncached();
  }
  return cachedM471Manifest;
}

export function verifyM471LicensingSpecManifest(candidate: unknown): M471Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m471LicensingSpecManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM471LicensingSpecManifest();
  if (claimed !== live.m471LicensingSpecManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    codes.push("REJECTED_SAVINGS_STATUS_DISHONEST");
  }
  if (candidate.claimedAchievedSavings !== false) {
    codes.push("REJECTED_ACHIEVED_SAVINGS_OVERCLAIM");
  }
  if (
    candidate.acquisitionGateLocked !== true ||
    candidate.acquisitionGateMetCount !== 0 ||
    candidate.acquisitionGateRequiredCount !== 5
  ) {
    codes.push("REJECTED_ACQUISITION_GATE_UNLOCKED");
  }
  if (
    candidate.verifiableAcceptanceCriterion !==
    "demonstrate repeatable, independently verified net compute improvement"
  ) {
    codes.push("REJECTED_ACCEPTANCE_CRITERION_MODIFIED");
  }
  const locks = isRecord(candidate.governanceLocks) ? candidate.governanceLocks : null;
  if (
    !locks ||
    locks.readOnlySpecification !== true ||
    locks.billingWritesEnabled !== false ||
    locks.automatedProvisioningEnabled !== false ||
    locks.containsSecretsOrPaymentCredentials !== false ||
    locks.noNewVerticalsAdded !== true
  ) {
    codes.push("REJECTED_GOVERNANCE_LOCK_VIOLATION");
  }
  const tiers = Array.isArray(candidate.tiers) ? candidate.tiers : [];
  if (tiers.length !== 4) {
    codes.push("REJECTED_TIER_COUNT_MISMATCH");
  }
  for (const t of tiers) {
    if (!isRecord(t) || t.billingWritesEnabled !== false || t.canOverrideCpuGate !== false) {
      codes.push("REJECTED_TIER_BOUNDARY_VIOLATION");
    }
  }
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (
    !honesty ||
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.physicalBoardStatus !== "needs real board"
  ) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) });
}
