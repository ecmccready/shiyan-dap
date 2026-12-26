"use client";

/**
 * M364 - Strategy Selection & Counterfactual Evidence Panel.
 * PR 17 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the strategyAndCounterfactual section of the
 * agent-workload loop Studio API for one workload profile at a time:
 *   - the governing CPU_LIVE verified-Value winner (exact SHA-256 parity, M328 residual zero,
 *     worker count, pool mode, tile, and barrier cadence),
 *   - the Virtual Silicon counterfactual evidence (SIMULATION_ONLY, evidence only, cannot
 *     override CPU_LIVE) with the top-ranked candidate at the CELL, CLUSTER, and GLOBAL scales,
 *   - transfer memory status (target CPU_LIVE re-verification always required) and the
 *     falsification / regret audit (Kendall tau, top-1 selection regret, sim-to-real drift).
 *
 * Browser safety: imports only React. Callers map landed M353/M354/M355/M356/M357 records and
 * the M362 Studio API payload into a plain, self-contained view model outside the client bundle.
 *
 * Fail-closed: validateStrategySelectionViewModel rejects missing, malformed, non-CPU_LIVE,
 * override, unverified, non-conserving, out-of-range, fabricated-substrate, or achieved-savings
 * data. On failure, and in the loading or error state, the panel renders only a calm unavailable
 * card with no figures.
 */

import { useId, useState } from "react";

export const M364_MILESTONE = "M364" as const;
export const M364_CONTRACT = "aethel.agent-workload-loop.m364-strategy-selection-panel/1" as const;
export const M364_PR_POSITION = "PR 17 of 20 (M348-M367)" as const;
export const M364_SECTION = "strategyAndCounterfactual" as const;

export const STRATEGY_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const STRATEGY_EYEBROW = "Agent-Acquired Workload Loop · Strategy Selection & Counterfactual Evidence" as const;
export const STRATEGY_HEADLINE = "The strategy CPU_LIVE verified, with the simulation beside it." as const;
export const STRATEGY_SUBLINE =
  "For each workload profile, see the governing CPU_LIVE winner, the Virtual Silicon counterfactual ranking kept as evidence only, and whether simulation and live results agreed." as const;
export const EXAMPLE_REFERENCE_LABEL = "Example reference workloads" as const;
export const CPU_WINNER_BADGE = "Governing CPU_LIVE verified winner" as const;
export const PARITY_BADGE = "Exact SHA-256 parity" as const;
export const RESIDUAL_ZERO_LABEL = "M328 conservation residual zero" as const;
export const COUNTERFACTUAL_BADGE = "SIMULATION_ONLY · Evidence Only · Cannot Override CPU_LIVE" as const;
export const TRANSFER_REVERIFY_LABEL = "Target CPU_LIVE re-verification required" as const;
export const CPU_GOVERNS_LABEL = "CPU_LIVE always governs" as const;
export const DISAGREEMENT_NOTE =
  "Virtual Silicon and CPU_LIVE disagree on this profile. The final selection is the CPU_LIVE verified winner; the simulated ranking stays evidence only." as const;
export const DRIFT_NOTE =
  "Virtual Silicon and CPU_LIVE agree on the top strategy but rank the remaining candidates differently. CPU_LIVE governs the final selection." as const;
export const AGREEMENT_NOTE =
  "Virtual Silicon and CPU_LIVE agree on the ranking for this profile. CPU_LIVE still governs the final selection." as const;
export const AUDIT_DRAWER_LABEL = "Inspect strategy audit details" as const;
export const UNAVAILABLE_TITLE = "Strategy selection view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The strategy selection record could not be confirmed, so no winner, counterfactual, or audit figures are shown. Refresh the studio view, or return once a verified selection record is available." as const;
export const LOADING_TITLE = "Loading strategy selection" as const;
export const LOADING_BODY =
  "The strategy selection record is being retrieved. Figures appear only after it is confirmed." as const;

export const SCALE_TIERS = ["CELL", "CLUSTER", "GLOBAL"] as const;
export type ScaleTier = (typeof SCALE_TIERS)[number];

export const POOL_MODES = ["warm_pool", "cold_spawn"] as const;
export type PoolMode = (typeof POOL_MODES)[number];

export const POOL_MODE_LABELS: Readonly<Record<PoolMode, string>> = Object.freeze({
  warm_pool: "Warm pool",
  cold_spawn: "Cold spawn",
});

export const BARRIER_CADENCES = ["per_stage", "coalesced_2x", "coalesced_4x", "barrier_free_tree"] as const;
export type BarrierCadence = (typeof BARRIER_CADENCES)[number];

export const BARRIER_LABELS: Readonly<Record<BarrierCadence, string>> = Object.freeze({
  per_stage: "Barrier every stage",
  coalesced_2x: "Coalesced barrier, two stages",
  coalesced_4x: "Coalesced barrier, four stages",
  barrier_free_tree: "Tree reduction, no stage barrier",
});

