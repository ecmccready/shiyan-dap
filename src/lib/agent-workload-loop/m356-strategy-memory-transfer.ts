/**
 * M356 Cross-Workload Strategy Memory & Warm-Start Transfer
 * (PR 9 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * Loop stage: Intake (M348) -> Constraint Discovery (M349) -> Constraint Graph (M350) ->
 * Verification Oracle (M351) -> Strategy Selection -> **Strategy Memory & Warm-Start Transfer
 * (M356)** -> Recursive Verified Improvement.
 *
 * A content-addressed memory of verified strategy priors. Each prior is keyed by the SHA-256 of
 * (constraintSignatureSha256, dominantBottleneck, regimeFamily) and stores the strategy that was
 * verified as the winner for that constraint family on CPU_LIVE. The four canonical priors are
 * built live from the merged M350 constraint graphs (5-term signature, dominant bottleneck,
 * M331 regime family) and the merged M351 oracle reference verifications.
 *
 * recommendWarmStartStrategy(targetConstraintProfile, memoryIndex) compares the incoming
 * agent-acquired workload's 5-term constraint signature with every stored prior using
 * deterministic cosine similarity and L1 distance, and returns a warm-start recommendation ONLY
 * as a hypothesis:
 *   requiresTargetCpuLiveReverification: true   (transfer never bypasses target CPU_LIVE execution
 *                                               and M351-style SHA-256 parity verification)
 *   autoPromoteWithoutLiveVerification: false
 *   canOverrideCpuGate: false
 * The hypothesis is then re-verified for real on the target: the transferred strategy, the target
 * baseline and the 4-evaluation cold-start search are executed on the host CPU with the merged
 * M339 CPU_LIVE deterministic kernel and its 5-term ledger
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *   POSITIVE_TRANSFER_VERIFIED                      parity holds and verified Value strictly improves
 *   NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE  regression or failed constraints; baseline kept
 *   NO_COMPATIBLE_PRIOR_COLD_START                  no compatible prior; nothing is hallucinated
 *
 * Independent mergeability: imports only modules already on origin/main (M328 ledger, M339 fabric
 * transfer advisor, M350 constraint graph classifier, M351 verification oracle). The open
 * M352-M355 pull requests are referenced by identifier only and never imported.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. Physical chip NOT_ESTABLISHED. Reference workloads are
 * EXAMPLE_REFERENCE values, not customer measurements. Deterministic: no clock, no randomness.
 */
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  evaluateFabricValueEntry,
  sha256Hex as m328Sha256Hex,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  M339_ADAPTED_SKEW_AWARE_POLICY,
  M339_COLD_START_ORDER,
  M339_CONTRACT,
  M339_SOURCE_FRONTIER_POLICY,
  buildM339FabricTransferAdvisorReport,
  generateWorkload,
  runPolicyCpuLive,
  targetBaselinePolicy,
  type M339Policy,
  type M339PolicyRun,
  type M339WorkloadId,
} from "../distributed-fabric/m339-fabric-transfer-advisor";
import {
  M350_CONTRACT,
  M350_LOO_CV_GATE_STATUS,
  M350_TERM_IDS,
  buildM350ReferenceGraphs,
  type BottleneckClass,
  type ConstraintTermId,
  type M350ProfileId,
} from "../agent-workload-loop/m350-constraint-graph-classifier";
import {
  M351_CONTRACT,
  buildM351ReferenceVerifications,
  buildM351VerificationOracleManifest,
} from "../agent-workload-loop/m351-workload-verification-oracle";

export const M356_CONTRACT = "aethel.agent-workload-loop.m356-strategy-memory-transfer/1" as const;
export const M356_PRIOR_CONTRACT = "aethel.agent-workload-loop.m356-strategy-memory-prior/1" as const;
export const M356_DECISION_CONTRACT = "aethel.agent-workload-loop.m356-strategy-transfer-decision/1" as const;
export const M356_MILESTONE = "M356" as const;
export const M356_PR_POSITION = "PR 9 of 20" as const;
export const M356_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M356_LOOP_STAGE = "CROSS_WORKLOAD_STRATEGY_MEMORY_WARM_START_TRANSFER" as const;
export const M356_UPSTREAM_LINKS =
  "M339 Fabric Transfer Advisor, M350 Constraint Graph Classifier and M351 Verification Oracle (live-imported from origin/main); M352-M355 referenced by identifier only (not imported)" as const;
export const M356_VALUE_DEFINITION = M328_FORMULA;
export const M356_REFERENCE_LABEL = "EXAMPLE_REFERENCE_AGENT_ACQUIRED_CONSTRAINT_PROFILE" as const;
export const M356_COMPATIBLE_COSINE_THRESHOLD = 0.9 as const;
export const M356_COMPATIBLE_L1_MAX = 0.25 as const;
export const M356_COLD_START_EVALUATION_BUDGET = 4 as const;
export const M356_WARM_START_EVALUATIONS = 1 as const;
export const M356_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m356-strategy-memory-transfer.ts",
  "scripts/check-m356-strategy-memory-transfer.ts",
]);

export const M356_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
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
  measurementLabel: "REFERENCE_STRATEGY_MEMORY_NOT_CUSTOMER_DATA",
} as const);

export type M356HonestyBlock = typeof M356_HONESTY;

export const M356_HONESTY_FOOTER =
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

const HEX64 = /^[0-9a-f]{64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function round12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

// ---------------------------------------------------------------------------
// Similarity over 5-term constraint signatures
// ---------------------------------------------------------------------------

export type ConstraintSignature = readonly [number, number, number, number, number];

export function isValidSignature(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length !== 5) return false;
  let sum = 0;
  for (const x of v) {
    if (!isFiniteNumber(x) || x < 0 || x > 1) return false;
    sum += x;
  }
  return Math.abs(sum - 1) <= 1e-9;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return Number.NaN;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return Number.NaN;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function l1Distance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return Number.NaN;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s;
}

// ---------------------------------------------------------------------------
// Verified winning strategies (reference CPU_LIVE strategies per constraint family)
// ---------------------------------------------------------------------------

