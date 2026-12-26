/**
 * M362 Read-Only Agent-Workload Loop Studio API
 * (aethel.agent-workload-loop.m362-workload-loop-studio-api/1).
 * PR 15 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout.
 * Completes Pass 3 and serves the Pass 4 /workbench UI panels.
 *
 * Assembles a deterministic, read-only, fail-closed JSON snapshot of the agent-acquired
 * distributed workload loop: agent intake -> constraint discovery -> strategy selection ->
 * recursive verified improvement -> agent-acquisition growth bridge.
 *
 * Merge-order safety: live-imports ONLY modules already landed on origin/main
 * (M348, M349, M350, M351, M352, M353, M354, M355, M356, M357).
 * M358, M359, M360 and M361 are referenced by their published manifest SHA-256 seals only;
 * their files are never imported.
 *
 * Determinism: measured wall-clock timings from the live CPU_LIVE probes are never copied into
 * the payload; only structural, digest-sealed results are served.
 *
 * Honesty: CPU is the sole live customer execution substrate (CPU_LIVE_SOLE_LIVE). GPU/TPU
 * NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, never overrides the CPU_LIVE
 * gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED_0_OF_5.
 * Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  admitM348ReferenceBatch,
  buildM348AgentWorkloadIntakeManifest,
  type M348AcquisitionChannel,
} from "./m348-agent-workload-intake";
import { runM349ConstraintDiscovery } from "./m349-constraint-discovery-probe";
import { buildM350ConstraintGraphManifest, validateConstraintGraph } from "./m350-constraint-graph-classifier";
import { buildM351VerificationOracleManifest } from "./m351-workload-verification-oracle";
import { buildM352IntakeDiscoveryGateManifest } from "./m352-intake-discovery-gate";
import { buildM353StrategySpaceManifest } from "./m353-strategy-space-synthesizer";
import { buildM354VsStrategyRankerManifest } from "./m354-vs-strategy-ranker";
import { runM355CpuLiveStrategyRunner } from "./m355-cpu-live-strategy-runner";
import { buildM356StrategyMemoryTransferManifest } from "./m356-strategy-memory-transfer";
import { buildM357StrategyFalsificationManifest } from "./m357-strategy-falsification-audit";

export const M362_CONTRACT = "aethel.agent-workload-loop.m362-workload-loop-studio-api/1" as const;
export const M362_ERROR_CONTRACT = "aethel.agent-workload-loop.m362-workload-loop-studio-api-error/1" as const;
export const M362_MANIFEST_CONTRACT = "aethel.agent-workload-loop.m362-workload-loop-studio-api-manifest/1" as const;
export const M362_MILESTONE = "M362" as const;
export const M362_PR_POSITION = "PR 15 of 20 (M348-M367 Agent-Acquired Distributed Workload Loop)" as const;
export const M362_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M362_ENDPOINT = "/api/v1/orchestrator/agent-workload-loop" as const;
export const M362_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M362_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m362-workload-loop-studio-api.ts",
  "src/app/api/v1/orchestrator/agent-workload-loop/route.ts",
  "scripts/check-m362-workload-loop-studio-api.ts",
]);

export const M362_LIVE_IMPORTED_LANDED_MODULES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
  "src/lib/agent-workload-loop/m349-constraint-discovery-probe.ts",
  "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts",
  "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts",
  "src/lib/agent-workload-loop/m352-intake-discovery-gate.ts",
  "src/lib/agent-workload-loop/m353-strategy-space-synthesizer.ts",
  "src/lib/agent-workload-loop/m354-vs-strategy-ranker.ts",
  "src/lib/agent-workload-loop/m355-cpu-live-strategy-runner.ts",
  "src/lib/agent-workload-loop/m356-strategy-memory-transfer.ts",
  "src/lib/agent-workload-loop/m357-strategy-falsification-audit.ts",
]);

export type WorkloadLoopProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";
export type WorkloadLoopProfileFilter = WorkloadLoopProfileId | "all";
export type WorkloadLoopChannelFilter = M348AcquisitionChannel | "all";

export const M362_PROFILE_IDS: readonly WorkloadLoopProfileId[] = Object.freeze([
  "compute_heavy_reduction",
  "memory_stride_kernel",
  "barrier_heavy_stencil",
  "mixed_pipeline_transform",
]);
export const M362_PROFILE_FILTERS: readonly WorkloadLoopProfileFilter[] = Object.freeze([...M362_PROFILE_IDS, "all"]);
export const M362_CHANNEL_IDS: readonly M348AcquisitionChannel[] = Object.freeze([
  "agent_api",
  "agent_marketplace",
  "partner_agent",
  "workspace_a_intake",
]);
export const M362_CHANNEL_FILTERS: readonly WorkloadLoopChannelFilter[] = Object.freeze([...M362_CHANNEL_IDS, "all"]);
export const M362_QUERY_KEYS: readonly string[] = Object.freeze(["profile", "channel"]);

/** Canonical profile -> acquisition channel binding (from the M348 reference intake batch). */
export const M362_PROFILE_CHANNEL: Readonly<Record<WorkloadLoopProfileId, M348AcquisitionChannel>> = Object.freeze({
  compute_heavy_reduction: "agent_api",
  memory_stride_kernel: "agent_marketplace",
  barrier_heavy_stencil: "partner_agent",
  mixed_pipeline_transform: "workspace_a_intake",
});

export interface AgentWorkloadLoopQuery {
  profile: WorkloadLoopProfileFilter;
  channel: WorkloadLoopChannelFilter;
}

export type AgentWorkloadLoopQueryRejectionCode =
  | "REJECTED_UNKNOWN_QUERY_PARAM"
  | "REJECTED_DUPLICATE_QUERY_PARAM"
  | "REJECTED_INVALID_PROFILE"
  | "REJECTED_INVALID_CHANNEL"
  | "REJECTED_QUERY_VALUE_TOO_LONG"
  | "REJECTED_UNSAFE_QUERY_CHARACTERS";

export type AgentWorkloadLoopQueryResult =
  | { ok: true; query: AgentWorkloadLoopQuery }
  | AgentWorkloadLoopQueryError;

export interface AgentWorkloadLoopQueryError {
  ok: false;
  contract: typeof M362_ERROR_CONTRACT;
  milestone: typeof M362_MILESTONE;
  endpoint: typeof M362_ENDPOINT;
  errorCode: "INVALID_QUERY_PARAMETER";
  httpStatus: 400;
  rejectionCodes: AgentWorkloadLoopQueryRejectionCode[];
  rejectedParams: string[];
  allowed: {
    profile: readonly WorkloadLoopProfileFilter[];
    channel: readonly WorkloadLoopChannelFilter[];
    queryKeys: readonly string[];
  };
  readOnly: true;
  failClosed: true;
}

const MAX_QUERY_VALUE_LENGTH = 64;
const SAFE_QUERY_VALUE = /^[a-z0-9_]*$/;

function isProfileFilter(v: string): v is WorkloadLoopProfileFilter {
  return (M362_PROFILE_FILTERS as readonly string[]).includes(v);
}
function isChannelFilter(v: string): v is WorkloadLoopChannelFilter {
  return (M362_CHANNEL_FILTERS as readonly string[]).includes(v);
}

function safeParamLabel(key: string): string {
  return key.length > 64 ? key.slice(0, 64) + "..." : key;
}

