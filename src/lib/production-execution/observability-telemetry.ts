/**
 * M261 - Production Observability & Telemetry Plane.
 *
 * Builds a structured, SHA-256-sealed production observability snapshot over the M253 production
 * execution and recursive cost-reduction harness (real CPU_LIVE execution) for the 4 canonical
 * workload classes, aligned with the M254 benchmark reference suite envelopes.
 *
 * Per-class telemetry records carry the initial and final 5-term cost breakdown
 * (execution, memory, communication, verification, orchestration), initialJ, finalJ, deltaJ,
 * relativeReductionPct, iterationsExecuted, the monotone-gate and exactness health flags and a
 * telemetryRecordSha256 seal. The health summary counts monotone-gate passes/rejections and
 * exactness passes/failures; the fail-closed drift probe flips overallHealthStatus to
 * DRIFT_DETECTED whenever any monotone-gate rejection or exactness failure is observed.
 *
 * M254 reference envelopes are structural workload-class mappings only: SIMULATION_ONLY framing,
 * hardwareMeasurementStatus NOT_MEASURED_ON_GPU, no fabricated GPU / Blackwell numbers.
 *
 * No wall-clock timings enter any hashed payload. CPU_LIVE is the sole live substrate. Virtual
 * Silicon is SIMULATION_ONLY added evidence only. Pure computation: no writes, no persistence,
 * no network.
 */
import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_COMMERCIAL_POSTURE,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  type CommercialPosture,
  type CostBreakdown5Term,
  type WorkloadClass,
  type WorkloadState11D,
} from "./recursive-cost-harness";
import {
  runBlackwellReferenceSuite,
  type BenchmarkClassResult,
  type BlackwellBottleneckDomain,
} from "./blackwell-reference-suite";

export const M261_CONTRACT = "aethel.production-execution.observability-telemetry/1" as const;
export const M261_MILESTONE = "M261" as const;
export const M261_SNAPSHOT_SCHEMA = "m261-production-observability-snapshot-v1" as const;
export const M261_RECORD_SCHEMA = "m261-class-telemetry-record-v1" as const;
export const M261_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M261_PLANE = "OBSERVABILITY_TELEMETRY_PLANE" as const;
export const M261_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M261_CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const M261_DRIFT_ALERT_CODE = "TELEMETRY_DRIFT_OR_EXACTNESS_FAULT" as const;

/** Alias for the M253 workload class identifier used by telemetry records. */
export type WorkloadClassId = WorkloadClass;

/** Canonical 11D workload states (the M253 canonical seeds) for the 4 workload classes. */
export const CANONICAL_WORKLOAD_STATES_11D: Readonly<Record<WorkloadClassId, WorkloadState11D>> = CANONICAL_WORKLOAD_SEEDS;

export const M261_WORKLOAD_CLASS_IDS: readonly WorkloadClassId[] = WORKLOAD_CLASSES;