export const ACQUISITION_CHANNELS = ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"] as const;
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];

export const ACQUISITION_CHANNEL_LABELS: Readonly<Record<AcquisitionChannel, string>> = Object.freeze({
  agent_api: "Agent API",
  agent_marketplace: "Marketplace",
  partner_agent: "Partner Agent",
  workspace_a_intake: "Workspace A",
});

export const TRANSFER_VERDICTS = [
  "POSITIVE_TRANSFER_VERIFIED",
  "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE",
  "NO_COMPATIBLE_PRIOR_COLD_START",
  "PRIOR_STORED_NO_LATER_TRANSFER",
] as const;
export type TransferVerdict = (typeof TRANSFER_VERDICTS)[number];

export const TRANSFER_VERDICT_LABELS: Readonly<Record<TransferVerdict, string>> = Object.freeze({
  POSITIVE_TRANSFER_VERIFIED: "Warm start verified on the target",
  NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE: "Warm start rejected, fell back to baseline",
  NO_COMPATIBLE_PRIOR_COLD_START: "No compatible prior, cold start",
  PRIOR_STORED_NO_LATER_TRANSFER: "Prior stored, no later transfer recorded",
});

export const DRIFT_VERDICTS = [
  "CONCORDANT_TOP1_CPU_LIVE_GOVERNS",
  "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS",
  "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS",
] as const;
export type DriftVerdict = (typeof DRIFT_VERDICTS)[number];

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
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

export interface CpuLiveWinnerView {
  readonly substrate: "CPU_LIVE";
  readonly selectedBy: "CPU_LIVE_VERIFIED_VALUE_ONLY";
  readonly strategyId: string;
  readonly verifiedValue: number;
  readonly verified: true;
  readonly parityVerified: true;
  readonly referenceOutputDigestSha256: string;
  readonly outputDigestSha256: string;
  readonly conservationResidual: number;
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly verifiedRunCount: number;
  readonly candidateRunCount: number;
  readonly selectionDigestSha256: string;
}

export interface ScaleCounterfactualView {
  readonly scaleTier: ScaleTier;
  readonly strategyId: string;
  readonly simulatedSystemValue: number;
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly executionMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly finalWinnerAuthorized: false;
}

export interface CounterfactualEvidenceView {
  readonly executionMode: "SIMULATION_ONLY";
  readonly badge: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly finalWinnerAuthorized: false;
  readonly cpuLiveReverificationRequired: true;
  readonly conservationResidual: number;
  readonly rankingSha256: string;
  readonly scaleTops: readonly ScaleCounterfactualView[];
}

export interface TransferMemoryView {
  readonly priorProfileId: string;
  readonly priorStrategyId: string;
  readonly priorSha256: string;
  readonly requiresTargetCpuLiveReverification: true;
  readonly transferVerdict: TransferVerdict;
  readonly promoted: boolean;
  readonly targetWorkloadId: string | null;
  readonly targetAcquisitionChannel: AcquisitionChannel | null;
  readonly evaluationsSavedVsColdStart: number;
  readonly decisionSha256: string | null;
}

export interface FalsificationAuditView {
  readonly cpuLiveAlwaysGoverns: true;
  readonly simulationCanOverrideCpuLive: false;
  readonly simulationTop1StrategyId: string;
  readonly cpuLiveVerifiedWinnerStrategyId: string;
  readonly finalSelectedStrategyId: string;
  readonly kendallTau: number;
  readonly top1SelectionRegret: number;
  readonly relativeRegretPct: number;
  readonly simToRealTop1Inversion: boolean;
  readonly simToRealRankDrift: boolean;
  readonly driftVerdict: DriftVerdict;
}

export interface StrategyProfileView {
  readonly profileId: string;
  readonly workloadId: string;
  readonly acquisitionChannel: AcquisitionChannel;
  readonly synthesizedCandidateCount: number;
  readonly prunedRecordCount: number;
  readonly cpuLiveWinner: CpuLiveWinnerView;
  readonly counterfactual: CounterfactualEvidenceView;
  readonly transfer: TransferMemoryView;
  readonly falsification: FalsificationAuditView;
}

export interface StrategyBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface StrategySelectionViewModel {
  readonly contract: typeof M364_CONTRACT;
  readonly section: typeof M364_SECTION;
  readonly recordLabel: "EXAMPLE_REFERENCE_WORKLOADS" | "CPU_LIVE_VERIFIED_WORKLOADS";
  readonly substrate: "CPU_LIVE";
  readonly cpuLiveAlwaysGoverns: true;
  readonly simulationCanOverrideCpuLive: false;
  readonly profiles: readonly StrategyProfileView[];
  readonly boundaries: StrategyBoundariesView;
}