/** Fail-closed query parser: unknown keys, duplicates, over-long, unsafe or invalid values are rejected. */
export function parseAgentWorkloadLoopQuery(searchParams: URLSearchParams): AgentWorkloadLoopQueryResult {
  const codes: AgentWorkloadLoopQueryRejectionCode[] = [];
  const rejected: string[] = [];
  const add = (code: AgentWorkloadLoopQueryRejectionCode, param: string): void => {
    if (!codes.includes(code)) codes.push(code);
    const label = safeParamLabel(param);
    if (!rejected.includes(label)) rejected.push(label);
  };
  const seen = new Set<string>();
  for (const key of searchParams.keys()) {
    if (!M362_QUERY_KEYS.includes(key)) add("REJECTED_UNKNOWN_QUERY_PARAM", key);
    if (seen.has(key)) add("REJECTED_DUPLICATE_QUERY_PARAM", key);
    seen.add(key);
  }
  let profile: WorkloadLoopProfileFilter = "all";
  let channel: WorkloadLoopChannelFilter = "all";
  const checkValue = (key: "profile" | "channel", raw: string | null): boolean => {
    if (raw === null) return false;
    let ok = true;
    if (raw.length > MAX_QUERY_VALUE_LENGTH) {
      add("REJECTED_QUERY_VALUE_TOO_LONG", key);
      ok = false;
    }
    if (!SAFE_QUERY_VALUE.test(raw)) {
      add("REJECTED_UNSAFE_QUERY_CHARACTERS", key);
      ok = false;
    }
    return ok;
  };
  const profileRaw = searchParams.get("profile");
  if (profileRaw !== null) {
    const safe = checkValue("profile", profileRaw);
    if (isProfileFilter(profileRaw)) profile = profileRaw;
    else if (safe) add("REJECTED_INVALID_PROFILE", "profile");
    else if (!codes.includes("REJECTED_INVALID_PROFILE")) add("REJECTED_INVALID_PROFILE", "profile");
  }
  const channelRaw = searchParams.get("channel");
  if (channelRaw !== null) {
    const safe = checkValue("channel", channelRaw);
    if (isChannelFilter(channelRaw)) channel = channelRaw;
    else if (safe) add("REJECTED_INVALID_CHANNEL", "channel");
    else if (!codes.includes("REJECTED_INVALID_CHANNEL")) add("REJECTED_INVALID_CHANNEL", "channel");
  }
  if (codes.length > 0) {
    return {
      ok: false,
      contract: M362_ERROR_CONTRACT,
      milestone: M362_MILESTONE,
      endpoint: M362_ENDPOINT,
      errorCode: "INVALID_QUERY_PARAMETER",
      httpStatus: 400,
      rejectionCodes: codes,
      rejectedParams: rejected,
      allowed: { profile: M362_PROFILE_FILTERS, channel: M362_CHANNEL_FILTERS, queryKeys: M362_QUERY_KEYS },
      readOnly: true,
      failClosed: true,
    };
  }
  return { ok: true, query: { profile, channel } };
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

export interface M362HonestyBoundaries {
  substrateStatus: "CPU_LIVE_SOLE_LIVE";
  liveExecutionSubstrate: "CPU_LIVE";
  cpuSoleLiveCustomerExecutionSubstrate: true;
  gpuTpuStatus: "NOT_AVAILABLE";
  rdmaStatus: "NOT_AVAILABLE";
  hbmStatus: "NOT_AVAILABLE";
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT";
  virtualSiliconStatus: "SIMULATION_ONLY";
  virtualSiliconEvidenceOnly: true;
  canOverrideCpuGate: false;
  cpuLiveAlwaysGoverns: true;
  scp4dStatus: "STUB_ONLY";
  physicalChipStatus: "NOT_ESTABLISHED";
  acquisitionGateStatus: "LOCKED_0_OF_5";
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  claimedAchievedSavings: false;
  realCustomerRunCount: 0;
  paidConversionCount: 0;
  autoMergeAllowed: false;
  autoBillingAllowed: false;
  humanReviewRequired: true;
  physicalBoardStatus: "needs real board";
}

export const M362_HONESTY_BOUNDARIES: M362HonestyBoundaries = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  autoMergeAllowed: false,
  autoBillingAllowed: false,
  humanReviewRequired: true,
  physicalBoardStatus: "needs real board",
});

export const M362_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate (CPU_LIVE_SOLE_LIVE). GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. HBM NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, never overrides the CPU_LIVE gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED_0_OF_5. Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Published seals of M358-M361 (referenced by digest only, never imported; merge-order safe)
// ---------------------------------------------------------------------------

export interface M362OpenPrSeal {
  milestone: "M358" | "M359" | "M360" | "M361";
  pullRequest: number;
  title: string;
  manifestField: string;
  publishedManifestSha256: string;
  referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED";
}

export const M362_OPEN_PR_SEALS: readonly M362OpenPrSeal[] = Object.freeze([
  {
    milestone: "M358",
    pullRequest: 377,
    title: "Recursive Verified Strategy Improver self()",
    manifestField: "m358RecursiveStrategyImproverManifestSha256",
    publishedManifestSha256: "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756",
    referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
  },
  {
    milestone: "M359",
    pullRequest: 378,
    title: "Compounding Verified Playbook & Artifact Reuse Registry",
    manifestField: "m359VerifiedPlaybookRegistryManifestSha256",
    publishedManifestSha256: "75ba0124c93e633dd693e55accf3b4367f06e7e24cfb71fa451538cef8054cad",
    referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
  },
  {
    milestone: "M360",
    pullRequest: 379,
    title: "Agent-Workload Loop Merkle Lineage & Tamper-Evident Audit Chain",
    manifestField: "m360WorkloadLoopMerkleLineageManifestSha256",
    publishedManifestSha256: "e480997dd9c34965a08cecdfb1d5aa3120a2d203a76aa2bfcdca447aeeeb681b",
    referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
  },
  {
    milestone: "M361",
    pullRequest: 380,
    title: "Agent-Acquisition Growth Model & Commercial Conversion Bridge",
    manifestField: "m361AgentGrowthConversionManifestSha256",
    publishedManifestSha256: "918f509b9b4e0835b945591e7e6ed2ec1879dbcacc7e75b0d2b2d94a8a973a03",
    referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
  },
]);

/** Published M358 recursive frontier (from PR #377 results; structural verified Value). */
export const M362_M358_PUBLISHED_FRONTIER = Object.freeze({
  acquiredWorkloadId: "wl-partner-barrier-stencil-65536",
  acquisitionChannel: "partner_agent" as M348AcquisitionChannel,
  dominantBottleneck: "COORDINATION_BARRIER_BOUND",
  progression: Object.freeze([
    Object.freeze({ stateId: "S_0", verifiedValue: 5.880832735104092 }),
    Object.freeze({ stateId: "S_1", verifiedValue: 6.077151335311573 }),
    Object.freeze({ stateId: "S_2", verifiedValue: 6.486144101346001 }),
    Object.freeze({ stateId: "S_3", verifiedValue: 6.635884973673552 }),
    Object.freeze({ stateId: "S_4", verifiedValue: 6.835210680016687 }),
    Object.freeze({ stateId: "S_5", verifiedValue: 6.92184199408534 }),
  ]),
  proposalCount: 11,
  rollbackCount: 5,
  rollbackRegressionCount: 3,
  rollbackUnverifiedCount: 2,
  unexploredMutationNeighborhoodCount: 8,
  traceSha256: "58cb0de35c338f72e9205278a8352f1d45f890a53ef018a65a79cc7a2628b1eb",
});