export function isWorkloadClassId(value: unknown): value is WorkloadClassId {
  return typeof value === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

/**
 * Resolve a classId query value to a canonical workload class. Accepts the canonical hyphenated ids
 * (e.g. "matrix-mult") and the underscore spelling (e.g. "matrix_mult"). Returns null for unknown values.
 */
export function resolveWorkloadClassId(value: unknown): WorkloadClassId | null {
  if (typeof value !== "string") return null;
  if (isWorkloadClassId(value)) return value;
  const hyphenated = value.replace(/_/g, "-");
  return isWorkloadClassId(hyphenated) ? hyphenated : null;
}

export type OverallHealthStatus = "NOMINAL" | "DRIFT_DETECTED";
export type DriftAlertCode = typeof M261_DRIFT_ALERT_CODE | null;

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

// ---------------------------------------------------------------------------
// Reference envelope (M254) - structural mapping only, SIMULATION_ONLY framing
// ---------------------------------------------------------------------------

export interface ReferenceEnvelope {
  readonly source: "M254_BLACKWELL_REFERENCE_SUITE";
  readonly framing: "SIMULATION_ONLY_REFERENCE_ENVELOPE";
  readonly referenceClassId: string;
  readonly bottleneckDomain: BlackwellBottleneckDomain;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly gpuAvailability: "NOT_AVAILABLE";
  readonly comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
  readonly fabricatedHardwareNumbers: false;
  readonly measuredBlackwellMetrics: null;
  readonly referenceExactnessVerified: boolean;
  readonly benchmarkDigestSha256: string;
}

function referenceEnvelopeFor(result: BenchmarkClassResult): ReferenceEnvelope {
  return Object.freeze({
    source: "M254_BLACKWELL_REFERENCE_SUITE" as const,
    framing: "SIMULATION_ONLY_REFERENCE_ENVELOPE" as const,
    referenceClassId: result.classId,
    bottleneckDomain: result.blackwellReference.bottleneckDomain,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
    gpuAvailability: "NOT_AVAILABLE" as const,
    comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY" as const,
    fabricatedHardwareNumbers: false as const,
    measuredBlackwellMetrics: null,
    referenceExactnessVerified: result.exactness.exactnessVerified,
    benchmarkDigestSha256: result.benchmarkDigestSha256,
  });
}

// ---------------------------------------------------------------------------
// Per-class telemetry record
// ---------------------------------------------------------------------------

export interface GateCounters {
  readonly monotoneGatePasses: number;
  readonly monotoneGateRejections: number;
  readonly exactnessPasses: number;
  readonly exactnessFailures: number;
}

export interface ClassTelemetryRecord {
  readonly schemaVersion: typeof M261_RECORD_SCHEMA;
  readonly classId: WorkloadClassId;
  readonly substrate: "CPU_LIVE";
  readonly stateSignatureSha256: string;
  readonly initialFiveTermBreakdown: CostBreakdown5Term;
  readonly finalFiveTermBreakdown: CostBreakdown5Term;
  readonly initialJ: number;
  readonly finalJ: number;
  readonly deltaJ: number;
  readonly relativeReductionPct: number;
  readonly costUnitLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA";
  readonly iterationsExecuted: number;
  readonly gateCounters: GateCounters;
  readonly monotoneGatePassed: boolean;
  readonly exactnessVerified: boolean;
  readonly m253ArtifactDigestSha256: string;
  readonly referenceEnvelope: ReferenceEnvelope;
  readonly telemetryRecordSha256: string;
}

export interface ClassTelemetryBuild {
  readonly record: ClassTelemetryRecord;
  readonly liveMs: number;
  readonly liveEvaluations: number;
}

function buildClassTelemetry(classId: WorkloadClassId, reference: BenchmarkClassResult): ClassTelemetryBuild {
  const state = CANONICAL_WORKLOAD_STATES_11D[classId];
  const artifact = runRecursiveCostReduction(state, { iterations: DEFAULT_RECURSIVE_ITERATIONS });
  let monotoneGatePasses = 0;
  let monotoneGateRejections = 0;
  let exactnessPasses = 0;
  let exactnessFailures = 0;
  for (const step of artifact.stepTrace) {
    if (step.monotoneHeld) monotoneGatePasses += 1;
    if (!step.monotoneHeld || step.rejectionReason === "MONOTONE_REGRESSION") monotoneGateRejections += 1;
    if (step.exactnessVerified) exactnessPasses += 1;
    else exactnessFailures += 1;
  }
  const monotoneGatePassed =
    artifact.monotoneInvariantHeld && monotoneGateRejections === 0 && artifact.finalJ <= artifact.baselineJ;
  const exactnessVerified = artifact.exactnessVerified && exactnessFailures === 0;
  const initialJ = artifact.baselineJ;
  const finalJ = artifact.finalJ;
  const payload = {
    schemaVersion: M261_RECORD_SCHEMA,
    classId,
    substrate: "CPU_LIVE" as const,
    stateSignatureSha256: artifact.stateSignatureSha256,
    initialFiveTermBreakdown: artifact.baselineBreakdown,
    finalFiveTermBreakdown: artifact.finalBreakdown,
    initialJ,
    finalJ,
    deltaJ: roundTo(initialJ - finalJ, 9),
    relativeReductionPct: initialJ > 0 ? roundTo(((initialJ - finalJ) / initialJ) * 100, 6) : 0,
    costUnitLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA" as const,
    iterationsExecuted: artifact.iterations,
    gateCounters: Object.freeze({ monotoneGatePasses, monotoneGateRejections, exactnessPasses, exactnessFailures }),
    monotoneGatePassed,
    exactnessVerified,
    m253ArtifactDigestSha256: artifact.artifactDigestSha256,
    referenceEnvelope: referenceEnvelopeFor(reference),
  };
  return {
    record: Object.freeze({ ...payload, telemetryRecordSha256: hashOf(payload) }),
    liveMs: artifact.liveCpuRunSummary.totalLiveMs,
    liveEvaluations: artifact.liveCpuRunSummary.evaluations,
  };
}

export function verifyClassTelemetryRecord(record: ClassTelemetryRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.telemetryRecordSha256;
  return hashOf(rest) === record.telemetryRecordSha256;
}

// ---------------------------------------------------------------------------
// Health & drift summary (fail closed)
// ---------------------------------------------------------------------------

export interface DriftHealthCounters {
  readonly monotoneGatePasses: number;
  readonly monotoneGateRejections: number;
  readonly exactnessPasses: number;
  readonly exactnessFailures: number;
  readonly classesObserved: number;
}

export interface ObservabilityHealthSummary extends DriftHealthCounters {
  readonly overallHealthStatus: OverallHealthStatus;
  readonly alertCode: DriftAlertCode;
  readonly failClosed: true;
}

function validCounter(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && Number.isInteger(n) && n >= 0;
}

/**
 * Fail-closed drift probe. Any monotoneGateRejections > 0 or exactnessFailures > 0 flips the status to
 * DRIFT_DETECTED with alertCode TELEMETRY_DRIFT_OR_EXACTNESS_FAULT. Malformed counters (non-integer,
 * negative, non-finite) or zero classes observed are also treated as drift, fail closed.
 */
export function evaluateDriftHealthProbe(counters: DriftHealthCounters): ObservabilityHealthSummary {
  const c = (counters ?? {}) as Partial<DriftHealthCounters>;
  const wellFormed =
    validCounter(c.monotoneGatePasses) &&
    validCounter(c.monotoneGateRejections) &&
    validCounter(c.exactnessPasses) &&
    validCounter(c.exactnessFailures) &&
    validCounter(c.classesObserved) &&
    c.classesObserved > 0;
  const drift = !wellFormed || c.monotoneGateRejections! > 0 || c.exactnessFailures! > 0;
  const num = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  return Object.freeze({
    overallHealthStatus: drift ? ("DRIFT_DETECTED" as const) : ("NOMINAL" as const),
    alertCode: drift ? M261_DRIFT_ALERT_CODE : null,
    monotoneGatePasses: num(c.monotoneGatePasses),
    monotoneGateRejections: num(c.monotoneGateRejections),
    exactnessPasses: num(c.exactnessPasses),
    exactnessFailures: num(c.exactnessFailures),
    classesObserved: num(c.classesObserved),
    failClosed: true as const,
  });
}

// ---------------------------------------------------------------------------
// Production observability snapshot
// ---------------------------------------------------------------------------

export interface LiveCpuSummaryMs {
  readonly substrate: "CPU_LIVE";
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly m253Evaluations: number;
  readonly m253LiveMs: number;
  readonly m254ReferenceSuiteMs: number;
  readonly totalMs: number;
  readonly note: string;
}

export interface ProductionObservabilitySnapshot {
  readonly schemaVersion: typeof M261_SNAPSHOT_SCHEMA;
  readonly contract: typeof M261_CONTRACT;
  readonly milestone: "M261";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: typeof M261_PLANE;
  readonly substrate: "CPU_LIVE";
  readonly readOnly: true;
  readonly filterClassId: WorkloadClassId | null;
  readonly allowedClassIds: readonly WorkloadClassId[];
  readonly records: readonly ClassTelemetryRecord[];
  readonly health: ObservabilityHealthSummary;
  readonly driftProbes: readonly {
    readonly probe: string;
    readonly counters: DriftHealthCounters;
    readonly overallHealthStatus: OverallHealthStatus;
    readonly alertCode: DriftAlertCode;
  }[];
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
    readonly note: string;
  };
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly observabilityManifestSha256: string;
  readonly liveCpuSummaryMs: LiveCpuSummaryMs;
}

