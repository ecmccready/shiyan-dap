import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runRecursiveCostReduction,
  type WorkloadClass,
} from "@/lib/production-execution/recursive-cost-harness";
import {
  BLACKWELL_BOTTLENECK_DOMAINS,
  runBlackwellReferenceSuite,
  runSingleBenchmarkClass,
  type BenchmarkClassResult,
  type BlackwellBottleneckDomain,
} from "@/lib/production-execution/blackwell-reference-suite";
import { hashOf } from "@/lib/aethel-v1/sha256";

export const M262_CONTRACT = "aethel.production-execution.commercial-execution-api/1" as const;
export const M262_MILESTONE = "M262" as const;
export const M262_SCHEMA_VERSION = "m262-commercial-execution-api-v1" as const;
export const M262_PLANE = "COMMERCIAL_API_UI_PLANE" as const;
export const M262_VERTICAL_OWNERSHIP = "Compute/Silicon" as const;
export const M262_CORE_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const M262_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const ALLOWED_WORKLOAD_CLASS_IDS: readonly WorkloadClass[] = WORKLOAD_CLASSES;

export const WORKLOAD_CLASS_ALIASES: Readonly<Record<string, WorkloadClass>> = Object.freeze({
  "matrix-mult": "matrix-mult",
  matrix_mult: "matrix-mult",
  "memory-hierarchy": "memory-hierarchy",
  memory_hierarchy: "memory-hierarchy",
  "interconnect-network": "interconnect-network",
  interconnect_network: "interconnect-network",
  "llm-inference-runtime": "llm-inference-runtime",
  llm_inference_runtime: "llm-inference-runtime",
});

export const CUSTOMER_PIPELINE_STAGES: readonly string[] = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid conversion",
  "Workspace A",
]);

export interface CommercialStackPlaneEntry {
  readonly planeId: string;
  readonly milestones: readonly string[];
  readonly scope: string;
  readonly substrate: "CPU_LIVE";
}

export const M253_TO_M262_STACK_PLANES: readonly CommercialStackPlaneEntry[] = Object.freeze([
  Object.freeze({
    planeId: "EXECUTION_PLANE",
    milestones: Object.freeze(["M253"]),
    scope: "Recursive cost-reduction execution harness with monotone exactness gate",
    substrate: "CPU_LIVE" as const,
  }),
  Object.freeze({
    planeId: "BENCHMARK_PLANE",
    milestones: Object.freeze(["M254"]),
    scope: "Blackwell-reference 4-class benchmark suite (structural workload mapping only)",
    substrate: "CPU_LIVE" as const,
  }),
  Object.freeze({
    planeId: "OPTIMIZER_LEDGER_PLANE",
    milestones: Object.freeze(["M255", "M256"]),
    scope: "Optimizer-to-execution runtime integration and verified cost-reduction ledger",
    substrate: "CPU_LIVE" as const,
  }),
  Object.freeze({
    planeId: "ARTIFACT_REUSE_PLANE",
    milestones: Object.freeze(["M257", "M258"]),
    scope: "Persistent verified optimization artifact registry and cross-workbench reuse",
    substrate: "CPU_LIVE" as const,
  }),
  Object.freeze({
    planeId: "ISOLATION_SCHEDULER_PLANE",
    milestones: Object.freeze(["M259", "M260"]),
    scope: "Multi-tenant execution isolation, quota guardrails, and Workspace A scheduler",
    substrate: "CPU_LIVE" as const,
  }),
  Object.freeze({
    planeId: "OBSERVABILITY_COMMERCIAL_PLANE",
    milestones: Object.freeze(["M261", "M262"]),
    scope: "Production observability telemetry and commercial Compute/Silicon API + UI",
    substrate: "CPU_LIVE" as const,
  }),
]);

export class CommercialClassValidationError extends Error {
  readonly allowedClassIds: readonly WorkloadClass[];

  constructor(received: string) {
    super(
      `Invalid workload classId "${received}". Allowed classIds: ${ALLOWED_WORKLOAD_CLASS_IDS.join(", ")} (or underscore aliases).`,
    );
    this.name = "CommercialClassValidationError";
    this.allowedClassIds = ALLOWED_WORKLOAD_CLASS_IDS;
  }
}

