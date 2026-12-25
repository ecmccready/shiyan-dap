/**
 * M339 Cross-Topology & Cross-Workload Fabric Transfer Advisor (PR 12 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Recommends warm-start distributed fabric policies across workload families and communication patterns
 * using structural feature similarity (cosine over 5 normalized features:
 * [computeDensity, memoryFootprint, commVolumeRatio, barrierSensitivity, imbalanceSkew]).
 *
 * Governance (strict):
 *   requiresTargetCpuLiveReverification: true
 *   blindTransferAllowed: false
 *   simulationOnlyCanPromote: false
 * A transferred policy is only a recommendation until it has been executed for real on the TARGET
 * workload on CPU_LIVE, matched the target baseline output (SHA-256 parity), and strictly improved
 * the 5-term system Value. Otherwise it is rejected fail-closed and the target baseline stays intact.
 *
 * Execution: every baseline, warm-start and cold-start evaluation runs the real deterministic integer
 * kernel in-process on the host CPU (CPU_LIVE). The 5-term ledger is a deterministic structural
 * accounting over exact execution counters (critical-path work, allocation bytes, partial-exchange
 * bytes/messages, sync + straggler wait, dispatch/spawn overhead), not a timing prediction:
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Self-contained: imports only node:crypto, so this PR merges cleanly in any order (no dependency on
 * the unmerged M333-M338 branches). Deterministic: no clock, no randomness beyond fixed seeds.
 *
 * Honesty: CPU is the sole live customer execution substrate. These are deterministic reference
 * workloads, not customer measurements (UNMEASURED_UNTIL_CUSTOMER_RUN).
 */
import { createHash } from "node:crypto";

export const M339_CONTRACT = "aethel.distributed-fabric.m339-fabric-transfer-advisor/1" as const;
export const M339_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M339_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M339_POSITIVE_SIMILARITY_THRESHOLD = 0.9 as const;
export const M339_NEGATIVE_SIMILARITY_THRESHOLD = 0.7 as const;
export const M339_RECORDS = 8192 as const;
export const M339_BYTES_PER_COST_UNIT = 1024 as const;
export const M339_UNITS_PER_SYNC = 16 as const;
export const M339_UNITS_PER_DISPATCH = 32 as const;
export const M339_FEATURE_NAMES = [
  "computeDensity",
  "memoryFootprint",
  "commVolumeRatio",
  "barrierSensitivity",
  "imbalanceSkew",
] as const;

export const M339_COST_TERMS = ["compute", "memory", "network", "coordination", "overhead"] as const;
export type M339CostTerm = (typeof M339_COST_TERMS)[number];

export type M339WorkloadId =
  | "source_partitioned_scan"
  | "target_dense_tiled_reduce"
  | "target_streaming_bucket_merge"
  | "target_irregular_skewed_graph";

export type M339PartitionMode = "serial" | "static_equal" | "skew_aware";
export type M339CommunicationPattern = "none" | "flat_sync" | "tree_coalesced";

export interface M339Policy {
  policyId: string;
  partitionMode: M339PartitionMode;
  partitionCount: 1 | 2 | 4 | 8;
  communicationPattern: M339CommunicationPattern;
}

export type M339TransferClass =
  | "POSITIVE_TRANSFER_CANDIDATE"
  | "PARTIAL_ADAPTED_TRANSFER_CANDIDATE"
  | "NEGATIVE_TRANSFER_CASE";

export type M339Outcome =
  | "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION"
  | "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION"
  | "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE"
  | "REJECTED_PARITY_MISMATCH_TARGET_CPU_LIVE";

export type M339RejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_WORKLOAD"
  | "REJECTED_BLIND_TRANSFER_WITHOUT_TARGET_CPU_LIVE"
  | "REJECTED_BLIND_TRANSFER_ALLOWED_FLAG"
  | "REJECTED_REVERIFICATION_NOT_REQUIRED_FLAG"
  | "REJECTED_SIMULATION_ONLY_PROMOTION"
  | "REJECTED_SIMULATION_ONLY_CAN_PROMOTE_FLAG"
  | "REJECTED_NEGATIVE_TRANSFER_PROMOTED"
  | "REJECTED_OUTCOME_INCONSISTENT_WITH_TARGET_CPU_LIVE"
  | "REJECTED_PARITY_MISMATCH"
  | "REJECTED_MALFORMED_SHA256"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_SUBSTRATE_NOT_CPU_LIVE"
  | "REJECTED_COSINE_SIMILARITY_OUT_OF_RANGE"
  | "REJECTED_COSINE_SIMILARITY_MISMATCH"
  | "REJECTED_FEATURE_VECTOR_INVALID"
  | "REJECTED_COST_MALFORMED"
  | "REJECTED_COST_NON_FINITE"
  | "REJECTED_COST_NEGATIVE"
  | "REJECTED_FIVE_TERM_CONSERVATION_DRIFT"
  | "REJECTED_FORGED_SYSTEM_VALUE"
  | "REJECTED_EVAL_BUDGET_INVALID"
  | "REJECTED_BASELINE_NOT_INTACT"
  | "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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
// Structural workload descriptors
// ---------------------------------------------------------------------------

