"use client";

/**
 * M365 - Recursive Verified Improvement & Growth Loop Panel.
 * PR 18 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the recursiveImprovementAndGrowth section of the
 * agent-workload loop Studio API (M362):
 *   - the monotone verified self() progression S_0 to S_5 (M358), with exact M351 parity and
 *     M328 conservation residual zero on every promoted state, the fail-closed rollback summary
 *     (ROLLED_BACK_REGRESSION and ROLLED_BACK_UNVERIFIED), and the open-ended frontier badge
 *     (noExternalCeilingAssumed with the unexplored mutation neighborhoods),
 *   - compounding verified playbook reuse (M359 registry root, target CPU_LIVE re-verification
 *     always required) and the M360 12-link Merkle lineage anchored to the M340 parent fabric root,
 *   - the seven-stage agent-acquisition commercial pipeline (M361), shown honestly halted
 *     fail-closed at the acceptance gate with the acquisition gate LOCKED (0 of 5).
 *
 * Browser safety: imports only React. Callers map landed M358/M359/M360/M361 records and the M362
 * Studio API payload into a plain, self-contained view model outside the client bundle.
 *
 * Fail-closed: validateRecursiveImprovementGrowthViewModel rejects missing, malformed, non-monotone,
 * ceiling-assuming, unverified, non-conserving, unauthorized-conversion, unlocked-gate, auto-merge,
 * auto-billing, override, fabricated-substrate, missing-seal, non-finite, negative, or
 * achieved-savings data. On failure, and in the loading or error state, the panel renders only a
 * calm unavailable card with no figures.
 */

import { useId, useState } from "react";

export const M365_MILESTONE = "M365" as const;
export const M365_CONTRACT = "aethel.agent-workload-loop.m365-recursive-improvement-growth-panel/1" as const;
export const M365_PR_POSITION = "PR 18 of 20 (M348-M367)" as const;
export const M365_SECTION = "recursiveImprovementAndGrowth" as const;

export const GROWTH_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const GROWTH_EYEBROW = "Agent-Acquired Workload Loop · Recursive Improvement & Growth" as const;
export const GROWTH_HEADLINE = "Each verified step climbs, and every rejected step rolls back." as const;
export const GROWTH_SUBLINE =
  "Follow the recursive self() climb on CPU_LIVE, see which proposals were rolled back fail-closed, how verified playbooks compound across acquired workloads, and where the commercial pipeline stands today." as const;
export const EXAMPLE_REFERENCE_LABEL = "Example reference workloads" as const;
export const FRONTIER_TITLE = "Monotone verified self() progression" as const;
export const PARITY_BADGE = "Exact M351 SHA-256 parity" as const;
export const RESIDUAL_ZERO_LABEL = "M328 conservation residual zero" as const;
export const OPEN_ENDED_BADGE = "Open-ended frontier · No external ceiling assumed" as const;
export const ROLLBACK_TITLE = "Fail-closed rollbacks" as const;
export const PLAYBOOK_TITLE = "Compounding verified playbook reuse" as const;
export const REVERIFY_LABEL = "Target CPU_LIVE re-verification required before reuse" as const;
export const LINEAGE_TITLE = "Cryptographic lineage" as const;
export const PIPELINE_TITLE = "Agent-acquisition commercial pipeline" as const;
export const PIPELINE_HALT_NOTE =
  "Halted fail-closed at the acceptance gate. Every acquisition channel reached a verified proof pack; acceptance stays blocked until a real customer run is measured, so paid conversion is not authorized." as const;
export const LINEAGE_DRIFT_NOTE =
  "The published M362 lineage snapshot sealed M358 and M359 by their open pull request digests. Now that both have landed on main, the live M360 recomputation links their landed manifests, so the two roots differ. Both chains stay anchored to the same M340 parent fabric root." as const;
export const LINEAGE_MATCH_NOTE =
  "The live M360 recomputation matches the published M362 lineage snapshot, and both stay anchored to the M340 parent fabric root." as const;
export const AUDIT_DRAWER_LABEL = "Inspect lineage and rollback audit" as const;
export const UNAVAILABLE_TITLE = "Recursive improvement view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The recursive improvement record could not be confirmed, so no progression, playbook, lineage, or pipeline figures are shown. Refresh the studio view, or return once a verified record is available." as const;
export const LOADING_TITLE = "Loading recursive improvement" as const;
export const LOADING_BODY =
  "The recursive improvement record is being retrieved. Figures appear only after it is confirmed." as const;

export const STATE_IDS = ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"] as const;
export type StateId = (typeof STATE_IDS)[number];

export const PIPELINE_STAGES = [
  "AGENT_INTAKE",
  "WORKSPACE_A_PROVISIONED",
  "WORKBENCH_B_DISCOVERY_AND_SELECTION",
  "VERIFIED_PROOF_PACK",
  "ACCEPTANCE_GATE",
  "PAID_CONVERSION",
  "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_STAGE_LABELS: Readonly<Record<PipelineStage, string>> = Object.freeze({
  AGENT_INTAKE: "Agent Intake",
  WORKSPACE_A_PROVISIONED: "Workspace A",
  WORKBENCH_B_DISCOVERY_AND_SELECTION: "Workbench B",
  VERIFIED_PROOF_PACK: "Verified Proof",
  ACCEPTANCE_GATE: "Acceptance Gate",
  PAID_CONVERSION: "Paid Conversion",
  WORKSPACE_A_CONTINUOUS_COMPOUNDING: "Workspace A Compounding",
});

export const STAGE_STATUSES = ["REACHED", "HALTED_FAIL_CLOSED", "NOT_REACHED"] as const;
export type StageStatus = (typeof STAGE_STATUSES)[number];

export const STAGE_STATUS_LABELS: Readonly<Record<StageStatus, string>> = Object.freeze({
  REACHED: "Reached",
  HALTED_FAIL_CLOSED: "Halted, fail-closed",
  NOT_REACHED: "Not reached",
});

export const ROLLBACK_DECISIONS = ["ROLLED_BACK_REGRESSION", "ROLLED_BACK_UNVERIFIED"] as const;
export type RollbackDecision = (typeof ROLLBACK_DECISIONS)[number];

export const ROLLBACK_LABELS: Readonly<Record<RollbackDecision, string>> = Object.freeze({
  ROLLED_BACK_REGRESSION: "Rolled back: verified regression",
  ROLLED_BACK_UNVERIFIED: "Rolled back: unverified proposal",
});

export const ACQUISITION_CHANNELS = ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"] as const;
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];

