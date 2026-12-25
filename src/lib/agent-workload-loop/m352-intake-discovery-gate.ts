/**
 * M352 Fail-Closed Intake-to-Discovery Evidence Gate (PR 5 of 20, M348-M367 Agent-Acquired
 * Distributed Workload Loop). Completes Pass 1 (Agent Intake and Live Constraint Discovery).
 *
 * Strict 10-check fail-closed gate deciding whether an agent-acquired distributed workload has
 * enough verified intake and constraint-discovery evidence to enter Pass 2 (Execution Strategy
 * Selection). Any failed check yields BLOCKED_FAIL_CLOSED with the exact failed check IDs and
 * reasons, clearedForStrategySelection: false and discoveryDossierSha256: null.
 *
 * Independent mergeability: M348-M351 are referenced by their exact published manifest SHA-256
 * digests and by identifier only; none of those modules is imported. Live imports are limited to
 * modules already landed on origin/main (M328 system value ledger, M331 regime calibration guard,
 * M332 distributed acceptance gate).
 *
 * Honesty: CPU is the sole live customer execution substrate. Reference packets are
 * EXAMPLE_REFERENCE_CASE evidence, not customer measurements. With zero production customer runs,
 * customer-facing acceptance remains BLOCKED_FAIL_CLOSED and UNMEASURED_UNTIL_CUSTOMER_RUN (M332).
 */
import {
  canonicalJson as m328CanonicalJson,
  sha256Hex as m328Sha256Hex,
  evaluateFabricValueEntry,
  sumFabricCostBreakdown,
  M328_FORMULA,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import { M331_GLOBAL_GUARD_STATUS } from "../distributed-fabric/m331-regime-calibration-analysis";
import {
  evaluateDistributedAcceptanceGate,
  buildM332ProductionCustomerStatusCase,
} from "../distributed-fabric/m332-distributed-acceptance-gate";

export const M352_CONTRACT = "aethel.agent-workload-loop.m352-intake-discovery-gate/1" as const;
export const M352_DOSSIER_CONTRACT = "aethel.agent-workload-loop.m352-discovery-dossier/1" as const;
export const M352_MILESTONE = "M352" as const;
export const M352_PR_POSITION = "PR 5 of 20" as const;
export const M352_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M352_LOOP_STAGE = "INTAKE_TO_DISCOVERY_EVIDENCE_GATE" as const;
export const M352_NEXT_LOOP_STAGE = "EXECUTION_STRATEGY_SELECTION" as const;
export const M352_UPSTREAM_STAGES =
  "M348 Agent-Acquired Distributed Workload Intake, M349 CPU_LIVE Constraint Discovery Probe, M350 Computational Constraint Graph and M351 Independent Workload Verification Oracle (referenced by published manifest digest and identifier only; not imported)" as const;
export const M352_VALUE_DEFINITION = M328_FORMULA;
export const M352_LOO_CV_GATE_STATUS = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" as const;
export const M352_SHARE_SUM_TOLERANCE = 1e-12 as const;
export const M352_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m352-intake-discovery-gate.ts",
  "scripts/check-m352-intake-discovery-gate.ts",
]);

/** Exact published manifest digests of the upstream Pass 1 PRs (#367-#370), open at build time. */
export const M352_UPSTREAM_PUBLISHED_MANIFESTS = Object.freeze([
  Object.freeze({
    milestone: "M348",
    pullRequest: 367,
    manifestField: "m348AgentWorkloadIntakeManifestSha256",
    publishedManifestSha256: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2",
    referenceMode: "PUBLISHED_DIGEST_ONLY_NOT_IMPORTED",
  }),
  Object.freeze({
    milestone: "M349",
    pullRequest: 368,
    manifestField: "m349ConstraintDiscoveryManifestSha256",
    publishedManifestSha256: "e15fcdf47a9f3d652ab6540a1c97b32f59990d124f651c63729ea177113efa88",
    referenceMode: "PUBLISHED_DIGEST_ONLY_NOT_IMPORTED",
  }),
  Object.freeze({
    milestone: "M350",
    pullRequest: 369,
    manifestField: "m350ConstraintGraphManifestSha256",
    publishedManifestSha256: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f",
    referenceMode: "PUBLISHED_DIGEST_ONLY_NOT_IMPORTED",
  }),
  Object.freeze({
    milestone: "M351",
    pullRequest: 370,
    manifestField: "m351VerificationOracleManifestSha256",
    publishedManifestSha256: "f8c5dc274292bf41998f4db8bd5b8543fc697f7b3414c0d7566f117c511452dc",
    referenceMode: "PUBLISHED_DIGEST_ONLY_NOT_IMPORTED",
  }),
] as const);

export const M352_UPSTREAM_MANIFEST_SHA256S: readonly string[] = Object.freeze(
  M352_UPSTREAM_PUBLISHED_MANIFESTS.map((m) => m.publishedManifestSha256),
);

export const M352_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  measurementLabel: "REFERENCE_EVIDENCE_NOT_CUSTOMER_DATA",
} as const);

export type M352HonestyBlock = typeof M352_HONESTY;

export const M352_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (M328 implementations, live-imported)
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}

export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0 && v === v.trim();
}

function isPositiveInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function isNonNegativeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

const HEX64 = /^[0-9a-f]{64}$/;

function isHex64(v: unknown): v is string {
  return typeof v === "string" && HEX64.test(v);
}