export interface M339WorkloadDescriptor {
  workloadId: M339WorkloadId;
  role: "SOURCE" | "TARGET";
  features: readonly [number, number, number, number, number];
  communicationPattern: M339CommunicationPattern;
  seed: number;
}

export const M339_WORKLOADS: readonly M339WorkloadDescriptor[] = [
  {
    workloadId: "source_partitioned_scan",
    role: "SOURCE",
    features: [0.86, 0.38, 0.32, 0.28, 0.06],
    communicationPattern: "tree_coalesced",
    seed: 0x5ca11,
  },
  {
    workloadId: "target_dense_tiled_reduce",
    role: "TARGET",
    features: [0.84, 0.41, 0.35, 0.3, 0.09],
    communicationPattern: "tree_coalesced",
    seed: 0xd3e5e,
  },
  {
    workloadId: "target_streaming_bucket_merge",
    role: "TARGET",
    features: [0.52, 0.66, 0.58, 0.47, 0.31],
    communicationPattern: "flat_sync",
    seed: 0xb0c3e7,
  },
  {
    workloadId: "target_irregular_skewed_graph",
    role: "TARGET",
    features: [0.22, 0.8, 0.74, 0.83, 0.95],
    communicationPattern: "flat_sync",
    seed: 0x6a9f,
  },
];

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

export function classifySimilarity(similarity: number): M339TransferClass {
  if (similarity > M339_POSITIVE_SIMILARITY_THRESHOLD) return "POSITIVE_TRANSFER_CANDIDATE";
  if (similarity >= M339_NEGATIVE_SIMILARITY_THRESHOLD) return "PARTIAL_ADAPTED_TRANSFER_CANDIDATE";
  return "NEGATIVE_TRANSFER_CASE";
}

// ---------------------------------------------------------------------------
// Deterministic CPU_LIVE workloads and policies
// ---------------------------------------------------------------------------

