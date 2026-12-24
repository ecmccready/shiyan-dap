/**
 * M263 - Reproducible Baselines & Virtual Competitiveness Metric
 * (PR 1 of 5 in the M263-M267 Virtual Competitive Benchmarking sequence).
 *
 * Shiyan DAP competes through intelligence applied to the allocation,
 * composition, execution and reuse of compute: delivering equivalent useful
 * outcomes at lower total cost without owning physical silicon. Blackwell is a
 * reference envelope only, never an imitation target.
 *
 * Three-plane architecture (declared explicitly in VIRTUAL_COMPETITIVENESS_PLANES):
 *   1. VIRTUAL_SILICON_REPRESENTATION_PLANE - SIMULATION_ONLY, evidence only.
 *   2. RECURSIVE_OPTIMIZATION_PLANE         - residual self() update under the
 *                                            monotone gate J_{t+1} <= J_t.
 *   3. PHYSICAL_EXECUTION_PLANE            - CPU_LIVE, the sole live customer
 *                                            execution substrate.
 *
 * Virtual competitiveness:
 *   VC           = Verified Useful Outcomes / Total Cost of Compute
 *   Relative VC  = VC_shiyan / VC_reference_envelope
 *
 * A verified useful outcome counts only when the live CPU_LIVE run is exact
 * (output digest equals the independent reference digest) AND the monotone gate
 * held. Unverified work, or a non-positive cost, yields VC = 0 (fail closed).
 *
 * The reference envelope cost is derived deterministically from the M254
 * Blackwell-reference suite: the structured schedule's deterministic CPU
 * benchmark model units scaled into M253 cost-model units by that class's M253
 * baseline J over the M254 baseline units. It is a MODELED envelope of CPU
 * model units, NOT a measured GPU / Blackwell number.
 *
 * All cost and VC figures are deterministic CPU cost-model units. Customer
 * savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Live wall-clock timings are
 * reported separately and excluded from every SHA-256 seal.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  VIRTUAL_SILICON_EVIDENCE_REF,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  runBlackwellReferenceSuite,
  type BenchmarkClassResult,
} from "../production-execution/blackwell-reference-suite";

export const M263_CONTRACT = "aethel.virtual-competitiveness.reproducible-baselines/1" as const;
export const M263_MILESTONE = "M263" as const;
export const M263_SCHEMA_VERSION = "m263-virtual-competitiveness-baselines-v1" as const;
export const M263_RECORD_SCHEMA = "m263-virtual-competitiveness-baseline-record-v1" as const;
export const M263_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M263_SEQUENCE = "M263-M267 Virtual Competitive Benchmarking" as const;

export const M263_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M263_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const VC_FORMULA = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const RELATIVE_VC_FORMULA = "Relative VC = VC_shiyan / VC_reference_envelope" as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;
export const REFERENCE_ENVELOPE_STATUS = "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const;

// ---------------------------------------------------------------------------
// Three-plane architecture declaration
// ---------------------------------------------------------------------------

export type VirtualCompetitivenessPlaneId =
  | "VIRTUAL_SILICON_REPRESENTATION_PLANE"
  | "RECURSIVE_OPTIMIZATION_PLANE"
  | "PHYSICAL_EXECUTION_PLANE";

export interface VirtualCompetitivenessPlaneEntry {
  readonly order: 1 | 2 | 3;
  readonly plane: VirtualCompetitivenessPlaneId;
  readonly role: string;
  readonly substrate: "SIMULATION_ONLY" | "CPU_LIVE" | "MODEL_LOGIC_ON_CPU_LIVE";
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly monotoneGate: "J_{t+1} <= J_t" | null;
  readonly residualUpdate: "self()" | null;
  readonly soleLiveCustomerExecutionSubstrate: boolean;
}

export const VIRTUAL_COMPETITIVENESS_PLANES: readonly VirtualCompetitivenessPlaneEntry[] = Object.freeze([
  Object.freeze({
    order: 1 as const,
    plane: "VIRTUAL_SILICON_REPRESENTATION_PLANE" as const,
    role: "Represents workloads, plans and cost structure for reasoning; added evidence only.",
    substrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true,
    canOverrideCpuGate: false as const,
    monotoneGate: null,
    residualUpdate: null,
    soleLiveCustomerExecutionSubstrate: false,
  }),
  Object.freeze({
    order: 2 as const,
    plane: "RECURSIVE_OPTIMIZATION_PLANE" as const,
    role: "Recursively proposes execution plans from residual cost terms and accepts only verified non-regressing candidates.",
    substrate: "MODEL_LOGIC_ON_CPU_LIVE" as const,
    evidenceOnly: false,
    canOverrideCpuGate: false as const,
    monotoneGate: "J_{t+1} <= J_t" as const,
    residualUpdate: "self()" as const,
    soleLiveCustomerExecutionSubstrate: false,
  }),
  Object.freeze({
    order: 3 as const,
    plane: "PHYSICAL_EXECUTION_PLANE" as const,
    role: "Executes and verifies every candidate on the host CPU; the sole live customer execution substrate.",
    substrate: "CPU_LIVE" as const,
    evidenceOnly: false,
    canOverrideCpuGate: false as const,
    monotoneGate: "J_{t+1} <= J_t" as const,
    residualUpdate: null,
    soleLiveCustomerExecutionSubstrate: true,
  }),
]);

// ---------------------------------------------------------------------------
// Virtual competitiveness formulas (fail closed)
// ---------------------------------------------------------------------------

export interface VirtualCompetitivenessInput {
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly totalComputeCost: number;
}

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function isPositiveFinite(value: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** A verified useful outcome counts only when exactness AND the monotone gate hold. */
export function countVerifiedUsefulOutcomes(input: VirtualCompetitivenessInput): 0 | 1 {
  if (input.exactnessVerified !== true || input.monotoneGatePassed !== true) return 0;
  if (!isPositiveFinite(input.totalComputeCost)) return 0;
  return 1;
}

