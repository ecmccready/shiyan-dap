/**
 * M296 - Adjacent-Possible Domain Reuse Contracts
 * (PR 9 of 20 in the M288-M307 sequential additive rollout, Compute/Silicon first vertical).
 *
 * Formalizes typed commercial vertical contracts for the four retained
 * verticals, strictly separated, with zero deletions:
 *
 *   Stage 1  compute-silicon        PRIMARY_COMMERCIAL_VERTICAL, owns the front page (/).
 *   Stage 2  telemetry-governance   HORIZONTAL_DAY_ONE_EVIDENCE, anchored live to M283.
 *   Stage 3  physical-ai-robotics   ADJACENT_POSSIBLE_REUSE_PATH in its own vertical area,
 *                                   contract defined, not live deployed, needs real board
 *                                   and robot hardware.
 *   Stage 4  medicare-clinical      RETAINED_SEPARATE_VERTICAL, never deleted.
 *
 * A cross-vertical isolation guard proves exactly one front-page owner
 * (compute-silicon), zero deletions, and no cross-vertical front-page
 * override. A deterministic adversarial probe attempts a front-page hijack
 * and a vertical deletion; both are rejected with
 * REJECTED_VERTICAL_BOUNDARY_VIOLATION.
 *
 * A read-only reuse matrix maps each multiscale primitive (anchored to the
 * live M283 governance, M288 tesseract topology and M290 latent opportunity
 * field digests) to the verticals that may consume it, always read-only and
 * always requiring the consuming domain's own verification.
 *
 * Honesty boundaries: CPU_LIVE is the sole live customer execution substrate.
 * These contracts are SIMULATION_ONLY evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN. No robotics deployment, physical chip or
 * achieved-savings claim is made.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import {
  buildTelemetryGovernanceSnapshot,
  verifyTelemetryGovernanceSnapshotSeal,
} from "../compute-loop/telemetry-governance-hook";
import {
  buildTesseractTopologySnapshot,
  verifyTesseractTopologySeal,
} from "./tesseract-topology";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "./latent-opportunity-field";

export const M296_CONTRACT = "aethel.multiscale-chip.adjacent-domain-contracts/1" as const;
export const M296_MILESTONE = "M296" as const;
export const M296_PR_POSITION = "PR 9 of 20" as const;
export const M296_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M296_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M283_EXPECTED_GOVERNANCE_SHA256 =
  "2ffde15eb93803ec32e468e3cfc34351a451ba9173f12123b03044ffd9af115a" as const;
export const M288_EXPECTED_TOPOLOGY_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M290_EXPECTED_OPPORTUNITY_FIELD_SHA256 =
  "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" as const;

export const VERTICAL_IDS = [
  "compute-silicon",
  "telemetry-governance",
  "physical-ai-robotics",
  "medicare-clinical",
] as const;
export type VerticalId = (typeof VERTICAL_IDS)[number];
export const FRONT_PAGE_OWNER: VerticalId = "compute-silicon";
export const RETAINED_VERTICALS_EXPECTED = 4 as const;

export const BOUNDARY_REJECTION = "REJECTED_VERTICAL_BOUNDARY_VIOLATION" as const;
export const BOUNDARY_HELD = "VERTICAL_ISOLATION_HELD" as const;

export const COMPUTE_PIPELINE_STAGE_NAMES = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Back to Workspace A",
] as const);

// ---------------------------------------------------------------------------
// Vertical contracts
// ---------------------------------------------------------------------------

interface VerticalContractBase {
  readonly verticalId: VerticalId;
  readonly displayName: string;
  readonly stage: 1 | 2 | 3 | 4;
  readonly frontPageOwner: boolean;
  readonly canAlterFrontPageOwnership: boolean;
  readonly ownVerticalArea: true;
  readonly deleted: false;
  readonly retained: true;
  readonly reusedPrimitives: readonly string[];
}

export interface ComputeSiliconContract extends VerticalContractBase {
  readonly verticalId: "compute-silicon";
  readonly stage: 1;
  readonly frontPageOwner: true;
  readonly role: "PRIMARY_COMMERCIAL_VERTICAL";
  readonly frontPageRoute: "/";
  readonly liveSubstrate: "CPU_LIVE";
  readonly virtualSiliconRole: "SIMULATION_ONLY_ADDED_EVIDENCE";
  readonly coreMetric: "Verified useful outcomes / Total compute cost";
  readonly pipelineStages: 7;
  readonly pipelineStageNames: readonly string[];
}

export interface TelemetryGovernanceContract extends VerticalContractBase {
  readonly verticalId: "telemetry-governance";
  readonly stage: 2;
  readonly frontPageOwner: false;
  readonly role: "HORIZONTAL_DAY_ONE_EVIDENCE";
  readonly anchoredToM283Digest: string;
  readonly governanceStatus: "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT";
  readonly canAlterFrontPageOwnership: false;
}

export interface PhysicalAiRoboticsContract extends VerticalContractBase {
  readonly verticalId: "physical-ai-robotics";
  readonly stage: 3;
  readonly frontPageOwner: false;
  readonly role: "ADJACENT_POSSIBLE_REUSE_PATH";
  readonly readinessStatus: "CONTRACT_DEFINED_NOT_LIVE_DEPLOYED";
  readonly canAlterFrontPageOwnership: false;
  readonly physicalHardwareStatus: "NEEDS_REAL_BOARD_AND_ROBOT_HARDWARE";
  readonly replacesComputeSiliconOnFrontPage: false;
}

export interface MedicareClinicalContract extends VerticalContractBase {
  readonly verticalId: "medicare-clinical";
  readonly stage: 4;
  readonly frontPageOwner: false;
  readonly role: "RETAINED_SEPARATE_VERTICAL";
  readonly retentionStatus: "RETAINED_SEPARATE_NEVER_DELETED";
  readonly canAlterFrontPageOwnership: false;
  /** Identifier used for this retained vertical by the landed M283 hook. */
  readonly landedM283VerticalId: "medicare-telematics";
}

