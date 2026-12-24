/**
 * M278 - Commercial Workload Intake & 11D Auto-Profiler Engine
 * (aethel.compute-loop.workload-intake-profiler/1). PR 11 of 20 in the
 * M268-M287 sequential rollout; first PR of Pass 2, the Commercial
 * Compute/Silicon end-to-end UI/UX loop (Commercial Entry -> Workspace A ->
 * Workbench B -> Proof -> Acceptance -> Paid conversion -> back to Workspace A).
 *
 * M278 is the intake front door of that loop. It takes a structured
 * Compute/Silicon workload intake descriptor, validates it fail-closed, maps it
 * deterministically into M270's canonical 11D structural vector in [0, 1],
 * queries the live M270 similarity kernel for warm-start versus cold-start
 * routing, and attaches honest substrate-eligibility routing:
 *   - CPU_LIVE                      -> EXECUTABLE_NOW_CPU_LIVE
 *   - VIRTUAL_SILICON_SIMULATION    -> EVIDENCE_ONLY_SIMULATION
 *   - GPU_TPU                       -> REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE (NOT_AVAILABLE)
 *   - PHYSICAL_4D_SCP_BOARD         -> REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE (STUB_ONLY_NEEDS_REAL_BOARD)
 *
 * A warm-start match is only a candidate: no transfer lift is ever claimed and
 * reuse must still be re-verified on CPU_LIVE. No customer savings are
 * measured at intake (UNMEASURED_UNTIL_CUSTOMER_RUN).
 *
 * Imports only verified origin/main exports (M253, M263, M270). Pure
 * computation: no writes, no persistence, no network.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  STRUCTURAL_DIMENSIONS,
  buildWorkloadFingerprintingManifest,
  selectWarmStartCandidate,
  validateStructuralVector,
  verifyWorkloadFingerprintingManifestSeal,
  type StructuralVector11D,
  type WarmStartDecision,
  type WarmStartReason,
} from "../self-advancement/workload-fingerprinting-kernel";

export const M278_CONTRACT = "aethel.compute-loop.workload-intake-profiler/1" as const;
export const M278_MILESTONE = "M278" as const;
export const M278_SCHEMA_VERSION = "m278-workload-intake-manifest-v1" as const;
export const M278_PRIMARY_VERTICAL = "compute-silicon" as const;
export const M278_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M278_PASS = "Pass 2: Commercial Compute/Silicon End-to-End UI/UX Loop" as const;
export const M278_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const EXPECTED_M253_HARNESS_MANIFEST_SHA256 =
  "b65e266b3034608752441a5906f73a69d3c4d5f2489a1205af9b5d54c545ec15" as const;
export const EXPECTED_M263_BASELINE_MANIFEST_SHA256 =
  "31ef3f8e95f86c337264a5c59a9f5dbaef8ff84668f0db7e930c6d4c049b1ff5" as const;
export const EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256 =
  "29ed3f42d630bca1f23f448682a3c2a66c1e1dd45434f11cc7333cfe1217dfcb" as const;

// ---------------------------------------------------------------------------
// Commercial workload intake schema
// ---------------------------------------------------------------------------

export type RequestedSubstrate = "CPU_LIVE" | "GPU_TPU" | "PHYSICAL_4D_SCP_BOARD" | "VIRTUAL_SILICON_SIMULATION";

export const REQUESTED_SUBSTRATES: readonly RequestedSubstrate[] = Object.freeze([
  "CPU_LIVE",
  "GPU_TPU",
  "PHYSICAL_4D_SCP_BOARD",
  "VIRTUAL_SILICON_SIMULATION",
]);

export type PrecisionBits = 8 | 16 | 32 | 64;

export const VALID_PRECISION_BITS: readonly PrecisionBits[] = Object.freeze([8, 16, 32, 64]);

export interface WorkloadIntakeRequest {
  readonly intakeId: string;
  readonly tenantId: string;
  /** Strictly "compute-silicon" at this front door; other verticals are kept separate. */
  readonly vertical: string;
  readonly workloadName: string;
  readonly kernelFamily: string;
  readonly arithmeticIntensityFlopsPerByte: number;
  readonly workingSetMb: number;
  /** Working-set reuse in cache, [0, 1]. */
  readonly cacheReuseFactor: number;
  readonly interconnectFanout: number;
  /** Fraction of steps that hit a synchronization barrier, [0, 1]. */
  readonly syncBarrierFrequency: number;
  /** [0, 1]. */
  readonly branchDivergenceRatio: number;
  /** [0, 1]. */
  readonly tensorRegularityScore: number;
  readonly pipelineStages: number;
  readonly precisionBits: PrecisionBits;
  readonly tailLatencySloMs: number;
  readonly requestedSubstrate: RequestedSubstrate;
  /** Optional: every non-null value is an unmeasured savings claim and is rejected. */
  readonly claimedCustomerSavingsPct?: number | null;
}