export type StrategySelectionRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_CPU_LIVE_NOT_GOVERNING"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_EMPTY_PROFILES"
  | "REJECTED_MALFORMED_PROFILE"
  | "REJECTED_DUPLICATE_PROFILE"
  | "REJECTED_UNKNOWN_CHANNEL"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_UNVERIFIED_WINNER"
  | "REJECTED_PARITY_MISMATCH"
  | "REJECTED_MISSING_SEAL"
  | "REJECTED_NON_ZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_INVALID_STRATEGY_SETTINGS"
  | "REJECTED_MALFORMED_COUNTERFACTUAL"
  | "REJECTED_TRANSFER_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_MALFORMED_TRANSFER"
  | "REJECTED_KENDALL_TAU_OUT_OF_RANGE"
  | "REJECTED_INVALID_REGRET"
  | "REJECTED_FINAL_SELECTION_NOT_CPU_LIVE"
  | "REJECTED_DRIFT_FLAGS_INCONSISTENT"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type StrategySelectionValidation =
  | { readonly ok: true; readonly viewModel: StrategySelectionViewModel }
  | { readonly ok: false; readonly code: StrategySelectionRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInteger(value: unknown): boolean {
  return isFiniteNumber(value) && Number.isInteger(value) && value > 0;
}

function includesString(list: readonly string[], value: unknown): boolean {
  return typeof value === "string" && list.includes(value);
}

function reject(code: StrategySelectionRejectionCode, detail: string): StrategySelectionValidation {
  return { ok: false, code, detail };
}

/** Strategy identity without its milestone namespace prefix (m353:, m355:, m357:). */
export function strategyIdentity(strategyId: string): string {
  const colon = strategyId.indexOf(":");
  return colon >= 0 ? strategyId.slice(colon + 1) : strategyId;
}

/**
 * Recursive scan for fabricated substrate claims, override flags, non-finite numbers,
 * disallowed negative numbers, and achieved-savings claims. Kendall tau is the only
 * field allowed to be negative, and only inside [-1, 1].
 */
function scanForbiddenClaims(value: unknown, depth: number): StrategySelectionRejectionCode | null {
  if (depth > 14) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "REJECTED_NON_FINITE_NUMBER";
    if (value < 0) return "REJECTED_NEGATIVE_NUMBER";
    return null;
  }
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (/\b(GPU|TPU|HBM|RDMA)[ _-]?(LIVE|AVAILABLE|MEASURED)\b/.test(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (upper === "SAVINGS_ACHIEVED" || upper === "ACHIEVED_SAVINGS" || upper === "CUSTOMER_SAVINGS_ACHIEVED") {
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
      if ((key === "canOverrideCpuGate" || key === "simulationCanOverrideCpuLive" || key === "simulationRankCanOverride") && child !== false) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "finalWinnerAuthorized" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "evidenceOnly" || key === "virtualSiliconEvidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "cpuLiveAlwaysGoverns" && child !== true) return "REJECTED_CPU_LIVE_NOT_GOVERNING";
      if (key === "requiresTargetCpuLiveReverification" && child !== true) return "REJECTED_TRANSFER_REVERIFICATION_NOT_REQUIRED";
      if ((key === "claimedAchievedSavings" || key === "claimedCustomerSavings" || key === "achievedSavings") && child !== false) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      if (/^(gpu|tpu|hbm|rdma)/i.test(key) && typeof child === "string" && child.trim().toUpperCase() !== "NOT_AVAILABLE") {
        return "REJECTED_FABRICATED_SUBSTRATE";
      }
      if (key === "substrate" && child !== "CPU_LIVE") return "REJECTED_NON_CPU_LIVE_SUBSTRATE";
      if (key === "kendallTau") {
        if (!isFiniteNumber(child)) return "REJECTED_NON_FINITE_NUMBER";
        if (child < -1 || child > 1) return "REJECTED_KENDALL_TAU_OUT_OF_RANGE";
        continue;
      }
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

type PartCheck = { readonly ok: true } | { readonly ok: false; readonly code: StrategySelectionRejectionCode; readonly detail: string };

function bad(code: StrategySelectionRejectionCode, detail: string): PartCheck {
  return { ok: false, code, detail };
}

const OK: PartCheck = { ok: true };

function checkSettings(rec: Record<string, unknown>, where: string): PartCheck {
  if (!isPositiveInteger(rec.workerCount)) return bad("REJECTED_INVALID_STRATEGY_SETTINGS", where + " worker count");
  if (!includesString(POOL_MODES, rec.poolMode)) return bad("REJECTED_INVALID_STRATEGY_SETTINGS", where + " pool mode");
  if (!isPositiveInteger(rec.chunkTileElements)) return bad("REJECTED_INVALID_STRATEGY_SETTINGS", where + " tile");
  if (!includesString(BARRIER_CADENCES, rec.barrierCadence)) return bad("REJECTED_INVALID_STRATEGY_SETTINGS", where + " barrier cadence");
  return OK;
}

function checkWinner(value: unknown): PartCheck {
  if (!isRecord(value)) return bad("REJECTED_MALFORMED_PROFILE", "CPU_LIVE winner missing");
  if (value.substrate !== "CPU_LIVE") return bad("REJECTED_NON_CPU_LIVE_SUBSTRATE", "winner substrate");
  if (value.selectedBy !== "CPU_LIVE_VERIFIED_VALUE_ONLY") return bad("REJECTED_UNVERIFIED_WINNER", "winner not selected by verified Value");
  if (value.verified !== true) return bad("REJECTED_UNVERIFIED_WINNER", "winner not verified");
  if (!isNonEmptyString(value.strategyId)) return bad("REJECTED_MALFORMED_PROFILE", "winner strategy id");
  if (!isFiniteNumber(value.verifiedValue) || value.verifiedValue <= 0) return bad("REJECTED_UNVERIFIED_WINNER", "winner verified Value");
  if (value.parityVerified !== true) return bad("REJECTED_PARITY_MISMATCH", "winner parity not verified");
  if (typeof value.referenceOutputDigestSha256 !== "string" || !HEX64.test(value.referenceOutputDigestSha256)) {
    return bad("REJECTED_MISSING_SEAL", "winner reference digest");
  }
  if (typeof value.outputDigestSha256 !== "string" || !HEX64.test(value.outputDigestSha256)) {
    return bad("REJECTED_MISSING_SEAL", "winner output digest");
  }
  if (value.referenceOutputDigestSha256 !== value.outputDigestSha256) return bad("REJECTED_PARITY_MISMATCH", "winner digest mismatch");
  if (typeof value.selectionDigestSha256 !== "string" || !HEX64.test(value.selectionDigestSha256)) {
    return bad("REJECTED_MISSING_SEAL", "selection digest");
  }
  if (!isFiniteNumber(value.conservationResidual)) return bad("REJECTED_NON_FINITE_NUMBER", "winner residual");
  if (value.conservationResidual !== 0) return bad("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", "winner residual");
  if (!isPositiveInteger(value.verifiedRunCount) || !isPositiveInteger(value.candidateRunCount)) {
    return bad("REJECTED_UNVERIFIED_WINNER", "winner run counts");
  }
  if (Number(value.verifiedRunCount) > Number(value.candidateRunCount)) return bad("REJECTED_UNVERIFIED_WINNER", "verified runs exceed candidates");
  return checkSettings(value, "winner");
}

function checkCounterfactual(value: unknown): PartCheck {
  if (!isRecord(value)) return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "counterfactual missing");
  if (value.executionMode !== "SIMULATION_ONLY" || value.badge !== "SIMULATION_ONLY") {
    return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "counterfactual not labeled SIMULATION_ONLY");
  }
  if (value.evidenceOnly !== true || value.canOverrideCpuGate !== false || value.finalWinnerAuthorized !== false) {
    return bad("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "counterfactual containment");
  }
  if (value.cpuLiveReverificationRequired !== true) return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "counterfactual re-verification");
  if (!isFiniteNumber(value.conservationResidual)) return bad("REJECTED_NON_FINITE_NUMBER", "counterfactual residual");
  if (value.conservationResidual !== 0) return bad("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", "counterfactual residual");
  if (typeof value.rankingSha256 !== "string" || !HEX64.test(value.rankingSha256)) return bad("REJECTED_MISSING_SEAL", "ranking seal");
  if (!Array.isArray(value.scaleTops) || value.scaleTops.length !== SCALE_TIERS.length) {
    return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale tops");
  }
  for (let i = 0; i < SCALE_TIERS.length; i += 1) {
    const top: unknown = value.scaleTops[i];
    if (!isRecord(top)) return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale top not an object");
    if (top.scaleTier !== SCALE_TIERS[i]) return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale tier order");
    if (!isNonEmptyString(top.strategyId)) return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale top strategy id");
    if (!isFiniteNumber(top.simulatedSystemValue) || top.simulatedSystemValue <= 0) {
      return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale top simulated value");
    }
    if (top.executionMode !== "SIMULATION_ONLY") return bad("REJECTED_MALFORMED_COUNTERFACTUAL", "scale top not SIMULATION_ONLY");
    if (top.evidenceOnly !== true || top.canOverrideCpuGate !== false || top.finalWinnerAuthorized !== false) {
      return bad("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "scale top containment");
    }
    const settings = checkSettings(top, "scale top");
    if (!settings.ok) return settings;
  }
  return OK;
}

function checkTransfer(value: unknown, profileId: string): PartCheck {
  if (!isRecord(value)) return bad("REJECTED_MALFORMED_TRANSFER", "transfer missing");
  if (value.requiresTargetCpuLiveReverification !== true) {
    return bad("REJECTED_TRANSFER_REVERIFICATION_NOT_REQUIRED", "transfer re-verification");
  }
  if (value.priorProfileId !== profileId) return bad("REJECTED_MALFORMED_TRANSFER", "prior profile mismatch");
  if (!isNonEmptyString(value.priorStrategyId)) return bad("REJECTED_MALFORMED_TRANSFER", "prior strategy id");
  if (typeof value.priorSha256 !== "string" || !HEX64.test(value.priorSha256)) return bad("REJECTED_MISSING_SEAL", "prior seal");
  if (!includesString(TRANSFER_VERDICTS, value.transferVerdict)) return bad("REJECTED_MALFORMED_TRANSFER", "transfer verdict");
  if (typeof value.promoted !== "boolean") return bad("REJECTED_MALFORMED_TRANSFER", "transfer promoted flag");
  if (value.promoted === true && value.transferVerdict !== "POSITIVE_TRANSFER_VERIFIED") {
    return bad("REJECTED_MALFORMED_TRANSFER", "promotion without verified positive transfer");
  }
  if (!isFiniteNumber(value.evaluationsSavedVsColdStart) || !Number.isInteger(value.evaluationsSavedVsColdStart) || value.evaluationsSavedVsColdStart < 0) {
    return bad("REJECTED_MALFORMED_TRANSFER", "evaluations saved");
  }
  if (value.transferVerdict === "PRIOR_STORED_NO_LATER_TRANSFER") {
    if (value.targetWorkloadId !== null || value.targetAcquisitionChannel !== null || value.decisionSha256 !== null) {
      return bad("REJECTED_MALFORMED_TRANSFER", "stored prior carries a transfer target");
    }
    if (value.promoted !== false) return bad("REJECTED_MALFORMED_TRANSFER", "stored prior promoted");
  } else {
    if (!isNonEmptyString(value.targetWorkloadId)) return bad("REJECTED_MALFORMED_TRANSFER", "transfer target");
    if (!includesString(ACQUISITION_CHANNELS, value.targetAcquisitionChannel)) return bad("REJECTED_UNKNOWN_CHANNEL", "transfer target channel");
    if (typeof value.decisionSha256 !== "string" || !HEX64.test(value.decisionSha256)) return bad("REJECTED_MISSING_SEAL", "transfer decision seal");
  }
  return OK;
}

function checkFalsification(value: unknown, winnerStrategyId: string): PartCheck {
  if (!isRecord(value)) return bad("REJECTED_MALFORMED_PROFILE", "falsification audit missing");
  if (value.cpuLiveAlwaysGoverns !== true) return bad("REJECTED_CPU_LIVE_NOT_GOVERNING", "audit governance");
  if (value.simulationCanOverrideCpuLive !== false) return bad("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "audit override");
  if (!isNonEmptyString(value.simulationTop1StrategyId) || !isNonEmptyString(value.cpuLiveVerifiedWinnerStrategyId) || !isNonEmptyString(value.finalSelectedStrategyId)) {
    return bad("REJECTED_MALFORMED_PROFILE", "audit strategy ids");
  }
  if (!isFiniteNumber(value.kendallTau)) return bad("REJECTED_NON_FINITE_NUMBER", "kendall tau");
  if (value.kendallTau < -1 || value.kendallTau > 1) return bad("REJECTED_KENDALL_TAU_OUT_OF_RANGE", "kendall tau");
  if (!isFiniteNumber(value.top1SelectionRegret) || value.top1SelectionRegret < 0) return bad("REJECTED_INVALID_REGRET", "top-1 regret");
  if (!isFiniteNumber(value.relativeRegretPct) || value.relativeRegretPct < 0) return bad("REJECTED_INVALID_REGRET", "relative regret");
  if (typeof value.simToRealTop1Inversion !== "boolean" || typeof value.simToRealRankDrift !== "boolean") {
    return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "drift flags");
  }
  if (!includesString(DRIFT_VERDICTS, value.driftVerdict)) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "drift verdict");
  const cpuWinner = strategyIdentity(value.cpuLiveVerifiedWinnerStrategyId);
  if (cpuWinner !== strategyIdentity(winnerStrategyId)) return bad("REJECTED_FINAL_SELECTION_NOT_CPU_LIVE", "audit winner differs from CPU_LIVE winner");
  if (strategyIdentity(value.finalSelectedStrategyId) !== cpuWinner) {
    return bad("REJECTED_FINAL_SELECTION_NOT_CPU_LIVE", "final selection is not the CPU_LIVE winner");
  }
  const inverted = strategyIdentity(value.simulationTop1StrategyId) !== cpuWinner;
  if (value.simToRealTop1Inversion !== inverted) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "inversion flag");
  if (inverted && value.top1SelectionRegret <= 0) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "inversion without regret");
  if (!inverted && value.top1SelectionRegret !== 0) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "regret without inversion");
  if (inverted && value.simToRealRankDrift !== true) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "inversion without drift");
  const expectedVerdict: DriftVerdict = inverted
    ? "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS"
    : value.simToRealRankDrift
      ? "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS"
      : "CONCORDANT_TOP1_CPU_LIVE_GOVERNS";
  if (value.driftVerdict !== expectedVerdict) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "drift verdict mismatch");
  if (!inverted && !value.simToRealRankDrift && value.kendallTau !== 1) return bad("REJECTED_DRIFT_FLAGS_INCONSISTENT", "concordant ranking without tau one");
  return OK;
}