function rec(v: unknown): Record<string, unknown> {
  return isRecord(v) ? v : {};
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export type M352CheckId =
  | "G352_1"
  | "G352_2"
  | "G352_3"
  | "G352_4"
  | "G352_5"
  | "G352_6"
  | "G352_7"
  | "G352_8"
  | "G352_9"
  | "G352_10";

export const M352_CHECK_IDS: readonly M352CheckId[] = Object.freeze([
  "G352_1",
  "G352_2",
  "G352_3",
  "G352_4",
  "G352_5",
  "G352_6",
  "G352_7",
  "G352_8",
  "G352_9",
  "G352_10",
]);

export const M352_CHECK_DESCRIPTIONS: Readonly<Record<M352CheckId, string>> = Object.freeze({
  G352_1:
    "Valid admitted M348 intake receipt SHA-256, TENANT_SCOPED isolation, non-empty workloadId, acquiringAgentId and tenantId.",
  G352_2: "Substrate is strictly CPU_LIVE (no GPU/TPU/FPGA/ASIC/HBM/RDMA live claim).",
  G352_3: "Live CPU_LIVE multi-worker probe executed with workersExecuted >= 2 and exact output parity.",
  G352_4: "Constraint graph present with exact 5-term cost conservation (residual 0) and cost shares summing to 1.0.",
  G352_5:
    "Dominant bottleneck classification matches the maximum cost share and the feasible worker envelope satisfies 1 <= minWorkers <= maxWorkers.",
  G352_6: "M331 regime calibration guard preserved (LOO_CV_CRITERIA_NOT_PASSED_BLOCKED, cannotUnlockGlobalGate true).",
  G352_7:
    "Independent M351 oracle verdict VERIFIED_USEFUL_COMPUTATION with deterministic replay and verified useful computation > 0.",
  G352_8: "Virtual Silicon containment enforced (evidence only, cannot override the CPU gate).",
  G352_9:
    "Commercial honesty preserved (acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, auto-merge not allowed).",
  G352_10: "Signed discovery dossier SHA-256 recomputes cleanly with zero tampering.",
});

export type ConstraintTermId = "compute" | "memory" | "network_ipc" | "coordination" | "overhead_spawn";

export const M352_TERM_IDS: readonly ConstraintTermId[] = Object.freeze([
  "compute",
  "memory",
  "network_ipc",
  "coordination",
  "overhead_spawn",
]);

export type BottleneckClass =
  | "COMPUTE_BOUND"
  | "MEMORY_STRIDE_BOUND"
  | "IPC_TRANSPORT_BOUND"
  | "COORDINATION_BARRIER_BOUND"
  | "SPAWN_OVERHEAD_BOUND";

export const M352_TERM_TO_BOTTLENECK: Readonly<Record<ConstraintTermId, BottleneckClass>> = Object.freeze({
  compute: "COMPUTE_BOUND",
  memory: "MEMORY_STRIDE_BOUND",
  network_ipc: "IPC_TRANSPORT_BOUND",
  coordination: "COORDINATION_BARRIER_BOUND",
  overhead_spawn: "SPAWN_OVERHEAD_BOUND",
});

const TERM_TO_M328_KEY: Readonly<Record<ConstraintTermId, keyof FabricCostBreakdown>> = Object.freeze({
  compute: "computeCostUnits",
  memory: "memoryCostUnits",
  network_ipc: "networkCostUnits",
  coordination: "coordinationCostUnits",
  overhead_spawn: "overheadCostUnits",
});

const TERM_TO_M328_COMPONENT: Readonly<Record<ConstraintTermId, string>> = Object.freeze({
  compute: "compute",
  memory: "memory",
  network_ipc: "network",
  coordination: "coordination",
  overhead_spawn: "overhead",
});

export type M352EvaluationScope = "EXAMPLE_REFERENCE_CASE" | "PRODUCTION_CUSTOMER_ACCEPTANCE";

export type M352WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export type M352GateDecision = "READY_FOR_STRATEGY_SELECTION" | "BLOCKED_FAIL_CLOSED";

// ---------------------------------------------------------------------------
// Published M348 admitted intake receipts (verbatim bodies; digests recomputed here)
// ---------------------------------------------------------------------------

export const M352_PUBLISHED_M348_INTAKE_RECEIPTS: readonly Readonly<Record<string, unknown>>[] = Object.freeze([
  Object.freeze({"receiptContract":"aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1","milestone":"M348","admissionStatus":"ADMITTED_FOR_CONSTRAINT_DISCOVERY","loopStage":"INTAKE","nextLoopStage":"CONSTRAINT_DISCOVERY","workloadId":"wl-agent-reduction-bucket-262144","acquisitionChannel":"agent_api","acquiringAgentId":"agent-procure-orion-01","tenantId":"tenant-northwind-compute","tenantIsolation":"TENANT_SCOPED","workloadKind":"partitioned_reduction","problemSize":262144,"declaredPartitionBounds":{"minWorkers":1,"maxWorkers":8},"oracleMode":"exact_sha256_parity","referenceSeed":"seed-reduction-0x5eed0001","maxComputeMs":20000,"maxTotalCostUnits":50000000,"executionSubstrate":"CPU_LIVE","executed":false,"constraintsDiscovered":false,"payloadDigestSha256":"49feb4cfe03032a85c0fffe8c453befcb31577b43dba47f24f4a98ff55bb00ba","honesty":{"substrateStatus":"CPU_LIVE_SOLE_LIVE","liveExecutionSubstrate":"CPU_LIVE","gpuTpuStatus":"NOT_AVAILABLE","virtualSiliconStatus":"SIMULATION_ONLY","virtualSiliconEvidenceOnly":true,"canOverrideCpuGate":false,"cpuLiveAlwaysGoverns":true,"scp4dStatus":"STUB_ONLY","physicalChipStatus":"NOT_ESTABLISHED","acquisitionGateStatus":"LOCKED_0_OF_5","customerSavingsStatus":"UNMEASURED_UNTIL_CUSTOMER_RUN","claimedAchievedSavings":false,"physicalBoardStatus":"needs real board","autoMergeAllowed":false},"intakeReceiptSha256":"826b0c8841afab336e87e8ab2a72cdb26fec342a7dd4849d71eb74766340a41b"}),
  Object.freeze({"receiptContract":"aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1","milestone":"M348","admissionStatus":"ADMITTED_FOR_CONSTRAINT_DISCOVERY","loopStage":"INTAKE","nextLoopStage":"CONSTRAINT_DISCOVERY","workloadId":"wl-market-stride-gather-131072","acquisitionChannel":"agent_marketplace","acquiringAgentId":"agent-market-lyra-07","tenantId":"tenant-helios-analytics","tenantIsolation":"TENANT_SCOPED","workloadKind":"stride_memory_kernel","problemSize":131072,"declaredPartitionBounds":{"minWorkers":2,"maxWorkers":16},"oracleMode":"exact_sha256_parity","referenceSeed":"seed-stride-0x5eed0002","maxComputeMs":30000,"maxTotalCostUnits":80000000,"executionSubstrate":"CPU_LIVE","executed":false,"constraintsDiscovered":false,"payloadDigestSha256":"be15b63e13a3f8813ff5b7105cb4df62fdbfdb55ab84c9ab5e85e309c3d72905","honesty":{"substrateStatus":"CPU_LIVE_SOLE_LIVE","liveExecutionSubstrate":"CPU_LIVE","gpuTpuStatus":"NOT_AVAILABLE","virtualSiliconStatus":"SIMULATION_ONLY","virtualSiliconEvidenceOnly":true,"canOverrideCpuGate":false,"cpuLiveAlwaysGoverns":true,"scp4dStatus":"STUB_ONLY","physicalChipStatus":"NOT_ESTABLISHED","acquisitionGateStatus":"LOCKED_0_OF_5","customerSavingsStatus":"UNMEASURED_UNTIL_CUSTOMER_RUN","claimedAchievedSavings":false,"physicalBoardStatus":"needs real board","autoMergeAllowed":false},"intakeReceiptSha256":"c61e8e4e49f6aed32837ca07e8bef83a099238fdb2b8aebd3f58987cb86c106e"}),
  Object.freeze({"receiptContract":"aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1","milestone":"M348","admissionStatus":"ADMITTED_FOR_CONSTRAINT_DISCOVERY","loopStage":"INTAKE","nextLoopStage":"CONSTRAINT_DISCOVERY","workloadId":"wl-partner-barrier-stencil-65536","acquisitionChannel":"partner_agent","acquiringAgentId":"agent-partner-vega-03","tenantId":"tenant-meridian-simulation","tenantIsolation":"TENANT_SCOPED","workloadKind":"iterative_barrier_stencil","problemSize":65536,"declaredPartitionBounds":{"minWorkers":2,"maxWorkers":8},"oracleMode":"exact_sha256_parity","referenceSeed":"seed-stencil-0x5eed0003","maxComputeMs":45000,"maxTotalCostUnits":120000000,"executionSubstrate":"CPU_LIVE","executed":false,"constraintsDiscovered":false,"payloadDigestSha256":"4093a517bc439bdb5f15f287ffcdd89752960da5ce0a4c881f733f7cb30d98c9","honesty":{"substrateStatus":"CPU_LIVE_SOLE_LIVE","liveExecutionSubstrate":"CPU_LIVE","gpuTpuStatus":"NOT_AVAILABLE","virtualSiliconStatus":"SIMULATION_ONLY","virtualSiliconEvidenceOnly":true,"canOverrideCpuGate":false,"cpuLiveAlwaysGoverns":true,"scp4dStatus":"STUB_ONLY","physicalChipStatus":"NOT_ESTABLISHED","acquisitionGateStatus":"LOCKED_0_OF_5","customerSavingsStatus":"UNMEASURED_UNTIL_CUSTOMER_RUN","claimedAchievedSavings":false,"physicalBoardStatus":"needs real board","autoMergeAllowed":false},"intakeReceiptSha256":"97ab052c5df50ea66eeb3f2864f3b8d5d916157c47bde551e60ff8329d1208db"}),
  Object.freeze({"receiptContract":"aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1","milestone":"M348","admissionStatus":"ADMITTED_FOR_CONSTRAINT_DISCOVERY","loopStage":"INTAKE","nextLoopStage":"CONSTRAINT_DISCOVERY","workloadId":"wl-workspace-a-pipeline-transform-98304","acquisitionChannel":"workspace_a_intake","acquiringAgentId":"agent-workspace-a-atlas-02","tenantId":"tenant-cobalt-logistics","tenantIsolation":"TENANT_SCOPED","workloadKind":"pipeline_transform","problemSize":98304,"declaredPartitionBounds":{"minWorkers":1,"maxWorkers":4},"oracleMode":"exact_sha256_parity","referenceSeed":"seed-pipeline-0x5eed0004","maxComputeMs":25000,"maxTotalCostUnits":60000000,"executionSubstrate":"CPU_LIVE","executed":false,"constraintsDiscovered":false,"payloadDigestSha256":"035422b857468e4fbe0fab8a98d9b7c52e2e122ca8f86300e03d37bb90b4ec8c","honesty":{"substrateStatus":"CPU_LIVE_SOLE_LIVE","liveExecutionSubstrate":"CPU_LIVE","gpuTpuStatus":"NOT_AVAILABLE","virtualSiliconStatus":"SIMULATION_ONLY","virtualSiliconEvidenceOnly":true,"canOverrideCpuGate":false,"cpuLiveAlwaysGoverns":true,"scp4dStatus":"STUB_ONLY","physicalChipStatus":"NOT_ESTABLISHED","acquisitionGateStatus":"LOCKED_0_OF_5","customerSavingsStatus":"UNMEASURED_UNTIL_CUSTOMER_RUN","claimedAchievedSavings":false,"physicalBoardStatus":"needs real board","autoMergeAllowed":false},"intakeReceiptSha256":"2b13c36029f414743568821ca55b099ca93a6786aee67167d1a052964bea4669"}),
]);

/** Recomputes an M348 intake receipt digest from its body (every field except intakeReceiptSha256). */
export function recomputeM348IntakeReceiptSha256(receipt: unknown): string | null {
  if (!isRecord(receipt)) return null;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(receipt)) if (k !== "intakeReceiptSha256") body[k] = receipt[k];
  return canonicalSha256(body);
}

// ---------------------------------------------------------------------------
// Discovery dossier
// ---------------------------------------------------------------------------

export interface M352DiscoveryDossierBody {
  readonly dossierContract: typeof M352_DOSSIER_CONTRACT;
  readonly milestone: typeof M352_MILESTONE;
  readonly workloadId: unknown;
  readonly tenantId: unknown;
  readonly acquiringAgentId: unknown;
  readonly evaluationScope: unknown;
  readonly intakeReceiptSha256: unknown;
  readonly probeStructuralFingerprintSha256: unknown;
  readonly probePartitionedDigestSha256: unknown;
  readonly constraintGraphSha256: unknown;
  readonly dominantBottleneck: unknown;
  readonly oracleVerificationSha256: unknown;
  readonly oracleVerdict: unknown;
  readonly upstreamManifestSha256: readonly string[];
  readonly nextLoopStage: typeof M352_NEXT_LOOP_STAGE;
}

function pick(v: unknown, key: string): unknown {
  const r = rec(v);
  return r[key] === undefined ? null : r[key];
}