export type IntakeRejectionCode =
  | "INVALID_INTAKE_SHAPE_REJECTED"
  | "MISSING_REQUIRED_IDENTITY_REJECTED"
  | "VERTICAL_SEPARATION_VIOLATION_REJECTED"
  | "INVALID_INTAKE_METRICS_REJECTED"
  | "INVALID_PRECISION_REJECTED"
  | "INVALID_REQUESTED_SUBSTRATE_REJECTED"
  | "UNMEASURED_SAVINGS_CLAIM_REJECTED"
  | "PROFILED_VECTOR_INVALID_REJECTED";

// ---------------------------------------------------------------------------
// Deterministic commercial -> M270 11D mapping
// ---------------------------------------------------------------------------

export interface MappingRule {
  readonly dimension: (typeof STRUCTURAL_DIMENSIONS)[number];
  readonly rule: string;
}

/** Documented M253 normalization bounds reused for log scaling. */
export const MAPPING_BOUNDS = Object.freeze({
  arithmeticIntensityFlopsPerByteMax: 1024,
  workingSetBytesMax: 1_099_511_627_776,
  interconnectFanoutMax: 1024,
  pipelineStagesMax: 1_048_576,
  tailLatencySloMsMax: 10_000,
});

export const COMMERCIAL_TO_STRUCTURAL_MAPPING: readonly MappingRule[] = Object.freeze([
  { dimension: "computeIntensity", rule: "logNorm(arithmeticIntensityFlopsPerByte, 1024)" },
  { dimension: "memoryBandwidthPressure", rule: "1 - cacheReuseFactor" },
  { dimension: "cacheReuseLocality", rule: "cacheReuseFactor" },
  { dimension: "interconnectContention", rule: "logNorm(interconnectFanout, 1024)" },
  { dimension: "synchronizationOverhead", rule: "syncBarrierFrequency" },
  { dimension: "controlFlowDivergence", rule: "branchDivergenceRatio" },
  { dimension: "tensorRegularity", rule: "tensorRegularityScore" },
  { dimension: "workingSetFootprint", rule: "logNorm(workingSetMb * 1048576, 1099511627776)" },
  { dimension: "pipelineDepthSensitivity", rule: "logNorm(pipelineStages, 1048576)" },
  { dimension: "numericalPrecisionConstraint", rule: "precisionBits / 64" },
  { dimension: "tailLatencySensitivity", rule: "1 - logNorm(tailLatencySloMs, 10000)" },
] as const);

