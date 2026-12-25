"use client";

/**
 * M345 - System Recursive Frontier Panel.
 * PR 18 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout
 * (Pass 4: Premium Product UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents:
 *   - the open-ended system-level recursive self() progression S_0 -> S_5 (M338),
 *     with noExternalCeilingAssumed: true and 10 unexplored neighborhoods remaining;
 *   - the cross-workload fabric transfer advisor summary (M339): positive transfer promoted
 *     only after target CPU_LIVE re-verification, adapted transfer, and honest negative
 *     transfer rejection;
 *   - a collapsed-by-default 12-link Merkle lineage and governance drawer (M340/M341).
 *
 * Browser safety: imports only React. Callers map landed manifests into plain,
 * self-contained view data outside the client bundle, so this panel has no dependency
 * on any other unmerged pull request.
 *
 * Fail-closed: validateSystemRecursiveFrontierViewData rejects missing, malformed,
 * non-monotone, ceiling-locked, auto-merge, blind-transfer, fabricated-substrate, or
 * override data. On failure the panel renders only a calm unavailable banner with no figures.
 */

import { useId, useState } from "react";

export const M345_MILESTONE = "M345" as const;
export const M345_CONTRACT = "aethel.distributed-fabric.m345-system-recursive-frontier-panel/1" as const;
export const M345_PR_POSITION = "PR 18 of 20 (M328-M347)" as const;

export const FRONTIER_STATE_IDS = ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"] as const;
export type FrontierStateId = (typeof FRONTIER_STATE_IDS)[number];

export const PINNED_MERKLE_ROOT_SHA256 = "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d" as const;
export const MERKLE_LINK_COUNT = 12 as const;
export const UNEXPLORED_NEIGHBORHOODS_REMAINING = 10 as const;
export const CUSTOMER_RUN_UNMEASURED = "UNMEASURED_UNTIL_CUSTOMER_RUN" as const;

export const FRONTIER_EYEBROW = "Distributed Compute Fabric · Recursive Frontier" as const;
export const FRONTIER_HEADLINE = "An open-ended frontier that keeps improving itself." as const;
export const FRONTIER_PILL = "CPU_LIVE Verified · Open-Ended Frontier" as const;
export const FRONTIER_CAPTION = "No external ceiling assumed · Human review required before merge" as const;
export const STRUCTURAL_ACCOUNTING_LABEL = "Structural 5-term accounting · Not a measured customer speedup" as const;
export const UNEXPLORED_LABEL = "10 unexplored neighborhoods remaining" as const;
export const TRANSFER_STRIP_TITLE = "Cross-workload transfer advisor" as const;
export const LINEAGE_DRAWER_LABEL = "Inspect 12-link Merkle lineage & governance" as const;
export const UNAVAILABLE_TITLE = "Recursive frontier studio unavailable" as const;
export const UNAVAILABLE_BODY =
  "The frontier record could not be confirmed, so no progression, transfer, or lineage figures are shown." as const;

export const FRONTIER_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · RDMA NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "RDMA_LIVE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
]);

export type TransferDecision =
  | "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION"
  | "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION"
  | "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE";

export type TransferKind = "positive" | "adapted" | "negative";

export interface FrontierStateView {
  readonly stateId: FrontierStateId;
  readonly parentStateId: FrontierStateId | null;
  readonly mutationApplied: string;
  readonly policySummary: string;
  readonly structuralSystemValue: number;
  readonly substrate: "CPU_LIVE";
  readonly outputParityConfirmed: true;
}

export interface TransferOutcomeView {
  readonly kind: TransferKind;
  readonly targetWorkloadId: string;
  readonly decision: TransferDecision;
  readonly baselineSystemValue: number;
  readonly candidateSystemValue: number;
  readonly retainedSystemValue: number;
  readonly warmStartEvaluations: number;
  readonly coldStartEvaluations: number;
  readonly evalBudgetSavingsPct: number;
  readonly targetCpuLiveReverified: true;
  readonly baselineIntactAfterRejection: boolean;
}