export const ACQUISITION_CHANNEL_LABELS: Readonly<Record<AcquisitionChannel, string>> = Object.freeze({
  agent_api: "Agent API",
  agent_marketplace: "Marketplace",
  partner_agent: "Partner Agent",
  workspace_a_intake: "Workspace A",
});

export const MUTATION_KIND_LABELS: Readonly<Record<string, string>> = Object.freeze({
  BASELINE: "Baseline",
  WARM_POOL_REUSE: "Warm pool reuse",
  TILE_SIZING: "Tile sizing",
  WORKER_PARTITIONING: "Worker partitioning",
  BARRIER_COALESCING: "Barrier coalescing",
  IPC_OVERLAP: "IPC overlap",
  JOINT_MUTATION: "Joint mutation",
  CROSS_WORKLOAD_TRANSFER: "Cross-workload transfer",
  DATA_LAYOUT: "Data layout",
});

const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "HBM_LIVE",
  "RDMA_LIVE",
  "GPU_AVAILABLE",
  "TPU_AVAILABLE",
  "HBM_AVAILABLE",
  "RDMA_AVAILABLE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
  "SIMULATION_LIVE",
  "VIRTUAL_SILICON_LIVE",
]);

const HEX64 = /^[0-9a-f]{64}$/;
const EPSILON = 1e-9;

export interface ProgressionStepView {
  readonly stateId: StateId;
  readonly parentStateId: StateId | null;
  readonly proposalId: string;
  readonly mutationKind: string;
  readonly mutationApplied: string;
  readonly strategyId: string;
  readonly verifiedValue: number;
  readonly gainVsParent: number;
  readonly cumulativeGainVsS0: number;
  readonly verified: true;
  readonly parityVerified: true;
  readonly oracleVerdict: "VERIFIED_USEFUL_COMPUTATION";
  readonly conservationResidual: 0;
}

export interface RollbackView {
  readonly proposalId: string;
  readonly mutationKind: string;
  readonly mutationApplied: string;
  readonly decision: RollbackDecision;
  readonly incumbentStateId: StateId;
  readonly incumbentUnchanged: true;
}

export interface NeighborhoodView {
  readonly neighborhoodId: string;
  readonly mutationKind: string;
  readonly description: string;
  readonly explored: false;
}

export interface RecursiveFrontierView {
  readonly source: "M358_RECURSIVE_VERIFIED_STRATEGY_IMPROVER_SELF";
  readonly acquiredWorkloadId: string;
  readonly acquisitionChannel: AcquisitionChannel;
  readonly dominantBottleneck: string;
  readonly substrate: "CPU_LIVE";
  readonly executionEngine: "NODE_WORKER_THREADS";
  readonly progression: readonly ProgressionStepView[];
  readonly stateCount: number;
  readonly startVerifiedValue: number;
  readonly frontierVerifiedValue: number;
  readonly cumulativeGainVsS0: number;
  readonly strictlyMonotonePromotedValue: true;
  readonly proposalCount: number;
  readonly promotionCount: number;
  readonly rollbackCount: number;
  readonly rollbackRegressionCount: number;
  readonly rollbackUnverifiedCount: number;
  readonly rollbacks: readonly RollbackView[];
  readonly allRollbacksLeftIncumbentUnchanged: true;
  readonly referenceOutputDigestSha256: string;
  readonly outputDigestSha256: string;
  readonly parityVerified: true;
  readonly conservationResidual: 0;
  readonly noExternalCeilingAssumed: true;
  readonly openEndedFrontier: true;
  readonly unexploredMutationNeighborhoods: readonly NeighborhoodView[];
  readonly unexploredMutationNeighborhoodCount: number;
  readonly traceSha256: string;
  readonly publishedManifestSha256: string;
}

export interface PlaybookView {
  readonly playbookId: string;
  readonly sourceWorkloadId: string;
  readonly acquisitionChannel: AcquisitionChannel;
  readonly constraintFamily: string;
  readonly dominantBottleneck: string;
  readonly reuseCount: number;
  readonly conservationResidual: 0;
}

export interface PlaybookRegistryView {
  readonly source: "M359_COMPOUNDING_VERIFIED_PLAYBOOK_REGISTRY";
  readonly registryRootSha256: string;
  readonly registeredPlaybookCount: number;
  readonly totalCompoundedReuses: number;
  readonly playbooks: readonly PlaybookView[];
  readonly fifthAcquiredWorkloadLookup: "REUSE_MATCH_FOUND";
  readonly fifthAcquiredWorkloadLookupComplexity: "O(1)_INDEXED";
  readonly unknownFamilyLookup: "COLD_START_NO_MATCH";
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteWithoutLiveVerification: false;
  readonly publishedManifestSha256: string;
}

export interface LineageLinkView {
  readonly index: number;
  readonly milestoneId: string;
  readonly provenance: "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
  readonly verificationSource: "LIVE_IMPORTED_ON_MAIN" | "PUBLISHED_OPEN_PR_SEAL";
  readonly linkHashSha256: string;
}

export interface MerkleLineageView {
  readonly source: "M360_WORKLOAD_LOOP_MERKLE_LINEAGE";
  readonly linkCount: 12;
  readonly publishedMerkleRootSha256: string;
  readonly publishedChainTipSha256: string;
  readonly publishedManifestSha256: string;
  readonly liveMerkleRootSha256: string;
  readonly liveChainTipSha256: string;
  readonly liveManifestSha256: string;
  readonly liveMatchesPublished: boolean;
  readonly liveImportedCount: number;
  readonly publishedOpenPrSealCount: number;
  readonly parentFabricMilestone: "M340";
  readonly parentFabricMerkleRootSha256: string;
  readonly parentAnchorHeld: true;
  readonly inclusionProofsVerified: 12;
  readonly links: readonly LineageLinkView[];
}

export interface PipelineStageView {
  readonly stage: PipelineStage;
  readonly status: StageStatus;
}

export interface ChannelJourneyView {
  readonly acquisitionChannel: AcquisitionChannel;
  readonly workloadId: string;
  readonly reachedStage: "VERIFIED_PROOF_PACK";
  readonly haltedBeforeStage: "ACCEPTANCE_GATE";
  readonly acceptanceVerdict: "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly paidConversionAuthorized: false;
}

export interface GrowthBridgeView {
  readonly source: "M361_AGENT_GROWTH_CONVERSION_BRIDGE";
  readonly pipelineStages: readonly PipelineStageView[];
  readonly stageCount: 7;
  readonly reachedStage: "VERIFIED_PROOF_PACK";
  readonly haltedBeforeStage: "ACCEPTANCE_GATE";
  readonly acceptanceVerdict: "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly allChannelsHaltedAtAcceptanceGate: true;
  readonly channelCount: number;
  readonly channelsReachingVerifiedProofPack: number;
  readonly channels: readonly ChannelJourneyView[];
  readonly paidConversionAuthorized: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
  readonly humanReviewRequired: true;
  readonly realCustomerRunCount: 0;
  readonly paidConversionCount: 0;
  readonly publishedManifestSha256: string;
}