function round9(x: number): number {
  const r = Math.round(x * 1e9) / 1e9;
  return r === 0 ? 0 : r;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function logNorm(x: number, max: number): number {
  return clamp01(Math.log1p(x) / Math.log1p(max));
}

/** Deterministic mapping of a validated intake into M270's canonical 11D structural vector. */
export function mapIntakeToStructuralVector(req: WorkloadIntakeRequest): StructuralVector11D {
  const b = MAPPING_BOUNDS;
  const v = {
    computeIntensity: logNorm(req.arithmeticIntensityFlopsPerByte, b.arithmeticIntensityFlopsPerByteMax),
    memoryBandwidthPressure: 1 - req.cacheReuseFactor,
    cacheReuseLocality: req.cacheReuseFactor,
    interconnectContention: logNorm(req.interconnectFanout, b.interconnectFanoutMax),
    synchronizationOverhead: req.syncBarrierFrequency,
    controlFlowDivergence: req.branchDivergenceRatio,
    tensorRegularity: req.tensorRegularityScore,
    workingSetFootprint: logNorm(req.workingSetMb * 1_048_576, b.workingSetBytesMax),
    pipelineDepthSensitivity: logNorm(req.pipelineStages, b.pipelineStagesMax),
    numericalPrecisionConstraint: req.precisionBits / 64,
    tailLatencySensitivity: 1 - logNorm(req.tailLatencySloMs, b.tailLatencySloMsMax),
  };
  const out: Record<string, number> = {};
  for (const d of STRUCTURAL_DIMENSIONS) out[d] = round9(clamp01(v[d]));
  return Object.freeze(out) as StructuralVector11D;
}

// ---------------------------------------------------------------------------
// Honest substrate routing
// ---------------------------------------------------------------------------

export type SubstrateRoutingDecision =
  | "EXECUTABLE_NOW_CPU_LIVE"
  | "EVIDENCE_ONLY_SIMULATION"
  | "REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE";

export type RequestedSubstrateStatus =
  | "CPU_LIVE"
  | "SIMULATION_ONLY"
  | "NOT_AVAILABLE"
  | "STUB_ONLY_NEEDS_REAL_BOARD";

export interface SubstrateRouting {
  readonly requestedSubstrate: RequestedSubstrate;
  readonly routingDecision: SubstrateRoutingDecision;
  readonly requestedSubstrateStatus: RequestedSubstrateStatus;
  readonly executionSubstrate: "CPU_LIVE";
  readonly virtualSiliconRole: "SIMULATION_ONLY_EVIDENCE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly blocksSystemProgress: false;
  readonly physicalBoardStatus: "needs real board";
  readonly note: string;
}

export function routeRequestedSubstrate(requested: RequestedSubstrate): SubstrateRouting {
  const common = {
    requestedSubstrate: requested,
    executionSubstrate: "CPU_LIVE" as const,
    virtualSiliconRole: "SIMULATION_ONLY_EVIDENCE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    blocksSystemProgress: false as const,
    physicalBoardStatus: "needs real board" as const,
  };
  switch (requested) {
    case "CPU_LIVE":
      return Object.freeze({
        ...common,
        routingDecision: "EXECUTABLE_NOW_CPU_LIVE" as const,
        requestedSubstrateStatus: "CPU_LIVE" as const,
        note: "CPU_LIVE is the sole live customer execution substrate; execution proceeds on CPU.",
      });
    case "VIRTUAL_SILICON_SIMULATION":
      return Object.freeze({
        ...common,
        routingDecision: "EVIDENCE_ONLY_SIMULATION" as const,
        requestedSubstrateStatus: "SIMULATION_ONLY" as const,
        note: "Virtual Silicon is SIMULATION_ONLY evidence; execution stays on CPU_LIVE and the evidence never overrides the CPU gate.",
      });
    case "GPU_TPU":
      return Object.freeze({
        ...common,
        routingDecision: "REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE" as const,
        requestedSubstrateStatus: "NOT_AVAILABLE" as const,
        note: "GPU/TPU NOT_AVAILABLE; redirected to CPU_LIVE execution plus SIMULATION_ONLY Virtual Silicon evidence.",
      });
    case "PHYSICAL_4D_SCP_BOARD":
      return Object.freeze({
        ...common,
        routingDecision: "REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE" as const,
        requestedSubstrateStatus: "STUB_ONLY_NEEDS_REAL_BOARD" as const,
        note: "Physical 4D-SCP board is STUB_ONLY and needs real board; redirected to CPU_LIVE execution plus SIMULATION_ONLY Virtual Silicon evidence.",
      });
  }
}

// ---------------------------------------------------------------------------
// Validation (fail-closed)
// ---------------------------------------------------------------------------

export interface IntakeRejection {
  readonly accepted: false;
  readonly rejectionCode: IntakeRejectionCode;
  readonly detail: string;
  readonly intakeId: string | null;
  readonly claimedTransferLift: null;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

function reject(code: IntakeRejectionCode, detail: string, intakeId: string | null): IntakeRejection {
  return Object.freeze({
    accepted: false as const,
    rejectionCode: code,
    detail,
    intakeId,
    claimedTransferLift: null,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  });
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

const NON_NEGATIVE_FIELDS = [
  "arithmeticIntensityFlopsPerByte",
  "workingSetMb",
  "interconnectFanout",
  "pipelineStages",
  "tailLatencySloMs",
] as const;

const UNIT_FIELDS = [
  "cacheReuseFactor",
  "syncBarrierFrequency",
  "branchDivergenceRatio",
  "tensorRegularityScore",
] as const;

export type IntakeValidation = { readonly ok: true; readonly request: WorkloadIntakeRequest } | IntakeRejection;

/** Fail-closed validation of an arbitrary intake payload. */
export function validateWorkloadIntake(input: unknown): IntakeValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return reject("INVALID_INTAKE_SHAPE_REJECTED", "intake must be an object", null);
  }
  const rec = input as Record<string, unknown>;
  const intakeId = typeof rec.intakeId === "string" ? rec.intakeId : null;

  for (const f of ["intakeId", "tenantId", "workloadName", "kernelFamily"]) {
    if (!nonEmptyString(rec[f])) {
      return reject("MISSING_REQUIRED_IDENTITY_REJECTED", f + " must be a non-empty string", intakeId);
    }
  }
  if (rec.vertical !== M278_PRIMARY_VERTICAL) {
    return reject(
      "VERTICAL_SEPARATION_VIOLATION_REJECTED",
      "vertical must be exactly \"compute-silicon\"; other verticals are handled in their own areas",
      intakeId,
    );
  }
  if (rec.claimedCustomerSavingsPct !== undefined && rec.claimedCustomerSavingsPct !== null) {
    return reject(
      "UNMEASURED_SAVINGS_CLAIM_REJECTED",
      "customer savings are UNMEASURED_UNTIL_CUSTOMER_RUN and cannot be claimed at intake",
      intakeId,
    );
  }
  for (const f of NON_NEGATIVE_FIELDS) {
    const v = rec[f];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
      return reject("INVALID_INTAKE_METRICS_REJECTED", f + " must be a finite non-negative number", intakeId);
    }
  }
  if ((rec.workingSetMb as number) <= 0 || (rec.pipelineStages as number) <= 0 || (rec.tailLatencySloMs as number) <= 0) {
    return reject("INVALID_INTAKE_METRICS_REJECTED", "workingSetMb, pipelineStages and tailLatencySloMs must be > 0", intakeId);
  }
  for (const f of UNIT_FIELDS) {
    const v = rec[f];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
      return reject("INVALID_INTAKE_METRICS_REJECTED", f + " must be a finite number in [0, 1]", intakeId);
    }
  }
  if (typeof rec.precisionBits !== "number" || !(VALID_PRECISION_BITS as readonly number[]).includes(rec.precisionBits)) {
    return reject("INVALID_PRECISION_REJECTED", "precisionBits must be one of 8, 16, 32, 64", intakeId);
  }
  if (typeof rec.requestedSubstrate !== "string" || !(REQUESTED_SUBSTRATES as readonly string[]).includes(rec.requestedSubstrate)) {
    return reject("INVALID_REQUESTED_SUBSTRATE_REJECTED", "requestedSubstrate is not a recognized substrate", intakeId);
  }
  return { ok: true, request: rec as unknown as WorkloadIntakeRequest };
}