function validateInner(input: unknown): StrategySelectionValidation {
  if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
  if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model not an object");
  const forbidden = scanForbiddenClaims(input, 0);
  if (forbidden !== null) return reject(forbidden, "forbidden claim");
  if (input.contract !== M364_CONTRACT || input.section !== M364_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract or section");
  if (input.recordLabel !== "EXAMPLE_REFERENCE_WORKLOADS" && input.recordLabel !== "CPU_LIVE_VERIFIED_WORKLOADS") {
    return reject("REJECTED_MALFORMED_DATA", "record label");
  }
  if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "view model substrate");
  if (input.cpuLiveAlwaysGoverns !== true) return reject("REJECTED_CPU_LIVE_NOT_GOVERNING", "cpuLiveAlwaysGoverns");
  if (input.simulationCanOverrideCpuLive !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "simulationCanOverrideCpuLive");
  if (!isRecord(input.boundaries)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
  const b = input.boundaries;
  if (b.liveExecutionSubstrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "boundary substrate");
  if (b.gpuTpuStatus !== "NOT_AVAILABLE" || b.hbmStatus !== "NOT_AVAILABLE" || b.rdmaStatus !== "NOT_AVAILABLE") {
    return reject("REJECTED_FABRICATED_SUBSTRATE", "accelerator status");
  }
  if (b.virtualSiliconStatus !== "SIMULATION_ONLY" || b.virtualSiliconEvidenceOnly !== true || b.canOverrideCpuGate !== false) {
    return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "boundary Virtual Silicon containment");
  }
  if (b.acquisitionGateStatus !== "LOCKED_0_OF_5" || b.physicalBoardStatus !== "needs real board") {
    return reject("REJECTED_BOUNDARY_DISHONEST", "acquisition gate or physical board");
  }
  if (b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "customer savings status");
  if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "claimed achieved savings");
  if (!Array.isArray(input.profiles)) return reject("REJECTED_EMPTY_PROFILES", "profiles missing");
  if (input.profiles.length === 0) return reject("REJECTED_EMPTY_PROFILES", "profiles empty");

  const seen = new Set<string>();
  for (const profile of input.profiles) {
    if (!isRecord(profile)) return reject("REJECTED_MALFORMED_PROFILE", "profile not an object");
    if (!isNonEmptyString(profile.profileId) || !isNonEmptyString(profile.workloadId)) {
      return reject("REJECTED_MALFORMED_PROFILE", "profile identity");
    }
    if (seen.has(profile.profileId)) return reject("REJECTED_DUPLICATE_PROFILE", "duplicate profile");
    seen.add(profile.profileId);
    if (!includesString(ACQUISITION_CHANNELS, profile.acquisitionChannel)) return reject("REJECTED_UNKNOWN_CHANNEL", "profile channel");
    if (!isPositiveInteger(profile.synthesizedCandidateCount)) return reject("REJECTED_MALFORMED_PROFILE", "candidate count");
    if (!isFiniteNumber(profile.prunedRecordCount) || !Number.isInteger(profile.prunedRecordCount) || profile.prunedRecordCount < 0) {
      return reject("REJECTED_MALFORMED_PROFILE", "pruned count");
    }
    const winner = checkWinner(profile.cpuLiveWinner);
    if (!winner.ok) return reject(winner.code, winner.detail);
    const counterfactual = checkCounterfactual(profile.counterfactual);
    if (!counterfactual.ok) return reject(counterfactual.code, counterfactual.detail);
    const transfer = checkTransfer(profile.transfer, profile.profileId);
    if (!transfer.ok) return reject(transfer.code, transfer.detail);
    const winnerId = isRecord(profile.cpuLiveWinner) && typeof profile.cpuLiveWinner.strategyId === "string" ? profile.cpuLiveWinner.strategyId : "";
    const falsification = checkFalsification(profile.falsification, winnerId);
    if (!falsification.ok) return reject(falsification.code, falsification.detail);
  }
  return { ok: true, viewModel: input as unknown as StrategySelectionViewModel };
}

