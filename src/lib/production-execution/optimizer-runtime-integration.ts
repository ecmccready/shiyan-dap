/**
 * M255 - Optimizer-to-Execution Runtime Integration (Compute/Silicon first vertical).
 *
 * Closed-loop wiring of the M253 recursive cost-reduction harness (the residual
 * self() optimizer over the 11D workload state) to the M254 Blackwell-reference
 * 4-class CPU_LIVE benchmark suite, with a fail-closed runtime commit decision.
 *
 * For each of the four canonical workload classes:
 *   1. M253 runs its recursive residual optimizer (baselineJ -> finalJ, sealed artifact).
 *   2. M254 executes its real CPU_LIVE benchmark kernel (baselineUnits -> structuredUnits).
 *   3. evaluateRuntimeCommitGate() commits the optimized execution plan ONLY when all
 *      four invariants hold:
 *        - M253 monotone invariant held (J_{t+1} <= J_t at every step)
 *        - M253 exactness verified
 *        - M254 exactness verified (reference output digest === structured output digest)
 *        - M254 structured units <= M254 baseline units (non-regressing benchmark)
 *      Otherwise the runtime fails closed: the optimized plan is rolled back to the
 *      baseline safe fallback and the rollback reason is recorded explicitly.
 *
 * Live host performance.now() wall-clock timings are kept strictly OUTSIDE every
 * SHA-256 payload, so integrationDigestSha256 and integrationManifestSha256 are
 * deterministic across runs.
 *
 * Honesty: CPU_LIVE is the sole live execution substrate; GPU/TPU NOT_AVAILABLE;
 * Blackwell reference slots are structural mappings only (NOT_MEASURED_ON_GPU,
 * measuredBlackwellMetrics: null); Virtual Silicon is SIMULATION_ONLY added evidence.
 * All deterministic cost / benchmark unit deltas are CPU harness model units, not
 * commercial savings.
 */

import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  BASELINE_EXECUTION_PLAN,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  M253_COMMERCIAL_POSTURE,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  workloadStateSignatureSha256,
  type CommercialPosture,
  type ExecutionPlan,
  type WorkloadClass,
} from "./recursive-cost-harness";
import {
  runBlackwellReferenceSuite,
  runSingleBenchmarkClass,
  validateBenchmarkClassId,
  type BlackwellReferenceContract,
} from "./blackwell-reference-suite";

export const M255_CONTRACT = "aethel.production-execution.optimizer-runtime-integration/1" as const;
export const M255_MILESTONE = "M255" as const;
export const M255_SCHEMA_VERSION = "m255-optimizer-runtime-integration-v1" as const;
export const M255_CLASS_SCHEMA_VERSION = "m255-integrated-class-execution-v1" as const;
export const M255_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M255_PLANE = "OPTIMIZER_PLANE" as const;

export const M255_HONESTY_FOOTER = M253_HONESTY_FOOTER;

/** Canonical upstream digests (M253 harness manifest and M254 suite manifest). */
export const M253_CANONICAL_HARNESS_MANIFEST_SHA256 =
  "b65e266b3034608752441a5906f73a69d3c4d5f2489a1205af9b5d54c545ec15" as const;
export const M254_CANONICAL_SUITE_MANIFEST_SHA256 =
  "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c" as const;

// ---------------------------------------------------------------------------
// Deterministic hashing (canonical key ordering, live timings excluded by callers)
// ---------------------------------------------------------------------------

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(rec).sort()) {
      if (rec[key] === undefined) continue;
      out[key] = sortValue(rec[key]);
    }
    return out;
  }
  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type RuntimeFaultInjection = "J_REGRESSION" | "EXACTNESS_MISMATCH" | "BENCHMARK_REGRESSION";

export const RUNTIME_FAULT_INJECTIONS: readonly RuntimeFaultInjection[] = Object.freeze([
  "J_REGRESSION",
  "EXACTNESS_MISMATCH",
  "BENCHMARK_REGRESSION",
]);

export type RuntimeCommitDecision = "COMMITTED_OPTIMIZED_PLAN" | "ROLLED_BACK_TO_BASELINE";
export type ActivePlanSource = "OPTIMIZED_M253_RESIDUAL_PLAN" | "BASELINE_SAFE_FALLBACK";

export type RuntimeCommitCheckId =
  | "M253_MONOTONE_HELD"
  | "M253_EXACTNESS_VERIFIED"
  | "M254_EXACTNESS_VERIFIED"
  | "M254_BENCHMARK_NON_REGRESSING";