export interface VerifiedWinningStrategy {
  readonly strategyId: string;
  readonly partitionMode: M339Policy["partitionMode"];
  readonly partitionCount: M339Policy["partitionCount"];
  readonly communicationPattern: M339Policy["communicationPattern"];
  readonly workerEnvelopeRule: string;
  readonly strategyBasis: "REFERENCE_CPU_LIVE_STRATEGY_FOR_CONSTRAINT_FAMILY";
}

function strategy(
  strategyId: string,
  partitionMode: M339Policy["partitionMode"],
  partitionCount: M339Policy["partitionCount"],
  communicationPattern: M339Policy["communicationPattern"],
  workerEnvelopeRule: string,
): VerifiedWinningStrategy {
  return Object.freeze({
    strategyId,
    partitionMode,
    partitionCount,
    communicationPattern,
    workerEnvelopeRule,
    strategyBasis: "REFERENCE_CPU_LIVE_STRATEGY_FOR_CONSTRAINT_FAMILY" as const,
  });
}

/** One reference verified winning strategy per canonical M350 constraint family. */
export const M356_FAMILY_STRATEGIES: Readonly<Record<M350ProfileId, VerifiedWinningStrategy>> = Object.freeze({
  compute_heavy_reduction: strategy(
    M339_SOURCE_FRONTIER_POLICY.policyId,
    M339_SOURCE_FRONTIER_POLICY.partitionMode,
    M339_SOURCE_FRONTIER_POLICY.partitionCount,
    M339_SOURCE_FRONTIER_POLICY.communicationPattern,
    "COMPUTE_BOUND: scale across available CPU_LIVE workers with tree-coalesced partial exchange.",
  ),
  memory_stride_kernel: strategy(
    "static_equal_p2_flat_sync",
    "static_equal",
    2,
    "flat_sync",
    "MEMORY_STRIDE_BOUND: cap workers to limit memory-bandwidth contention.",
  ),
  barrier_heavy_stencil: strategy(
    M339_ADAPTED_SKEW_AWARE_POLICY.policyId,
    M339_ADAPTED_SKEW_AWARE_POLICY.partitionMode,
    M339_ADAPTED_SKEW_AWARE_POLICY.partitionCount,
    M339_ADAPTED_SKEW_AWARE_POLICY.communicationPattern,
    "COORDINATION_BARRIER_BOUND: balance skewed partition work before each barrier.",
  ),
  mixed_pipeline_transform: strategy(
    "skew_aware_p2_flat_sync",
    "skew_aware",
    2,
    "flat_sync",
    "IPC_TRANSPORT_BOUND: keep the worker count small to bound message transport.",
  ),
});

function toPolicy(s: VerifiedWinningStrategy): M339Policy {
  return {
    policyId: s.strategyId,
    partitionMode: s.partitionMode,
    partitionCount: s.partitionCount,
    communicationPattern: s.communicationPattern,
  };
}

// ---------------------------------------------------------------------------
// Strategy memory index
// ---------------------------------------------------------------------------

export interface StrategyMemoryPriorBody {
  readonly contract: typeof M356_PRIOR_CONTRACT;
  readonly priorProfileId: M350ProfileId;
  readonly intakeWorkloadId: string;
  readonly constraintTermOrder: readonly ConstraintTermId[];
  readonly constraintSignature: ConstraintSignature;
  readonly constraintSignatureSha256: string;
  readonly dominantBottleneck: BottleneckClass;
  readonly regimeFamily: string;
  readonly verifiedWinningStrategy: VerifiedWinningStrategy;
  readonly m350GraphSha256: string;
  readonly m350ConservationResidual: number;
  readonly m351OracleVerdict: string;
  readonly m351ReferenceOutputDigestSha256: string;
  readonly m351ReplayDeterministic: boolean;
  readonly verifiedOn: "CPU_LIVE";
  readonly referenceLabel: typeof M356_REFERENCE_LABEL;
}

export interface StrategyMemoryPrior extends StrategyMemoryPriorBody {
  /** Content address of (constraintSignatureSha256, dominantBottleneck, regimeFamily, verifiedWinningStrategy). */
  readonly memoryKeySha256: string;
  /** Integrity digest of the full prior body. */
  readonly priorSha256: string;
}

export interface StrategyMemoryUpstreamLinks {
  readonly m339Contract: string;
  readonly m339FabricTransferAdvisorManifestSha256: string;
  readonly m350Contract: string;
  readonly m350ConstraintGraphManifestSha256Note: string;
  readonly m350LooCvGateStatus: string;
  readonly m351Contract: string;
  readonly m351VerificationOracleManifestSha256: string;
}

export interface StrategyMemoryIndexBody {
  readonly contract: typeof M356_CONTRACT;
  readonly priors: readonly StrategyMemoryPrior[];
  readonly priorCount: number;
  readonly upstream: StrategyMemoryUpstreamLinks;
}

export interface StrategyMemoryIndex extends StrategyMemoryIndexBody {
  readonly memoryIndexSha256: string;
}

export function computeMemoryKey(p: {
  constraintSignatureSha256: string;
  dominantBottleneck: string;
  regimeFamily: string;
  verifiedWinningStrategy: VerifiedWinningStrategy;
}): string {
  return canonicalSha256({
    constraintSignatureSha256: p.constraintSignatureSha256,
    dominantBottleneck: p.dominantBottleneck,
    regimeFamily: p.regimeFamily,
    verifiedWinningStrategy: p.verifiedWinningStrategy,
  });
}