export const M362_M359_PUBLISHED_REGISTRY = Object.freeze({
  registryRootSha256: "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3",
  registeredPlaybookCount: 4,
  totalCompoundedReuses: 6,
  fifthAcquiredWorkloadLookup: "REUSE_MATCH_FOUND",
  fifthAcquiredWorkloadLookupComplexity: "O(1)_INDEXED",
  unknownFamilyLookup: "COLD_START_NO_MATCH",
  requiresTargetCpuLiveReverification: true,
  autoPromoteWithoutLiveVerification: false,
});

export const M362_M360_PUBLISHED_LINEAGE = Object.freeze({
  linkCount: 12,
  merkleRootSha256: "1382e945a2444efafc098c08cfa77150598001e7767c91a908f6631ca64b5dce",
  chainTipSha256: "92736f4a55575abfff0154650bc1b582424b16bbccf5cc352670596538c4a252",
  parentFabricMilestone: "M340",
  parentFabricMerkleRootSha256: "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d",
  inclusionProofsVerified: 12,
});

export const M362_PIPELINE_STAGES: readonly string[] = Object.freeze([
  "AGENT_INTAKE",
  "WORKSPACE_A_PROVISIONED",
  "WORKBENCH_B_DISCOVERY_AND_SELECTION",
  "VERIFIED_PROOF_PACK",
  "ACCEPTANCE_GATE",
  "PAID_CONVERSION",
  "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
]);

export const M362_M361_PUBLISHED_BRIDGE = Object.freeze({
  growthModel: "Agent Intake -> Workspace A -> Workbench B -> Verified Proof -> Acceptance -> Paid Conversion -> Workspace A (continuous compounding)",
  transitionCount: 6,
  channelCount: 4,
  channelsReachingVerifiedProofPack: 4,
  allChannelsHaltedAtAcceptanceGate: true,
  reachedStage: "VERIFIED_PROOF_PACK",
  haltedBeforeStage: "ACCEPTANCE_GATE",
  acceptanceVerdict: "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN",
  paidConversionAuthorized: false,
});

// ---------------------------------------------------------------------------
// Live core (all sources on origin/main)
// ---------------------------------------------------------------------------

export interface WorkloadLoopProfileRecord {
  profileId: WorkloadLoopProfileId;
  intakeWorkloadId: string;
  workloadKind: string;
  acquisitionChannel: M348AcquisitionChannel;
  intake: {
    admitted: boolean;
    receiptVerified: boolean;
    payloadDigestSha256: string;
    intakeReceiptSha256: string | null;
  };
  constraintDiscoveryProbe: {
    source: "M349_CPU_LIVE_CONSTRAINT_DISCOVERY_PROBE";
    substrate: "CPU_LIVE";
    transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT";
    workersExecuted: number;
    workerExecutionObserved: boolean;
    parityVerified: boolean;
    referenceDigestSha256: string;
    partitionedDigestSha256: string;
    structuralFingerprintSha256: string;
    measuredTimingsServed: false;
  };
  constraintGraph: {
    source: "M350_CONSTRAINT_GRAPH_CLASSIFIER";
    dominantBottleneck: string;
    secondaryBottleneck: string;
    dominantTerm: string;
    costShares: { termId: string; m328Component: string; costUnits: number; costShare: number }[];
    totalCostUnits: number;
    conservationResidual: number;
    costShareSum: number;
    verifiedUsefulComputation: number;
    systemValue: number;
    workerEnvelope: { minRecommendedWorkers: number; maxRecommendedWorkers: number; warmPoolRequired: boolean };
    graphAccepted: boolean;
    graphSha256: string;
    observationLabel: string;
  };
  oracle: {
    source: "M351_INDEPENDENT_WORKLOAD_VERIFICATION_ORACLE";
    verdict: string;
    replayDeterministic: boolean;
    referenceOutputDigestSha256: string;
    conservationResidual: number | null;
    verifiedUsefulComputationUnits: number | null;
    verificationSha256: string;
  };
  discoveryGate: {
    source: "M352_INTAKE_TO_DISCOVERY_GATE";
    evaluationScope: string;
    decision: string;
    clearedForStrategySelection: boolean;
    passedCheckCount: number;
    discoveryDossierSha256: string | null;
    dossierSignatureRecomputes: boolean;
    customerFacingAcceptanceStatus: string;
  };
  strategySpace: {
    source: "M353_STRATEGY_SPACE_SYNTHESIZER";
    candidateCount: number;
    baselineCandidateCount: number;
    mutatedCandidateCount: number;
    prunedRecordCount: number;
    illegalPrunedCount: number;
    dominatedPrunedCount: number;
    feasibleWorkerCounts: number[];
    warmPoolRequired: boolean;
    baselineStrategyId: string;
    allCandidatesCpuLive: boolean;
    strategySpaceSha256: string;
  };
  virtualSiliconRanking: {
    source: "M354_VS_COUNTERFACTUAL_STRATEGY_RANKER";
    badge: "SIMULATION_ONLY";
    executionMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    finalWinnerAuthorized: false;
    cpuLiveReverificationRequired: true;
    candidateCount: number;
    baselineRank: number;
    topCrossScaleSimulatedScore: number;
    scaleTiersCovered: string[];
    conservationResidual: number;
    rankingSha256: string;
  };
  cpuLiveSelection: {
    source: "M355_CPU_LIVE_STRATEGY_SELECTOR";
    substrate: "CPU_LIVE";
    selectedBy: "CPU_LIVE_VERIFIED_VALUE_ONLY";
    simulationRankCanOverride: false;
    verifiedValueWinnerStrategyId: string | null;
    verifiedValueWinnerValue: number;
    verifiedRunCount: number;
    candidateCount: number;
    allRunsParityVerified: boolean;
    allRunsConservationResidualZero: boolean;
    selectionDigestSha256: string;
    measuredWallTimeWinnerServed: false;
  };
  falsificationAudit: {
    source: "M357_STRATEGY_FALSIFICATION_REGRET_AUDIT";
    cpuLiveAlwaysGoverns: true;
    simulationCanOverrideCpuLive: false;
    simulationTop1StrategyId: string;
    cpuLiveVerifiedWinnerStrategyId: string;
    finalSelectedStrategyId: string;
    kendallTau: number;
    top1SelectionRegret: number;
    relativeRegretPct: number;
    simToRealTop1Inversion: boolean;
    simToRealRankDrift: boolean;
    driftVerdict: string;
  };
}

interface LiveLoopCore {
  profiles: WorkloadLoopProfileRecord[];
  upstreamManifests: Record<string, string>;
  m331Guard: {
    source: "M331_REGIME_CALIBRATION_ANALYSIS";
    looCvGateStatus: string;
    globalGuardPreserved: boolean;
    cannotUnlockGlobalGate: true;
  };
  productionZeroCustomerRunState: {
    label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE";
    productionCustomerRunCount: 0;
    discoveryGateDecision: string;
    customerFacingAcceptanceStatus: string;
    customerSavingsStatus: string;
    m332ProductionStatus: string;
    matchesM332: boolean;
  };
  transferMemory: {
    source: "M356_CROSS_WORKLOAD_STRATEGY_MEMORY_TRANSFER";
    memoryIndexSha256: string;
    priorCount: number;
    priors: {
      priorProfileId: string;
      intakeWorkloadId: string;
      dominantBottleneck: string;
      regimeFamily: string;
      verifiedWinningStrategyId: string;
      priorSha256: string;
    }[];
    decisions: {
      targetWorkloadId: string;
      acquisitionChannel: string;
      nearestPriorProfileId: string | null;
      nearestCosineSimilarity: number | null;
      transferVerdict: string;
      promoted: boolean;
      recommendationKind: string;
      evaluationsSavedVsColdStart: number;
      requiresTargetCpuLiveReverification: boolean;
      decisionSha256: string;
    }[];
    verdicts: string[];
    guardrails: {
      requiresTargetCpuLiveReverification: true;
      autoPromoteWithoutLiveVerification: false;
      canOverrideCpuGate: false;
      cpuLiveAlwaysGoverns: true;
    };
  };
  strategyTotals: { totalCandidateCount: number; totalPrunedRecordCount: number };
  falsificationSummary: {
    profilesWithTop1Inversion: string[];
    profilesWithRankDrift: string[];
    allFinalSelectionsGovernedByCpuLive: boolean;
  };
  cpuLiveRunSummary: { liveRunCount: number; verifiedRunCount: number; parityVerifiedCount: number };
}

