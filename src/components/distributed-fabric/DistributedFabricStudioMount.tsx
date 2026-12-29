"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M346 - Additive /workbench Distributed Fabric Studio mount.
 * PR 19 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout (Pass 4).
 *
 * Browser-safe "use client" mount. Imports only react, so this PR merges cleanly in any order
 * relative to the M343-M345 panel PRs: nothing outside origin/main and react is imported.
 *
 * On mount (and whenever the stage, scale tier, or Virtual Silicon Foundry toggle changes) it reads
 * the read-only M342 API:
 *   GET /api/v1/orchestrator/distributed-fabric-studio?stage=${stage}&scaleTier=${scaleTier}&includeFoundry=${includeFoundry}
 * with cache: "no-store" and an AbortController, then validates the body with the pure fail-closed
 * validator validateDistributedFabricStudioPayload.
 *
 * The server-rendered frame is the calm loading state with the three product tabs and zero figures.
 * On any non-200, network error, or invalid payload, the mount fails closed and renders only the calm
 * no-number "Distributed fabric studio unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon Foundry evidence is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). Customer savings
 * remain UNMEASURED_UNTIL_CUSTOMER_RUN until real customer runs exist.
 */

import { useEffect, useState } from "react";

export const M346_MILESTONE = "M346" as const;
export const M346_CONTRACT = "aethel.distributed-fabric.m346-workbench-fabric-studio-mount/1" as const;
export const M346_PR_POSITION = "PR 19 of 20 (M328-M347 Distributed Compute Fabric)" as const;

export const FABRIC_STUDIO_API_ROUTE = "/api/v1/orchestrator/distributed-fabric-studio" as const;
export const FABRIC_STUDIO_FETCH_CACHE = "no-store" as const;
export const FABRIC_STUDIO_PAYLOAD_CONTRACT = "aethel.distributed-fabric.m342-distributed-fabric-studio-api/1" as const;

export const FABRIC_STUDIO_SECTION_LABEL = "Distributed Compute Fabric Studio" as const;
export const FABRIC_STUDIO_EYEBROW = "Distributed Compute Fabric Studio" as const;
export const FABRIC_STUDIO_HEADLINE = "Distributed value, topology evidence, and the recursive frontier in one studio." as const;
export const FABRIC_STUDIO_SUBLINE =
  "Live CPU results govern every verdict. Simulated foundry evidence is shown only as added context." as const;

export const FABRIC_STUDIO_UNAVAILABLE_TITLE = "Distributed fabric studio unavailable" as const;
export const FABRIC_STUDIO_UNAVAILABLE_BODY =
  "The studio record could not be confirmed, so no value, topology, or frontier figures are shown." as const;
export const FABRIC_STUDIO_LOADING_TEXT = "Loading the distributed fabric studio." as const;

export const HONESTY_DRAWER_LABEL = "Inspect honesty boundaries & substrate status" as const;
export const FOUNDRY_TOGGLE_LABEL = "Include Virtual Silicon Foundry (SIMULATION_ONLY)" as const;

export const FABRIC_STUDIO_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · RDMA NOT_AVAILABLE · HBM NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export const FABRIC_STUDIO_STAGES = [
  "stage_1_compute_silicon",
  "stage_2_telemetry_governance",
  "stage_3_physical_ai_robotics",
] as const;
export type FabricStudioStage = (typeof FABRIC_STUDIO_STAGES)[number];

export const FABRIC_STUDIO_STAGE_LABELS: Readonly<Record<FabricStudioStage, string>> = Object.freeze({
  stage_1_compute_silicon: "Stage 1: Compute/Silicon",
  stage_2_telemetry_governance: "Stage 2: Telemetry/Governance",
  stage_3_physical_ai_robotics: "Stage 3: Physical AI/Robotics",
});

export const FABRIC_STUDIO_SCALE_TIERS = ["CELL", "CLUSTER", "GLOBAL"] as const;
export type FabricStudioScaleTier = (typeof FABRIC_STUDIO_SCALE_TIERS)[number];

export const FABRIC_STUDIO_TABS = ["value_ledger", "foundry_topologies", "recursive_frontier"] as const;
export type FabricStudioTab = (typeof FABRIC_STUDIO_TABS)[number];

export const FABRIC_STUDIO_TAB_LABELS: Readonly<Record<FabricStudioTab, string>> = Object.freeze({
  value_ledger: "Value Ledger",
  foundry_topologies: "Foundry Topologies (SIMULATION_ONLY)",
  recursive_frontier: "Recursive Frontier & Lineage",
});

export const FABRIC_COST_TERMS = ["compute", "memory", "network", "coordination", "overhead"] as const;
export type FabricCostTerm = (typeof FABRIC_COST_TERMS)[number];

export const CONSERVATION_TOLERANCE = 1e-9 as const;

