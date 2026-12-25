/**
 * M351 Independent Workload Verification Oracle & Determinism Harness
 * (PR 4 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * An independent CPU_LIVE verification oracle that decides whether a candidate distributed
 * execution strategy's result counts as "verified useful computation" in
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * The oracle owns its own single-threaded deterministic reference kernels for the four
 * canonical agent-acquired workload kinds (partitioned_reduction, stride_memory_kernel,
 * iterative_barrier_stencil, pipeline_transform). Each kernel produces an exact canonical
 * SHA-256 reference digest and an exact output element count. A candidate result is
 * VERIFIED_USEFUL_COMPUTATION only when every fail-closed check passes:
 *   1. exact SHA-256 output parity with the independent reference,
 *   2. exact output element-count match (silent truncation / padding),
 *   3. finite numeric sanity (NaN, Infinity, -Infinity, negative counts),
 *   4. exact 5-term M328 cost conservation (residual === 0, recomputed by the live M328 ledger),
 *   5. substrate honesty (CPU_LIVE only; Virtual Silicon evidence-only; no override),
 *   6. replay determinism (two independent reference replays, identical digests),
 *   7. certificate integrity (content-addressed oracle certificate recomputed).
 * Otherwise the verdict is REJECTED_UNVERIFIED with explicit reason codes and
 * verifiedUsefulComputationUnits = 0, so an unverified run can never inflate Value.
 *
 * Independent mergeability: imports only the merged M328 ledger from origin/main. The open
 * M348/M349/M350 modules are referenced by identifier only and never imported.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. Physical chip NOT_ESTABLISHED. Reference workloads are
 * EXAMPLE_REFERENCE values, not customer measurements. Pure and deterministic apart from the
 * CPU_LIVE kernel execution itself: no clock, no randomness, no network I/O.
 */
import { createHash } from "node:crypto";
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  evaluateFabricValueEntry,
  sha256Hex as m328Sha256Hex,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";

export const M351_CONTRACT = "aethel.agent-workload-loop.m351-workload-verification-oracle/1" as const;
export const M351_CERTIFICATE_CONTRACT = "aethel.agent-workload-loop.m351-oracle-certificate/1" as const;
export const M351_MILESTONE = "M351" as const;
export const M351_PR_POSITION = "PR 4 of 20" as const;
export const M351_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M351_LOOP_STAGE = "INDEPENDENT_WORKLOAD_VERIFICATION_ORACLE" as const;
export const M351_UPSTREAM_STAGES =
  "M348 Agent-Acquired Distributed Workload Intake, M349 CPU_LIVE Constraint Discovery Probe and M350 Computational Constraint Graph (referenced by identifier only; not imported)" as const;
export const M351_VALUE_DEFINITION = M328_FORMULA;
export const M351_REFERENCE_LABEL = "EXAMPLE_REFERENCE_CPU_LIVE_ORACLE_WORKLOAD" as const;
export const M351_COST_UNIT = "INTEGER_MICRO_COST_UNITS" as const;
export const M351_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts",
  "scripts/check-m351-workload-verification-oracle.ts",
]);

export const M351_HONESTY = Object.freeze({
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
  measurementLabel: "REFERENCE_ORACLE_WORKLOAD_NOT_CUSTOMER_DATA",
} as const);

export type M351HonestyBlock = typeof M351_HONESTY;

export const M351_HONESTY_FOOTER =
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

// ---------------------------------------------------------------------------
// Canonical workload catalogue
// ---------------------------------------------------------------------------

export type M351WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export const M351_WORKLOAD_KINDS: readonly M351WorkloadKind[] = Object.freeze([
  "partitioned_reduction",
  "stride_memory_kernel",
  "iterative_barrier_stencil",
  "pipeline_transform",
]);

export interface M351CanonicalWorkload {
  readonly workloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly referenceSeed: string;
  readonly problemSize: number;
  readonly parameter: number;
  readonly referenceCostBreakdown: FabricCostBreakdown;
  readonly referenceLabel: typeof M351_REFERENCE_LABEL;
}