export interface RuntimeCommitGateInput {
  readonly m253MonotoneHeld: boolean;
  readonly m253ExactnessVerified: boolean;
  readonly m254ExactnessVerified: boolean;
  readonly m254BaselineUnits: number;
  readonly m254StructuredUnits: number;
}

export interface RuntimeCommitCheck {
  readonly check: RuntimeCommitCheckId;
  readonly passed: boolean;
  readonly detail: string;
}

export interface RuntimeCommitGateResult {
  readonly commitDecision: RuntimeCommitDecision;
  readonly rollbackTriggered: boolean;
  readonly activePlanSource: ActivePlanSource;
  readonly rollbackReason: string | null;
  readonly failedChecks: readonly RuntimeCommitCheckId[];
  readonly checks: readonly RuntimeCommitCheck[];
}

export interface IntegratedClassOptions {
  readonly iterations?: number;
  /** Test hook: simulate a runtime invariant violation to prove fail-closed rollback. */
  readonly faultInjection?: RuntimeFaultInjection;
}

export interface IntegratedOptimizerRuntimeOptions {
  readonly iterations?: number;
}

export interface M253OptimizerSummary {
  readonly milestone: "M253";
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deterministicCostReductionRatio: number;
  readonly monotoneInvariantHeld: boolean;
  readonly exactnessVerified: boolean;
  readonly iterations: number;
  readonly baselinePlan: ExecutionPlan;
  readonly acceptedPlan: ExecutionPlan;
  readonly artifactDigestSha256: string;
  readonly acceptedOutputDigestSha256: string;
  readonly referenceDigestSha256: string;
}

export interface M254BenchmarkSummary {
  readonly milestone: "M254";
  readonly baselineUnits: number;
  readonly structuredUnits: number;
  readonly deterministicUnitReductionRatio: number;
  readonly exactnessVerified: boolean;
  readonly referenceOutputSha256: string;
  readonly structuredOutputSha256: string;
  readonly benchmarkDigestSha256: string;
  readonly localCpuCollectiveEmulation: boolean;
  readonly blackwellReferenceContract: BlackwellReferenceContract;
}

export interface IntegratedLiveCpuTimingMs {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly m253OptimizerMs: number;
  readonly m254BenchmarkMs: number;
  readonly gateMs: number;
  readonly totalMs: number;
}

export interface IntegratedClassExecution {
  readonly schemaVersion: typeof M255_CLASS_SCHEMA_VERSION;
  readonly milestone: "M255";
  readonly classId: WorkloadClass;
  readonly substrate: "CPU_LIVE";
  readonly stateSignature11DSha256: string;
  readonly benchmarkFingerprint11DSha256: string;
  readonly m253: M253OptimizerSummary;
  readonly m254: M254BenchmarkSummary;
  readonly faultInjection: RuntimeFaultInjection | null;
  readonly gateInput: RuntimeCommitGateInput;
  readonly commitGate: RuntimeCommitGateResult;
  readonly activeExecutionPlan: ExecutionPlan;
  readonly integrationDigestSha256: string;
  readonly liveCpuTimingMs: IntegratedLiveCpuTimingMs;
}

export interface IntegratedRuntimeManifest {
  readonly schemaVersion: typeof M255_SCHEMA_VERSION;
  readonly contract: typeof M255_CONTRACT;
  readonly milestone: "M255";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: "OPTIMIZER_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly classCount: number;
  readonly classes: readonly IntegratedClassExecution[];
  readonly committedClassCount: number;
  readonly rolledBackClassCount: number;
  readonly allCommitted: boolean;
  readonly integrationManifestSha256: string;
  readonly m253HarnessManifestSha256: string;
  readonly m254SuiteManifestSha256: string;
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  };
  readonly blackwellReferencePosture: {
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly measuredBlackwellMetrics: null;
    readonly fabricatedHardwareNumbers: false;
    readonly claimedParityOrSpeedupOverBlackwell: false;
  };
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: string;
}

export class IntegratedRuntimeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IntegratedRuntimeValidationError";
  }
}

// ---------------------------------------------------------------------------
// Fail-closed runtime commit gate
// ---------------------------------------------------------------------------

/**
 * Coupled fail-closed commit decision. The optimized execution plan is committed
 * ONLY when all four invariants hold; otherwise the runtime rolls back to the
 * baseline safe fallback.
 */