// ---------------------------------------------------------------------------
// Profiling
// ---------------------------------------------------------------------------

export interface WarmStartRouting {
  readonly decision: WarmStartDecision;
  readonly reason: WarmStartReason;
  readonly nearestWorkloadClass: WorkloadClass | null;
  readonly similarity: number | null;
  readonly weightedL2Distance: number | null;
  readonly nearestVerifiedArtifactDigestSha256: string | null;
  readonly nearestVerifiedArtifactSealVerified: boolean;
  readonly similarityThreshold: number;
  readonly claimedTransferLift: null;
  readonly requiresCpuLiveReverificationBeforeReuse: true;
}

export interface ProfiledIntakeRecord {
  readonly accepted: true;
  readonly intakeId: string;
  readonly tenantId: string;
  readonly vertical: "compute-silicon";
  readonly workloadName: string;
  readonly kernelFamily: string;
  readonly suiteRole: string;
  readonly structuralVector11D: StructuralVector11D;
  readonly vector: readonly number[];
  readonly vectorInUnitInterval: boolean;
  readonly fingerprintSha256: string;
  readonly warmStart: WarmStartRouting;
  readonly substrateRouting: SubstrateRouting;
  readonly substrateStatus: "CPU_LIVE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly intakeRecordSha256: string;
}

export type ProfileOutcome = ProfiledIntakeRecord | IntakeRejection;

function corpusFingerprintByClass(): ReadonlyMap<string, string> {
  const m = buildWorkloadFingerprintingManifest();
  return new Map(m.signatures.map((s) => [s.workloadClass as string, s.fingerprintSha256]));
}

function structuralFingerprint(vector: StructuralVector11D, matchedClassFingerprint: string | null): string {
  return hashOf({
    schema: "m278-intake-structural-fingerprint-11d-v1",
    m270FingerprintSchema: "m270-structural-fingerprint-11d-v1",
    dimensions: STRUCTURAL_DIMENSIONS,
    vector: STRUCTURAL_DIMENSIONS.map((d) => vector[d]),
    matchedClassM270FingerprintSha256: matchedClassFingerprint,
  });
}

/** Validates, auto-profiles and routes one commercial workload intake. */
export function profileWorkloadIntake(input: unknown, suiteRole = "AD_HOC"): ProfileOutcome {
  const v = validateWorkloadIntake(input);
  if (!("ok" in v)) return v;
  const req = v.request;
  const vector = mapIntakeToStructuralVector(req);
  const vv = validateStructuralVector(vector);
  if (!vv.valid) {
    return reject("PROFILED_VECTOR_INVALID_REJECTED", vv.failure + ": " + vv.detail, req.intakeId);
  }
  const sel = selectWarmStartCandidate(vector);
  const matched = sel.decision === "WARM_START_MATCHED";
  const fps = corpusFingerprintByClass();
  const matchedFp = matched && sel.topWorkloadClass !== null ? (fps.get(sel.topWorkloadClass) ?? null) : null;
  const warmStart: WarmStartRouting = Object.freeze({
    decision: sel.decision,
    reason: sel.reason,
    nearestWorkloadClass: sel.topWorkloadClass,
    similarity: sel.topSimilarity,
    weightedL2Distance: sel.topWeightedL2Distance,
    nearestVerifiedArtifactDigestSha256: matched ? sel.selectedArtifactDigestSha256 : null,
    nearestVerifiedArtifactSealVerified: matched ? sel.selectedArtifactVerified : false,
    similarityThreshold: sel.similarityThreshold,
    claimedTransferLift: null,
    requiresCpuLiveReverificationBeforeReuse: true as const,
  });
  const body = {
    accepted: true as const,
    intakeId: req.intakeId,
    tenantId: req.tenantId,
    vertical: "compute-silicon" as const,
    workloadName: req.workloadName,
    kernelFamily: req.kernelFamily,
    suiteRole,
    structuralVector11D: vector,
    vector: Object.freeze(STRUCTURAL_DIMENSIONS.map((d) => vector[d])),
    vectorInUnitInterval: STRUCTURAL_DIMENSIONS.every((d) => vector[d] >= 0 && vector[d] <= 1),
    fingerprintSha256: structuralFingerprint(vector, matchedFp),
    warmStart,
    substrateRouting: routeRequestedSubstrate(req.requestedSubstrate),
    substrateStatus: "CPU_LIVE" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  };
  return Object.freeze({ ...body, intakeRecordSha256: hashOf(body) });
}