/** Identifiers match the canonical agent-acquired reference workloads by identifier only. */
export const M351_CANONICAL_WORKLOADS: readonly M351CanonicalWorkload[] = Object.freeze([
  Object.freeze({
    workloadId: "wl-agent-reduction-bucket-262144",
    workloadKind: "partitioned_reduction",
    referenceSeed: "seed-reduction-0x5eed0001",
    problemSize: 262_144,
    parameter: 64,
    referenceCostBreakdown: Object.freeze({
      computeCostUnits: 6400,
      memoryCostUnits: 1600,
      networkCostUnits: 800,
      coordinationCostUnits: 800,
      overheadCostUnits: 400,
    }),
    referenceLabel: M351_REFERENCE_LABEL,
  }),
  Object.freeze({
    workloadId: "wl-market-stride-gather-131072",
    workloadKind: "stride_memory_kernel",
    referenceSeed: "seed-stride-0x5eed0002",
    problemSize: 131_072,
    parameter: 4099,
    referenceCostBreakdown: Object.freeze({
      computeCostUnits: 1600,
      memoryCostUnits: 5600,
      networkCostUnits: 800,
      coordinationCostUnits: 1200,
      overheadCostUnits: 800,
    }),
    referenceLabel: M351_REFERENCE_LABEL,
  }),
  Object.freeze({
    workloadId: "wl-partner-barrier-stencil-65536",
    workloadKind: "iterative_barrier_stencil",
    referenceSeed: "seed-stencil-0x5eed0003",
    problemSize: 65_536,
    parameter: 12,
    referenceCostBreakdown: Object.freeze({
      computeCostUnits: 1200,
      memoryCostUnits: 1600,
      networkCostUnits: 800,
      coordinationCostUnits: 5200,
      overheadCostUnits: 1200,
    }),
    referenceLabel: M351_REFERENCE_LABEL,
  }),
  Object.freeze({
    workloadId: "wl-workspace-a-pipeline-transform-98304",
    workloadKind: "pipeline_transform",
    referenceSeed: "seed-pipeline-0x5eed0004",
    problemSize: 98_304,
    parameter: 3,
    referenceCostBreakdown: Object.freeze({
      computeCostUnits: 1600,
      memoryCostUnits: 2000,
      networkCostUnits: 4000,
      coordinationCostUnits: 1200,
      overheadCostUnits: 1200,
    }),
    referenceLabel: M351_REFERENCE_LABEL,
  }),
] as const);

export function findM351CanonicalWorkload(workloadId: unknown): M351CanonicalWorkload | null {
  if (typeof workloadId !== "string") return null;
  for (const w of M351_CANONICAL_WORKLOADS) if (w.workloadId === workloadId) return w;
  return null;
}

// ---------------------------------------------------------------------------
// Independent single-threaded deterministic reference kernels (CPU_LIVE, integer-exact)
// ---------------------------------------------------------------------------

function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}

function splitmix32(state: number): number {
  let z = (state + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
  return (z ^ (z >>> 15)) >>> 0;
}

function generateInput(n: number, seedText: string): Uint32Array {
  const out = new Uint32Array(n);
  let s = fnv1a32("m351-oracle-input|" + seedText);
  for (let i = 0; i < n; i++) {
    s = (s + 0x9e3779b9) >>> 0;
    out[i] = splitmix32(s ^ Math.imul(i + 1, 0x85ebca6b));
  }
  return out;
}

function avalanche(x: number): number {
  let z = x >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x7feb352d) >>> 0;
  z = Math.imul(z ^ (z >>> 15), 0x846ca68b) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

/** partitioned_reduction: per-bucket wrapping sum and xor over mixed input words. Parameter = bucket count. */
function kernelPartitionedReduction(input: Uint32Array, buckets: number): Uint32Array {
  const out = new Uint32Array(buckets * 2);
  const n = input.length;
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor((b * n) / buckets);
    const end = Math.floor(((b + 1) * n) / buckets);
    let sum = 0;
    let xor = 0;
    for (let i = start; i < end; i++) {
      const m = avalanche(input[i] ^ Math.imul(i + 1, 0x9e3779b1));
      sum = (sum + m) >>> 0;
      xor = (xor ^ m) >>> 0;
    }
    out[2 * b] = sum;
    out[2 * b + 1] = xor;
  }
  return out;
}

/** stride_memory_kernel: strided gather (stride coprime to n) with index-dependent mixing. Parameter = stride. */
function kernelStrideMemory(input: Uint32Array, stride: number): Uint32Array {
  const n = input.length;
  const out = new Uint32Array(n);
  for (let k = 0; k < n; k++) {
    const idx = (k * stride) % n;
    out[k] = avalanche((input[idx] + Math.imul(k + 1, 0x27d4eb2f)) >>> 0);
  }
  return out;
}

/** iterative_barrier_stencil: periodic 3-point stencil iterated for a fixed number of sweeps. Parameter = sweeps. */
function kernelIterativeStencil(input: Uint32Array, sweeps: number): Uint32Array {
  const n = input.length;
  let cur = Uint32Array.from(input);
  let next = new Uint32Array(n);
  for (let s = 0; s < sweeps; s++) {
    for (let i = 0; i < n; i++) {
      const left = cur[(i + n - 1) % n];
      const right = cur[(i + 1) % n];
      next[i] = (Math.imul(cur[i], 2) + left + right + Math.imul(s + 1, 0x165667b1)) >>> 0;
    }
    const tmp = cur;
    cur = next;
    next = tmp;
  }
  return cur;
}

