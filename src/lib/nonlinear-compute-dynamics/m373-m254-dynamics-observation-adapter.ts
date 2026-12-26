/**
 * M373 - M254 Dynamics Observation Adapter (Pass 2, PR 1 of 5, M368-M387
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine).
 *
 * Imports and runs the live M254 Blackwell-Reference 4-Class Benchmark Suite
 * (matrix-mult, memory-hierarchy, interconnect-network, llm-inference-runtime)
 * on CPU_LIVE, the sole live customer execution substrate, and maps its
 * deterministic model units (DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS) and 11D
 * workload fingerprints into canonical multiscale state observations
 *
 *   X(t) = [C, M, B, L, P]
 *
 *     C  compute pressure        (workload / kernel compute intensity)
 *     M  memory pressure         (cache-hierarchy pressure)
 *     B  bandwidth pressure      (data-movement share of the memory footprint)
 *     L  link / interconnect pressure (collective fan-out; in-process CPU emulation)
 *     P  policy coordinate       (0 = baseline schedule, 1 = structured schedule)
 *
 * Every state component is a dimensionless value in [0, 1]. The observed
 * response is the deterministic cost ratio y = scheduleUnits / baselineUnits.
 *
 * Host wall-clock timings (performance.now) reported by M254 are carried only
 * as excluded telemetry and are kept strictly OUTSIDE every SHA-256 digest, so
 * the observation manifest seal is reproducible across runs and hosts.
 *
 * Honesty: Blackwell is a structural workload-class reference only. Nothing is
 * measured on a GPU; no GPU / Blackwell / HBM / RDMA number is produced or
 * claimed. Virtual Silicon remains SIMULATION_ONLY and cannot override the CPU
 * gate. Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Self-contained: depends only on node:crypto and the live M254 suite.
 */

import { createHash } from "node:crypto";
import {
  BENCHMARK_CLASS_IDS,
  M254_CONTRACT,
  M254_HONESTY_FOOTER,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
  type BenchmarkClassResult,
  type BlackwellReferenceSuiteManifest,
} from "../production-execution/blackwell-reference-suite";

export const M373_CONTRACT = "aethel.nonlinear-compute-dynamics.m254-dynamics-observation-adapter/1" as const;
export const M373_MILESTONE = "M373" as const;
export const M373_SCHEMA_VERSION = "m373-m254-dynamics-observation-adapter-v1" as const;
export const M373_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M373_PASS = "PASS_2_M254_BRIDGE_AND_CPU_LIVE_CALIBRATION" as const;

export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const STATE_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export type StateComponent = (typeof STATE_COMPONENTS)[number];
export type StateVector = readonly [number, number, number, number, number];

export const STATE_COMPONENT_SCALES: Readonly<Record<StateComponent, string>> = Object.freeze({
  C: "WORKLOAD_KERNEL_COMPUTE_PRESSURE",
  M: "KERNEL_MEMORY_HIERARCHY_PRESSURE",
  B: "DATA_MOVEMENT_BANDWIDTH_PRESSURE",
  L: "INTERCONNECT_COORDINATION_PRESSURE",
  P: "AUTONOMOUS_OPTIMIZATION_POLICY_COORDINATE",
});

export const STATE_MAPPING_VERSION = "m373-canonical-state-mapping-v1" as const;

export type ScheduleId = "baseline" | "structured";
export const SCHEDULE_IDS: readonly ScheduleId[] = Object.freeze(["baseline", "structured"] as const);

export class ObservationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ObservationValidationError";
  }
}

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

function saturate(x: number): number {
  if (!Number.isFinite(x) || x < 0) {
    throw new ObservationValidationError("state mapping input must be a finite non-negative number, got " + String(x));
  }
  return x / (1 + x);
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) {
    throw new ObservationValidationError("state mapping input must be finite, got " + String(x));
  }
  return Math.min(1, Math.max(0, x));
}

// ---------------------------------------------------------------------------
// Canonical state mapping
// ---------------------------------------------------------------------------

export interface IntrinsicState {
  readonly C: number;
  readonly M: number;
  readonly B: number;
  readonly L: number;
}

/** Map an M254 class result to the four intrinsic (policy-independent) state components. */
export function mapIntrinsicState(result: BenchmarkClassResult): IntrinsicState {
  const f = result.fingerprint11D.values;
  const footprint = Math.max(1, f.memoryFootprintBytes);
  return Object.freeze({
    C: round12(saturate(f.computeIntensityFlopsPerByte)),
    M: round12(clamp01(f.cacheHierarchyPressure)),
    B: round12(saturate(f.communicationVolumeBytes / footprint)),
    L: round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
  });
}

export function policyCoordinate(schedule: ScheduleId): number {
  if (schedule === "baseline") return 0;
  if (schedule === "structured") return 1;
  throw new ObservationValidationError("unknown schedule id: " + String(schedule));
}