export interface GrowthBoundariesView {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly realCustomerRunCount: 0;
  readonly paidConversionCount: 0;
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface RecursiveImprovementGrowthViewModel {
  readonly contract: typeof M365_CONTRACT;
  readonly section: typeof M365_SECTION;
  readonly recordLabel: "EXAMPLE_REFERENCE_WORKLOADS" | "CPU_LIVE_VERIFIED_WORKLOADS";
  readonly substrate: "CPU_LIVE";
  readonly recursiveFrontier: RecursiveFrontierView;
  readonly compoundingPlaybookRegistry: PlaybookRegistryView;
  readonly merkleLineageAnchor: MerkleLineageView;
  readonly commercialConversionBridge: GrowthBridgeView;
  readonly boundaries: GrowthBoundariesView;
}

export type GrowthRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_CPU_LIVE_NOT_GOVERNING"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_NON_MONOTONE_PROGRESSION"
  | "REJECTED_PROGRESSION_SHAPE"
  | "REJECTED_CEILING_ASSUMED"
  | "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS"
  | "REJECTED_UNVERIFIED_STEP"
  | "REJECTED_PARITY_MISMATCH"
  | "REJECTED_NON_ZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_ROLLBACK_INCONSISTENT"
  | "REJECTED_MISSING_SEAL"
  | "REJECTED_PLAYBOOK_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_MALFORMED_PLAYBOOK_REGISTRY"
  | "REJECTED_MALFORMED_LINEAGE"
  | "REJECTED_LINEAGE_ANCHOR_BROKEN"
  | "REJECTED_PIPELINE_DISHONEST"
  | "REJECTED_PAID_CONVERSION_UNAUTHORIZED"
  | "REJECTED_ACQUISITION_GATE_NOT_LOCKED"
  | "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST"
  | "REJECTED_AUTO_MERGE_FORBIDDEN"
  | "REJECTED_AUTO_BILLING_FORBIDDEN"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type GrowthValidation =
  | { readonly ok: true; readonly viewModel: RecursiveImprovementGrowthViewModel }
  | { readonly ok: false; readonly code: GrowthRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeInteger(value: unknown): boolean {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function includesString(list: readonly string[], value: unknown): boolean {
  return typeof value === "string" && list.includes(value);
}

function isHex64(value: unknown): value is string {
  return typeof value === "string" && HEX64.test(value);
}

function closeEnough(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
}

function reject(code: GrowthRejectionCode, detail: string): GrowthValidation {
  return { ok: false, code, detail };
}

/**
 * Recursive scan for fabricated substrate claims, override flags, dishonest governance flags,
 * non-finite numbers, negative numbers, and achieved-savings or revenue claims.
 */
function scanForbiddenClaims(value: unknown, depth: number): GrowthRejectionCode | null {
  if (depth > 14) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "REJECTED_NON_FINITE_NUMBER";
    if (value < 0) return "REJECTED_NEGATIVE_NUMBER";
    return null;
  }
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (/\b(GPU|TPU|HBM|RDMA|FPGA|ASIC)[ _-]?(LIVE|AVAILABLE|MEASURED)\b/.test(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (
      upper === "SAVINGS_ACHIEVED" ||
      upper === "ACHIEVED_SAVINGS" ||
      upper === "CUSTOMER_SAVINGS_ACHIEVED" ||
      upper === "REVENUE_ACHIEVED" ||
      upper === "ACHIEVED_REVENUE" ||
      upper === "PAID_CONVERSION_ACHIEVED"
    ) {
      return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = scanForbiddenClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (key === "canOverrideCpuGate" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if (key === "simulationCanOverrideCpuLive" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "evidenceOnly" || key === "virtualSiliconEvidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "cpuLiveAlwaysGoverns" && child !== true) return "REJECTED_CPU_LIVE_NOT_GOVERNING";
      if (key === "paidConversionAuthorized" && child !== false) return "REJECTED_PAID_CONVERSION_UNAUTHORIZED";
      if (key === "acquisitionGateStatus" && child !== "LOCKED_0_OF_5") return "REJECTED_ACQUISITION_GATE_NOT_LOCKED";
      if (key === "customerSavingsStatus" && child !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
        return "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST";
      }
      if (key === "autoMergeAllowed" && child !== false) return "REJECTED_AUTO_MERGE_FORBIDDEN";
      if (key === "autoBillingAllowed" && child !== false) return "REJECTED_AUTO_BILLING_FORBIDDEN";
      if (key === "noExternalCeilingAssumed" && child !== true) return "REJECTED_CEILING_ASSUMED";
      if (
        (key === "claimedAchievedSavings" ||
          key === "claimedCustomerSavings" ||
          key === "achievedSavings" ||
          key === "claimedAchievedRevenue" ||
          key === "achievedRevenue" ||
          key === "customerRevenueRecorded") &&
        child !== false &&
        child !== 0
      ) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      if (/savings|revenue/i.test(key) && typeof child === "number" && child !== 0) return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      if (/^(gpu|tpu|hbm|rdma)/i.test(key) && typeof child === "string" && child.trim().toUpperCase() !== "NOT_AVAILABLE") {
        return "REJECTED_FABRICATED_SUBSTRATE";
      }
      if (key === "substrate" && child !== "CPU_LIVE") return "REJECTED_NON_CPU_LIVE_SUBSTRATE";
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

function checkFrontier(value: unknown): GrowthValidation | null {
  if (!isRecord(value)) return reject("REJECTED_MISSING_DATA", "recursive frontier missing");
  const f = value;
  if (f.source !== "M358_RECURSIVE_VERIFIED_STRATEGY_IMPROVER_SELF") return reject("REJECTED_MALFORMED_DATA", "frontier source");
  if (!isNonEmptyString(f.acquiredWorkloadId)) return reject("REJECTED_MALFORMED_DATA", "acquired workload id");
  if (!includesString(ACQUISITION_CHANNELS, f.acquisitionChannel)) return reject("REJECTED_MALFORMED_DATA", "acquisition channel");
  if (!isNonEmptyString(f.dominantBottleneck)) return reject("REJECTED_MALFORMED_DATA", "dominant bottleneck");
  if (f.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "frontier substrate");
  if (f.executionEngine !== "NODE_WORKER_THREADS") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "execution engine");
  if (f.noExternalCeilingAssumed !== true || f.openEndedFrontier !== true) return reject("REJECTED_CEILING_ASSUMED", "frontier ceiling");

  if (!Array.isArray(f.progression)) return reject("REJECTED_PROGRESSION_SHAPE", "progression missing");
  const steps = f.progression as unknown[];
  if (steps.length !== STATE_IDS.length) return reject("REJECTED_PROGRESSION_SHAPE", "progression must hold six states");
  if (f.stateCount !== steps.length) return reject("REJECTED_PROGRESSION_SHAPE", "state count");
  const values: number[] = [];
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    if (!isRecord(s)) return reject("REJECTED_PROGRESSION_SHAPE", "step not an object");
    if (s.stateId !== STATE_IDS[i]) return reject("REJECTED_PROGRESSION_SHAPE", "state order");
    const expectedParent = i === 0 ? null : STATE_IDS[i - 1];
    if (s.parentStateId !== expectedParent) return reject("REJECTED_PROGRESSION_SHAPE", "parent state");
    if (!isNonEmptyString(s.proposalId) || !isNonEmptyString(s.strategyId) || !isNonEmptyString(s.mutationApplied)) {
      return reject("REJECTED_PROGRESSION_SHAPE", "step identity");
    }
    if (!isNonEmptyString(s.mutationKind)) return reject("REJECTED_PROGRESSION_SHAPE", "mutation kind");
    if (s.verified !== true || s.parityVerified !== true || s.oracleVerdict !== "VERIFIED_USEFUL_COMPUTATION") {
      return reject("REJECTED_UNVERIFIED_STEP", "step not verified");
    }
    if (!isFiniteNumber(s.conservationResidual)) return reject("REJECTED_NON_FINITE_NUMBER", "step residual");
    if (s.conservationResidual !== 0) return reject("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", "step residual");
    if (!isFiniteNumber(s.verifiedValue)) return reject("REJECTED_NON_FINITE_NUMBER", "step value");
    if (!(s.verifiedValue > 0)) return reject("REJECTED_PROGRESSION_SHAPE", "step value not positive");
    if (!isFiniteNumber(s.gainVsParent) || !isFiniteNumber(s.cumulativeGainVsS0)) {
      return reject("REJECTED_NON_FINITE_NUMBER", "step gain");
    }
    values.push(s.verifiedValue);
  }
  for (let i = 1; i < values.length; i += 1) {
    if (!(values[i] > values[i - 1])) return reject("REJECTED_NON_MONOTONE_PROGRESSION", "verified Value did not strictly climb");
    const step = steps[i] as Record<string, unknown>;
    if (!closeEnough(step.gainVsParent as number, values[i] - values[i - 1])) {
      return reject("REJECTED_NON_MONOTONE_PROGRESSION", "gain versus parent inconsistent");
    }
    if (!closeEnough(step.cumulativeGainVsS0 as number, values[i] - values[0])) {
      return reject("REJECTED_NON_MONOTONE_PROGRESSION", "cumulative gain inconsistent");
    }
  }
  const first = steps[0] as Record<string, unknown>;
  if (first.gainVsParent !== 0 || first.cumulativeGainVsS0 !== 0) return reject("REJECTED_PROGRESSION_SHAPE", "baseline gains");
  if (f.strictlyMonotonePromotedValue !== true) return reject("REJECTED_NON_MONOTONE_PROGRESSION", "monotone flag");
  if (!isFiniteNumber(f.startVerifiedValue) || !isFiniteNumber(f.frontierVerifiedValue) || !isFiniteNumber(f.cumulativeGainVsS0)) {
    return reject("REJECTED_NON_FINITE_NUMBER", "frontier summary values");
  }
  if (f.startVerifiedValue !== values[0] || f.frontierVerifiedValue !== values[values.length - 1]) {
    return reject("REJECTED_PROGRESSION_SHAPE", "frontier summary mismatch");
  }
  if (!closeEnough(f.cumulativeGainVsS0, values[values.length - 1] - values[0])) {
    return reject("REJECTED_PROGRESSION_SHAPE", "cumulative gain summary");
  }
  if (f.parityVerified !== true) return reject("REJECTED_UNVERIFIED_STEP", "frontier parity flag");
  if (!isHex64(f.referenceOutputDigestSha256) || !isHex64(f.outputDigestSha256)) return reject("REJECTED_MISSING_SEAL", "parity digest");
  if (f.referenceOutputDigestSha256 !== f.outputDigestSha256) return reject("REJECTED_PARITY_MISMATCH", "output digest differs from reference");
  if (!isFiniteNumber(f.conservationResidual)) return reject("REJECTED_NON_FINITE_NUMBER", "frontier residual");
  if (f.conservationResidual !== 0) return reject("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", "frontier residual");
  if (!isHex64(f.traceSha256) || !isHex64(f.publishedManifestSha256)) return reject("REJECTED_MISSING_SEAL", "frontier seal");

  if (!Array.isArray(f.rollbacks)) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollbacks missing");
  let regression = 0;
  let unverified = 0;
  for (const r of f.rollbacks as unknown[]) {
    if (!isRecord(r)) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback not an object");
    if (!includesString(ROLLBACK_DECISIONS, r.decision)) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback decision");
    if (!isNonEmptyString(r.proposalId) || !isNonEmptyString(r.mutationApplied) || !isNonEmptyString(r.mutationKind)) {
      return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback identity");
    }
    if (!includesString(STATE_IDS, r.incumbentStateId)) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback incumbent");
    if (r.incumbentUnchanged !== true) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback changed incumbent");
    if (r.decision === "ROLLED_BACK_REGRESSION") regression += 1;
    else unverified += 1;
  }
  if (f.allRollbacksLeftIncumbentUnchanged !== true) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback incumbent flag");
  if (f.rollbackRegressionCount !== regression || f.rollbackUnverifiedCount !== unverified) {
    return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback counts");
  }
  if (f.rollbackCount !== regression + unverified) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback total");
  if (f.promotionCount !== steps.length - 1) return reject("REJECTED_ROLLBACK_INCONSISTENT", "promotion count");
  if (!isNonNegativeInteger(f.proposalCount) || f.proposalCount !== (f.promotionCount as number) + 1 + (f.rollbackCount as number)) {
    return reject("REJECTED_ROLLBACK_INCONSISTENT", "proposal count");
  }

  if (!Array.isArray(f.unexploredMutationNeighborhoods)) return reject("REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", "neighborhoods missing");
  const neighborhoods = f.unexploredMutationNeighborhoods as unknown[];
  if (neighborhoods.length === 0) return reject("REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", "no unexplored neighborhoods");
  const seen = new Set<string>();
  for (const n of neighborhoods) {
    if (!isRecord(n)) return reject("REJECTED_MALFORMED_DATA", "neighborhood not an object");
    if (!isNonEmptyString(n.neighborhoodId) || !isNonEmptyString(n.mutationKind) || !isNonEmptyString(n.description)) {
      return reject("REJECTED_MALFORMED_DATA", "neighborhood identity");
    }
    if (n.explored !== false) return reject("REJECTED_MALFORMED_DATA", "neighborhood marked explored");
    if (seen.has(n.neighborhoodId)) return reject("REJECTED_MALFORMED_DATA", "duplicate neighborhood");
    seen.add(n.neighborhoodId);
  }
  if (f.unexploredMutationNeighborhoodCount !== neighborhoods.length) {
    return reject("REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", "neighborhood count");
  }
  return null;
}

function checkPlaybooks(value: unknown): GrowthValidation | null {
  if (!isRecord(value)) return reject("REJECTED_MISSING_DATA", "playbook registry missing");
  const p = value;
  if (p.source !== "M359_COMPOUNDING_VERIFIED_PLAYBOOK_REGISTRY") return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "registry source");
  if (!isHex64(p.registryRootSha256) || !isHex64(p.publishedManifestSha256)) return reject("REJECTED_MISSING_SEAL", "registry seal");
  if (p.requiresTargetCpuLiveReverification !== true || p.autoPromoteWithoutLiveVerification !== false) {
    return reject("REJECTED_PLAYBOOK_REVERIFICATION_NOT_REQUIRED", "reuse without target re-verification");
  }
  if (!Array.isArray(p.playbooks) || p.playbooks.length === 0) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "playbooks missing");
  let reuseSum = 0;
  const ids = new Set<string>();
  for (const e of p.playbooks as unknown[]) {
    if (!isRecord(e)) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "playbook not an object");
    if (!isHex64(e.playbookId)) return reject("REJECTED_MISSING_SEAL", "playbook id");
    if (ids.has(e.playbookId)) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "duplicate playbook");
    ids.add(e.playbookId);
    if (!isNonEmptyString(e.sourceWorkloadId) || !isNonEmptyString(e.constraintFamily) || !isNonEmptyString(e.dominantBottleneck)) {
      return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "playbook identity");
    }
    if (!includesString(ACQUISITION_CHANNELS, e.acquisitionChannel)) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "playbook channel");
    if (!isNonNegativeInteger(e.reuseCount)) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "reuse count");
    if (e.conservationResidual !== 0) return reject("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", "playbook residual");
    reuseSum += e.reuseCount as number;
  }
  if (p.registeredPlaybookCount !== p.playbooks.length) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "registered count");
  if (p.totalCompoundedReuses !== reuseSum) return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "compounded reuse total");
  if (p.fifthAcquiredWorkloadLookup !== "REUSE_MATCH_FOUND") return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "fifth lookup");
  if (p.fifthAcquiredWorkloadLookupComplexity !== "O(1)_INDEXED") return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "lookup complexity");
  if (p.unknownFamilyLookup !== "COLD_START_NO_MATCH") return reject("REJECTED_MALFORMED_PLAYBOOK_REGISTRY", "unknown family lookup");
  return null;
}