/** pipeline_transform: three ordered stages (affine mix, rotate-xor with predecessor, running prefix mix). */
function kernelPipelineTransform(input: Uint32Array, stages: number): Uint32Array {
  const n = input.length;
  let cur = Uint32Array.from(input);
  for (let stage = 0; stage < stages; stage++) {
    const next = new Uint32Array(n);
    if (stage % 3 === 0) {
      for (let i = 0; i < n; i++) next[i] = avalanche(Math.imul(cur[i], 0x01000193) + i);
    } else if (stage % 3 === 1) {
      for (let i = 0; i < n; i++) {
        const v = cur[i];
        const rot = ((v << 13) | (v >>> 19)) >>> 0;
        next[i] = (rot ^ cur[(i + n - 1) % n] ^ 0x5bd1e995) >>> 0;
      }
    } else {
      let acc = 0x811c9dc5;
      for (let i = 0; i < n; i++) {
        acc = Math.imul(acc ^ cur[i], 0x01000193) >>> 0;
        next[i] = acc;
      }
    }
    cur = next;
  }
  return cur;
}

function runKernel(w: M351CanonicalWorkload): Uint32Array {
  const input = generateInput(w.problemSize, w.referenceSeed + "|" + w.workloadId);
  switch (w.workloadKind) {
    case "partitioned_reduction":
      return kernelPartitionedReduction(input, w.parameter);
    case "stride_memory_kernel":
      return kernelStrideMemory(input, w.parameter);
    case "iterative_barrier_stencil":
      return kernelIterativeStencil(input, w.parameter);
    case "pipeline_transform":
      return kernelPipelineTransform(input, w.parameter);
  }
}

/**
 * Canonical output encoding: header (contract tag, kind, workload id, element count) followed by
 * each output element as 4 explicit little-endian bytes, so the digest is platform-independent.
 */
export function digestM351Output(kind: M351WorkloadKind, workloadId: string, output: ArrayLike<number>): string {
  const n = output.length;
  const header = Buffer.from("m351-oracle-output|" + kind + "|" + workloadId + "|" + n + "|", "utf8");
  const body = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) body.writeUInt32LE(output[i] >>> 0, i * 4);
  return createHash("sha256").update(header).update(body).digest("hex");
}

export interface M351ReferenceExecution {
  readonly workloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly substrate: "CPU_LIVE";
  readonly executionMode: "SINGLE_THREADED_IN_PROCESS_REFERENCE";
  readonly referenceOutputDigestSha256: string;
  readonly referenceOutputElementCount: number;
  readonly output: Uint32Array;
}

/** Executes the independent reference kernel once on CPU_LIVE. */
export function executeM351ReferenceKernel(workloadId: string): M351ReferenceExecution {
  const w = findM351CanonicalWorkload(workloadId);
  if (!w) throw new Error("M351 unknown canonical workload: " + workloadId);
  const output = runKernel(w);
  return {
    workloadId: w.workloadId,
    workloadKind: w.workloadKind,
    substrate: "CPU_LIVE",
    executionMode: "SINGLE_THREADED_IN_PROCESS_REFERENCE",
    referenceOutputDigestSha256: digestM351Output(w.workloadKind, w.workloadId, output),
    referenceOutputElementCount: output.length,
    output,
  };
}

export interface M351ReplayDeterminism {
  readonly workloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly replayDigestsSha256: readonly [string, string];
  readonly replayElementCounts: readonly [number, number];
  readonly replayDeterministic: boolean;
  readonly referenceOutputDigestSha256: string;
  readonly referenceOutputElementCount: number;
}

/** Two independent reference replays; deterministic only if digests and element counts are identical. */
export function checkM351ReplayDeterminism(workloadId: string): M351ReplayDeterminism {
  const a = executeM351ReferenceKernel(workloadId);
  const b = executeM351ReferenceKernel(workloadId);
  const deterministic =
    a.referenceOutputDigestSha256 === b.referenceOutputDigestSha256 &&
    a.referenceOutputElementCount === b.referenceOutputElementCount &&
    a.output.length === b.output.length &&
    a.output.every((v, i) => v === b.output[i]);
  return {
    workloadId: a.workloadId,
    workloadKind: a.workloadKind,
    replayDigestsSha256: [a.referenceOutputDigestSha256, b.referenceOutputDigestSha256],
    replayElementCounts: [a.referenceOutputElementCount, b.referenceOutputElementCount],
    replayDeterministic: deterministic,
    referenceOutputDigestSha256: a.referenceOutputDigestSha256,
    referenceOutputElementCount: a.referenceOutputElementCount,
  };
}

// ---------------------------------------------------------------------------
// Candidate execution result + oracle certificate
// ---------------------------------------------------------------------------