const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "RDMA_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "HBM_LIVE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
]);

export type FabricStudioRejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_CONTRACT_MISMATCH"
  | "REJECTED_NOT_READ_ONLY"
  | "REJECTED_INVALID_STAGE"
  | "REJECTED_INVALID_SCALE_TIER"
  | "REJECTED_INVALID_INCLUDE_FOUNDRY"
  | "REJECTED_QUERY_MISMATCH"
  | "REJECTED_SCALE_TIER_STATUS_MISMATCH"
  | "REJECTED_HONESTY_BOUNDARY_MISSING"
  | "REJECTED_HONESTY_BOUNDARY_INVALID"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_AUTO_MERGE_FORBIDDEN"
  | "REJECTED_NON_FINITE_VALUE"
  | "REJECTED_CONSERVATION_RESIDUAL_NONZERO"
  | "REJECTED_VALUE_MISMATCH"
  | "REJECTED_LEDGER_NOT_CPU_LIVE"
  | "REJECTED_PARITY_UNCONFIRMED"
  | "REJECTED_FOUNDRY_EVIDENCE_INVALID"
  | "REJECTED_FRONTIER_INVALID"
  | "REJECTED_PILOT_SCOPE_INVALID"
  | "REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS"
  | "REJECTED_SEAL_MALFORMED";

export interface FabricStudioExpectedQuery {
  readonly stage?: FabricStudioStage;
  readonly scaleTier?: FabricStudioScaleTier;
  readonly includeFoundry?: boolean;
}

export interface FabricStudioLedgerView {
  readonly provenance: "CPU_LIVE";
  readonly verifiedUsefulComputation: number;
  readonly costs: Readonly<Record<FabricCostTerm, number>>;
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly systemValue: number;
}

export interface FabricStudioSweepRowView {
  readonly mode: string;
  readonly partitionCount: number;
  readonly structuralSystemValue: number;
  readonly overheadCostUnits: number;
}

export interface FabricStudioTopologyRowView {
  readonly topology: string;
  readonly rank: number;
  readonly latencyMs: number;
  readonly congestionFactor: number;
}

export interface FabricStudioFoundryView {
  readonly scaleTier: string;
  readonly nodeCount: number;
  readonly collective: string;
  readonly lowestSimulatedLatencyTopology: string;
  readonly rows: readonly FabricStudioTopologyRowView[];
}

export interface FabricStudioFrontierStateView {
  readonly stateId: string;
  readonly mutationApplied: string;
  readonly structuralSystemValue: number;
}

export interface FabricStudioView {
  readonly stage: FabricStudioStage;
  readonly scaleTier: FabricStudioScaleTier;
  readonly includeFoundry: boolean;
  readonly scaleTierExecutionStatus: "CPU_LIVE_SINGLE_HOST" | "SIMULATION_ONLY";
  readonly pilotStageLabel: string;
  readonly pilotReadiness: string;
  readonly ledger: FabricStudioLedgerView;
  readonly sweepRows: readonly FabricStudioSweepRowView[];
  readonly sweepHighlight: string;
  readonly acceptanceStatus: string;
  readonly customerSavingsStatus: string;
  readonly realCustomerRunCount: number;
  readonly foundry: FabricStudioFoundryView | null;
  readonly progressionLabel: string;
  readonly progression: readonly FabricStudioFrontierStateView[];
  readonly frontierStateId: string;
  readonly remainingUnexploredNeighborhoods: number;
  readonly merkleRootSha256: string;
  readonly merkleLinkCount: number;
  readonly advancementContractStages: readonly string[];
  readonly honestyRows: readonly (readonly [string, string])[];
}

export type FabricStudioValidation =
  | { readonly ok: true; readonly view: FabricStudioView }
  | { readonly ok: false; readonly code: FabricStudioRejectionCode; readonly detail: string };

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isStage(value: unknown): value is FabricStudioStage {
  return typeof value === "string" && (FABRIC_STUDIO_STAGES as readonly string[]).includes(value);
}

function isTier(value: unknown): value is FabricStudioScaleTier {
  return typeof value === "string" && (FABRIC_STUDIO_SCALE_TIERS as readonly string[]).includes(value);
}

function reject(code: FabricStudioRejectionCode, detail: string): FabricStudioValidation {
  return { ok: false, code, detail };
}

const HEX64 = /^[0-9a-f]{64}$/;