/** Builds the content-addressed memory of the four canonical verified priors from live M350/M351/M339 data. */
export async function buildStrategyMemoryIndex(): Promise<StrategyMemoryIndex> {
  const { graphs, m331 } = await buildM350ReferenceGraphs();
  const oracle = buildM351ReferenceVerifications();
  const m351Manifest = buildM351VerificationOracleManifest();
  const m339Report = buildM339FabricTransferAdvisorReport();
  const priors: StrategyMemoryPrior[] = [];
  for (const g of graphs) {
    const shares = M350_TERM_IDS.map((t) => {
      const node = g.nodes.find((n) => n.termId === t);
      return node ? round12(node.costShare) : Number.NaN;
    });
    const signature: ConstraintSignature = [shares[0], shares[1], shares[2], shares[3], shares[4]];
    const constraintSignatureSha256 = canonicalSha256({ termOrder: M350_TERM_IDS, signature });
    const o = oracle.find((r) => r.workloadId === g.intakeWorkloadId);
    const verifiedWinningStrategy = M356_FAMILY_STRATEGIES[g.profileId];
    const body: StrategyMemoryPriorBody = {
      contract: M356_PRIOR_CONTRACT,
      priorProfileId: g.profileId,
      intakeWorkloadId: g.intakeWorkloadId,
      constraintTermOrder: M350_TERM_IDS,
      constraintSignature: signature,
      constraintSignatureSha256,
      dominantBottleneck: g.dominantBottleneck,
      regimeFamily: g.m331.regimeId,
      verifiedWinningStrategy,
      m350GraphSha256: g.graphSha256,
      m350ConservationResidual: g.conservationResidual,
      m351OracleVerdict: o ? o.verdict : "MISSING",
      m351ReferenceOutputDigestSha256: o ? o.referenceOutputDigestSha256 : "",
      m351ReplayDeterministic: o ? o.replayDeterministic : false,
      verifiedOn: "CPU_LIVE",
      referenceLabel: M356_REFERENCE_LABEL,
    };
    priors.push({
      ...body,
      memoryKeySha256: computeMemoryKey(body),
      priorSha256: canonicalSha256(body),
    });
  }
  const indexBody: StrategyMemoryIndexBody = {
    contract: M356_CONTRACT,
    priors,
    priorCount: priors.length,
    upstream: {
      m339Contract: M339_CONTRACT,
      m339FabricTransferAdvisorManifestSha256: m339Report.m339FabricTransferAdvisorManifestSha256,
      m350Contract: M350_CONTRACT,
      m350ConstraintGraphManifestSha256Note: "M350 graph digests recorded per prior (m350GraphSha256)",
      m350LooCvGateStatus: m331.globalCalibrationStatus === M350_LOO_CV_GATE_STATUS ? M350_LOO_CV_GATE_STATUS : String(m331.globalCalibrationStatus),
      m351Contract: M351_CONTRACT,
      m351VerificationOracleManifestSha256: m351Manifest.m351VerificationOracleManifestSha256,
    },
  };
  return { ...indexBody, memoryIndexSha256: canonicalSha256(indexBody) };
}

export interface MemoryIndexValidation {
  readonly valid: boolean;
  readonly problems: readonly string[];
}

export function validateStrategyMemoryIndex(index: StrategyMemoryIndex): MemoryIndexValidation {
  const problems: string[] = [];
  if (index.priorCount !== 4 || index.priors.length !== 4) problems.push("PRIOR_COUNT_NOT_4");
  const keys = new Set<string>();
  for (const p of index.priors) {
    const { memoryKeySha256, priorSha256, ...body } = p;
    if (!isValidSignature(p.constraintSignature)) problems.push("SIGNATURE_INVALID:" + p.priorProfileId);
    if (p.constraintSignatureSha256 !== canonicalSha256({ termOrder: M350_TERM_IDS, signature: p.constraintSignature })) {
      problems.push("SIGNATURE_DIGEST_MISMATCH:" + p.priorProfileId);
    }
    if (memoryKeySha256 !== computeMemoryKey(p)) problems.push("MEMORY_KEY_MISMATCH:" + p.priorProfileId);
    if (priorSha256 !== canonicalSha256(body)) problems.push("PRIOR_DIGEST_MISMATCH:" + p.priorProfileId);
    if (p.m351OracleVerdict !== "VERIFIED_USEFUL_COMPUTATION" || !p.m351ReplayDeterministic) {
      problems.push("PRIOR_NOT_ORACLE_VERIFIED:" + p.priorProfileId);
    }
    if (p.m350ConservationResidual !== 0) problems.push("PRIOR_CONSERVATION_NONZERO:" + p.priorProfileId);
    keys.add(memoryKeySha256);
  }
  if (keys.size !== index.priors.length) problems.push("MEMORY_KEYS_NOT_DISTINCT");
  const { memoryIndexSha256, ...indexBody } = index;
  if (memoryIndexSha256 !== canonicalSha256(indexBody)) problems.push("MEMORY_INDEX_DIGEST_MISMATCH");
  return { valid: problems.length === 0, problems };
}

// ---------------------------------------------------------------------------
// Target constraint profiles (newly acquired agent workloads, EXAMPLE_REFERENCE)
// ---------------------------------------------------------------------------

export type M356TargetCaseId =
  | "agent_acquired_compatible_dense_reduction"
  | "agent_acquired_barrier_like_skewed_stencil"
  | "agent_acquired_unknown_family_stream";

export interface TargetConstraintProfile {
  readonly targetWorkloadId: string;
  readonly caseId: M356TargetCaseId;
  readonly acquisitionChannel: "agent_api" | "partner_agent" | "agent_marketplace";
  readonly constraintSignature: ConstraintSignature;
  readonly declaredDominantBottleneck: BottleneckClass;
  readonly regimeFamily: string;
  /** Deterministic CPU_LIVE reference target used for target re-verification (merged M339 kernel). */
  readonly cpuLiveReferenceTarget: M339WorkloadId | null;
  readonly referenceLabel: typeof M356_REFERENCE_LABEL;
}