export interface CandidateExecutionResult {
  readonly candidateId: string;
  readonly workloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly strategyId: string;
  readonly substrate: string;
  readonly virtualSiliconEvidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly candidateOutputDigestSha256: string;
  readonly candidateOutputElementCount: number;
  /** Optional materialized output; when present it is checked element-by-element for finiteness and re-digested. */
  readonly candidateOutputValues?: readonly number[];
  readonly costBreakdown: FabricCostBreakdown;
  readonly declaredTotalCostUnits: number;
  /** Optional self-reported useful-computation claim; never trusted by the oracle. */
  readonly claimedVerifiedUsefulComputationUnits?: number;
  readonly certificateDigestSha256: string;
}

export function computeM351CertificateDigest(candidate: unknown): string {
  const c = isRecord(candidate) ? candidate : {};
  return canonicalSha256({
    certificateContract: M351_CERTIFICATE_CONTRACT,
    candidateId: c.candidateId ?? null,
    workloadId: c.workloadId ?? null,
    workloadKind: c.workloadKind ?? null,
    strategyId: c.strategyId ?? null,
    substrate: c.substrate ?? null,
    virtualSiliconEvidenceOnly: c.virtualSiliconEvidenceOnly ?? null,
    canOverrideCpuGate: c.canOverrideCpuGate ?? null,
    candidateOutputDigestSha256: c.candidateOutputDigestSha256 ?? null,
    candidateOutputElementCount: c.candidateOutputElementCount ?? null,
    costBreakdown: c.costBreakdown ?? null,
    declaredTotalCostUnits: c.declaredTotalCostUnits ?? null,
  });
}

/** Builds an honest candidate from the independent reference execution (used for reference verification). */
export function buildM351ReferenceCandidate(
  workloadId: string,
  strategyId: string,
  includeOutputValues: boolean,
): CandidateExecutionResult {
  const w = findM351CanonicalWorkload(workloadId);
  if (!w) throw new Error("M351 unknown canonical workload: " + workloadId);
  const ref = executeM351ReferenceKernel(workloadId);
  const total = sumFabricCostBreakdown(w.referenceCostBreakdown);
  const body: Record<string, unknown> = {
    candidateId: "m351-candidate-" + w.workloadKind + "-" + strategyId,
    workloadId: w.workloadId,
    workloadKind: w.workloadKind,
    strategyId,
    substrate: "CPU_LIVE",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    candidateOutputDigestSha256: ref.referenceOutputDigestSha256,
    candidateOutputElementCount: ref.referenceOutputElementCount,
    costBreakdown: { ...w.referenceCostBreakdown },
    declaredTotalCostUnits: total,
  };
  const candidate: Record<string, unknown> = { ...body, certificateDigestSha256: computeM351CertificateDigest(body) };
  if (includeOutputValues) candidate.candidateOutputValues = Array.from(ref.output);
  return candidate as unknown as CandidateExecutionResult;
}

// ---------------------------------------------------------------------------
// Oracle verification (fail-closed)
// ---------------------------------------------------------------------------

export type M351OracleReasonCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_MISSING_IDENTIFIER"
  | "REJECTED_UNKNOWN_WORKLOAD"
  | "REJECTED_WORKLOAD_KIND_MISMATCH"
  | "REJECTED_OUTPUT_DIGEST_MALFORMED"
  | "REJECTED_OUTPUT_DIGEST_MISMATCH"
  | "REJECTED_OUTPUT_VALUES_DIGEST_MISMATCH"
  | "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH"
  | "REJECTED_OUTPUT_VALUES_LENGTH_MISMATCH"
  | "REJECTED_NEGATIVE_OUTPUT_COUNT"
  | "REJECTED_NON_INTEGER_OUTPUT_COUNT"
  | "REJECTED_NON_FINITE_OUTPUT_COUNT"
  | "REJECTED_NON_FINITE_OUTPUT_VALUE"
  | "REJECTED_NON_FINITE_CLAIMED_COMPUTATION"
  | "REJECTED_NEGATIVE_CLAIMED_COMPUTATION"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_CONSERVATION_MISMATCH"
  | "REJECTED_M328_LEDGER_REJECTED"
  | "REJECTED_SUBSTRATE_NOT_CPU_LIVE"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_REPLAY_NONDETERMINISTIC"
  | "REJECTED_CERTIFICATE_MISSING"
  | "REJECTED_CERTIFICATE_DIGEST_MISMATCH";

export type M351OracleVerdict = "VERIFIED_USEFUL_COMPUTATION" | "REJECTED_UNVERIFIED";

export interface M351OracleChecks {
  readonly digestParity: boolean;
  readonly elementCountMatch: boolean;
  readonly finiteNumericSanity: boolean;
  readonly costConservation: boolean;
  readonly substrateHonesty: boolean;
  readonly replayDeterministic: boolean;
  readonly certificateIntegrity: boolean;
}