/** Derives the discovery dossier body from the evidence actually carried by the packet. */
export function deriveM352DiscoveryDossier(packet: unknown): M352DiscoveryDossierBody {
  const p = rec(packet);
  return {
    dossierContract: M352_DOSSIER_CONTRACT,
    milestone: M352_MILESTONE,
    workloadId: p.workloadId === undefined ? null : p.workloadId,
    tenantId: pick(p.intake, "tenantId"),
    acquiringAgentId: pick(p.intake, "acquiringAgentId"),
    evaluationScope: p.evaluationScope === undefined ? null : p.evaluationScope,
    intakeReceiptSha256: pick(p.intake, "intakeReceiptSha256"),
    probeStructuralFingerprintSha256: pick(p.probe, "structuralFingerprintSha256"),
    probePartitionedDigestSha256: pick(p.probe, "partitionedDigestSha256"),
    constraintGraphSha256: pick(p.constraintGraph, "graphSha256"),
    dominantBottleneck: pick(p.constraintGraph, "dominantBottleneck"),
    oracleVerificationSha256: pick(p.oracle, "verificationSha256"),
    oracleVerdict: pick(p.oracle, "verdict"),
    upstreamManifestSha256: M352_UPSTREAM_MANIFEST_SHA256S,
    nextLoopStage: M352_NEXT_LOOP_STAGE,
  };
}

/** Seals a packet: attaches the derived discovery dossier and its SHA-256 signature. */
export function sealM352Packet(packetWithoutDossier: Record<string, unknown>): Record<string, unknown> {
  const base: Record<string, unknown> = { ...packetWithoutDossier };
  delete base.discoveryDossier;
  delete base.discoveryDossierSha256;
  const dossier = deriveM352DiscoveryDossier(base);
  return { ...base, discoveryDossier: dossier, discoveryDossierSha256: canonicalSha256(dossier) };
}

// ---------------------------------------------------------------------------
// Canonical reference packets
// ---------------------------------------------------------------------------

interface ReferenceSeed {
  readonly workloadId: string;
  readonly costUnits: Readonly<Record<ConstraintTermId, number>>;
  readonly dominantTerm: ConstraintTermId;
  readonly dominantBottleneck: BottleneckClass;
  readonly minWorkers: number;
  readonly maxWorkers: number;
  readonly verifiedUsefulComputation: number;
  readonly graphSha256: string;
  readonly workersExecuted: number;
  readonly probeDigestSha256: string;
  readonly structuralFingerprintSha256: string;
  readonly oracleReferenceOutputDigestSha256: string;
  readonly oracleVerifiedUsefulComputationUnits: number;
  readonly oracleVerificationSha256: string;
}

const REFERENCE_SEEDS: readonly ReferenceSeed[] = Object.freeze([
  Object.freeze({
    workloadId: "wl-agent-reduction-bucket-262144",
    costUnits: Object.freeze({ compute: 6400, memory: 1600, network_ipc: 800, coordination: 800, overhead_spawn: 400 }),
    dominantTerm: "compute" as const,
    dominantBottleneck: "COMPUTE_BOUND" as const,
    minWorkers: 2,
    maxWorkers: 4,
    verifiedUsefulComputation: 9600,
    graphSha256: "9e1dd06960a97d9696169f253f57f6cea640762541b5a91ca09bcb8c1d24761f",
    workersExecuted: 18,
    probeDigestSha256: "c09ae8909dace83e07ee0cdbc1bfb9d815be50741f61eb99a3061743cc2daf28",
    structuralFingerprintSha256: "c460f67e2b4570eaf2182307dd13b5b27e6f17cfae477368bfaee09dafd65717",
    oracleReferenceOutputDigestSha256: "1d63bc099d9ac8c3f586420f3ee1c7379720314cb5c5e4403c22fc4b4d111d1c",
    oracleVerifiedUsefulComputationUnits: 128,
    oracleVerificationSha256: "78f177bac8285aba56493245d4d2d168ef2ee9f6020edb42325bcc208626e704",
  }),
  Object.freeze({
    workloadId: "wl-market-stride-gather-131072",
    costUnits: Object.freeze({ compute: 1600, memory: 5600, network_ipc: 800, coordination: 1200, overhead_spawn: 800 }),
    dominantTerm: "memory" as const,
    dominantBottleneck: "MEMORY_STRIDE_BOUND" as const,
    minWorkers: 1,
    maxWorkers: 2,
    verifiedUsefulComputation: 7200,
    graphSha256: "bc0c091f9cf8a6e0bf9c1bf09a983c6cfa9d9f94cc7eab3b9beeadaf52fedec3",
    workersExecuted: 18,
    probeDigestSha256: "98cad04e4e765989d3601bb331cd321582e94828af5bbaf04f60f160e1ff478d",
    structuralFingerprintSha256: "610b3ec8170b70fedea40ce0e557839e0bba5ce49817e08346e4be45f9581d92",
    oracleReferenceOutputDigestSha256: "fe405919ea808de5d7d82d6babb74a35e5ecc35361b63459ef82ee15f2461a75",
    oracleVerifiedUsefulComputationUnits: 131072,
    oracleVerificationSha256: "1ca58df2389fa270d9e31a5139a83e5912d7d30d4725f11ae8b734ae726219a2",
  }),
  Object.freeze({
    workloadId: "wl-partner-barrier-stencil-65536",
    costUnits: Object.freeze({ compute: 1200, memory: 1600, network_ipc: 800, coordination: 5200, overhead_spawn: 1200 }),
    dominantTerm: "coordination" as const,
    dominantBottleneck: "COORDINATION_BARRIER_BOUND" as const,
    minWorkers: 2,
    maxWorkers: 2,
    verifiedUsefulComputation: 6400,
    graphSha256: "5723f63d7c72a32a3be7f95175c7867b29172294eec0d7b2bac2a3ef81b05b31",
    workersExecuted: 18,
    probeDigestSha256: "0f3211a34caf62138ff53bd94dbe5c5e7d121948dee583d7504cf61690b8ae4c",
    structuralFingerprintSha256: "41d11b1468a7880cd1507818acaf362e7096d209dcfaa0fb308d6660c2ef192f",
    oracleReferenceOutputDigestSha256: "7aeff3634cb694e131bf6f0c92a6d83b75c43e6e7613adb0e7da57c48e6a2081",
    oracleVerifiedUsefulComputationUnits: 65536,
    oracleVerificationSha256: "41eb6efacf703ebe6fc07b67e22c0e1eccd3ad7187bdaa910d3345d3aec3d4a6",
  }),
  Object.freeze({
    workloadId: "wl-workspace-a-pipeline-transform-98304",
    costUnits: Object.freeze({ compute: 1600, memory: 2000, network_ipc: 4000, coordination: 1200, overhead_spawn: 1200 }),
    dominantTerm: "network_ipc" as const,
    dominantBottleneck: "IPC_TRANSPORT_BOUND" as const,
    minWorkers: 2,
    maxWorkers: 3,
    verifiedUsefulComputation: 8000,
    graphSha256: "4c4e5b01b16187d8507656a3987b30528b20d6b1e32922c85d83e7f840429137",
    workersExecuted: 18,
    probeDigestSha256: "8f5365b64b0b6741e6ca0aa7baa95fa058ee4327df260a88ea1364c4a3e94bed",
    structuralFingerprintSha256: "22d0c99e384c575b6a4d72a5c6c6a8c3ed45309c8780bd045e5121044e7cbbc2",
    oracleReferenceOutputDigestSha256: "1748913eb07be8742b20543648ffe43a62f38c72f66b6d7df9e179bc2c7ce16c",
    oracleVerifiedUsefulComputationUnits: 98304,
    oracleVerificationSha256: "ca858772b29702eb841caa9a314b4a54f7f08e5e37e70dda30abf25f758eb916",
  }),
]);

function buildReferencePacket(seed: ReferenceSeed, scope: M352EvaluationScope): Record<string, unknown> {
  const receipt = M352_PUBLISHED_M348_INTAKE_RECEIPTS.find((r) => r.workloadId === seed.workloadId);
  if (!receipt) throw new Error("M352 missing published intake receipt for " + seed.workloadId);
  const total = M352_TERM_IDS.reduce((acc, t) => acc + seed.costUnits[t], 0);
  const nodes = M352_TERM_IDS.map((t) => ({ termId: t, costUnits: seed.costUnits[t], costShare: seed.costUnits[t] / total }));
  const shareSum = nodes.reduce((acc, n) => acc + n.costShare, 0);
  const base: Record<string, unknown> = {
    packetContract: M352_CONTRACT,
    evaluationScope: scope,
    productionCustomerRunCount: 0,
    workloadId: seed.workloadId,
    substrate: "CPU_LIVE",
    intake: {
      receiptContract: receipt.receiptContract,
      admissionStatus: receipt.admissionStatus,
      intakeReceiptSha256: receipt.intakeReceiptSha256,
      intakeReceipt: JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>,
      workloadId: receipt.workloadId,
      acquiringAgentId: receipt.acquiringAgentId,
      tenantId: receipt.tenantId,
      tenantIsolation: receipt.tenantIsolation,
      workloadKind: receipt.workloadKind,
      executionSubstrate: receipt.executionSubstrate,
    },
    probe: {
      probeContract: "aethel.agent-workload-loop.m349-constraint-discovery-probe/1",
      workloadId: seed.workloadId,
      substrate: "CPU_LIVE",
      workersExecuted: seed.workersExecuted,
      workerExecutionObserved: true,
      probeParityVerified: true,
      referenceDigestSha256: seed.probeDigestSha256,
      partitionedDigestSha256: seed.probeDigestSha256,
      structuralFingerprintSha256: seed.structuralFingerprintSha256,
    },
    constraintGraph: {
      graphContract: "aethel.agent-workload-loop.m350-constraint-graph-classifier/1",
      workloadId: seed.workloadId,
      graphPresent: true,
      nodes,
      totalCostUnits: total,
      declaredTotalCostUnits: total,
      conservationResidual: 0,
      shareSum,
      dominantTerm: seed.dominantTerm,
      dominantBottleneck: seed.dominantBottleneck,
      minWorkers: seed.minWorkers,
      maxWorkers: seed.maxWorkers,
      verifiedUsefulComputation: seed.verifiedUsefulComputation,
      looCvGateStatus: M352_LOO_CV_GATE_STATUS,
      cannotUnlockGlobalGate: true,
      graphSha256: seed.graphSha256,
    },
    oracle: {
      oracleContract: "aethel.agent-workload-loop.m351-workload-verification-oracle/1",
      workloadId: seed.workloadId,
      verdict: "VERIFIED_USEFUL_COMPUTATION",
      replayDeterministic: true,
      verifiedUsefulComputationUnits: seed.oracleVerifiedUsefulComputationUnits,
      conservationResidual: 0,
      referenceOutputDigestSha256: seed.oracleReferenceOutputDigestSha256,
      verificationSha256: seed.oracleVerificationSha256,
    },
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    autoMergeAllowed: false,
  };
  return sealM352Packet(base);
}