export interface FrontierGovernanceView {
  readonly merkleRootSha256: string;
  readonly merkleLinkCount: 12;
  readonly autoMergeAllowed: false;
  readonly canModifyProtectedPaths: false;
  readonly requiresTargetCpuLiveReverification: true;
  readonly blindTransferAllowed: false;
  readonly humanReviewRequiredBeforeMerge: true;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface SystemRecursiveFrontierViewData {
  readonly contract: typeof M345_CONTRACT;
  readonly substrate: "CPU_LIVE";
  readonly noExternalCeilingAssumed: true;
  readonly openEndedGrammarExtensible: true;
  readonly remainingUnexploredNeighborhoods: 10;
  readonly progression: readonly FrontierStateView[];
  readonly transfers: readonly TransferOutcomeView[];
  readonly governance: FrontierGovernanceView;
}

export type FrontierRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_EXTERNAL_CEILING_LOCK"
  | "REJECTED_UNEXPLORED_NEIGHBORHOODS_INVALID"
  | "REJECTED_MALFORMED_PROGRESSION"
  | "REJECTED_STATE_SEQUENCE"
  | "REJECTED_PARENT_LINK"
  | "REJECTED_PARITY_NOT_CONFIRMED"
  | "REJECTED_NON_FINITE_VALUE"
  | "REJECTED_NON_MONOTONE_FRONTIER"
  | "REJECTED_MALFORMED_TRANSFERS"
  | "REJECTED_TRANSFER_DECISION_DISHONEST"
  | "REJECTED_NEGATIVE_TRANSFER_MISSING"
  | "REJECTED_NEGATIVE_TRANSFER_PROMOTED"
  | "REJECTED_BLIND_TRANSFER_ALLOWED"
  | "REJECTED_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_INVALID_MERKLE_ROOT"
  | "REJECTED_AUTO_MERGE_ALLOWED"
  | "REJECTED_PROTECTED_PATH_MODIFICATION_ALLOWED"
  | "REJECTED_GOVERNANCE_DISHONEST";

export type SystemRecursiveFrontierValidation =
  | { readonly ok: true; readonly data: SystemRecursiveFrontierViewData }
  | { readonly ok: false; readonly code: FrontierRejectionCode; readonly detail: string };

function reject(code: FrontierRejectionCode, detail: string): SystemRecursiveFrontierValidation {
  return { ok: false, code, detail };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

const HEX64 = /^[0-9a-f]{64}$/;

/** Walk the payload for fabricated substrate labels or override flags hidden anywhere. */
function scanForbidden(
  value: unknown,
  seen: Set<object>,
  ancestors: Set<object> = new Set<object>(),
): "REJECTED_FABRICATED_SUBSTRATE" | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" | "REJECTED_MALFORMED_DATA" | null {
  if (typeof value === "string") {
    const upper = value.toUpperCase();
    for (const label of FABRICATED_SUBSTRATE_LABELS) {
      if (upper.includes(label)) return "REJECTED_FABRICATED_SUBSTRATE";
    }
    return null;
  }
  if (value === null || typeof value !== "object") return null;
  if (ancestors.has(value)) return "REJECTED_MALFORMED_DATA";
  if (seen.has(value)) return null;
  seen.add(value);
  ancestors.add(value);
  let result: "REJECTED_FABRICATED_SUBSTRATE" | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" | "REJECTED_MALFORMED_DATA" | null = null;
  if (Array.isArray(value)) {
    for (const item of value) {
      result = scanForbidden(item, seen, ancestors);
      if (result) break;
    }
  } else {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if ((key === "canOverrideCpuGate" || key === "simulationCanOverrideCpuLive") && child === true) {
        result = "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
        break;
      }
      result = scanForbidden(key, seen, ancestors) ?? scanForbidden(child, seen, ancestors);
      if (result) break;
    }
  }
  ancestors.delete(value);
  return result;
}

const EXPECTED_TRANSFERS: readonly {
  readonly kind: TransferKind;
  readonly targetWorkloadId: string;
  readonly decision: TransferDecision;
}[] = Object.freeze([
  { kind: "positive", targetWorkloadId: "target_dense_tiled_reduce", decision: "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" },
  { kind: "adapted", targetWorkloadId: "target_streaming_bucket_merge", decision: "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" },
  { kind: "negative", targetWorkloadId: "target_irregular_skewed_graph", decision: "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE" },
]);