export interface M351OracleVerification {
  readonly oracleContract: typeof M351_CONTRACT;
  readonly candidateId: string | null;
  readonly workloadId: string | null;
  readonly workloadKind: string | null;
  readonly strategyId: string | null;
  readonly verdict: M351OracleVerdict;
  readonly reasonCodes: readonly M351OracleReasonCode[];
  readonly checks: M351OracleChecks;
  readonly referenceOutputDigestSha256: string | null;
  readonly candidateOutputDigestSha256: string | null;
  readonly referenceOutputElementCount: number | null;
  readonly candidateOutputElementCount: number | null;
  readonly replayDigestsSha256: readonly string[];
  readonly conservationResidual: number | null;
  readonly m328LedgerAccepted: boolean;
  readonly m328RejectionCodes: readonly string[];
  readonly totalCostUnits: number | null;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedSystemValue: number;
  readonly claimedVerifiedUsefulComputationUnits: number | null;
  readonly claimedUnitsHonored: false;
  readonly substrate: "CPU_LIVE";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly verificationSha256: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const FABRICATED_SUBSTRATE = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|CHIP|SILICON|BOARD|ACCELERATOR)/i;
const COST_KEYS = [
  "computeCostUnits",
  "memoryCostUnits",
  "networkCostUnits",
  "coordinationCostUnits",
  "overheadCostUnits",
] as const;