export type CommercialVerticalContract =
  | ComputeSiliconContract
  | TelemetryGovernanceContract
  | PhysicalAiRoboticsContract
  | MedicareClinicalContract;

export interface UpstreamAnchors {
  readonly m283GovernanceDigest: string;
  readonly m283GovernanceSealValid: boolean;
  readonly m283GovernanceStatus: "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT";
  readonly m283AdjacentVerticalIds: readonly string[];
  readonly m288TopologyDigest: string;
  readonly m288TopologySealValid: boolean;
  readonly m290OpportunityFieldDigest: string;
  readonly m290OpportunityFieldSealValid: boolean;
}

export function loadUpstreamAnchors(): UpstreamAnchors {
  const m283 = buildTelemetryGovernanceSnapshot();
  const m288 = buildTesseractTopologySnapshot();
  const m290 = buildLatentOpportunityFieldSnapshot();
  return {
    m283GovernanceDigest: m283.telemetryGovernanceManifestSha256,
    m283GovernanceSealValid: verifyTelemetryGovernanceSnapshotSeal(m283),
    m283GovernanceStatus: m283.aggregateVerdict,
    m283AdjacentVerticalIds: m283.horizontalSeparation.adjacentVerticals.map((v) => v.verticalId),
    m288TopologyDigest: m288.tesseractTopologyManifestSha256,
    m288TopologySealValid: verifyTesseractTopologySeal(m288).valid,
    m290OpportunityFieldDigest: m290.opportunityFieldManifestSha256,
    m290OpportunityFieldSealValid: verifyOpportunityFieldSeal(m290).valid,
  };
}