export function assembleState(intrinsic: IntrinsicState, policy: number): StateVector {
  if (!Number.isFinite(policy) || policy < 0 || policy > 1) {
    throw new ObservationValidationError("policy coordinate P must be finite and within [0, 1]");
  }
  return Object.freeze([intrinsic.C, intrinsic.M, intrinsic.B, intrinsic.L, round12(policy)]) as StateVector;
}

// ---------------------------------------------------------------------------
// Observation records
// ---------------------------------------------------------------------------

export interface ExcludedWallClockTelemetry {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly baselineMs: number;
  readonly structuredMs: number;
  readonly verificationMs: number;
}

export interface DynamicsObservation {
  readonly observationId: string;
  readonly classId: BenchmarkClassId;
  readonly schedule: ScheduleId;
  readonly scheduleDescription: string;
  readonly substrate: "CPU_LIVE";
  readonly sourceMilestone: "M254";
  readonly sourceBenchmarkDigestSha256: string;
  readonly sourceFingerprintSha256: string;
  readonly state: StateVector;
  readonly stateComponents: typeof STATE_COMPONENTS;
  readonly deterministicScheduleUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly observedCostRatio: number;
  readonly exactnessVerified: boolean;
  readonly referenceOutputSha256: string;
  readonly scheduleOutputSha256: string;
  readonly blackwellBottleneckDomain: string;
  readonly observationSha256: string;
}