/** Deep scan for fabricated live substrates, override claims, auto-merge claims and non-zero residuals. */
function scanClaims(value: unknown, depth: number): FabricStudioRejectionCode | null {
  if (depth > 16) return "REJECTED_MALFORMED_PAYLOAD";
  if (typeof value === "string") {
    if (FABRICATED_SUBSTRATE_LABELS.includes(value.trim().toUpperCase())) return "REJECTED_FABRICATED_SUBSTRATE";
    return null;
  }
  if (typeof value === "number" && !Number.isFinite(value)) return "REJECTED_NON_FINITE_VALUE";
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = scanClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if ((key === "canOverrideCpuGate" || key === "virtualSiliconCanOverrideCpuGate") && child !== false) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "autoMergeAllowed" && child !== false) return "REJECTED_AUTO_MERGE_FORBIDDEN";
      if (key === "virtualSiliconEvidenceOnly" && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "conservationResidual" && (!isFiniteNumber(child) || Math.abs(child) > CONSERVATION_TOLERANCE)) {
        return "REJECTED_CONSERVATION_RESIDUAL_NONZERO";
      }
      const hit = scanClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

const EXPECTED_HONESTY: Readonly<Record<string, string | boolean | number>> = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
});

const HONESTY_ROW_LABELS: readonly (readonly [string, string])[] = [
  ["liveExecutionSubstrate", "Live execution substrate"],
  ["gpuTpuStatus", "GPU/TPU"],
  ["rdmaStatus", "RDMA"],
  ["hbmStatus", "HBM"],
  ["virtualSiliconStatus", "Virtual Silicon"],
  ["clusterTierStatus", "Cluster tier"],
  ["globalTierStatus", "Global tier"],
  ["scp4dStatus", "4D-SCP"],
  ["physicalChipStatus", "Physical chip"],
  ["acquisitionGateStatus", "Acquisition gate"],
  ["customerSavingsStatus", "Customer savings"],
  ["realCustomerRunCount", "Real customer runs"],
  ["physicalBoardStatus", "Physical board"],
];