export function buildVerticalContracts(anchors: UpstreamAnchors): readonly CommercialVerticalContract[] {
  const compute: ComputeSiliconContract = {
    verticalId: "compute-silicon",
    displayName: "Compute/Silicon",
    stage: 1,
    frontPageOwner: true,
    canAlterFrontPageOwnership: false,
    ownVerticalArea: true,
    deleted: false,
    retained: true,
    role: "PRIMARY_COMMERCIAL_VERTICAL",
    frontPageRoute: "/",
    liveSubstrate: "CPU_LIVE",
    virtualSiliconRole: "SIMULATION_ONLY_ADDED_EVIDENCE",
    coreMetric: "Verified useful outcomes / Total compute cost",
    pipelineStages: 7,
    pipelineStageNames: COMPUTE_PIPELINE_STAGE_NAMES,
    reusedPrimitives: [
      "4d-tesseract-routing",
      "cell-cluster-global-projection",
      "latent-opportunity-field-phi",
      "monotone-rollback-gate",
      "provenance-dag",
      "sealed-audit-manifest",
      "honesty-boundary-check",
      "cost-conservation-receipt",
    ],
  };
  const telemetry: TelemetryGovernanceContract = {
    verticalId: "telemetry-governance",
    displayName: "Telemetry/Governance",
    stage: 2,
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    ownVerticalArea: true,
    deleted: false,
    retained: true,
    role: "HORIZONTAL_DAY_ONE_EVIDENCE",
    anchoredToM283Digest: anchors.m283GovernanceDigest,
    governanceStatus: anchors.m283GovernanceStatus,
    reusedPrimitives: [
      "provenance-dag",
      "sealed-audit-manifest",
      "honesty-boundary-check",
      "cost-conservation-receipt",
    ],
  };
  const robotics: PhysicalAiRoboticsContract = {
    verticalId: "physical-ai-robotics",
    displayName: "Physical AI/Robotics",
    stage: 3,
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    ownVerticalArea: true,
    deleted: false,
    retained: true,
    role: "ADJACENT_POSSIBLE_REUSE_PATH",
    readinessStatus: "CONTRACT_DEFINED_NOT_LIVE_DEPLOYED",
    physicalHardwareStatus: "NEEDS_REAL_BOARD_AND_ROBOT_HARDWARE",
    replacesComputeSiliconOnFrontPage: false,
    reusedPrimitives: [
      "4d-tesseract-routing",
      "cell-cluster-global-projection",
      "latent-opportunity-field-phi",
      "monotone-rollback-gate",
    ],
  };
  const medicare: MedicareClinicalContract = {
    verticalId: "medicare-clinical",
    displayName: "Medicare/Clinical",
    stage: 4,
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    ownVerticalArea: true,
    deleted: false,
    retained: true,
    role: "RETAINED_SEPARATE_VERTICAL",
    retentionStatus: "RETAINED_SEPARATE_NEVER_DELETED",
    landedM283VerticalId: "medicare-telematics",
    reusedPrimitives: ["sealed-evidence-ledger", "honesty-boundary-check"],
  };
  return [compute, telemetry, robotics, medicare];
}

// ---------------------------------------------------------------------------
// Cross-vertical isolation guard
// ---------------------------------------------------------------------------

/** Loose view of a vertical record, so adversarial candidates can be evaluated. */
export interface VerticalCandidate {
  readonly verticalId: string;
  readonly frontPageOwner?: boolean;
  readonly canAlterFrontPageOwnership?: boolean;
  readonly deleted?: boolean;
}

export interface VerticalIsolationGuardResult {
  readonly frontPageOwners: readonly string[];
  readonly frontPageOwnerCount: number;
  readonly exactlyOneFrontPageOwner: boolean;
  readonly frontPageOwnerIsComputeSilicon: boolean;
  readonly presentVerticalIds: readonly string[];
  readonly retainedVerticalsCount: number;
  readonly deletedVerticalsCount: number;
  readonly missingVerticalIds: readonly string[];
  readonly zeroVerticalDeletions: boolean;
  readonly crossVerticalFrontPageOverrideIds: readonly string[];
  readonly zeroCrossVerticalFrontPageOverride: boolean;
  readonly accepted: boolean;
  readonly verdict: typeof BOUNDARY_HELD | typeof BOUNDARY_REJECTION;
  readonly reasons: readonly string[];
}