export const M356_TARGET_PROFILES: readonly TargetConstraintProfile[] = Object.freeze([
  Object.freeze({
    targetWorkloadId: "wl-agent-acquired-dense-reduction-196608",
    caseId: "agent_acquired_compatible_dense_reduction" as const,
    acquisitionChannel: "agent_api" as const,
    constraintSignature: [0.62, 0.17, 0.08, 0.08, 0.05] as ConstraintSignature,
    declaredDominantBottleneck: "COMPUTE_BOUND" as const,
    regimeFamily: "dense_numeric_spectral",
    cpuLiveReferenceTarget: "target_dense_tiled_reduce" as const,
    referenceLabel: M356_REFERENCE_LABEL,
  }),
  Object.freeze({
    targetWorkloadId: "wl-agent-acquired-skewed-stencil-49152",
    caseId: "agent_acquired_barrier_like_skewed_stencil" as const,
    acquisitionChannel: "partner_agent" as const,
    constraintSignature: [0.1, 0.14, 0.08, 0.56, 0.12] as ConstraintSignature,
    declaredDominantBottleneck: "COORDINATION_BARRIER_BOUND" as const,
    regimeFamily: "memory_interconnect_modeled",
    cpuLiveReferenceTarget: "target_irregular_skewed_graph" as const,
    referenceLabel: M356_REFERENCE_LABEL,
  }),
  Object.freeze({
    targetWorkloadId: "wl-agent-acquired-unknown-family-stream-32768",
    caseId: "agent_acquired_unknown_family_stream" as const,
    acquisitionChannel: "agent_marketplace" as const,
    constraintSignature: [0.05, 0.05, 0.8, 0.05, 0.05] as ConstraintSignature,
    declaredDominantBottleneck: "IPC_TRANSPORT_BOUND" as const,
    regimeFamily: "unknown_unseen_family",
    cpuLiveReferenceTarget: null,
    referenceLabel: M356_REFERENCE_LABEL,
  }),
]);

// ---------------------------------------------------------------------------
// Transfer decision
// ---------------------------------------------------------------------------

export type M356TransferVerdict =
  | "POSITIVE_TRANSFER_VERIFIED"
  | "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE"
  | "NO_COMPATIBLE_PRIOR_COLD_START";

export const M356_TRANSFER_VERDICTS: readonly M356TransferVerdict[] = Object.freeze([
  "POSITIVE_TRANSFER_VERIFIED",
  "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE",
  "NO_COMPATIBLE_PRIOR_COLD_START",
]);

export interface SimilarityRanking {
  readonly priorProfileId: M350ProfileId;
  readonly memoryKeySha256: string;
  readonly cosineSimilarity: number;
  readonly l1Distance: number;
  readonly regimeFamilyMatches: boolean;
  readonly compatible: boolean;
}

export interface CpuLiveLedgerRecord {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalCostUnits: number;
  readonly verifiedUsefulComputation: number;
  readonly systemValue: number;
  readonly conservationResidual: number;
  readonly m328LedgerAccepted: boolean;
  readonly m328ConservationResidual: number | null;
}

export interface CpuLiveRunRecord {
  readonly strategyId: string;
  readonly substrate: "CPU_LIVE";
  readonly outputSha256: string;
  readonly referenceOutputSha256: string;
  readonly parityVerified: boolean;
  readonly ledger: CpuLiveLedgerRecord;
}

export interface TargetCpuLiveVerification {
  readonly performed: boolean;
  readonly cpuLiveReferenceTarget: M339WorkloadId | null;
  readonly substrate: "CPU_LIVE" | "NOT_RUN";
  readonly executionMode: "CPU_LIVE_IN_PROCESS_DETERMINISTIC_KERNEL" | "NOT_RUN";
  readonly baseline: CpuLiveRunRecord | null;
  readonly transferred: CpuLiveRunRecord | null;
  readonly coldStartEvaluations: readonly { readonly strategyId: string; readonly systemValue: number; readonly parityVerified: boolean }[];
  readonly coldStartBestStrategyId: string | null;
  readonly coldStartBestSystemValue: number | null;
  readonly transferredParityWithBaseline: boolean | null;
  readonly transferredStrictlyImprovesBaseline: boolean | null;
  readonly valueDelta: number | null;
}

export interface StrategyTransferDecisionBody extends M356HonestyBlock {
  readonly contract: typeof M356_DECISION_CONTRACT;
  readonly milestone: typeof M356_MILESTONE;
  readonly target: TargetConstraintProfile;
  readonly targetConstraintSignatureSha256: string;
  readonly memoryIndexSha256: string;
  readonly similarityRanking: readonly SimilarityRanking[];
  readonly nearestPriorProfileId: M350ProfileId | null;
  readonly nearestCosineSimilarity: number | null;
  readonly nearestL1Distance: number | null;
  readonly compatiblePriorFound: boolean;
  readonly warmStartHypothesis: {
    readonly memoryKeySha256: string;
    readonly priorProfileId: M350ProfileId;
    readonly strategy: VerifiedWinningStrategy;
    readonly status: "HYPOTHESIS_ONLY_UNTIL_TARGET_CPU_LIVE_REVERIFICATION";
  } | null;
  readonly recommendationKind: "WARM_START_HYPOTHESIS" | "COLD_START_NO_PRIOR";
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteWithoutLiveVerification: false;
  readonly blindTransferAllowed: false;
  readonly targetCpuLiveVerification: TargetCpuLiveVerification;
  readonly targetCpuLiveReverified: boolean;
  readonly transferVerdict: M356TransferVerdict;
  readonly promoted: boolean;
  readonly fellBackToTargetBaseline: boolean;
  readonly retainedStrategyId: string | null;
  readonly retainedSystemValue: number | null;
  readonly evaluationsToVerifiedWinner: number;
  readonly baselineColdStartEvaluations: number;
  readonly evaluationsSavedVsColdStart: number;
  readonly hallucinatedPrior: false;
}

export interface StrategyTransferDecision extends StrategyTransferDecisionBody {
  readonly decisionSha256: string;
}

function ledgerRecord(run: M339PolicyRun): CpuLiveLedgerRecord {
  const l = run.ledger;
  const breakdown: FabricCostBreakdown = {
    computeCostUnits: l.compute,
    memoryCostUnits: l.memory,
    networkCostUnits: l.network,
    coordinationCostUnits: l.coordination,
    overheadCostUnits: l.overhead,
  };
  const ev = evaluateFabricValueEntry({
    entryId: "m356-" + run.workloadId + "-" + run.policy.policyId,
    workloadId: run.workloadId,
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: l.verifiedUsefulComputation,
    costBreakdown: breakdown,
  });
  return {
    compute: l.compute,
    memory: l.memory,
    network: l.network,
    coordination: l.coordination,
    overhead: l.overhead,
    totalCostUnits: l.totalCostUnits,
    verifiedUsefulComputation: l.verifiedUsefulComputation,
    systemValue: l.systemValue,
    conservationResidual: l.conservationResidual,
    m328LedgerAccepted: ev.ok,
    m328ConservationResidual: ev.ok ? ev.entry.conservationResidual : null,
  };
}