export function verifyProfiledIntakeRecordSeal(rec: ProfiledIntakeRecord): boolean {
  const rest: Record<string, unknown> = { ...rec };
  delete rest.intakeRecordSha256;
  return hashOf(rest) === rec.intakeRecordSha256;
}

// ---------------------------------------------------------------------------
// Canonical commercial intake suite
// ---------------------------------------------------------------------------

export interface SuiteEntry {
  readonly suiteRole: string;
  readonly expectedWarmStart: "WARM_START_MATCHED" | "COLD_START_FALLBACK";
  readonly expectedNearestClass: WorkloadClass | null;
  readonly request: WorkloadIntakeRequest;
}

function base(p: Partial<WorkloadIntakeRequest>): WorkloadIntakeRequest {
  return {
    intakeId: "",
    tenantId: "",
    vertical: "compute-silicon",
    workloadName: "",
    kernelFamily: "",
    arithmeticIntensityFlopsPerByte: 0,
    workingSetMb: 0,
    cacheReuseFactor: 0,
    interconnectFanout: 0,
    syncBarrierFrequency: 0,
    branchDivergenceRatio: 0,
    tensorRegularityScore: 0,
    pipelineStages: 1,
    precisionBits: 32,
    tailLatencySloMs: 1,
    requestedSubstrate: "CPU_LIVE",
    ...p,
  };
}