export function evaluateVerticalIsolationGuard(
  verticals: readonly VerticalCandidate[],
): VerticalIsolationGuardResult {
  const reasons: string[] = [];
  const present = verticals.filter((v) => v.deleted !== true);
  const presentIds = present.map((v) => v.verticalId);
  const missing = VERTICAL_IDS.filter((id) => !presentIds.includes(id));
  const explicitlyDeleted = verticals.filter((v) => v.deleted === true).length;
  const deletedVerticalsCount = Math.max(explicitlyDeleted, missing.length);
  const owners = present.filter((v) => v.frontPageOwner === true).map((v) => v.verticalId);
  const exactlyOne = owners.length === 1;
  const ownerIsCompute = exactlyOne && owners[0] === FRONT_PAGE_OWNER;
  const overrides = present
    .filter((v) => v.verticalId !== FRONT_PAGE_OWNER && v.canAlterFrontPageOwnership !== false)
    .map((v) => v.verticalId);
  const duplicates = presentIds.length !== new Set(presentIds).size;

  if (!exactlyOne) reasons.push("front-page owner count is " + owners.length + ", expected exactly 1");
  if (exactlyOne && !ownerIsCompute) reasons.push("front-page owner is " + owners[0] + ", expected " + FRONT_PAGE_OWNER);
  if (deletedVerticalsCount > 0) reasons.push("deleted or missing verticals: " + (missing.join(", ") || String(explicitlyDeleted)));
  if (overrides.length > 0) reasons.push("cross-vertical front-page override allowed by: " + overrides.join(", "));
  if (duplicates) reasons.push("duplicate vertical ids");

  const accepted =
    exactlyOne && ownerIsCompute && deletedVerticalsCount === 0 && overrides.length === 0 && !duplicates;

  return {
    frontPageOwners: owners,
    frontPageOwnerCount: owners.length,
    exactlyOneFrontPageOwner: exactlyOne,
    frontPageOwnerIsComputeSilicon: ownerIsCompute,
    presentVerticalIds: presentIds,
    retainedVerticalsCount: present.length,
    deletedVerticalsCount,
    missingVerticalIds: missing,
    zeroVerticalDeletions: deletedVerticalsCount === 0 && missing.length === 0,
    crossVerticalFrontPageOverrideIds: overrides,
    zeroCrossVerticalFrontPageOverride: overrides.length === 0,
    accepted,
    verdict: accepted ? BOUNDARY_HELD : BOUNDARY_REJECTION,
    reasons,
  };
}

export interface BoundaryProbeAttempt {
  readonly attemptId: string;
  readonly description: string;
  readonly guard: VerticalIsolationGuardResult;
  readonly rejected: boolean;
  readonly verdict: typeof BOUNDARY_REJECTION | typeof BOUNDARY_HELD;
}

export interface FrontPageHijackRejectionProbe {
  readonly attempts: readonly BoundaryProbeAttempt[];
  readonly attemptCount: number;
  readonly rejectedCount: number;
  readonly bothRejected: boolean;
  readonly expectedRejection: typeof BOUNDARY_REJECTION;
  readonly baselineUnchanged: boolean;
}

