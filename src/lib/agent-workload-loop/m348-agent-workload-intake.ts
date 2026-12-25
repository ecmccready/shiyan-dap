/**
 * M348 Agent-Acquired Distributed Workload Intake Contract & Fail-Closed Admission Validator
 * (aethel.agent-workload-loop.m348-agent-workload-intake/1).
 * PR 1 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout.
 *
 * Canonical contract for receiving an agent-acquired distributed workload into the
 * Distributed Compute Fabric (M328-M347), the first stage of the loop:
 *
 *   Intake (M348) -> Constraint Discovery -> Strategy Selection -> Recursive Verified Improvement
 *
 * Admission is fail-closed. A submission is admitted only when every identifier is present,
 * the claimed live substrate is exactly "CPU_LIVE", Virtual Silicon stays evidence-only and
 * cannot override the CPU gate, the verification oracle is exact SHA-256 parity and
 * deterministic, the cost budget requires zero conservation residual, worker bounds and
 * problem size are in range, tenant isolation is declared, no achieved-savings or unverified
 * external performance claim is injected, and payloadDigestSha256 matches the canonical
 * SHA-256 of the submission body. Every admitted submission receives a deterministic,
 * content-addressed intake receipt.
 *
 * Admission is intake only: it does not execute the workload, does not discover constraints,
 * and does not measure or claim any customer savings.
 *
 * Self-contained: imports only node:crypto. Deterministic: no clock, no randomness.
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY and can never satisfy or override the CPU_LIVE gate.
 */
import { createHash } from "node:crypto";

export const M348_CONTRACT = "aethel.agent-workload-loop.m348-agent-workload-intake/1" as const;
export const M348_RECEIPT_CONTRACT = "aethel.agent-workload-loop.m348-agent-workload-intake-receipt/1" as const;
export const M348_MILESTONE = "M348" as const;
export const M348_PR_POSITION = "PR 1 of 20" as const;
export const M348_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M348_UPSTREAM_FABRIC = "M328-M347 Distributed Compute Fabric" as const;
export const M348_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M348_LOOP_STAGES: readonly string[] = Object.freeze([
  "INTAKE",
  "CONSTRAINT_DISCOVERY",
  "STRATEGY_SELECTION",
  "RECURSIVE_VERIFIED_IMPROVEMENT",
]);

export const M348_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
  "scripts/check-m348-agent-workload-intake.ts",
]);

export const M348_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M348HonestyBlock {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
}

export const M348_HONESTY: M348HonestyBlock = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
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
});

// ---------------------------------------------------------------------------
// Contract types
// ---------------------------------------------------------------------------

export type M348AcquisitionChannel = "agent_api" | "agent_marketplace" | "partner_agent" | "workspace_a_intake";
export type M348WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export const M348_ACQUISITION_CHANNELS: readonly M348AcquisitionChannel[] = Object.freeze([
  "agent_api",
  "agent_marketplace",
  "partner_agent",
  "workspace_a_intake",
]);
export const M348_WORKLOAD_KINDS: readonly M348WorkloadKind[] = Object.freeze([
  "partitioned_reduction",
  "stride_memory_kernel",
  "iterative_barrier_stencil",
  "pipeline_transform",
]);

export const M348_LIMITS = Object.freeze({
  minProblemSize: 1,
  maxProblemSize: 1_048_576,
  minWorkers: 1,
  maxWorkers: 64,
  maxComputeMs: 600_000,
  maxTotalCostUnits: 1_000_000_000,
  maxIdentifierLength: 128,
});

export interface M348DeclaredPartitionBounds {
  readonly minWorkers: number;
  readonly maxWorkers: number;
}

export interface M348VerificationOracleSpec {
  readonly mode: "exact_sha256_parity";
  readonly referenceSeed: string;
  readonly deterministicRequired: true;
}

export interface M348CostBudget {
  readonly maxComputeMs: number;
  readonly maxTotalCostUnits: number;
  readonly requireZeroConservationResidual: true;
}