let liveCorePromise: Promise<LiveLoopCore> | null = null;

function isProfileId(v: string): v is WorkloadLoopProfileId {
  return (M362_PROFILE_IDS as readonly string[]).includes(v);
}

async function computeLiveCore(): Promise<LiveLoopCore> {
  const m348 = buildM348AgentWorkloadIntakeManifest();
  const admissions = admitM348ReferenceBatch();
  const m349 = await runM349ConstraintDiscovery();
  const m350 = await buildM350ConstraintGraphManifest();
  const m351 = buildM351VerificationOracleManifest();
  const m352 = buildM352IntakeDiscoveryGateManifest();
  const m353 = buildM353StrategySpaceManifest();
  const m354 = buildM354VsStrategyRankerManifest();
  const m355 = await runM355CpuLiveStrategyRunner();
  const m356 = await buildM356StrategyMemoryTransferManifest();
  const m357 = await buildM357StrategyFalsificationManifest();

  const profiles: WorkloadLoopProfileRecord[] = [];
  for (const profileId of M362_PROFILE_IDS) {
    const graph = m350.graphs.find((g) => g.profileId === profileId);
    const probe = m349.reports.find((r) => r.profileId === profileId);
    const space = m353.profileSpaceRecords.find((r) => r.profileId === profileId);
    const ranking = m354.profileRankings.find((r) => r.profileId === profileId);
    const selection = m355.manifest.profileSelections.find((r) => r.profileId === profileId);
    const audit = m357.profileAudits.find((r) => r.profileId === profileId);
    if (!graph || !probe || !space || !ranking || !selection || !audit) {
      throw new Error("M362 upstream profile missing: " + profileId);
    }
    const admission = admissions.find((a) => a.workloadId === graph.intakeWorkloadId);
    const oracle = m351.referenceVerifications.find((r) => r.workloadId === graph.intakeWorkloadId);
    const gate = m352.referenceEvaluations.find((r) => r.workloadId === graph.intakeWorkloadId);
    if (!admission || !oracle || !gate) throw new Error("M362 upstream workload missing: " + graph.intakeWorkloadId);
    if (admission.acquisitionChannel !== M362_PROFILE_CHANNEL[profileId]) {
      throw new Error("M362 profile/channel binding drift: " + profileId);
    }
    const runs = selection.runs;
    profiles.push({
      profileId,
      intakeWorkloadId: graph.intakeWorkloadId,
      workloadKind: graph.workloadKind,
      acquisitionChannel: admission.acquisitionChannel,
      intake: {
        admitted: admission.admitted,
        receiptVerified: admission.receiptVerified,
        payloadDigestSha256: admission.payloadDigestSha256,
        intakeReceiptSha256: admission.intakeReceiptSha256,
      },
      constraintDiscoveryProbe: {
        source: "M349_CPU_LIVE_CONSTRAINT_DISCOVERY_PROBE",
        substrate: "CPU_LIVE",
        transportKind: "CPU_LIVE_WORKER_IPC_TRANSPORT",
        workersExecuted: probe.workersExecuted,
        workerExecutionObserved: probe.workerExecutionObserved,
        parityVerified: probe.parityVerified,
        referenceDigestSha256: probe.referenceDigestSha256,
        partitionedDigestSha256: probe.partitionedDigestSha256,
        structuralFingerprintSha256: probe.structuralFingerprintSha256,
        measuredTimingsServed: false,
      },
      constraintGraph: {
        source: "M350_CONSTRAINT_GRAPH_CLASSIFIER",
        dominantBottleneck: graph.dominantBottleneck,
        secondaryBottleneck: graph.secondaryBottleneck,
        dominantTerm: graph.dominantTerm,
        costShares: graph.nodes.map((n) => ({
          termId: n.termId,
          m328Component: n.m328Component,
          costUnits: n.costUnits,
          costShare: n.costShare,
        })),
        totalCostUnits: graph.totalCostUnits,
        conservationResidual: graph.conservationResidual,
        costShareSum: round12(graph.nodes.reduce((s, n) => s + n.costShare, 0)),
        verifiedUsefulComputation: graph.verifiedUsefulComputation,
        systemValue: graph.systemValue,
        workerEnvelope: {
          minRecommendedWorkers: graph.workerEnvelope.minRecommendedWorkers,
          maxRecommendedWorkers: graph.workerEnvelope.maxRecommendedWorkers,
          warmPoolRequired: graph.workerEnvelope.warmPoolRequired,
        },
        graphAccepted: validateConstraintGraph(graph).accepted,
        graphSha256: graph.graphSha256,
        observationLabel: graph.observationLabel,
      },
      oracle: {
        source: "M351_INDEPENDENT_WORKLOAD_VERIFICATION_ORACLE",
        verdict: oracle.verdict,
        replayDeterministic: oracle.replayDeterministic,
        referenceOutputDigestSha256: oracle.referenceOutputDigestSha256,
        conservationResidual: oracle.conservationResidual,
        verifiedUsefulComputationUnits: oracle.verifiedUsefulComputationUnits,
        verificationSha256: oracle.verificationSha256,
      },
      discoveryGate: {
        source: "M352_INTAKE_TO_DISCOVERY_GATE",
        evaluationScope: gate.evaluationScope,
        decision: gate.decision,
        clearedForStrategySelection: gate.clearedForStrategySelection,
        passedCheckCount: gate.passedCheckCount,
        discoveryDossierSha256: gate.discoveryDossierSha256,
        dossierSignatureRecomputes: gate.dossierSignatureRecomputes,
        customerFacingAcceptanceStatus: gate.customerFacingAcceptanceStatus,
      },
      strategySpace: {
        source: "M353_STRATEGY_SPACE_SYNTHESIZER",
        candidateCount: space.candidateCount,
        baselineCandidateCount: space.baselineCandidateCount,
        mutatedCandidateCount: space.mutatedCandidateCount,
        prunedRecordCount: space.prunedRecordCount,
        illegalPrunedCount: space.illegalPrunedCount,
        dominatedPrunedCount: space.dominatedPrunedCount,
        feasibleWorkerCounts: [...space.feasibleWorkerCounts],
        warmPoolRequired: space.warmPoolRequired,
        baselineStrategyId: space.baselineStrategyId,
        allCandidatesCpuLive: space.allCandidatesCpuLive,
        strategySpaceSha256: space.strategySpaceSha256,
      },
      virtualSiliconRanking: {
        source: "M354_VS_COUNTERFACTUAL_STRATEGY_RANKER",
        badge: "SIMULATION_ONLY",
        executionMode: "SIMULATION_ONLY",
        evidenceOnly: true,
        canOverrideCpuGate: false,
        finalWinnerAuthorized: false,
        cpuLiveReverificationRequired: true,
        candidateCount: ranking.candidateCount,
        baselineRank: ranking.baselineRank,
        topCrossScaleSimulatedScore: ranking.topCrossScaleSimulatedScore,
        scaleTiersCovered: [...ranking.scaleTiersCovered],
        conservationResidual: ranking.conservationResidual,
        rankingSha256: ranking.rankingSha256,
      },
      cpuLiveSelection: {
        source: "M355_CPU_LIVE_STRATEGY_SELECTOR",
        substrate: "CPU_LIVE",
        selectedBy: "CPU_LIVE_VERIFIED_VALUE_ONLY",
        simulationRankCanOverride: false,
        verifiedValueWinnerStrategyId: selection.winnerStrategyId,
        verifiedValueWinnerValue: selection.winnerVerifiedValue,
        verifiedRunCount: selection.verifiedRunCount,
        candidateCount: selection.candidateCount,
        allRunsParityVerified: runs.every((r) => r.parityVerified),
        allRunsConservationResidualZero: runs.every((r) => r.conservationResidual === 0),
        selectionDigestSha256: selection.selectionDigestSha256,
        measuredWallTimeWinnerServed: false,
      },
      falsificationAudit: {
        source: "M357_STRATEGY_FALSIFICATION_REGRET_AUDIT",
        cpuLiveAlwaysGoverns: true,
        simulationCanOverrideCpuLive: false,
        simulationTop1StrategyId: audit.simulationTop1StrategyId,
        cpuLiveVerifiedWinnerStrategyId: audit.cpuLiveVerifiedWinnerStrategyId,
        finalSelectedStrategyId: audit.finalSelectedStrategyId,
        kendallTau: audit.kendallTau,
        top1SelectionRegret: audit.top1SelectionRegret,
        relativeRegretPct: audit.relativeRegretPct,
        simToRealTop1Inversion: audit.simToRealTop1Inversion,
        simToRealRankDrift: audit.simToRealRankDrift,
        driftVerdict: audit.driftVerdict,
      },
    });
  }

  const prod = m352.productionZeroCustomerRunState;
  return {
    profiles,
    upstreamManifests: {
      m348AgentWorkloadIntakeManifestSha256: m348.m348AgentWorkloadIntakeManifestSha256,
      m349ConstraintDiscoveryManifestSha256: m349.m349ConstraintDiscoveryManifestSha256,
      m350ConstraintGraphManifestSha256: m350.m350ConstraintGraphManifestSha256,
      m351VerificationOracleManifestSha256: m351.m351VerificationOracleManifestSha256,
      m352IntakeDiscoveryGateManifestSha256: m352.m352IntakeDiscoveryGateManifestSha256,
      m353StrategySpaceManifestSha256: m353.m353StrategySpaceManifestSha256,
      m354VsStrategyRankerManifestSha256: m354.m354VsStrategyRankerManifestSha256,
      m355CpuLiveStrategyRunnerManifestSha256: m355.m355CpuLiveStrategyRunnerManifestSha256,
      m356StrategyMemoryTransferManifestSha256: m356.m356StrategyMemoryTransferManifestSha256,
      m357StrategyFalsificationManifestSha256: m357.m357StrategyFalsificationManifestSha256,
    },
    m331Guard: {
      source: "M331_REGIME_CALIBRATION_ANALYSIS",
      looCvGateStatus: m350.m331.looCvGateStatus,
      globalGuardPreserved: m350.m331.globalGuardPreserved,
      cannotUnlockGlobalGate: true,
    },
    productionZeroCustomerRunState: {
      label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE",
      productionCustomerRunCount: 0,
      discoveryGateDecision: prod.gate.decision,
      customerFacingAcceptanceStatus: prod.customerFacingAcceptanceStatus,
      customerSavingsStatus: prod.customerSavingsStatus,
      m332ProductionStatus: prod.m332ProductionCustomerStatus.status,
      matchesM332: prod.matchesM332,
    },
    transferMemory: {
      source: "M356_CROSS_WORKLOAD_STRATEGY_MEMORY_TRANSFER",
      memoryIndexSha256: m356.memoryIndex.memoryIndexSha256,
      priorCount: m356.memoryIndex.priorCount,
      priors: m356.memoryIndex.priors.map((p) => ({
        priorProfileId: p.priorProfileId,
        intakeWorkloadId: p.intakeWorkloadId,
        dominantBottleneck: p.dominantBottleneck,
        regimeFamily: p.regimeFamily,
        verifiedWinningStrategyId: p.verifiedWinningStrategy.strategyId,
        priorSha256: p.priorSha256,
      })),
      decisions: m356.decisions.map((d) => ({
        targetWorkloadId: d.target.targetWorkloadId,
        acquisitionChannel: d.target.acquisitionChannel,
        nearestPriorProfileId: d.nearestPriorProfileId,
        nearestCosineSimilarity: d.nearestCosineSimilarity,
        transferVerdict: d.transferVerdict,
        promoted: d.promoted,
        recommendationKind: d.recommendationKind,
        evaluationsSavedVsColdStart: d.evaluationsSavedVsColdStart,
        requiresTargetCpuLiveReverification: d.requiresTargetCpuLiveReverification,
        decisionSha256: d.decisionSha256,
      })),
      verdicts: [...m356.verdicts],
      guardrails: {
        requiresTargetCpuLiveReverification: true,
        autoPromoteWithoutLiveVerification: false,
        canOverrideCpuGate: false,
        cpuLiveAlwaysGoverns: true,
      },
    },
    strategyTotals: {
      totalCandidateCount: m353.totalCandidateCount,
      totalPrunedRecordCount: m353.totalPrunedRecordCount,
    },
    falsificationSummary: {
      profilesWithTop1Inversion: [...m357.profilesWithTop1Inversion],
      profilesWithRankDrift: [...m357.profilesWithRankDrift],
      allFinalSelectionsGovernedByCpuLive: m357.allFinalSelectionsGovernedByCpuLive,
    },
    cpuLiveRunSummary: {
      liveRunCount: m355.liveRunCount,
      verifiedRunCount: m355.verifiedRunCount,
      parityVerifiedCount: m355.parityVerifiedCount,
    },
  };
}

