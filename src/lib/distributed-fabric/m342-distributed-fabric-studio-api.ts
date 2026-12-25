/**
 * M342 Commercial Distributed Pilot Scoping & Agent-Native Fabric Studio API
 * (aethel.distributed-fabric.m342-distributed-fabric-studio-api/1).
 * PR 15 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout.
 *
 * Serves a deterministic, read-only, fail-closed JSON snapshot for autonomous agents and the
 * Pass 4 UI panels: Stage 1-3 commercial distributed pilot scoping, the 5-term system-level
 * Value ledger, the CPU_LIVE partition sweep (cold_spawn vs warm_pool), the fail-closed
 * distributed acceptance gate status, optional SIMULATION_ONLY Virtual Silicon Foundry
 * topology evidence, and the open-ended recursive self() frontier summary.
 *
 * Merge-order safety: imports ONLY modules already landed on origin/main
 * (M328, M329, M330, M332, M334, M318). M338/M340/M341 are summarized from their recorded,
 * deterministic structural results and are never imported.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
 * RDMA NOT_AVAILABLE. HBM NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only,
 * never overrides the CPU_LIVE gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED.
 * Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 * Physical board remains "needs real board".
 */
import { createHash } from "node:crypto";
import {
  M328_FORMULA,
  buildM328SystemValueLedgerReport,
  type FabricCostBreakdown,
  type FabricCostShares,
} from "./m328-system-value-ledger";
import { buildM329CpuLivePartitionedAdapterReport } from "./m329-cpu-live-partitioned-adapter";
import { buildM330LiveCommCoordProfilerReport, type M330Mode } from "./m330-live-comm-coord-profiler";
import {
  M332_ACCEPTANCE_CRITERION,
  buildM332DistributedAcceptanceGateReport,
} from "./m332-distributed-acceptance-gate";
import {
  buildM334CollectiveCongestionReport,
  type CollectiveId,
  type FabricTopologyId,
} from "./m334-collective-congestion-sim";
import {
  M318_FRONT_PAGE_OWNER,
  M318_REFERENCE_INPUTS,
  buildPilotScopeContract,
  type PilotVertical,
} from "../product-studio/commercial-pilot-scoping-engine";

export const M342_CONTRACT = "aethel.distributed-fabric.m342-distributed-fabric-studio-api/1" as const;
export const M342_MILESTONE = "M342" as const;
export const M342_PR_POSITION = "PR 15 of 20 (M328-M347 Distributed Compute Fabric)" as const;
export const M342_ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const M342_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M342_MERKLE_ROOT_SHA256 = "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d" as const;
export const M342_ENDPOINT = "/api/v1/orchestrator/distributed-fabric-studio" as const;

export type FabricStudioStage =
  | "stage_1_compute_silicon"
  | "stage_2_telemetry_governance"
  | "stage_3_physical_ai_robotics";
export type FabricStudioScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

export const M342_STAGES: readonly FabricStudioStage[] = [
  "stage_1_compute_silicon",
  "stage_2_telemetry_governance",
  "stage_3_physical_ai_robotics",
];
export const M342_SCALE_TIERS: readonly FabricStudioScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
export const M342_QUERY_KEYS: readonly string[] = ["stage", "scaleTier", "includeFoundry"];

export interface FabricStudioQuery {
  stage: FabricStudioStage;
  scaleTier: FabricStudioScaleTier;
  includeFoundry: boolean;
}

export type FabricStudioQueryRejectionCode =
  | "REJECTED_UNKNOWN_QUERY_PARAM"
  | "REJECTED_DUPLICATE_QUERY_PARAM"
  | "REJECTED_INVALID_STAGE"
  | "REJECTED_INVALID_SCALE_TIER"
  | "REJECTED_INVALID_INCLUDE_FOUNDRY";

