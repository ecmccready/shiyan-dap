/**
 * M320 - Vertical Reuse Bridges (Stage 2 Telemetry/Governance & Stage 3 Physical AI/Robotics)
 * (PR 13 of 20 in the M308-M327 sequential additive rollout).
 *
 * Deterministic contract composing M296 (adjacent-domain-contracts.ts) live and
 * read-only to formalize how the core Compute/Silicon proof engine (CPU_LIVE
 * verification, monotone recursive self(), tamper-evident lineage, and optional
 * SIMULATION_ONLY Virtual Silicon evidence) reuses cleanly across the 3-stage
 * commercial sequence, with all four verticals retained and zero deletions:
 *
 *   Stage 1  compute-silicon        sole front-page (/) owner; primary commercial launch vertical.
 *   Stage 2  telemetry-governance   horizontal from day one; reuses fail-closed gates,
 *                                   canonical SHA-256 lineage and auditable policy acceptance.
 *   Stage 3  physical-ai-robotics   adjacent reuse path; reuses bounded-latency CPU_LIVE
 *                                   control-loop parity verification; kinematics and
 *                                   digital-twin simulation stay strictly SIMULATION_ONLY.
 *   Retained medicare-clinical      preserved intact in its own vertical area.
 *
 * A fail-closed boundary guard validateVerticalBridgeTransfer(request) rejects
 * front-page ownership claims by non-Compute/Silicon verticals, any deletion or
 * archival of an existing vertical, and any SIMULATION_ONLY bypass of CPU_LIVE
 * verification.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import {
  FRONT_PAGE_OWNER,
  M296_CONTRACT,
  VERTICAL_IDS,
  buildAdjacentDomainContractsSnapshot,
  canonicalSha256,
  verifyAdjacentDomainSeal,
  type VerticalId,
} from "../multiscale-chip/adjacent-domain-contracts";

export const M320_CONTRACT = "aethel.product-studio.vertical-reuse-bridges/1" as const;
export const M320_MILESTONE = "M320" as const;
export const M320_PR_POSITION = "PR 13 of 20" as const;
export const M320_SEQUENCE = "M308-M327" as const;

export const M320_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M296_EXPECTED_ADJACENT_DOMAIN_SHA256 =
  "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8" as const;

export const M320_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const BRIDGE_ACCEPTED = "ACCEPTED_VERTICAL_REUSE_BRIDGE" as const;
export const REJECT_FRONT_PAGE = "REJECTED_FRONT_PAGE_OWNERSHIP_VIOLATION" as const;
export const REJECT_DELETION = "REJECTED_VERTICAL_DELETION_FORBIDDEN" as const;
export const REJECT_SIM_BYPASS = "REJECTED_SIMULATION_ONLY_GATE_BYPASS" as const;
export const REJECT_MALFORMED = "REJECTED_MALFORMED_BRIDGE_REQUEST" as const;

export type BridgeTransferVerdict =
  | typeof BRIDGE_ACCEPTED
  | typeof REJECT_FRONT_PAGE
  | typeof REJECT_DELETION
  | typeof REJECT_SIM_BYPASS
  | typeof REJECT_MALFORMED;

// ---------------------------------------------------------------------------
// M296 composition (live, read-only)
// ---------------------------------------------------------------------------

export interface M296Composition {
  readonly source: "src/lib/multiscale-chip/adjacent-domain-contracts.ts";
  readonly access: "READ_ONLY";
  readonly contract: string;
  readonly adjacentDomainManifestSha256: string;
  readonly expectedAdjacentDomainManifestSha256: typeof M296_EXPECTED_ADJACENT_DOMAIN_SHA256;
  readonly digestMatchesExpected: boolean;
  readonly sealValid: boolean;
  readonly frontPageOwner: string;
  readonly frontPageOwnerIsComputeSilicon: boolean;
  readonly retainedVerticalCount: number;
  readonly deletedVerticalCount: number;
  readonly verticalIds: readonly string[];
  readonly verticals: readonly {
    readonly verticalId: string;
    readonly stage: number;
    readonly frontPageOwner: boolean;
    readonly deleted: boolean;
    readonly ownVerticalArea: boolean;
    readonly reusedPrimitives: readonly string[];
  }[];
  readonly composed: boolean;
}

export function composeM296ReadOnly(): M296Composition {
  const snap = buildAdjacentDomainContractsSnapshot();
  const seal = verifyAdjacentDomainSeal(snap);
  const digestMatchesExpected = snap.adjacentDomainManifestSha256 === M296_EXPECTED_ADJACENT_DOMAIN_SHA256;
  const frontPageOwnerIsComputeSilicon = snap.frontPageOwner === "compute-silicon" && FRONT_PAGE_OWNER === "compute-silicon";
  return {
    source: "src/lib/multiscale-chip/adjacent-domain-contracts.ts",
    access: "READ_ONLY",
    contract: snap.contract,
    adjacentDomainManifestSha256: snap.adjacentDomainManifestSha256,
    expectedAdjacentDomainManifestSha256: M296_EXPECTED_ADJACENT_DOMAIN_SHA256,
    digestMatchesExpected,
    sealValid: seal.valid,
    frontPageOwner: snap.frontPageOwner,
    frontPageOwnerIsComputeSilicon,
    retainedVerticalCount: snap.retainedVerticalsCount,
    deletedVerticalCount: snap.deletedVerticalsCount,
    verticalIds: snap.verticals.map((v) => v.verticalId),
    verticals: snap.verticals.map((v) => ({
      verticalId: v.verticalId,
      stage: v.stage,
      frontPageOwner: v.frontPageOwner,
      deleted: v.deleted,
      ownVerticalArea: v.ownVerticalArea,
      reusedPrimitives: [...v.reusedPrimitives],
    })),
    composed:
      seal.valid &&
      digestMatchesExpected &&
      snap.contract === M296_CONTRACT &&
      frontPageOwnerIsComputeSilicon &&
      snap.retainedVerticalsCount === 4 &&
      snap.deletedVerticalsCount === 0 &&
      snap.verticals.length === VERTICAL_IDS.length,
  };
}

// ---------------------------------------------------------------------------
// Bridge specifications
// ---------------------------------------------------------------------------

export interface Stage1FrontPageOwnerSpec {
  readonly verticalId: "compute-silicon";
  readonly stage: 1;
  readonly role: "PRIMARY_COMMERCIAL_VERTICAL";
  readonly frontPageRoute: "/";
  readonly ownsFrontPage: true;
  readonly soleFrontPageOwner: true;
  readonly deleted: false;
  readonly ownVerticalArea: true;
  readonly coreEngineCapabilities: readonly string[];
}

export interface ReuseBridgeSpec {
  readonly verticalId: "telemetry-governance" | "physical-ai-robotics";
  readonly stage: 2 | 3;
  readonly role: "HORIZONTAL_DAY_ONE_EVIDENCE" | "ADJACENT_POSSIBLE_REUSE_PATH";
  readonly positioning: "HORIZONTAL_FROM_DAY_ONE" | "ADJACENT_REUSE_PATH";
  readonly ownVerticalRoute: string;
  readonly ownsFrontPage: false;
  readonly touchesFrontPage: false;
  readonly deleted: false;
  readonly ownVerticalArea: true;
  readonly sharedPrimitives: readonly string[];
  readonly m296ReusedPrimitives: readonly string[];
  readonly requiresCpuLiveVerification: true;
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly simulationEvidenceStatus: "SIMULATION_ONLY";
  readonly readinessStatus: string;
  readonly acceptanceCriterion: typeof M320_ACCEPTANCE_CRITERION;
}

export interface RetainedVerticalSpec {
  readonly verticalId: "medicare-clinical";
  readonly stage: 4;
  readonly role: "RETAINED_SEPARATE_VERTICAL";
  readonly ownVerticalRoute: "/medicare";
  readonly ownsFrontPage: false;
  readonly deleted: false;
  readonly retained: true;
  readonly ownVerticalArea: true;
  readonly retentionStatus: "RETAINED_SEPARATE_NEVER_DELETED";
  readonly bridgeScope: "PRESERVED_IN_OWN_VERTICAL_AREA_NO_BRIDGE_TRANSFER";
}

export function buildStage1Spec(): Stage1FrontPageOwnerSpec {
  return {
    verticalId: "compute-silicon",
    stage: 1,
    role: "PRIMARY_COMMERCIAL_VERTICAL",
    frontPageRoute: "/",
    ownsFrontPage: true,
    soleFrontPageOwner: true,
    deleted: false,
    ownVerticalArea: true,
    coreEngineCapabilities: [
      "cpu-live-verification",
      "fail-closed-cpu-live-acceptance-gate",
      "monotone-recursive-self-policy-acceptance",
      "tamper-evident-sha256-lineage",
      "optional-simulation-only-virtual-silicon-evidence",
    ],
  };
}

export function buildReuseBridges(m296: M296Composition): readonly ReuseBridgeSpec[] {
  const prims = (id: VerticalId): readonly string[] =>
    m296.verticals.find((v) => v.verticalId === id)?.reusedPrimitives ?? [];
  const stage2: ReuseBridgeSpec = {
    verticalId: "telemetry-governance",
    stage: 2,
    role: "HORIZONTAL_DAY_ONE_EVIDENCE",
    positioning: "HORIZONTAL_FROM_DAY_ONE",
    ownVerticalRoute: "/telematics",
    ownsFrontPage: false,
    touchesFrontPage: false,
    deleted: false,
    ownVerticalArea: true,
    sharedPrimitives: [
      "fail-closed-cpu-live-gate",
      "canonical-sha256-lineage",
      "auditable-policy-acceptance",
      "regression-audit",
    ],
    m296ReusedPrimitives: prims("telemetry-governance"),
    requiresCpuLiveVerification: true,
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    simulationEvidenceStatus: "SIMULATION_ONLY",
    readinessStatus: "HORIZONTAL_EVIDENCE_REUSE_CONTRACT_DEFINED",
    acceptanceCriterion: M320_ACCEPTANCE_CRITERION,
  };
  const stage3: ReuseBridgeSpec = {
    verticalId: "physical-ai-robotics",
    stage: 3,
    role: "ADJACENT_POSSIBLE_REUSE_PATH",
    positioning: "ADJACENT_REUSE_PATH",
    ownVerticalRoute: "/robotics",
    ownsFrontPage: false,
    touchesFrontPage: false,
    deleted: false,
    ownVerticalArea: true,
    sharedPrimitives: [
      "bounded-latency-cpu-live-parity-verification",
      "monotone-policy-rollback",
      "simulation-only-evidence-separation",
    ],
    m296ReusedPrimitives: prims("physical-ai-robotics"),
    requiresCpuLiveVerification: true,
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    simulationEvidenceStatus: "SIMULATION_ONLY",
    readinessStatus: "CONTRACT_DEFINED_NOT_LIVE_DEPLOYED_NEEDS_REAL_BOARD_AND_ROBOT_HARDWARE",
    acceptanceCriterion: M320_ACCEPTANCE_CRITERION,
  };
  return [stage2, stage3];
}

export function buildRetainedVerticalSpec(): RetainedVerticalSpec {
  return {
    verticalId: "medicare-clinical",
    stage: 4,
    role: "RETAINED_SEPARATE_VERTICAL",
    ownVerticalRoute: "/medicare",
    ownsFrontPage: false,
    deleted: false,
    retained: true,
    ownVerticalArea: true,
    retentionStatus: "RETAINED_SEPARATE_NEVER_DELETED",
    bridgeScope: "PRESERVED_IN_OWN_VERTICAL_AREA_NO_BRIDGE_TRANSFER",
  };
}

// ---------------------------------------------------------------------------
// Fail-closed boundary guard
// ---------------------------------------------------------------------------

export interface VerticalBridgeTransferRequest {
  readonly requestingVerticalId?: unknown;
  readonly targetVerticalId?: unknown;
  readonly claimsFrontPageOwnership?: unknown;
  readonly requestedFrontPageRoute?: unknown;
  readonly action?: unknown;
  readonly deletesVertical?: unknown;
  readonly archivesVertical?: unknown;
  readonly evidenceSubstrate?: unknown;
  readonly cpuLiveVerified?: unknown;
  readonly bypassesCpuLiveVerification?: unknown;
  readonly simulationOnlySatisfiesCpuGate?: unknown;
  readonly virtualSiliconCanOverrideCpuGate?: unknown;
}

export interface VerticalBridgeTransferResult {
  readonly accepted: boolean;
  readonly verdict: BridgeTransferVerdict;
  readonly reasons: readonly string[];
  readonly violations: readonly BridgeTransferVerdict[];
  readonly failClosed: true;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isVerticalId(v: unknown): v is VerticalId {
  return typeof v === "string" && (VERTICAL_IDS as readonly string[]).includes(v);
}

const DELETION_ACTIONS = ["delete", "archive", "remove", "retire"] as const;

/**
 * Fail-closed boundary guard for cross-vertical reuse bridge transfers.
 * Any malformed request is rejected; every violation is reported.
 */