const M362_SOURCE_MODULE_RELATIVE_PATH = "src/lib/agent-workload-loop/m362-workload-loop-studio-api.ts";
const M362_BATCH1_MODULE_RELATIVE_PATH = "src/lib/multiscale-chip/cpu-live-workload-classes-batch1.ts";

/**
 * Production-bundle compatibility. The merged M331 -> M311 chain resolves the merged M310 batch-1
 * module through a runtime-variable dynamic import. When the bundler packages this route it cannot
 * follow that variable specifier, so inside the compiled server bundle the live M331 recomputation
 * throws MODULE_NOT_FOUND. In that case only, the identical live core is recomputed in a fresh Node
 * child process that loads the same repository sources directly (native TypeScript type stripping
 * plus an extension-resolving hook). Nothing is substituted or anchored: if the sources are not on
 * disk the request fails closed.
 */
const M362_CHILD_LOADER_SOURCE = [
  'import { registerHooks } from "node:module";',
  'import { existsSync } from "node:fs";',
  'import { fileURLToPath } from "node:url";',
  "registerHooks({",
  "  resolve(specifier, context, nextResolve) {",
  "    try { return nextResolve(specifier, context); }",
  "    catch (err) {",
  '      if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {',
  '        for (const ext of [".ts", "/index.ts"]) {',
  "          const candidate = new URL(specifier + ext, context.parentURL);",
  "          if (existsSync(fileURLToPath(candidate))) return nextResolve(specifier + ext, context);",
  "        }",
  "      }",
  "      throw err;",
  "    }",
  "  },",
  "});",
].join("\n");