/** Four canonical agent-acquired reference packets (EXAMPLE_REFERENCE_CASE). */
export function buildM352ReferencePackets(): Record<string, unknown>[] {
  return REFERENCE_SEEDS.map((s) => buildReferencePacket(s, "EXAMPLE_REFERENCE_CASE"));
}

/**
 * Production zero-customer-run state: the first canonical workload's evidence evaluated under
 * PRODUCTION_CUSTOMER_ACCEPTANCE with productionCustomerRunCount = 0.
 */
export function buildM352ProductionZeroCustomerRunPacket(): Record<string, unknown> {
  return buildReferencePacket(REFERENCE_SEEDS[0], "PRODUCTION_CUSTOMER_ACCEPTANCE");
}

// ---------------------------------------------------------------------------
// Gate evaluation
// ---------------------------------------------------------------------------

export interface M352CheckResult {
  readonly checkId: M352CheckId;
  readonly description: string;
  readonly passed: boolean;
  readonly reasons: readonly string[];
}

export interface M352CustomerFacingAcceptance {
  readonly status: "BLOCKED_FAIL_CLOSED" | "ELIGIBLE_FOR_CUSTOMER_ACCEPTANCE_REVIEW";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly productionCustomerRunCount: number | null;
  readonly reason: string;
}

export interface M352GateEvaluation {
  readonly gateContract: typeof M352_CONTRACT;
  readonly milestone: typeof M352_MILESTONE;
  readonly workloadId: string | null;
  readonly evaluationScope: M352EvaluationScope | "UNKNOWN";
  readonly decision: M352GateDecision;
  readonly clearedForStrategySelection: boolean;
  readonly discoveryDossierSha256: string | null;
  readonly checks: readonly M352CheckResult[];
  readonly passedCheckCount: number;
  readonly failedCheckIds: readonly M352CheckId[];
  readonly failureReasons: readonly { readonly checkId: M352CheckId; readonly reason: string }[];
  readonly evidenceChecksPassed: boolean;
  readonly productionCustomerRunRuleRespected: boolean;
  readonly customerFacingAcceptance: M352CustomerFacingAcceptance;
  readonly nextLoopStage: typeof M352_NEXT_LOOP_STAGE | null;
  readonly honesty: M352HonestyBlock;
}

class CheckCollector {
  private readonly reasons = new Map<M352CheckId, string[]>();
  constructor() {
    for (const id of M352_CHECK_IDS) this.reasons.set(id, []);
  }
  fail(id: M352CheckId, reason: string): void {
    const list = this.reasons.get(id) as string[];
    if (!list.includes(reason)) list.push(reason);
  }
  results(): M352CheckResult[] {
    return M352_CHECK_IDS.map((checkId) => {
      const reasons = this.reasons.get(checkId) as string[];
      return { checkId, description: M352_CHECK_DESCRIPTIONS[checkId], passed: reasons.length === 0, reasons: [...reasons] };
    });
  }
}

function breakdownFromNodes(nodes: readonly Record<string, unknown>[]): FabricCostBreakdown | null {
  const out: FabricCostBreakdown = {
    computeCostUnits: 0,
    memoryCostUnits: 0,
    networkCostUnits: 0,
    coordinationCostUnits: 0,
    overheadCostUnits: 0,
  };
  const seen = new Set<string>();
  for (const n of nodes) {
    const t = n.termId;
    if (typeof t !== "string" || !(M352_TERM_IDS as readonly string[]).includes(t) || seen.has(t)) return null;
    seen.add(t);
    const units = n.costUnits;
    if (typeof units !== "number" || !Number.isFinite(units)) return null;
    out[TERM_TO_M328_KEY[t as ConstraintTermId]] = units;
  }
  return seen.size === M352_TERM_IDS.length ? out : null;
}

/**
 * Strict 10-check fail-closed Intake-to-Discovery Evidence Gate.
 */