export function evaluateRuntimeCommitGate(input: RuntimeCommitGateInput): RuntimeCommitGateResult {
  const unitsFinite = Number.isFinite(input.m254BaselineUnits) && Number.isFinite(input.m254StructuredUnits);
  const checks: RuntimeCommitCheck[] = [
    {
      check: "M253_MONOTONE_HELD",
      passed: input.m253MonotoneHeld === true,
      detail: "M253 monotone invariant J_{t+1} <= J_t held at every recursive step",
    },
    {
      check: "M253_EXACTNESS_VERIFIED",
      passed: input.m253ExactnessVerified === true,
      detail: "M253 accepted output digest matches the independent reference digest",
    },
    {
      check: "M254_EXACTNESS_VERIFIED",
      passed: input.m254ExactnessVerified === true,
      detail: "M254 referenceOutputSha256 === structuredOutputSha256",
    },
    {
      check: "M254_BENCHMARK_NON_REGRESSING",
      passed: unitsFinite && input.m254StructuredUnits <= input.m254BaselineUnits,
      detail:
        "M254 structuredUnits " +
        String(input.m254StructuredUnits) +
        " <= baselineUnits " +
        String(input.m254BaselineUnits),
    },
  ];
  const failedChecks = checks.filter((c) => !c.passed).map((c) => c.check);
  if (failedChecks.length === 0) {
    return Object.freeze({
      commitDecision: "COMMITTED_OPTIMIZED_PLAN" as const,
      rollbackTriggered: false,
      activePlanSource: "OPTIMIZED_M253_RESIDUAL_PLAN" as const,
      rollbackReason: null,
      failedChecks: Object.freeze(failedChecks),
      checks: Object.freeze(checks),
    });
  }
  return Object.freeze({
    commitDecision: "ROLLED_BACK_TO_BASELINE" as const,
    rollbackTriggered: true,
    activePlanSource: "BASELINE_SAFE_FALLBACK" as const,
    rollbackReason:
      "FAIL_CLOSED_ROLLBACK: runtime commit gate rejected optimized plan; failed checks: " +
      failedChecks.join(", "),
    failedChecks: Object.freeze(failedChecks),
    checks: Object.freeze(checks),
  });
}

function validateFaultInjection(value: unknown): RuntimeFaultInjection | null {
  if (value === undefined) return null;
  if (typeof value === "string" && (RUNTIME_FAULT_INJECTIONS as readonly string[]).includes(value)) {
    return value as RuntimeFaultInjection;
  }
  throw new IntegratedRuntimeValidationError(
    "unknown faultInjection: " + String(value) + " (expected one of " + RUNTIME_FAULT_INJECTIONS.join(", ") + ")",
  );
}

function applyFaultInjection(input: RuntimeCommitGateInput, fault: RuntimeFaultInjection | null): RuntimeCommitGateInput {
  if (fault === null) return input;
  if (fault === "J_REGRESSION") return { ...input, m253MonotoneHeld: false };
  if (fault === "EXACTNESS_MISMATCH") return { ...input, m254ExactnessVerified: false };
  return { ...input, m254StructuredUnits: input.m254BaselineUnits + 1 };
}

// ---------------------------------------------------------------------------
// Closed-loop integrated execution
// ---------------------------------------------------------------------------

/** Fail-closed class id validation: throws cleanly on unknown ids. */
export function validateIntegratedClassId(value: unknown): WorkloadClass {
  const id = validateBenchmarkClassId(value);
  if (!(WORKLOAD_CLASSES as readonly string[]).includes(id)) {
    throw new IntegratedRuntimeValidationError("class id not present in M253 workload classes: " + String(id));
  }
  return id as WorkloadClass;
}

/**
 * Run M253's recursive residual optimizer and M254's CPU_LIVE benchmark kernel
 * for one workload class, then apply the coupled fail-closed commit gate.
 */