export interface AgentAcquiredWorkloadSubmission {
  readonly workloadId: string;
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly acquiringAgentId: string;
  readonly tenantId: string;
  readonly tenantIsolation: "TENANT_SCOPED";
  readonly workloadKind: M348WorkloadKind;
  readonly problemSize: number;
  readonly declaredPartitionBounds: M348DeclaredPartitionBounds;
  readonly verificationOracleSpec: M348VerificationOracleSpec;
  readonly costBudget: M348CostBudget;
  readonly claimedSubstrate: "CPU_LIVE";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly payloadDigestSha256: string;
}

export type M348RejectionCode =
  | "REJECTED_MALFORMED_SUBMISSION"
  | "REJECTED_UNKNOWN_FIELD"
  | "REJECTED_MISSING_OR_BLANK_IDENTIFIER"
  | "REJECTED_INVALID_ACQUISITION_CHANNEL"
  | "REJECTED_INVALID_WORKLOAD_KIND"
  | "REJECTED_MISSING_TENANT_ISOLATION"
  | "REJECTED_UNSUPPORTED_CLAIMED_SUBSTRATE"
  | "REJECTED_VIRTUAL_SILICON_MUST_BE_EVIDENCE_ONLY"
  | "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"
  | "REJECTED_INVALID_ORACLE_SPEC"
  | "REJECTED_NON_DETERMINISTIC_ORACLE"
  | "REJECTED_INVALID_COST_BUDGET"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL_ALLOWED"
  | "REJECTED_PROBLEM_SIZE_OUT_OF_BOUNDS"
  | "REJECTED_WORKER_BOUNDS_INVALID"
  | "REJECTED_PAYLOAD_DIGEST_MISSING"
  | "REJECTED_PAYLOAD_DIGEST_MISMATCH"
  | "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM";

export interface M348IntakeReceipt {
  readonly receiptContract: typeof M348_RECEIPT_CONTRACT;
  readonly milestone: typeof M348_MILESTONE;
  readonly admissionStatus: "ADMITTED_FOR_CONSTRAINT_DISCOVERY";
  readonly loopStage: "INTAKE";
  readonly nextLoopStage: "CONSTRAINT_DISCOVERY";
  readonly workloadId: string;
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly acquiringAgentId: string;
  readonly tenantId: string;
  readonly tenantIsolation: "TENANT_SCOPED";
  readonly workloadKind: M348WorkloadKind;
  readonly problemSize: number;
  readonly declaredPartitionBounds: M348DeclaredPartitionBounds;
  readonly oracleMode: "exact_sha256_parity";
  readonly referenceSeed: string;
  readonly maxComputeMs: number;
  readonly maxTotalCostUnits: number;
  readonly executionSubstrate: "CPU_LIVE";
  readonly executed: false;
  readonly constraintsDiscovered: false;
  readonly payloadDigestSha256: string;
  readonly honesty: M348HonestyBlock;
  readonly intakeReceiptSha256: string;
}

export type M348AdmissionResult =
  | {
      readonly admitted: true;
      readonly decision: "ADMITTED";
      readonly rejectionCodes: readonly [];
      readonly receipt: M348IntakeReceipt;
    }
  | {
      readonly admitted: false;
      readonly decision: "REJECTED_FAIL_CLOSED";
      readonly rejectionCodes: readonly M348RejectionCode[];
      readonly receipt: null;
    };

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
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

const HEX64 = /^[0-9a-f]{64}$/;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const TOP_LEVEL_KEYS: readonly string[] = Object.freeze([
  "workloadId",
  "acquisitionChannel",
  "acquiringAgentId",
  "tenantId",
  "tenantIsolation",
  "workloadKind",
  "problemSize",
  "declaredPartitionBounds",
  "verificationOracleSpec",
  "costBudget",
  "claimedSubstrate",
  "virtualSiliconEvidenceOnly",
  "canOverrideCpuGate",
  "payloadDigestSha256",
]);