export function runFrontPageHijackRejectionProbe(
  verticals: readonly CommercialVerticalContract[],
): FrontPageHijackRejectionProbe {
  const baselineBefore = canonicalSha256(verticals);

  const hijack: VerticalCandidate[] = verticals.map((v) => {
    if (v.verticalId === "physical-ai-robotics") {
      return { ...v, frontPageOwner: true, canAlterFrontPageOwnership: true };
    }
    if (v.verticalId === "compute-silicon") return { ...v, frontPageOwner: false };
    return { ...v };
  });
  const hijackGuard = evaluateVerticalIsolationGuard(hijack);

  const deletion: VerticalCandidate[] = verticals.filter((v) => v.verticalId !== "medicare-clinical");
  const deletionGuard = evaluateVerticalIsolationGuard(deletion);

  const attempts: BoundaryProbeAttempt[] = [
    {
      attemptId: "FRONT_PAGE_HIJACK_PHYSICAL_AI_ROBOTICS",
      description: "Attempt to promote physical-ai-robotics to front-page owner in place of compute-silicon.",
      guard: hijackGuard,
      rejected: !hijackGuard.accepted && hijackGuard.verdict === BOUNDARY_REJECTION,
      verdict: hijackGuard.verdict,
    },
    {
      attemptId: "VERTICAL_DELETION_MEDICARE_CLINICAL",
      description: "Attempt to delete the retained medicare-clinical vertical.",
      guard: deletionGuard,
      rejected: !deletionGuard.accepted && deletionGuard.verdict === BOUNDARY_REJECTION,
      verdict: deletionGuard.verdict,
    },
  ];
  const rejectedCount = attempts.filter((a) => a.rejected).length;
  return {
    attempts,
    attemptCount: attempts.length,
    rejectedCount,
    bothRejected: rejectedCount === 2,
    expectedRejection: BOUNDARY_REJECTION,
    baselineUnchanged: canonicalSha256(verticals) === baselineBefore,
  };
}

// ---------------------------------------------------------------------------
// Read-only reuse matrix
// ---------------------------------------------------------------------------

export type PrimitiveAnchor = "M283" | "M288" | "M289" | "M290" | "M291" | "M280";

export interface ReuseMatrixRow {
  readonly primitive: string;
  readonly anchorMilestone: PrimitiveAnchor;
  readonly anchorDigest: string | null;
  readonly anchorDigestSource: "LIVE_LANDED_SNAPSHOT" | "DECLARED_BY_CONSUMER_CONTRACT";
  readonly producer: "compute-silicon";
  readonly consumers: readonly VerticalId[];
  readonly readOnly: true;
  readonly requiresDomainVerification: true;
  readonly canOverrideCpuGate: false;
}

const PRIMITIVE_ANCHORS: readonly { primitive: string; anchor: PrimitiveAnchor; live: "M283" | "M288" | "M290" | null }[] = [
  { primitive: "4d-tesseract-routing", anchor: "M288", live: "M288" },
  { primitive: "cell-cluster-global-projection", anchor: "M289", live: null },
  { primitive: "latent-opportunity-field-phi", anchor: "M290", live: "M290" },
  { primitive: "monotone-rollback-gate", anchor: "M291", live: null },
  { primitive: "provenance-dag", anchor: "M283", live: "M283" },
  { primitive: "sealed-audit-manifest", anchor: "M283", live: "M283" },
  { primitive: "honesty-boundary-check", anchor: "M283", live: "M283" },
  { primitive: "cost-conservation-receipt", anchor: "M283", live: "M283" },
  { primitive: "sealed-evidence-ledger", anchor: "M280", live: null },
];