function checkLineage(value: unknown): GrowthValidation | null {
  if (!isRecord(value)) return reject("REJECTED_MISSING_DATA", "lineage missing");
  const l = value;
  if (l.source !== "M360_WORKLOAD_LOOP_MERKLE_LINEAGE") return reject("REJECTED_MALFORMED_LINEAGE", "lineage source");
  if (l.linkCount !== 12) return reject("REJECTED_MALFORMED_LINEAGE", "link count");
  for (const key of [
    "publishedMerkleRootSha256",
    "publishedChainTipSha256",
    "publishedManifestSha256",
    "liveMerkleRootSha256",
    "liveChainTipSha256",
    "liveManifestSha256",
    "parentFabricMerkleRootSha256",
  ]) {
    if (!isHex64(l[key])) return reject("REJECTED_MISSING_SEAL", "lineage seal " + key);
  }
  if (l.parentFabricMilestone !== "M340") return reject("REJECTED_LINEAGE_ANCHOR_BROKEN", "parent milestone");
  if (l.parentAnchorHeld !== true) return reject("REJECTED_LINEAGE_ANCHOR_BROKEN", "parent anchor");
  if (typeof l.liveMatchesPublished !== "boolean") return reject("REJECTED_MALFORMED_LINEAGE", "match flag");
  const same = l.liveMerkleRootSha256 === l.publishedMerkleRootSha256 && l.liveChainTipSha256 === l.publishedChainTipSha256;
  if (l.liveMatchesPublished !== same) return reject("REJECTED_MALFORMED_LINEAGE", "match flag inconsistent");
  if (l.inclusionProofsVerified !== 12) return reject("REJECTED_MALFORMED_LINEAGE", "inclusion proofs");
  if (!isNonNegativeInteger(l.liveImportedCount) || !isNonNegativeInteger(l.publishedOpenPrSealCount)) {
    return reject("REJECTED_MALFORMED_LINEAGE", "provenance counts");
  }
  if ((l.liveImportedCount as number) + (l.publishedOpenPrSealCount as number) !== 12) {
    return reject("REJECTED_MALFORMED_LINEAGE", "provenance counts do not cover twelve links");
  }
  if (!Array.isArray(l.links) || l.links.length !== 12) return reject("REJECTED_MALFORMED_LINEAGE", "links");
  let liveImported = 0;
  for (let i = 0; i < 12; i += 1) {
    const link = (l.links as unknown[])[i];
    if (!isRecord(link)) return reject("REJECTED_MALFORMED_LINEAGE", "link not an object");
    if (link.index !== i) return reject("REJECTED_MALFORMED_LINEAGE", "link order");
    if (!isNonEmptyString(link.milestoneId) || !/^M3[0-9]{2}$/.test(link.milestoneId)) {
      return reject("REJECTED_MALFORMED_LINEAGE", "link milestone");
    }
    if (!includesString(["CPU_LIVE", "SIMULATION_ONLY", "MIXED_CPU_LIVE_AND_SIM_EVIDENCE"], link.provenance)) {
      return reject("REJECTED_MALFORMED_LINEAGE", "link provenance");
    }
    if (!includesString(["LIVE_IMPORTED_ON_MAIN", "PUBLISHED_OPEN_PR_SEAL"], link.verificationSource)) {
      return reject("REJECTED_MALFORMED_LINEAGE", "link verification source");
    }
    if (!isHex64(link.linkHashSha256)) return reject("REJECTED_MISSING_SEAL", "link hash");
    if (link.verificationSource === "LIVE_IMPORTED_ON_MAIN") liveImported += 1;
  }
  if (liveImported !== l.liveImportedCount) return reject("REJECTED_MALFORMED_LINEAGE", "live imported count");
  if ((l.links as unknown[]).length > 0) {
    const tip = (l.links as Record<string, unknown>[])[11];
    if (tip.linkHashSha256 !== l.liveChainTipSha256) return reject("REJECTED_MALFORMED_LINEAGE", "chain tip differs from last link");
  }
  return null;
}