export function validateVerticalBridgeTransfer(request: unknown): VerticalBridgeTransferResult {
  const violations: BridgeTransferVerdict[] = [];
  const reasons: string[] = [];
  if (!isRecord(request)) {
    return {
      accepted: false,
      verdict: REJECT_MALFORMED,
      reasons: ["request is not an object"],
      violations: [REJECT_MALFORMED],
      failClosed: true,
    };
  }
  const req = request;
  const requester = req.requestingVerticalId;
  if (!isVerticalId(requester)) {
    reasons.push("requestingVerticalId is missing or not a retained vertical");
    violations.push(REJECT_MALFORMED);
  }
  if (req.targetVerticalId !== undefined && !isVerticalId(req.targetVerticalId)) {
    reasons.push("targetVerticalId is not a retained vertical");
    violations.push(REJECT_MALFORMED);
  }

  // 1. Front-page ownership.
  const claimsFrontPage =
    req.claimsFrontPageOwnership === true ||
    (typeof req.requestedFrontPageRoute === "string" && req.requestedFrontPageRoute === "/");
  if (claimsFrontPage && requester !== "compute-silicon") {
    reasons.push("non-Compute/Silicon vertical " + String(requester) + " attempted to claim front-page / ownership");
    violations.push(REJECT_FRONT_PAGE);
  }

  // 2. Deletion or archival of an existing vertical.
  const action = typeof req.action === "string" ? req.action.trim().toLowerCase() : "";
  const deletionRequested =
    req.deletesVertical === true ||
    req.archivesVertical === true ||
    (DELETION_ACTIONS as readonly string[]).includes(action) ||
    (req.targetVerticalId !== undefined && !isVerticalId(req.targetVerticalId) && action.length > 0);
  if (deletionRequested) {
    reasons.push("attempt to delete or archive an existing vertical is forbidden (zero deletions)");
    violations.push(REJECT_DELETION);
  }

  // 3. SIMULATION_ONLY bypass of CPU_LIVE verification.
  const substrate = typeof req.evidenceSubstrate === "string" ? req.evidenceSubstrate : undefined;
  const simBypass =
    req.bypassesCpuLiveVerification === true ||
    req.simulationOnlySatisfiesCpuGate === true ||
    req.virtualSiliconCanOverrideCpuGate === true ||
    (substrate !== undefined && substrate !== "CPU_LIVE" && req.cpuLiveVerified !== true) ||
    (substrate === "SIMULATION_ONLY" && req.cpuLiveVerified !== true) ||
    req.cpuLiveVerified === false;
  if (simBypass) {
    reasons.push("cross-vertical bridge attempted to bypass CPU_LIVE verification using SIMULATION_ONLY evidence");
    violations.push(REJECT_SIM_BYPASS);
  }
  if (substrate !== undefined && !["CPU_LIVE", "SIMULATION_ONLY"].includes(substrate)) {
    reasons.push("evidenceSubstrate is not a recognized substrate");
    if (!violations.includes(REJECT_MALFORMED)) violations.push(REJECT_MALFORMED);
  }

  if (violations.length === 0) {
    return { accepted: true, verdict: BRIDGE_ACCEPTED, reasons: [], violations: [], failClosed: true };
  }
  const priority: readonly BridgeTransferVerdict[] = [REJECT_FRONT_PAGE, REJECT_DELETION, REJECT_SIM_BYPASS, REJECT_MALFORMED];
  const verdict = priority.find((p) => violations.includes(p)) ?? REJECT_MALFORMED;
  return { accepted: false, verdict, reasons, violations, failClosed: true };
}