/**
 * VC = Verified Useful Outcomes / Total Cost of Compute.
 * Returns 0 (fail closed) unless exactnessVerified === true, monotoneGatePassed === true
 * and totalComputeCost > 0, so unverified work never receives a positive VC.
 */
export function computeVirtualCompetitiveness(input: VirtualCompetitivenessInput): number {
  const outcomes = countVerifiedUsefulOutcomes(input);
  if (outcomes === 0) return 0;
  return outcomes / input.totalComputeCost;
}

/** Relative VC = shiyanVC / referenceEnvelopeVC, rounded to 6 decimals; 0 when either is non-positive. */
export function computeRelativeVC(shiyanVC: number, referenceEnvelopeVC: number): number {
  if (!isPositiveFinite(shiyanVC) || !isPositiveFinite(referenceEnvelopeVC)) return 0;
  return roundTo(shiyanVC / referenceEnvelopeVC, 6);
}

// ---------------------------------------------------------------------------
// Per-class baseline records
// ---------------------------------------------------------------------------

export interface ReferenceEnvelopeRecord {
  readonly source: "M254_BLACKWELL_REFERENCE_SUITE";
  readonly referenceClassId: string;
  readonly referenceEnvelopeStatus: typeof REFERENCE_ENVELOPE_STATUS;
  readonly bottleneckDomain: string;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly gpuAvailability: "NOT_AVAILABLE";
  readonly fabricatedHardwareNumbers: false;
  readonly measuredBlackwellMetrics: null;
  readonly referenceExactnessVerified: boolean;
  readonly m254BaselineUnits: number;
  readonly m254StructuredUnits: number;
  readonly m254StructuredToBaselineRatio: number;
  readonly unitScaleM253JPerM254Unit: number;
  readonly derivation: "referenceEnvelopeCostUnits = m253BaselineJ * (m254StructuredUnits / m254BaselineUnits)";
  readonly benchmarkDigestSha256: string;
}

export interface VirtualCompetitivenessBaselineRecord {
  readonly schemaVersion: typeof M263_RECORD_SCHEMA;
  readonly milestone: "M263";
  readonly classId: WorkloadClass;
  readonly substrate: "CPU_LIVE";
  readonly stateSignatureSha256: string;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly deltaJ: number;
  readonly relativeCostReductionPct: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly baselineVC: number;
  readonly optimizedVC: number;
  readonly vcGainRatio: number;
  readonly referenceEnvelope: ReferenceEnvelopeRecord;
  readonly referenceEnvelopeCostUnits: number;
  readonly referenceEnvelopeVC: number;
  readonly relativeVC: number;
  readonly m253ArtifactDigestSha256: string;
  readonly baselineRecordSha256: string;
}