export type FabricStudioQueryResult =
  | { ok: true; query: FabricStudioQuery }
  | {
      ok: false;
      error: "INVALID_QUERY_PARAM";
      rejectionCodes: FabricStudioQueryRejectionCode[];
      rejectedParams: string[];
      allowed: {
        stage: readonly FabricStudioStage[];
        scaleTier: readonly FabricStudioScaleTier[];
        includeFoundry: readonly ["true", "false"];
      };
    };

function isStage(v: string): v is FabricStudioStage {
  return (M342_STAGES as readonly string[]).includes(v);
}
function isTier(v: string): v is FabricStudioScaleTier {
  return (M342_SCALE_TIERS as readonly string[]).includes(v);
}

/** Fail-closed query parser: unknown keys, duplicates, and invalid values are all rejected. */
export function parseFabricStudioQuery(searchParams: URLSearchParams): FabricStudioQueryResult {
  const codes: FabricStudioQueryRejectionCode[] = [];
  const rejected: string[] = [];
  const add = (code: FabricStudioQueryRejectionCode, param: string): void => {
    if (!codes.includes(code)) codes.push(code);
    if (!rejected.includes(param)) rejected.push(param);
  };
  const seen = new Set<string>();
  for (const key of searchParams.keys()) {
    if (!M342_QUERY_KEYS.includes(key)) add("REJECTED_UNKNOWN_QUERY_PARAM", key);
    if (seen.has(key)) add("REJECTED_DUPLICATE_QUERY_PARAM", key);
    seen.add(key);
  }
  const stageRaw = searchParams.get("stage");
  const tierRaw = searchParams.get("scaleTier");
  const foundryRaw = searchParams.get("includeFoundry");
  let stage: FabricStudioStage = "stage_1_compute_silicon";
  let scaleTier: FabricStudioScaleTier = "CELL";
  let includeFoundry = true;
  if (stageRaw !== null) {
    if (isStage(stageRaw)) stage = stageRaw;
    else add("REJECTED_INVALID_STAGE", "stage");
  }
  if (tierRaw !== null) {
    if (isTier(tierRaw)) scaleTier = tierRaw;
    else add("REJECTED_INVALID_SCALE_TIER", "scaleTier");
  }
  if (foundryRaw !== null) {
    if (foundryRaw === "true") includeFoundry = true;
    else if (foundryRaw === "false") includeFoundry = false;
    else add("REJECTED_INVALID_INCLUDE_FOUNDRY", "includeFoundry");
  }
  if (codes.length > 0) {
    return {
      ok: false,
      error: "INVALID_QUERY_PARAM",
      rejectionCodes: codes,
      rejectedParams: rejected,
      allowed: { stage: M342_STAGES, scaleTier: M342_SCALE_TIERS, includeFoundry: ["true", "false"] },
    };
  }
  return { ok: true, query: { stage, scaleTier, includeFoundry } };
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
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

function round12(n: number): number {
  return Math.round(n * 1e12) / 1e12;
}

// ---------------------------------------------------------------------------
// Honesty boundaries
// ---------------------------------------------------------------------------

export interface M342HonestyBoundaries {
  liveExecutionSubstrate: "CPU_LIVE";
  cpuSoleLiveCustomerExecutionSubstrate: true;
  gpuTpuStatus: "NOT_AVAILABLE";
  rdmaStatus: "NOT_AVAILABLE";
  hbmStatus: "NOT_AVAILABLE";
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT";
  virtualSiliconStatus: "SIMULATION_ONLY";
  virtualSiliconEvidenceOnly: true;
  virtualSiliconCanOverrideCpuGate: false;
  clusterTierStatus: "SIMULATION_ONLY";
  globalTierStatus: "SIMULATION_ONLY";
  scp4dStatus: "STUB_ONLY";
  physicalChipStatus: "NOT_ESTABLISHED";
  acquisitionGateStatus: "LOCKED (0 of 5)";
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  realCustomerRunCount: 0;
  paidConversionCount: 0;
  physicalBoardStatus: "needs real board";
}

export const M342_HONESTY_BOUNDARIES: M342HonestyBoundaries = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT",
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

export const M342_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. HBM NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, never overrides the CPU_LIVE gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Live CPU fabric summary (M328 + M329 + M330 + M332, all on origin/main)
// ---------------------------------------------------------------------------

interface LiveFabricCore {
  ledger: {
    source: "M328_SYSTEM_VALUE_LEDGER";
    entryId: string;
    ledgerLabel: string;
    provenance: "CPU_LIVE";
    scaleTier: "CELL";
    verifiedUsefulComputation: number;
    costBreakdown: FabricCostBreakdown;
    totalCostUnits: number;
    conservationResidual: number;
    systemValue: number;
    costShares: FabricCostShares;
    dominantCostComponent: string;
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  };
  referenceLedgerEntries: Array<{
    entryId: string;
    provenance: string;
    scaleTier: string;
    systemValue: number;
    conservationResidual: number;
    evidenceOnly: boolean;
  }>;
  partitionedExecution: {
    source: "M329_CPU_LIVE_PARTITIONED_ADAPTER";
    m329ManifestSha256: string;
    realCpuLiveRunCount: number;
    allParityVerified: boolean;
    allWorkersTerminatedCleanly: boolean;
    transportKind: string;
    runs: Array<{
      workloadId: string;
      partitionCount: number;
      parityVerified: boolean;
      structuralSystemValue: number;
      conservationResidual: number;
    }>;
  };
  partitionSweep: {
    source: "M330_LIVE_COMM_COORD_PROFILER";
    m330ManifestSha256: string;
    partitionCounts: number[];
    realCpuLiveRunCount: number;
    allParityVerified: boolean;
    ledgerKind: "DETERMINISTIC_STRUCTURAL";
    liveWallClockTelemetryExcluded: true;
    liveWallClockNote: string;
    rows: Array<{
      mode: M330Mode;
      partitionCount: number;
      parityVerified: boolean;
      workerLifecycleCount: number;
      overheadCostUnits: number;
      structuralSystemValue: number;
      conservationResidual: number;
    }>;
    warmPoolOverheadCostUnitsAtMaxPartitions: number;
    coldSpawnOverheadCostUnitsAtMaxPartitions: number;
    highlight: string;
  };
  acceptanceGate: {
    source: "M332_DISTRIBUTED_ACCEPTANCE_GATE";
    m332ManifestSha256: string;
    evaluationScope: "PRODUCTION_CUSTOMER_ACCEPTANCE";
    status: string;
    accepted: boolean;
    checkCount: number;
    failedCheckIds: string[];
    rejectionCodes: string[];
    realCustomerRunCount: 0;
    paidConversionCount: 0;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    customerSavingsClaimAllowed: false;
    virtualSiliconCanOverrideCpuGate: false;
    exampleReferenceCaseStatus: string;
    exampleReferenceCaseLabel: string;
  };
  upstreamManifests: {
    m328SystemValueLedgerManifestSha256: string;
    m329CpuLiveAdapterManifestSha256: string;
    m330LiveCommCoordManifestSha256: string;
    m332DistributedAcceptanceGateManifestSha256: string;
  };
}

let liveCorePromise: Promise<LiveFabricCore> | null = null;

async function computeLiveCore(): Promise<LiveFabricCore> {
  const m328 = buildM328SystemValueLedgerReport();
  const m329 = (await buildM329CpuLivePartitionedAdapterReport()).report;
  const m330 = (await buildM330LiveCommCoordProfilerReport()).report;
  const m332 = buildM332DistributedAcceptanceGateReport();

  const cell = m328.referenceEntries.find((e) => e.provenance === "CPU_LIVE" && e.scaleTier === "CELL" && e.entryId.includes("optimized"))
    ?? m328.referenceEntries.find((e) => e.provenance === "CPU_LIVE" && e.scaleTier === "CELL");
  if (!cell) throw new Error("M342: CPU_LIVE CELL reference ledger entry missing");

  const rows = m330.structuralRuns.map((r) => ({
    mode: r.mode,
    partitionCount: r.partitionCount,
    parityVerified: r.parityVerified && r.outputSha256 === r.referenceSha256,
    workerLifecycleCount: r.structuralProfile.workerLifecycleCount,
    overheadCostUnits: r.structuralLedger.costBreakdown.overheadCostUnits,
    structuralSystemValue: r.structuralLedger.systemValue,
    conservationResidual: r.structuralLedger.conservationResidual,
  }));
  const maxP = Math.max(...m330.partitionCounts);
  const warmMax = rows.find((r) => r.mode === "warm_pool" && r.partitionCount === maxP);
  const coldMax = rows.find((r) => r.mode === "cold_spawn" && r.partitionCount === maxP);
  const prod = m332.productionCustomerStatus;

  return {
    ledger: {
      source: "M328_SYSTEM_VALUE_LEDGER",
      entryId: cell.entryId,
      ledgerLabel: cell.ledgerLabel,
      provenance: "CPU_LIVE",
      scaleTier: "CELL",
      verifiedUsefulComputation: cell.verifiedUsefulComputation,
      costBreakdown: { ...cell.costBreakdown },
      totalCostUnits: cell.totalCostUnits,
      conservationResidual: cell.conservationResidual,
      systemValue: cell.systemValue,
      costShares: { ...cell.costShares },
      dominantCostComponent: cell.dominantCostComponent,
      measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    },
    referenceLedgerEntries: m328.referenceEntries.map((e) => ({
      entryId: e.entryId,
      provenance: e.provenance,
      scaleTier: e.scaleTier,
      systemValue: e.systemValue,
      conservationResidual: e.conservationResidual,
      evidenceOnly: e.evidenceOnly,
    })),
    partitionedExecution: {
      source: "M329_CPU_LIVE_PARTITIONED_ADAPTER",
      m329ManifestSha256: m329.m329CpuLiveAdapterManifestSha256,
      realCpuLiveRunCount: m329.realCpuLiveRunCount,
      allParityVerified: m329.allParityVerified,
      allWorkersTerminatedCleanly: m329.allWorkersTerminatedCleanly,
      transportKind: m329.transportKind,
      runs: m329.structuralRuns.map((r) => ({
        workloadId: r.workloadId,
        partitionCount: r.partitionCount,
        parityVerified: r.parityVerified && r.outputSha256 === r.referenceSha256,
        structuralSystemValue: r.structuralLedger.systemValue,
        conservationResidual: r.structuralLedger.conservationResidual,
      })),
    },
    partitionSweep: {
      source: "M330_LIVE_COMM_COORD_PROFILER",
      m330ManifestSha256: m330.m330LiveCommCoordManifestSha256,
      partitionCounts: [...m330.partitionCounts],
      realCpuLiveRunCount: m330.realCpuLiveRunCount,
      allParityVerified: m330.allParityVerified,
      ledgerKind: "DETERMINISTIC_STRUCTURAL",
      liveWallClockTelemetryExcluded: true,
      liveWallClockNote:
        "Wall-clock speedups vary run to run and are excluded from this deterministic payload; the sweep reports the deterministic structural 5-term ledger of real CPU_LIVE worker_threads runs with SHA-256 output parity.",
      rows,
      warmPoolOverheadCostUnitsAtMaxPartitions: warmMax ? warmMax.overheadCostUnits : 0,
      coldSpawnOverheadCostUnitsAtMaxPartitions: coldMax ? coldMax.overheadCostUnits : 0,
      highlight:
        "warm_pool removes per-run worker spawn/teardown overhead (structural overhead " +
        (warmMax ? warmMax.overheadCostUnits : 0) +
        " units at P=" +
        maxP +
        ") versus cold_spawn (" +
        (coldMax ? coldMax.overheadCostUnits : 0) +
        " units at P=" +
        maxP +
        ").",
    },
    acceptanceGate: {
      source: "M332_DISTRIBUTED_ACCEPTANCE_GATE",
      m332ManifestSha256: m332.m332DistributedAcceptanceGateManifestSha256,
      evaluationScope: "PRODUCTION_CUSTOMER_ACCEPTANCE",
      status: prod.status,
      accepted: prod.accepted === true,
      checkCount: prod.checks.length,
      failedCheckIds: [...prod.failedCheckIds],
      rejectionCodes: [...prod.rejectionCodes],
      realCustomerRunCount: 0,
      paidConversionCount: 0,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      customerSavingsClaimAllowed: false,
      virtualSiliconCanOverrideCpuGate: false,
      exampleReferenceCaseStatus: m332.exampleReferenceWithoutVirtualSilicon.status,
      exampleReferenceCaseLabel: m332.referenceCaseLabel,
    },
    upstreamManifests: {
      m328SystemValueLedgerManifestSha256: m328.m328SystemValueLedgerManifestSha256,
      m329CpuLiveAdapterManifestSha256: m329.m329CpuLiveAdapterManifestSha256,
      m330LiveCommCoordManifestSha256: m330.m330LiveCommCoordManifestSha256,
      m332DistributedAcceptanceGateManifestSha256: m332.m332DistributedAcceptanceGateManifestSha256,
    },
  };
}

function getLiveCore(): Promise<LiveFabricCore> {
  if (!liveCorePromise) {
    liveCorePromise = computeLiveCore().catch((err: unknown) => {
      liveCorePromise = null;
      throw err;
    });
  }
  return liveCorePromise;
}

// ---------------------------------------------------------------------------
// Foundry evidence (M334, SIMULATION_ONLY)
// ---------------------------------------------------------------------------

export interface FoundryTopologyRow {
  topology: FabricTopologyId;
  rank: number;
  latencyMs: number;
  congestionFactor: number;
  stepCount: number;
}

export interface FoundryEvidence {
  source: "M334_COLLECTIVE_CONGESTION_SIM";
  m334ManifestSha256: string;
  provenance: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  cpuLiveAlwaysGoverns: true;
  scaleTier: FabricStudioScaleTier;
  nodeCount: number;
  tierExecutionStatus: "CPU_LIVE_SINGLE_HOST" | "SIMULATION_ONLY";
  collective: "all_reduce";
  topologyComparison: FoundryTopologyRow[];
  lowestSimulatedLatencyTopology: FabricTopologyId;
  rankingsByCollective: Array<{ collective: CollectiveId; lowestSimulatedLatencyTopology: FabricTopologyId }>;
  allowedPipelineStages: readonly ["Proof", "Acceptance"];
  note: string;
}

function buildFoundryEvidence(scaleTier: FabricStudioScaleTier): FoundryEvidence {
  const m334 = buildM334CollectiveCongestionReport();
  const ranking = m334.rankings.find((r) => r.collective === "all_reduce" && r.scaleTier === scaleTier);
  if (!ranking) throw new Error("M342: M334 ranking missing for " + scaleTier);
  return {
    source: "M334_COLLECTIVE_CONGESTION_SIM",
    m334ManifestSha256: m334.m334CollectiveCongestionManifestSha256,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    cpuLiveAlwaysGoverns: true,
    scaleTier,
    nodeCount: m334.tierNodeCounts[scaleTier],
    tierExecutionStatus: scaleTier === "CELL" ? "CPU_LIVE_SINGLE_HOST" : "SIMULATION_ONLY",
    collective: "all_reduce",
    topologyComparison: ranking.rankedByLatency.map((x) => ({
      topology: x.topology,
      rank: x.rank,
      latencyMs: x.latencyMs,
      congestionFactor: x.congestionFactor,
      stepCount: x.stepCount,
    })),
    lowestSimulatedLatencyTopology: ranking.lowestLatencyTopology,
    rankingsByCollective: m334.rankings
      .filter((r) => r.scaleTier === scaleTier)
      .map((r) => ({ collective: r.collective, lowestSimulatedLatencyTopology: r.lowestLatencyTopology })),
    allowedPipelineStages: ["Proof", "Acceptance"],
    note: "Virtual Silicon Foundry topology evidence is simulated, added evidence only, and can never satisfy or override the CPU_LIVE acceptance gate.",
  };
}

// ---------------------------------------------------------------------------
// Recursive frontier summary (recorded deterministic M338/M340/M341 results)
// ---------------------------------------------------------------------------

export interface RecursiveFrontierSummary {
  sourceMilestones: readonly ["M338", "M340", "M341"];
  sourceNote: string;
  progressionLabel: "S_0 -> S_5";
  progression: Array<{ stateId: string; mutationApplied: string; structuralSystemValue: number }>;
  baselineStructuralSystemValue: number;
  frontierStateId: "S_5";
  frontierStructuralSystemValue: number;
  strictlyMonotone: true;
  rollbackVerified: true;
  remainingUnexploredNeighborhoods: number;
  openEndedGrammarExtensible: true;
  noExternalCeilingAssumed: true;
  merkleRootSha256: typeof M342_MERKLE_ROOT_SHA256;
  merkleLinkCount: 12;
  advancementContractStages: readonly ["PROPOSED", "SIMULATED_FOUNDRY_OPTIONAL", "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED"];
  autoMergeAllowed: false;
  humanReviewRequired: true;
}

export const M342_RECURSIVE_FRONTIER_SUMMARY: RecursiveFrontierSummary = Object.freeze({
  sourceMilestones: ["M338", "M340", "M341"] as const,
  sourceNote:
    "Recorded deterministic structural results from the M338 recursive self() progression, the M340 Merkle lineage root, and the M341 advancement contract; summarized here without importing those modules.",
  progressionLabel: "S_0 -> S_5",
  progression: [
    { stateId: "S_0", mutationApplied: "BASELINE_NAIVE_SINGLE_PARTITION_COLD_FLAT_SERIAL", structuralSystemValue: 0.9984162586368065 },
    { stateId: "S_1", mutationApplied: "poolMode: cold_spawn -> warm_pool", structuralSystemValue: 0.9986267833869846 },
    { stateId: "S_2", mutationApplied: "chunkGranularity: unblocked -> coarse_4k", structuralSystemValue: 0.9995374275009413 },
    { stateId: "S_3", mutationApplied: "partitionCount: 1 -> 4", structuralSystemValue: 3.992603698931439 },
    { stateId: "S_4", mutationApplied: "coordinationSchedule: flat_sync_every_chunk -> tree_coalesced_sync", structuralSystemValue: 3.9966560083814486 },
    { stateId: "S_5", mutationApplied: "chunkGranularity: coarse_4k -> tuned_16k; overlapMode: serial_wait -> pipelined_pack_overlap", structuralSystemValue: 3.996814072852088 },
  ],
  baselineStructuralSystemValue: 0.9984162586368065,
  frontierStateId: "S_5",
  frontierStructuralSystemValue: 3.996814072852088,
  strictlyMonotone: true,
  rollbackVerified: true,
  remainingUnexploredNeighborhoods: 10,
  openEndedGrammarExtensible: true,
  noExternalCeilingAssumed: true,
  merkleRootSha256: M342_MERKLE_ROOT_SHA256,
  merkleLinkCount: 12,
  advancementContractStages: ["PROPOSED", "SIMULATED_FOUNDRY_OPTIONAL", "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED"] as const,
  autoMergeAllowed: false,
  humanReviewRequired: true,
});

// ---------------------------------------------------------------------------
// Commercial pilot scope (M318)
// ---------------------------------------------------------------------------

const STAGE_VERTICAL: Readonly<Record<FabricStudioStage, PilotVertical>> = {
  stage_1_compute_silicon: "compute-silicon",
  stage_2_telemetry_governance: "telemetry-governance",
  stage_3_physical_ai_robotics: "physical-ai-robotics",
};

export interface CommercialPilotScope {
  source: "M318_COMMERCIAL_PILOT_SCOPING_ENGINE";
  stage: FabricStudioStage;
  vertical: PilotVertical;
  verticalStage: 1 | 2 | 3;
  verticalStageLabel: string;
  frontPageOwner: "compute-silicon";
  ownsFrontPage: boolean;
  verticalSeparation: string;
  pilotId: string;
  workloadFamily: string;
  executionSubstrate: "CPU_LIVE";
  pilotContractSha256: string;
  acceptanceCriterion: typeof M342_ACCEPTANCE_CRITERION;
  thresholds: {
    minRepeatableRuns: number;
    minNetVcImprovementPct: number;
    exactOutputParityRequired: true;
    independentVerifierRequired: true;
  };
  pipelineStageCount: 7;
  pipelineStages: Array<{ order: number; stage: string; virtualSiliconEvidenceAllowed: boolean }>;
  pipelinePath: string;
  virtualSiliconAllowedStages: readonly ["Proof", "Acceptance"];
  readinessStatus: "AWAITING_CUSTOMER_CPU_LIVE_RUN";
  realCustomerRunCount: 0;
  paidConversionCount: 0;
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  achievedSavingsClaimed: false;
}

function buildCommercialPilotScope(stage: FabricStudioStage): CommercialPilotScope {
  const vertical = STAGE_VERTICAL[stage];
  const input = M318_REFERENCE_INPUTS.find((i) => i.vertical === vertical);
  if (!input) throw new Error("M342: M318 reference pilot missing for " + vertical);
  const result = buildPilotScopeContract(input);
  if (!result.accepted) throw new Error("M342: M318 reference pilot rejected for " + vertical);
  const c = result.contract;
  return {
    source: "M318_COMMERCIAL_PILOT_SCOPING_ENGINE",
    stage,
    vertical: c.vertical,
    verticalStage: c.verticalStage,
    verticalStageLabel: c.verticalStageLabel,
    frontPageOwner: M318_FRONT_PAGE_OWNER,
    ownsFrontPage: c.vertical === M318_FRONT_PAGE_OWNER,
    verticalSeparation:
      c.vertical === M318_FRONT_PAGE_OWNER
        ? "Compute/Silicon owns the front page."
        : "Separate vertical area; Compute/Silicon remains the sole front-page owner and no vertical content is removed.",
    pilotId: c.pilotId,
    workloadFamily: c.workloadFamily,
    executionSubstrate: "CPU_LIVE",
    pilotContractSha256: c.pilotContractSha256,
    acceptanceCriterion: M342_ACCEPTANCE_CRITERION,
    thresholds: {
      minRepeatableRuns: c.thresholds.minRepeatableRuns,
      minNetVcImprovementPct: c.thresholds.minNetVcImprovementPct,
      exactOutputParityRequired: true,
      independentVerifierRequired: true,
    },
    pipelineStageCount: 7,
    pipelineStages: c.pipelineStages.map((s) => ({
      order: s.order,
      stage: s.stage,
      virtualSiliconEvidenceAllowed: s.virtualSiliconEvidenceAllowed,
    })),
    pipelinePath: "Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid conversion -> back to Workspace A",
    virtualSiliconAllowedStages: ["Proof", "Acceptance"],
    readinessStatus: "AWAITING_CUSTOMER_CPU_LIVE_RUN",
    realCustomerRunCount: 0,
    paidConversionCount: 0,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    achievedSavingsClaimed: false,
  };
}

// ---------------------------------------------------------------------------
// Payload
// ---------------------------------------------------------------------------

export interface DistributedFabricStudioPayload {
  contract: typeof M342_CONTRACT;
  milestone: typeof M342_MILESTONE;
  rolloutPosition: typeof M342_PR_POSITION;
  endpoint: typeof M342_ENDPOINT;
  readOnly: true;
  stage: FabricStudioStage;
  scaleTier: FabricStudioScaleTier;
  includeFoundry: boolean;
  scaleTierExecutionStatus: "CPU_LIVE_SINGLE_HOST" | "SIMULATION_ONLY";
  acceptanceCriterion: typeof M342_ACCEPTANCE_CRITERION;
  valueEquation: typeof M342_VALUE_EQUATION;
  liveCpuFabricSummary: LiveFabricCore & { requestedScaleTier: FabricStudioScaleTier; liveEvidenceScaleTier: "CELL" };
  foundryEvidence: FoundryEvidence | null;
  recursiveFrontierSummary: RecursiveFrontierSummary;
  commercialPilotScope: CommercialPilotScope;
  honestyBoundaries: M342HonestyBoundaries;
  honestyFooter: string;
  payloadSha256: string;
  m342DistributedFabricStudioApiManifestSha256: string;
}

export async function buildDistributedFabricStudioPayload(query: FabricStudioQuery): Promise<DistributedFabricStudioPayload> {
  if (M328_FORMULA !== M342_VALUE_EQUATION) throw new Error("M342: value equation drift versus M328");
  if (M332_ACCEPTANCE_CRITERION !== M342_ACCEPTANCE_CRITERION) throw new Error("M342: acceptance criterion drift versus M332");
  const core = await getLiveCore();
  const body = {
    contract: M342_CONTRACT,
    milestone: M342_MILESTONE,
    rolloutPosition: M342_PR_POSITION,
    endpoint: M342_ENDPOINT,
    readOnly: true as const,
    stage: query.stage,
    scaleTier: query.scaleTier,
    includeFoundry: query.includeFoundry,
    scaleTierExecutionStatus: (query.scaleTier === "CELL" ? "CPU_LIVE_SINGLE_HOST" : "SIMULATION_ONLY") as
      | "CPU_LIVE_SINGLE_HOST"
      | "SIMULATION_ONLY",
    acceptanceCriterion: M342_ACCEPTANCE_CRITERION,
    valueEquation: M342_VALUE_EQUATION,
    liveCpuFabricSummary: {
      ...structuredClone(core),
      requestedScaleTier: query.scaleTier,
      liveEvidenceScaleTier: "CELL" as const,
    },
    foundryEvidence: query.includeFoundry ? buildFoundryEvidence(query.scaleTier) : null,
    recursiveFrontierSummary: structuredClone(M342_RECURSIVE_FRONTIER_SUMMARY) as RecursiveFrontierSummary,
    commercialPilotScope: buildCommercialPilotScope(query.stage),
    honestyBoundaries: { ...M342_HONESTY_BOUNDARIES },
    honestyFooter: M342_HONESTY_FOOTER,
  };
  const payloadSha256 = sha256Hex(canonicalJson(body));
  const withPayload = { ...body, payloadSha256 };
  return { ...withPayload, m342DistributedFabricStudioApiManifestSha256: sha256Hex(canonicalJson(withPayload)) };
}

export function verifyDistributedFabricStudioSeal(payload: DistributedFabricStudioPayload): boolean {
  const { m342DistributedFabricStudioApiManifestSha256, ...withPayload } = payload;
  const { payloadSha256, ...body } = withPayload;
  return (
    sha256Hex(canonicalJson(body)) === payloadSha256 &&
    sha256Hex(canonicalJson(withPayload)) === m342DistributedFabricStudioApiManifestSha256
  );
}

export function fiveTermResidual(b: FabricCostBreakdown, total: number): number {
  return round12(
    Math.abs(total - (b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits)),
  );
}