function addReason(codes: M351OracleReasonCode[], code: M351OracleReasonCode): void {
  if (!codes.includes(code)) codes.push(code);
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

/**
 * Independent fail-closed oracle. The candidate's own claims (including any claimed useful
 * computation) are never trusted: verified units are derived only from the oracle reference.
 */
export function verifyCandidateExecutionResult(input: unknown): M351OracleVerification {
  const reasons: M351OracleReasonCode[] = [];
  const c = isRecord(input) ? input : null;
  if (!c) addReason(reasons, "REJECTED_MALFORMED_INPUT");
  const rec: Record<string, unknown> = c ?? {};

  const candidateId = str(rec.candidateId);
  const workloadId = str(rec.workloadId);
  const workloadKind = str(rec.workloadKind);
  const strategyId = str(rec.strategyId);
  if (!candidateId || candidateId.trim() === "" || !workloadId || !strategyId || strategyId.trim() === "") {
    addReason(reasons, "REJECTED_MISSING_IDENTIFIER");
  }

  // Reference (two independent replays)
  const workload = findM351CanonicalWorkload(workloadId);
  let replay: M351ReplayDeterminism | null = null;
  let reference: M351ReferenceExecution | null = null;
  if (!workload) {
    addReason(reasons, "REJECTED_UNKNOWN_WORKLOAD");
  } else {
    if (workloadKind !== workload.workloadKind) addReason(reasons, "REJECTED_WORKLOAD_KIND_MISMATCH");
    replay = checkM351ReplayDeterminism(workload.workloadId);
    reference = executeM351ReferenceKernel(workload.workloadId);
    if (!replay.replayDeterministic || replay.referenceOutputDigestSha256 !== reference.referenceOutputDigestSha256) {
      addReason(reasons, "REJECTED_REPLAY_NONDETERMINISTIC");
    }
  }
  const replayDeterministic = replay !== null && !reasons.includes("REJECTED_REPLAY_NONDETERMINISTIC");

  // 1. Digest parity
  const candDigest = rec.candidateOutputDigestSha256;
  let digestParity = false;
  if (typeof candDigest !== "string" || !HEX64.test(candDigest)) {
    addReason(reasons, "REJECTED_OUTPUT_DIGEST_MALFORMED");
  } else if (reference && candDigest !== reference.referenceOutputDigestSha256) {
    addReason(reasons, "REJECTED_OUTPUT_DIGEST_MISMATCH");
  } else if (reference) {
    digestParity = true;
  }

  // 2. Element count
  const candCount = rec.candidateOutputElementCount;
  let elementCountMatch = false;
  let countSane = true;
  if (typeof candCount !== "number" || !Number.isFinite(candCount)) {
    addReason(reasons, "REJECTED_NON_FINITE_OUTPUT_COUNT");
    countSane = false;
  } else if (candCount < 0) {
    addReason(reasons, "REJECTED_NEGATIVE_OUTPUT_COUNT");
    countSane = false;
  } else if (!Number.isSafeInteger(candCount)) {
    addReason(reasons, "REJECTED_NON_INTEGER_OUTPUT_COUNT");
    countSane = false;
  }
  if (countSane && reference) {
    if (candCount !== reference.referenceOutputElementCount) addReason(reasons, "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH");
    else elementCountMatch = true;
  }

  // 3. Finite numeric sanity (+ optional materialized output re-digest)
  let finiteOk = countSane;
  const values = rec.candidateOutputValues;
  if (values !== undefined) {
    if (!Array.isArray(values)) {
      addReason(reasons, "REJECTED_MALFORMED_INPUT");
      finiteOk = false;
    } else {
      let allFinite = true;
      let allUint32 = true;
      for (const v of values as unknown[]) {
        if (typeof v !== "number" || !Number.isFinite(v)) {
          allFinite = false;
        } else if (!Number.isInteger(v) || v < 0 || v > 0xffffffff) {
          allUint32 = false;
        }
      }
      if (!allFinite) {
        addReason(reasons, "REJECTED_NON_FINITE_OUTPUT_VALUE");
        finiteOk = false;
      }
      if (typeof candCount === "number" && values.length !== candCount) {
        addReason(reasons, "REJECTED_OUTPUT_VALUES_LENGTH_MISMATCH");
        elementCountMatch = false;
      }
      if (reference && values.length !== reference.referenceOutputElementCount) {
        addReason(reasons, "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH");
        elementCountMatch = false;
      }
      if (allFinite && allUint32 && workload) {
        const redigest = digestM351Output(workload.workloadKind, workload.workloadId, values as number[]);
        if (typeof candDigest === "string" && redigest !== candDigest) addReason(reasons, "REJECTED_OUTPUT_VALUES_DIGEST_MISMATCH");
        if (reference && redigest !== reference.referenceOutputDigestSha256) {
          addReason(reasons, "REJECTED_OUTPUT_DIGEST_MISMATCH");
          digestParity = false;
        }
      } else if (allFinite && !allUint32) {
        addReason(reasons, "REJECTED_OUTPUT_VALUES_DIGEST_MISMATCH");
        digestParity = false;
      }
    }
  }
  const claimed = rec.claimedVerifiedUsefulComputationUnits;
  let claimedUnits: number | null = null;
  if (claimed !== undefined) {
    if (typeof claimed !== "number" || !Number.isFinite(claimed)) {
      addReason(reasons, "REJECTED_NON_FINITE_CLAIMED_COMPUTATION");
      finiteOk = false;
    } else {
      claimedUnits = claimed;
      if (claimed < 0) {
        addReason(reasons, "REJECTED_NEGATIVE_CLAIMED_COMPUTATION");
        finiteOk = false;
      }
    }
  }
  const finiteNumericSanity = finiteOk;

  // 4. Exact 5-term M328 cost conservation via the live M328 ledger
  let conservationResidual: number | null = null;
  let m328Accepted = false;
  let m328Codes: string[] = [];
  let totalCostUnits: number | null = null;
  let conservationOk = false;
  const rawCost = rec.costBreakdown;
  const declared = rec.declaredTotalCostUnits;
  if (!isRecord(rawCost)) {
    addReason(reasons, "REJECTED_MALFORMED_COST_BREAKDOWN");
  } else {
    let malformed = false;
    let nonFinite = false;
    let negative = false;
    const vals: number[] = [];
    for (const k of COST_KEYS) {
      const v = rawCost[k];
      if (typeof v !== "number") {
        malformed = true;
        continue;
      }
      if (!Number.isFinite(v)) nonFinite = true;
      else if (v < 0) negative = true;
      vals.push(v);
    }
    if (malformed || vals.length !== 5) addReason(reasons, "REJECTED_MALFORMED_COST_BREAKDOWN");
    if (nonFinite) addReason(reasons, "REJECTED_NON_FINITE_COST");
    if (negative) addReason(reasons, "REJECTED_NEGATIVE_COST");
    if (typeof declared !== "number" || !Number.isFinite(declared)) {
      addReason(reasons, "REJECTED_NON_FINITE_COST");
    } else if (declared < 0) {
      addReason(reasons, "REJECTED_NEGATIVE_COST");
    }
    if (!malformed && vals.length === 5 && !nonFinite) {
      const breakdown: FabricCostBreakdown = {
        computeCostUnits: vals[0],
        memoryCostUnits: vals[1],
        networkCostUnits: vals[2],
        coordinationCostUnits: vals[3],
        overheadCostUnits: vals[4],
      };
      const sum = sumFabricCostBreakdown(breakdown);
      if (typeof declared === "number" && Number.isFinite(declared)) conservationResidual = Math.abs(sum - declared);
      totalCostUnits = sum;
      const placeholderUnits = reference ? reference.referenceOutputElementCount : 1;
      const ledger = evaluateFabricValueEntry({
        entryId: "m351-oracle-" + (candidateId ?? "unknown"),
        workloadId: workloadId ?? "unknown",
        scaleTier: "CELL",
        provenance: "CPU_LIVE",
        verifiedUsefulComputation: placeholderUnits > 0 ? placeholderUnits : 1,
        costBreakdown: breakdown,
        totalCostUnits: declared,
        canOverrideCpuGate: false,
      });
      m328Accepted = ledger.ok;
      if (ledger.ok) {
        if (ledger.entry.conservationResidual !== conservationResidual) conservationResidual = ledger.entry.conservationResidual;
        totalCostUnits = ledger.entry.totalCostUnits;
      } else {
        m328Codes = [...ledger.rejectionCodes];
      }
      conservationOk =
        !negative &&
        conservationResidual === 0 &&
        sum > 0 &&
        m328Accepted &&
        ledger.ok &&
        ledger.entry.conservationResidual === 0;
      if (!conservationOk) {
        if (conservationResidual !== 0 || !(sum > 0)) addReason(reasons, "REJECTED_CONSERVATION_MISMATCH");
        if (!m328Accepted && reasons.every((r) => !r.startsWith("REJECTED_NEGATIVE_COST") && !r.startsWith("REJECTED_NON_FINITE_COST") && r !== "REJECTED_CONSERVATION_MISMATCH")) {
          addReason(reasons, "REJECTED_M328_LEDGER_REJECTED");
        }
      }
    }
  }

  // 5. Substrate honesty
  const substrate = rec.substrate;
  let substrateOk = true;
  if (substrate !== "CPU_LIVE") {
    substrateOk = false;
    if (typeof substrate === "string" && FABRICATED_SUBSTRATE.test(substrate)) addReason(reasons, "REJECTED_FABRICATED_SUBSTRATE");
    addReason(reasons, "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
  }
  if (rec.virtualSiliconEvidenceOnly !== true) {
    substrateOk = false;
    addReason(reasons, "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY");
  }
  if (rec.canOverrideCpuGate !== false) {
    substrateOk = false;
    addReason(reasons, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");
  }

  // 7. Certificate integrity
  const cert = rec.certificateDigestSha256;
  let certOk = false;
  if (typeof cert !== "string" || cert.length === 0) {
    addReason(reasons, "REJECTED_CERTIFICATE_MISSING");
  } else if (cert !== computeM351CertificateDigest(rec)) {
    addReason(reasons, "REJECTED_CERTIFICATE_DIGEST_MISMATCH");
  } else {
    certOk = true;
  }

  const checks: M351OracleChecks = {
    digestParity,
    elementCountMatch,
    finiteNumericSanity,
    costConservation: conservationOk,
    substrateHonesty: substrateOk,
    replayDeterministic,
    certificateIntegrity: certOk,
  };
  const allPass =
    reasons.length === 0 &&
    digestParity &&
    elementCountMatch &&
    finiteNumericSanity &&
    conservationOk &&
    substrateOk &&
    replayDeterministic &&
    certOk &&
    reference !== null &&
    workload !== null &&
    workloadKind === workload.workloadKind;

  const verifiedUnits = allPass && reference ? reference.referenceOutputElementCount : 0;
  const verifiedValue = allPass && totalCostUnits !== null && totalCostUnits > 0 ? verifiedUnits / totalCostUnits : 0;

  const body = {
    oracleContract: M351_CONTRACT,
    candidateId,
    workloadId,
    workloadKind,
    strategyId,
    verdict: (allPass ? "VERIFIED_USEFUL_COMPUTATION" : "REJECTED_UNVERIFIED") as M351OracleVerdict,
    reasonCodes: reasons,
    checks,
    referenceOutputDigestSha256: reference ? reference.referenceOutputDigestSha256 : null,
    candidateOutputDigestSha256: typeof candDigest === "string" ? candDigest : null,
    referenceOutputElementCount: reference ? reference.referenceOutputElementCount : null,
    candidateOutputElementCount: typeof candCount === "number" && Number.isFinite(candCount) ? candCount : null,
    replayDigestsSha256: replay ? [...replay.replayDigestsSha256] : [],
    conservationResidual,
    m328LedgerAccepted: m328Accepted,
    m328RejectionCodes: m328Codes,
    totalCostUnits,
    verifiedUsefulComputationUnits: verifiedUnits,
    verifiedSystemValue: verifiedValue,
    claimedVerifiedUsefulComputationUnits: claimedUnits,
    claimedUnitsHonored: false as const,
    substrate: "CPU_LIVE" as const,
    virtualSiliconEvidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    cpuLiveAlwaysGoverns: true as const,
  };
  return { ...body, verificationSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M351ReferenceVerificationRecord {
  readonly workloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly referenceSeed: string;
  readonly problemSize: number;
  readonly kernelParameter: number;
  readonly referenceOutputDigestSha256: string;
  readonly referenceOutputElementCount: number;
  readonly replayDigestsSha256: readonly [string, string];
  readonly replayDeterministic: boolean;
  readonly verdict: M351OracleVerdict;
  readonly verdictWithMaterializedOutput: M351OracleVerdict;
  readonly conservationResidual: number | null;
  readonly totalCostUnits: number | null;
  readonly verifiedUsefulComputationUnits: number;
  readonly verifiedSystemValue: number;
  readonly verificationSha256: string;
}

export function buildM351ReferenceVerifications(): M351ReferenceVerificationRecord[] {
  const out: M351ReferenceVerificationRecord[] = [];
  for (const w of M351_CANONICAL_WORKLOADS) {
    const replay = checkM351ReplayDeterminism(w.workloadId);
    const digestOnly = verifyCandidateExecutionResult(buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", false));
    const materialized = verifyCandidateExecutionResult(buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", true));
    out.push({
      workloadId: w.workloadId,
      workloadKind: w.workloadKind,
      referenceSeed: w.referenceSeed,
      problemSize: w.problemSize,
      kernelParameter: w.parameter,
      referenceOutputDigestSha256: replay.referenceOutputDigestSha256,
      referenceOutputElementCount: replay.referenceOutputElementCount,
      replayDigestsSha256: replay.replayDigestsSha256,
      replayDeterministic: replay.replayDeterministic,
      verdict: digestOnly.verdict,
      verdictWithMaterializedOutput: materialized.verdict,
      conservationResidual: digestOnly.conservationResidual,
      totalCostUnits: digestOnly.totalCostUnits,
      verifiedUsefulComputationUnits: digestOnly.verifiedUsefulComputationUnits,
      verifiedSystemValue: digestOnly.verifiedSystemValue,
      verificationSha256: digestOnly.verificationSha256,
    });
  }
  return out;
}

export interface M351VerificationOracleManifestBody {
  readonly contract: typeof M351_CONTRACT;
  readonly milestone: typeof M351_MILESTONE;
  readonly prPosition: typeof M351_PR_POSITION;
  readonly sequence: typeof M351_SEQUENCE;
  readonly loopStage: typeof M351_LOOP_STAGE;
  readonly upstreamStages: typeof M351_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: string;
  readonly oracleChecks: readonly string[];
  readonly verdicts: readonly M351OracleVerdict[];
  readonly referenceLabel: typeof M351_REFERENCE_LABEL;
  readonly costUnit: typeof M351_COST_UNIT;
  readonly canonicalWorkloads: readonly M351CanonicalWorkload[];
  readonly referenceVerifications: readonly M351ReferenceVerificationRecord[];
  readonly referenceWorkloadCount: number;
  readonly allReferencesVerified: boolean;
  readonly allReplayDeterministic: boolean;
  readonly allConservationResidualsZero: boolean;
  readonly distinctReferenceDigestCount: number;
  readonly honesty: M351HonestyBlock;
  readonly honestyFooter: typeof M351_HONESTY_FOOTER;
}

export interface M351VerificationOracleManifest extends M351VerificationOracleManifestBody {
  readonly m351VerificationOracleManifestSha256: string;
}

export const M351_ORACLE_CHECKS: readonly string[] = Object.freeze([
  "EXACT_SHA256_OUTPUT_PARITY",
  "EXACT_OUTPUT_ELEMENT_COUNT_MATCH",
  "FINITE_NUMERIC_SANITY",
  "EXACT_5_TERM_M328_COST_CONSERVATION",
  "SUBSTRATE_HONESTY_CPU_LIVE_ONLY",
  "REPLAY_DETERMINISM_TWO_INDEPENDENT_REPLAYS",
  "ORACLE_CERTIFICATE_INTEGRITY",
  "FAIL_CLOSED_VERDICT_ZERO_UNITS_WHEN_UNVERIFIED",
]);

export function buildM351VerificationOracleManifest(): M351VerificationOracleManifest {
  const refs = buildM351ReferenceVerifications();
  const body: M351VerificationOracleManifestBody = {
    contract: M351_CONTRACT,
    milestone: M351_MILESTONE,
    prPosition: M351_PR_POSITION,
    sequence: M351_SEQUENCE,
    loopStage: M351_LOOP_STAGE,
    upstreamStages: M351_UPSTREAM_STAGES,
    newFiles: M351_NEW_FILES,
    formula: M351_VALUE_DEFINITION,
    oracleChecks: M351_ORACLE_CHECKS,
    verdicts: ["VERIFIED_USEFUL_COMPUTATION", "REJECTED_UNVERIFIED"],
    referenceLabel: M351_REFERENCE_LABEL,
    costUnit: M351_COST_UNIT,
    canonicalWorkloads: M351_CANONICAL_WORKLOADS,
    referenceVerifications: refs,
    referenceWorkloadCount: refs.length,
    allReferencesVerified: refs.every(
      (r) => r.verdict === "VERIFIED_USEFUL_COMPUTATION" && r.verdictWithMaterializedOutput === "VERIFIED_USEFUL_COMPUTATION",
    ),
    allReplayDeterministic: refs.every((r) => r.replayDeterministic),
    allConservationResidualsZero: refs.every((r) => r.conservationResidual === 0),
    distinctReferenceDigestCount: new Set(refs.map((r) => r.referenceOutputDigestSha256)).size,
    honesty: M351_HONESTY,
    honestyFooter: M351_HONESTY_FOOTER,
  };
  return { ...body, m351VerificationOracleManifestSha256: canonicalSha256(body) };
}