function referenceEnvelopeFor(
  reference: BenchmarkClassResult,
  m253BaselineJ: number,
): { envelope: ReferenceEnvelopeRecord; costUnits: number } {
  const base = reference.deterministicBenchmarkUnits.baselineUnits;
  const structured = reference.deterministicBenchmarkUnits.structuredUnits;
  const ratio = isPositiveFinite(base) ? structured / base : 0;
  const scale = isPositiveFinite(base) ? m253BaselineJ / base : 0;
  const costUnits = roundTo(m253BaselineJ * ratio, 9);
  return {
    costUnits,
    envelope: Object.freeze({
      source: "M254_BLACKWELL_REFERENCE_SUITE" as const,
      referenceClassId: reference.classId,
      referenceEnvelopeStatus: REFERENCE_ENVELOPE_STATUS,
      bottleneckDomain: reference.blackwellReference.bottleneckDomain,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
      referenceExactnessVerified: reference.exactness.exactnessVerified,
      m254BaselineUnits: base,
      m254StructuredUnits: structured,
      m254StructuredToBaselineRatio: roundTo(ratio, 9),
      unitScaleM253JPerM254Unit: roundTo(scale, 9),
      derivation: "referenceEnvelopeCostUnits = m253BaselineJ * (m254StructuredUnits / m254BaselineUnits)" as const,
      benchmarkDigestSha256: reference.benchmarkDigestSha256,
    }),
  };
}

export function buildBaselineRecord(
  artifact: VerifiedOptimizationArtifact,
  reference: BenchmarkClassResult,
): { record: VirtualCompetitivenessBaselineRecord; liveMs: number; evaluations: number } {
  const baselineJ = artifact.baselineJ;
  const optimizedJ = artifact.finalJ;
  const stepsMonotone = artifact.stepTrace.every((s) => s.monotoneHeld === true);
  const monotoneGatePassed = artifact.monotoneInvariantHeld === true && stepsMonotone && optimizedJ <= baselineJ;
  const exactnessVerified =
    artifact.exactnessVerified === true &&
    artifact.stepTrace.every((s) => s.exactnessVerified === true) &&
    reference.exactness.exactnessVerified === true;

  const optimizedOutcomes = countVerifiedUsefulOutcomes({ exactnessVerified, monotoneGatePassed, totalComputeCost: optimizedJ });
  const baselineVC = computeVirtualCompetitiveness({ exactnessVerified, monotoneGatePassed, totalComputeCost: baselineJ });
  const optimizedVC = computeVirtualCompetitiveness({ exactnessVerified, monotoneGatePassed, totalComputeCost: optimizedJ });
  const vcGainRatio = baselineVC > 0 ? roundTo(optimizedVC / baselineVC, 6) : 0;

  const { envelope, costUnits } = referenceEnvelopeFor(reference, baselineJ);
  const referenceEnvelopeVC = computeVirtualCompetitiveness({
    exactnessVerified: envelope.referenceExactnessVerified,
    monotoneGatePassed: envelope.m254StructuredUnits <= envelope.m254BaselineUnits,
    totalComputeCost: costUnits,
  });
  const relativeVC = computeRelativeVC(optimizedVC, referenceEnvelopeVC);

  const payload = {
    schemaVersion: M263_RECORD_SCHEMA,
    milestone: M263_MILESTONE,
    classId: artifact.workloadClass,
    substrate: "CPU_LIVE" as const,
    stateSignatureSha256: artifact.stateSignatureSha256,
    costUnitLabel: COST_UNIT_LABEL,
    baselineJ,
    optimizedJ,
    deltaJ: roundTo(baselineJ - optimizedJ, 9),
    relativeCostReductionPct: baselineJ > 0 ? roundTo(((baselineJ - optimizedJ) / baselineJ) * 100, 6) : 0,
    exactnessVerified,
    monotoneGatePassed,
    verifiedUsefulOutcomes: optimizedOutcomes,
    baselineVC: roundTo(baselineVC, 15),
    optimizedVC: roundTo(optimizedVC, 15),
    vcGainRatio,
    referenceEnvelope: envelope,
    referenceEnvelopeCostUnits: costUnits,
    referenceEnvelopeVC: roundTo(referenceEnvelopeVC, 15),
    relativeVC,
    m253ArtifactDigestSha256: artifact.artifactDigestSha256,
  };
  return {
    record: Object.freeze({ ...payload, baselineRecordSha256: hashOf(payload) }),
    liveMs: artifact.liveCpuRunSummary.totalLiveMs,
    evaluations: artifact.liveCpuRunSummary.evaluations,
  };
}