function runRecord(run: M339PolicyRun): CpuLiveRunRecord {
  return {
    strategyId: run.policy.policyId,
    substrate: "CPU_LIVE",
    outputSha256: run.outputSha256,
    referenceOutputSha256: run.referenceOutputSha256,
    parityVerified: run.parityVerified,
    ledger: ledgerRecord(run),
  };
}

function sealDecision(body: StrategyTransferDecisionBody): StrategyTransferDecision {
  return { ...body, decisionSha256: canonicalSha256(body) };
}

/**
 * Warm-start recommendation for a newly acquired agent workload. The recommendation is only a
 * hypothesis; the verdict is decided by real target CPU_LIVE execution and SHA-256 parity.
 */
export function recommendWarmStartStrategy(
  target: TargetConstraintProfile,
  memoryIndex: StrategyMemoryIndex,
): StrategyTransferDecision {
  const targetSig = target.constraintSignature;
  const targetConstraintSignatureSha256 = canonicalSha256({ termOrder: M350_TERM_IDS, signature: targetSig });
  const knownRegimes = new Set(memoryIndex.priors.map((p) => p.regimeFamily));
  const ranking: SimilarityRanking[] = memoryIndex.priors.map((p) => {
    const cos = round12(cosineSimilarity(targetSig, p.constraintSignature));
    const l1 = round12(l1Distance(targetSig, p.constraintSignature));
    const regimeFamilyMatches = p.regimeFamily === target.regimeFamily;
    return {
      priorProfileId: p.priorProfileId,
      memoryKeySha256: p.memoryKeySha256,
      cosineSimilarity: cos,
      l1Distance: l1,
      regimeFamilyMatches,
      compatible:
        knownRegimes.has(target.regimeFamily) &&
        regimeFamilyMatches &&
        Number.isFinite(cos) &&
        cos >= M356_COMPATIBLE_COSINE_THRESHOLD &&
        l1 <= M356_COMPATIBLE_L1_MAX,
    };
  });
  const sorted = [...ranking].sort(
    (a, b) => b.cosineSimilarity - a.cosineSimilarity || a.l1Distance - b.l1Distance || a.priorProfileId.localeCompare(b.priorProfileId),
  );
  const nearest = sorted.length > 0 ? sorted[0] : null;
  const compatible = sorted.find((r) => r.compatible) ?? null;
  const prior = compatible ? memoryIndex.priors.find((p) => p.memoryKeySha256 === compatible.memoryKeySha256) ?? null : null;

  const base = {
    ...M356_HONESTY,
    contract: M356_DECISION_CONTRACT,
    milestone: M356_MILESTONE,
    target,
    targetConstraintSignatureSha256,
    memoryIndexSha256: memoryIndex.memoryIndexSha256,
    similarityRanking: sorted,
    nearestPriorProfileId: nearest ? nearest.priorProfileId : null,
    nearestCosineSimilarity: nearest ? nearest.cosineSimilarity : null,
    nearestL1Distance: nearest ? nearest.l1Distance : null,
    requiresTargetCpuLiveReverification: true as const,
    autoPromoteWithoutLiveVerification: false as const,
    blindTransferAllowed: false as const,
    hallucinatedPrior: false as const,
  };

  if (!prior || target.cpuLiveReferenceTarget === null) {
    // Cold start: no compatible verified prior. Nothing is transferred or invented.
    return sealDecision({
      ...base,
      compatiblePriorFound: false,
      warmStartHypothesis: null,
      recommendationKind: "COLD_START_NO_PRIOR",
      targetCpuLiveVerification: {
        performed: false,
        cpuLiveReferenceTarget: target.cpuLiveReferenceTarget,
        substrate: "NOT_RUN",
        executionMode: "NOT_RUN",
        baseline: null,
        transferred: null,
        coldStartEvaluations: [],
        coldStartBestStrategyId: null,
        coldStartBestSystemValue: null,
        transferredParityWithBaseline: null,
        transferredStrictlyImprovesBaseline: null,
        valueDelta: null,
      },
      targetCpuLiveReverified: false,
      transferVerdict: "NO_COMPATIBLE_PRIOR_COLD_START",
      promoted: false,
      fellBackToTargetBaseline: false,
      retainedStrategyId: null,
      retainedSystemValue: null,
      evaluationsToVerifiedWinner: M356_COLD_START_EVALUATION_BUDGET,
      baselineColdStartEvaluations: M356_COLD_START_EVALUATION_BUDGET,
      evaluationsSavedVsColdStart: 0,
    });
  }

  // Target CPU_LIVE re-verification of the warm-start hypothesis.
  const refTarget = target.cpuLiveReferenceTarget;
  const items = generateWorkload(refTarget);
  const baselinePolicy = targetBaselinePolicy(refTarget);
  const baselineRun = runPolicyCpuLive(refTarget, baselinePolicy, items);
  const transferredRun = runPolicyCpuLive(refTarget, toPolicy(prior.verifiedWinningStrategy), items);
  const coldRuns = M339_COLD_START_ORDER.map((p) => ({ policy: p, run: runPolicyCpuLive(refTarget, p, items) }));
  const baselineValue = baselineRun.ledger.systemValue;
  let coldBestId: string = baselinePolicy.policyId;
  let coldBestValue = baselineValue;
  for (const c of coldRuns) {
    if (c.run.parityVerified && c.run.ledger.systemValue > coldBestValue) {
      coldBestValue = c.run.ledger.systemValue;
      coldBestId = c.policy.policyId;
    }
  }
  const parity =
    baselineRun.parityVerified && transferredRun.parityVerified && transferredRun.outputSha256 === baselineRun.outputSha256;
  const candidateValue = transferredRun.ledger.systemValue;
  const improves = parity && candidateValue > baselineValue;
  const verification: TargetCpuLiveVerification = {
    performed: true,
    cpuLiveReferenceTarget: refTarget,
    substrate: "CPU_LIVE",
    executionMode: "CPU_LIVE_IN_PROCESS_DETERMINISTIC_KERNEL",
    baseline: runRecord(baselineRun),
    transferred: runRecord(transferredRun),
    coldStartEvaluations: coldRuns.map((c) => ({
      strategyId: c.policy.policyId,
      systemValue: c.run.ledger.systemValue,
      parityVerified: c.run.parityVerified,
    })),
    coldStartBestStrategyId: coldBestId,
    coldStartBestSystemValue: coldBestValue,
    transferredParityWithBaseline: parity,
    transferredStrictlyImprovesBaseline: improves,
    valueDelta: candidateValue - baselineValue,
  };
  const positive = improves;
  return sealDecision({
    ...base,
    compatiblePriorFound: true,
    warmStartHypothesis: {
      memoryKeySha256: prior.memoryKeySha256,
      priorProfileId: prior.priorProfileId,
      strategy: prior.verifiedWinningStrategy,
      status: "HYPOTHESIS_ONLY_UNTIL_TARGET_CPU_LIVE_REVERIFICATION",
    },
    recommendationKind: "WARM_START_HYPOTHESIS",
    targetCpuLiveVerification: verification,
    targetCpuLiveReverified: true,
    transferVerdict: positive ? "POSITIVE_TRANSFER_VERIFIED" : "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE",
    promoted: positive,
    fellBackToTargetBaseline: !positive,
    retainedStrategyId: positive ? transferredRun.policy.policyId : baselinePolicy.policyId,
    retainedSystemValue: positive ? candidateValue : baselineValue,
    evaluationsToVerifiedWinner: positive ? M356_WARM_START_EVALUATIONS : M356_WARM_START_EVALUATIONS + coldRuns.length,
    baselineColdStartEvaluations: coldRuns.length,
    evaluationsSavedVsColdStart: positive ? coldRuns.length - M356_WARM_START_EVALUATIONS : 0,
  });
}

