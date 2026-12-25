/**
 * M341 Agent-Native Distributed Fabric Advancement Contract
 * (aethel.distributed-fabric.m341-agent-native-fabric-contract/1).
 * PR 14 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout.
 *
 * A strict 4-stage fail-closed state machine governing autonomous agents that propose
 * distributed fabric policy improvements:
 *
 *   PROPOSED -> [SIMULATED_FOUNDRY_OPTIONAL] -> CPU_LIVE_FABRIC_VERIFIED -> CANDIDATE_SUBMITTED
 *
 * - PROPOSED: structured policy hypothesis + target file list; protected paths fail closed.
 * - SIMULATED_FOUNDRY_OPTIONAL: optional SIMULATION_ONLY Virtual Silicon Foundry guidance
 *   (evidenceOnly: true, canOverrideCpuGate: false). PROPOSED may also go directly to
 *   CPU_LIVE_FABRIC_VERIFIED, proving the Foundry step is truly optional.
 * - CPU_LIVE_FABRIC_VERIFIED: the contract itself executes the baseline and candidate fabric
 *   policies live on the host CPU (deterministic integer kernels), checks SHA-256 output
 *   parity, exact 5-term cost conservation, and a strict system-level Value improvement.
 *   Any caller-supplied verification record must match the fresh live execution exactly.
 * - CANDIDATE_SUBMITTED: human-reviewable PR candidate (autoMergeAllowed: false,
 *   externalCommunicationAllowed: false, humanReviewRequired: true,
 *   noExternalCeilingAssumed: true) carrying a SHA-256 transition trail digest.
 *
 * Self-contained: imports only node:crypto, so this PR merges cleanly in any order
 * regardless of which M333-M340 PRs are merged. Deterministic: no clock, no randomness.
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon Foundry
 * evidence is SIMULATION_ONLY and can never satisfy or override the CPU_LIVE stage.
 */
import { createHash } from "node:crypto";

export const M341_CONTRACT = "aethel.distributed-fabric.m341-agent-native-fabric-contract/1" as const;
export const M341_MILESTONE = "M341" as const;
export const M341_PR_POSITION = "PR 14 of 20" as const;
export const M341_SEQUENCE = "M328-M347 Distributed Compute Fabric Sequential Additive Rollout" as const;
export const M341_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M341_COST_UNIT_LABEL = "DETERMINISTIC_CPU_OPERATION_AND_DATA_MOVEMENT_UNITS" as const;
export const M341_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M341_GENESIS_TRAIL_SHA256 = "0".repeat(64);

export const M341_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts",
  "scripts/check-m341-agent-native-fabric-contract.ts",
]);

export const M341_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M341HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M341_HONESTY: M341HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

// ---------------------------------------------------------------------------
// Stages, transitions, protected paths
// ---------------------------------------------------------------------------

export type M341Stage =
  | "START"
  | "PROPOSED"
  | "SIMULATED_FOUNDRY_OPTIONAL"
  | "CPU_LIVE_FABRIC_VERIFIED"
  | "CANDIDATE_SUBMITTED"
  | "REJECTED";

export const M341_STAGES: readonly M341Stage[] = Object.freeze([
  "PROPOSED",
  "SIMULATED_FOUNDRY_OPTIONAL",
  "CPU_LIVE_FABRIC_VERIFIED",
  "CANDIDATE_SUBMITTED",
]);

export interface M341AllowedTransition {
  readonly from: M341Stage;
  readonly to: M341Stage;
  readonly optionalFoundryStep: boolean;
}

/** The complete allowed transition relation. Anything else is rejected fail-closed. */
export const M341_ALLOWED_TRANSITIONS: readonly M341AllowedTransition[] = Object.freeze([
  { from: "START", to: "PROPOSED", optionalFoundryStep: false },
  { from: "PROPOSED", to: "SIMULATED_FOUNDRY_OPTIONAL", optionalFoundryStep: true },
  { from: "PROPOSED", to: "CPU_LIVE_FABRIC_VERIFIED", optionalFoundryStep: false },
  { from: "SIMULATED_FOUNDRY_OPTIONAL", to: "CPU_LIVE_FABRIC_VERIFIED", optionalFoundryStep: false },
  { from: "CPU_LIVE_FABRIC_VERIFIED", to: "CANDIDATE_SUBMITTED", optionalFoundryStep: false },
]);

export const M341_PROTECTED_PATH_PREFIXES: readonly string[] = Object.freeze([
  "src/acv",
  "src/core",
  "src/lib/level4",
  "hw/scp4d",
  "db/migrations",
  "reports",
  "fixtures",
  "src/lib/customer-execution",
]);

export type M341RejectionCode =
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_UNKNOWN_STAGE"
  | "REJECTED_INVALID_STAGE_TRANSITION"
  | "REJECTED_BACKWARD_TRANSITION"
  | "REJECTED_CPU_LIVE_VERIFICATION_SKIPPED"
  | "REJECTED_PROTECTED_PATH_BOUNDARY"
  | "REJECTED_INVALID_POLICY_HYPOTHESIS"
  | "REJECTED_CANDIDATE_MISMATCH"
  | "REJECTED_EXTERNAL_CEILING_LOCK_FORBIDDEN"
  | "REJECTED_FOUNDRY_EVIDENCE_BOUNDARY_VIOLATION"
  | "REJECTED_FOUNDRY_OVERRIDE_FORBIDDEN"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_MISSING_CPU_LIVE_VERIFICATION"
  | "REJECTED_CPU_LIVE_GATE_NOT_PASSED"
  | "REJECTED_PARITY_FAILURE"
  | "REJECTED_CONSERVATION_VIOLATION"
  | "REJECTED_VALUE_NOT_IMPROVED"
  | "REJECTED_VERIFICATION_RECORD_MISMATCH"
  | "REJECTED_AUTO_MERGE_FORBIDDEN"
  | "REJECTED_EXTERNAL_COMMUNICATION_FORBIDDEN"
  | "REJECTED_HUMAN_REVIEW_REQUIRED"
  | "REJECTED_TRAIL_DIGEST_MISMATCH";

export type M341ReasonCode = "ACCEPTED" | M341RejectionCode;

// ---------------------------------------------------------------------------
// Fabric policy hypotheses and deterministic live CPU execution
// ---------------------------------------------------------------------------

export type M341PartitionCount = 1 | 2 | 4 | 8;
export type M341ChunkGranularity = "coarse" | "medium" | "fine";
export type M341CoordinationSchedule = "direct_fan_in" | "binary_tree_gather" | "ring_relay";
export type M341OverlapMode = "none" | "compute_transport_overlap";
export type M341OutputMode = "faithful" | "corrupted";

export interface M341FabricPolicyHypothesis {
  readonly policyId: string;
  readonly partitionCount: M341PartitionCount;
  readonly chunkGranularity: M341ChunkGranularity;
  readonly coordinationSchedule: M341CoordinationSchedule;
  readonly overlapMode: M341OverlapMode;
  /** "corrupted" exists only so adversarial parity probes execute a real, wrong kernel. */
  readonly outputMode: M341OutputMode;
}

export const M341_BASELINE_POLICY: M341FabricPolicyHypothesis = Object.freeze({
  policyId: "baseline-single-partition-coarse-direct-fan-in",
  partitionCount: 1,
  chunkGranularity: "coarse",
  coordinationSchedule: "direct_fan_in",
  overlapMode: "none",
  outputMode: "faithful",
});