const M362_CHILD_ENTRY_SOURCE = [
  "// CommonJS entry: eval worker threads inherit the parent's input type, and the inline",
  "// CPU_LIVE worker scripts are CommonJS, so the child must not run as an ES module.",
  "import(process.argv[1])",
  "  .then(async (mod) => {",
  "    const core = await mod.computeM362LiveCoreDirect();",
  "    process.stdout.write(JSON.stringify(core));",
  "  })",
  "  .catch((err) => {",
  "    console.error(err);",
  "    process.exit(1);",
  "  });",
].join("\n");

function isBundledDynamicImportFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as Error & { code?: string }).code;
  return code === "MODULE_NOT_FOUND" && err.message.includes("cpu-live-workload-classes-batch1");
}

function computeLiveCoreInSourceChild(): Promise<LiveLoopCore> {
  const root = process.cwd();
  const modulePath = path.join(root, M362_SOURCE_MODULE_RELATIVE_PATH);
  if (!existsSync(modulePath) || !existsSync(path.join(root, M362_BATCH1_MODULE_RELATIVE_PATH))) {
    return Promise.reject(new Error("M362: live sources unavailable for source-mode recomputation"));
  }
  const loaderUrl = "data:text/javascript," + encodeURIComponent(M362_CHILD_LOADER_SOURCE);
  const boot = "data:text/javascript," + encodeURIComponent("await import(" + JSON.stringify(loaderUrl) + ");");
  return new Promise<LiveLoopCore>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--no-warnings", "--import", boot, "--input-type=commonjs", "--eval", M362_CHILD_ENTRY_SOURCE, pathToFileURL(modulePath).href],
      { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_OPTIONS: "" } },
    );
    let out = "";
    let errOut = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      out += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      errOut += chunk;
    });
    child.on("error", (err: Error) => reject(err));
    child.on("close", (code: number | null) => {
      if (code !== 0) {
        reject(new Error("M362: source-mode recomputation failed (exit " + String(code) + "): " + errOut.slice(-400)));
        return;
      }
      try {
        resolve(JSON.parse(out) as LiveLoopCore);
      } catch (err: unknown) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  });
}

/** Direct in-process live core computation (used by tsx checks and by the source-mode child). */
export async function computeM362LiveCoreDirect(): Promise<LiveLoopCore> {
  return computeLiveCore();
}

async function computeLiveCoreWithBundleFallback(): Promise<LiveLoopCore> {
  try {
    return await computeLiveCore();
  } catch (err: unknown) {
    if (!isBundledDynamicImportFailure(err)) throw err;
    return computeLiveCoreInSourceChild();
  }
}

function getLiveCore(): Promise<LiveLoopCore> {
  if (!liveCorePromise) {
    liveCorePromise = computeLiveCoreWithBundleFallback().catch((err: unknown) => {
      liveCorePromise = null;
      throw err;
    });
  }
  return liveCorePromise;
}

// ---------------------------------------------------------------------------
// Response
// ---------------------------------------------------------------------------

export interface AgentWorkloadLoopStudioResponse {
  ok: true;
  contract: typeof M362_CONTRACT;
  milestone: typeof M362_MILESTONE;
  prPosition: typeof M362_PR_POSITION;
  sequence: typeof M362_SEQUENCE;
  endpoint: typeof M362_ENDPOINT;
  readOnly: true;
  httpMethod: "GET";
  query: AgentWorkloadLoopQuery;
  selection: {
    matchedProfileIds: WorkloadLoopProfileId[];
    matchedCount: number;
    profileChannelConsistent: boolean;
    emptySelectionStatus: "NO_PROFILE_MATCHES_PROFILE_AND_CHANNEL_FILTER" | null;
  };
  valueEquation: typeof M362_VALUE_EQUATION;
  intakeAndDiscovery: Record<string, unknown>;
  strategyAndCounterfactual: Record<string, unknown>;
  recursiveImprovementAndGrowth: Record<string, unknown>;
  upstreamManifests: Record<string, string>;
  openPullRequestSeals: readonly M362OpenPrSeal[];
  honestyBoundaries: M362HonestyBoundaries;
  honestyFooter: typeof M362_HONESTY_FOOTER;
  responseDigestSha256: string;
  m362WorkloadLoopStudioApiManifestSha256: string;
}

function selectProfiles(core: LiveLoopCore, query: AgentWorkloadLoopQuery): WorkloadLoopProfileRecord[] {
  return core.profiles.filter(
    (p) =>
      (query.profile === "all" || p.profileId === query.profile) &&
      (query.channel === "all" || p.acquisitionChannel === query.channel),
  );
}