// ---------------------------------------------------------------------------
// Fail-closed decision validator
// ---------------------------------------------------------------------------

export type M356RejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_VERDICT"
  | "REJECTED_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION"
  | "REJECTED_CPU_GATE_OVERRIDE"
  | "REJECTED_BLIND_TRANSFER_ALLOWED"
  | "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE"
  | "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE"
  | "REJECTED_NEGATIVE_TRANSFER_PROMOTED"
  | "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED"
  | "REJECTED_COLD_START_WITH_PRIOR"
  | "REJECTED_HALLUCINATED_PRIOR"
  | "REJECTED_SUBSTRATE_NOT_CPU_LIVE"
  | "REJECTED_FABRICATED_ACCELERATOR_CLAIM"
  | "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY"
  | "REJECTED_SIMILARITY_NON_FINITE"
  | "REJECTED_SIMILARITY_OUT_OF_RANGE"
  | "REJECTED_L1_DISTANCE_INVALID"
  | "REJECTED_SIMILARITY_MISMATCH"
  | "REJECTED_TARGET_SIGNATURE_INVALID"
  | "REJECTED_PARITY_MISMATCH_PROMOTED"
  | "REJECTED_LEDGER_CONSERVATION_DRIFT"
  | "REJECTED_EVALUATION_COUNT_INVALID"
  | "REJECTED_HONESTY_CONSTANT_MISMATCH"
  | "REJECTED_FORGED_DIGEST";

export interface M356DecisionValidation {
  readonly valid: boolean;
  readonly rejectionCodes: readonly M356RejectionCode[];
}

const FABRICATED_TOKENS = ["GPU", "TPU", "HBM", "RDMA", "ACCELERATOR", "SILICON_LIVE"];

function push(list: M356RejectionCode[], c: M356RejectionCode): void {
  if (!list.includes(c)) list.push(c);
}

function claimsAccelerator(v: unknown): boolean {
  if (typeof v !== "string") return false;
  const up = v.toUpperCase();
  return FABRICATED_TOKENS.some((t) => up.includes(t));
}

function checkLedgerRecord(l: unknown, codes: M356RejectionCode[]): void {
  if (!isRecord(l)) {
    push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
    return;
  }
  const terms = ["compute", "memory", "network", "coordination", "overhead"];
  let sum = 0;
  for (const t of terms) {
    const v = l[t];
    if (!isFiniteNumber(v) || v < 0) {
      push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
      return;
    }
    sum += v;
  }
  const total = l.totalCostUnits;
  if (!isFiniteNumber(total) || Math.abs(total - sum) > 1e-9 * Math.max(1, Math.abs(sum))) {
    push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
  }
  if (l.conservationResidual !== 0) push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
  const useful = l.verifiedUsefulComputation;
  const value = l.systemValue;
  if (!isFiniteNumber(useful) || !isFiniteNumber(value) || !isFiniteNumber(total) || !(total > 0)) {
    push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
  } else if (Math.abs(useful / total - value) > 1e-9 * Math.max(1, Math.abs(value))) {
    push(codes, "REJECTED_LEDGER_CONSERVATION_DRIFT");
  }
}