function checkGrowth(value: unknown): GrowthValidation | null {
  if (!isRecord(value)) return reject("REJECTED_MISSING_DATA", "commercial bridge missing");
  const g = value;
  if (g.source !== "M361_AGENT_GROWTH_CONVERSION_BRIDGE") return reject("REJECTED_PIPELINE_DISHONEST", "bridge source");
  if (!isHex64(g.publishedManifestSha256)) return reject("REJECTED_MISSING_SEAL", "bridge seal");
  if (!Array.isArray(g.pipelineStages) || g.pipelineStages.length !== PIPELINE_STAGES.length || g.stageCount !== 7) {
    return reject("REJECTED_PIPELINE_DISHONEST", "pipeline stages");
  }
  const expected: StageStatus[] = ["REACHED", "REACHED", "REACHED", "REACHED", "HALTED_FAIL_CLOSED", "NOT_REACHED", "NOT_REACHED"];
  for (let i = 0; i < PIPELINE_STAGES.length; i += 1) {
    const s = (g.pipelineStages as unknown[])[i];
    if (!isRecord(s) || s.stage !== PIPELINE_STAGES[i] || s.status !== expected[i]) {
      return reject("REJECTED_PIPELINE_DISHONEST", "stage status");
    }
  }
  if (g.reachedStage !== "VERIFIED_PROOF_PACK" || g.haltedBeforeStage !== "ACCEPTANCE_GATE") {
    return reject("REJECTED_PIPELINE_DISHONEST", "halt position");
  }
  if (g.acceptanceVerdict !== "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("REJECTED_PIPELINE_DISHONEST", "acceptance verdict");
  if (g.allChannelsHaltedAtAcceptanceGate !== true) return reject("REJECTED_PIPELINE_DISHONEST", "channels not all halted");
  if (g.paidConversionAuthorized !== false) return reject("REJECTED_PAID_CONVERSION_UNAUTHORIZED", "paid conversion");
  if (g.acquisitionGateStatus !== "LOCKED_0_OF_5") return reject("REJECTED_ACQUISITION_GATE_NOT_LOCKED", "acquisition gate");
  if (g.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST", "savings status");
  if (g.autoMergeAllowed !== false) return reject("REJECTED_AUTO_MERGE_FORBIDDEN", "auto merge");
  if (g.autoBillingAllowed !== false) return reject("REJECTED_AUTO_BILLING_FORBIDDEN", "auto billing");
  if (g.humanReviewRequired !== true) return reject("REJECTED_PIPELINE_DISHONEST", "human review");
  if (g.realCustomerRunCount !== 0 || g.paidConversionCount !== 0) return reject("REJECTED_PIPELINE_DISHONEST", "production counts");
  if (!Array.isArray(g.channels) || g.channels.length === 0) return reject("REJECTED_PIPELINE_DISHONEST", "channels missing");
  const channels = g.channels as unknown[];
  if (g.channelCount !== channels.length || g.channelsReachingVerifiedProofPack !== channels.length) {
    return reject("REJECTED_PIPELINE_DISHONEST", "channel counts");
  }
  const seen = new Set<string>();
  for (const c of channels) {
    if (!isRecord(c)) return reject("REJECTED_PIPELINE_DISHONEST", "channel not an object");
    if (!includesString(ACQUISITION_CHANNELS, c.acquisitionChannel)) return reject("REJECTED_PIPELINE_DISHONEST", "channel id");
    if (seen.has(c.acquisitionChannel as string)) return reject("REJECTED_PIPELINE_DISHONEST", "duplicate channel");
    seen.add(c.acquisitionChannel as string);
    if (!isNonEmptyString(c.workloadId)) return reject("REJECTED_PIPELINE_DISHONEST", "channel workload");
    if (c.reachedStage !== "VERIFIED_PROOF_PACK" || c.haltedBeforeStage !== "ACCEPTANCE_GATE") {
      return reject("REJECTED_PIPELINE_DISHONEST", "channel halt position");
    }
    if (c.acceptanceVerdict !== "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("REJECTED_PIPELINE_DISHONEST", "channel verdict");
    if (c.paidConversionAuthorized !== false) return reject("REJECTED_PAID_CONVERSION_UNAUTHORIZED", "channel paid conversion");
  }
  return null;
}

function checkBoundaries(value: unknown): GrowthValidation | null {
  if (!isRecord(value)) return reject("REJECTED_MISSING_DATA", "boundaries missing");
  const b = value;
  if (b.substrateStatus !== "CPU_LIVE_SOLE_LIVE" || b.liveExecutionSubstrate !== "CPU_LIVE") {
    return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "boundary substrate");
  }
  if (b.gpuTpuStatus !== "NOT_AVAILABLE" || b.rdmaStatus !== "NOT_AVAILABLE" || b.hbmStatus !== "NOT_AVAILABLE") {
    return reject("REJECTED_FABRICATED_SUBSTRATE", "accelerator status");
  }
  if (b.virtualSiliconStatus !== "SIMULATION_ONLY") return reject("REJECTED_BOUNDARY_DISHONEST", "virtual silicon status");
  if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "override flag");
  if (b.cpuLiveAlwaysGoverns !== true) return reject("REJECTED_CPU_LIVE_NOT_GOVERNING", "governance flag");
  if (b.acquisitionGateStatus !== "LOCKED_0_OF_5") return reject("REJECTED_ACQUISITION_GATE_NOT_LOCKED", "boundary gate");
  if (b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST", "boundary savings");
  if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "claimed savings");
  if (b.realCustomerRunCount !== 0 || b.paidConversionCount !== 0) return reject("REJECTED_BOUNDARY_DISHONEST", "boundary counts");
  if (b.autoMergeAllowed !== false) return reject("REJECTED_AUTO_MERGE_FORBIDDEN", "boundary auto merge");
  if (b.autoBillingAllowed !== false) return reject("REJECTED_AUTO_BILLING_FORBIDDEN", "boundary auto billing");
  if (b.physicalBoardStatus !== "needs real board") return reject("REJECTED_BOUNDARY_DISHONEST", "physical board");
  return null;
}

function validateInner(input: unknown): GrowthValidation {
  if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
  if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model not an object");
  if (input.contract !== M365_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract");
  if (input.section !== M365_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "section");
  if (input.recordLabel !== "EXAMPLE_REFERENCE_WORKLOADS" && input.recordLabel !== "CPU_LIVE_VERIFIED_WORKLOADS") {
    return reject("REJECTED_MALFORMED_DATA", "record label");
  }
  if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "root substrate");
  const scan = scanForbiddenClaims(input, 0);
  if (scan !== null) return reject(scan, "forbidden claim");
  const frontier = checkFrontier(input.recursiveFrontier);
  if (frontier !== null) return frontier;
  const playbooks = checkPlaybooks(input.compoundingPlaybookRegistry);
  if (playbooks !== null) return playbooks;
  const lineage = checkLineage(input.merkleLineageAnchor);
  if (lineage !== null) return lineage;
  const growth = checkGrowth(input.commercialConversionBridge);
  if (growth !== null) return growth;
  const boundaries = checkBoundaries(input.boundaries);
  if (boundaries !== null) return boundaries;
  return { ok: true, viewModel: input as unknown as RecursiveImprovementGrowthViewModel };
}

export function validateRecursiveImprovementGrowthViewModel(input: unknown): GrowthValidation {
  try {
    return validateInner(input);
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface RecursiveImprovementGrowthPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultAuditExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function formatValue(value: number): string {
  return value.toFixed(4);
}

function formatGain(value: number): string {
  return "+" + value.toFixed(4);
}

function shortSeal(seal: string): string {
  return seal.slice(0, 12) + "…" + seal.slice(-6);
}

function mutationLabel(kind: string): string {
  return MUTATION_KIND_LABELS[kind] ?? kind;
}

function humanizeMutation(text: string): string {
  if (text.startsWith("BASELINE_")) return "Baseline strategy";
  return text;
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m365-growth-panel
      data-m365-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Recursive improvement and growth loop"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{GROWTH_EYEBROW}</p>
      <div
        data-m365-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

function Stat(props: { readonly label: string; readonly value: string; readonly name: string }) {
  return (
    <div data-m365-stat={props.name} className="space-y-1">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{props.label}</dt>
      <dd className="text-sm font-medium text-slate-800 dark:text-slate-100">{props.value}</dd>
    </div>
  );
}

export function RecursiveImprovementGrowthPanel(props: RecursiveImprovementGrowthPanelProps) {
  const { viewModel, loading, error, defaultAuditExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [auditExpanded, setAuditExpanded] = useState<boolean>(defaultAuditExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const validation = validateRecursiveImprovementGrowthViewModel(viewModel);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const frontier = vm.recursiveFrontier;
  const registry = vm.compoundingPlaybookRegistry;
  const lineage = vm.merkleLineageAnchor;
  const bridge = vm.commercialConversionBridge;
  const showFooter = showHonestyFooter !== false;
  const referenceLabel = vm.recordLabel === "EXAMPLE_REFERENCE_WORKLOADS" ? EXAMPLE_REFERENCE_LABEL : "CPU_LIVE verified workloads";
  const maxValue = frontier.frontierVerifiedValue;

  return (
    <section
      data-m365-growth-panel
      data-m365-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{GROWTH_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {GROWTH_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{GROWTH_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m365-open-ended-badge
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            {OPEN_ENDED_BADGE}
          </span>
          <span data-m365-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {referenceLabel}
          </span>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-5">
        <article
          data-m365-frontier
          className="space-y-5 rounded-2xl border border-slate-900/80 p-5 sm:p-6 lg:col-span-3 dark:border-slate-200/70"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{FRONTIER_TITLE}</p>
            <span
              data-m365-parity-badge
              className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              {PARITY_BADGE}
            </span>
          </div>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Start · S_0</p>
              <p data-m365-start-value className="text-2xl font-medium tracking-tight text-slate-500 dark:text-slate-400">
                {formatValue(frontier.startVerifiedValue)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Frontier · S_5</p>
              <p data-m365-frontier-value className="text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
                {formatValue(frontier.frontierVerifiedValue)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified gain</p>
              <p data-m365-cumulative-gain className="text-2xl font-medium tracking-tight text-emerald-700 dark:text-emerald-300">
                {formatGain(frontier.cumulativeGainVsS0)}
              </p>
            </div>
          </div>
          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {frontier.acquiredWorkloadId} · {ACQUISITION_CHANNEL_LABELS[frontier.acquisitionChannel]} · {frontier.dominantBottleneck}
          </p>
          <ol data-m365-progression className="space-y-2">
            {frontier.progression.map((step) => {
              const width = Math.max(4, Math.min(100, (step.verifiedValue / maxValue) * 100));
              return (
                <li
                  key={step.stateId}
                  data-m365-step={step.stateId}
                  className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-100">{step.stateId}</span>
                  <span className="space-y-1">
                    <span className="block text-xs text-slate-600 dark:text-slate-300">
                      {mutationLabel(step.mutationKind)} · {humanizeMutation(step.mutationApplied)}
                    </span>
                    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <span className="block h-full rounded-full bg-slate-900 dark:bg-slate-100" style={{ width: width.toFixed(2) + "%" }} />
                    </span>
                  </span>
                  <span className="text-right">
                    <span data-m365-step-value className="block text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">
                      {formatValue(step.verifiedValue)}
                    </span>
                    <span className="block text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {step.parentStateId === null ? "Baseline" : formatGain(step.gainVsParent)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
          <p data-m365-residual-zero className="text-xs text-slate-600 dark:text-slate-300">
            {RESIDUAL_ZERO_LABEL} on every promoted state · every promoted state reproduced the reference output exactly
          </p>
        </article>

        <div className="space-y-4 lg:col-span-2">
          <article data-m365-rollbacks className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{ROLLBACK_TITLE}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{frontier.proposalCount} proposals evaluated</p>
            </div>
            <dl className="grid grid-cols-3 gap-3">
              <Stat name="promotions" label="Promoted" value={String(frontier.promotionCount)} />
              <Stat name="rollback-regression" label="Regression" value={String(frontier.rollbackRegressionCount)} />
              <Stat name="rollback-unverified" label="Unverified" value={String(frontier.rollbackUnverifiedCount)} />
            </dl>
            <ul className="space-y-2">
              {frontier.rollbacks.map((r) => (
                <li key={r.proposalId} data-m365-rollback={r.decision} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/50">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">{ROLLBACK_LABELS[r.decision]}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {r.proposalId} · {humanizeMutation(r.mutationApplied)} · incumbent {r.incumbentStateId} unchanged
                  </p>
                </li>
              ))}
            </ul>
          </article>

          <article data-m365-neighborhoods className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
              {frontier.unexploredMutationNeighborhoodCount} unexplored mutation neighborhoods remain
            </p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              The frontier is the best verified state found so far, not a ceiling. These neighborhoods are still open for the next recursive step.
            </p>
            <ul className="flex flex-wrap gap-2">
              {frontier.unexploredMutationNeighborhoods.map((n) => (
                <li
                  key={n.neighborhoodId}
                  data-m365-neighborhood={n.neighborhoodId}
                  title={n.description}
                  className="rounded-full border border-slate-200 px-3 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {mutationLabel(n.mutationKind)}
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <article data-m365-playbooks className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{PLAYBOOK_TITLE}</p>
          <dl className="grid grid-cols-3 gap-3">
            <Stat name="playbooks" label="Verified playbooks" value={String(registry.registeredPlaybookCount)} />
            <Stat name="reuses" label="Compounded reuses" value={String(registry.totalCompoundedReuses)} />
            <Stat name="lookup" label="Fifth lookup" value="Match found, O(1)" />
          </dl>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {registry.playbooks.map((p) => (
              <li key={p.playbookId} data-m365-playbook={p.constraintFamily} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span className="text-xs text-slate-700 dark:text-slate-200">
                  {p.constraintFamily.replace(/_/g, " ")} · {ACQUISITION_CHANNEL_LABELS[p.acquisitionChannel]}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {p.dominantBottleneck} · reused {p.reuseCount}×
                </span>
              </li>
            ))}
          </ul>
          <p data-m365-reverify className="text-xs text-slate-600 dark:text-slate-300">{REVERIFY_LABEL}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            An unknown constraint family cold-starts instead of reusing a prior. Registry root{" "}
            <span className="font-mono">{shortSeal(registry.registryRootSha256)}</span>
          </p>
        </article>

        <article data-m365-lineage className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{LINEAGE_TITLE}</p>
          <dl className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Live M360 Merkle root ({lineage.linkCount} links)</dt>
              <dd data-m365-live-root className="font-mono text-xs text-slate-800 dark:text-slate-100">{shortSeal(lineage.liveMerkleRootSha256)}</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Published M362 lineage snapshot root</dt>
              <dd data-m365-published-root className="font-mono text-xs text-slate-800 dark:text-slate-100">{shortSeal(lineage.publishedMerkleRootSha256)}</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Parent fabric root (M340)</dt>
              <dd data-m365-parent-root className="font-mono text-xs text-slate-800 dark:text-slate-100">{shortSeal(lineage.parentFabricMerkleRootSha256)}</dd>
            </div>
          </dl>
          <p data-m365-lineage-note={lineage.liveMatchesPublished ? "match" : "drift"} className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {lineage.liveMatchesPublished ? LINEAGE_MATCH_NOTE : LINEAGE_DRIFT_NOTE}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lineage.inclusionProofsVerified} of {lineage.linkCount} inclusion proofs verified · {lineage.liveImportedCount} links live-imported on main
          </p>
        </article>
      </div>

      <article data-m365-pipeline className="space-y-5 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{PIPELINE_TITLE}</p>
          <span
            data-m365-gate-pill
            className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            Acquisition gate LOCKED (0 of 5)
          </span>
        </div>
        <ol data-m365-stage-rail className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {bridge.pipelineStages.map((s, i) => {
            const tone =
              s.status === "REACHED"
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : s.status === "HALTED_FAIL_CLOSED"
                  ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                  : "border-dashed border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-500";
            return (
              <li key={s.stage} data-m365-stage={s.stage} data-m365-stage-status={s.status} className={"rounded-xl border px-3 py-3 " + tone}>
                <span className="block text-[11px] opacity-70">{i + 1}</span>
                <span className="block text-xs font-medium">{PIPELINE_STAGE_LABELS[s.stage]}</span>
                <span className="mt-1 block text-[11px]">{STAGE_STATUS_LABELS[s.status]}</span>
              </li>
            );
          })}
        </ol>
        <p data-m365-halt-note className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{PIPELINE_HALT_NOTE}</p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {bridge.channels.map((c) => (
            <li key={c.acquisitionChannel} data-m365-channel={c.acquisitionChannel} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/50">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100">{ACQUISITION_CHANNEL_LABELS[c.acquisitionChannel]}</p>
              <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.workloadId}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified proof reached · halted at acceptance</p>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat name="savings" label="Customer savings" value="UNMEASURED_UNTIL_CUSTOMER_RUN" />
          <Stat name="paid" label="Paid conversion" value="Not authorized" />
          <Stat name="merge" label="Auto-merge" value="Not allowed" />
          <Stat name="billing" label="Auto-billing" value="Not allowed" />
        </dl>
      </article>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m365-audit-toggle
          aria-expanded={auditExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setAuditExpanded(!auditExpanded)}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{AUDIT_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-slate-400">{auditExpanded ? "−" : "+"}</span>
        </button>
        {auditExpanded ? (
          <div id={drawerId} data-m365-audit-drawer className="border-t border-slate-200 px-5 py-3 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {[
                ["Frontier trace SHA-256", frontier.traceSha256],
                ["M358 published manifest SHA-256", frontier.publishedManifestSha256],
                ["Reference output SHA-256", frontier.referenceOutputDigestSha256],
                ["Frontier strategy", frontier.progression[frontier.progression.length - 1].strategyId],
                ["Rollback proposals", frontier.rollbacks.map((r) => r.proposalId + " " + r.decision).join(" · ")],
                ["Playbook registry root SHA-256", registry.registryRootSha256],
                ["M359 published manifest SHA-256", registry.publishedManifestSha256],
                ["Live M360 Merkle root SHA-256", lineage.liveMerkleRootSha256],
                ["Live M360 chain tip SHA-256", lineage.liveChainTipSha256],
                ["Published M362 lineage root SHA-256", lineage.publishedMerkleRootSha256],
                ["Published M362 chain tip SHA-256", lineage.publishedChainTipSha256],
                ["M340 parent fabric root SHA-256", lineage.parentFabricMerkleRootSha256],
                ["M361 published manifest SHA-256", bridge.publishedManifestSha256],
                ["Acceptance verdict", bridge.acceptanceVerdict],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Acquisition gate", "LOCKED (0 of 5)"],
                ["Live execution substrate", vm.boundaries.liveExecutionSubstrate],
                ["GPU/TPU", "GPU/TPU " + vm.boundaries.gpuTpuStatus],
                ["Virtual Silicon", "Virtual Silicon " + vm.boundaries.virtualSiliconStatus + " (evidence only, cannot override CPU gate)"],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m365-audit-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m365-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {GROWTH_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default RecursiveImprovementGrowthPanel;