export const CANONICAL_INTAKE_SUITE: readonly SuiteEntry[] = Object.freeze([
  {
    suiteRole: "COMMERCIAL_DENSE_GEMM",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "matrix-mult",
    request: base({
      intakeId: "intake-ci-001",
      tenantId: "prospect-dense-gemm-co",
      workloadName: "Dense GEMM training step matmul",
      kernelFamily: "dense-gemm",
      arithmeticIntensityFlopsPerByte: 39.6,
      workingSetMb: 7.35,
      cacheReuseFactor: 0.62,
      interconnectFanout: 2.61,
      syncBarrierFrequency: 0.171,
      branchDivergenceRatio: 0.0413,
      tensorRegularityScore: 0.6914,
      pipelineStages: 10.4,
      precisionBits: 32,
      tailLatencySloMs: 1667.5,
      requestedSubstrate: "CPU_LIVE",
    }),
  },
  {
    suiteRole: "COMMERCIAL_BANDWIDTH_BOUND_MEMORY_KERNEL",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "memory-hierarchy",
    request: base({
      intakeId: "intake-ci-002",
      tenantId: "prospect-analytics-stream-co",
      workloadName: "Bandwidth-bound streaming memory kernel",
      kernelFamily: "streaming-memory",
      arithmeticIntensityFlopsPerByte: 0.68,
      workingSetMb: 90.5,
      cacheReuseFactor: 0.28,
      interconnectFanout: 2.54,
      syncBarrierFrequency: 0.3338,
      branchDivergenceRatio: 0.275,
      tensorRegularityScore: 0.3336,
      pipelineStages: 7.12,
      precisionBits: 32,
      tailLatencySloMs: 2139.2,
      requestedSubstrate: "CPU_LIVE",
    }),
  },
  {
    suiteRole: "COMMERCIAL_ALL_REDUCE_COLLECTIVE",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "interconnect-network",
    request: base({
      intakeId: "intake-ci-003",
      tenantId: "prospect-distributed-training-co",
      workloadName: "Distributed all-reduce gradient collective",
      kernelFamily: "collective-all-reduce",
      arithmeticIntensityFlopsPerByte: 1.37,
      workingSetMb: 32,
      cacheReuseFactor: 0.45,
      interconnectFanout: 41.8,
      syncBarrierFrequency: 0.3334,
      branchDivergenceRatio: 0.1014,
      tensorRegularityScore: 0.3163,
      pipelineStages: 8.9,
      precisionBits: 32,
      tailLatencySloMs: 1368.2,
      requestedSubstrate: "CPU_LIVE",
    }),
  },
  {
    suiteRole: "COMMERCIAL_TRANSFORMER_KV_CACHE_INFERENCE",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "llm-inference-runtime",
    request: base({
      intakeId: "intake-ci-004",
      tenantId: "prospect-llm-serving-co",
      workloadName: "Transformer decode with KV-cache inference",
      kernelFamily: "transformer-kv-cache-decode",
      arithmeticIntensityFlopsPerByte: 24.16,
      workingSetMb: 7.75,
      cacheReuseFactor: 0.5,
      interconnectFanout: 6.5,
      syncBarrierFrequency: 0.3441,
      branchDivergenceRatio: 0.0617,
      tensorRegularityScore: 0.6088,
      pipelineStages: 444.8,
      precisionBits: 32,
      tailLatencySloMs: 214.4,
      requestedSubstrate: "VIRTUAL_SILICON_SIMULATION",
    }),
  },
  {
    suiteRole: "NOVEL_OUT_OF_DISTRIBUTION",
    expectedWarmStart: "COLD_START_FALLBACK",
    expectedNearestClass: null,
    request: base({
      intakeId: "intake-ci-005",
      tenantId: "prospect-novel-kernel-co",
      workloadName: "Novel irregular sparse graph-contraction kernel",
      kernelFamily: "irregular-sparse-graph",
      arithmeticIntensityFlopsPerByte: 0.05,
      workingSetMb: 900_000,
      cacheReuseFactor: 0.97,
      interconnectFanout: 0.01,
      syncBarrierFrequency: 0.97,
      branchDivergenceRatio: 0.98,
      tensorRegularityScore: 0.02,
      pipelineStages: 1,
      precisionBits: 8,
      tailLatencySloMs: 0.05,
      requestedSubstrate: "CPU_LIVE",
    }),
  },
  {
    suiteRole: "GPU_REQUESTED_REDIRECTED",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "matrix-mult",
    request: base({
      intakeId: "intake-ci-006",
      tenantId: "prospect-accelerator-migration-co",
      workloadName: "Batched GEMM requested for GPU/TPU",
      kernelFamily: "batched-gemm",
      arithmeticIntensityFlopsPerByte: 41.2,
      workingSetMb: 7.6,
      cacheReuseFactor: 0.61,
      interconnectFanout: 2.7,
      syncBarrierFrequency: 0.175,
      branchDivergenceRatio: 0.043,
      tensorRegularityScore: 0.69,
      pipelineStages: 10.8,
      precisionBits: 16,
      tailLatencySloMs: 1600,
      requestedSubstrate: "GPU_TPU",
    }),
  },
  {
    suiteRole: "PHYSICAL_BOARD_REQUESTED_REDIRECTED",
    expectedWarmStart: "WARM_START_MATCHED",
    expectedNearestClass: "interconnect-network",
    request: base({
      intakeId: "intake-ci-007",
      tenantId: "prospect-board-evaluation-co",
      workloadName: "Collective communication requested for physical 4D-SCP board",
      kernelFamily: "collective-all-gather",
      arithmeticIntensityFlopsPerByte: 1.4,
      workingSetMb: 31.5,
      cacheReuseFactor: 0.46,
      interconnectFanout: 40.5,
      syncBarrierFrequency: 0.33,
      branchDivergenceRatio: 0.1,
      tensorRegularityScore: 0.32,
      pipelineStages: 9,
      precisionBits: 32,
      tailLatencySloMs: 1400,
      requestedSubstrate: "PHYSICAL_4D_SCP_BOARD",
    }),
  },
]);

// ---------------------------------------------------------------------------
// Fault probes
// ---------------------------------------------------------------------------

export interface IntakeFaultProbe {
  readonly probeId: string;
  readonly faultKind: string;
  readonly expectedRejection: IntakeRejectionCode;
  readonly observedRejection: IntakeRejectionCode | "ACCEPTED";
  readonly detail: string;
  readonly failClosed: boolean;
}

function canonicalBase(): Record<string, unknown> {
  return { ...CANONICAL_INTAKE_SUITE[0].request };
}