export function verifyBaselineRecordSeal(record: VirtualCompetitivenessBaselineRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.baselineRecordSha256;
  return hashOf(rest) === record.baselineRecordSha256;
}

// ---------------------------------------------------------------------------
// Fail-closed unverified outcome probe
// ---------------------------------------------------------------------------

export interface UnverifiedProbeCase {
  readonly label: string;
  readonly input: VirtualCompetitivenessInput;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly vc: number;
  readonly referenceEnvelopeVC: number;
  readonly relativeVC: number;
  readonly failClosed: boolean;
}

export interface UnverifiedOutcomeProbe {
  readonly cases: readonly UnverifiedProbeCase[];
  readonly allFailClosed: boolean;
}

export function runUnverifiedOutcomeProbe(referenceEnvelopeVC: number): UnverifiedOutcomeProbe {
  const inputs: ReadonlyArray<{ label: string; input: VirtualCompetitivenessInput }> = [
    { label: "EXACTNESS_UNVERIFIED", input: { exactnessVerified: false, monotoneGatePassed: true, totalComputeCost: 1000 } },
    { label: "MONOTONE_GATE_FAILED", input: { exactnessVerified: true, monotoneGatePassed: false, totalComputeCost: 1000 } },
    { label: "EXACTNESS_AND_MONOTONE_FAILED", input: { exactnessVerified: false, monotoneGatePassed: false, totalComputeCost: 1000 } },
    { label: "ZERO_TOTAL_COMPUTE_COST", input: { exactnessVerified: true, monotoneGatePassed: true, totalComputeCost: 0 } },
    { label: "NEGATIVE_TOTAL_COMPUTE_COST", input: { exactnessVerified: true, monotoneGatePassed: true, totalComputeCost: -5 } },
    { label: "NON_FINITE_TOTAL_COMPUTE_COST", input: { exactnessVerified: true, monotoneGatePassed: true, totalComputeCost: Number.NaN } },
  ];
  const cases = inputs.map(({ label, input }) => {
    const outcomes = countVerifiedUsefulOutcomes(input);
    const vc = computeVirtualCompetitiveness(input);
    const relativeVC = computeRelativeVC(vc, referenceEnvelopeVC);
    return Object.freeze({
      label,
      input: Object.freeze({
        ...input,
        totalComputeCost: Number.isFinite(input.totalComputeCost) ? input.totalComputeCost : -1,
      }),
      verifiedUsefulOutcomes: outcomes,
      vc,
      referenceEnvelopeVC,
      relativeVC,
      failClosed: outcomes === 0 && vc === 0 && relativeVC === 0,
    });
  });
  return Object.freeze({ cases: Object.freeze(cases), allFailClosed: cases.every((c) => c.failClosed) });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface LiveCpuSummaryMs {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly substrate: "CPU_LIVE";
  readonly m253LiveMs: number;
  readonly m254LiveMs: number;
  readonly m253Evaluations: number;
  readonly totalMs: number;
  readonly note: string;
}

export interface VirtualCompetitivenessBaselineManifest {
  readonly schemaVersion: typeof M263_SCHEMA_VERSION;
  readonly contract: typeof M263_CONTRACT;
  readonly milestone: "M263";
  readonly sequence: typeof M263_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly costModelUnitsOnly: true;
  readonly vcFormula: typeof VC_FORMULA;
  readonly relativeVcFormula: typeof RELATIVE_VC_FORMULA;
  readonly planes: readonly VirtualCompetitivenessPlaneEntry[];
  readonly referenceEnvelopeStatus: typeof REFERENCE_ENVELOPE_STATUS;
  readonly blackwellPosture: {
    readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
    readonly role: "REFERENCE_ENVELOPE_NOT_IMITATION";
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly fabricatedHardwareNumbers: false;
    readonly measuredBlackwellMetrics: null;
  };
  readonly classCount: number;
  readonly classes: readonly VirtualCompetitivenessBaselineRecord[];
  readonly allClassesVerified: boolean;
  readonly aggregate: {
    readonly meanVcGainRatio: number;
    readonly meanRelativeVC: number;
    readonly meanRelativeCostReductionPct: number;
    readonly costModelUnitsOnly: true;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  };
  readonly unverifiedOutcomeProbe: UnverifiedOutcomeProbe;
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly commercialPosture: {
    readonly coreMetric: typeof M263_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly baselineManifestSha256: string;
  readonly liveCpuSummaryMs: LiveCpuSummaryMs;
}

export function runVirtualCompetitivenessBaselines(): VirtualCompetitivenessBaselineManifest {
  const harness = runProductionExecutionHarness(DEFAULT_RECURSIVE_ITERATIONS);
  const suite = runBlackwellReferenceSuite();

  let m253LiveMs = 0;
  let m253Evaluations = 0;
  const classes: VirtualCompetitivenessBaselineRecord[] = [];
  for (const cls of WORKLOAD_CLASSES) {
    const artifact = runRecursiveCostReduction(CANONICAL_WORKLOAD_SEEDS[cls], {
      iterations: DEFAULT_RECURSIVE_ITERATIONS,
    });
    const reference = suite.classes.find((c) => c.classId === cls);
    if (!reference) throw new Error("M254 reference envelope missing for class " + cls);
    const built = buildBaselineRecord(artifact, reference);
    m253LiveMs += built.liveMs;
    m253Evaluations += built.evaluations;
    classes.push(built.record);
  }
  const m254LiveMs = suite.classes.reduce(
    (acc, c) => acc + c.liveCpuTimingMs.baselineMs + c.liveCpuTimingMs.structuredMs + c.liveCpuTimingMs.verificationMs,
    0,
  );

  const n = classes.length;
  const mean = (pick: (r: VirtualCompetitivenessBaselineRecord) => number): number =>
    n > 0 ? roundTo(classes.reduce((acc, r) => acc + pick(r), 0) / n, 6) : 0;
  const meanRefVC = n > 0 ? classes.reduce((acc, r) => acc + r.referenceEnvelopeVC, 0) / n : 0;

  const body = {
    schemaVersion: M263_SCHEMA_VERSION,
    contract: M263_CONTRACT,
    milestone: M263_MILESTONE,
    sequence: M263_SEQUENCE,
    firstVertical: M263_FIRST_VERTICAL,
    substrate: "CPU_LIVE" as const,
    costUnitLabel: COST_UNIT_LABEL,
    costModelUnitsOnly: true as const,
    vcFormula: VC_FORMULA,
    relativeVcFormula: RELATIVE_VC_FORMULA,
    planes: VIRTUAL_COMPETITIVENESS_PLANES,
    referenceEnvelopeStatus: REFERENCE_ENVELOPE_STATUS,
    blackwellPosture: Object.freeze({
      referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
      role: "REFERENCE_ENVELOPE_NOT_IMITATION" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
    }),
    classCount: n,
    classes: Object.freeze(classes),
    allClassesVerified: classes.every(
      (r) => r.exactnessVerified && r.monotoneGatePassed && r.verifiedUsefulOutcomes === 1,
    ),
    aggregate: Object.freeze({
      meanVcGainRatio: mean((r) => r.vcGainRatio),
      meanRelativeVC: mean((r) => r.relativeVC),
      meanRelativeCostReductionPct: mean((r) => r.relativeCostReductionPct),
      costModelUnitsOnly: true as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    }),
    unverifiedOutcomeProbe: runUnverifiedOutcomeProbe(meanRefVC),
    upstream: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: VIRTUAL_SILICON_EVIDENCE_REF.source,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M263_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M263_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    baselineManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      m253LiveMs: roundTo(m253LiveMs, 3),
      m254LiveMs: roundTo(m254LiveMs, 3),
      m253Evaluations,
      totalMs: roundTo(m253LiveMs + m254LiveMs, 3),
      note: "Live host CPU wall-clock telemetry; excluded from baselineManifestSha256.",
    }),
  });
}

export function verifyBaselineManifestSeal(manifest: VirtualCompetitivenessBaselineManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.baselineManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.baselineManifestSha256;
}