export class ObservabilityClassValidationError extends Error {
  readonly allowedClassIds: readonly WorkloadClassId[] = M261_WORKLOAD_CLASS_IDS;
  constructor(value: unknown) {
    super("INVALID_WORKLOAD_CLASS_ID: " + String(value));
    this.name = "ObservabilityClassValidationError";
  }
}

export interface ObservabilitySnapshotOptions {
  readonly classId?: WorkloadClassId | string;
}

/**
 * Build the production observability snapshot. Fail closed: an unknown classId throws
 * ObservabilityClassValidationError.
 */
export function buildProductionObservabilitySnapshot(
  options: ObservabilitySnapshotOptions = {},
): ProductionObservabilitySnapshot {
  const started = performance.now();
  const filter = options.classId;
  let resolvedFilter: WorkloadClassId | null = null;
  if (filter !== undefined) {
    resolvedFilter = resolveWorkloadClassId(filter);
    if (resolvedFilter === null) throw new ObservabilityClassValidationError(filter);
  }
  const selected: readonly WorkloadClassId[] = resolvedFilter === null ? M261_WORKLOAD_CLASS_IDS : [resolvedFilter];

  const suiteStarted = performance.now();
  const suite = runBlackwellReferenceSuite();
  const suiteMs = performance.now() - suiteStarted;
  const referenceByClass = new Map<string, BenchmarkClassResult>(suite.classes.map((c) => [c.classId, c]));

  const builds: ClassTelemetryBuild[] = selected.map((id) => {
    const ref = referenceByClass.get(id);
    if (!ref) throw new ObservabilityClassValidationError(id);
    return buildClassTelemetry(id, ref);
  });
  const records = builds.map((b) => b.record);

  const counters: DriftHealthCounters = {
    monotoneGatePasses: records.reduce((s, r) => s + r.gateCounters.monotoneGatePasses, 0),
    monotoneGateRejections: records.reduce((s, r) => s + r.gateCounters.monotoneGateRejections, 0),
    exactnessPasses: records.reduce((s, r) => s + r.gateCounters.exactnessPasses, 0),
    exactnessFailures: records.reduce((s, r) => s + r.gateCounters.exactnessFailures, 0),
    classesObserved: records.length,
  };
  let health = evaluateDriftHealthProbe(counters);
  // A class whose own monotone or exactness flag failed is drift even if step counters disagree.
  if (records.some((r) => !r.monotoneGatePassed || !r.exactnessVerified) || records.some((r) => !verifyClassTelemetryRecord(r))) {
    health = Object.freeze({ ...health, overallHealthStatus: "DRIFT_DETECTED" as const, alertCode: M261_DRIFT_ALERT_CODE });
  }

  const probeInputs: readonly { probe: string; counters: DriftHealthCounters }[] = [
    { probe: "SYNTHETIC_NOMINAL", counters: { monotoneGatePasses: 16, monotoneGateRejections: 0, exactnessPasses: 16, exactnessFailures: 0, classesObserved: 4 } },
    { probe: "SYNTHETIC_MONOTONE_REJECTION", counters: { monotoneGatePasses: 15, monotoneGateRejections: 1, exactnessPasses: 16, exactnessFailures: 0, classesObserved: 4 } },
    { probe: "SYNTHETIC_EXACTNESS_FAILURE", counters: { monotoneGatePasses: 16, monotoneGateRejections: 0, exactnessPasses: 15, exactnessFailures: 1, classesObserved: 4 } },
  ];
  const driftProbes = probeInputs.map((p) => {
    const h = evaluateDriftHealthProbe(p.counters);
    return Object.freeze({ probe: p.probe, counters: Object.freeze({ ...p.counters }), overallHealthStatus: h.overallHealthStatus, alertCode: h.alertCode });
  });

  const harness = runProductionExecutionHarness();

  const body = {
    schemaVersion: M261_SNAPSHOT_SCHEMA,
    contract: M261_CONTRACT,
    milestone: "M261" as const,
    firstVertical: "COMPUTE_SILICON" as const,
    plane: M261_PLANE,
    substrate: "CPU_LIVE" as const,
    readOnly: true as const,
    filterClassId: resolvedFilter,
    allowedClassIds: M261_WORKLOAD_CLASS_IDS,
    records,
    health,
    driftProbes,
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
      note: "Optional added evidence only; never gates, replaces or overrides CPU_LIVE execution.",
    }),
    commercialPosture: M253_COMMERCIAL_POSTURE,
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M261_HONESTY_FOOTER,
  };
  // Seal excludes live wall-clock timings so the manifest digest is reproducible.
  const observabilityManifestSha256 = hashOf(body);
  const m253LiveMs = builds.reduce((s, b) => s + b.liveMs, 0);
  const totalMs = performance.now() - started;
  return Object.freeze({
    ...body,
    observabilityManifestSha256,
    liveCpuSummaryMs: Object.freeze({
      substrate: "CPU_LIVE" as const,
      clock: "performance.now" as const,
      includedInDigest: false as const,
      m253Evaluations: builds.reduce((s, b) => s + b.liveEvaluations, 0),
      m253LiveMs,
      m254ReferenceSuiteMs: suiteMs,
      totalMs,
      note: "Live host CPU wall-clock telemetry; excluded from observabilityManifestSha256.",
    }),
  });
}

/** Recompute the snapshot seal (excluding liveCpuSummaryMs) and compare. */
export function verifyObservabilitySnapshot(snapshot: ProductionObservabilitySnapshot): boolean {
  const rest: Record<string, unknown> = { ...snapshot };
  delete rest.liveCpuSummaryMs;
  delete rest.observabilityManifestSha256;
  return hashOf(rest) === snapshot.observabilityManifestSha256;
}