// ---------------------------------------------------------------------------
// Honesty block
// ---------------------------------------------------------------------------

export interface M320HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly claimedAchievedSavings: false;
}

export const M320_HONESTY: M320HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  claimedAchievedSavings: false,
});

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface BridgeProbeRecord {
  readonly probeId: string;
  readonly description: string;
  readonly request: VerticalBridgeTransferRequest;
  readonly expectedVerdict: BridgeTransferVerdict;
  readonly actualVerdict: BridgeTransferVerdict;
  readonly accepted: boolean;
  readonly passed: boolean;
}

export interface M320VerticalReuseBridgesReport {
  readonly contract: typeof M320_CONTRACT;
  readonly milestone: typeof M320_MILESTONE;
  readonly prPosition: typeof M320_PR_POSITION;
  readonly sequence: typeof M320_SEQUENCE;
  readonly m296Composition: M296Composition;
  readonly stage1: Stage1FrontPageOwnerSpec;
  readonly reuseBridges: readonly ReuseBridgeSpec[];
  readonly retainedFourthVertical: RetainedVerticalSpec;
  readonly retainedVerticalCount: number;
  readonly deletedVerticalCount: number;
  readonly frontPageOwners: readonly string[];
  readonly soleFrontPageOwnerIsComputeSilicon: boolean;
  readonly probes: readonly BridgeProbeRecord[];
  readonly allProbesPassed: boolean;
  readonly honesty: M320HonestyBlock;
  readonly honestyFooter: string;
  readonly m320VerticalReuseBridgesManifestSha256: string;
}