function zeroRunSavingsClaim(scope: Rec): boolean {
  const runs = scope.realCustomerRunCount;
  if (runs !== 0) return false;
  if (scope.achievedSavingsClaimed !== undefined && scope.achievedSavingsClaimed !== false) return true;
  if (scope.customerSavingsStatus !== undefined && scope.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return true;
  if (scope.customerSavingsClaimAllowed !== undefined && scope.customerSavingsClaimAllowed !== false) return true;
  return false;
}

function validateInner(payload: unknown, expected?: FabricStudioExpectedQuery): FabricStudioValidation {
  if (!isRecord(payload)) return reject("REJECTED_MALFORMED_PAYLOAD", "payload is not an object");
  if (payload.ok === false) return reject("REJECTED_MALFORMED_PAYLOAD", "payload is an error response");
  if (payload.contract !== FABRIC_STUDIO_PAYLOAD_CONTRACT || payload.milestone !== "M342") {
    return reject("REJECTED_CONTRACT_MISMATCH", "contract or milestone mismatch");
  }
  if (payload.endpoint !== FABRIC_STUDIO_API_ROUTE) return reject("REJECTED_CONTRACT_MISMATCH", "endpoint mismatch");
  if (payload.readOnly !== true) return reject("REJECTED_NOT_READ_ONLY", "payload is not marked read-only");

  const stage = payload.stage;
  const tier = payload.scaleTier;
  const includeFoundry = payload.includeFoundry;
  if (!isStage(stage)) return reject("REJECTED_INVALID_STAGE", "stage missing or invalid");
  if (!isTier(tier)) return reject("REJECTED_INVALID_SCALE_TIER", "scale tier missing or invalid");
  if (typeof includeFoundry !== "boolean") return reject("REJECTED_INVALID_INCLUDE_FOUNDRY", "includeFoundry missing or invalid");
  if (expected !== undefined) {
    if (expected.stage !== undefined && expected.stage !== stage) return reject("REJECTED_QUERY_MISMATCH", "stage differs from request");
    if (expected.scaleTier !== undefined && expected.scaleTier !== tier) return reject("REJECTED_QUERY_MISMATCH", "scale tier differs from request");
    if (expected.includeFoundry !== undefined && expected.includeFoundry !== includeFoundry) {
      return reject("REJECTED_QUERY_MISMATCH", "foundry flag differs from request");
    }
  }
  const expectedStatus = tier === "CELL" ? "CPU_LIVE_SINGLE_HOST" : "SIMULATION_ONLY";
  if (payload.scaleTierExecutionStatus !== expectedStatus) {
    return reject("REJECTED_SCALE_TIER_STATUS_MISMATCH", "scale tier execution status inconsistent");
  }

  const claims = scanClaims(payload, 0);
  if (claims !== null) return reject(claims, "forbidden claim or non-conserving residual");

  const honesty = payload.honestyBoundaries;
  if (!isRecord(honesty)) return reject("REJECTED_HONESTY_BOUNDARY_MISSING", "honesty boundaries missing");
  for (const key of Object.keys(EXPECTED_HONESTY)) {
    if (!(key in honesty)) return reject("REJECTED_HONESTY_BOUNDARY_MISSING", "honesty boundary missing: " + key);
    if (honesty[key] !== EXPECTED_HONESTY[key]) return reject("REJECTED_HONESTY_BOUNDARY_INVALID", "honesty boundary invalid: " + key);
  }
  if (typeof payload.honestyFooter !== "string" || !payload.honestyFooter.includes("needs real board")) {
    return reject("REJECTED_HONESTY_BOUNDARY_MISSING", "honesty footer missing");
  }

  for (const key of ["payloadSha256", "m342DistributedFabricStudioApiManifestSha256"]) {
    const v = payload[key];
    if (typeof v !== "string" || !HEX64.test(v)) return reject("REJECTED_SEAL_MALFORMED", key + " malformed");
  }

  const summary = payload.liveCpuFabricSummary;
  if (!isRecord(summary)) return reject("REJECTED_MALFORMED_PAYLOAD", "live CPU fabric summary missing");
  if (summary.requestedScaleTier !== tier || summary.liveEvidenceScaleTier !== "CELL") {
    return reject("REJECTED_QUERY_MISMATCH", "live summary scale tier inconsistent");
  }
  const ledger = summary.ledger;
  if (!isRecord(ledger)) return reject("REJECTED_MALFORMED_PAYLOAD", "ledger missing");
  if (ledger.provenance !== "CPU_LIVE" || ledger.scaleTier !== "CELL") {
    return reject("REJECTED_LEDGER_NOT_CPU_LIVE", "ledger is not the CPU_LIVE cell reference");
  }
  const breakdown = ledger.costBreakdown;
  if (!isRecord(breakdown)) return reject("REJECTED_MALFORMED_PAYLOAD", "cost breakdown missing");
  const costs: Record<FabricCostTerm, number> = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  let sum = 0;
  for (const term of FABRIC_COST_TERMS) {
    const v = breakdown[term + "CostUnits"];
    if (!isFiniteNumber(v) || v < 0) return reject("REJECTED_NON_FINITE_VALUE", term + " cost invalid");
    costs[term] = v;
    sum += v;
  }
  if (!isFiniteNumber(ledger.totalCostUnits) || ledger.totalCostUnits <= 0) return reject("REJECTED_NON_FINITE_VALUE", "total cost invalid");
  if (!isFiniteNumber(ledger.verifiedUsefulComputation) || ledger.verifiedUsefulComputation < 0) {
    return reject("REJECTED_NON_FINITE_VALUE", "verified useful computation invalid");
  }
  if (!isFiniteNumber(ledger.systemValue)) return reject("REJECTED_NON_FINITE_VALUE", "system value invalid");
  const residual = Math.abs(sum - ledger.totalCostUnits);
  if (!Number.isFinite(residual) || residual > CONSERVATION_TOLERANCE) {
    return reject("REJECTED_CONSERVATION_RESIDUAL_NONZERO", "five cost terms do not conserve the declared total");
  }
  if (Math.abs(ledger.verifiedUsefulComputation / ledger.totalCostUnits - ledger.systemValue) > 1e-9) {
    return reject("REJECTED_VALUE_MISMATCH", "system value does not equal verified computation over total cost");
  }
  if (ledger.measurementStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS", "ledger measurement status is not unmeasured");
  }

  const partitioned = summary.partitionedExecution;
  const sweep = summary.partitionSweep;
  if (!isRecord(partitioned) || !isRecord(sweep)) return reject("REJECTED_MALFORMED_PAYLOAD", "partition evidence missing");
  if (partitioned.allParityVerified !== true || sweep.allParityVerified !== true) {
    return reject("REJECTED_PARITY_UNCONFIRMED", "CPU_LIVE output parity not confirmed");
  }
  if (!Array.isArray(sweep.rows) || sweep.rows.length === 0) return reject("REJECTED_MALFORMED_PAYLOAD", "partition sweep rows missing");
  const sweepRows: FabricStudioSweepRowView[] = [];
  for (const row of sweep.rows) {
    if (!isRecord(row)) return reject("REJECTED_MALFORMED_PAYLOAD", "sweep row malformed");
    if (typeof row.mode !== "string" || !isFiniteNumber(row.partitionCount) || !isFiniteNumber(row.structuralSystemValue) || !isFiniteNumber(row.overheadCostUnits)) {
      return reject("REJECTED_NON_FINITE_VALUE", "sweep row values invalid");
    }
    if (row.parityVerified !== true) return reject("REJECTED_PARITY_UNCONFIRMED", "sweep row parity not confirmed");
    sweepRows.push({
      mode: row.mode,
      partitionCount: row.partitionCount,
      structuralSystemValue: row.structuralSystemValue,
      overheadCostUnits: row.overheadCostUnits,
    });
  }

  const gate = summary.acceptanceGate;
  if (!isRecord(gate)) return reject("REJECTED_MALFORMED_PAYLOAD", "acceptance gate missing");
  if (typeof gate.status !== "string" || typeof gate.realCustomerRunCount !== "number") {
    return reject("REJECTED_MALFORMED_PAYLOAD", "acceptance gate status missing");
  }
  if (zeroRunSavingsClaim(gate)) return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS", "gate claims savings with zero customer runs");
  if (gate.realCustomerRunCount === 0 && gate.accepted !== false) {
    return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS", "gate accepted with zero customer runs");
  }

  let foundry: FabricStudioFoundryView | null = null;
  const foundryRaw = payload.foundryEvidence;
  if (includeFoundry) {
    if (!isRecord(foundryRaw)) return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "foundry evidence missing");
    if (foundryRaw.provenance !== "SIMULATION_ONLY" || foundryRaw.evidenceOnly !== true || foundryRaw.canOverrideCpuGate !== false) {
      return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "foundry evidence is not contained SIMULATION_ONLY evidence");
    }
    if (foundryRaw.scaleTier !== tier) return reject("REJECTED_QUERY_MISMATCH", "foundry scale tier differs from request");
    if (!Array.isArray(foundryRaw.topologyComparison) || foundryRaw.topologyComparison.length === 0) {
      return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "topology comparison missing");
    }
    const rows: FabricStudioTopologyRowView[] = [];
    for (const row of foundryRaw.topologyComparison) {
      if (!isRecord(row) || typeof row.topology !== "string" || !isFiniteNumber(row.rank) || !isFiniteNumber(row.latencyMs) || !isFiniteNumber(row.congestionFactor)) {
        return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "topology row malformed");
      }
      rows.push({ topology: row.topology, rank: row.rank, latencyMs: row.latencyMs, congestionFactor: row.congestionFactor });
    }
    if (typeof foundryRaw.lowestSimulatedLatencyTopology !== "string" || typeof foundryRaw.collective !== "string" || !isFiniteNumber(foundryRaw.nodeCount)) {
      return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "foundry summary malformed");
    }
    foundry = {
      scaleTier: tier,
      nodeCount: foundryRaw.nodeCount,
      collective: foundryRaw.collective,
      lowestSimulatedLatencyTopology: foundryRaw.lowestSimulatedLatencyTopology,
      rows,
    };
  } else if (foundryRaw !== null) {
    return reject("REJECTED_FOUNDRY_EVIDENCE_INVALID", "foundry evidence present although not requested");
  }

  const frontier = payload.recursiveFrontierSummary;
  if (!isRecord(frontier)) return reject("REJECTED_FRONTIER_INVALID", "recursive frontier summary missing");
  if (frontier.autoMergeAllowed !== false || frontier.noExternalCeilingAssumed !== true) {
    return reject("REJECTED_FRONTIER_INVALID", "frontier governance flags invalid");
  }
  if (!Array.isArray(frontier.progression) || frontier.progression.length === 0) return reject("REJECTED_FRONTIER_INVALID", "progression missing");
  const progression: FabricStudioFrontierStateView[] = [];
  for (const s of frontier.progression) {
    if (!isRecord(s) || typeof s.stateId !== "string" || typeof s.mutationApplied !== "string" || !isFiniteNumber(s.structuralSystemValue)) {
      return reject("REJECTED_FRONTIER_INVALID", "progression state malformed");
    }
    progression.push({ stateId: s.stateId, mutationApplied: s.mutationApplied, structuralSystemValue: s.structuralSystemValue });
  }
  if (
    typeof frontier.progressionLabel !== "string" ||
    typeof frontier.frontierStateId !== "string" ||
    !isFiniteNumber(frontier.remainingUnexploredNeighborhoods) ||
    typeof frontier.merkleRootSha256 !== "string" ||
    !HEX64.test(frontier.merkleRootSha256) ||
    !isFiniteNumber(frontier.merkleLinkCount) ||
    !Array.isArray(frontier.advancementContractStages)
  ) {
    return reject("REJECTED_FRONTIER_INVALID", "frontier summary malformed");
  }
  const stages: string[] = [];
  for (const s of frontier.advancementContractStages) {
    if (typeof s !== "string") return reject("REJECTED_FRONTIER_INVALID", "advancement stage malformed");
    stages.push(s);
  }

  const pilot = payload.commercialPilotScope;
  if (!isRecord(pilot)) return reject("REJECTED_PILOT_SCOPE_INVALID", "commercial pilot scope missing");
  if (pilot.stage !== stage) return reject("REJECTED_QUERY_MISMATCH", "pilot stage differs from request");
  if (typeof pilot.verticalStageLabel !== "string" || typeof pilot.readinessStatus !== "string") {
    return reject("REJECTED_PILOT_SCOPE_INVALID", "pilot scope malformed");
  }
  if (typeof pilot.realCustomerRunCount !== "number") return reject("REJECTED_PILOT_SCOPE_INVALID", "pilot run count missing");
  if (zeroRunSavingsClaim(pilot)) return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUNS", "pilot claims savings with zero customer runs");

  const honestyRows: (readonly [string, string])[] = HONESTY_ROW_LABELS.map(([key, label]) => [label, String(honesty[key])] as const);

  return {
    ok: true,
    view: {
      stage,
      scaleTier: tier,
      includeFoundry,
      scaleTierExecutionStatus: expectedStatus,
      pilotStageLabel: pilot.verticalStageLabel,
      pilotReadiness: pilot.readinessStatus,
      ledger: {
        provenance: "CPU_LIVE",
        verifiedUsefulComputation: ledger.verifiedUsefulComputation,
        costs,
        totalCostUnits: ledger.totalCostUnits,
        conservationResidual: residual,
        systemValue: ledger.systemValue,
      },
      sweepRows,
      sweepHighlight: typeof sweep.highlight === "string" ? sweep.highlight : "",
      acceptanceStatus: gate.status,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      realCustomerRunCount: pilot.realCustomerRunCount,
      foundry,
      progressionLabel: frontier.progressionLabel,
      progression,
      frontierStateId: frontier.frontierStateId,
      remainingUnexploredNeighborhoods: frontier.remainingUnexploredNeighborhoods,
      merkleRootSha256: frontier.merkleRootSha256,
      merkleLinkCount: frontier.merkleLinkCount,
      advancementContractStages: stages,
      honestyRows,
    },
  };
}