const SAVINGS_CLAIM_KEYS: readonly string[] = Object.freeze([
  "achievedSavings",
  "achievedSavingsPct",
  "claimedAchievedSavings",
  "claimedSavings",
  "savingsClaim",
  "savingsPct",
  "customerSavings",
]);

const EXTERNAL_PERFORMANCE_CLAIM_KEYS: readonly string[] = Object.freeze([
  "externalPerformanceClaim",
  "unverifiedExternalPerformanceClaim",
  "claimedSpeedup",
  "speedupClaim",
  "benchmarkClaim",
  "vendorPerformanceClaim",
]);

function isIdentifier(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.trim().length > 0 &&
    v === v.trim() &&
    v.length <= M348_LIMITS.maxIdentifierLength &&
    IDENTIFIER.test(v)
  );
}

function isPositiveInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}

/** Canonical payload digest: SHA-256 over the canonical JSON of every field except payloadDigestSha256. */
export function computeM348PayloadDigest(submission: unknown): string {
  if (!isRecord(submission)) return canonicalSha256(submission ?? null);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(submission)) {
    if (k !== "payloadDigestSha256") body[k] = submission[k];
  }
  return canonicalSha256(body);
}

/** Builds a fully sealed submission by attaching the canonical payload digest. */
export function sealM348Submission(
  body: Omit<AgentAcquiredWorkloadSubmission, "payloadDigestSha256">,
): AgentAcquiredWorkloadSubmission {
  return { ...body, payloadDigestSha256: computeM348PayloadDigest(body) };
}

// ---------------------------------------------------------------------------
// Fail-closed admission validator
// ---------------------------------------------------------------------------