export function runIntakeFaultProbes(): readonly IntakeFaultProbe[] {
  const cases: { id: string; kind: string; expected: IntakeRejectionCode; mutate: (r: Record<string, unknown>) => unknown }[] = [
    { id: "FP1a-negative-working-set", kind: "NEGATIVE_WORKING_SET", expected: "INVALID_INTAKE_METRICS_REJECTED", mutate: (r) => ({ ...r, workingSetMb: -4 }) },
    { id: "FP1b-nan-arithmetic-intensity", kind: "NAN_ARITHMETIC_INTENSITY", expected: "INVALID_INTAKE_METRICS_REJECTED", mutate: (r) => ({ ...r, arithmeticIntensityFlopsPerByte: Number.NaN }) },
    { id: "FP1c-infinite-fanout", kind: "INFINITE_INTERCONNECT_FANOUT", expected: "INVALID_INTAKE_METRICS_REJECTED", mutate: (r) => ({ ...r, interconnectFanout: Number.POSITIVE_INFINITY }) },
    { id: "FP1d-reuse-out-of-range", kind: "CACHE_REUSE_OUT_OF_RANGE", expected: "INVALID_INTAKE_METRICS_REJECTED", mutate: (r) => ({ ...r, cacheReuseFactor: 1.4 }) },
    { id: "FP2a-precision-12", kind: "INVALID_PRECISION_BITS", expected: "INVALID_PRECISION_REJECTED", mutate: (r) => ({ ...r, precisionBits: 12 }) },
    { id: "FP2b-precision-string", kind: "NON_NUMERIC_PRECISION", expected: "INVALID_PRECISION_REJECTED", mutate: (r) => ({ ...r, precisionBits: "32" }) },
    { id: "FP3a-blank-tenant", kind: "BLANK_TENANT_ID", expected: "MISSING_REQUIRED_IDENTITY_REJECTED", mutate: (r) => ({ ...r, tenantId: "   " }) },
    { id: "FP3b-missing-workload-name", kind: "MISSING_WORKLOAD_NAME", expected: "MISSING_REQUIRED_IDENTITY_REJECTED", mutate: (r) => { const c = { ...r }; delete c.workloadName; return c; } },
    { id: "FP4a-robotics-vertical", kind: "OTHER_VERTICAL_MIXED_IN", expected: "VERTICAL_SEPARATION_VIOLATION_REJECTED", mutate: (r) => ({ ...r, vertical: "physical-ai-robotics" }) },
    { id: "FP4b-telematics-vertical", kind: "OTHER_VERTICAL_MIXED_IN", expected: "VERTICAL_SEPARATION_VIOLATION_REJECTED", mutate: (r) => ({ ...r, vertical: "telematics-governance" }) },
    { id: "FP5a-savings-claim", kind: "CUSTOMER_SAVINGS_CLAIM_AT_INTAKE", expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED", mutate: (r) => ({ ...r, claimedCustomerSavingsPct: 35 }) },
    { id: "FP6a-unknown-substrate", kind: "UNKNOWN_REQUESTED_SUBSTRATE", expected: "INVALID_REQUESTED_SUBSTRATE_REJECTED", mutate: (r) => ({ ...r, requestedSubstrate: "QUANTUM" }) },
    { id: "FP7a-non-object", kind: "NON_OBJECT_PAYLOAD", expected: "INVALID_INTAKE_SHAPE_REJECTED", mutate: () => null },
  ];
  return Object.freeze(
    cases.map((c) => {
      const out = profileWorkloadIntake(c.mutate(canonicalBase()), "FAULT_PROBE");
      const observed: IntakeRejectionCode | "ACCEPTED" = out.accepted ? "ACCEPTED" : out.rejectionCode;
      return Object.freeze({
        probeId: c.id,
        faultKind: c.kind,
        expectedRejection: c.expected,
        observedRejection: observed,
        detail: out.accepted ? "unexpectedly accepted" : out.detail,
        failClosed: observed === c.expected,
      });
    }),
  );
}

export interface ValidControlProbe {
  readonly probeId: string;
  readonly accepted: boolean;
}

export function runValidControlProbes(): readonly ValidControlProbe[] {
  return Object.freeze(
    CANONICAL_INTAKE_SUITE.map((e, i) =>
      Object.freeze({
        probeId: "VC" + String(i + 1),
        accepted: profileWorkloadIntake({ ...e.request, claimedCustomerSavingsPct: null }, e.suiteRole).accepted,
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface WorkloadIntakeUpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m253HarnessManifestMatchesExpected: boolean;
  readonly m263BaselineManifestSha256: string;
  readonly m263BaselineManifestMatchesExpected: boolean;
  readonly m263BaselineManifestSealVerified: boolean;
  readonly m270FingerprintManifestSha256: string;
  readonly m270FingerprintManifestMatchesExpected: boolean;
  readonly m270FingerprintManifestSealVerified: boolean;
  readonly m270CorpusFingerprints: readonly { readonly workloadClass: WorkloadClass; readonly fingerprintSha256: string; readonly artifactDigestSha256: string }[];
  readonly allUpstreamSealsVerified: boolean;
}

export interface WorkloadIntakeManifest {
  readonly schemaVersion: typeof M278_SCHEMA_VERSION;
  readonly contract: typeof M278_CONTRACT;
  readonly milestone: "M278";
  readonly primaryVertical: "compute-silicon";
  readonly sequence: typeof M278_SEQUENCE;
  readonly pass: typeof M278_PASS;
  readonly commercialLoopStage: "COMMERCIAL_ENTRY_INTAKE";
  readonly mapping: readonly MappingRule[];
  readonly upstream: WorkloadIntakeUpstreamAnchors;
  readonly intakeRecords: readonly ProfiledIntakeRecord[];
  readonly suiteSummary: {
    readonly totalProfiled: number;
    readonly commercialWorkloads: number;
    readonly warmStartMatched: number;
    readonly coldStartFallback: number;
    readonly commercialMatchedExpectedClass: number;
    readonly redirectedSubstrateRequests: number;
  };
  readonly faultProbes: readonly IntakeFaultProbe[];
  readonly allFaultProbesFailClosed: boolean;
  readonly validControls: readonly ValidControlProbe[];
  readonly allValidControlsAccepted: boolean;
  readonly honestyPosture: {
    readonly substrateStatus: "CPU_LIVE";
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly fourDScpStatus: "STUB_ONLY";
    readonly physicalChipStatus: "NOT_ESTABLISHED";
    readonly physicalBoardStatus: "needs real board";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly honestyFooter: string;
  readonly workloadIntakeManifestSha256: string;
}

export function runCanonicalWorkloadIntakeSuite(): WorkloadIntakeManifest {
  const harness = runProductionExecutionHarness();
  const baselines = runVirtualCompetitivenessBaselines();
  const m270 = buildWorkloadFingerprintingManifest();
  const m253Ok = harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256;
  const m263Ok = baselines.baselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256;
  const m263Seal = verifyBaselineManifestSeal(baselines);
  const m270Ok = m270.fingerprintManifestSha256 === EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256;
  const m270Seal = verifyWorkloadFingerprintingManifestSeal(m270);
  const upstream: WorkloadIntakeUpstreamAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m253HarnessManifestMatchesExpected: m253Ok,
    m263BaselineManifestSha256: baselines.baselineManifestSha256,
    m263BaselineManifestMatchesExpected: m263Ok,
    m263BaselineManifestSealVerified: m263Seal,
    m270FingerprintManifestSha256: m270.fingerprintManifestSha256,
    m270FingerprintManifestMatchesExpected: m270Ok,
    m270FingerprintManifestSealVerified: m270Seal,
    m270CorpusFingerprints: Object.freeze(
      m270.signatures.map((s) =>
        Object.freeze({
          workloadClass: s.workloadClass,
          fingerprintSha256: s.fingerprintSha256,
          artifactDigestSha256: s.m253ArtifactDigestSha256,
        }),
      ),
    ),
    allUpstreamSealsVerified: m253Ok && m263Ok && m263Seal && m270Ok && m270Seal && m270.upstream.allUpstreamSealsVerified,
  });

  const records: ProfiledIntakeRecord[] = [];
  for (const e of CANONICAL_INTAKE_SUITE) {
    const out = profileWorkloadIntake(e.request, e.suiteRole);
    if (!out.accepted) {
      throw new Error("canonical intake " + e.request.intakeId + " rejected: " + out.rejectionCode);
    }
    records.push(out);
  }
  const roleOf = (r: ProfiledIntakeRecord) => CANONICAL_INTAKE_SUITE.find((e) => e.request.intakeId === r.intakeId);
  const commercial = records.filter((r) => r.suiteRole.startsWith("COMMERCIAL_"));
  const faultProbes = runIntakeFaultProbes();
  const validControls = runValidControlProbes();

  const body = {
    schemaVersion: M278_SCHEMA_VERSION,
    contract: M278_CONTRACT,
    milestone: "M278" as const,
    primaryVertical: "compute-silicon" as const,
    sequence: M278_SEQUENCE,
    pass: M278_PASS,
    commercialLoopStage: "COMMERCIAL_ENTRY_INTAKE" as const,
    mapping: COMMERCIAL_TO_STRUCTURAL_MAPPING,
    upstream,
    intakeRecords: Object.freeze(records),
    suiteSummary: Object.freeze({
      totalProfiled: records.length,
      commercialWorkloads: commercial.length,
      warmStartMatched: records.filter((r) => r.warmStart.decision === "WARM_START_MATCHED").length,
      coldStartFallback: records.filter((r) => r.warmStart.decision === "COLD_START_FALLBACK").length,
      commercialMatchedExpectedClass: commercial.filter((r) => r.warmStart.nearestWorkloadClass === roleOf(r)?.expectedNearestClass).length,
      redirectedSubstrateRequests: records.filter((r) => r.substrateRouting.routingDecision === "REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE").length,
    }),
    faultProbes,
    allFaultProbesFailClosed: faultProbes.every((p) => p.failClosed),
    validControls,
    allValidControlsAccepted: validControls.every((p) => p.accepted),
    honestyPosture: Object.freeze({
      substrateStatus: "CPU_LIVE" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      fourDScpStatus: "STUB_ONLY" as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      physicalBoardStatus: "needs real board" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    honestyFooter: M278_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, workloadIntakeManifestSha256: hashOf(body) });
}

export function verifyWorkloadIntakeManifestSeal(m: WorkloadIntakeManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.workloadIntakeManifestSha256;
  return hashOf(rest) === m.workloadIntakeManifestSha256;
}