export function normalizeCommercialWorkloadClassId(raw: string): WorkloadClass {
  const trimmed = raw.trim();
  const mapped = WORKLOAD_CLASS_ALIASES[trimmed];
  if (!mapped) {
    throw new CommercialClassValidationError(raw);
  }
  return mapped;
}

export interface CommercialWorkloadClassSummary {
  readonly classId: WorkloadClass;
  readonly title: string;
  readonly bottleneckDomain: BlackwellBottleneckDomain;
  readonly substrate: "CPU_LIVE";
  readonly initialJ: number;
  readonly finalJ: number;
  readonly modelDeltaJPct: number;
  readonly deterministicCostReductionRatio: number;
  readonly deterministicCostReductionLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA";
  readonly m254BaselineUnits: number;
  readonly m254StructuredUnits: number;
  readonly m254UnitReductionRatio: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
  readonly stateSignatureSha256: string;
  readonly fingerprintSha256: string;
  readonly m253ArtifactDigestSha256: string;
  readonly m254BenchmarkDigestSha256: string;
  readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface CommercialLiveCpuSummaryMs {
  readonly substrate: "CPU_LIVE";
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly m253TotalMs: number;
  readonly m254TotalMs: number;
  readonly totalMs: number;
}

export interface CommercialVirtualSiliconEvidence {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface CommercialExecutionPosture {
  readonly coreMetric: "Verified useful outcomes / Total compute cost";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly substrate: "CPU_LIVE";
  readonly gpuAvailability: "NOT_AVAILABLE";
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
}

export interface CommercialExecutionSnapshot {
  readonly schemaVersion: typeof M262_SCHEMA_VERSION;
  readonly contract: typeof M262_CONTRACT;
  readonly milestone: typeof M262_MILESTONE;
  readonly plane: typeof M262_PLANE;
  readonly substrate: "CPU_LIVE";
  readonly verticalOwnership: typeof M262_VERTICAL_OWNERSHIP;
  readonly coreMetric: typeof M262_CORE_METRIC;
  readonly customerPipeline: readonly string[];
  readonly stackPlanes: readonly CommercialStackPlaneEntry[];
  readonly filterClassId: WorkloadClass | null;
  readonly classCount: number;
  readonly classes: readonly CommercialWorkloadClassSummary[];
  readonly allExactnessVerified: boolean;
  readonly allMonotoneGatePassed: boolean;
  readonly virtualSiliconEvidence: CommercialVirtualSiliconEvidence;
  readonly commercialPosture: CommercialExecutionPosture;
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: typeof M262_HONESTY_FOOTER;
  readonly commercialManifestSha256: string;
  readonly liveCpuSummaryMs: CommercialLiveCpuSummaryMs;
}

export interface CommercialSnapshotOptions {
  readonly classId?: string;
}

function round4(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function buildCommercialExecutionSnapshot(
  options: CommercialSnapshotOptions = {},
): CommercialExecutionSnapshot {
  const filterClassId: WorkloadClass | null =
    options.classId !== undefined ? normalizeCommercialWorkloadClassId(options.classId) : null;

  const targetClasses: readonly WorkloadClass[] =
    filterClassId !== null ? [filterClassId] : ALLOWED_WORKLOAD_CLASS_IDS;

  const m254ResultsByClass = new Map<WorkloadClass, BenchmarkClassResult>();
  if (filterClassId === null) {
    const suite = runBlackwellReferenceSuite();
    for (const entry of suite.classes) {
      m254ResultsByClass.set(entry.classId, entry);
    }
  } else {
    m254ResultsByClass.set(filterClassId, runSingleBenchmarkClass(filterClassId));
  }

  const summaries: CommercialWorkloadClassSummary[] = [];
  let m253TotalMs = 0;
  let m254TotalMs = 0;

  for (const classId of targetClasses) {
    const seed = CANONICAL_WORKLOAD_SEEDS[classId];
    const m253Artifact = runRecursiveCostReduction(seed, {
      iterations: DEFAULT_RECURSIVE_ITERATIONS,
    });
    const m254Result = m254ResultsByClass.get(classId);
    if (!m254Result) {
      throw new Error(`Missing M254 reference result for workload class "${classId}".`);
    }

    m253TotalMs += m253Artifact.liveCpuRunSummary.totalLiveMs;
    m254TotalMs +=
      m254Result.liveCpuTimingMs.baselineMs +
      m254Result.liveCpuTimingMs.structuredMs +
      m254Result.liveCpuTimingMs.verificationMs;

    summaries.push(
      Object.freeze({
        classId,
        title: m254Result.title,
        bottleneckDomain: BLACKWELL_BOTTLENECK_DOMAINS[classId],
        substrate: "CPU_LIVE" as const,
        initialJ: m253Artifact.baselineJ,
        finalJ: m253Artifact.finalJ,
        modelDeltaJPct: round4(m253Artifact.deterministicCostReductionRatio * 100),
        deterministicCostReductionRatio: m253Artifact.deterministicCostReductionRatio,
        deterministicCostReductionLabel: m253Artifact.deterministicCostReductionLabel,
        m254BaselineUnits: m254Result.deterministicBenchmarkUnits.baselineUnits,
        m254StructuredUnits: m254Result.deterministicBenchmarkUnits.structuredUnits,
        m254UnitReductionRatio:
          m254Result.deterministicBenchmarkUnits.deterministicUnitReductionRatio,
        exactnessVerified:
          m253Artifact.exactnessVerified && m254Result.exactness.exactnessVerified,
        monotoneGatePassed: m253Artifact.monotoneInvariantHeld,
        stateSignatureSha256: m253Artifact.stateSignatureSha256,
        fingerprintSha256: m254Result.fingerprint11D.fingerprintSha256,
        m253ArtifactDigestSha256: m253Artifact.artifactDigestSha256,
        m254BenchmarkDigestSha256: m254Result.benchmarkDigestSha256,
        referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
        hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      }),
    );
  }

  const allExactnessVerified = summaries.every((s) => s.exactnessVerified);
  const allMonotoneGatePassed = summaries.every((s) => s.monotoneGatePassed);

  const virtualSiliconEvidence: CommercialVirtualSiliconEvidence = Object.freeze({
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
  });

  const commercialPosture: CommercialExecutionPosture = Object.freeze({
    coreMetric: M262_CORE_METRIC,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    substrate: "CPU_LIVE" as const,
    gpuAvailability: "NOT_AVAILABLE" as const,
    fourDScpStatus: "STUB_ONLY" as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    acquisitionGate: "LOCKED (0 of 5)" as const,
    physicalBoardStatus: "needs real board" as const,
  });

  const canonicalAnchors = Object.freeze({
    archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  });

  const deterministicBody = {
    schemaVersion: M262_SCHEMA_VERSION,
    contract: M262_CONTRACT,
    milestone: M262_MILESTONE,
    plane: M262_PLANE,
    substrate: "CPU_LIVE" as const,
    verticalOwnership: M262_VERTICAL_OWNERSHIP,
    coreMetric: M262_CORE_METRIC,
    customerPipeline: CUSTOMER_PIPELINE_STAGES,
    stackPlanes: M253_TO_M262_STACK_PLANES,
    filterClassId,
    classCount: summaries.length,
    classes: Object.freeze(summaries),
    allExactnessVerified,
    allMonotoneGatePassed,
    virtualSiliconEvidence,
    commercialPosture,
    canonicalAnchors,
    honestyFooter: M262_HONESTY_FOOTER,
  };

  const commercialManifestSha256 = hashOf(deterministicBody);
  const totalMs = Math.max(round6(m253TotalMs + m254TotalMs), 0.000001);

  return Object.freeze({
    ...deterministicBody,
    commercialManifestSha256,
    liveCpuSummaryMs: Object.freeze({
      substrate: "CPU_LIVE" as const,
      clock: "performance.now" as const,
      includedInDigest: false as const,
      m253TotalMs: round6(m253TotalMs),
      m254TotalMs: round6(m254TotalMs),
      totalMs,
    }),
  });
}