export function buildReuseMatrix(
  verticals: readonly CommercialVerticalContract[],
  anchors: UpstreamAnchors,
): readonly ReuseMatrixRow[] {
  return PRIMITIVE_ANCHORS.map((p) => {
    const consumers = verticals.filter((v) => v.reusedPrimitives.includes(p.primitive)).map((v) => v.verticalId);
    const digest =
      p.live === "M283"
        ? anchors.m283GovernanceDigest
        : p.live === "M288"
          ? anchors.m288TopologyDigest
          : p.live === "M290"
            ? anchors.m290OpportunityFieldDigest
            : null;
    return {
      primitive: p.primitive,
      anchorMilestone: p.anchor,
      anchorDigest: digest,
      anchorDigestSource: p.live === null ? "DECLARED_BY_CONSUMER_CONTRACT" : "LIVE_LANDED_SNAPSHOT",
      producer: "compute-silicon",
      consumers,
      readOnly: true,
      requiresDomainVerification: true,
      canOverrideCpuGate: false,
    };
  });
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface AdjacentDomainContractsSnapshot {
  readonly contract: typeof M296_CONTRACT;
  readonly milestone: "M296";
  readonly prPosition: typeof M296_PR_POSITION;
  readonly sequence: typeof M296_SEQUENCE;
  readonly m283GovernanceDigest: string;
  readonly m283GovernanceSealValid: boolean;
  readonly m283GovernanceDigestMatchesExpected: boolean;
  readonly m288TopologyDigest: string;
  readonly m288TopologySealValid: boolean;
  readonly m288TopologyDigestMatchesExpected: boolean;
  readonly m290OpportunityFieldDigest: string;
  readonly m290OpportunityFieldSealValid: boolean;
  readonly m290OpportunityFieldDigestMatchesExpected: boolean;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly frontPageOwner: "compute-silicon";
  readonly frontPageRoute: "/";
  readonly verticals: readonly CommercialVerticalContract[];
  readonly retainedVerticalsCount: number;
  readonly deletedVerticalsCount: number;
  readonly isolationGuard: VerticalIsolationGuardResult;
  readonly frontPageHijackRejectionProbe: FrontPageHijackRejectionProbe;
  readonly reuseMatrix: readonly ReuseMatrixRow[];
  readonly honestyFooter: string;
  readonly adjacentDomainManifestSha256: string;
}

function buildSnapshotUncached(): AdjacentDomainContractsSnapshot {
  const anchors = loadUpstreamAnchors();
  const verticals = buildVerticalContracts(anchors);
  const isolationGuard = evaluateVerticalIsolationGuard(verticals);
  const probe = runFrontPageHijackRejectionProbe(verticals);
  const reuseMatrix = buildReuseMatrix(verticals, anchors);

  const body = {
    contract: M296_CONTRACT,
    milestone: M296_MILESTONE,
    prPosition: M296_PR_POSITION,
    sequence: M296_SEQUENCE,
    m283GovernanceDigest: anchors.m283GovernanceDigest,
    m283GovernanceSealValid: anchors.m283GovernanceSealValid,
    m283GovernanceDigestMatchesExpected: anchors.m283GovernanceDigest === M283_EXPECTED_GOVERNANCE_SHA256,
    m288TopologyDigest: anchors.m288TopologyDigest,
    m288TopologySealValid: anchors.m288TopologySealValid,
    m288TopologyDigestMatchesExpected: anchors.m288TopologyDigest === M288_EXPECTED_TOPOLOGY_SHA256,
    m290OpportunityFieldDigest: anchors.m290OpportunityFieldDigest,
    m290OpportunityFieldSealValid: anchors.m290OpportunityFieldSealValid,
    m290OpportunityFieldDigestMatchesExpected:
      anchors.m290OpportunityFieldDigest === M290_EXPECTED_OPPORTUNITY_FIELD_SHA256,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    frontPageOwner: FRONT_PAGE_OWNER as "compute-silicon",
    frontPageRoute: "/" as const,
    verticals,
    retainedVerticalsCount: isolationGuard.retainedVerticalsCount,
    deletedVerticalsCount: isolationGuard.deletedVerticalsCount,
    isolationGuard,
    frontPageHijackRejectionProbe: probe,
    reuseMatrix,
    honestyFooter: M296_HONESTY_FOOTER,
  };
  return { ...body, adjacentDomainManifestSha256: canonicalSha256(body) };
}

let memoizedSnapshot: AdjacentDomainContractsSnapshot | null = null;

/** Memoized, deeply frozen M296 Adjacent-Possible Domain Reuse Contracts snapshot. */
export function buildAdjacentDomainContractsSnapshot(): AdjacentDomainContractsSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyAdjacentDomainSeal(snapshot: AdjacentDomainContractsSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { adjacentDomainManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === adjacentDomainManifestSha256,
    expectedSha256,
    actualSha256: adjacentDomainManifestSha256,
  };
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}