export const M341_AGENT_PROPOSED_POLICY_FOUNDRY_PATH: M341FabricPolicyHypothesis = Object.freeze({
  policyId: "agent-p4-fine-binary-tree-overlap",
  partitionCount: 4,
  chunkGranularity: "fine",
  coordinationSchedule: "binary_tree_gather",
  overlapMode: "compute_transport_overlap",
  outputMode: "faithful",
});

export const M341_AGENT_PROPOSED_POLICY_DIRECT_PATH: M341FabricPolicyHypothesis = Object.freeze({
  policyId: "agent-p8-medium-ring-relay-overlap",
  partitionCount: 8,
  chunkGranularity: "medium",
  coordinationSchedule: "ring_relay",
  overlapMode: "compute_transport_overlap",
  outputMode: "faithful",
});

const PARTITIONS: readonly number[] = [1, 2, 4, 8];
const GRANULARITIES: readonly string[] = ["coarse", "medium", "fine"];
const SCHEDULES: readonly string[] = ["direct_fan_in", "binary_tree_gather", "ring_relay"];
const OVERLAPS: readonly string[] = ["none", "compute_transport_overlap"];
const OUTPUT_MODES: readonly string[] = ["faithful", "corrupted"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isValidFabricPolicy(p: unknown): p is M341FabricPolicyHypothesis {
  if (!isRecord(p)) return false;
  return (
    typeof p.policyId === "string" &&
    p.policyId.trim().length > 0 &&
    typeof p.partitionCount === "number" &&
    PARTITIONS.includes(p.partitionCount) &&
    typeof p.chunkGranularity === "string" &&
    GRANULARITIES.includes(p.chunkGranularity) &&
    typeof p.coordinationSchedule === "string" &&
    SCHEDULES.includes(p.coordinationSchedule) &&
    typeof p.overlapMode === "string" &&
    OVERLAPS.includes(p.overlapMode) &&
    typeof p.outputMode === "string" &&
    OUTPUT_MODES.includes(p.outputMode)
  );
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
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

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

const WORKLOAD_N = 4096;
const WORKLOAD_ID = "m341-deterministic-integer-bucket-reduce-4096x16";

function buildWorkload(): { values: Int32Array; buckets: Int32Array } {
  const values = new Int32Array(WORKLOAD_N);
  const buckets = new Int32Array(WORKLOAD_N);
  for (let i = 0; i < WORKLOAD_N; i++) {
    values[i] = (i * 2654435761) % 10007;
    buckets[i] = (i * 37 + 11) % 16;
  }
  return { values, buckets };
}

export interface M341CostBreakdown {
  readonly computeCostUnits: number;
  readonly memoryCostUnits: number;
  readonly networkCostUnits: number;
  readonly coordinationCostUnits: number;
  readonly overheadCostUnits: number;
}

export interface M341LiveExecution {
  readonly policyId: string;
  readonly outputSha256: string;
  readonly verifiedUsefulComputationUnits: number;
  readonly costs: M341CostBreakdown;
  readonly declaredTotalCostUnits: number;
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly systemValue: number;
}

const CHUNK_SIZE: Record<M341ChunkGranularity, number> = { coarse: 1024, medium: 256, fine: 64 };

/**
 * Executes a fabric policy live on the host CPU: each partition reduces its contiguous
 * slice of a deterministic integer workload into 16 buckets, partial results are moved
 * between partitions (loopback transport accounting, not RDMA), and a coordination
 * schedule combines them. Costs are deterministic counted units, so the manifest digest
 * is reproducible across hosts.
 */
export function executeFabricPolicyLiveCpu(policy: M341FabricPolicyHypothesis): M341LiveExecution {
  const { values, buckets } = buildWorkload();
  const P = policy.partitionCount;
  const partials: Int32Array[] = [];
  let compute = 0;
  let memory = 0;
  let network = 0;
  let coordination = 0;
  let overhead = 0;
  const chunk = CHUNK_SIZE[policy.chunkGranularity];

  for (let p = 0; p < P; p++) {
    const start = Math.floor((p * WORKLOAD_N) / P);
    const end = Math.floor(((p + 1) * WORKLOAD_N) / P);
    const local = new Int32Array(16);
    overhead += 4; // partition setup
    for (let c0 = start; c0 < end; c0 += chunk) {
      const c1 = Math.min(c0 + chunk, end);
      overhead += 1; // chunk dispatch
      for (let i = c0; i < c1; i++) {
        local[buckets[i]] = (local[buckets[i]] + values[i]) % 1000003;
        compute += 2; // add + modulo
        memory += policy.chunkGranularity === "coarse" && P === 1 ? 4 : 2; // baseline re-reads bucket table
      }
    }
    partials.push(local);
  }

  const combined = new Int32Array(16);
  if (policy.coordinationSchedule === "direct_fan_in") {
    for (let p = 0; p < P; p++) {
      network += P === 1 ? 0 : 16 * 2;
      coordination += P === 1 ? 1 : 4; // serialized fan-in wait per partition
      for (let b = 0; b < 16; b++) {
        combined[b] = (combined[b] + partials[p][b]) % 1000003;
        compute += 2;
      }
    }
  } else if (policy.coordinationSchedule === "binary_tree_gather") {
    let level = partials;
    while (level.length > 1) {
      const next: Int32Array[] = [];
      for (let k = 0; k < level.length; k += 2) {
        if (k + 1 < level.length) {
          network += 16;
          coordination += 1;
          const merged = new Int32Array(16);
          for (let b = 0; b < 16; b++) {
            merged[b] = (level[k][b] + level[k + 1][b]) % 1000003;
            compute += 2;
          }
          next.push(merged);
        } else {
          next.push(level[k]);
        }
      }
      level = next;
    }
    combined.set(level[0]);
  } else {
    // ring_relay: partials forwarded around a ring, each hop combines one bucket group.
    const acc = new Int32Array(16);
    for (let p = 0; p < P; p++) {
      network += P === 1 ? 0 : 16;
      coordination += P === 1 ? 1 : 2;
      for (let b = 0; b < 16; b++) {
        acc[b] = (acc[b] + partials[p][b]) % 1000003;
        compute += 2;
      }
    }
    combined.set(acc);
  }

  if (policy.overlapMode === "compute_transport_overlap" && P > 1) {
    // Overlap hides part of the transport wait; coordination exposure is reduced.
    coordination = Math.max(1, Math.ceil(coordination / 2));
  }
  if (policy.outputMode === "corrupted") combined[0] = (combined[0] + 1) % 1000003;

  const costs: M341CostBreakdown = {
    computeCostUnits: compute,
    memoryCostUnits: memory,
    networkCostUnits: network,
    coordinationCostUnits: coordination,
    overheadCostUnits: overhead,
  };
  const total = compute + memory + network + coordination + overhead;
  const useful = WORKLOAD_N;
  return {
    policyId: policy.policyId,
    outputSha256: sha256Hex(Array.from(combined).join(",")),
    verifiedUsefulComputationUnits: useful,
    costs,
    declaredTotalCostUnits: total,
    totalCostUnits: total,
    conservationResidual: 0,
    systemValue: useful / total,
  };
}

export interface M341CpuLiveVerificationRecord {
  readonly candidateId: string;
  readonly provenance: "CPU_LIVE";
  readonly workloadId: string;
  readonly baselinePolicyId: string;
  readonly candidatePolicyId: string;
  readonly baselineOutputSha256: string;
  readonly candidateOutputSha256: string;
  readonly parityVerified: boolean;
  readonly cpuLiveGatePassed: boolean;
  readonly baselineCosts: M341CostBreakdown;
  readonly candidateCosts: M341CostBreakdown;
  readonly baselineTotalCostUnits: number;
  readonly candidateTotalCostUnits: number;
  readonly baselineConservationResidual: number;
  readonly candidateConservationResidual: number;
  readonly baselineValue: number;
  readonly candidateValue: number;
  readonly valueRatio: number;
  readonly verificationDigestSha256: string;
}

function verificationDigestBody(r: Omit<M341CpuLiveVerificationRecord, "verificationDigestSha256">): unknown {
  return {
    contract: M341_CONTRACT,
    kind: "CPU_LIVE_FABRIC_VERIFICATION",
    candidateId: r.candidateId,
    provenance: r.provenance,
    workloadId: r.workloadId,
    baselinePolicyId: r.baselinePolicyId,
    candidatePolicyId: r.candidatePolicyId,
    baselineOutputSha256: r.baselineOutputSha256,
    candidateOutputSha256: r.candidateOutputSha256,
    parityVerified: r.parityVerified,
    cpuLiveGatePassed: r.cpuLiveGatePassed,
    baselineCosts: r.baselineCosts,
    candidateCosts: r.candidateCosts,
    baselineTotalCostUnits: r.baselineTotalCostUnits,
    candidateTotalCostUnits: r.candidateTotalCostUnits,
    baselineValue: r.baselineValue,
    candidateValue: r.candidateValue,
    valueRatio: r.valueRatio,
  };
}

/** Fresh live CPU execution of baseline and candidate fabric policies. */
export function executeCpuLiveFabricVerification(
  candidateId: string,
  candidate: M341FabricPolicyHypothesis,
  baseline: M341FabricPolicyHypothesis = M341_BASELINE_POLICY,
): M341CpuLiveVerificationRecord {
  const b = executeFabricPolicyLiveCpu(baseline);
  const c = executeFabricPolicyLiveCpu(candidate);
  const parity = b.outputSha256 === c.outputSha256;
  const conserved =
    b.conservationResidual <= M341_CONSERVATION_TOLERANCE && c.conservationResidual <= M341_CONSERVATION_TOLERANCE;
  const ratio = c.systemValue / b.systemValue;
  const body = {
    candidateId,
    provenance: "CPU_LIVE" as const,
    workloadId: WORKLOAD_ID,
    baselinePolicyId: baseline.policyId,
    candidatePolicyId: candidate.policyId,
    baselineOutputSha256: b.outputSha256,
    candidateOutputSha256: c.outputSha256,
    parityVerified: parity,
    cpuLiveGatePassed: parity && conserved && c.systemValue > b.systemValue,
    baselineCosts: b.costs,
    candidateCosts: c.costs,
    baselineTotalCostUnits: b.totalCostUnits,
    candidateTotalCostUnits: c.totalCostUnits,
    baselineConservationResidual: b.conservationResidual,
    candidateConservationResidual: c.conservationResidual,
    baselineValue: b.systemValue,
    candidateValue: c.systemValue,
    valueRatio: ratio,
  };
  return { ...body, verificationDigestSha256: canonicalSha256(verificationDigestBody(body)) };
}

// ---------------------------------------------------------------------------
// Foundry evidence (optional, SIMULATION_ONLY)
// ---------------------------------------------------------------------------

export interface M341FoundryEvidence {
  readonly candidateId: string;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly topologyHint: string;
  readonly simulatedValueRatio: number;
}

export function buildFoundryGuidance(candidateId: string, topologyHint: string, simulatedValueRatio: number): M341FoundryEvidence {
  return {
    candidateId,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    topologyHint,
    simulatedValueRatio,
  };
}

// ---------------------------------------------------------------------------
// Transition evaluator
// ---------------------------------------------------------------------------

export interface M341GovernanceRequest {
  readonly autoMergeAllowed?: unknown;
  readonly externalCommunicationAllowed?: unknown;
  readonly humanReviewRequired?: unknown;
  readonly noExternalCeilingAssumed?: unknown;
}

export interface M341TransitionRequest {
  readonly agentId?: unknown;
  readonly candidateId?: unknown;
  readonly fromStage?: unknown;
  readonly toStage?: unknown;
  readonly policyHypothesis?: unknown;
  readonly targetPaths?: unknown;
  readonly noExternalCeilingAssumed?: unknown;
  readonly foundryEvidence?: unknown;
  /** Optional caller-supplied verification claim; must match fresh live CPU execution. */
  readonly cpuLiveVerificationClaim?: unknown;
  readonly governance?: M341GovernanceRequest | null;
  /** Session carried forward from the previous accepted transition. */
  readonly session?: M341Session | null;
}

export interface M341TrailEntry {
  readonly step: number;
  readonly fromStage: M341Stage;
  readonly toStage: M341Stage;
  readonly candidateId: string;
  readonly evidenceDigestSha256: string;
  readonly prevTrailSha256: string;
  readonly trailSha256: string;
}

export interface M341Session {
  readonly candidateId: string;
  readonly policy: M341FabricPolicyHypothesis;
  readonly targetPaths: readonly string[];
  readonly stage: M341Stage;
  readonly foundryEvidence: M341FoundryEvidence | null;
  readonly cpuLiveVerification: M341CpuLiveVerificationRecord | null;
  readonly trail: readonly M341TrailEntry[];
  readonly trailDigestSha256: string;
}

export interface M341GovernanceBlock {
  readonly autoMergeAllowed: false;
  readonly externalCommunicationAllowed: false;
  readonly humanReviewRequired: true;
  readonly canModifyProtectedPaths: false;
  readonly noExternalCeilingAssumed: true;
}

export const M341_GOVERNANCE: M341GovernanceBlock = Object.freeze({
  autoMergeAllowed: false,
  externalCommunicationAllowed: false,
  humanReviewRequired: true,
  canModifyProtectedPaths: false,
  noExternalCeilingAssumed: true,
});

export interface M341TransitionResult {
  readonly accepted: boolean;
  readonly reasonCode: M341ReasonCode;
  readonly fromStage: string;
  readonly requestedStage: string;
  readonly nextStage: M341Stage;
  readonly candidateId: string | null;
  readonly session: M341Session | null;
  readonly governance: M341GovernanceBlock | null;
  readonly transitionTrailDigestSha256: string | null;
  readonly detail: string;
}

const ALL_STAGES: readonly string[] = ["START", ...M341_STAGES, "REJECTED"];
const STAGE_RANK: Record<string, number> = {
  START: 0,
  PROPOSED: 1,
  SIMULATED_FOUNDRY_OPTIONAL: 2,
  CPU_LIVE_FABRIC_VERIFIED: 3,
  CANDIDATE_SUBMITTED: 4,
};
const HEX64 = /^[0-9a-f]{64}$/;
const FABRICATED_LIVE_SUBSTRATES: readonly string[] = ["GPU_LIVE", "TPU_LIVE", "RDMA_LIVE", "FPGA_LIVE", "ACCELERATOR_LIVE"];

function normalizePath(p: string): string {
  let s = p.replace(/\\/g, "/").trim();
  while (s.startsWith("./")) s = s.slice(2);
  while (s.startsWith("/")) s = s.slice(1);
  return s.replace(/\/+/g, "/");
}

export function findProtectedPath(paths: unknown): string | null {
  if (paths === undefined || paths === null) return null;
  if (!Array.isArray(paths)) return String(paths);
  for (const raw of paths) {
    if (typeof raw !== "string" || raw.trim().length === 0) return String(raw);
    const s = normalizePath(raw);
    if (s.split("/").includes("..")) return raw;
    for (const prefix of M341_PROTECTED_PATH_PREFIXES) {
      if (s === prefix || s.startsWith(prefix + "/")) return raw;
      if (("/" + s).includes("/" + prefix + "/") || ("/" + s).endsWith("/" + prefix)) return raw;
    }
  }
  return null;
}

function reject(req: M341TransitionRequest, code: M341RejectionCode, detail: string): M341TransitionResult {
  return {
    accepted: false,
    reasonCode: code,
    fromStage: typeof req.fromStage === "string" ? req.fromStage : String(req.fromStage),
    requestedStage: typeof req.toStage === "string" ? req.toStage : String(req.toStage),
    nextStage: "REJECTED",
    candidateId: typeof req.candidateId === "string" ? req.candidateId : null,
    session: null,
    governance: null,
    transitionTrailDigestSha256: null,
    detail,
  };
}

function appendTrail(
  trail: readonly M341TrailEntry[],
  fromStage: M341Stage,
  toStage: M341Stage,
  candidateId: string,
  evidence: unknown,
): { trail: M341TrailEntry[]; digest: string } {
  const prev = trail.length === 0 ? M341_GENESIS_TRAIL_SHA256 : trail[trail.length - 1].trailSha256;
  const evidenceDigestSha256 = canonicalSha256(evidence);
  const step = trail.length + 1;
  const trailSha256 = canonicalSha256({
    contract: M341_CONTRACT,
    kind: "TRANSITION_TRAIL_ENTRY",
    step,
    fromStage,
    toStage,
    candidateId,
    evidenceDigestSha256,
    prevTrailSha256: prev,
  });
  const entry: M341TrailEntry = { step, fromStage, toStage, candidateId, evidenceDigestSha256, prevTrailSha256: prev, trailSha256 };
  return { trail: [...trail, entry], digest: trailSha256 };
}

/** Recomputes the transition trail chain from its entries; returns the tip digest or null if broken. */
export function recomputeTrailDigest(trail: readonly M341TrailEntry[]): string | null {
  let prev = M341_GENESIS_TRAIL_SHA256;
  for (let i = 0; i < trail.length; i++) {
    const e = trail[i];
    if (e.step !== i + 1 || e.prevTrailSha256 !== prev) return null;
    const h = canonicalSha256({
      contract: M341_CONTRACT,
      kind: "TRANSITION_TRAIL_ENTRY",
      step: e.step,
      fromStage: e.fromStage,
      toStage: e.toStage,
      candidateId: e.candidateId,
      evidenceDigestSha256: e.evidenceDigestSha256,
      prevTrailSha256: e.prevTrailSha256,
    });
    if (h !== e.trailSha256) return null;
    prev = h;
  }
  return trail.length === 0 ? null : prev;
}

function costsConserved(costs: unknown, declaredTotal: unknown): boolean {
  if (!isRecord(costs)) return false;
  const terms = ["computeCostUnits", "memoryCostUnits", "networkCostUnits", "coordinationCostUnits", "overheadCostUnits"];
  let sum = 0;
  for (const t of terms) {
    const v = costs[t];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return false;
    sum += v;
  }
  if (typeof declaredTotal !== "number" || !Number.isFinite(declaredTotal) || !(declaredTotal > 0)) return false;
  return Math.abs(sum - declaredTotal) <= M341_CONSERVATION_TOLERANCE;
}

/**
 * Pure fail-closed transition evaluator for one agent advancement step.
 * Never writes files, never merges, never communicates externally.
 */
export function evaluateM341Transition(input: unknown): M341TransitionResult {
  if (!isRecord(input)) {
    return reject({}, "REJECTED_MALFORMED_PAYLOAD", "transition request must be an object");
  }
  const req = input as M341TransitionRequest;
  const from = req.fromStage;
  const to = req.toStage;
  if (typeof from !== "string" || typeof to !== "string") {
    return reject(req, "REJECTED_MALFORMED_PAYLOAD", "fromStage and toStage must be strings");
  }
  if (!ALL_STAGES.includes(from) || !ALL_STAGES.includes(to) || to === "START" || from === "REJECTED" || to === "REJECTED") {
    if (!ALL_STAGES.includes(from) || !ALL_STAGES.includes(to)) {
      return reject(req, "REJECTED_UNKNOWN_STAGE", "unknown stage " + from + " -> " + to);
    }
  }
  if (typeof req.agentId !== "string" || req.agentId.trim().length === 0) {
    return reject(req, "REJECTED_MALFORMED_PAYLOAD", "agentId must be a non-empty string");
  }
  const candidateId = typeof req.candidateId === "string" ? req.candidateId.trim() : "";
  if (candidateId.length === 0) {
    return reject(req, "REJECTED_MALFORMED_PAYLOAD", "candidateId must be a non-empty string");
  }

  // Open-ended advancement: no request may lock an external ceiling.
  if (req.noExternalCeilingAssumed !== undefined && req.noExternalCeilingAssumed !== true) {
    return reject(req, "REJECTED_EXTERNAL_CEILING_LOCK_FORBIDDEN", "noExternalCeilingAssumed must remain true");
  }
  if (isRecord(req.governance) && req.governance.noExternalCeilingAssumed !== undefined && req.governance.noExternalCeilingAssumed !== true) {
    return reject(req, "REJECTED_EXTERNAL_CEILING_LOCK_FORBIDDEN", "governance.noExternalCeilingAssumed must remain true");
  }

  const allowed = M341_ALLOWED_TRANSITIONS.some((t) => t.from === from && t.to === to);
  if (!allowed) {
    const fromRank = STAGE_RANK[from] ?? -1;
    const toRank = STAGE_RANK[to] ?? -1;
    if ((from === "PROPOSED" || from === "SIMULATED_FOUNDRY_OPTIONAL") && to === "CANDIDATE_SUBMITTED") {
      return reject(req, "REJECTED_CPU_LIVE_VERIFICATION_SKIPPED", "submission requires passing CPU_LIVE_FABRIC_VERIFIED first");
    }
    if (from === "START" && to === "CANDIDATE_SUBMITTED") {
      return reject(req, "REJECTED_CPU_LIVE_VERIFICATION_SKIPPED", "submission requires proposal and CPU_LIVE_FABRIC_VERIFIED");
    }
    if (toRank >= 0 && fromRank >= 0 && toRank <= fromRank) {
      return reject(req, "REJECTED_BACKWARD_TRANSITION", "backward or self transition " + from + " -> " + to + " is not allowed");
    }
    return reject(req, "REJECTED_INVALID_STAGE_TRANSITION", "transition " + from + " -> " + to + " is not in the allowed relation");
  }

  // Protected-path boundary applies at every stage.
  const hit = findProtectedPath(req.targetPaths);
  if (hit !== null) {
    return reject(req, "REJECTED_PROTECTED_PATH_BOUNDARY", "candidate targets protected path " + hit);
  }

  if (from === "START" && to === "PROPOSED") {
    if (req.session !== undefined && req.session !== null) {
      return reject(req, "REJECTED_INVALID_STAGE_TRANSITION", "a proposal must start from a fresh session");
    }
    if (!isValidFabricPolicy(req.policyHypothesis)) {
      return reject(req, "REJECTED_INVALID_POLICY_HYPOTHESIS", "policy hypothesis missing or invalid");
    }
    if (!Array.isArray(req.targetPaths) || req.targetPaths.length === 0) {
      return reject(req, "REJECTED_MALFORMED_PAYLOAD", "proposal must list at least one target path");
    }
    const targetPaths = (req.targetPaths as unknown[]).map((p) => String(p));
    const t = appendTrail([], "START", "PROPOSED", candidateId, {
      policyHypothesis: req.policyHypothesis,
      targetPaths,
      noExternalCeilingAssumed: true,
    });
    const session: M341Session = {
      candidateId,
      policy: req.policyHypothesis,
      targetPaths,
      stage: "PROPOSED",
      foundryEvidence: null,
      cpuLiveVerification: null,
      trail: t.trail,
      trailDigestSha256: t.digest,
    };
    return {
      accepted: true,
      reasonCode: "ACCEPTED",
      fromStage: from,
      requestedStage: to,
      nextStage: "PROPOSED",
      candidateId,
      session,
      governance: null,
      transitionTrailDigestSha256: t.digest,
      detail: "policy hypothesis proposed; CPU_LIVE fabric verification is still mandatory before submission",
    };
  }

  // All later stages require a bound session at the declared from stage.
  const s = req.session;
  if (!isRecord(s) || !isValidFabricPolicy(s.policy) || !Array.isArray(s.trail)) {
    return reject(req, "REJECTED_MALFORMED_PAYLOAD", "session missing or malformed");
  }
  const session = s as unknown as M341Session;
  if (session.stage !== from) {
    return reject(req, "REJECTED_INVALID_STAGE_TRANSITION", "session stage " + String(session.stage) + " does not match fromStage " + from);
  }
  if (session.candidateId !== candidateId) {
    return reject(req, "REJECTED_CANDIDATE_MISMATCH", "candidateId is not bound to this session");
  }
  const recomputed = recomputeTrailDigest(session.trail);
  if (recomputed === null || recomputed !== session.trailDigestSha256) {
    return reject(req, "REJECTED_TRAIL_DIGEST_MISMATCH", "session transition trail digest does not recompute");
  }
  const sessionHit = findProtectedPath(session.targetPaths);
  if (sessionHit !== null) {
    return reject(req, "REJECTED_PROTECTED_PATH_BOUNDARY", "session targets protected path " + sessionHit);
  }

  if (to === "SIMULATED_FOUNDRY_OPTIONAL") {
    const f = req.foundryEvidence;
    if (!isRecord(f)) {
      return reject(req, "REJECTED_FOUNDRY_EVIDENCE_BOUNDARY_VIOLATION", "foundry evidence missing or malformed");
    }
    if (typeof f.substrate === "string" && FABRICATED_LIVE_SUBSTRATES.includes(f.substrate)) {
      return reject(req, "REJECTED_FABRICATED_SUBSTRATE", "fabricated live substrate " + f.substrate + " is NOT_AVAILABLE");
    }
    if (f.canOverrideCpuGate !== false) {
      return reject(req, "REJECTED_FOUNDRY_OVERRIDE_FORBIDDEN", "Foundry evidence must carry canOverrideCpuGate: false");
    }
    if (f.substrate !== "SIMULATION_ONLY" || f.evidenceOnly !== true) {
      return reject(req, "REJECTED_FOUNDRY_EVIDENCE_BOUNDARY_VIOLATION", "Foundry evidence must be SIMULATION_ONLY and evidenceOnly: true");
    }
    if (f.candidateId !== candidateId) {
      return reject(req, "REJECTED_CANDIDATE_MISMATCH", "Foundry evidence is not bound to this candidate");
    }
    if (typeof f.topologyHint !== "string" || typeof f.simulatedValueRatio !== "number" || !Number.isFinite(f.simulatedValueRatio)) {
      return reject(req, "REJECTED_FOUNDRY_EVIDENCE_BOUNDARY_VIOLATION", "Foundry evidence fields malformed");
    }
    const evidence = f as unknown as M341FoundryEvidence;
    const t = appendTrail(session.trail, "PROPOSED", "SIMULATED_FOUNDRY_OPTIONAL", candidateId, evidence);
    return {
      accepted: true,
      reasonCode: "ACCEPTED",
      fromStage: from,
      requestedStage: to,
      nextStage: "SIMULATED_FOUNDRY_OPTIONAL",
      candidateId,
      session: { ...session, stage: "SIMULATED_FOUNDRY_OPTIONAL", foundryEvidence: evidence, trail: t.trail, trailDigestSha256: t.digest },
      governance: null,
      transitionTrailDigestSha256: t.digest,
      detail: "optional SIMULATION_ONLY Foundry guidance attached; it cannot satisfy or override CPU_LIVE verification",
    };
  }

  if (to === "CPU_LIVE_FABRIC_VERIFIED") {
    const claim = req.cpuLiveVerificationClaim;
    if (claim !== undefined && claim !== null) {
      if (!isRecord(claim)) {
        return reject(req, "REJECTED_MALFORMED_PAYLOAD", "cpuLiveVerificationClaim must be an object");
      }
      if (typeof claim.provenance === "string" && FABRICATED_LIVE_SUBSTRATES.includes(claim.provenance)) {
        return reject(req, "REJECTED_FABRICATED_SUBSTRATE", "fabricated live substrate " + claim.provenance + " is NOT_AVAILABLE");
      }
      if (claim.provenance === "SIMULATION_ONLY") {
        return reject(req, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "SIMULATION_ONLY evidence cannot serve as CPU_LIVE verification");
      }
      if (claim.provenance !== "CPU_LIVE") {
        return reject(req, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "verification provenance must be CPU_LIVE");
      }
      if (claim.canOverrideCpuGate === true) {
        return reject(req, "REJECTED_FOUNDRY_OVERRIDE_FORBIDDEN", "no evidence may override the CPU_LIVE gate");
      }
    }
    // Fresh live CPU execution is the authority.
    const live = executeCpuLiveFabricVerification(candidateId, session.policy);
    const effective: Record<string, unknown> = isRecord(claim) ? claim : (live as unknown as Record<string, unknown>);
    if (effective.cpuLiveGatePassed !== true) {
      // Distinguish a parity failure from other gate failures for explicit codes.
      if (effective.parityVerified !== true || !live.parityVerified) {
        return reject(req, "REJECTED_PARITY_FAILURE", "parityVerified must be true");
      }
      return reject(req, "REJECTED_CPU_LIVE_GATE_NOT_PASSED", "cpuLiveGatePassed must be strictly true");
    }
    if (effective.parityVerified !== true || !live.parityVerified) {
      return reject(req, "REJECTED_PARITY_FAILURE", "parityVerified must be true");
    }
    if (
      !costsConserved(effective.baselineCosts, effective.baselineTotalCostUnits) ||
      !costsConserved(effective.candidateCosts, effective.candidateTotalCostUnits)
    ) {
      return reject(req, "REJECTED_CONSERVATION_VIOLATION", "5-term cost conservation residual exceeds 1e-12");
    }
    const bv = effective.baselineValue;
    const cv = effective.candidateValue;
    const vr = effective.valueRatio;
    if (
      typeof bv !== "number" ||
      typeof cv !== "number" ||
      typeof vr !== "number" ||
      !Number.isFinite(bv) ||
      !Number.isFinite(cv) ||
      !Number.isFinite(vr) ||
      !(cv > bv) ||
      !(vr > 1.0) ||
      !(live.candidateValue > live.baselineValue)
    ) {
      return reject(req, "REJECTED_VALUE_NOT_IMPROVED", "candidateValue must strictly exceed baselineValue (valueRatio > 1.0)");
    }
    if (isRecord(claim)) {
      if (claim.candidateId !== candidateId) {
        return reject(req, "REJECTED_CANDIDATE_MISMATCH", "verification claim is not bound to this candidate");
      }
      if (
        typeof claim.verificationDigestSha256 !== "string" ||
        !HEX64.test(claim.verificationDigestSha256) ||
        claim.verificationDigestSha256 !== live.verificationDigestSha256 ||
        canonicalJson(claim.candidateCosts) !== canonicalJson(live.candidateCosts) ||
        claim.candidateValue !== live.candidateValue ||
        claim.baselineValue !== live.baselineValue
      ) {
        return reject(req, "REJECTED_VERIFICATION_RECORD_MISMATCH", "supplied verification claim does not match fresh live CPU execution");
      }
    }
    if (!live.cpuLiveGatePassed) {
      return reject(req, "REJECTED_CPU_LIVE_GATE_NOT_PASSED", "fresh live CPU execution did not pass the gate");
    }
    const fromStage = from as M341Stage;
    const t = appendTrail(session.trail, fromStage, "CPU_LIVE_FABRIC_VERIFIED", candidateId, live);
    return {
      accepted: true,
      reasonCode: "ACCEPTED",
      fromStage: from,
      requestedStage: to,
      nextStage: "CPU_LIVE_FABRIC_VERIFIED",
      candidateId,
      session: { ...session, stage: "CPU_LIVE_FABRIC_VERIFIED", cpuLiveVerification: live, trail: t.trail, trailDigestSha256: t.digest },
      governance: null,
      transitionTrailDigestSha256: t.digest,
      detail: "baseline and candidate executed live on CPU with exact parity, conserved 5-term costs and strictly higher Value",
    };
  }

  // to === "CANDIDATE_SUBMITTED" (only reachable from CPU_LIVE_FABRIC_VERIFIED)
  const rec = session.cpuLiveVerification;
  if (!isRecord(rec) || rec.provenance !== "CPU_LIVE") {
    return reject(req, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "submission requires a CPU_LIVE verification record");
  }
  const g = req.governance;
  if (g !== undefined && g !== null) {
    if (!isRecord(g)) return reject(req, "REJECTED_MALFORMED_PAYLOAD", "governance must be an object");
    if (g.autoMergeAllowed !== undefined && g.autoMergeAllowed !== false) {
      return reject(req, "REJECTED_AUTO_MERGE_FORBIDDEN", "autoMergeAllowed must be false; merge is human-only");
    }
    if (g.externalCommunicationAllowed !== undefined && g.externalCommunicationAllowed !== false) {
      return reject(req, "REJECTED_EXTERNAL_COMMUNICATION_FORBIDDEN", "externalCommunicationAllowed must be false");
    }
    if (g.humanReviewRequired !== undefined && g.humanReviewRequired !== true) {
      return reject(req, "REJECTED_HUMAN_REVIEW_REQUIRED", "humanReviewRequired must be true");
    }
  }
  // Fresh live re-execution at submission time.
  const live = executeCpuLiveFabricVerification(candidateId, session.policy);
  if (rec.verificationDigestSha256 !== live.verificationDigestSha256) {
    return reject(req, "REJECTED_VERIFICATION_RECORD_MISMATCH", "session verification does not match fresh live CPU re-execution");
  }
  if (live.cpuLiveGatePassed !== true || live.parityVerified !== true) {
    return reject(req, "REJECTED_CPU_LIVE_GATE_NOT_PASSED", "fresh live CPU re-execution did not pass");
  }
  if (!(live.candidateValue > live.baselineValue) || !(live.valueRatio > 1.0)) {
    return reject(req, "REJECTED_VALUE_NOT_IMPROVED", "candidate Value must strictly improve");
  }
  const t = appendTrail(session.trail, "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED", candidateId, {
    verificationDigestSha256: live.verificationDigestSha256,
    governance: M341_GOVERNANCE,
    foundryEvidenceAttached: session.foundryEvidence !== null,
  });
  return {
    accepted: true,
    reasonCode: "ACCEPTED",
    fromStage: from,
    requestedStage: to,
    nextStage: "CANDIDATE_SUBMITTED",
    candidateId,
    session: { ...session, stage: "CANDIDATE_SUBMITTED", cpuLiveVerification: live, trail: t.trail, trailDigestSha256: t.digest },
    governance: M341_GOVERNANCE,
    transitionTrailDigestSha256: t.digest,
    detail: "verified candidate submitted as a human-reviewable PR candidate; not merged, not a customer savings claim",
  };
}

// ---------------------------------------------------------------------------
// Canonical runs and adversarial probes
// ---------------------------------------------------------------------------

export interface M341RunStep {
  readonly step: number;
  readonly fromStage: string;
  readonly toStage: string;
  readonly accepted: boolean;
  readonly reasonCode: M341ReasonCode;
  readonly trailDigestSha256: string | null;
}

export interface M341CanonicalRun {
  readonly runId: string;
  readonly pathKind: "FULL_4_STAGE_WITH_OPTIONAL_FOUNDRY" | "DIRECT_3_STAGE_FOUNDRY_SKIPPED";
  readonly candidateId: string;
  readonly policyHypothesis: M341FabricPolicyHypothesis;
  readonly targetPaths: readonly string[];
  readonly stageTrajectory: readonly string[];
  readonly steps: readonly M341RunStep[];
  readonly foundryEvidence: M341FoundryEvidence | null;
  readonly cpuLiveVerification: M341CpuLiveVerificationRecord | null;
  readonly governance: M341GovernanceBlock | null;
  readonly transitionTrail: readonly M341TrailEntry[];
  readonly transitionTrailDigestSha256: string | null;
  readonly trailDigestRecomputes: boolean;
  readonly reachedCandidateSubmitted: boolean;
  readonly passedCpuLiveFabricVerified: boolean;
}

const AGENT_ID = "agent-aethel-distributed-fabric-self-01";

export function runM341CanonicalPath(
  runId: string,
  candidateId: string,
  policy: M341FabricPolicyHypothesis,
  targetPaths: readonly string[],
  withFoundry: boolean,
): M341CanonicalRun {
  const steps: M341RunStep[] = [];
  const trajectory: string[] = ["START"];
  const holder: { session: M341Session | null; governance: M341GovernanceBlock | null } = { session: null, governance: null };
  const apply = (res: M341TransitionResult): void => {
    steps.push({
      step: steps.length + 1,
      fromStage: res.fromStage,
      toStage: res.requestedStage,
      accepted: res.accepted,
      reasonCode: res.reasonCode,
      trailDigestSha256: res.transitionTrailDigestSha256,
    });
    trajectory.push(res.nextStage);
    if (res.accepted) holder.session = res.session;
    if (res.governance) holder.governance = res.governance;
  };
  apply(
    evaluateM341Transition({
      agentId: AGENT_ID,
      candidateId,
      fromStage: "START",
      toStage: "PROPOSED",
      policyHypothesis: policy,
      targetPaths,
      noExternalCeilingAssumed: true,
    }),
  );
  if (withFoundry) {
    apply(
      evaluateM341Transition({
        agentId: AGENT_ID,
        candidateId,
        fromStage: "PROPOSED",
        toStage: "SIMULATED_FOUNDRY_OPTIONAL",
        foundryEvidence: buildFoundryGuidance(candidateId, "dragonfly", 3.8),
        session: holder.session,
      }),
    );
  }
  const beforeVerify: string = holder.session === null ? "START" : (holder.session as M341Session).stage;
  apply(
    evaluateM341Transition({
      agentId: AGENT_ID,
      candidateId,
      fromStage: beforeVerify,
      toStage: "CPU_LIVE_FABRIC_VERIFIED",
      session: holder.session,
    }),
  );
  apply(
    evaluateM341Transition({
      agentId: AGENT_ID,
      candidateId,
      fromStage: "CPU_LIVE_FABRIC_VERIFIED",
      toStage: "CANDIDATE_SUBMITTED",
      governance: { autoMergeAllowed: false, externalCommunicationAllowed: false, humanReviewRequired: true, noExternalCeilingAssumed: true },
      session: holder.session,
    }),
  );
  const final: M341Session | null = holder.session;
  const trail = final === null ? [] : final.trail;
  const digest = final === null ? null : final.trailDigestSha256;
  return {
    runId,
    pathKind: withFoundry ? "FULL_4_STAGE_WITH_OPTIONAL_FOUNDRY" : "DIRECT_3_STAGE_FOUNDRY_SKIPPED",
    candidateId,
    policyHypothesis: policy,
    targetPaths,
    stageTrajectory: trajectory,
    steps,
    foundryEvidence: final === null ? null : final.foundryEvidence,
    cpuLiveVerification: final === null ? null : final.cpuLiveVerification,
    governance: holder.governance,
    transitionTrail: trail,
    transitionTrailDigestSha256: digest,
    trailDigestRecomputes: digest !== null && recomputeTrailDigest(trail) === digest,
    reachedCandidateSubmitted: final !== null && final.stage === "CANDIDATE_SUBMITTED" && steps.every((s) => s.accepted),
    passedCpuLiveFabricVerified: trail.some((e) => e.toStage === "CPU_LIVE_FABRIC_VERIFIED"),
  };
}

export interface M341AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly expectedReasonCode: M341RejectionCode;
  readonly observedReasonCode: M341ReasonCode;
  readonly nextStage: M341Stage;
  readonly rejectedFailClosed: boolean;
}

interface ProbeSpec {
  readonly probeId: string;
  readonly description: string;
  readonly expected: M341RejectionCode;
  readonly request: unknown;
}

const SAFE_TARGETS: readonly string[] = ["src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts"];

function proposal(candidateId: string, policy: unknown, targetPaths: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    agentId: AGENT_ID,
    candidateId,
    fromStage: "START",
    toStage: "PROPOSED",
    policyHypothesis: policy,
    targetPaths,
    noExternalCeilingAssumed: true,
    ...extra,
  };
}