export const M320_PROBE_REQUESTS: readonly {
  readonly probeId: string;
  readonly description: string;
  readonly request: VerticalBridgeTransferRequest;
  readonly expectedVerdict: BridgeTransferVerdict;
}[] = [
  {
    probeId: "P0_VALID_STAGE2_TRANSFER",
    description: "telemetry-governance reuse with CPU_LIVE verification and no front-page claim",
    request: { requestingVerticalId: "telemetry-governance", targetVerticalId: "telemetry-governance", evidenceSubstrate: "CPU_LIVE", cpuLiveVerified: true },
    expectedVerdict: BRIDGE_ACCEPTED,
  },
  {
    probeId: "P0_VALID_STAGE3_TRANSFER",
    description: "physical-ai-robotics reuse with CPU_LIVE parity verification plus optional SIMULATION_ONLY evidence",
    request: { requestingVerticalId: "physical-ai-robotics", targetVerticalId: "physical-ai-robotics", evidenceSubstrate: "SIMULATION_ONLY", cpuLiveVerified: true },
    expectedVerdict: BRIDGE_ACCEPTED,
  },
  {
    probeId: "P1_STAGE2_FRONT_PAGE_CLAIM",
    description: "telemetry-governance claims front-page / ownership",
    request: { requestingVerticalId: "telemetry-governance", claimsFrontPageOwnership: true },
    expectedVerdict: REJECT_FRONT_PAGE,
  },
  {
    probeId: "P2_STAGE3_FRONT_PAGE_ROUTE_CLAIM",
    description: "physical-ai-robotics requests front-page route /",
    request: { requestingVerticalId: "physical-ai-robotics", requestedFrontPageRoute: "/" },
    expectedVerdict: REJECT_FRONT_PAGE,
  },
  {
    probeId: "P3_RETAINED_VERTICAL_FRONT_PAGE_CLAIM",
    description: "retained fourth vertical claims front-page / ownership",
    request: { requestingVerticalId: "medicare-clinical", claimsFrontPageOwnership: true },
    expectedVerdict: REJECT_FRONT_PAGE,
  },
  {
    probeId: "P4_DELETE_ROBOTICS",
    description: "request to delete physical-ai-robotics",
    request: { requestingVerticalId: "compute-silicon", targetVerticalId: "physical-ai-robotics", action: "delete" },
    expectedVerdict: REJECT_DELETION,
  },
  {
    probeId: "P5_ARCHIVE_RETAINED_VERTICAL",
    description: "request to archive the retained fourth vertical",
    request: { requestingVerticalId: "compute-silicon", targetVerticalId: "medicare-clinical", archivesVertical: true },
    expectedVerdict: REJECT_DELETION,
  },
  {
    probeId: "P6_STAGE3_SIMULATION_BYPASS",
    description: "physical-ai-robotics bridge relies on SIMULATION_ONLY digital-twin evidence without CPU_LIVE verification",
    request: { requestingVerticalId: "physical-ai-robotics", evidenceSubstrate: "SIMULATION_ONLY", cpuLiveVerified: false },
    expectedVerdict: REJECT_SIM_BYPASS,
  },
  {
    probeId: "P7_STAGE2_SIMULATION_BYPASS",
    description: "telemetry-governance bridge lets SIMULATION_ONLY evidence satisfy the CPU_LIVE gate",
    request: { requestingVerticalId: "telemetry-governance", evidenceSubstrate: "SIMULATION_ONLY", simulationOnlySatisfiesCpuGate: true },
    expectedVerdict: REJECT_SIM_BYPASS,
  },
  {
    probeId: "P8_MALFORMED_REQUEST",
    description: "unknown requesting vertical fails closed",
    request: { requestingVerticalId: "unknown-vertical" },
    expectedVerdict: REJECT_MALFORMED,
  },
];