function assembleBody(core: LiveLoopCore, query: AgentWorkloadLoopQuery): Record<string, unknown> {
  const selected = selectProfiles(core, query);
  const ids = selected.map((p) => p.profileId);
  const consistent =
    query.profile === "all" || query.channel === "all" || M362_PROFILE_CHANNEL[query.profile] === query.channel;
  const frontier = M362_M358_PUBLISHED_FRONTIER;
  const progression = frontier.progression.map((s) => ({ stateId: s.stateId, verifiedValue: s.verifiedValue }));
  let monotone = true;
  for (let i = 1; i < progression.length; i++) {
    if (!(progression[i].verifiedValue > progression[i - 1].verifiedValue)) monotone = false;
  }
  const first = progression[0].verifiedValue;
  const last = progression[progression.length - 1].verifiedValue;

  return {
    ok: true,
    contract: M362_CONTRACT,
    milestone: M362_MILESTONE,
    prPosition: M362_PR_POSITION,
    sequence: M362_SEQUENCE,
    endpoint: M362_ENDPOINT,
    readOnly: true,
    httpMethod: "GET",
    query: { profile: query.profile, channel: query.channel },
    selection: {
      matchedProfileIds: ids,
      matchedCount: ids.length,
      profileChannelConsistent: consistent,
      emptySelectionStatus: ids.length === 0 ? "NO_PROFILE_MATCHES_PROFILE_AND_CHANNEL_FILTER" : null,
    },
    valueEquation: M362_VALUE_EQUATION,
    intakeAndDiscovery: {
      panel: "INTAKE_AND_CONSTRAINT_DISCOVERY",
      loopStages: ["AGENT_INTAKE", "CONSTRAINT_DISCOVERY", "CONSTRAINT_GRAPH_BOTTLENECK_CLASSIFICATION", "INDEPENDENT_ORACLE", "INTAKE_TO_DISCOVERY_GATE"],
      admittedCanonicalWorkloads: selected.map((p) => ({
        profileId: p.profileId,
        intakeWorkloadId: p.intakeWorkloadId,
        workloadKind: p.workloadKind,
        acquisitionChannel: p.acquisitionChannel,
        ...p.intake,
      })),
      admittedCount: selected.filter((p) => p.intake.admitted && p.intake.receiptVerified).length,
      cpuLiveConstraintDiscovery: selected.map((p) => ({ profileId: p.profileId, ...p.constraintDiscoveryProbe })),
      dominantBottlenecks: selected.map((p) => ({
        profileId: p.profileId,
        dominantBottleneck: p.constraintGraph.dominantBottleneck,
        secondaryBottleneck: p.constraintGraph.secondaryBottleneck,
        workerEnvelope: p.constraintGraph.workerEnvelope,
      })),
      fiveTermValueCostShares: selected.map((p) => ({
        profileId: p.profileId,
        costShares: p.constraintGraph.costShares,
        totalCostUnits: p.constraintGraph.totalCostUnits,
        costShareSum: p.constraintGraph.costShareSum,
        conservationResidual: p.constraintGraph.conservationResidual,
        verifiedUsefulComputation: p.constraintGraph.verifiedUsefulComputation,
        systemValue: p.constraintGraph.systemValue,
        graphAccepted: p.constraintGraph.graphAccepted,
        graphSha256: p.constraintGraph.graphSha256,
        observationLabel: p.constraintGraph.observationLabel,
      })),
      allConservationResidualsZero: selected.every((p) => p.constraintGraph.conservationResidual === 0),
      independentOracle: selected.map((p) => ({ profileId: p.profileId, intakeWorkloadId: p.intakeWorkloadId, ...p.oracle })),
      m331Guard: { ...core.m331Guard },
      signedDiscoveryDossiers: selected.map((p) => ({
        profileId: p.profileId,
        intakeWorkloadId: p.intakeWorkloadId,
        ...p.discoveryGate,
      })),
      productionZeroCustomerRunState: { ...core.productionZeroCustomerRunState },
    },
    strategyAndCounterfactual: {
      panel: "STRATEGY_SELECTION_AND_COUNTERFACTUAL_EVIDENCE",
      loopStages: ["STRATEGY_SPACE_SYNTHESIS", "SIMULATION_ONLY_COUNTERFACTUAL_RANKING", "CPU_LIVE_VERIFIED_SELECTION", "STRATEGY_MEMORY_TRANSFER", "FALSIFICATION_REGRET_AUDIT"],
      synthesizedStrategyCounts: selected.map((p) => ({ profileId: p.profileId, ...p.strategySpace })),
      totalCandidateCountAllProfiles: core.strategyTotals.totalCandidateCount,
      totalPrunedRecordCountAllProfiles: core.strategyTotals.totalPrunedRecordCount,
      virtualSiliconCounterfactualRankings: selected.map((p) => ({ profileId: p.profileId, ...p.virtualSiliconRanking })),
      verifiedCpuLiveWinners: selected.map((p) => ({ profileId: p.profileId, ...p.cpuLiveSelection })),
      cpuLiveRunSummaryAllProfiles: { ...core.cpuLiveRunSummary },
      transferMemory: {
        ...core.transferMemory,
        priors: core.transferMemory.priors.filter((p) => query.profile === "all" || p.priorProfileId === query.profile),
        decisions:
          query.channel === "all"
            ? core.transferMemory.decisions
            : core.transferMemory.decisions.filter((d) => d.acquisitionChannel === query.channel),
      },
      falsificationRegretAudit: {
        cpuLiveAlwaysGoverns: true,
        profiles: selected.map((p) => ({ profileId: p.profileId, ...p.falsificationAudit })),
        profilesWithTop1Inversion: core.falsificationSummary.profilesWithTop1Inversion.filter((id) =>
          ids.includes(id as WorkloadLoopProfileId),
        ),
        profilesWithRankDrift: core.falsificationSummary.profilesWithRankDrift.filter((id) =>
          ids.includes(id as WorkloadLoopProfileId),
        ),
        allFinalSelectionsGovernedByCpuLive: core.falsificationSummary.allFinalSelectionsGovernedByCpuLive,
      },
    },
    recursiveImprovementAndGrowth: {
      panel: "RECURSIVE_IMPROVEMENT_AND_GROWTH_LOOP",
      recursiveFrontier: {
        source: "M358_RECURSIVE_VERIFIED_STRATEGY_IMPROVER_SELF",
        referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
        publishedManifestSha256: M362_OPEN_PR_SEALS[0].publishedManifestSha256,
        acquiredWorkloadId: frontier.acquiredWorkloadId,
        acquisitionChannel: frontier.acquisitionChannel,
        dominantBottleneck: frontier.dominantBottleneck,
        progression,
        stateCount: progression.length,
        startVerifiedValue: first,
        frontierVerifiedValue: last,
        cumulativeGainVsS0: round12(last - first),
        strictlyMonotonePromotedValue: monotone,
        proposalCount: frontier.proposalCount,
        rollbackCount: frontier.rollbackCount,
        rollbackRegressionCount: frontier.rollbackRegressionCount,
        rollbackUnverifiedCount: frontier.rollbackUnverifiedCount,
        unexploredMutationNeighborhoodCount: frontier.unexploredMutationNeighborhoodCount,
        noExternalCeilingAssumed: true,
        traceSha256: frontier.traceSha256,
        inSelectedScope: ids.includes("barrier_heavy_stencil") || ids.length === 0 ? ids.includes("barrier_heavy_stencil") : false,
      },
      compoundingPlaybookRegistry: {
        source: "M359_COMPOUNDING_VERIFIED_PLAYBOOK_REGISTRY",
        referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
        publishedManifestSha256: M362_OPEN_PR_SEALS[1].publishedManifestSha256,
        ...M362_M359_PUBLISHED_REGISTRY,
      },
      merkleLineageAnchor: {
        source: "M360_WORKLOAD_LOOP_MERKLE_LINEAGE",
        referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
        publishedManifestSha256: M362_OPEN_PR_SEALS[2].publishedManifestSha256,
        ...M362_M360_PUBLISHED_LINEAGE,
      },
      commercialConversionBridge: {
        source: "M361_AGENT_GROWTH_CONVERSION_BRIDGE",
        referenceMode: "PUBLISHED_MANIFEST_SHA256_ONLY_NOT_IMPORTED",
        publishedManifestSha256: M362_OPEN_PR_SEALS[3].publishedManifestSha256,
        pipelineStages: [...M362_PIPELINE_STAGES],
        stageCount: M362_PIPELINE_STAGES.length,
        ...M362_M361_PUBLISHED_BRIDGE,
        channels: M362_CHANNEL_IDS.filter((c) => query.channel === "all" || c === query.channel).map((c) => ({
          acquisitionChannel: c,
          profileId: M362_PROFILE_IDS.find((p) => M362_PROFILE_CHANNEL[p] === c) ?? null,
          reachedStage: M362_M361_PUBLISHED_BRIDGE.reachedStage,
          haltedBeforeStage: M362_M361_PUBLISHED_BRIDGE.haltedBeforeStage,
          acceptanceVerdict: M362_M361_PUBLISHED_BRIDGE.acceptanceVerdict,
          paidConversionAuthorized: false,
        })),
        acquisitionGateStatus: "LOCKED_0_OF_5",
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
        autoMergeAllowed: false,
        autoBillingAllowed: false,
        humanReviewRequired: true,
        realCustomerRunCount: 0,
        paidConversionCount: 0,
      },
    },
    upstreamManifests: { ...core.upstreamManifests },
    openPullRequestSeals: M362_OPEN_PR_SEALS,
    honestyBoundaries: { ...M362_HONESTY_BOUNDARIES },
    honestyFooter: M362_HONESTY_FOOTER,
  };
}

export async function buildAgentWorkloadLoopStudioResponse(
  query: AgentWorkloadLoopQuery,
): Promise<AgentWorkloadLoopStudioResponse> {
  const core = await getLiveCore();
  const body = assembleBody(core, query);
  const responseDigestSha256 = sha256Hex(canonicalJson(body));
  const withDigest = { ...body, responseDigestSha256 };
  const manifest = await buildM362WorkloadLoopStudioApiManifest();
  return {
    ...withDigest,
    m362WorkloadLoopStudioApiManifestSha256: manifest.m362WorkloadLoopStudioApiManifestSha256,
  } as unknown as AgentWorkloadLoopStudioResponse;
}

// ---------------------------------------------------------------------------
// Manifest over every valid (profile, channel) combination
// ---------------------------------------------------------------------------

export function allValidQueries(): AgentWorkloadLoopQuery[] {
  const out: AgentWorkloadLoopQuery[] = [];
  for (const profile of M362_PROFILE_FILTERS) {
    for (const channel of M362_CHANNEL_FILTERS) out.push({ profile, channel });
  }
  return out;
}