/** Strict fail-closed validator for the recursive frontier view data. */
export function validateSystemRecursiveFrontierViewData(data: unknown): SystemRecursiveFrontierValidation {
  try {
    if (data === undefined || data === null) return reject("REJECTED_MISSING_DATA", "view data missing");
    if (!isRecord(data)) return reject("REJECTED_MALFORMED_DATA", "view data is not an object");

    const forbidden = scanForbidden(data, new Set<object>());
    if (forbidden === "REJECTED_FABRICATED_SUBSTRATE") return reject(forbidden, "fabricated live substrate claim");
    if (forbidden === "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN") return reject(forbidden, "simulation override of CPU gate");
    if (forbidden === "REJECTED_MALFORMED_DATA") return reject(forbidden, "circular view data");

    if (data.contract !== M345_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "unknown contract");
    if (data.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate must be CPU_LIVE");
    if (data.noExternalCeilingAssumed !== true) return reject("REJECTED_EXTERNAL_CEILING_LOCK", "noExternalCeilingAssumed must be true");
    if (data.openEndedGrammarExtensible !== true) return reject("REJECTED_EXTERNAL_CEILING_LOCK", "open-ended grammar must stay extensible");
    if (data.remainingUnexploredNeighborhoods !== UNEXPLORED_NEIGHBORHOODS_REMAINING) {
      return reject("REJECTED_UNEXPLORED_NEIGHBORHOODS_INVALID", "remaining unexplored neighborhoods must be 10");
    }

    const progression = data.progression;
    if (!Array.isArray(progression) || progression.length !== FRONTIER_STATE_IDS.length) {
      return reject("REJECTED_MALFORMED_PROGRESSION", "progression must contain S_0 through S_5");
    }
    let previous: number | null = null;
    for (let i = 0; i < progression.length; i++) {
      const state: unknown = progression[i];
      if (!isRecord(state)) return reject("REJECTED_MALFORMED_PROGRESSION", "state is not an object");
      if (state.stateId !== FRONTIER_STATE_IDS[i]) return reject("REJECTED_STATE_SEQUENCE", "state order mismatch");
      const expectedParent = i === 0 ? null : FRONTIER_STATE_IDS[i - 1];
      if (state.parentStateId !== expectedParent) return reject("REJECTED_PARENT_LINK", "parent link mismatch");
      if (!isNonEmptyString(state.mutationApplied) || !isNonEmptyString(state.policySummary)) {
        return reject("REJECTED_MALFORMED_PROGRESSION", "state summary missing");
      }
      if (state.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "state substrate must be CPU_LIVE");
      if (state.outputParityConfirmed !== true) return reject("REJECTED_PARITY_NOT_CONFIRMED", "output parity not confirmed");
      const value = state.structuralSystemValue;
      if (!isFiniteNumber(value) || value <= 0) return reject("REJECTED_NON_FINITE_VALUE", "structural value invalid");
      if (previous !== null && !(value > previous)) return reject("REJECTED_NON_MONOTONE_FRONTIER", "frontier is not strictly monotone");
      previous = value;
    }

    const transfers = data.transfers;
    if (!Array.isArray(transfers) || transfers.length !== EXPECTED_TRANSFERS.length) {
      return reject("REJECTED_MALFORMED_TRANSFERS", "three transfer outcomes required");
    }
    const negative = transfers.find((t: unknown) => isRecord(t) && t.kind === "negative");
    if (!isRecord(negative) || negative.decision !== "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE") {
      if (isRecord(negative) && typeof negative.decision === "string" && negative.decision.includes("PROMOTED")) {
        return reject("REJECTED_NEGATIVE_TRANSFER_PROMOTED", "negative transfer was promoted");
      }
      return reject("REJECTED_NEGATIVE_TRANSFER_MISSING", "honest negative transfer rejection missing");
    }
    for (let i = 0; i < transfers.length; i++) {
      const t: unknown = transfers[i];
      const expected = EXPECTED_TRANSFERS[i];
      if (!isRecord(t)) return reject("REJECTED_MALFORMED_TRANSFERS", "transfer is not an object");
      if (t.kind !== expected.kind || t.targetWorkloadId !== expected.targetWorkloadId) {
        return reject("REJECTED_MALFORMED_TRANSFERS", "transfer target mismatch");
      }
      if (t.targetCpuLiveReverified !== true) return reject("REJECTED_REVERIFICATION_NOT_REQUIRED", "target CPU_LIVE re-verification missing");
      const base = t.baselineSystemValue;
      const cand = t.candidateSystemValue;
      const retained = t.retainedSystemValue;
      if (!isFiniteNumber(base) || !isFiniteNumber(cand) || !isFiniteNumber(retained) || base <= 0 || cand <= 0 || retained <= 0) {
        return reject("REJECTED_NON_FINITE_VALUE", "transfer value invalid");
      }
      const warm = t.warmStartEvaluations;
      const cold = t.coldStartEvaluations;
      const savings = t.evalBudgetSavingsPct;
      if (
        !isFiniteNumber(warm) || !isFiniteNumber(cold) || !Number.isInteger(warm) || !Number.isInteger(cold) ||
        warm < 1 || cold < 1 || !isFiniteNumber(savings) || savings < 0 || savings > 100
      ) {
        return reject("REJECTED_MALFORMED_TRANSFERS", "evaluation budget invalid");
      }
      const expectedSavings = ((cold - warm) / cold) * 100;
      if (Math.abs(expectedSavings - savings) > 1e-9) return reject("REJECTED_MALFORMED_TRANSFERS", "evaluation savings mismatch");

      if (expected.kind === "negative") {
        if (t.decision !== expected.decision) {
          return typeof t.decision === "string" && t.decision.includes("PROMOTED")
            ? reject("REJECTED_NEGATIVE_TRANSFER_PROMOTED", "negative transfer was promoted")
            : reject("REJECTED_NEGATIVE_TRANSFER_MISSING", "negative transfer rejection missing");
        }
        if (!(cand < base)) return reject("REJECTED_TRANSFER_DECISION_DISHONEST", "rejected candidate did not regress");
        if (retained !== base || t.baselineIntactAfterRejection !== true) {
          return reject("REJECTED_TRANSFER_DECISION_DISHONEST", "target baseline not kept intact");
        }
      } else {
        if (t.decision !== expected.decision) return reject("REJECTED_TRANSFER_DECISION_DISHONEST", "transfer decision mismatch");
        if (!(cand > base)) return reject("REJECTED_TRANSFER_DECISION_DISHONEST", "promoted candidate did not improve");
        if (retained !== cand) return reject("REJECTED_TRANSFER_DECISION_DISHONEST", "promoted candidate not retained");
      }
    }

    const g = data.governance;
    if (!isRecord(g)) return reject("REJECTED_GOVERNANCE_DISHONEST", "governance block missing");
    if (typeof g.merkleRootSha256 !== "string" || !HEX64.test(g.merkleRootSha256) || g.merkleRootSha256 !== PINNED_MERKLE_ROOT_SHA256) {
      return reject("REJECTED_INVALID_MERKLE_ROOT", "Merkle root must be the pinned 64-hex lineage root");
    }
    if (g.merkleLinkCount !== MERKLE_LINK_COUNT) return reject("REJECTED_GOVERNANCE_DISHONEST", "lineage must have 12 links");
    if (g.autoMergeAllowed !== false) return reject("REJECTED_AUTO_MERGE_ALLOWED", "autoMergeAllowed must be false");
    if (g.canModifyProtectedPaths !== false) return reject("REJECTED_PROTECTED_PATH_MODIFICATION_ALLOWED", "protected paths must stay unmodified");
    if (g.requiresTargetCpuLiveReverification !== true) {
      return reject("REJECTED_REVERIFICATION_NOT_REQUIRED", "requiresTargetCpuLiveReverification must be true");
    }
    if (g.blindTransferAllowed !== false) return reject("REJECTED_BLIND_TRANSFER_ALLOWED", "blind transfer must not be allowed");
    if (
      g.humanReviewRequiredBeforeMerge !== true ||
      g.customerSavingsStatus !== CUSTOMER_RUN_UNMEASURED ||
      g.liveExecutionSubstrate !== "CPU_LIVE" ||
      g.gpuTpuStatus !== "NOT_AVAILABLE" ||
      g.rdmaStatus !== "NOT_AVAILABLE" ||
      g.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      g.canOverrideCpuGate !== false ||
      g.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_GOVERNANCE_DISHONEST", "governance honesty boundaries altered");
    }

    return { ok: true, data: data as unknown as SystemRecursiveFrontierViewData };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view data could not be read");
  }
}

/** Canonical view data mapped from landed M338, M339, and M340 records. */
export const SYSTEM_RECURSIVE_FRONTIER_CANONICAL: SystemRecursiveFrontierViewData = Object.freeze({
  contract: M345_CONTRACT,
  substrate: "CPU_LIVE" as const,
  noExternalCeilingAssumed: true as const,
  openEndedGrammarExtensible: true as const,
  remainingUnexploredNeighborhoods: 10 as const,
  progression: Object.freeze([
    Object.freeze({
      stateId: "S_0" as const,
      parentStateId: null,
      mutationApplied: "BASELINE_NAIVE_SINGLE_PARTITION_COLD_FLAT_SERIAL",
      policySummary: "1 partition · unblocked · cold spawn · flat sync · serial wait",
      structuralSystemValue: 0.998416,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
    Object.freeze({
      stateId: "S_1" as const,
      parentStateId: "S_0" as const,
      mutationApplied: "poolMode: cold_spawn -> warm_pool",
      policySummary: "1 partition · unblocked · warm pool · flat sync · serial wait",
      structuralSystemValue: 0.998627,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
    Object.freeze({
      stateId: "S_2" as const,
      parentStateId: "S_1" as const,
      mutationApplied: "chunkGranularity: unblocked -> coarse_4k",
      policySummary: "1 partition · coarse 4k chunks · warm pool · flat sync · serial wait",
      structuralSystemValue: 0.999537,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
    Object.freeze({
      stateId: "S_3" as const,
      parentStateId: "S_2" as const,
      mutationApplied: "partitionCount: 1 -> 4",
      policySummary: "4 partitions · coarse 4k chunks · warm pool · flat sync · serial wait",
      structuralSystemValue: 3.992604,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
    Object.freeze({
      stateId: "S_4" as const,
      parentStateId: "S_3" as const,
      mutationApplied: "coordinationSchedule: flat_sync_every_chunk -> tree_coalesced_sync",
      policySummary: "4 partitions · coarse 4k chunks · warm pool · tree coalesced sync · serial wait",
      structuralSystemValue: 3.996656,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
    Object.freeze({
      stateId: "S_5" as const,
      parentStateId: "S_4" as const,
      mutationApplied: "chunkGranularity: coarse_4k -> tuned_16k; overlapMode: serial_wait -> pipelined_pack_overlap",
      policySummary: "4 partitions · tuned 16k chunks · warm pool · tree coalesced sync · pipelined overlap",
      structuralSystemValue: 3.996814,
      substrate: "CPU_LIVE" as const,
      outputParityConfirmed: true as const,
    }),
  ]),
  transfers: Object.freeze([
    Object.freeze({
      kind: "positive" as const,
      targetWorkloadId: "target_dense_tiled_reduce",
      decision: "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" as const,
      baselineSystemValue: 0.9989757074498173,
      candidateSystemValue: 3.927837762700148,
      retainedSystemValue: 3.927837762700148,
      warmStartEvaluations: 1,
      coldStartEvaluations: 4,
      evalBudgetSavingsPct: 75,
      targetCpuLiveReverified: true as const,
      baselineIntactAfterRejection: true,
    }),
    Object.freeze({
      kind: "adapted" as const,
      targetWorkloadId: "target_streaming_bucket_merge",
      decision: "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" as const,
      baselineSystemValue: 0.9991855192618616,
      candidateSystemValue: 3.942229176783755,
      retainedSystemValue: 3.942229176783755,
      warmStartEvaluations: 1,
      coldStartEvaluations: 4,
      evalBudgetSavingsPct: 75,
      targetCpuLiveReverified: true as const,
      baselineIntactAfterRejection: true,
    }),
    Object.freeze({
      kind: "negative" as const,
      targetWorkloadId: "target_irregular_skewed_graph",
      decision: "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE" as const,
      baselineSystemValue: 3.964055756031982,
      candidateSystemValue: 0.6377107842579274,
      retainedSystemValue: 3.964055756031982,
      warmStartEvaluations: 1,
      coldStartEvaluations: 4,
      evalBudgetSavingsPct: 75,
      targetCpuLiveReverified: true as const,
      baselineIntactAfterRejection: true,
    }),
  ]),
  governance: Object.freeze({
    merkleRootSha256: PINNED_MERKLE_ROOT_SHA256,
    merkleLinkCount: 12 as const,
    autoMergeAllowed: false as const,
    canModifyProtectedPaths: false as const,
    requiresTargetCpuLiveReverification: true as const,
    blindTransferAllowed: false as const,
    humanReviewRequiredBeforeMerge: true as const,
    customerSavingsStatus: CUSTOMER_RUN_UNMEASURED,
    liveExecutionSubstrate: "CPU_LIVE" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    rdmaStatus: "NOT_AVAILABLE" as const,
    virtualSiliconStatus: "SIMULATION_ONLY" as const,
    canOverrideCpuGate: false as const,
    physicalBoardStatus: "needs real board" as const,
  }),
});

export interface SystemRecursiveFrontierPanelProps {
  readonly data?: unknown;
  readonly defaultLineageExpanded?: boolean;
  readonly defaultStateId?: FrontierStateId;
  readonly showHonestyFooter?: boolean;
}

function formatValue(value: number): string {
  return value.toFixed(4);
}

function formatGain(value: number, base: number): string {
  const pct = (value / base - 1) * 100;
  return (pct > 0 ? "+" : "") + pct.toFixed(1) + "%";
}

function stateLabel(id: FrontierStateId): string {
  return id.replace("_", "");
}

const TRANSFER_KIND_LABELS: Readonly<Record<TransferKind, string>> = Object.freeze({
  positive: "Positive transfer · promoted after target CPU_LIVE check",
  adapted: "Adapted transfer · promoted after target CPU_LIVE check",
  negative: "Negative transfer · rejected, target baseline kept",
});

function UnavailableBanner() {
  return (
    <section
      data-m345-frontier
      data-m345-state="unavailable"
      data-evidence-only="true"
      aria-label="Distributed Compute Fabric recursive frontier"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FRONTIER_EYEBROW}</p>
      <div
        data-m345-banner="unavailable"
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export function SystemRecursiveFrontierPanel(props: SystemRecursiveFrontierPanelProps) {
  const { data, defaultLineageExpanded, defaultStateId, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [lineageExpanded, setLineageExpanded] = useState<boolean>(defaultLineageExpanded === true);
  const initialState: FrontierStateId =
    defaultStateId !== undefined && FRONTIER_STATE_IDS.includes(defaultStateId) ? defaultStateId : "S_5";
  const [selectedId, setSelectedId] = useState<FrontierStateId>(initialState);

  const validation = validateSystemRecursiveFrontierViewData(data);
  if (!validation.ok) return <UnavailableBanner />;

  const view = validation.data;
  const states = view.progression;
  const base = states[0].structuralSystemValue;
  const selected = states.find((s) => s.stateId === selectedId) ?? states[states.length - 1];
  const selectedIndex = states.indexOf(selected);
  const parent = selectedIndex > 0 ? states[selectedIndex - 1] : null;
  const g = view.governance;
  const showFooter = showHonestyFooter !== false;
  const maxValue = states[states.length - 1].structuralSystemValue;

  return (
    <section
      data-m345-frontier
      data-m345-state="ready"
      data-m345-selected={selected.stateId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FRONTIER_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {FRONTIER_HEADLINE}
          </h2>
          <p data-m345-caption className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {FRONTIER_CAPTION}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m345-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            {FRONTIER_PILL}
          </span>
          <span data-m345-customer-savings className="font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
            {g.customerSavingsStatus}
          </span>
        </div>
      </header>

      <div data-m345-progression className="space-y-5 rounded-2xl border border-slate-200 px-5 py-5 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Recursive self() progression</p>
          <p data-m345-unexplored className="text-xs text-slate-500 dark:text-slate-400">{UNEXPLORED_LABEL}</p>
        </div>

        <ol role="group" aria-label="Progression states" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {states.map((s) => {
            const active = s.stateId === selected.stateId;
            const height = 18 + (s.structuralSystemValue / maxValue) * 42;
            return (
              <li key={s.stateId}>
                <button
                  type="button"
                  data-m345-state-button={s.stateId}
                  aria-pressed={active ? "true" : "false"}
                  onClick={() => setSelectedId(s.stateId)}
                  className={
                    "flex w-full flex-col items-center gap-2 rounded-xl border px-2 py-3 transition-colors " +
                    (active
                      ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                      : "border-slate-200 text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:text-slate-300")
                  }
                >
                  <span aria-hidden="true" className="flex h-16 w-full items-end justify-center">
                    <span
                      className={"block w-2 rounded-full " + (active ? "bg-white dark:bg-slate-900" : "bg-slate-300 dark:bg-slate-600")}
                      style={{ height: height + "%" }}
                    />
                  </span>
                  <span className="text-xs font-medium">{stateLabel(s.stateId)}</span>
                  <span className="text-[11px] tabular-nums opacity-80">{formatValue(s.structuralSystemValue)}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div data-m345-selected-detail={selected.stateId} className="grid gap-4 rounded-2xl bg-slate-50/70 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] dark:bg-slate-900/40">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {"Structural 5-term Value at " + stateLabel(selected.stateId)}
            </p>
            <p data-m345-selected-value className="text-3xl font-medium tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
              {formatValue(selected.structuralSystemValue)}
            </p>
            <p data-m345-frontier-range className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
              {stateLabel(states[0].stateId) + " " + formatValue(base) + " -> " + stateLabel(selected.stateId) + " " + formatValue(selected.structuralSystemValue)}
              <span data-m345-selected-gain className="ml-2 text-slate-500 dark:text-slate-400">{formatGain(selected.structuralSystemValue, base)}</span>
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Mutation applied</p>
            <p data-m345-selected-mutation className="font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-200">{selected.mutationApplied}</p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{selected.policySummary}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {parent
                ? "Step gain vs " + stateLabel(parent.stateId) + " " + formatGain(selected.structuralSystemValue, parent.structuralSystemValue) + " · output parity confirmed on CPU_LIVE"
                : "Baseline reference on CPU_LIVE · output parity confirmed"}
            </p>
          </div>
        </div>

        <p data-m345-structural-label className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {STRUCTURAL_ACCOUNTING_LABEL + ". Select a state to see the change that produced it."}
        </p>
      </div>

      <div data-m345-transfer-strip className="space-y-4 rounded-2xl border border-slate-200 px-5 py-5 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{TRANSFER_STRIP_TITLE}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Every transfer is re-checked on the target workload with CPU_LIVE</p>
        </div>
        <ul className="grid gap-3 lg:grid-cols-3">
          {view.transfers.map((t) => (
            <li
              key={t.targetWorkloadId}
              data-m345-transfer={t.kind}
              data-m345-transfer-decision={t.decision}
              className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40"
            >
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{TRANSFER_KIND_LABELS[t.kind]}</p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{t.targetWorkloadId}</p>
              <p className="text-lg font-medium tabular-nums text-slate-900 dark:text-slate-50">
                {t.kind === "negative"
                  ? formatValue(t.candidateSystemValue) + " vs " + formatValue(t.baselineSystemValue) + " baseline"
                  : formatValue(t.baselineSystemValue) + " -> " + formatValue(t.candidateSystemValue)}
              </p>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.kind === "negative"
                  ? "Kept " + formatValue(t.retainedSystemValue) + " baseline. The transferred policy was not applied."
                  : t.warmStartEvaluations + " evaluation vs " + t.coldStartEvaluations + " cold-start · " + t.evalBudgetSavingsPct.toFixed(0) + "% evaluation budget saved"}
              </p>
              <p className="break-all font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">{t.decision}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m345-lineage-drawer-toggle
          aria-expanded={lineageExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setLineageExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{LINEAGE_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {lineageExpanded ? "Hide" : "Show"}
          </span>
        </button>
        {lineageExpanded ? (
          <div id={drawerId} data-m345-lineage-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["merkleRootSha256", g.merkleRootSha256],
                ["Lineage links", String(g.merkleLinkCount) + " links (M328-M339), tamper-evident"],
                ["autoMergeAllowed", String(g.autoMergeAllowed)],
                ["canModifyProtectedPaths", String(g.canModifyProtectedPaths)],
                ["requiresTargetCpuLiveReverification", String(g.requiresTargetCpuLiveReverification)],
                ["blindTransferAllowed", String(g.blindTransferAllowed)],
                ["noExternalCeilingAssumed", String(view.noExternalCeilingAssumed)],
                ["Human review", "Human review required before merge"],
                ["Customer savings", g.customerSavingsStatus],
                ["Live execution substrate", g.liveExecutionSubstrate],
                ["GPU/TPU", "GPU/TPU " + g.gpuTpuStatus],
                ["RDMA", "RDMA " + g.rdmaStatus],
                ["Virtual Silicon", "Virtual Silicon " + g.virtualSiliconStatus + " (cannot override CPU gate)"],
                ["Physical board", 'Physical board remains "needs real board"'],
              ].map(([label, value]) => (
                <div key={label} data-m345-lineage-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m345-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {FRONTIER_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default SystemRecursiveFrontierPanel;