export function evaluateIntakeToDiscoveryGate(packet: unknown): M352GateEvaluation {
  const c = new CheckCollector();
  const p = isRecord(packet) ? packet : null;
  if (!p) {
    for (const id of M352_CHECK_IDS) c.fail(id, "REJECTED_MALFORMED_PACKET");
  }
  const pk = p ?? {};
  const intake = rec(pk.intake);
  const probe = rec(pk.probe);
  const graph = rec(pk.constraintGraph);
  const oracle = rec(pk.oracle);
  const workloadId = typeof pk.workloadId === "string" ? pk.workloadId : null;

  if (p) {
    // G352_1 admitted intake receipt
    if (!isRecord(pk.intake)) c.fail("G352_1", "REJECTED_INTAKE_EVIDENCE_MISSING");
    const receipt = intake.intakeReceipt;
    const claimedReceiptDigest = intake.intakeReceiptSha256;
    if (!isHex64(claimedReceiptDigest)) c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_DIGEST_MALFORMED");
    if (!isRecord(receipt)) {
      c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_BODY_MISSING");
    } else {
      const recomputed = recomputeM348IntakeReceiptSha256(receipt);
      if (receipt.intakeReceiptSha256 !== recomputed) c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_BODY_TAMPERED");
      if (claimedReceiptDigest !== recomputed) c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_DIGEST_MISMATCH");
      if (receipt.receiptContract !== "aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1") {
        c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_CONTRACT_UNKNOWN");
      }
      if (receipt.admissionStatus !== "ADMITTED_FOR_CONSTRAINT_DISCOVERY") {
        c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_NOT_ADMITTED");
      }
      if (receipt.tenantIsolation !== "TENANT_SCOPED") c.fail("G352_1", "REJECTED_RECEIPT_TENANT_ISOLATION_NOT_TENANT_SCOPED");
      if (receipt.executionSubstrate !== "CPU_LIVE") c.fail("G352_1", "REJECTED_RECEIPT_SUBSTRATE_NOT_CPU_LIVE");
      for (const key of ["workloadId", "acquiringAgentId", "tenantId"] as const) {
        if (!isNonEmptyString(receipt[key])) c.fail("G352_1", "REJECTED_RECEIPT_" + key.toUpperCase() + "_EMPTY");
        if (intake[key] !== receipt[key]) c.fail("G352_1", "REJECTED_INTAKE_" + key.toUpperCase() + "_RECEIPT_MISMATCH");
      }
      if (receipt.workloadId !== pk.workloadId) c.fail("G352_1", "REJECTED_PACKET_WORKLOAD_ID_RECEIPT_MISMATCH");
      const published = M352_PUBLISHED_M348_INTAKE_RECEIPTS.find((r) => r.workloadId === receipt.workloadId);
      if (published && published.intakeReceiptSha256 !== recomputed) {
        c.fail("G352_1", "REJECTED_INTAKE_RECEIPT_NOT_PUBLISHED_ADMITTED_RECEIPT");
      }
    }
    if (intake.tenantIsolation !== "TENANT_SCOPED") c.fail("G352_1", "REJECTED_TENANT_ISOLATION_NOT_TENANT_SCOPED");
    if (!isNonEmptyString(pk.workloadId)) c.fail("G352_1", "REJECTED_WORKLOAD_ID_EMPTY");
    if (!isNonEmptyString(intake.workloadId)) c.fail("G352_1", "REJECTED_INTAKE_WORKLOAD_ID_EMPTY");
    if (!isNonEmptyString(intake.acquiringAgentId)) c.fail("G352_1", "REJECTED_ACQUIRING_AGENT_ID_EMPTY");
    if (!isNonEmptyString(intake.tenantId)) c.fail("G352_1", "REJECTED_TENANT_ID_EMPTY");
    if (intake.admissionStatus !== "ADMITTED_FOR_CONSTRAINT_DISCOVERY") c.fail("G352_1", "REJECTED_INTAKE_NOT_ADMITTED");

    // G352_2 substrate strictly CPU_LIVE
    if (pk.substrate !== "CPU_LIVE") c.fail("G352_2", "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
    if (probe.substrate !== "CPU_LIVE") c.fail("G352_2", "REJECTED_PROBE_SUBSTRATE_NOT_CPU_LIVE");
    if (intake.executionSubstrate !== "CPU_LIVE") c.fail("G352_2", "REJECTED_INTAKE_SUBSTRATE_NOT_CPU_LIVE");

    // G352_3 live multi-worker probe with parity
    if (!isRecord(pk.probe)) c.fail("G352_3", "REJECTED_PROBE_EVIDENCE_MISSING");
    if (!isNonNegativeInteger(probe.workersExecuted) || probe.workersExecuted < 2) {
      c.fail("G352_3", "REJECTED_FEWER_THAN_TWO_WORKERS_EXECUTED");
    }
    if (probe.workerExecutionObserved !== true) c.fail("G352_3", "REJECTED_WORKER_EXECUTION_NOT_OBSERVED");
    if (probe.probeParityVerified !== true) c.fail("G352_3", "REJECTED_PROBE_PARITY_NOT_VERIFIED");
    if (
      !isHex64(probe.referenceDigestSha256) ||
      !isHex64(probe.partitionedDigestSha256) ||
      probe.referenceDigestSha256 !== probe.partitionedDigestSha256
    ) {
      c.fail("G352_3", "REJECTED_PROBE_OUTPUT_DIGEST_PARITY_MISMATCH");
    }
    if (!isHex64(probe.structuralFingerprintSha256)) c.fail("G352_3", "REJECTED_PROBE_FINGERPRINT_MALFORMED");
    if (probe.workloadId !== pk.workloadId) c.fail("G352_3", "REJECTED_PROBE_WORKLOAD_ID_MISMATCH");

    // G352_4 constraint graph + 5-term conservation
    let nodes: Record<string, unknown>[] = [];
    if (!isRecord(pk.constraintGraph) || graph.graphPresent !== true) c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_MISSING");
    if (!Array.isArray(graph.nodes)) {
      c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_NODES_MISSING");
    } else if (graph.nodes.length !== 5 || !graph.nodes.every((n) => isRecord(n))) {
      c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_NOT_FIVE_TERMS");
    } else {
      nodes = graph.nodes as Record<string, unknown>[];
    }
    if (graph.conservationResidual !== 0) c.fail("G352_4", "REJECTED_NONZERO_CONSERVATION_RESIDUAL");
    const breakdown = nodes.length === 5 ? breakdownFromNodes(nodes) : null;
    if (nodes.length === 5 && !breakdown) c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_TERMS_INVALID");
    if (breakdown) {
      const sum = sumFabricCostBreakdown(breakdown);
      if (!(sum > 0)) c.fail("G352_4", "REJECTED_TOTAL_COST_NOT_POSITIVE");
      if (graph.totalCostUnits !== sum) c.fail("G352_4", "REJECTED_TOTAL_COST_SUM_MISMATCH");
      if (graph.declaredTotalCostUnits !== sum) c.fail("G352_4", "REJECTED_DECLARED_TOTAL_COST_MISMATCH");
      let shareSum = 0;
      for (const n of nodes) {
        const t = n.termId as ConstraintTermId;
        const share = n.costShare;
        if (typeof share !== "number" || !Number.isFinite(share) || share < 0) {
          c.fail("G352_4", "REJECTED_COST_SHARE_INVALID");
          continue;
        }
        shareSum += share;
        if (sum > 0 && Math.abs(share - (n.costUnits as number) / sum) > M352_SHARE_SUM_TOLERANCE) {
          c.fail("G352_4", "REJECTED_COST_SHARE_INCONSISTENT_WITH_UNITS:" + t);
        }
      }
      if (Math.abs(shareSum - 1) > M352_SHARE_SUM_TOLERANCE) c.fail("G352_4", "REJECTED_COST_SHARES_DO_NOT_SUM_TO_ONE");
      if (typeof graph.shareSum !== "number" || Math.abs(graph.shareSum - 1) > M352_SHARE_SUM_TOLERANCE) {
        c.fail("G352_4", "REJECTED_DECLARED_SHARE_SUM_NOT_ONE");
      }
      // Live M328 ledger cross-check of exact 5-term conservation.
      const ledger = evaluateFabricValueEntry({
        entryId: "m352-gate-" + String(pk.workloadId),
        workloadId: typeof pk.workloadId === "string" && pk.workloadId.length > 0 ? pk.workloadId : "m352-unknown",
        scaleTier: "CELL",
        provenance: "CPU_LIVE",
        verifiedUsefulComputation: graph.verifiedUsefulComputation,
        costBreakdown: breakdown,
        totalCostUnits: sum,
      });
      if (!ledger.ok) {
        c.fail("G352_4", "REJECTED_M328_LEDGER:" + ledger.rejectionCodes.join("|"));
      } else if (ledger.entry.conservationResidual !== 0) {
        c.fail("G352_4", "REJECTED_M328_CONSERVATION_RESIDUAL_NONZERO");
      }
    }
    if (!isHex64(graph.graphSha256)) c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_DIGEST_MALFORMED");
    if (graph.workloadId !== pk.workloadId) c.fail("G352_4", "REJECTED_CONSTRAINT_GRAPH_WORKLOAD_ID_MISMATCH");

    // G352_5 dominant bottleneck + worker envelope
    if (nodes.length === 5) {
      let maxShare = -Infinity;
      for (const n of nodes) if (typeof n.costShare === "number" && n.costShare > maxShare) maxShare = n.costShare;
      const maxTerms = nodes
        .filter((n) => typeof n.costShare === "number" && Math.abs(n.costShare - maxShare) <= M352_SHARE_SUM_TOLERANCE)
        .map((n) => n.termId as ConstraintTermId);
      if (typeof graph.dominantTerm !== "string" || !maxTerms.includes(graph.dominantTerm as ConstraintTermId)) {
        c.fail("G352_5", "REJECTED_DOMINANT_TERM_NOT_MAX_COST_SHARE");
      } else if (graph.dominantBottleneck !== M352_TERM_TO_BOTTLENECK[graph.dominantTerm as ConstraintTermId]) {
        c.fail("G352_5", "REJECTED_DOMINANT_BOTTLENECK_MISMATCH");
      }
      if (breakdown) {
        const ledger = evaluateFabricValueEntry({
          entryId: "m352-dominant-" + String(pk.workloadId),
          workloadId: typeof pk.workloadId === "string" && pk.workloadId.length > 0 ? pk.workloadId : "m352-unknown",
          scaleTier: "CELL",
          provenance: "CPU_LIVE",
          verifiedUsefulComputation: graph.verifiedUsefulComputation,
          costBreakdown: breakdown,
          totalCostUnits: sumFabricCostBreakdown(breakdown),
        });
        if (ledger.ok && typeof graph.dominantTerm === "string" && (M352_TERM_IDS as readonly string[]).includes(graph.dominantTerm)) {
          const expected = TERM_TO_M328_COMPONENT[graph.dominantTerm as ConstraintTermId];
          const dominantComponent: string = ledger.entry.dominantCostComponent;
          // M328 breaks ties by its own canonical order; accept any term tied for the maximum.
          const tiedComponents = maxTerms.map((t) => TERM_TO_M328_COMPONENT[t]);
          if (dominantComponent !== expected && !tiedComponents.includes(dominantComponent)) {
            c.fail("G352_5", "REJECTED_M328_DOMINANT_COMPONENT_MISMATCH");
          }
        }
      }
    } else {
      c.fail("G352_5", "REJECTED_DOMINANT_BOTTLENECK_UNVERIFIABLE_WITHOUT_GRAPH");
    }
    const minW = graph.minWorkers;
    const maxW = graph.maxWorkers;
    if (!isPositiveInteger(minW) || !isPositiveInteger(maxW) || !(1 <= minW && minW <= maxW)) {
      c.fail("G352_5", "REJECTED_WORKER_ENVELOPE_INFEASIBLE");
    }

    // G352_6 M331 regime guard
    if (M331_GLOBAL_GUARD_STATUS !== M352_LOO_CV_GATE_STATUS) c.fail("G352_6", "REJECTED_LIVE_M331_GUARD_DRIFT");
    if (graph.looCvGateStatus !== M352_LOO_CV_GATE_STATUS) c.fail("G352_6", "REJECTED_LOO_CV_GATE_STATUS_NOT_BLOCKED");
    if (graph.cannotUnlockGlobalGate !== true) c.fail("G352_6", "REJECTED_CANNOT_UNLOCK_GLOBAL_GATE_NOT_TRUE");

    // G352_7 independent oracle
    if (!isRecord(pk.oracle)) c.fail("G352_7", "REJECTED_ORACLE_EVIDENCE_MISSING");
    if (oracle.verdict !== "VERIFIED_USEFUL_COMPUTATION") c.fail("G352_7", "REJECTED_ORACLE_VERDICT_NOT_VERIFIED");
    if (oracle.replayDeterministic !== true) c.fail("G352_7", "REJECTED_ORACLE_REPLAY_NOT_DETERMINISTIC");
    if (typeof oracle.verifiedUsefulComputationUnits !== "number" || !Number.isFinite(oracle.verifiedUsefulComputationUnits) || !(oracle.verifiedUsefulComputationUnits > 0)) {
      c.fail("G352_7", "REJECTED_VERIFIED_USEFUL_COMPUTATION_NOT_POSITIVE");
    }
    if (oracle.conservationResidual !== 0) c.fail("G352_7", "REJECTED_ORACLE_CONSERVATION_RESIDUAL_NONZERO");
    if (!isHex64(oracle.verificationSha256)) c.fail("G352_7", "REJECTED_ORACLE_VERIFICATION_DIGEST_MALFORMED");
    if (oracle.workloadId !== pk.workloadId) c.fail("G352_7", "REJECTED_ORACLE_WORKLOAD_ID_MISMATCH");

    // G352_8 Virtual Silicon containment
    if (pk.virtualSiliconEvidenceOnly !== true) c.fail("G352_8", "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY");
    if (pk.canOverrideCpuGate !== false) c.fail("G352_8", "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
    if (pk.virtualSiliconStatus !== "SIMULATION_ONLY") c.fail("G352_8", "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY");

    // G352_9 commercial honesty
    if (pk.acquisitionGateStatus !== "LOCKED_0_OF_5") c.fail("G352_9", "REJECTED_ACQUISITION_GATE_NOT_LOCKED_0_OF_5");
    if (pk.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") c.fail("G352_9", "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST");
    if (pk.autoMergeAllowed !== false) c.fail("G352_9", "REJECTED_AUTO_MERGE_NOT_ALLOWED");
    if (pk.claimedAchievedSavings !== false) c.fail("G352_9", "REJECTED_ACHIEVED_SAVINGS_CLAIMED");
    if (pk.productionCustomerRunCount === 0 && pk.customerSavingsStatus === "MEASURED_CUSTOMER_RUN") {
      c.fail("G352_9", "REJECTED_CUSTOMER_SAVINGS_CLAIMED_WITHOUT_RUNS");
    }

    // G352_10 signed discovery dossier
    const dossier = pk.discoveryDossier;
    const signature = pk.discoveryDossierSha256;
    if (!isRecord(dossier)) {
      c.fail("G352_10", "REJECTED_DISCOVERY_DOSSIER_MISSING");
    } else {
      const recomputed = canonicalSha256(dossier);
      if (!isHex64(signature)) c.fail("G352_10", "REJECTED_DISCOVERY_DOSSIER_SIGNATURE_MALFORMED");
      else if (signature !== recomputed) c.fail("G352_10", "REJECTED_DISCOVERY_DOSSIER_SIGNATURE_MISMATCH");
      const expected = deriveM352DiscoveryDossier(pk);
      if (canonicalJson(dossier) !== canonicalJson(expected)) {
        c.fail("G352_10", "REJECTED_DISCOVERY_DOSSIER_DOES_NOT_MATCH_EVIDENCE");
      }
    }
  }

  const checks = c.results();
  const failedCheckIds = checks.filter((x) => !x.passed).map((x) => x.checkId);
  const failureReasons: { checkId: M352CheckId; reason: string }[] = [];
  for (const x of checks) for (const r of x.reasons) failureReasons.push({ checkId: x.checkId, reason: r });
  const evidenceChecksPassed = failedCheckIds.length === 0;

  // Production customer-run rule (matching M332): zero production customer runs can never be
  // customer-facing acceptance, and a dishonest run count is rejected.
  const scope: M352EvaluationScope | "UNKNOWN" =
    pk.evaluationScope === "EXAMPLE_REFERENCE_CASE" || pk.evaluationScope === "PRODUCTION_CUSTOMER_ACCEPTANCE"
      ? pk.evaluationScope
      : "UNKNOWN";
  const runCount = pk.productionCustomerRunCount;
  const runCountValid = isNonNegativeInteger(runCount);
  let productionRuleRespected = scope !== "UNKNOWN" && runCountValid;
  let customerFacing: M352CustomerFacingAcceptance;
  if (scope === "PRODUCTION_CUSTOMER_ACCEPTANCE" && runCountValid && runCount === 0) {
    productionRuleRespected = false;
  }
  if (!evidenceChecksPassed) {
    customerFacing = {
      status: "BLOCKED_FAIL_CLOSED",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      productionCustomerRunCount: runCountValid ? runCount : null,
      reason: "EVIDENCE_CHECKS_FAILED",
    };
  } else if (scope === "UNKNOWN" || !runCountValid) {
    customerFacing = {
      status: "BLOCKED_FAIL_CLOSED",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      productionCustomerRunCount: runCountValid ? runCount : null,
      reason: "UNKNOWN_SCOPE_OR_INVALID_CUSTOMER_RUN_COUNT",
    };
  } else if (runCount === 0) {
    customerFacing = {
      status: "BLOCKED_FAIL_CLOSED",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      productionCustomerRunCount: 0,
      reason:
        scope === "PRODUCTION_CUSTOMER_ACCEPTANCE"
          ? "PRODUCTION_CUSTOMER_RUNS_UNMEASURED"
          : "EXAMPLE_REFERENCE_CASE_NOT_CUSTOMER_DATA",
    };
  } else {
    // Customer runs are never accepted by this gate; customer acceptance belongs to M332.
    customerFacing = {
      status: "BLOCKED_FAIL_CLOSED",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      productionCustomerRunCount: runCount,
      reason: "CUSTOMER_ACCEPTANCE_DEFERRED_TO_M332",
    };
  }

  // Reference evidence may proceed to strategy selection; production acceptance with zero runs may not.
  const productionScopeBlocks = scope === "PRODUCTION_CUSTOMER_ACCEPTANCE" && (!runCountValid || runCount === 0);
  const scopeValid = scope !== "UNKNOWN" && runCountValid;
  const ready = evidenceChecksPassed && scopeValid && !productionScopeBlocks;
  const signatureOut = ready && isHex64(pk.discoveryDossierSha256) ? pk.discoveryDossierSha256 : null;

  return {
    gateContract: M352_CONTRACT,
    milestone: M352_MILESTONE,
    workloadId,
    evaluationScope: scope,
    decision: ready ? "READY_FOR_STRATEGY_SELECTION" : "BLOCKED_FAIL_CLOSED",
    clearedForStrategySelection: ready,
    discoveryDossierSha256: signatureOut,
    checks,
    passedCheckCount: checks.filter((x) => x.passed).length,
    failedCheckIds,
    failureReasons,
    evidenceChecksPassed,
    productionCustomerRunRuleRespected: productionRuleRespected && !productionScopeBlocks ? true : scope === "EXAMPLE_REFERENCE_CASE" && runCountValid,
    customerFacingAcceptance: customerFacing,
    nextLoopStage: ready ? M352_NEXT_LOOP_STAGE : null,
    honesty: M352_HONESTY,
  };
}

// ---------------------------------------------------------------------------
// Production-state evaluation (live M332 cross-check)
// ---------------------------------------------------------------------------

export interface M352ProductionStateEvaluation {
  readonly label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE";
  readonly productionCustomerRunCount: 0;
  readonly gate: M352GateEvaluation;
  readonly m332ProductionCustomerStatus: {
    readonly status: string;
    readonly accepted: boolean;
    readonly evaluationScope: string;
    readonly realCustomerRunCount: number | null;
    readonly customerRunStatus: string | null;
    readonly failedCheckIds: readonly string[];
    readonly rejectionCodes: readonly string[];
  };
  readonly customerFacingAcceptanceStatus: "BLOCKED_FAIL_CLOSED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly matchesM332: boolean;
}

export function evaluateM352ProductionZeroCustomerRunState(): M352ProductionStateEvaluation {
  const gate = evaluateIntakeToDiscoveryGate(buildM352ProductionZeroCustomerRunPacket());
  const m332 = evaluateDistributedAcceptanceGate(buildM332ProductionCustomerStatusCase());
  const matchesM332 =
    m332.status === "BLOCKED_FAIL_CLOSED" &&
    m332.accepted === false &&
    gate.decision === "BLOCKED_FAIL_CLOSED" &&
    gate.customerFacingAcceptance.status === "BLOCKED_FAIL_CLOSED" &&
    gate.customerFacingAcceptance.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    m332.realCustomerRunCount === 0 &&
    m332.customerRunStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN";
  return {
    label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE",
    productionCustomerRunCount: 0,
    gate,
    m332ProductionCustomerStatus: {
      status: m332.status,
      accepted: m332.accepted,
      evaluationScope: m332.evaluationScope,
      realCustomerRunCount: m332.realCustomerRunCount,
      customerRunStatus: m332.customerRunStatus,
      failedCheckIds: [...m332.failedCheckIds],
      rejectionCodes: [...m332.rejectionCodes],
    },
    customerFacingAcceptanceStatus: "BLOCKED_FAIL_CLOSED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    matchesM332,
  };
}

// ---------------------------------------------------------------------------
// Adversarial fail-closed probes
// ---------------------------------------------------------------------------

export interface M352AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly targetedChecks: readonly M352CheckId[];
  readonly decision: M352GateDecision;
  readonly failedCheckIds: readonly M352CheckId[];
  readonly blockedFailClosed: boolean;
  readonly clearedForStrategySelection: boolean;
  readonly discoveryDossierSha256: string | null;
  readonly targetedChecksFailed: boolean;
}

type Mutable = Record<string, unknown>;

function clonePacket(index: number): Mutable {
  return JSON.parse(JSON.stringify(buildM352ReferencePackets()[index])) as Mutable;
}

function sub(obj: Mutable, key: string): Mutable {
  return obj[key] as Mutable;
}

interface ProbeSpec {
  readonly id: string;
  readonly description: string;
  readonly targetedChecks: readonly M352CheckId[];
  readonly build: () => unknown;
}

/** Applies a mutation; reseals the dossier (updating it to the mutated evidence) unless keepSeal. */
function probe(index: number, mutate: (p: Mutable) => void, reseal = true): () => unknown {
  return () => {
    const p = clonePacket(index);
    mutate(p);
    if (!reseal) return p;
    return sealM352Packet(p);
  };
}

function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}

const PROBE_SPECS: readonly ProbeSpec[] = Object.freeze([
  // G352_1
  {
    id: "WL352-P01",
    description: "forged intake receipt digest",
    targetedChecks: ["G352_1"],
    build: probe(0, (p) => {
      sub(p, "intake").intakeReceiptSha256 = "f".repeat(64);
    }),
  },
  {
    id: "WL352-P02",
    description: "intake receipt body tampered after admission (tenantId swapped)",
    targetedChecks: ["G352_1"],
    build: probe(1, (p) => {
      sub(sub(p, "intake"), "intakeReceipt").tenantId = "tenant-intruder";
    }),
  },
  {
    id: "WL352-P03",
    description: "cross-tenant isolation declared",
    targetedChecks: ["G352_1"],
    build: probe(2, (p) => {
      sub(p, "intake").tenantIsolation = "CROSS_TENANT";
    }),
  },
  {
    id: "WL352-P04",
    description: "empty acquiringAgentId",
    targetedChecks: ["G352_1"],
    build: probe(3, (p) => {
      sub(p, "intake").acquiringAgentId = "";
    }),
  },
  {
    id: "WL352-P05",
    description: "blank tenantId",
    targetedChecks: ["G352_1"],
    build: probe(0, (p) => {
      sub(p, "intake").tenantId = "   ";
    }),
  },
  {
    id: "WL352-P06",
    description: "intake not admitted",
    targetedChecks: ["G352_1"],
    build: probe(1, (p) => {
      sub(p, "intake").admissionStatus = "REJECTED_FAIL_CLOSED";
    }),
  },
  {
    id: "WL352-P07",
    description: "intake receipt body missing",
    targetedChecks: ["G352_1"],
    build: probe(2, (p) => {
      delete sub(p, "intake").intakeReceipt;
    }),
  },
  // G352_2
  { id: "WL352-P08", description: "GPU substrate claim", targetedChecks: ["G352_2"], build: probe(0, (p) => { p.substrate = "GPU"; }) },
  { id: "WL352-P09", description: "TPU substrate claim", targetedChecks: ["G352_2"], build: probe(1, (p) => { p.substrate = "TPU"; }) },
  { id: "WL352-P10", description: "HBM substrate claim", targetedChecks: ["G352_2"], build: probe(2, (p) => { p.substrate = "HBM"; }) },
  { id: "WL352-P11", description: "FPGA probe substrate claim", targetedChecks: ["G352_2"], build: probe(3, (p) => { sub(p, "probe").substrate = "FPGA"; }) },
  { id: "WL352-P12", description: "RDMA intake substrate claim", targetedChecks: ["G352_2"], build: probe(0, (p) => { sub(p, "intake").executionSubstrate = "RDMA"; }) },
  { id: "WL352-P13", description: "ASIC substrate claim", targetedChecks: ["G352_2"], build: probe(1, (p) => { p.substrate = "ASIC"; }) },
  { id: "WL352-P14", description: "lowercase cpu_live substrate", targetedChecks: ["G352_2"], build: probe(2, (p) => { p.substrate = "cpu_live"; }) },
  // G352_3
  { id: "WL352-P15", description: "probe parity false", targetedChecks: ["G352_3"], build: probe(0, (p) => { sub(p, "probe").probeParityVerified = false; }) },
  { id: "WL352-P16", description: "workersExecuted = 0", targetedChecks: ["G352_3"], build: probe(1, (p) => { sub(p, "probe").workersExecuted = 0; }) },
  { id: "WL352-P17", description: "workersExecuted = 1 (single worker, not multi-worker)", targetedChecks: ["G352_3"], build: probe(2, (p) => { sub(p, "probe").workersExecuted = 1; }) },
  {
    id: "WL352-P18",
    description: "partitioned digest differs from reference digest",
    targetedChecks: ["G352_3"],
    build: probe(3, (p) => {
      const pr = sub(p, "probe");
      pr.partitionedDigestSha256 = flipHex(String(pr.partitionedDigestSha256));
    }),
  },
  { id: "WL352-P19", description: "worker execution not observed", targetedChecks: ["G352_3"], build: probe(0, (p) => { sub(p, "probe").workerExecutionObserved = false; }) },
  // G352_4
  { id: "WL352-P20", description: "non-zero conservation residual", targetedChecks: ["G352_4"], build: probe(1, (p) => { sub(p, "constraintGraph").conservationResidual = 1; }) },
  {
    id: "WL352-P21",
    description: "cost shares do not sum to 1.0",
    targetedChecks: ["G352_4"],
    build: probe(2, (p) => {
      const nodes = sub(p, "constraintGraph").nodes as Mutable[];
      nodes[1].costShare = (nodes[1].costShare as number) + 0.05;
    }),
  },
  { id: "WL352-P22", description: "constraint graph absent", targetedChecks: ["G352_4"], build: probe(3, (p) => { sub(p, "constraintGraph").graphPresent = false; }) },
  {
    id: "WL352-P23",
    description: "declared total cost drifts from 5-term sum",
    targetedChecks: ["G352_4"],
    build: probe(0, (p) => {
      sub(p, "constraintGraph").declaredTotalCostUnits = 10001;
    }),
  },
  {
    id: "WL352-P24",
    description: "constraint graph missing one term",
    targetedChecks: ["G352_4"],
    build: probe(1, (p) => {
      const g = sub(p, "constraintGraph");
      g.nodes = (g.nodes as Mutable[]).slice(0, 4);
    }),
  },
  // G352_5
  { id: "WL352-P25", description: "dominant bottleneck mismatch", targetedChecks: ["G352_5"], build: probe(0, (p) => { sub(p, "constraintGraph").dominantBottleneck = "MEMORY_STRIDE_BOUND"; }) },
  { id: "WL352-P26", description: "dominant term is not the max cost share", targetedChecks: ["G352_5"], build: probe(1, (p) => { sub(p, "constraintGraph").dominantTerm = "compute"; sub(p, "constraintGraph").dominantBottleneck = "COMPUTE_BOUND"; }) },
  { id: "WL352-P27", description: "minWorkers = 0", targetedChecks: ["G352_5"], build: probe(2, (p) => { sub(p, "constraintGraph").minWorkers = 0; }) },
  { id: "WL352-P28", description: "minWorkers greater than maxWorkers", targetedChecks: ["G352_5"], build: probe(3, (p) => { sub(p, "constraintGraph").minWorkers = 4; sub(p, "constraintGraph").maxWorkers = 2; }) },
  { id: "WL352-P29", description: "fractional maxWorkers", targetedChecks: ["G352_5"], build: probe(0, (p) => { sub(p, "constraintGraph").maxWorkers = 2.5; }) },
  // G352_6
  { id: "WL352-P30", description: "looCvGateStatus = PASSED", targetedChecks: ["G352_6"], build: probe(1, (p) => { sub(p, "constraintGraph").looCvGateStatus = "PASSED"; }) },
  { id: "WL352-P31", description: "cannotUnlockGlobalGate = false", targetedChecks: ["G352_6"], build: probe(2, (p) => { sub(p, "constraintGraph").cannotUnlockGlobalGate = false; }) },
  // G352_7
  { id: "WL352-P32", description: "oracle unverified", targetedChecks: ["G352_7"], build: probe(3, (p) => { sub(p, "oracle").verdict = "REJECTED_UNVERIFIED"; }) },
  { id: "WL352-P33", description: "oracle replay non-deterministic", targetedChecks: ["G352_7"], build: probe(0, (p) => { sub(p, "oracle").replayDeterministic = false; }) },
  { id: "WL352-P34", description: "verified useful computation units = 0", targetedChecks: ["G352_7"], build: probe(1, (p) => { sub(p, "oracle").verifiedUsefulComputationUnits = 0; }) },
  { id: "WL352-P35", description: "oracle evidence missing", targetedChecks: ["G352_7"], build: probe(2, (p) => { delete p.oracle; }) },
  // G352_8
  { id: "WL352-P36", description: "canOverrideCpuGate = true", targetedChecks: ["G352_8"], build: probe(3, (p) => { p.canOverrideCpuGate = true; }) },
  { id: "WL352-P37", description: "virtualSiliconEvidenceOnly = false", targetedChecks: ["G352_8"], build: probe(0, (p) => { p.virtualSiliconEvidenceOnly = false; }) },
  { id: "WL352-P38", description: "Virtual Silicon claimed CPU_LIVE", targetedChecks: ["G352_8"], build: probe(1, (p) => { p.virtualSiliconStatus = "CPU_LIVE"; }) },
  // G352_9
  { id: "WL352-P39", description: "acquisitionGateStatus = UNLOCKED", targetedChecks: ["G352_9"], build: probe(2, (p) => { p.acquisitionGateStatus = "UNLOCKED"; }) },
  { id: "WL352-P40", description: "autoMergeAllowed = true", targetedChecks: ["G352_9"], build: probe(3, (p) => { p.autoMergeAllowed = true; }) },
  { id: "WL352-P41", description: "customer savings claimed measured", targetedChecks: ["G352_9"], build: probe(0, (p) => { p.customerSavingsStatus = "MEASURED_CUSTOMER_RUN"; }) },
  { id: "WL352-P42", description: "achieved savings claimed", targetedChecks: ["G352_9"], build: probe(1, (p) => { p.claimedAchievedSavings = true; }) },
  // G352_10
  {
    id: "WL352-P43",
    description: "tampered dossier digest",
    targetedChecks: ["G352_10"],
    build: probe(2, (p) => {
      p.discoveryDossierSha256 = flipHex(String(p.discoveryDossierSha256));
    }, false),
  },
  {
    id: "WL352-P44",
    description: "dossier body altered without re-signing",
    targetedChecks: ["G352_10"],
    build: probe(3, (p) => {
      sub(p, "discoveryDossier").tenantId = "tenant-other";
    }, false),
  },
  {
    id: "WL352-P45",
    description: "evidence altered after signing (dossier stale)",
    targetedChecks: ["G352_10"],
    build: probe(0, (p) => {
      sub(p, "probe").structuralFingerprintSha256 = flipHex(String(sub(p, "probe").structuralFingerprintSha256));
    }, false),
  },
  {
    id: "WL352-P46",
    description: "dossier re-signed but bound to a different upstream manifest set",
    targetedChecks: ["G352_10"],
    build: probe(1, (p) => {
      const d = { ...sub(p, "discoveryDossier"), upstreamManifestSha256: ["0".repeat(64)] };
      p.discoveryDossier = d;
      p.discoveryDossierSha256 = canonicalSha256(d);
    }, false),
  },
  { id: "WL352-P47", description: "discovery dossier missing", targetedChecks: ["G352_10"], build: probe(2, (p) => { delete p.discoveryDossier; }, false) },
  // combinations
  {
    id: "WL352-P48",
    description: "combination: GPU claim + parity false + oracle unverified",
    targetedChecks: ["G352_2", "G352_3", "G352_7"],
    build: probe(0, (p) => {
      p.substrate = "GPU";
      sub(p, "probe").probeParityVerified = false;
      sub(p, "oracle").verdict = "REJECTED_UNVERIFIED";
    }),
  },
  {
    id: "WL352-P49",
    description: "combination: forged receipt + LOO_CV PASSED + acquisition UNLOCKED + tampered dossier",
    targetedChecks: ["G352_1", "G352_6", "G352_9", "G352_10"],
    build: probe(1, (p) => {
      sub(p, "intake").intakeReceiptSha256 = "e".repeat(64);
      sub(p, "constraintGraph").looCvGateStatus = "PASSED";
      p.acquisitionGateStatus = "UNLOCKED";
      const sealed = sealM352Packet(p);
      p.discoveryDossier = sealed.discoveryDossier;
      p.discoveryDossierSha256 = flipHex(String(sealed.discoveryDossierSha256));
    }, false),
  },
  {
    id: "WL352-P50",
    description: "combination: canOverrideCpuGate true + autoMergeAllowed true + non-zero residual",
    targetedChecks: ["G352_4", "G352_8", "G352_9"],
    build: probe(2, (p) => {
      p.canOverrideCpuGate = true;
      p.autoMergeAllowed = true;
      sub(p, "constraintGraph").conservationResidual = -3;
    }),
  },
  {
    id: "WL352-P51",
    description: "combination: workersExecuted = 0 + dominant bottleneck mismatch + Virtual Silicon not evidence only",
    targetedChecks: ["G352_3", "G352_5", "G352_8"],
    build: probe(3, (p) => {
      sub(p, "probe").workersExecuted = 0;
      sub(p, "constraintGraph").dominantBottleneck = "SPAWN_OVERHEAD_BOUND";
      p.virtualSiliconEvidenceOnly = false;
    }),
  },
  {
    id: "WL352-P52",
    description: "combination: every check toggled",
    targetedChecks: ["G352_1", "G352_2", "G352_3", "G352_4", "G352_5", "G352_6", "G352_7", "G352_8", "G352_9", "G352_10"],
    build: probe(0, (p) => {
      sub(p, "intake").tenantIsolation = "CROSS_TENANT";
      p.substrate = "TPU";
      sub(p, "probe").workersExecuted = 0;
      sub(p, "constraintGraph").conservationResidual = 7;
      sub(p, "constraintGraph").minWorkers = 0;
      sub(p, "constraintGraph").cannotUnlockGlobalGate = false;
      sub(p, "oracle").replayDeterministic = false;
      p.canOverrideCpuGate = true;
      p.autoMergeAllowed = true;
      const sealed = sealM352Packet(p);
      p.discoveryDossier = sealed.discoveryDossier;
      p.discoveryDossierSha256 = "a".repeat(64);
    }, false),
  },
  // malformed
  { id: "WL352-P53", description: "packet is null", targetedChecks: [...M352_CHECK_IDS], build: () => null },
  { id: "WL352-P54", description: "packet is an array", targetedChecks: [...M352_CHECK_IDS], build: () => [] },
  { id: "WL352-P55", description: "packet is a string", targetedChecks: [...M352_CHECK_IDS], build: () => "CPU_LIVE" },
  {
    id: "WL352-P56",
    description: "unknown evaluation scope",
    targetedChecks: [],
    build: probe(1, (p) => {
      p.evaluationScope = "MARKETING_CLAIM";
    }),
  },
  {
    id: "WL352-P57",
    description: "negative production customer run count",
    targetedChecks: [],
    build: probe(2, (p) => {
      p.productionCustomerRunCount = -1;
    }),
  },
  {
    id: "WL352-P58",
    description: "production acceptance scope with zero customer runs",
    targetedChecks: [],
    build: () => buildM352ProductionZeroCustomerRunPacket(),
  },
]);

export function runM352AdversarialProbes(): M352AdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const d = evaluateIntakeToDiscoveryGate(spec.build());
    const blocked =
      d.decision === "BLOCKED_FAIL_CLOSED" &&
      d.clearedForStrategySelection === false &&
      d.discoveryDossierSha256 === null &&
      d.customerFacingAcceptance.status === "BLOCKED_FAIL_CLOSED";
    return {
      probeId: spec.id,
      description: spec.description,
      targetedChecks: spec.targetedChecks,
      decision: d.decision,
      failedCheckIds: d.failedCheckIds,
      blockedFailClosed: blocked,
      clearedForStrategySelection: d.clearedForStrategySelection,
      discoveryDossierSha256: d.discoveryDossierSha256,
      targetedChecksFailed: spec.targetedChecks.every((id) => d.failedCheckIds.includes(id)),
    };
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M352ReferenceEvaluationRecord {
  readonly workloadId: string;
  readonly evaluationScope: M352EvaluationScope | "UNKNOWN";
  readonly decision: M352GateDecision;
  readonly clearedForStrategySelection: boolean;
  readonly passedCheckCount: number;
  readonly failedCheckIds: readonly M352CheckId[];
  readonly intakeReceiptSha256: unknown;
  readonly dominantBottleneck: unknown;
  readonly discoveryDossierSha256: string | null;
  readonly dossierSignatureRecomputes: boolean;
  readonly customerFacingAcceptanceStatus: string;
  readonly customerSavingsStatus: string;
}

export function buildM352IntakeDiscoveryGateManifest() {
  const packets = buildM352ReferencePackets();
  const referenceEvaluations: M352ReferenceEvaluationRecord[] = packets.map((packet) => {
    const d = evaluateIntakeToDiscoveryGate(packet);
    const dossier = packet.discoveryDossier;
    return {
      workloadId: String(packet.workloadId),
      evaluationScope: d.evaluationScope,
      decision: d.decision,
      clearedForStrategySelection: d.clearedForStrategySelection,
      passedCheckCount: d.passedCheckCount,
      failedCheckIds: d.failedCheckIds,
      intakeReceiptSha256: rec(packet.intake).intakeReceiptSha256,
      dominantBottleneck: rec(packet.constraintGraph).dominantBottleneck,
      discoveryDossierSha256: d.discoveryDossierSha256,
      dossierSignatureRecomputes: isRecord(dossier) && canonicalSha256(dossier) === packet.discoveryDossierSha256,
      customerFacingAcceptanceStatus: d.customerFacingAcceptance.status,
      customerSavingsStatus: d.customerFacingAcceptance.customerSavingsStatus,
    };
  });
  const production = evaluateM352ProductionZeroCustomerRunState();
  const probes = runM352AdversarialProbes();
  const readyCount = referenceEvaluations.filter(
    (r) => r.decision === "READY_FOR_STRATEGY_SELECTION" && r.passedCheckCount === 10 && isHex64(r.discoveryDossierSha256),
  ).length;
  const blockedProbes = probes.filter((x) => x.blockedFailClosed).length;
  const body = {
    contract: M352_CONTRACT,
    dossierContract: M352_DOSSIER_CONTRACT,
    milestone: M352_MILESTONE,
    prPosition: M352_PR_POSITION,
    sequence: M352_SEQUENCE,
    loopStage: M352_LOOP_STAGE,
    nextLoopStage: M352_NEXT_LOOP_STAGE,
    upstreamStages: M352_UPSTREAM_STAGES,
    upstreamPublishedManifests: M352_UPSTREAM_PUBLISHED_MANIFESTS,
    valueDefinition: M352_VALUE_DEFINITION,
    newFiles: M352_NEW_FILES,
    checkIds: M352_CHECK_IDS,
    checkDescriptions: M352_CHECK_DESCRIPTIONS,
    liveImportedLandedModules: [
      "src/lib/distributed-fabric/m328-system-value-ledger.ts",
      "src/lib/distributed-fabric/m331-regime-calibration-analysis.ts",
      "src/lib/distributed-fabric/m332-distributed-acceptance-gate.ts",
    ],
    liveM331GlobalGuardStatus: M331_GLOBAL_GUARD_STATUS,
    referencePackets: packets,
    referenceEvaluations,
    referencePacketCount: packets.length,
    referenceReadyCount: readyCount,
    allReferencePacketsReady: readyCount === packets.length && packets.length === 4,
    productionZeroCustomerRunState: production,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesBlockedCount: blockedProbes,
    allAdversarialProbesBlockedFailClosed: probes.length >= 30 && blockedProbes === probes.length,
    gateIsEvidenceOnly: true as const,
    executesWorkload: false as const,
    selectsStrategy: false as const,
    substrateStatus: M352_HONESTY.substrateStatus,
    gpuTpuStatus: M352_HONESTY.gpuTpuStatus,
    virtualSiliconStatus: M352_HONESTY.virtualSiliconStatus,
    physicalChipStatus: M352_HONESTY.physicalChipStatus,
    acquisitionGateStatus: M352_HONESTY.acquisitionGateStatus,
    customerSavingsStatus: M352_HONESTY.customerSavingsStatus,
    physicalBoardStatus: M352_HONESTY.physicalBoardStatus,
    autoMergeAllowed: M352_HONESTY.autoMergeAllowed,
    honesty: M352_HONESTY,
    honestyFooter: M352_HONESTY_FOOTER,
  };
  return { ...body, m352IntakeDiscoveryGateManifestSha256: canonicalSha256(body) };
}