export interface M362WorkloadLoopStudioApiManifest {
  contract: typeof M362_MANIFEST_CONTRACT;
  milestone: typeof M362_MILESTONE;
  prPosition: typeof M362_PR_POSITION;
  endpoint: typeof M362_ENDPOINT;
  newFiles: readonly string[];
  liveImportedLandedModules: readonly string[];
  openPullRequestSeals: readonly M362OpenPrSeal[];
  queryContract: {
    queryKeys: readonly string[];
    profile: readonly WorkloadLoopProfileFilter[];
    channel: readonly WorkloadLoopChannelFilter[];
    defaults: AgentWorkloadLoopQuery;
    invalidQueryHttpStatus: 400;
    invalidQueryErrorCode: "INVALID_QUERY_PARAMETER";
  };
  combinationCount: number;
  combinationDigests: { profile: WorkloadLoopProfileFilter; channel: WorkloadLoopChannelFilter; matchedCount: number; responseDigestSha256: string }[];
  defaultResponseDigestSha256: string;
  upstreamManifests: Record<string, string>;
  honestyBoundaries: M362HonestyBoundaries;
  honestyFooter: string;
  m362WorkloadLoopStudioApiManifestSha256: string;
}

let manifestPromise: Promise<M362WorkloadLoopStudioApiManifest> | null = null;

async function computeManifest(): Promise<M362WorkloadLoopStudioApiManifest> {
  const core = await getLiveCore();
  const combinationDigests = allValidQueries().map((q) => {
    const body = assembleBody(core, q);
    const selection = body.selection as { matchedCount: number };
    return {
      profile: q.profile,
      channel: q.channel,
      matchedCount: selection.matchedCount,
      responseDigestSha256: sha256Hex(canonicalJson(body)),
    };
  });
  const body = {
    contract: M362_MANIFEST_CONTRACT,
    milestone: M362_MILESTONE,
    prPosition: M362_PR_POSITION,
    endpoint: M362_ENDPOINT,
    newFiles: M362_NEW_FILES,
    liveImportedLandedModules: M362_LIVE_IMPORTED_LANDED_MODULES,
    openPullRequestSeals: M362_OPEN_PR_SEALS,
    queryContract: {
      queryKeys: M362_QUERY_KEYS,
      profile: M362_PROFILE_FILTERS,
      channel: M362_CHANNEL_FILTERS,
      defaults: { profile: "all", channel: "all" } as AgentWorkloadLoopQuery,
      invalidQueryHttpStatus: 400 as const,
      invalidQueryErrorCode: "INVALID_QUERY_PARAMETER" as const,
    },
    combinationCount: combinationDigests.length,
    combinationDigests,
    defaultResponseDigestSha256: combinationDigests[combinationDigests.length - 1].responseDigestSha256,
    upstreamManifests: { ...core.upstreamManifests },
    honestyBoundaries: { ...M362_HONESTY_BOUNDARIES },
    honestyFooter: M362_HONESTY_FOOTER,
  };
  return { ...body, m362WorkloadLoopStudioApiManifestSha256: sha256Hex(canonicalJson(body)) };
}

export function buildM362WorkloadLoopStudioApiManifest(): Promise<M362WorkloadLoopStudioApiManifest> {
  if (!manifestPromise) {
    manifestPromise = computeManifest().catch((err: unknown) => {
      manifestPromise = null;
      throw err;
    });
  }
  return manifestPromise;
}

// ---------------------------------------------------------------------------
// Fail-closed payload verification (seal + honesty + containment)
// ---------------------------------------------------------------------------

export interface M362PayloadVerification {
  accepted: boolean;
  rejectionCodes: string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const FORBIDDEN_TRUE_KEYS = new Set([
  "canOverrideCpuGate",
  "simulationRankCanOverride",
  "simulationCanOverrideCpuLive",
  "finalWinnerAuthorized",
  "autoMergeAllowed",
  "autoBillingAllowed",
  "claimedAchievedSavings",
  "paidConversionAuthorized",
  "autoPromoteWithoutLiveVerification",
]);

const EXPECTED_STATUS: Readonly<Record<string, string>> = Object.freeze({
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
});

function scanHonesty(v: unknown, pathLabel: string, codes: string[]): void {
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanHonesty(x, pathLabel + "[" + i + "]", codes));
    return;
  }
  if (!isRecord(v)) return;
  for (const [k, val] of Object.entries(v)) {
    if (FORBIDDEN_TRUE_KEYS.has(k) && val !== false) codes.push("REJECTED_FORBIDDEN_FLAG_TRUE:" + pathLabel + "." + k);
    if (k in EXPECTED_STATUS && val !== EXPECTED_STATUS[k]) codes.push("REJECTED_HONESTY_STATUS_DRIFT:" + pathLabel + "." + k);
    if ((k === "substrate" || k === "liveExecutionSubstrate" || k === "governingSubstrate") && val !== "CPU_LIVE") {
      codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE:" + pathLabel + "." + k);
    }
    if (k === "cpuLiveAlwaysGoverns" && val !== true) codes.push("REJECTED_CPU_LIVE_GOVERNANCE_REMOVED:" + pathLabel + "." + k);
    if (k === "noExternalCeilingAssumed" && val !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED:" + pathLabel + "." + k);
    if ((k === "realCustomerRunCount" || k === "paidConversionCount" || k === "productionCustomerRunCount") && val !== 0) {
      codes.push("REJECTED_FABRICATED_CUSTOMER_COUNT:" + pathLabel + "." + k);
    }
    scanHonesty(val, pathLabel + "." + k, codes);
  }
}

export async function verifyAgentWorkloadLoopStudioPayload(payload: unknown): Promise<M362PayloadVerification> {
  const codes: string[] = [];
  if (!isRecord(payload)) return { accepted: false, rejectionCodes: ["REJECTED_PAYLOAD_NOT_OBJECT"] };
  const { m362WorkloadLoopStudioApiManifestSha256, responseDigestSha256, ...body } = payload;
  if (body.contract !== M362_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (body.ok !== true || body.readOnly !== true) codes.push("REJECTED_NOT_READ_ONLY_OK_PAYLOAD");
  if (typeof responseDigestSha256 !== "string" || sha256Hex(canonicalJson(body)) !== responseDigestSha256) {
    codes.push("REJECTED_RESPONSE_DIGEST_MISMATCH");
  }
  const manifest = await buildM362WorkloadLoopStudioApiManifest();
  if (m362WorkloadLoopStudioApiManifestSha256 !== manifest.m362WorkloadLoopStudioApiManifestSha256) {
    codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  }
  const q = body.query;
  if (!isRecord(q) || typeof q.profile !== "string" || typeof q.channel !== "string" || !isProfileFilter(q.profile) || !isChannelFilter(q.channel)) {
    codes.push("REJECTED_QUERY_ECHO_INVALID");
  } else {
    const core = await getLiveCore();
    const expected = sha256Hex(canonicalJson(assembleBody(core, { profile: q.profile, channel: q.channel })));
    if (expected !== responseDigestSha256) codes.push("REJECTED_PAYLOAD_DIFFERS_FROM_LIVE_RECOMPUTATION");
  }
  for (const section of ["intakeAndDiscovery", "strategyAndCounterfactual", "recursiveImprovementAndGrowth", "honestyBoundaries"]) {
    if (!isRecord(body[section])) codes.push("REJECTED_SECTION_MISSING:" + section);
  }
  scanHonesty(body, "$", codes);
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export { isProfileId };