/** Pure, fail-closed validator for the M342 Distributed Fabric Studio payload. Never throws. */
export function validateDistributedFabricStudioPayload(
  payload: unknown,
  expected?: FabricStudioExpectedQuery,
): FabricStudioValidation {
  try {
    return validateInner(payload, expected);
  } catch {
    return reject("REJECTED_MALFORMED_PAYLOAD", "payload could not be read");
  }
}

export function distributedFabricStudioApiUrl(
  stage: FabricStudioStage,
  scaleTier: FabricStudioScaleTier,
  includeFoundry: boolean,
): string {
  return (
    FABRIC_STUDIO_API_ROUTE +
    "?stage=" + stage +
    "&scaleTier=" + scaleTier +
    "&includeFoundry=" + (includeFoundry ? "true" : "false")
  );
}

export type FabricStudioRead =
  | { readonly ok: true; readonly view: FabricStudioView }
  | { readonly ok: false; readonly message: typeof FABRIC_STUDIO_UNAVAILABLE_TITLE };

export function readDistributedFabricStudioApiResponse(
  httpOk: boolean,
  body: unknown,
  expected?: FabricStudioExpectedQuery,
): FabricStudioRead {
  if (!httpOk) return { ok: false, message: FABRIC_STUDIO_UNAVAILABLE_TITLE };
  const v = validateDistributedFabricStudioPayload(body, expected);
  if (!v.ok) return { ok: false, message: FABRIC_STUDIO_UNAVAILABLE_TITLE };
  return { ok: true, view: v.view };
}