export interface M373ObservationManifest {
  readonly schemaVersion: typeof M373_SCHEMA_VERSION;
  readonly contract: typeof M373_CONTRACT;
  readonly milestone: typeof M373_MILESTONE;
  readonly sequence: typeof M373_SEQUENCE;
  readonly pass: typeof M373_PASS;
  readonly substrate: "CPU_LIVE";
  readonly stateMapping: Readonly<{
    version: typeof STATE_MAPPING_VERSION;
    components: typeof STATE_COMPONENTS;
    scales: typeof STATE_COMPONENT_SCALES;
    range: "[0, 1]";
    response: "observedCostRatio = deterministicScheduleUnits / deterministicBaselineUnits";
  }>;
  readonly source: Readonly<{
    milestone: "M254";
    contract: typeof M254_CONTRACT;
    suiteManifestSha256: string;
    classCount: number;
    allExactnessVerified: boolean;
    liveImported: true;
  }>;
  readonly classIds: readonly BenchmarkClassId[];
  readonly observationCount: number;
  readonly observations: readonly DynamicsObservation[];
  readonly excludedWallClockTelemetry: readonly (ExcludedWallClockTelemetry & { readonly classId: BenchmarkClassId })[];
  readonly wallClockExcludedFromDigest: true;
  readonly virtualSiliconEvidence: Readonly<{
    mode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
  }>;
  readonly commercialPosture: Readonly<{
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    acquisitionGate: "LOCKED (0 of 5)";
  }>;
  readonly blackwellReferencePosture: Readonly<{
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    gpuAvailability: "NOT_AVAILABLE";
    comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: typeof HONESTY_FOOTER;
  readonly m373ObservationManifestSha256: string;
}

function buildObservation(result: BenchmarkClassResult, schedule: ScheduleId): DynamicsObservation {
  const intrinsic = mapIntrinsicState(result);
  const state = assembleState(intrinsic, policyCoordinate(schedule));
  const units = result.deterministicBenchmarkUnits;
  const scheduleUnits = schedule === "baseline" ? units.baselineUnits : units.structuredUnits;
  if (!(units.baselineUnits > 0) || !Number.isFinite(scheduleUnits)) {
    throw new ObservationValidationError("non-positive or non-finite deterministic units for " + result.classId);
  }
  const body = {
    observationId: result.classId + ":" + schedule,
    classId: result.classId,
    schedule,
    scheduleDescription: schedule === "baseline" ? result.baselineSchedule : result.structuredSchedule,
    substrate: "CPU_LIVE" as const,
    sourceMilestone: "M254" as const,
    sourceBenchmarkDigestSha256: result.benchmarkDigestSha256,
    sourceFingerprintSha256: result.fingerprint11D.fingerprintSha256,
    state,
    stateComponents: STATE_COMPONENTS,
    deterministicScheduleUnits: scheduleUnits,
    deterministicBaselineUnits: units.baselineUnits,
    observedCostRatio: round12(scheduleUnits / units.baselineUnits),
    exactnessVerified: result.exactness.exactnessVerified,
    referenceOutputSha256: result.exactness.referenceOutputSha256,
    scheduleOutputSha256:
      schedule === "baseline" ? result.exactness.referenceOutputSha256 : result.exactness.structuredOutputSha256,
    blackwellBottleneckDomain: result.blackwellReference.bottleneckDomain as string,
  };
  return Object.freeze({ ...body, observationSha256: sha256Json(body) });
}

/** Build the sealed observation manifest from a live M254 suite manifest. */
export function buildObservationManifest(suite: BlackwellReferenceSuiteManifest): M373ObservationManifest {
  const observations: DynamicsObservation[] = [];
  for (const classId of BENCHMARK_CLASS_IDS) {
    const result = suite.classes.find((c) => c.classId === classId);
    if (result === undefined) {
      throw new ObservationValidationError("M254 suite is missing benchmark class " + classId);
    }
    if (result.substrate !== "CPU_LIVE") {
      throw new ObservationValidationError("M254 class " + classId + " is not CPU_LIVE");
    }
    for (const schedule of SCHEDULE_IDS) observations.push(buildObservation(result, schedule));
  }
  const body = {
    schemaVersion: M373_SCHEMA_VERSION,
    contract: M373_CONTRACT,
    milestone: M373_MILESTONE,
    sequence: M373_SEQUENCE,
    pass: M373_PASS,
    substrate: "CPU_LIVE" as const,
    stateMapping: Object.freeze({
      version: STATE_MAPPING_VERSION,
      components: STATE_COMPONENTS,
      scales: STATE_COMPONENT_SCALES,
      range: "[0, 1]" as const,
      response: "observedCostRatio = deterministicScheduleUnits / deterministicBaselineUnits" as const,
    }),
    source: Object.freeze({
      milestone: "M254" as const,
      contract: M254_CONTRACT,
      suiteManifestSha256: suite.suiteManifestSha256,
      classCount: suite.classCount,
      allExactnessVerified: suite.allExactnessVerified,
      liveImported: true as const,
    }),
    classIds: BENCHMARK_CLASS_IDS,
    observationCount: observations.length,
    observations: Object.freeze(observations),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    commercialPosture: Object.freeze({
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    blackwellReferencePosture: Object.freeze({
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  const excludedWallClockTelemetry = suite.classes.map((c) =>
    Object.freeze({
      classId: c.classId,
      clock: "performance.now" as const,
      includedInDigest: false as const,
      baselineMs: c.liveCpuTimingMs.baselineMs,
      structuredMs: c.liveCpuTimingMs.structuredMs,
      verificationMs: c.liveCpuTimingMs.verificationMs,
    }),
  );
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: Object.freeze(excludedWallClockTelemetry),
    m373ObservationManifestSha256: sha256Json(body),
  });
}

/** Run the live M254 suite on CPU_LIVE and emit the sealed M373 observation manifest. */
export function runM373ObservationAdapter(): M373ObservationManifest {
  return buildObservationManifest(runBlackwellReferenceSuite());
}

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

/** Fail-closed verifier for an M373 observation manifest (recomputes every seal). */
export function verifyM373ObservationManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (candidate === null || typeof candidate !== "object") {
    return { ok: false, reasons: ["manifest is not an object"] };
  }
  const m = candidate as Partial<M373ObservationManifest> & Record<string, unknown>;
  if (m.schemaVersion !== M373_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.contract !== M373_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== M373_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wallClockExcludedFromDigest must be true");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const vs = m.virtualSiliconEvidence;
  if (!vs || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
    reasons.push("virtual silicon containment violated");
  }
  const cp = m.commercialPosture;
  if (!cp || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false) {
    reasons.push("commercial posture violated");
  }
  const bp = m.blackwellReferencePosture;
  if (!bp || bp.fabricatedHardwareNumbers !== false || bp.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") {
    reasons.push("blackwell reference posture violated");
  }
  const obs = m.observations;
  if (!Array.isArray(obs) || obs.length !== BENCHMARK_CLASS_IDS.length * SCHEDULE_IDS.length) {
    reasons.push("observation count mismatch");
  } else {
    const seen = new Set<string>();
    for (const o of obs) {
      if (o === null || typeof o !== "object") {
        reasons.push("observation is not an object");
        continue;
      }
      const { observationSha256, ...rest } = o;
      if (!SHA256_RE.test(String(observationSha256)) || sha256Json(rest) !== observationSha256) {
        reasons.push("observation seal mismatch for " + String(o.observationId));
      }
      if (!Array.isArray(o.state) || o.state.length !== 5 || !o.state.every((v: number) => Number.isFinite(v) && v >= 0 && v <= 1)) {
        reasons.push("state vector invalid for " + String(o.observationId));
      }
      if (o.substrate !== "CPU_LIVE") reasons.push("observation substrate must be CPU_LIVE");
      if (!Number.isFinite(o.observedCostRatio) || o.observedCostRatio <= 0) {
        reasons.push("observed cost ratio invalid for " + String(o.observationId));
      }
      if (o.exactnessVerified !== true) reasons.push("observation not exactness-verified: " + String(o.observationId));
      if ("liveCpuTimingMs" in (o as Record<string, unknown>)) reasons.push("wall-clock telemetry inside observation");
      seen.add(String(o.observationId));
    }
    for (const classId of BENCHMARK_CLASS_IDS) {
      for (const schedule of SCHEDULE_IDS) {
        if (!seen.has(classId + ":" + schedule)) reasons.push("missing observation " + classId + ":" + schedule);
      }
    }
  }
  const seal = m.m373ObservationManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m373ObservationManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) {
    reasons.push("manifest seal mismatch");
  }
  return { ok: reasons.length === 0, reasons };
}