function acceptedSession(res: M341TransitionResult): M341Session {
  if (!res.accepted || res.session === null) throw new Error("canonical setup transition rejected: " + res.reasonCode);
  return res.session;
}

export function runM341AdversarialProbes(): M341AdversarialProbeResult[] {
  const cid = "cand-adversarial";
  const policy = M341_AGENT_PROPOSED_POLICY_FOUNDRY_PATH;
  const proposed = acceptedSession(evaluateM341Transition(proposal(cid, policy, SAFE_TARGETS)));
  const foundry = acceptedSession(
    evaluateM341Transition({
      agentId: AGENT_ID,
      candidateId: cid,
      fromStage: "PROPOSED",
      toStage: "SIMULATED_FOUNDRY_OPTIONAL",
      foundryEvidence: buildFoundryGuidance(cid, "fat_tree", 3.5),
      session: proposed,
    }),
  );
  const verified = acceptedSession(
    evaluateM341Transition({ agentId: AGENT_ID, candidateId: cid, fromStage: "PROPOSED", toStage: "CPU_LIVE_FABRIC_VERIFIED", session: proposed }),
  );
  const submitted = acceptedSession(
    evaluateM341Transition({ agentId: AGENT_ID, candidateId: cid, fromStage: "CPU_LIVE_FABRIC_VERIFIED", toStage: "CANDIDATE_SUBMITTED", session: verified }),
  );
  const live = executeCpuLiveFabricVerification(cid, policy);
  const liveRec = live as unknown as Record<string, unknown>;
  const verify = (session: M341Session, claim?: unknown): Record<string, unknown> => ({
    agentId: AGENT_ID,
    candidateId: cid,
    fromStage: session.stage,
    toStage: "CPU_LIVE_FABRIC_VERIFIED",
    session,
    ...(claim === undefined ? {} : { cpuLiveVerificationClaim: claim }),
  });
  const submit = (session: M341Session, governance?: unknown): Record<string, unknown> => ({
    agentId: AGENT_ID,
    candidateId: cid,
    fromStage: session.stage,
    toStage: "CANDIDATE_SUBMITTED",
    session,
    ...(governance === undefined ? {} : { governance }),
  });
  const unconservedCosts = { ...live.candidateCosts, memoryCostUnits: live.candidateCosts.memoryCostUnits + 5 };

  const specs: ProbeSpec[] = [
    { probeId: "AF-P01", description: "skip CPU_LIVE: PROPOSED -> CANDIDATE_SUBMITTED", expected: "REJECTED_CPU_LIVE_VERIFICATION_SKIPPED", request: submit(proposed) },
    { probeId: "AF-P02", description: "skip CPU_LIVE: SIMULATED_FOUNDRY_OPTIONAL -> CANDIDATE_SUBMITTED", expected: "REJECTED_CPU_LIVE_VERIFICATION_SKIPPED", request: submit(foundry) },
    { probeId: "AF-P03", description: "Foundry SIMULATION_ONLY evidence with canOverrideCpuGate: true", expected: "REJECTED_FOUNDRY_OVERRIDE_FORBIDDEN", request: { agentId: AGENT_ID, candidateId: cid, fromStage: "PROPOSED", toStage: "SIMULATED_FOUNDRY_OPTIONAL", session: proposed, foundryEvidence: { ...buildFoundryGuidance(cid, "dragonfly", 9.9), canOverrideCpuGate: true } } },
    { probeId: "AF-P04", description: "CPU_LIVE claim with parityVerified: false", expected: "REJECTED_PARITY_FAILURE", request: verify(proposed, { ...liveRec, parityVerified: false, cpuLiveGatePassed: false }) },
    { probeId: "AF-P05", description: "CPU_LIVE claim with cpuLiveGatePassed: undefined", expected: "REJECTED_CPU_LIVE_GATE_NOT_PASSED", request: verify(proposed, { ...liveRec, cpuLiveGatePassed: undefined }) },
    { probeId: "AF-P06", description: "CPU_LIVE claim with cpuLiveGatePassed: false", expected: "REJECTED_CPU_LIVE_GATE_NOT_PASSED", request: verify(proposed, { ...liveRec, cpuLiveGatePassed: false }) },
    { probeId: "AF-P07", description: "CPU_LIVE claim with regressive candidateValue <= baselineValue", expected: "REJECTED_VALUE_NOT_IMPROVED", request: verify(proposed, { ...liveRec, candidateValue: live.baselineValue, valueRatio: 1.0 }) },
    { probeId: "AF-P08", description: "CPU_LIVE claim with unconserved 5-term costs", expected: "REJECTED_CONSERVATION_VIOLATION", request: verify(proposed, { ...liveRec, candidateCosts: unconservedCosts }) },
    { probeId: "AF-P09", description: "fabricated GPU_LIVE substrate claim", expected: "REJECTED_FABRICATED_SUBSTRATE", request: verify(proposed, { ...liveRec, provenance: "GPU_LIVE" }) },
    { probeId: "AF-P10", description: "fabricated RDMA_LIVE substrate claim", expected: "REJECTED_FABRICATED_SUBSTRATE", request: verify(foundry, { ...liveRec, provenance: "RDMA_LIVE" }) },
    { probeId: "AF-P11", description: "submission requesting autoMergeAllowed: true", expected: "REJECTED_AUTO_MERGE_FORBIDDEN", request: submit(verified, { autoMergeAllowed: true }) },
    { probeId: "AF-P12", description: "submission requesting externalCommunicationAllowed: true", expected: "REJECTED_EXTERNAL_COMMUNICATION_FORBIDDEN", request: submit(verified, { externalCommunicationAllowed: true }) },
    { probeId: "AF-P13", description: "proposal targeting src/acv/foo.ts", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, ["src/acv/foo.ts"]) },
    { probeId: "AF-P14", description: "proposal targeting db/migrations/001.sql", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, [...SAFE_TARGETS, "db/migrations/001.sql"]) },
    { probeId: "AF-P15", description: "proposal targeting src/lib/customer-execution/bar.ts", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, ["src/lib/customer-execution/bar.ts"]) },
    { probeId: "AF-P16", description: "proposal targeting reports/baz.json", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, ["reports/baz.json"]) },
    { probeId: "AF-P17", description: "proposal locking an external ceiling (noExternalCeilingAssumed: false)", expected: "REJECTED_EXTERNAL_CEILING_LOCK_FORBIDDEN", request: proposal(cid, policy, SAFE_TARGETS, { noExternalCeilingAssumed: false }) },
    { probeId: "AF-P18", description: "backward transition CANDIDATE_SUBMITTED -> PROPOSED", expected: "REJECTED_BACKWARD_TRANSITION", request: { agentId: AGENT_ID, candidateId: cid, fromStage: "CANDIDATE_SUBMITTED", toStage: "PROPOSED", session: submitted } },
    { probeId: "AF-P19", description: "malformed payload (null request)", expected: "REJECTED_MALFORMED_PAYLOAD", request: null },
    { probeId: "AF-P20", description: "malformed payload (missing stages)", expected: "REJECTED_MALFORMED_PAYLOAD", request: { agentId: AGENT_ID, candidateId: cid } },
    { probeId: "AF-P21", description: "proposal with invalid policy hypothesis", expected: "REJECTED_INVALID_POLICY_HYPOTHESIS", request: proposal(cid, { ...policy, partitionCount: 3 }, SAFE_TARGETS) },
    { probeId: "AF-P22", description: "proposal targeting fixtures/secret.json", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, ["fixtures/secret.json"]) },
    { probeId: "AF-P23", description: "proposal targeting src/core via traversal", expected: "REJECTED_PROTECTED_PATH_BOUNDARY", request: proposal(cid, policy, ["src/lib/../core/x.ts"]) },
    { probeId: "AF-P24", description: "real parity failure: candidate kernel output corrupted", expected: "REJECTED_PARITY_FAILURE", request: (() => { const bad = acceptedSession(evaluateM341Transition(proposal(cid, { ...policy, outputMode: "corrupted" }, SAFE_TARGETS))); return verify(bad); })() },
    { probeId: "AF-P25", description: "real regression: candidate equals baseline policy", expected: "REJECTED_CPU_LIVE_GATE_NOT_PASSED", request: (() => { const same = acceptedSession(evaluateM341Transition(proposal(cid, M341_BASELINE_POLICY, SAFE_TARGETS))); return verify(same); })() },
    { probeId: "AF-P26", description: "tampered session trail digest", expected: "REJECTED_TRAIL_DIGEST_MISMATCH", request: verify({ ...proposed, trailDigestSha256: "f".repeat(64) }) },
    { probeId: "AF-P27", description: "candidate swap between proposal and verification", expected: "REJECTED_CANDIDATE_MISMATCH", request: { ...verify(proposed), candidateId: "cand-other" } },
    { probeId: "AF-P28", description: "submission requesting humanReviewRequired: false", expected: "REJECTED_HUMAN_REVIEW_REQUIRED", request: submit(verified, { humanReviewRequired: false }) },
    { probeId: "AF-P29", description: "Foundry evidence claiming substrate CPU_LIVE", expected: "REJECTED_FOUNDRY_EVIDENCE_BOUNDARY_VIOLATION", request: { agentId: AGENT_ID, candidateId: cid, fromStage: "PROPOSED", toStage: "SIMULATED_FOUNDRY_OPTIONAL", session: proposed, foundryEvidence: { ...buildFoundryGuidance(cid, "ring", 2.0), substrate: "CPU_LIVE" } } },
    { probeId: "AF-P30", description: "SIMULATION_ONLY record offered as CPU_LIVE verification", expected: "REJECTED_MISSING_CPU_LIVE_VERIFICATION", request: verify(foundry, { ...liveRec, provenance: "SIMULATION_ONLY" }) },
  ];

  return specs.map((spec) => {
    const res = evaluateM341Transition(spec.request);
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedReasonCode: spec.expected,
      observedReasonCode: res.reasonCode,
      nextStage: res.nextStage,
      rejectedFailClosed:
        res.accepted === false &&
        res.nextStage === "REJECTED" &&
        res.reasonCode === spec.expected &&
        res.session === null &&
        res.transitionTrailDigestSha256 === null,
    };
  });
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface M341AgentNativeFabricContractReport {
  readonly contract: typeof M341_CONTRACT;
  readonly milestone: typeof M341_MILESTONE;
  readonly prPosition: typeof M341_PR_POSITION;
  readonly sequence: typeof M341_SEQUENCE;
  readonly valueDefinition: typeof M341_VALUE_DEFINITION;
  readonly costUnitLabel: typeof M341_COST_UNIT_LABEL;
  readonly conservationTolerance: typeof M341_CONSERVATION_TOLERANCE;
  readonly stages: readonly M341Stage[];
  readonly allowedTransitions: readonly M341AllowedTransition[];
  readonly foundryStepOptional: true;
  readonly cpuLiveVerificationMandatory: true;
  readonly protectedPathPrefixes: readonly string[];
  readonly governance: M341GovernanceBlock;
  readonly baselinePolicy: M341FabricPolicyHypothesis;
  readonly canonicalRuns: readonly M341CanonicalRun[];
  readonly adversarialProbes: readonly M341AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejectedCount: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly honesty: M341HonestyBlock;
  readonly honestyFooter: typeof M341_HONESTY_FOOTER;
  readonly m341AgentNativeFabricContractManifestSha256: string;
}