function fmt(value: number, digits = 2): string {
  return value.toFixed(digits);
}

function UnavailableBanner() {
  return (
    <section
      data-fabric-studio
      data-fabric-studio-state="unavailable"
      aria-label={FABRIC_STUDIO_SECTION_LABEL}
      className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <div
        data-fabric-studio-banner="unavailable"
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{FABRIC_STUDIO_UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{FABRIC_STUDIO_UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export interface DistributedFabricStudioFrameProps {
  readonly status: "loading" | "ready" | "unavailable";
  readonly view: FabricStudioView | null;
  readonly stage: FabricStudioStage;
  readonly scaleTier: FabricStudioScaleTier;
  readonly includeFoundry: boolean;
  readonly activeTab?: FabricStudioTab;
  readonly defaultHonestyExpanded?: boolean;
  readonly onStageChange?: (stage: FabricStudioStage) => void;
  readonly onScaleTierChange?: (tier: FabricStudioScaleTier) => void;
  readonly onIncludeFoundryChange?: (include: boolean) => void;
}

const PILL = "rounded-full border px-3 py-1 text-xs font-medium transition-colors";
const PILL_ON = PILL + " border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900";
const PILL_OFF = PILL + " border-slate-200 text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:text-slate-300";
const CARD = "rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800";

export function DistributedFabricStudioFrame(props: DistributedFabricStudioFrameProps) {
  const { status, view, stage, scaleTier, includeFoundry } = props;
  const [tab, setTab] = useState<FabricStudioTab>(props.activeTab ?? "value_ledger");
  const [honestyExpanded, setHonestyExpanded] = useState<boolean>(props.defaultHonestyExpanded === true);

  if (status === "unavailable") return <UnavailableBanner />;

  const ready = status === "ready" && view !== null;

  return (
    <section
      data-fabric-studio
      data-fabric-studio-state={ready ? "ready" : "loading"}
      data-fabric-studio-tab={tab}
      aria-label={FABRIC_STUDIO_SECTION_LABEL}
      className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
    >
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FABRIC_STUDIO_EYEBROW}</p>
        <h2 className="text-xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{FABRIC_STUDIO_HEADLINE}</h2>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FABRIC_STUDIO_SUBLINE}</p>
      </header>

      <div role="tablist" aria-label="Distributed fabric studio views" className="flex flex-wrap gap-2">
        {FABRIC_STUDIO_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            data-fabric-studio-tab-button={t}
            aria-selected={tab === t ? "true" : "false"}
            onClick={() => setTab(t)}
            className={tab === t ? PILL_ON : PILL_OFF}
          >
            {FABRIC_STUDIO_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
        <div role="group" aria-label="Commercial stage" className="flex flex-wrap gap-2">
          {FABRIC_STUDIO_STAGES.map((s) => (
            <button
              key={s}
              type="button"
              data-fabric-studio-stage={s}
              aria-pressed={stage === s ? "true" : "false"}
              onClick={() => props.onStageChange?.(s)}
              className={stage === s ? PILL_ON : PILL_OFF}
            >
              {FABRIC_STUDIO_STAGE_LABELS[s]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Scale tier" className="flex flex-wrap gap-2">
          {FABRIC_STUDIO_SCALE_TIERS.map((t) => (
            <button
              key={t}
              type="button"
              data-fabric-studio-scale={t}
              aria-pressed={scaleTier === t ? "true" : "false"}
              onClick={() => props.onScaleTierChange?.(t)}
              className={scaleTier === t ? PILL_ON : PILL_OFF}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          role="switch"
          data-fabric-studio-foundry-toggle
          aria-checked={includeFoundry ? "true" : "false"}
          onClick={() => props.onIncludeFoundryChange?.(!includeFoundry)}
          className={includeFoundry ? PILL_ON : PILL_OFF}
        >
          {FOUNDRY_TOGGLE_LABEL}
        </button>
      </div>

      {!ready || view === null ? (
        <p data-fabric-studio-loading role="status" className="text-sm text-slate-500 dark:text-slate-400">
          {FABRIC_STUDIO_LOADING_TEXT}
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <span data-fabric-studio-pill="substrate" className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              CPU_LIVE · {view.scaleTierExecutionStatus === "CPU_LIVE_SINGLE_HOST" ? "single-host live evidence" : "tier modeled, live evidence at CELL"}
            </span>
            <span data-fabric-studio-pill="savings" className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              Customer savings {view.customerSavingsStatus}
            </span>
          </div>

          {tab === "value_ledger" ? (
            <div data-fabric-studio-panel="value_ledger" role="tabpanel" className="space-y-4">
              <p className="font-mono text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
              </p>
              <dl className="grid gap-4 sm:grid-cols-3">
                <div className={CARD}>
                  <dt className="text-xs text-slate-500">System value (example reference)</dt>
                  <dd data-fabric-studio-system-value className="mt-1 text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{fmt(view.ledger.systemValue)}</dd>
                </div>
                <div className={CARD}>
                  <dt className="text-xs text-slate-500">Five cost terms</dt>
                  <dd className="mt-1 text-lg font-medium text-slate-900 dark:text-slate-50">Conserved · total {fmt(view.ledger.totalCostUnits, 0)}</dd>
                </div>
                <div className={CARD}>
                  <dt className="text-xs text-slate-500">Customer acceptance</dt>
                  <dd data-fabric-studio-acceptance className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-50">{view.acceptanceStatus}</dd>
                </div>
              </dl>
              <ul className="grid gap-2 sm:grid-cols-5">
                {FABRIC_COST_TERMS.map((term) => (
                  <li key={term} data-fabric-studio-cost-term={term} className="rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/40">
                    <span className="block capitalize text-slate-500">{term}</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{fmt(view.ledger.costs[term], 0)}</span>
                  </li>
                ))}
              </ul>
              <div className={CARD}>
                <p className="text-xs font-medium text-slate-500">CPU_LIVE partition sweep (structural ledger)</p>
                <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                  {view.sweepRows.map((r) => (
                    <li key={r.mode + "-" + String(r.partitionCount)} data-fabric-studio-sweep-row={r.mode}>
                      {r.mode} · P={r.partitionCount} · structural value {fmt(r.structuralSystemValue, 4)} · overhead {fmt(r.overheadCostUnits, 0)}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-slate-500">
                {view.pilotStageLabel} · {view.pilotReadiness}
              </p>
            </div>
          ) : null}

          {tab === "foundry_topologies" ? (
            <div data-fabric-studio-panel="foundry_topologies" role="tabpanel" className="space-y-4">
              <p data-fabric-studio-foundry-badge className="inline-block rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                SIMULATION_ONLY · Evidence Only · cannot override the CPU_LIVE gate
              </p>
              {view.foundry === null ? (
                <p className="text-sm text-slate-500">Virtual Silicon Foundry evidence is not included for this view.</p>
              ) : (
                <div className={CARD}>
                  <p className="text-xs text-slate-500">
                    Simulated {view.foundry.collective} across {view.foundry.nodeCount} nodes at {view.foundry.scaleTier}. Lowest simulated latency: {view.foundry.lowestSimulatedLatencyTopology}.
                  </p>
                  <ul className="mt-3 space-y-1 text-xs">
                    {view.foundry.rows.map((r) => (
                      <li key={r.topology} data-fabric-studio-topology={r.topology} className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{r.rank}. {r.topology}</span>
                        <span>simulated latency {fmt(r.latencyMs)} ms · congestion {fmt(r.congestionFactor)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}

          {tab === "recursive_frontier" ? (
            <div data-fabric-studio-panel="recursive_frontier" role="tabpanel" className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Recursive self() progression {view.progressionLabel} · frontier {view.frontierStateId} · open neighborhoods remaining {view.remainingUnexploredNeighborhoods}
              </p>
              <ol className="space-y-1 text-xs">
                {view.progression.map((s) => (
                  <li key={s.stateId} data-fabric-studio-frontier-state={s.stateId} className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-100">{s.stateId}</span>
                    <span className="text-slate-500">{s.mutationApplied}</span>
                    <span>structural value {fmt(s.structuralSystemValue, 4)}</span>
                  </li>
                ))}
              </ol>
              <div className={CARD + " text-xs"}>
                <p className="text-slate-500">Merkle lineage root ({view.merkleLinkCount} links)</p>
                <p className="mt-1 break-all font-mono text-slate-700 dark:text-slate-200">{view.merkleRootSha256}</p>
                <p className="mt-2 text-slate-500">Advancement contract: {view.advancementContractStages.join(" → ")} · human review required · auto-merge not allowed</p>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-fabric-studio-honesty-toggle
          aria-expanded={honestyExpanded ? "true" : "false"}
          aria-controls="fabric-studio-honesty-drawer"
          onClick={() => setHonestyExpanded(!honestyExpanded)}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          <span>{HONESTY_DRAWER_LABEL}</span>
          <span aria-hidden="true">{honestyExpanded ? "−" : "+"}</span>
        </button>
        {honestyExpanded ? (
          <div id="fabric-studio-honesty-drawer" data-fabric-studio-honesty-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            {ready && view !== null ? (
              <dl className="space-y-1 text-xs">
                {view.honestyRows.map(([label, value]) => (
                  <div key={label} data-fabric-studio-honesty-row={label} className="flex flex-wrap justify-between gap-2">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-100">{value}</dd>
                  </div>
                ))}
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-slate-500">Virtual Silicon override of CPU gate</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">canOverrideCpuGate: false</dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-slate-500">Honesty boundaries appear once the studio record is confirmed.</p>
            )}
          </div>
        ) : null}
      </div>

      <p data-fabric-studio-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
        {FABRIC_STUDIO_HONESTY_FOOTER}
      </p>
    </section>
  );
}

export function DistributedFabricStudioMount() {
  const [stage, setStage] = useState<FabricStudioStage>("stage_1_compute_silicon");
  const [scaleTier, setScaleTier] = useState<FabricStudioScaleTier>("CELL");
  const [includeFoundry, setIncludeFoundry] = useState<boolean>(true);
  const [view, setView] = useState<FabricStudioView | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(distributedFabricStudioApiUrl(stage, scaleTier, includeFoundry), {
          cache: "no-store",
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readDistributedFabricStudioApiResponse(res.ok, body, { stage, scaleTier, includeFoundry });
        if (!read.ok) {
          setView(null);
          setStatus("unavailable");
        } else {
          setView(read.view);
          setStatus("ready");
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        setView(null);
        setStatus("unavailable");
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [stage, scaleTier, includeFoundry]);

  return (
    <DistributedFabricStudioFrame
      status={status}
      view={view}
      stage={stage}
      scaleTier={scaleTier}
      includeFoundry={includeFoundry}
      onStageChange={setStage}
      onScaleTierChange={setScaleTier}
      onIncludeFoundryChange={setIncludeFoundry}
    />
  );
}

export default isolateWorkbenchPanel(DistributedFabricStudioMount);