export function runIntegratedClassExecution(
  classId: unknown,
  options: IntegratedClassOptions = {},
): IntegratedClassExecution {
  const id = validateIntegratedClassId(classId);
  const fault = validateFaultInjection(options.faultInjection);
  const t0 = performance.now();

  const seed = CANONICAL_WORKLOAD_SEEDS[id];
  const artifact = runRecursiveCostReduction(seed, options.iterations === undefined ? {} : { iterations: options.iterations });
  const t1 = performance.now();

  const bench = runSingleBenchmarkClass(id);
  const t2 = performance.now();

  const observedGateInput: RuntimeCommitGateInput = {
    m253MonotoneHeld: artifact.monotoneInvariantHeld,
    m253ExactnessVerified: artifact.exactnessVerified,
    m254ExactnessVerified:
      bench.exactness.exactnessVerified === true &&
      bench.exactness.referenceOutputSha256 === bench.exactness.structuredOutputSha256,
    m254BaselineUnits: bench.deterministicBenchmarkUnits.baselineUnits,
    m254StructuredUnits: bench.deterministicBenchmarkUnits.structuredUnits,
  };
  const gateInput = applyFaultInjection(observedGateInput, fault);
  const commitGate = evaluateRuntimeCommitGate(gateInput);
  const activeExecutionPlan =
    commitGate.commitDecision === "COMMITTED_OPTIMIZED_PLAN" ? artifact.acceptedPlan : BASELINE_EXECUTION_PLAN;
  const t3 = performance.now();

  const m253: M253OptimizerSummary = {
    milestone: "M253",
    baselineJ: artifact.baselineJ,
    finalJ: artifact.finalJ,
    deterministicCostReductionRatio: artifact.deterministicCostReductionRatio,
    monotoneInvariantHeld: artifact.monotoneInvariantHeld,
    exactnessVerified: artifact.exactnessVerified,
    iterations: artifact.iterations,
    baselinePlan: artifact.baselinePlan,
    acceptedPlan: artifact.acceptedPlan,
    artifactDigestSha256: artifact.artifactDigestSha256,
    acceptedOutputDigestSha256: artifact.acceptedOutputDigestSha256,
    referenceDigestSha256: artifact.referenceDigestSha256,
  };
  const m254: M254BenchmarkSummary = {
    milestone: "M254",
    baselineUnits: bench.deterministicBenchmarkUnits.baselineUnits,
    structuredUnits: bench.deterministicBenchmarkUnits.structuredUnits,
    deterministicUnitReductionRatio: bench.deterministicBenchmarkUnits.deterministicUnitReductionRatio,
    exactnessVerified: bench.exactness.exactnessVerified,
    referenceOutputSha256: bench.exactness.referenceOutputSha256,
    structuredOutputSha256: bench.exactness.structuredOutputSha256,
    benchmarkDigestSha256: bench.benchmarkDigestSha256,
    localCpuCollectiveEmulation: bench.localCpuCollectiveEmulation,
    blackwellReferenceContract: bench.blackwellReference,
  };

  const sealed = {
    schemaVersion: M255_CLASS_SCHEMA_VERSION,
    milestone: M255_MILESTONE,
    classId: id,
    substrate: "CPU_LIVE" as const,
    stateSignature11DSha256: workloadStateSignatureSha256(seed),
    benchmarkFingerprint11DSha256: bench.fingerprint11D.fingerprintSha256,
    m253,
    m254,
    faultInjection: fault,
    gateInput,
    commitGate,
    activeExecutionPlan,
  };

  return Object.freeze({
    ...sealed,
    integrationDigestSha256: sha256Json(sealed),
    liveCpuTimingMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      m253OptimizerMs: t1 - t0,
      m254BenchmarkMs: t2 - t1,
      gateMs: t3 - t2,
      totalMs: t3 - t0,
    }),
  });
}

/** Run the integrated optimizer runtime across all four classes and seal the manifest. */
export function runIntegratedOptimizerRuntime(
  options: IntegratedOptimizerRuntimeOptions = {},
): IntegratedRuntimeManifest {
  const classOptions: IntegratedClassOptions = options.iterations === undefined ? {} : { iterations: options.iterations };
  const classes = WORKLOAD_CLASSES.map((id) => runIntegratedClassExecution(id, classOptions));
  const m253Manifest = runProductionExecutionHarness();
  const m254Manifest = runBlackwellReferenceSuite();

  const committedClassCount = classes.filter((c) => c.commitGate.commitDecision === "COMMITTED_OPTIMIZED_PLAN").length;
  const rolledBackClassCount = classes.filter((c) => c.commitGate.commitDecision === "ROLLED_BACK_TO_BASELINE").length;

  const body = {
    schemaVersion: M255_SCHEMA_VERSION,
    contract: M255_CONTRACT,
    milestone: M255_MILESTONE,
    firstVertical: M255_FIRST_VERTICAL,
    plane: M255_PLANE,
    substrate: "CPU_LIVE" as const,
    classCount: classes.length,
    classes,
    committedClassCount,
    rolledBackClassCount,
    allCommitted: committedClassCount === classes.length && classes.length === 4,
    m253HarnessManifestSha256: m253Manifest.harnessManifestSha256,
    m254SuiteManifestSha256: m254Manifest.suiteManifestSha256,
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    blackwellReferencePosture: Object.freeze({
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      measuredBlackwellMetrics: null,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    commercialPosture: M253_COMMERCIAL_POSTURE,
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M255_HONESTY_FOOTER,
  };

  // Seal excludes live wall-clock timings so the manifest digest is reproducible.
  const sealInput = {
    ...body,
    classes: classes.map((c) => ({ classId: c.classId, integrationDigestSha256: c.integrationDigestSha256 })),
  };

  return Object.freeze({ ...body, integrationManifestSha256: sha256Json(sealInput) });
}