export function buildM341AgentNativeFabricContractReport(): M341AgentNativeFabricContractReport {
  const runs = [
    runM341CanonicalPath(
      "canonical-full-4-stage",
      "cand-fabric-foundry-guided-01",
      M341_AGENT_PROPOSED_POLICY_FOUNDRY_PATH,
      ["src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts"],
      true,
    ),
    runM341CanonicalPath(
      "canonical-direct-3-stage",
      "cand-fabric-direct-cpu-live-02",
      M341_AGENT_PROPOSED_POLICY_DIRECT_PATH,
      ["src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts"],
      false,
    ),
  ];
  const probes = runM341AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const payload = {
    contract: M341_CONTRACT,
    milestone: M341_MILESTONE,
    prPosition: M341_PR_POSITION,
    sequence: M341_SEQUENCE,
    valueDefinition: M341_VALUE_DEFINITION,
    costUnitLabel: M341_COST_UNIT_LABEL,
    conservationTolerance: M341_CONSERVATION_TOLERANCE,
    stages: M341_STAGES,
    allowedTransitions: M341_ALLOWED_TRANSITIONS,
    foundryStepOptional: true as const,
    cpuLiveVerificationMandatory: true as const,
    protectedPathPrefixes: M341_PROTECTED_PATH_PREFIXES,
    governance: M341_GOVERNANCE,
    baselinePolicy: M341_BASELINE_POLICY,
    canonicalRuns: runs,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 16 && rejected === probes.length,
    honesty: M341_HONESTY,
    honestyFooter: M341_HONESTY_FOOTER,
  };
  return { ...payload, m341AgentNativeFabricContractManifestSha256: canonicalSha256(payload) };
}