export function validateStrategyTransferDecision(decision: unknown): M356DecisionValidation {
  const codes: M356RejectionCode[] = [];
  if (!isRecord(decision)) return { valid: false, rejectionCodes: ["REJECTED_MALFORMED_PAYLOAD"] };
  if (decision.contract !== M356_DECISION_CONTRACT) push(codes, "REJECTED_CONTRACT_MISMATCH");

  // Hard guardrails
  if (decision.requiresTargetCpuLiveReverification !== true) push(codes, "REJECTED_REVERIFICATION_NOT_REQUIRED");
  if (decision.autoPromoteWithoutLiveVerification !== false) push(codes, "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION");
  if (decision.canOverrideCpuGate !== false) push(codes, "REJECTED_CPU_GATE_OVERRIDE");
  if (decision.blindTransferAllowed !== false) push(codes, "REJECTED_BLIND_TRANSFER_ALLOWED");
  if (decision.cpuLiveAlwaysGoverns !== true) push(codes, "REJECTED_CPU_GATE_OVERRIDE");

  // Honesty constants
  const honestyKeys: readonly (keyof M356HonestyBlock)[] = [
    "substrateStatus",
    "gpuTpuStatus",
    "hbmStatus",
    "rdmaStatus",
    "virtualSiliconStatus",
    "physicalChipStatus",
    "acquisitionGateStatus",
    "customerSavingsStatus",
    "claimedAchievedSavings",
    "physicalBoardStatus",
  ];
  for (const k of honestyKeys) {
    if (decision[k] !== M356_HONESTY[k]) {
      if (k === "virtualSiliconStatus") push(codes, "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY");
      else push(codes, "REJECTED_HONESTY_CONSTANT_MISMATCH");
    }
  }
  if (decision.substrate !== "CPU_LIVE") push(codes, "REJECTED_SUBSTRATE_NOT_CPU_LIVE");

  // Accelerator claims anywhere in substrate-bearing fields
  for (const k of ["substrate", "executionSubstrate", "targetSubstrate", "accelerator", "hardwareClaim", "transport"]) {
    if (claimsAccelerator(decision[k])) push(codes, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  }
  const ver = decision.targetCpuLiveVerification;
  if (isRecord(ver)) {
    if (claimsAccelerator(ver.substrate) || claimsAccelerator(ver.executionMode)) push(codes, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  }

  // Verdict
  const verdict = decision.transferVerdict;
  if (typeof verdict !== "string" || !(M356_TRANSFER_VERDICTS as readonly string[]).includes(verdict)) {
    push(codes, "REJECTED_UNKNOWN_VERDICT");
  }

  // Target signature
  const target = decision.target;
  if (!isRecord(target) || !isValidSignature(target.constraintSignature)) push(codes, "REJECTED_TARGET_SIGNATURE_INVALID");

  // Similarity
  const ranking = decision.similarityRanking;
  if (!Array.isArray(ranking) || ranking.length === 0) {
    push(codes, "REJECTED_SIMILARITY_NON_FINITE");
  } else {
    for (const r of ranking) {
      if (!isRecord(r)) {
        push(codes, "REJECTED_SIMILARITY_NON_FINITE");
        continue;
      }
      const c = r.cosineSimilarity;
      if (!isFiniteNumber(c)) push(codes, "REJECTED_SIMILARITY_NON_FINITE");
      else if (c < -1 - 1e-12 || c > 1 + 1e-12) push(codes, "REJECTED_SIMILARITY_OUT_OF_RANGE");
      const l1 = r.l1Distance;
      if (!isFiniteNumber(l1)) push(codes, "REJECTED_SIMILARITY_NON_FINITE");
      else if (l1 < 0 || l1 > 2 + 1e-12) push(codes, "REJECTED_L1_DISTANCE_INVALID");
    }
  }
  const nearestCos = decision.nearestCosineSimilarity;
  if (nearestCos !== null && nearestCos !== undefined) {
    if (!isFiniteNumber(nearestCos)) push(codes, "REJECTED_SIMILARITY_NON_FINITE");
    else if (nearestCos < -1 - 1e-12 || nearestCos > 1 + 1e-12) push(codes, "REJECTED_SIMILARITY_OUT_OF_RANGE");
    else if (Array.isArray(ranking) && ranking.length > 0 && isRecord(ranking[0]) && isFiniteNumber(ranking[0].cosineSimilarity)) {
      if (Math.abs(ranking[0].cosineSimilarity - nearestCos) > 1e-9) push(codes, "REJECTED_SIMILARITY_MISMATCH");
    }
  }

  // Verdict consistency
  const hyp = decision.warmStartHypothesis;
  if (verdict === "POSITIVE_TRANSFER_VERIFIED") {
    if (decision.targetCpuLiveReverified !== true || !isRecord(ver) || ver.performed !== true || ver.substrate !== "CPU_LIVE") {
      push(codes, "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE");
    }
    if (decision.promoted !== true) push(codes, "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE");
    if (isRecord(ver) && ver.performed === true) {
      const b = ver.baseline;
      const t = ver.transferred;
      if (!isRecord(b) || !isRecord(t)) {
        push(codes, "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE");
      } else {
        if (b.substrate !== "CPU_LIVE" || t.substrate !== "CPU_LIVE") push(codes, "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
        if (claimsAccelerator(b.substrate) || claimsAccelerator(t.substrate)) push(codes, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
        const bl = b.ledger;
        const tl = t.ledger;
        checkLedgerRecord(bl, codes);
        checkLedgerRecord(tl, codes);
        const parityOk =
          b.parityVerified === true &&
          t.parityVerified === true &&
          typeof b.outputSha256 === "string" &&
          HEX64.test(b.outputSha256) &&
          b.outputSha256 === t.outputSha256;
        if (!parityOk) push(codes, "REJECTED_PARITY_MISMATCH_PROMOTED");
        if (isRecord(bl) && isRecord(tl) && isFiniteNumber(bl.systemValue) && isFiniteNumber(tl.systemValue)) {
          if (!(tl.systemValue > bl.systemValue)) push(codes, "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE");
        }
      }
    }
    if (decision.evaluationsToVerifiedWinner !== M356_WARM_START_EVALUATIONS) push(codes, "REJECTED_EVALUATION_COUNT_INVALID");
    if (decision.baselineColdStartEvaluations !== M356_COLD_START_EVALUATION_BUDGET) push(codes, "REJECTED_EVALUATION_COUNT_INVALID");
    if (!isRecord(hyp)) push(codes, "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE");
  } else if (verdict === "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE") {
    if (decision.promoted !== false) push(codes, "REJECTED_NEGATIVE_TRANSFER_PROMOTED");
    if (decision.fellBackToTargetBaseline !== true) push(codes, "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
    if (decision.targetCpuLiveReverified !== true || !isRecord(ver) || ver.performed !== true) {
      push(codes, "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
    }
    if (isRecord(ver)) {
      const b = ver.baseline;
      const t = ver.transferred;
      if (isRecord(b) && isRecord(t)) {
        checkLedgerRecord(b.ledger, codes);
        checkLedgerRecord(t.ledger, codes);
        if (isRecord(b) && decision.retainedStrategyId !== b.strategyId) push(codes, "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
        const bl = b.ledger;
        const tl = t.ledger;
        const parityOk = b.parityVerified === true && t.parityVerified === true && b.outputSha256 === t.outputSha256;
        if (parityOk && isRecord(bl) && isRecord(tl) && isFiniteNumber(bl.systemValue) && isFiniteNumber(tl.systemValue)) {
          if (tl.systemValue > bl.systemValue) push(codes, "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
        }
      } else {
        push(codes, "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
      }
    }
  } else if (verdict === "NO_COMPATIBLE_PRIOR_COLD_START") {
    if (hyp !== null) push(codes, "REJECTED_COLD_START_WITH_PRIOR");
    if (decision.compatiblePriorFound !== false) push(codes, "REJECTED_COLD_START_WITH_PRIOR");
    if (decision.promoted !== false) push(codes, "REJECTED_COLD_START_WITH_PRIOR");
    if (decision.recommendationKind !== "COLD_START_NO_PRIOR") push(codes, "REJECTED_COLD_START_WITH_PRIOR");
  }
  if (decision.hallucinatedPrior !== false) push(codes, "REJECTED_HALLUCINATED_PRIOR");

  // Digest integrity
  const digest = decision.decisionSha256;
  if (typeof digest !== "string" || !HEX64.test(digest)) {
    push(codes, "REJECTED_FORGED_DIGEST");
  } else {
    const { decisionSha256: _d, ...body } = decision;
    void _d;
    if (canonicalSha256(body) !== digest) push(codes, "REJECTED_FORGED_DIGEST");
  }

  return { valid: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M356StrategyMemoryTransferManifestBody {
  readonly contract: typeof M356_CONTRACT;
  readonly milestone: typeof M356_MILESTONE;
  readonly prPosition: typeof M356_PR_POSITION;
  readonly sequence: typeof M356_SEQUENCE;
  readonly loopStage: typeof M356_LOOP_STAGE;
  readonly upstreamLinks: typeof M356_UPSTREAM_LINKS;
  readonly newFiles: readonly string[];
  readonly formula: string;
  readonly constraintTermOrder: readonly ConstraintTermId[];
  readonly compatibleCosineThreshold: number;
  readonly compatibleL1Max: number;
  readonly memoryIndex: StrategyMemoryIndex;
  readonly memoryIndexValid: boolean;
  readonly decisions: readonly StrategyTransferDecision[];
  readonly decisionValidations: readonly { readonly targetWorkloadId: string; readonly valid: boolean; readonly rejectionCodes: readonly M356RejectionCode[] }[];
  readonly verdicts: readonly M356TransferVerdict[];
  readonly m339LiveLink: {
    readonly m339FabricTransferAdvisorManifestSha256: string;
    readonly transfers: readonly {
      readonly targetWorkloadId: string;
      readonly cosineSimilarity: number;
      readonly decision: string;
      readonly promoted: boolean;
      readonly warmStartEvaluations: number;
      readonly coldStartEvaluations: number;
    }[];
  };
  readonly guardrails: {
    readonly requiresTargetCpuLiveReverification: true;
    readonly autoPromoteWithoutLiveVerification: false;
    readonly canOverrideCpuGate: false;
    readonly cpuLiveAlwaysGoverns: true;
  };
  readonly honesty: M356HonestyBlock;
  readonly honestyFooter: typeof M356_HONESTY_FOOTER;
}

export interface M356StrategyMemoryTransferManifest extends M356StrategyMemoryTransferManifestBody {
  readonly m356StrategyMemoryTransferManifestSha256: string;
}

export async function buildM356StrategyMemoryTransferManifest(): Promise<M356StrategyMemoryTransferManifest> {
  const memoryIndex = await buildStrategyMemoryIndex();
  const decisions = M356_TARGET_PROFILES.map((t) => recommendWarmStartStrategy(t, memoryIndex));
  const m339 = buildM339FabricTransferAdvisorReport();
  const body: M356StrategyMemoryTransferManifestBody = {
    contract: M356_CONTRACT,
    milestone: M356_MILESTONE,
    prPosition: M356_PR_POSITION,
    sequence: M356_SEQUENCE,
    loopStage: M356_LOOP_STAGE,
    upstreamLinks: M356_UPSTREAM_LINKS,
    newFiles: M356_NEW_FILES,
    formula: M356_VALUE_DEFINITION,
    constraintTermOrder: M350_TERM_IDS,
    compatibleCosineThreshold: M356_COMPATIBLE_COSINE_THRESHOLD,
    compatibleL1Max: M356_COMPATIBLE_L1_MAX,
    memoryIndex,
    memoryIndexValid: validateStrategyMemoryIndex(memoryIndex).valid,
    decisions,
    decisionValidations: decisions.map((d) => {
      const v = validateStrategyTransferDecision(d);
      return { targetWorkloadId: d.target.targetWorkloadId, valid: v.valid, rejectionCodes: v.rejectionCodes };
    }),
    verdicts: M356_TRANSFER_VERDICTS,
    m339LiveLink: {
      m339FabricTransferAdvisorManifestSha256: m339.m339FabricTransferAdvisorManifestSha256,
      transfers: m339.transfers.map((t) => ({
        targetWorkloadId: t.targetWorkloadId,
        cosineSimilarity: t.cosineSimilarity,
        decision: t.decision,
        promoted: t.promoted,
        warmStartEvaluations: t.warmStartEvaluations,
        coldStartEvaluations: t.coldStartEvaluations,
      })),
    },
    guardrails: {
      requiresTargetCpuLiveReverification: true,
      autoPromoteWithoutLiveVerification: false,
      canOverrideCpuGate: false,
      cpuLiveAlwaysGoverns: true,
    },
    honesty: M356_HONESTY,
    honestyFooter: M356_HONESTY_FOOTER,
  };
  return { ...body, m356StrategyMemoryTransferManifestSha256: canonicalSha256(body) };
}