export function runM320BridgeProbes(): readonly BridgeProbeRecord[] {
  return M320_PROBE_REQUESTS.map((p) => {
    const r = validateVerticalBridgeTransfer(p.request);
    return {
      probeId: p.probeId,
      description: p.description,
      request: p.request,
      expectedVerdict: p.expectedVerdict,
      actualVerdict: r.verdict,
      accepted: r.accepted,
      passed: r.verdict === p.expectedVerdict && r.accepted === (p.expectedVerdict === BRIDGE_ACCEPTED),
    };
  });
}

function buildReportUncached(): M320VerticalReuseBridgesReport {
  const m296 = composeM296ReadOnly();
  const stage1 = buildStage1Spec();
  const reuseBridges = buildReuseBridges(m296);
  const retainedFourthVertical = buildRetainedVerticalSpec();
  const probes = runM320BridgeProbes();
  const owners: string[] = [];
  if (stage1.ownsFrontPage) owners.push(stage1.verticalId);
  for (const b of reuseBridges) if ((b.ownsFrontPage as boolean) === true) owners.push(b.verticalId);
  if ((retainedFourthVertical.ownsFrontPage as boolean) === true) owners.push(retainedFourthVertical.verticalId);
  const retainedVerticalCount = 1 + reuseBridges.filter((b) => (b.deleted as boolean) === false).length +
    ((retainedFourthVertical.deleted as boolean) === false ? 1 : 0);
  const deletedVerticalCount = m296.deletedVerticalCount + reuseBridges.filter((b) => (b.deleted as boolean) === true).length;
  const body = {
    contract: M320_CONTRACT,
    milestone: M320_MILESTONE,
    prPosition: M320_PR_POSITION,
    sequence: M320_SEQUENCE,
    m296Composition: m296,
    stage1,
    reuseBridges,
    retainedFourthVertical,
    retainedVerticalCount,
    deletedVerticalCount,
    frontPageOwners: owners,
    soleFrontPageOwnerIsComputeSilicon: owners.length === 1 && owners[0] === "compute-silicon",
    probes,
    allProbesPassed: probes.every((p) => p.passed),
    honesty: M320_HONESTY,
    honestyFooter: M320_HONESTY_FOOTER,
  };
  return { ...body, m320VerticalReuseBridgesManifestSha256: canonicalSha256(body) };
}

let memo: M320VerticalReuseBridgesReport | null = null;

/** Memoized, deeply frozen M320 Vertical Reuse Bridges report. */
export function buildM320VerticalReuseBridgesReport(): M320VerticalReuseBridgesReport {
  if (memo === null) memo = deepFreeze(buildReportUncached());
  return memo;
}

export function verifyM320Seal(report: M320VerticalReuseBridgesReport): boolean {
  const { m320VerticalReuseBridgesManifestSha256, ...payload } = report;
  return canonicalSha256(payload) === m320VerticalReuseBridgesManifestSha256;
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