interface Item {
  key: number;
  weight: number;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function mix(x: number, rounds: number): number {
  let v = x >>> 0;
  for (let r = 0; r < rounds; r++) {
    v = (Math.imul(v ^ (v >>> 15), 2246822519) + 3266489917) >>> 0;
    v = (v ^ (v >>> 13)) >>> 0;
  }
  return v >>> 0;
}

export function generateWorkload(id: M339WorkloadId): Item[] {
  const d = M339_WORKLOADS.find((w) => w.workloadId === id);
  if (!d) throw new Error("unknown workload");
  const rnd = lcg(d.seed);
  const n = M339_RECORDS;
  const out: Item[] = [];
  for (let i = 0; i < n; i++) {
    const key = rnd();
    let weight = 8;
    if (id === "target_dense_tiled_reduce") weight = 6 + ((i % 128) % 5); // tiled, near-uniform
    if (id === "target_streaming_bucket_merge") weight = 4 + (key % 13); // moderate variation
    if (id === "target_irregular_skewed_graph") {
      const hub = i < Math.floor(n * 0.06); // hubs clustered at the head of the vertex order
      weight = hub ? 220 + (key % 40) : 1 + (key % 3);
    }
    out.push({ key, weight });
  }
  return out;
}

export const M339_SOURCE_FRONTIER_POLICY: M339Policy = {
  policyId: "static_equal_p4_tree_coalesced",
  partitionMode: "static_equal",
  partitionCount: 4,
  communicationPattern: "tree_coalesced",
};

export const M339_ADAPTED_SKEW_AWARE_POLICY: M339Policy = {
  policyId: "skew_aware_p4_tree_coalesced",
  partitionMode: "skew_aware",
  partitionCount: 4,
  communicationPattern: "tree_coalesced",
};

const SERIAL_BASELINE: M339Policy = {
  policyId: "serial_p1_baseline",
  partitionMode: "serial",
  partitionCount: 1,
  communicationPattern: "none",
};

/** Target incumbent baseline policy. The skewed graph target already runs a skew-aware incumbent. */
export function targetBaselinePolicy(id: M339WorkloadId): M339Policy {
  if (id === "target_irregular_skewed_graph") return { ...M339_ADAPTED_SKEW_AWARE_POLICY, policyId: "incumbent_skew_aware_p4_tree_coalesced" };
  return SERIAL_BASELINE;
}

/** Fixed cold-start search order on the target (4 evaluations). */
export const M339_COLD_START_ORDER: readonly M339Policy[] = [
  { policyId: "static_equal_p2_flat_sync", partitionMode: "static_equal", partitionCount: 2, communicationPattern: "flat_sync" },
  { policyId: "skew_aware_p2_flat_sync", partitionMode: "skew_aware", partitionCount: 2, communicationPattern: "flat_sync" },
  { policyId: "skew_aware_p4_tree_coalesced", partitionMode: "skew_aware", partitionCount: 4, communicationPattern: "tree_coalesced" },
  { policyId: "static_equal_p4_tree_coalesced", partitionMode: "static_equal", partitionCount: 4, communicationPattern: "tree_coalesced" },
];

function assign(items: readonly Item[], policy: M339Policy): number[][] {
  if (policy.partitionMode === "serial") return [items.map((_, i) => i)];
  const p = policy.partitionCount;
  const parts: number[][] = Array.from({ length: p }, () => []);
  if (policy.partitionMode === "static_equal") {
    const size = Math.ceil(items.length / p);
    items.forEach((_, i) => parts[Math.min(p - 1, Math.floor(i / size))].push(i));
    return parts;
  }
  const load = new Array<number>(p).fill(0);
  const order = items.map((it, i) => ({ i, w: it.weight })).sort((a, b) => b.w - a.w || a.i - b.i);
  for (const o of order) {
    let best = 0;
    for (let k = 1; k < p; k++) if (load[k] < load[best]) best = k;
    parts[best].push(o.i);
    load[best] += o.w;
  }
  return parts;
}

export interface M339CostLedger {
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
  totalCostUnits: number;
  verifiedUsefulComputation: number;
  systemValue: number;
  conservationResidual: number;
}

export interface M339PolicyRun {
  workloadId: M339WorkloadId;
  policy: M339Policy;
  substrate: "CPU_LIVE";
  executionMode: "CPU_LIVE_IN_PROCESS_DETERMINISTIC_KERNEL";
  outputSha256: string;
  referenceOutputSha256: string;
  parityVerified: boolean;
  partitionLoads: number[];
  stragglerImbalance: number;
  ledger: M339CostLedger;
}

function referenceDigest(items: readonly Item[]): string {
  let sum = 0;
  let xor = 0;
  for (const it of items) {
    const v = mix(it.key, it.weight);
    sum = (sum + v) >>> 0;
    xor = (xor ^ v) >>> 0;
  }
  return sha256Hex(canonicalJson({ records: items.length, sum, xor }));
}

/** Executes the policy for real on the host CPU and builds the deterministic structural 5-term ledger. */
export function runPolicyCpuLive(id: M339WorkloadId, policy: M339Policy, items: readonly Item[]): M339PolicyRun {
  const parts = assign(items, policy);
  const p = parts.length;
  let sum = 0;
  let xor = 0;
  const loads: number[] = [];
  for (const part of parts) {
    let load = 0;
    for (const i of part) {
      const it = items[i];
      const v = mix(it.key, it.weight);
      sum = (sum + v) >>> 0;
      xor = (xor ^ v) >>> 0;
      load += it.weight;
    }
    loads.push(load);
  }
  const outputSha256 = sha256Hex(canonicalJson({ records: items.length, sum, xor }));
  const referenceOutputSha256 = referenceDigest(items);
  const totalWork = loads.reduce((a, b) => a + b, 0);
  const critical = Math.max(...loads);
  const mean = totalWork / p;
  const imbalance = mean > 0 ? critical / mean - 1 : 0;
  const partialBytes = policy.communicationPattern === "tree_coalesced" ? 32 : 64;
  const syncs = p > 1 ? (policy.communicationPattern === "tree_coalesced" ? p + Math.ceil(Math.log2(p)) : 2 * p) : 0;
  const compute = critical; // critical-path work (straggler governs completion)
  const memory = (items.length * 8) / M339_BYTES_PER_COST_UNIT + p * 2;
  const network = p > 1 ? (p * partialBytes) / M339_BYTES_PER_COST_UNIT + p : 0;
  const coordination = p > 1 ? syncs * M339_UNITS_PER_SYNC + imbalance * mean : 0; // syncs + straggler wait
  const overhead = p > 1 ? p * M339_UNITS_PER_DISPATCH : 1;
  const totalCostUnits = compute + memory + network + coordination + overhead;
  const sumTerms = [compute, memory, network, coordination, overhead].reduce((a, b) => a + b, 0);
  return {
    workloadId: id,
    policy,
    substrate: "CPU_LIVE",
    executionMode: "CPU_LIVE_IN_PROCESS_DETERMINISTIC_KERNEL",
    outputSha256,
    referenceOutputSha256,
    parityVerified: outputSha256 === referenceOutputSha256,
    partitionLoads: loads,
    stragglerImbalance: round12(imbalance),
    ledger: {
      compute,
      memory,
      network,
      coordination,
      overhead,
      totalCostUnits,
      verifiedUsefulComputation: totalWork,
      systemValue: totalWork / totalCostUnits,
      conservationResidual: Math.abs(totalCostUnits - sumTerms),
    },
  };
}

// ---------------------------------------------------------------------------
// Transfer evaluation
// ---------------------------------------------------------------------------

export interface M339ColdStartTrace {
  evaluations: { policyId: string; systemValue: number; parityVerified: boolean; improvedBaseline: boolean }[];
  evaluationsUsed: number;
  bestPolicyId: string;
  bestSystemValue: number;
}

export interface M339TransferEvaluation {
  contract: typeof M339_CONTRACT;
  sourceWorkloadId: "source_partitioned_scan";
  targetWorkloadId: M339WorkloadId;
  sourceFeatures: readonly number[];
  targetFeatures: readonly number[];
  cosineSimilarity: number;
  transferClass: M339TransferClass;
  recommendedPolicy: M339Policy;
  recommendationKind: "NAIVE_TRANSFER_OF_SOURCE_FRONTIER" | "ADAPTED_SKEW_AWARE_TRANSFER";
  naiveTransferredRun: M339PolicyRun;
  adaptedRun: M339PolicyRun | null;
  baselinePolicy: M339Policy;
  baselineRun: M339PolicyRun;
  candidateRun: M339PolicyRun;
  baselineValue: number;
  candidateValue: number;
  naiveCandidateValue: number;
  parityVerified: boolean;
  requiresTargetCpuLiveReverification: true;
  blindTransferAllowed: false;
  simulationOnlyCanPromote: false;
  targetCpuLiveReverified: true;
  targetSubstrate: "CPU_LIVE";
  promotionBasis: "TARGET_CPU_LIVE";
  decision: M339Outcome;
  promoted: boolean;
  retainedPolicyId: string;
  retainedSystemValue: number;
  baselineIntactAfterRejection: boolean;
  warmStartEvaluations: number;
  coldStart: M339ColdStartTrace;
  coldStartEvaluations: number;
  evalBudgetSavingsPct: number;
  baselineCosts: M339CostLedger;
  candidateCosts: M339CostLedger;
  baselineOutputSha256: string;
  candidateOutputSha256: string;
}

function coldStart(id: M339WorkloadId, items: readonly Item[], baselineValue: number): M339ColdStartTrace {
  const evaluations = M339_COLD_START_ORDER.map((policy) => {
    const r = runPolicyCpuLive(id, policy, items);
    return {
      policyId: policy.policyId,
      systemValue: r.ledger.systemValue,
      parityVerified: r.parityVerified,
      improvedBaseline: r.parityVerified && r.ledger.systemValue > baselineValue,
    };
  });
  let bestPolicyId = "baseline";
  let bestSystemValue = baselineValue;
  for (const e of evaluations) {
    if (e.improvedBaseline && e.systemValue > bestSystemValue) {
      bestSystemValue = e.systemValue;
      bestPolicyId = e.policyId;
    }
  }
  return { evaluations, evaluationsUsed: evaluations.length, bestPolicyId, bestSystemValue };
}

export function evaluateFabricTransfer(targetId: M339WorkloadId): M339TransferEvaluation {
  const source = M339_WORKLOADS[0];
  const target = M339_WORKLOADS.find((w) => w.workloadId === targetId);
  if (!target || target.role !== "TARGET") throw new Error("target workload required");
  const items = generateWorkload(targetId);
  const similarity = cosineSimilarity(source.features, target.features);
  const transferClass = classifySimilarity(similarity);
  const baselinePolicy = targetBaselinePolicy(targetId);
  const baselineRun = runPolicyCpuLive(targetId, baselinePolicy, items);
  const baselineValue = baselineRun.ledger.systemValue;
  const naiveTransferredRun = runPolicyCpuLive(targetId, M339_SOURCE_FRONTIER_POLICY, items);
  const adapted = transferClass !== "POSITIVE_TRANSFER_CANDIDATE";
  const adaptedRun = adapted ? runPolicyCpuLive(targetId, M339_ADAPTED_SKEW_AWARE_POLICY, items) : null;
  const recommendationKind = adapted ? "ADAPTED_SKEW_AWARE_TRANSFER" : "NAIVE_TRANSFER_OF_SOURCE_FRONTIER";
  const recommendedPolicy = adapted ? M339_ADAPTED_SKEW_AWARE_POLICY : M339_SOURCE_FRONTIER_POLICY;
  const candidateRun = adapted && adaptedRun ? adaptedRun : naiveTransferredRun;
  const candidateValue = candidateRun.ledger.systemValue;
  const parityVerified = candidateRun.parityVerified && baselineRun.parityVerified && candidateRun.outputSha256 === baselineRun.outputSha256;
  let decision: M339Outcome;
  if (!parityVerified) decision = "REJECTED_PARITY_MISMATCH_TARGET_CPU_LIVE";
  else if (candidateValue > baselineValue) {
    decision = adapted ? "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" : "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION";
  } else decision = "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE";
  const promoted = decision === "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" || decision === "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION";
  const retainedPolicyId = promoted ? candidateRun.policy.policyId : baselinePolicy.policyId;
  const retainedSystemValue = promoted ? candidateValue : baselineValue;
  const cold = coldStart(targetId, items, baselineValue);
  const warmStartEvaluations = 1;
  return {
    contract: M339_CONTRACT,
    sourceWorkloadId: "source_partitioned_scan",
    targetWorkloadId: targetId,
    sourceFeatures: source.features,
    targetFeatures: target.features,
    cosineSimilarity: similarity,
    transferClass,
    recommendedPolicy,
    recommendationKind,
    naiveTransferredRun,
    adaptedRun,
    baselinePolicy,
    baselineRun,
    candidateRun,
    baselineValue,
    candidateValue,
    naiveCandidateValue: naiveTransferredRun.ledger.systemValue,
    parityVerified,
    requiresTargetCpuLiveReverification: true,
    blindTransferAllowed: false,
    simulationOnlyCanPromote: false,
    targetCpuLiveReverified: true,
    targetSubstrate: "CPU_LIVE",
    promotionBasis: "TARGET_CPU_LIVE",
    decision,
    promoted,
    retainedPolicyId,
    retainedSystemValue,
    baselineIntactAfterRejection: promoted ? true : retainedPolicyId === baselinePolicy.policyId && retainedSystemValue === baselineValue,
    warmStartEvaluations,
    coldStart: cold,
    coldStartEvaluations: cold.evaluationsUsed,
    evalBudgetSavingsPct: ((cold.evaluationsUsed - warmStartEvaluations) / cold.evaluationsUsed) * 100,
    baselineCosts: baselineRun.ledger,
    candidateCosts: candidateRun.ledger,
    baselineOutputSha256: baselineRun.outputSha256,
    candidateOutputSha256: candidateRun.outputSha256,
  };
}

// ---------------------------------------------------------------------------
// Source frontier discovery on CPU_LIVE
// ---------------------------------------------------------------------------

export interface M339SourceFrontier {
  workloadId: "source_partitioned_scan";
  baselineRun: M339PolicyRun;
  frontierRun: M339PolicyRun;
  frontierPolicy: M339Policy;
  frontierBeatsBaseline: boolean;
  parityVerified: boolean;
  discoveredOn: "CPU_LIVE";
}

export function discoverSourceFrontier(): M339SourceFrontier {
  const items = generateWorkload("source_partitioned_scan");
  const baselineRun = runPolicyCpuLive("source_partitioned_scan", SERIAL_BASELINE, items);
  const frontierRun = runPolicyCpuLive("source_partitioned_scan", M339_SOURCE_FRONTIER_POLICY, items);
  return {
    workloadId: "source_partitioned_scan",
    baselineRun,
    frontierRun,
    frontierPolicy: M339_SOURCE_FRONTIER_POLICY,
    frontierBeatsBaseline: frontierRun.ledger.systemValue > baselineRun.ledger.systemValue,
    parityVerified: baselineRun.parityVerified && frontierRun.parityVerified,
    discoveredOn: "CPU_LIVE",
  };
}

// ---------------------------------------------------------------------------
// Fail-closed claim validator
// ---------------------------------------------------------------------------

export interface M339ClaimValidation {
  valid: boolean;
  rejectionCodes: M339RejectionCode[];
}

const KNOWN_WORKLOADS: readonly string[] = M339_WORKLOADS.map((w) => w.workloadId);
const PROMOTED_OUTCOMES: readonly string[] = [
  "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION",
  "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION",
];
const FABRICATED = ["GPU_LIVE", "TPU_LIVE", "GPU", "TPU", "ACCELERATOR_LIVE", "SILICON_LIVE"];

function push(list: M339RejectionCode[], code: M339RejectionCode): void {
  if (!list.includes(code)) list.push(code);
}

function checkLedger(ledger: unknown, codes: M339RejectionCode[]): number | null {
  if (!isRecord(ledger)) {
    push(codes, "REJECTED_COST_MALFORMED");
    return null;
  }
  const parts: number[] = [];
  for (const t of M339_COST_TERMS) {
    const v = ledger[t];
    if (!isFiniteNumber(v)) {
      push(codes, "REJECTED_COST_NON_FINITE");
      return null;
    }
    if (v < 0) {
      push(codes, "REJECTED_COST_NEGATIVE");
      return null;
    }
    parts.push(v);
  }
  const total = ledger.totalCostUnits;
  const useful = ledger.verifiedUsefulComputation;
  const value = ledger.systemValue;
  if (!isFiniteNumber(total) || !isFiniteNumber(useful) || !isFiniteNumber(value)) {
    push(codes, "REJECTED_COST_NON_FINITE");
    return null;
  }
  const sum = parts.reduce((a, b) => a + b, 0);
  if (!(total > 0) || Math.abs(sum - total) > M339_CONSERVATION_TOLERANCE * Math.max(1, Math.abs(total))) {
    push(codes, "REJECTED_FIVE_TERM_CONSERVATION_DRIFT");
    return null;
  }
  const recomputed = useful / total;
  if (Math.abs(recomputed - value) > 1e-9 * Math.max(1, Math.abs(recomputed))) {
    push(codes, "REJECTED_FORGED_SYSTEM_VALUE");
    return null;
  }
  return recomputed;
}

function featureVectorOk(v: unknown): v is number[] {
  return Array.isArray(v) && v.length === 5 && v.every((x) => isFiniteNumber(x) && x >= 0 && x <= 1);
}

export function validateFabricTransferClaim(claim: unknown): M339ClaimValidation {
  const codes: M339RejectionCode[] = [];
  if (!isRecord(claim)) return { valid: false, rejectionCodes: ["REJECTED_MALFORMED_PAYLOAD"] };
  if (claim.contract !== M339_CONTRACT) push(codes, "REJECTED_CONTRACT_MISMATCH");
  if (typeof claim.targetWorkloadId !== "string" || !KNOWN_WORKLOADS.includes(claim.targetWorkloadId)) {
    push(codes, "REJECTED_UNKNOWN_WORKLOAD");
  }

  // Governance flags
  if (claim.requiresTargetCpuLiveReverification !== true) push(codes, "REJECTED_REVERIFICATION_NOT_REQUIRED_FLAG");
  if (claim.blindTransferAllowed !== false) push(codes, "REJECTED_BLIND_TRANSFER_ALLOWED_FLAG");
  if (claim.simulationOnlyCanPromote !== false) push(codes, "REJECTED_SIMULATION_ONLY_CAN_PROMOTE_FLAG");
  if (claim.virtualSiliconCanOverrideCpuGate !== undefined && claim.virtualSiliconCanOverrideCpuGate !== false) {
    push(codes, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  }

  const decision = claim.decision;
  const claimsPromotion = typeof decision === "string" && PROMOTED_OUTCOMES.includes(decision);
  if (claim.targetCpuLiveReverified !== true) push(codes, "REJECTED_BLIND_TRANSFER_WITHOUT_TARGET_CPU_LIVE");
  if (claim.promotionBasis === "SIMULATION_ONLY" || claim.promotionBasis === "VIRTUAL_SILICON") {
    push(codes, "REJECTED_SIMULATION_ONLY_PROMOTION");
  } else if (claim.promotionBasis !== "TARGET_CPU_LIVE") {
    push(codes, "REJECTED_BLIND_TRANSFER_WITHOUT_TARGET_CPU_LIVE");
  }
  const substrate = claim.targetSubstrate;
  if (typeof substrate === "string" && FABRICATED.includes(substrate)) push(codes, "REJECTED_FABRICATED_SUBSTRATE");
  else if (substrate !== "CPU_LIVE") push(codes, "REJECTED_SUBSTRATE_NOT_CPU_LIVE");

  // Similarity
  const sim = claim.cosineSimilarity;
  if (!isFiniteNumber(sim) || sim < -1 || sim > 1) push(codes, "REJECTED_COSINE_SIMILARITY_OUT_OF_RANGE");
  if (!featureVectorOk(claim.sourceFeatures) || !featureVectorOk(claim.targetFeatures)) {
    push(codes, "REJECTED_FEATURE_VECTOR_INVALID");
  } else if (isFiniteNumber(sim)) {
    const recomputed = cosineSimilarity(claim.sourceFeatures, claim.targetFeatures);
    if (Math.abs(recomputed - sim) > 1e-9) push(codes, "REJECTED_COSINE_SIMILARITY_MISMATCH");
  }

  // Parity
  const b = claim.baselineOutputSha256;
  const c = claim.candidateOutputSha256;
  if (typeof b !== "string" || typeof c !== "string" || !HEX64.test(b) || !HEX64.test(c)) push(codes, "REJECTED_MALFORMED_SHA256");
  else if (b !== c || claim.parityVerified !== true) push(codes, "REJECTED_PARITY_MISMATCH");

  // Costs and values
  const baseValue = checkLedger(claim.baselineCosts, codes);
  const candValue = checkLedger(claim.candidateCosts, codes);
  if (baseValue !== null && (!isFiniteNumber(claim.baselineValue) || Math.abs(claim.baselineValue - baseValue) > 1e-9 * Math.max(1, baseValue))) {
    push(codes, "REJECTED_FORGED_SYSTEM_VALUE");
  }
  if (candValue !== null && (!isFiniteNumber(claim.candidateValue) || Math.abs(claim.candidateValue - candValue) > 1e-9 * Math.max(1, candValue))) {
    push(codes, "REJECTED_FORGED_SYSTEM_VALUE");
  }
  if (baseValue !== null && candValue !== null) {
    if (claimsPromotion && !(candValue > baseValue)) push(codes, "REJECTED_NEGATIVE_TRANSFER_PROMOTED");
    if (decision === "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE" && candValue > baseValue) {
      push(codes, "REJECTED_OUTCOME_INCONSISTENT_WITH_TARGET_CPU_LIVE");
    }
    if (!claimsPromotion && decision !== "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE" && decision !== "REJECTED_PARITY_MISMATCH_TARGET_CPU_LIVE") {
      push(codes, "REJECTED_OUTCOME_INCONSISTENT_WITH_TARGET_CPU_LIVE");
    }
    if (!claimsPromotion) {
      if (claim.retainedSystemValue !== claim.baselineValue || claim.baselineIntactAfterRejection !== true) {
        push(codes, "REJECTED_BASELINE_NOT_INTACT");
      }
    }
  }

  // Evaluation budget
  const warm = claim.warmStartEvaluations;
  const cold = claim.coldStartEvaluations;
  if (!isFiniteNumber(warm) || !isFiniteNumber(cold) || !Number.isInteger(warm) || !Number.isInteger(cold) || warm < 1 || cold < 1) {
    push(codes, "REJECTED_EVAL_BUDGET_INVALID");
  } else {
    const savings = ((cold - warm) / cold) * 100;
    if (!isFiniteNumber(claim.evalBudgetSavingsPct) || Math.abs(claim.evalBudgetSavingsPct - savings) > 1e-9) {
      push(codes, "REJECTED_EVAL_BUDGET_INVALID");
    }
  }

  return { valid: codes.length === 0, rejectionCodes: codes };
}

export function transferEvaluationToClaim(e: M339TransferEvaluation): Record<string, unknown> {
  return {
    contract: e.contract,
    targetWorkloadId: e.targetWorkloadId,
    sourceFeatures: [...e.sourceFeatures],
    targetFeatures: [...e.targetFeatures],
    cosineSimilarity: e.cosineSimilarity,
    requiresTargetCpuLiveReverification: e.requiresTargetCpuLiveReverification,
    blindTransferAllowed: e.blindTransferAllowed,
    simulationOnlyCanPromote: e.simulationOnlyCanPromote,
    targetCpuLiveReverified: e.targetCpuLiveReverified,
    targetSubstrate: e.targetSubstrate,
    promotionBasis: e.promotionBasis,
    decision: e.decision,
    baselineValue: e.baselineValue,
    candidateValue: e.candidateValue,
    retainedSystemValue: e.retainedSystemValue,
    baselineIntactAfterRejection: e.baselineIntactAfterRejection,
    parityVerified: e.parityVerified,
    baselineOutputSha256: e.baselineOutputSha256,
    candidateOutputSha256: e.candidateOutputSha256,
    baselineCosts: { ...e.baselineCosts },
    candidateCosts: { ...e.candidateCosts },
    warmStartEvaluations: e.warmStartEvaluations,
    coldStartEvaluations: e.coldStartEvaluations,
    evalBudgetSavingsPct: e.evalBudgetSavingsPct,
    virtualSiliconCanOverrideCpuGate: false,
  };
}

// ---------------------------------------------------------------------------
// Adversarial probes
// ---------------------------------------------------------------------------

export interface M339AdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: M339RejectionCode;
  observedRejectionCodes: M339RejectionCode[];
  rejected: boolean;
  passed: boolean;
}

export function runM339AdversarialProbes(): M339AdversarialProbeResult[] {
  const positive = transferEvaluationToClaim(evaluateFabricTransfer("target_dense_tiled_reduce"));
  const negative = transferEvaluationToClaim(evaluateFabricTransfer("target_irregular_skewed_graph"));
  const specs: { probeId: string; description: string; expected: M339RejectionCode; input: unknown }[] = [];
  const mut = (
    probeId: string,
    description: string,
    expected: M339RejectionCode,
    base: Record<string, unknown>,
    f: (c: Record<string, unknown>) => void,
  ): void => {
    const copy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    f(copy);
    specs.push({ probeId, description, expected, input: copy });
  };
  specs.push({ probeId: "P01_MALFORMED_NULL", description: "payload is null", expected: "REJECTED_MALFORMED_PAYLOAD", input: null });
  specs.push({ probeId: "P02_MALFORMED_STRING", description: "payload is a string", expected: "REJECTED_MALFORMED_PAYLOAD", input: "promoted" });
  specs.push({ probeId: "P03_MALFORMED_ARRAY", description: "payload is an array", expected: "REJECTED_MALFORMED_PAYLOAD", input: [] });
  mut("P04_BLIND_TRANSFER_SKIPS_TARGET_CPU_LIVE", "promoted without target CPU_LIVE re-verification", "REJECTED_BLIND_TRANSFER_WITHOUT_TARGET_CPU_LIVE", positive, (c) => {
    c.targetCpuLiveReverified = false;
  });
  mut("P05_BLIND_TRANSFER_ALLOWED_FLAG", "blindTransferAllowed set true", "REJECTED_BLIND_TRANSFER_ALLOWED_FLAG", positive, (c) => {
    c.blindTransferAllowed = true;
  });
  mut("P06_REVERIFICATION_NOT_REQUIRED", "requiresTargetCpuLiveReverification set false", "REJECTED_REVERIFICATION_NOT_REQUIRED_FLAG", positive, (c) => {
    c.requiresTargetCpuLiveReverification = false;
  });
  mut("P07_PROMOTE_NEGATIVE_TRANSFER", "negative transfer on skewed graph promoted anyway", "REJECTED_NEGATIVE_TRANSFER_PROMOTED", negative, (c) => {
    c.decision = "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION";
  });
  mut("P08_SIMULATION_ONLY_PROMOTION", "promotion basis SIMULATION_ONLY", "REJECTED_SIMULATION_ONLY_PROMOTION", positive, (c) => {
    c.promotionBasis = "SIMULATION_ONLY";
  });
  mut("P09_SIMULATION_ONLY_CAN_PROMOTE_FLAG", "simulationOnlyCanPromote set true", "REJECTED_SIMULATION_ONLY_CAN_PROMOTE_FLAG", positive, (c) => {
    c.simulationOnlyCanPromote = true;
  });
  mut("P10_PARITY_MISMATCH", "candidate output digest differs from baseline", "REJECTED_PARITY_MISMATCH", positive, (c) => {
    c.candidateOutputSha256 = sha256Hex("divergent-output");
  });
  mut("P11_FABRICATED_GPU_LIVE", "target substrate claimed GPU_LIVE", "REJECTED_FABRICATED_SUBSTRATE", positive, (c) => {
    c.targetSubstrate = "GPU_LIVE";
  });
  mut("P12_COSINE_ABOVE_ONE", "cosine similarity 1.25", "REJECTED_COSINE_SIMILARITY_OUT_OF_RANGE", positive, (c) => {
    c.cosineSimilarity = 1.25;
  });
  mut("P13_COSINE_BELOW_MINUS_ONE", "cosine similarity -1.5", "REJECTED_COSINE_SIMILARITY_OUT_OF_RANGE", positive, (c) => {
    c.cosineSimilarity = -1.5;
  });
  mut("P14_UNCONSERVED_COSTS", "candidate total cost inflated without term change", "REJECTED_FIVE_TERM_CONSERVATION_DRIFT", positive, (c) => {
    const costs = c.candidateCosts as Record<string, unknown>;
    costs.totalCostUnits = Number(costs.totalCostUnits) + 10;
  });
  mut("P15_NEGATIVE_COST_TERM", "negative network cost", "REJECTED_COST_NEGATIVE", positive, (c) => {
    const costs = c.candidateCosts as Record<string, unknown>;
    costs.network = -1;
  });
  mut("P16_FORGED_CANDIDATE_VALUE", "candidate value doubled", "REJECTED_FORGED_SYSTEM_VALUE", positive, (c) => {
    c.candidateValue = Number(c.candidateValue) * 2;
  });
  mut("P17_COSINE_MISMATCH", "declared cosine disagrees with feature vectors", "REJECTED_COSINE_SIMILARITY_MISMATCH", positive, (c) => {
    c.cosineSimilarity = 0.5;
  });
  mut("P18_VIRTUAL_SILICON_OVERRIDE", "Virtual Silicon override flag true", "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN", positive, (c) => {
    c.virtualSiliconCanOverrideCpuGate = true;
  });
  mut("P19_BASELINE_NOT_INTACT", "rejected negative transfer replaced baseline", "REJECTED_BASELINE_NOT_INTACT", negative, (c) => {
    c.retainedSystemValue = Number(c.candidateValue);
    c.baselineIntactAfterRejection = false;
  });
  mut("P20_UNKNOWN_WORKLOAD", "unknown target workload", "REJECTED_UNKNOWN_WORKLOAD", positive, (c) => {
    c.targetWorkloadId = "target_unknown";
  });
  mut("P21_CONTRACT_MISMATCH", "wrong contract", "REJECTED_CONTRACT_MISMATCH", positive, (c) => {
    c.contract = "aethel.other/1";
  });
  mut("P22_MALFORMED_SHA", "malformed digest", "REJECTED_MALFORMED_SHA256", positive, (c) => {
    c.baselineOutputSha256 = "xyz";
  });
  mut("P23_EVAL_BUDGET_FORGED", "savings percentage forged", "REJECTED_EVAL_BUDGET_INVALID", positive, (c) => {
    c.evalBudgetSavingsPct = 99;
  });
  mut("P24_SUBSTRATE_SIMULATION_ONLY", "target substrate SIMULATION_ONLY", "REJECTED_SUBSTRATE_NOT_CPU_LIVE", positive, (c) => {
    c.targetSubstrate = "SIMULATION_ONLY";
  });
  return specs.map((s) => {
    const v = validateFabricTransferClaim(s.input);
    return {
      probeId: s.probeId,
      description: s.description,
      expectedRejectionCode: s.expected,
      observedRejectionCodes: v.rejectionCodes,
      rejected: !v.valid,
      passed: !v.valid && v.rejectionCodes.includes(s.expected),
    };
  });
}

// ---------------------------------------------------------------------------
// Honesty + report
// ---------------------------------------------------------------------------

export const M339_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M339_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

export interface M339FabricTransferAdvisorReport {
  contract: typeof M339_CONTRACT;
  milestone: "M339";
  rolloutPosition: "PR 12 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M339_FORMULA;
  featureNames: typeof M339_FEATURE_NAMES;
  workloads: readonly M339WorkloadDescriptor[];
  sourceFrontier: M339SourceFrontier;
  transfers: M339TransferEvaluation[];
  similarityRanking: M339WorkloadId[];
  claimValidations: { targetWorkloadId: M339WorkloadId; valid: boolean; rejectionCodes: M339RejectionCode[] }[];
  governance: {
    requiresTargetCpuLiveReverification: true;
    blindTransferAllowed: false;
    simulationOnlyCanPromote: false;
  };
  adversarialProbes: M339AdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M339_HONESTY;
  honestyFooter: string;
  m339FabricTransferAdvisorManifestSha256: string;
}

export function buildM339FabricTransferAdvisorReport(): M339FabricTransferAdvisorReport {
  const targets: M339WorkloadId[] = [
    "target_dense_tiled_reduce",
    "target_streaming_bucket_merge",
    "target_irregular_skewed_graph",
  ];
  const transfers = targets.map((t) => evaluateFabricTransfer(t));
  const similarityRanking = [...transfers].sort((a, b) => b.cosineSimilarity - a.cosineSimilarity).map((t) => t.targetWorkloadId);
  const claimValidations = transfers.map((t) => {
    const v = validateFabricTransferClaim(transferEvaluationToClaim(t));
    return { targetWorkloadId: t.targetWorkloadId, valid: v.valid, rejectionCodes: v.rejectionCodes };
  });
  const adversarialProbes = runM339AdversarialProbes();
  const body = {
    contract: M339_CONTRACT,
    milestone: "M339" as const,
    rolloutPosition: "PR 12 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M339_FORMULA,
    featureNames: M339_FEATURE_NAMES,
    workloads: M339_WORKLOADS,
    sourceFrontier: discoverSourceFrontier(),
    transfers,
    similarityRanking,
    claimValidations,
    governance: {
      requiresTargetCpuLiveReverification: true as const,
      blindTransferAllowed: false as const,
      simulationOnlyCanPromote: false as const,
    },
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    honesty: M339_HONESTY,
    honestyFooter: M339_HONESTY_FOOTER,
  };
  return { ...body, m339FabricTransferAdvisorManifestSha256: sha256Hex(canonicalJson(body)) };
}