export function validateStrategySelectionViewModel(input: unknown): StrategySelectionValidation {
  try {
    return validateInner(input);
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface StrategySelectionPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultProfileId?: string;
  readonly defaultAuditExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

const PROFILE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  compute_heavy_reduction: "Compute-heavy reduction",
  memory_stride_kernel: "Memory stride kernel",
  barrier_heavy_stencil: "Barrier-heavy stencil",
  mixed_pipeline_transform: "Mixed pipeline transform",
});

function profileLabel(profileId: string): string {
  return PROFILE_LABELS[profileId] ?? profileId.replace(/_/g, " ");
}

function formatValue(value: number): string {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(4);
  return value.toFixed(6);
}

function formatTau(value: number): string {
  return value.toFixed(3);
}

function shortSeal(seal: string): string {
  return seal.slice(0, 12) + "…" + seal.slice(-8);
}

function shortStrategy(strategyId: string): string {
  return strategyIdentity(strategyId);
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m364-strategy-panel
      data-m364-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Strategy selection and counterfactual evidence"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{STRATEGY_EYEBROW}</p>
      <div
        data-m364-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

function SettingCell(props: { readonly label: string; readonly value: string; readonly name: string }) {
  return (
    <div data-m364-setting={props.name} className="space-y-1">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{props.label}</dt>
      <dd className="text-sm font-medium text-slate-800 dark:text-slate-100">{props.value}</dd>
    </div>
  );
}

export function StrategySelectionPanel(props: StrategySelectionPanelProps) {
  const { viewModel, loading, error, defaultProfileId, defaultAuditExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(typeof defaultProfileId === "string" ? defaultProfileId : null);
  const [auditExpanded, setAuditExpanded] = useState<boolean>(defaultAuditExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const validation = validateStrategySelectionViewModel(viewModel);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const selected = vm.profiles.find((p) => p.profileId === selectedId) ?? vm.profiles[0];
  const showFooter = showHonestyFooter !== false;
  const winner = selected.cpuLiveWinner;
  const counterfactual = selected.counterfactual;
  const transfer = selected.transfer;
  const audit = selected.falsification;
  const referenceLabel = vm.recordLabel === "EXAMPLE_REFERENCE_WORKLOADS" ? EXAMPLE_REFERENCE_LABEL : "CPU_LIVE verified workloads";
  const disagreementNote = audit.simToRealTop1Inversion ? DISAGREEMENT_NOTE : audit.simToRealRankDrift ? DRIFT_NOTE : AGREEMENT_NOTE;

  return (
    <section
      data-m364-strategy-panel
      data-m364-state="ready"
      data-m364-selected={selected.profileId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{STRATEGY_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {STRATEGY_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{STRATEGY_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m364-governing-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            {CPU_GOVERNS_LABEL}
          </span>
          <span data-m364-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {referenceLabel}
          </span>
        </div>
      </header>

      <div data-m364-selector role="tablist" aria-label="Workload profile" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {vm.profiles.map((p) => {
          const active = p.profileId === selected.profileId;
          return (
            <button
              key={p.profileId}
              type="button"
              role="tab"
              data-m364-profile-option={p.profileId}
              aria-selected={active ? "true" : "false"}
              onClick={() => setSelectedId(p.profileId)}
              className={
                "rounded-2xl border px-4 py-3 text-left transition-colors " +
                (active
                  ? "border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-900/60"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")
              }
            >
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{profileLabel(p.profileId)}</span>
              <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{ACQUISITION_CHANNEL_LABELS[p.acquisitionChannel]}</span>
            </button>
          );
        })}
      </div>

      <div data-m364-profile-detail={selected.profileId} className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="space-y-1">
            <p className="text-lg font-medium tracking-tight text-slate-900 dark:text-slate-50">{profileLabel(selected.profileId)}</p>
            <p data-m364-workload-id className="font-mono text-xs text-slate-500 dark:text-slate-400">{selected.workloadId}</p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selected.synthesizedCandidateCount} legal CPU_LIVE candidates · {selected.prunedRecordCount} pruned by constraints
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <article
            data-m364-cpu-winner
            className="space-y-5 rounded-2xl border border-slate-900/80 p-5 sm:p-6 dark:border-slate-200/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-m364-cpu-winner-badge
                className="inline-flex items-center rounded-full bg-slate-900 px-3 py-1 text-[11px] font-medium text-white dark:bg-slate-100 dark:text-slate-900"
              >
                {CPU_WINNER_BADGE}
              </span>
              <span
                data-m364-parity-badge
                className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                {PARITY_BADGE}
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Live verified Value</p>
              <p data-m364-winner-value className="text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
                {formatValue(winner.verifiedValue)}
              </p>
              <p data-m364-winner-strategy className="break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {shortStrategy(winner.strategyId)}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <SettingCell name="workers" label="Workers" value={String(winner.workerCount)} />
              <SettingCell name="pool" label="Pool" value={POOL_MODE_LABELS[winner.poolMode]} />
              <SettingCell name="tile" label="Tile" value={String(winner.chunkTileElements) + " elements"} />
              <SettingCell name="barrier" label="Barrier" value={BARRIER_LABELS[winner.barrierCadence]} />
            </dl>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <li data-m364-residual-zero>{RESIDUAL_ZERO_LABEL}</li>
              <li data-m364-selected-by>Selected by {winner.selectedBy}</li>
              <li data-m364-cpu-governs>{CPU_GOVERNS_LABEL}</li>
              <li>
                {winner.verifiedRunCount} of {winner.candidateRunCount} CPU_LIVE runs verified
              </li>
            </ul>
          </article>

          <article
            data-m364-counterfactual
            className="space-y-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Virtual Silicon counterfactual evidence</p>
              <span
                data-m364-simulation-badge
                className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300"
              >
                {COUNTERFACTUAL_BADGE}
              </span>
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {counterfactual.scaleTops.map((top) => (
                <li key={top.scaleTier} data-m364-scale-top={top.scaleTier} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{top.scaleTier}</span>
                    <span data-m364-scale-value className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      Simulated value {formatValue(top.simulatedSystemValue)}
                    </span>
                  </div>
                  <p className="break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">{shortStrategy(top.strategyId)}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {top.workerCount} workers · {POOL_MODE_LABELS[top.poolMode]} · tile {top.chunkTileElements} · {BARRIER_LABELS[top.barrierCadence]}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Counterfactual ranking only. It orders what CPU_LIVE tests next and never selects the winner.
            </p>
          </article>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <article data-m364-transfer className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Transfer memory</p>
            <p data-m364-transfer-verdict className="text-base font-medium text-slate-900 dark:text-slate-50">
              {TRANSFER_VERDICT_LABELS[transfer.transferVerdict]}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stored prior strategy <span className="font-mono">{transfer.priorStrategyId}</span>
            </p>
            {transfer.targetWorkloadId !== null ? (
              <p data-m364-transfer-target className="text-xs text-slate-500 dark:text-slate-400">
                Later agent-acquired target <span className="font-mono">{transfer.targetWorkloadId}</span>
                {transfer.targetAcquisitionChannel !== null ? " · " + ACQUISITION_CHANNEL_LABELS[transfer.targetAcquisitionChannel] : ""}
                {" · "}
                {transfer.evaluationsSavedVsColdStart} evaluations saved versus cold start
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">No later reference transfer used this prior.</p>
            )}
            <p data-m364-transfer-reverify className="text-xs font-medium text-slate-700 dark:text-slate-200">{TRANSFER_REVERIFY_LABEL}</p>
          </article>

          <article
            data-m364-falsification
            data-m364-inversion={audit.simToRealTop1Inversion ? "true" : "false"}
            className={
              "space-y-3 rounded-2xl border p-5 " +
              (audit.simToRealTop1Inversion
                ? "border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30"
                : "border-slate-200 dark:border-slate-800")
            }
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Falsification and regret audit</p>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Kendall tau</dt>
                <dd data-m364-kendall-tau className="text-xl font-medium text-slate-900 dark:text-slate-50">{formatTau(audit.kendallTau)}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Top-1 selection regret</dt>
                <dd data-m364-regret className="text-xl font-medium text-slate-900 dark:text-slate-50">{formatValue(audit.top1SelectionRegret)}</dd>
              </div>
            </dl>
            <p data-m364-drift-verdict className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{audit.driftVerdict}</p>
            <p data-m364-disagreement-note className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">{disagreementNote}</p>
          </article>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m364-drawer-toggle
          aria-expanded={auditExpanded}
          aria-controls={drawerId}
          onClick={() => setAuditExpanded((open) => !open)}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{AUDIT_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {auditExpanded ? "Hide" : "Show"}
          </span>
        </button>
        {auditExpanded ? (
          <div id={drawerId} data-m364-audit-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["CPU_LIVE winner", winner.strategyId],
                ["Winner output SHA-256", shortSeal(winner.outputDigestSha256)],
                ["Selection SHA-256", shortSeal(winner.selectionDigestSha256)],
                ["Simulation top-1", audit.simulationTop1StrategyId],
                ["CPU_LIVE verified winner (audit)", audit.cpuLiveVerifiedWinnerStrategyId],
                ["Final selected strategy", audit.finalSelectedStrategyId],
                ["Relative regret", audit.relativeRegretPct.toFixed(3) + "%"],
                ["Counterfactual ranking SHA-256", shortSeal(counterfactual.rankingSha256)],
                ["Prior SHA-256", shortSeal(transfer.priorSha256)],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Acquisition gate", "LOCKED (0 of 5)"],
                ["Live execution substrate", vm.boundaries.liveExecutionSubstrate],
                ["GPU/TPU", "GPU/TPU " + vm.boundaries.gpuTpuStatus],
                ["Virtual Silicon", "Virtual Silicon " + vm.boundaries.virtualSiliconStatus + " (evidence only, cannot override CPU gate)"],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m364-audit-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m364-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {STRATEGY_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default StrategySelectionPanel;