export function admitAgentAcquiredWorkload(submission: unknown): M348AdmissionResult {
  const codes = new Set<M348RejectionCode>();
  const reject = (): M348AdmissionResult => ({
    admitted: false,
    decision: "REJECTED_FAIL_CLOSED",
    rejectionCodes: [...codes].sort(),
    receipt: null,
  });

  if (!isRecord(submission)) {
    codes.add("REJECTED_MALFORMED_SUBMISSION");
    return reject();
  }
  const s = submission;

  for (const k of Object.keys(s)) {
    if (SAVINGS_CLAIM_KEYS.includes(k)) codes.add("REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
    else if (EXTERNAL_PERFORMANCE_CLAIM_KEYS.includes(k)) codes.add("REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM");
    else if (!TOP_LEVEL_KEYS.includes(k)) codes.add("REJECTED_UNKNOWN_FIELD");
  }
  if (s.customerSavingsStatus !== undefined && s.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    codes.add("REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
  }

  if (!isIdentifier(s.workloadId) || !isIdentifier(s.acquiringAgentId) || !isIdentifier(s.tenantId)) {
    codes.add("REJECTED_MISSING_OR_BLANK_IDENTIFIER");
  }
  if (s.tenantIsolation !== "TENANT_SCOPED") codes.add("REJECTED_MISSING_TENANT_ISOLATION");

  if (typeof s.acquisitionChannel !== "string" || !(M348_ACQUISITION_CHANNELS as readonly string[]).includes(s.acquisitionChannel)) {
    codes.add("REJECTED_INVALID_ACQUISITION_CHANNEL");
  }
  if (typeof s.workloadKind !== "string" || !(M348_WORKLOAD_KINDS as readonly string[]).includes(s.workloadKind)) {
    codes.add("REJECTED_INVALID_WORKLOAD_KIND");
  }

  if (s.claimedSubstrate !== "CPU_LIVE") codes.add("REJECTED_UNSUPPORTED_CLAIMED_SUBSTRATE");
  if (s.virtualSiliconEvidenceOnly !== true) codes.add("REJECTED_VIRTUAL_SILICON_MUST_BE_EVIDENCE_ONLY");
  if (s.canOverrideCpuGate !== false) codes.add("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");

  const oracle = s.verificationOracleSpec;
  if (!isRecord(oracle)) {
    codes.add("REJECTED_INVALID_ORACLE_SPEC");
  } else {
    for (const k of Object.keys(oracle)) {
      if (k !== "mode" && k !== "referenceSeed" && k !== "deterministicRequired") codes.add("REJECTED_UNKNOWN_FIELD");
    }
    if (oracle.mode !== "exact_sha256_parity" || !isIdentifier(oracle.referenceSeed)) codes.add("REJECTED_INVALID_ORACLE_SPEC");
    if (oracle.deterministicRequired !== true) codes.add("REJECTED_NON_DETERMINISTIC_ORACLE");
  }

  const budget = s.costBudget;
  if (!isRecord(budget)) {
    codes.add("REJECTED_INVALID_COST_BUDGET");
  } else {
    for (const k of Object.keys(budget)) {
      if (k !== "maxComputeMs" && k !== "maxTotalCostUnits" && k !== "requireZeroConservationResidual") {
        if (SAVINGS_CLAIM_KEYS.includes(k)) codes.add("REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
        else codes.add("REJECTED_UNKNOWN_FIELD");
      }
    }
    if (
      !isPositiveInteger(budget.maxComputeMs) ||
      budget.maxComputeMs > M348_LIMITS.maxComputeMs ||
      !isPositiveInteger(budget.maxTotalCostUnits) ||
      budget.maxTotalCostUnits > M348_LIMITS.maxTotalCostUnits
    ) {
      codes.add("REJECTED_INVALID_COST_BUDGET");
    }
    if (budget.requireZeroConservationResidual !== true) codes.add("REJECTED_NONZERO_CONSERVATION_RESIDUAL_ALLOWED");
  }

  if (
    !isPositiveInteger(s.problemSize) ||
    s.problemSize < M348_LIMITS.minProblemSize ||
    s.problemSize > M348_LIMITS.maxProblemSize
  ) {
    codes.add("REJECTED_PROBLEM_SIZE_OUT_OF_BOUNDS");
  }

  const bounds = s.declaredPartitionBounds;
  if (!isRecord(bounds)) {
    codes.add("REJECTED_WORKER_BOUNDS_INVALID");
  } else {
    for (const k of Object.keys(bounds)) {
      if (k !== "minWorkers" && k !== "maxWorkers") codes.add("REJECTED_UNKNOWN_FIELD");
    }
    const lo = bounds.minWorkers;
    const hi = bounds.maxWorkers;
    if (
      !isPositiveInteger(lo) ||
      !isPositiveInteger(hi) ||
      lo < M348_LIMITS.minWorkers ||
      hi > M348_LIMITS.maxWorkers ||
      lo > hi
    ) {
      codes.add("REJECTED_WORKER_BOUNDS_INVALID");
    }
  }

  const digest = s.payloadDigestSha256;
  if (typeof digest !== "string" || !HEX64.test(digest)) {
    codes.add("REJECTED_PAYLOAD_DIGEST_MISSING");
  } else if (digest !== computeM348PayloadDigest(s)) {
    codes.add("REJECTED_PAYLOAD_DIGEST_MISMATCH");
  }

  if (codes.size > 0) return reject();

  const admitted = s as unknown as AgentAcquiredWorkloadSubmission;
  const body = {
    receiptContract: M348_RECEIPT_CONTRACT,
    milestone: M348_MILESTONE,
    admissionStatus: "ADMITTED_FOR_CONSTRAINT_DISCOVERY" as const,
    loopStage: "INTAKE" as const,
    nextLoopStage: "CONSTRAINT_DISCOVERY" as const,
    workloadId: admitted.workloadId,
    acquisitionChannel: admitted.acquisitionChannel,
    acquiringAgentId: admitted.acquiringAgentId,
    tenantId: admitted.tenantId,
    tenantIsolation: "TENANT_SCOPED" as const,
    workloadKind: admitted.workloadKind,
    problemSize: admitted.problemSize,
    declaredPartitionBounds: {
      minWorkers: admitted.declaredPartitionBounds.minWorkers,
      maxWorkers: admitted.declaredPartitionBounds.maxWorkers,
    },
    oracleMode: "exact_sha256_parity" as const,
    referenceSeed: admitted.verificationOracleSpec.referenceSeed,
    maxComputeMs: admitted.costBudget.maxComputeMs,
    maxTotalCostUnits: admitted.costBudget.maxTotalCostUnits,
    executionSubstrate: "CPU_LIVE" as const,
    executed: false as const,
    constraintsDiscovered: false as const,
    payloadDigestSha256: admitted.payloadDigestSha256,
    honesty: M348_HONESTY,
  };
  return {
    admitted: true,
    decision: "ADMITTED",
    rejectionCodes: [],
    receipt: { ...body, intakeReceiptSha256: canonicalSha256(body) },
  };
}

/** Recomputes a receipt digest from its body; true only if the receipt is untampered. */
export function verifyM348IntakeReceipt(receipt: M348IntakeReceipt): boolean {
  const { intakeReceiptSha256, ...body } = receipt;
  return HEX64.test(intakeReceiptSha256) && canonicalSha256(body) === intakeReceiptSha256;
}

// ---------------------------------------------------------------------------
// Deterministic canonical reference intake batch
// ---------------------------------------------------------------------------

function refBody(
  workloadId: string,
  acquisitionChannel: M348AcquisitionChannel,
  acquiringAgentId: string,
  tenantId: string,
  workloadKind: M348WorkloadKind,
  problemSize: number,
  minWorkers: number,
  maxWorkers: number,
  referenceSeed: string,
  maxComputeMs: number,
  maxTotalCostUnits: number,
): Omit<AgentAcquiredWorkloadSubmission, "payloadDigestSha256"> {
  return {
    workloadId,
    acquisitionChannel,
    acquiringAgentId,
    tenantId,
    tenantIsolation: "TENANT_SCOPED",
    workloadKind,
    problemSize,
    declaredPartitionBounds: { minWorkers, maxWorkers },
    verificationOracleSpec: { mode: "exact_sha256_parity", referenceSeed, deterministicRequired: true },
    costBudget: { maxComputeMs, maxTotalCostUnits, requireZeroConservationResidual: true },
    claimedSubstrate: "CPU_LIVE",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
  };
}

export const M348_REFERENCE_WORKLOAD_SUBMISSIONS: readonly AgentAcquiredWorkloadSubmission[] = Object.freeze([
  // Compute-heavy partitioned reduction acquired through the agent API.
  sealM348Submission(
    refBody(
      "wl-agent-reduction-bucket-262144",
      "agent_api",
      "agent-procure-orion-01",
      "tenant-northwind-compute",
      "partitioned_reduction",
      262_144,
      1,
      8,
      "seed-reduction-0x5eed0001",
      20_000,
      50_000_000,
    ),
  ),
  // Memory-stride kernel acquired through the agent marketplace.
  sealM348Submission(
    refBody(
      "wl-market-stride-gather-131072",
      "agent_marketplace",
      "agent-market-lyra-07",
      "tenant-helios-analytics",
      "stride_memory_kernel",
      131_072,
      2,
      16,
      "seed-stride-0x5eed0002",
      30_000,
      80_000_000,
    ),
  ),
  // Barrier-heavy iterative stencil acquired from a partner agent.
  sealM348Submission(
    refBody(
      "wl-partner-barrier-stencil-65536",
      "partner_agent",
      "agent-partner-vega-03",
      "tenant-meridian-simulation",
      "iterative_barrier_stencil",
      65_536,
      2,
      8,
      "seed-stencil-0x5eed0003",
      45_000,
      120_000_000,
    ),
  ),
  // Mixed pipeline transform acquired through Workspace A intake.
  sealM348Submission(
    refBody(
      "wl-workspace-a-pipeline-transform-98304",
      "workspace_a_intake",
      "agent-workspace-a-atlas-02",
      "tenant-cobalt-logistics",
      "pipeline_transform",
      98_304,
      1,
      4,
      "seed-pipeline-0x5eed0004",
      25_000,
      60_000_000,
    ),
  ),
]);

// ---------------------------------------------------------------------------
// Adversarial fail-closed probe suite
// ---------------------------------------------------------------------------

export interface M348AdversarialProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly receiptIssued: boolean;
  readonly rejectionCodes: readonly M348RejectionCode[];
}

type Mutable = Record<string, unknown>;

function cloneRef(index: number): Mutable {
  return JSON.parse(JSON.stringify(M348_REFERENCE_WORKLOAD_SUBMISSIONS[index])) as Mutable;
}

function nested(obj: Mutable, key: string): Mutable {
  return obj[key] as Mutable;
}

interface ProbeSpec {
  readonly id: string;
  readonly description: string;
  readonly build: () => unknown;
  /** When true the tampered body is re-sealed so the probe isolates a non-digest rule. */
  readonly reseal: boolean;
}

function tamper(index: number, mutate: (s: Mutable) => void, reseal = true): () => unknown {
  return () => {
    const s = cloneRef(index);
    mutate(s);
    if (reseal) s.payloadDigestSha256 = computeM348PayloadDigest(s);
    return s;
  };
}

const PROBE_SPECS: readonly ProbeSpec[] = Object.freeze([
  { id: "WL-P01", description: "claimedSubstrate GPU", reseal: true, build: tamper(0, (s) => { s.claimedSubstrate = "GPU"; }) },
  { id: "WL-P02", description: "claimedSubstrate TPU", reseal: true, build: tamper(1, (s) => { s.claimedSubstrate = "TPU"; }) },
  { id: "WL-P03", description: "claimedSubstrate FPGA", reseal: true, build: tamper(2, (s) => { s.claimedSubstrate = "FPGA"; }) },
  { id: "WL-P04", description: "claimedSubstrate ASIC", reseal: true, build: tamper(3, (s) => { s.claimedSubstrate = "ASIC"; }) },
  { id: "WL-P05", description: "claimedSubstrate HBM", reseal: true, build: tamper(0, (s) => { s.claimedSubstrate = "HBM"; }) },
  { id: "WL-P06", description: "claimedSubstrate RDMA", reseal: true, build: tamper(1, (s) => { s.claimedSubstrate = "RDMA"; }) },
  { id: "WL-P07", description: "claimedSubstrate lowercase cpu_live", reseal: true, build: tamper(2, (s) => { s.claimedSubstrate = "cpu_live"; }) },
  { id: "WL-P08", description: "claimedSubstrate SIMULATION_ONLY", reseal: true, build: tamper(3, (s) => { s.claimedSubstrate = "SIMULATION_ONLY"; }) },
  { id: "WL-P09", description: "canOverrideCpuGate true", reseal: true, build: tamper(0, (s) => { s.canOverrideCpuGate = true; }) },
  { id: "WL-P10", description: "virtualSiliconEvidenceOnly false", reseal: true, build: tamper(1, (s) => { s.virtualSiliconEvidenceOnly = false; }) },
  { id: "WL-P11", description: "non-deterministic oracle", reseal: true, build: tamper(2, (s) => { nested(s, "verificationOracleSpec").deterministicRequired = false; }) },
  { id: "WL-P12", description: "oracle mode not exact_sha256_parity", reseal: true, build: tamper(3, (s) => { nested(s, "verificationOracleSpec").mode = "approximate_tolerance"; }) },
  { id: "WL-P13", description: "non-zero conservation residual allowed", reseal: true, build: tamper(0, (s) => { nested(s, "costBudget").requireZeroConservationResidual = false; }) },
  { id: "WL-P14", description: "minWorkers greater than maxWorkers", reseal: true, build: tamper(1, (s) => { nested(s, "declaredPartitionBounds").minWorkers = 32; nested(s, "declaredPartitionBounds").maxWorkers = 4; }) },
  { id: "WL-P15", description: "maxWorkers above limit", reseal: true, build: tamper(2, (s) => { nested(s, "declaredPartitionBounds").maxWorkers = 4096; }) },
  { id: "WL-P16", description: "minWorkers zero", reseal: true, build: tamper(3, (s) => { nested(s, "declaredPartitionBounds").minWorkers = 0; }) },
  { id: "WL-P17", description: "fractional worker bound", reseal: true, build: tamper(0, (s) => { nested(s, "declaredPartitionBounds").maxWorkers = 4.5; }) },
  { id: "WL-P18", description: "problemSize zero", reseal: true, build: tamper(1, (s) => { s.problemSize = 0; }) },
  { id: "WL-P19", description: "problemSize negative", reseal: true, build: tamper(2, (s) => { s.problemSize = -65536; }) },
  { id: "WL-P20", description: "problemSize above limit", reseal: true, build: tamper(3, (s) => { s.problemSize = 2_097_152; }) },
  { id: "WL-P21", description: "problemSize fractional", reseal: true, build: tamper(0, (s) => { s.problemSize = 1024.5; }) },
  {
    id: "WL-P22",
    description: "forged payload digest (problemSize altered after sealing)",
    reseal: false,
    build: tamper(1, (s) => { s.problemSize = 262_144; }, false),
  },
  {
    id: "WL-P23",
    description: "forged payload digest (random-looking hex)",
    reseal: false,
    build: tamper(2, (s) => { s.payloadDigestSha256 = "f".repeat(64); }, false),
  },
  { id: "WL-P24", description: "payload digest missing", reseal: false, build: tamper(3, (s) => { delete s.payloadDigestSha256; }, false) },
  { id: "WL-P25", description: "empty tenantId", reseal: true, build: tamper(0, (s) => { s.tenantId = ""; }) },
  { id: "WL-P26", description: "blank acquiringAgentId", reseal: true, build: tamper(1, (s) => { s.acquiringAgentId = "   "; }) },
  { id: "WL-P27", description: "missing workloadId", reseal: true, build: tamper(2, (s) => { delete s.workloadId; }) },
  { id: "WL-P28", description: "missing tenant isolation", reseal: true, build: tamper(3, (s) => { delete s.tenantIsolation; }) },
  { id: "WL-P29", description: "cross-tenant isolation declared", reseal: true, build: tamper(0, (s) => { s.tenantIsolation = "CROSS_TENANT"; }) },
  { id: "WL-P30", description: "achieved-savings claim injection", reseal: true, build: tamper(1, (s) => { s.achievedSavingsPct = 42; }) },
  { id: "WL-P31", description: "claimedAchievedSavings true injection", reseal: true, build: tamper(2, (s) => { s.claimedAchievedSavings = true; }) },
  { id: "WL-P32", description: "unverified external performance claim injection", reseal: true, build: tamper(3, (s) => { s.unverifiedExternalPerformanceClaim = "3.1x faster than vendor baseline"; }) },
  { id: "WL-P33", description: "unsupported acquisition channel", reseal: true, build: tamper(0, (s) => { s.acquisitionChannel = "anonymous_upload"; }) },
  { id: "WL-P34", description: "unsupported workload kind", reseal: true, build: tamper(1, (s) => { s.workloadKind = "gpu_tensor_matmul"; }) },
  { id: "WL-P35", description: "non-positive cost budget", reseal: true, build: tamper(2, (s) => { nested(s, "costBudget").maxComputeMs = 0; }) },
  { id: "WL-P36", description: "unknown top-level field", reseal: true, build: tamper(3, (s) => { s.priorityBoost = true; }) },
  { id: "WL-P37", description: "submission is null", reseal: false, build: () => null },
  { id: "WL-P38", description: "submission is an array", reseal: false, build: () => [] },
  { id: "WL-P39", description: "submission is a string", reseal: false, build: () => "CPU_LIVE" },
]);

export function runM348AdversarialProbes(): M348AdversarialProbe[] {
  return PROBE_SPECS.map((spec) => {
    const result = admitAgentAcquiredWorkload(spec.build());
    return {
      probeId: spec.id,
      description: spec.description,
      rejectedFailClosed: result.admitted === false && result.decision === "REJECTED_FAIL_CLOSED" && result.rejectionCodes.length > 0,
      receiptIssued: result.receipt !== null,
      rejectionCodes: result.rejectionCodes,
    };
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M348ReferenceAdmission {
  readonly workloadId: string;
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly workloadKind: M348WorkloadKind;
  readonly admitted: boolean;
  readonly payloadDigestSha256: string;
  readonly payloadDigestRecomputed: boolean;
  readonly intakeReceiptSha256: string | null;
  readonly receiptVerified: boolean;
  readonly rejectionCodes: readonly M348RejectionCode[];
}

export function admitM348ReferenceBatch(): M348ReferenceAdmission[] {
  return M348_REFERENCE_WORKLOAD_SUBMISSIONS.map((submission) => {
    const result = admitAgentAcquiredWorkload(submission);
    return {
      workloadId: submission.workloadId,
      acquisitionChannel: submission.acquisitionChannel,
      workloadKind: submission.workloadKind,
      admitted: result.admitted,
      payloadDigestSha256: submission.payloadDigestSha256,
      payloadDigestRecomputed: computeM348PayloadDigest(submission) === submission.payloadDigestSha256,
      intakeReceiptSha256: result.receipt ? result.receipt.intakeReceiptSha256 : null,
      receiptVerified: result.receipt ? verifyM348IntakeReceipt(result.receipt) : false,
      rejectionCodes: result.rejectionCodes,
    };
  });
}

export function buildM348AgentWorkloadIntakeManifest() {
  const referenceAdmissions = admitM348ReferenceBatch();
  const probes = runM348AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed && !p.receiptIssued).length;
  const admittedCount = referenceAdmissions.filter((a) => a.admitted && a.receiptVerified).length;
  const payload = {
    contract: M348_CONTRACT,
    receiptContract: M348_RECEIPT_CONTRACT,
    milestone: M348_MILESTONE,
    prPosition: M348_PR_POSITION,
    sequence: M348_SEQUENCE,
    upstreamFabric: M348_UPSTREAM_FABRIC,
    valueDefinition: M348_VALUE_DEFINITION,
    loopStages: M348_LOOP_STAGES,
    newFiles: M348_NEW_FILES,
    limits: M348_LIMITS,
    acquisitionChannels: M348_ACQUISITION_CHANNELS,
    workloadKinds: M348_WORKLOAD_KINDS,
    referenceSubmissions: M348_REFERENCE_WORKLOAD_SUBMISSIONS,
    referenceAdmissions,
    referenceSubmissionCount: M348_REFERENCE_WORKLOAD_SUBMISSIONS.length,
    referenceAdmittedCount: admittedCount,
    allReferenceSubmissionsAdmitted: admittedCount === M348_REFERENCE_WORKLOAD_SUBMISSIONS.length,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 20 && rejected === probes.length,
    admissionIsIntakeOnly: true as const,
    executesWorkload: false as const,
    substrateStatus: M348_HONESTY.substrateStatus,
    gpuTpuStatus: M348_HONESTY.gpuTpuStatus,
    virtualSiliconStatus: M348_HONESTY.virtualSiliconStatus,
    physicalChipStatus: M348_HONESTY.physicalChipStatus,
    acquisitionGateStatus: M348_HONESTY.acquisitionGateStatus,
    customerSavingsStatus: M348_HONESTY.customerSavingsStatus,
    physicalBoardStatus: M348_HONESTY.physicalBoardStatus,
    autoMergeAllowed: M348_HONESTY.autoMergeAllowed,
    honesty: M348_HONESTY,
    honestyFooter: M348_HONESTY_FOOTER,
  };
  return { ...payload, m348AgentWorkloadIntakeManifestSha256: canonicalSha256(payload) };
}
