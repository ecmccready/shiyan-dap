/**
 * M267 — Independent Verification Evidence Pack for Virtual Competitive Benchmarking.
 *
 * Aggregates live CPU_LIVE execution evidence from M253–M258 on origin/main,
 * formalizes VC = Verified Useful Outcomes / Total Cost of Compute and Relative VC
 * against the M254 modeled Blackwell-reference envelope (reference, not imitation),
 * and provides a pure, fail-closed independent verifier (verifyIndependentEvidencePack).
 *
 * All cost units are deterministic CPU harness cost-model units
 * (UNMEASURED_UNTIL_CUSTOMER_RUN) — not achieved customer savings or GPU measurements.
 * CPU_LIVE is the sole live substrate. Virtual Silicon is SIMULATION_ONLY added evidence.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  runBlackwellReferenceSuite,
} from "../production-execution/blackwell-reference-suite";
import { buildVerifiedCostLedger } from "../production-execution/verified-cost-ledger";
import { buildCanonicalArtifactRegistry } from "../production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../production-execution/cross-workbench-reuse";

export const M267_CONTRACT = "aethel.virtual-competitiveness.independent-evidence-pack/1" as const;
export const M267_MILESTONE = "M267" as const;
export const M267_SCHEMA_VERSION = "m267-independent-evidence-pack-v1" as const;
export const M267_VERTICAL_OWNERSHIP = "Compute/Silicon" as const;
export const M267_CORE_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const M267_VC_FORMULA = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M267_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const ALLOWED_EVIDENCE_CLASS_IDS: readonly WorkloadClass[] = WORKLOAD_CLASSES;

export const EVIDENCE_CLASS_ALIASES: Readonly<Record<string, WorkloadClass>> = Object.freeze({
  "matrix-mult": "matrix-mult",
  matrix_mult: "matrix-mult",
  "memory-hierarchy": "memory-hierarchy",
  memory_hierarchy: "memory-hierarchy",
  "interconnect-network": "interconnect-network",
  interconnect_network: "interconnect-network",
  "llm-inference-runtime": "llm-inference-runtime",
  llm_inference_runtime: "llm-inference-runtime",
});

export class EvidencePackClassValidationError extends Error {
  readonly rawClassId: string;
  readonly allowedClassIds: readonly WorkloadClass[];

  constructor(rawClassId: string) {
    super(
      `Unknown workload classId "${rawClassId}". Allowed classIds: ${ALLOWED_EVIDENCE_CLASS_IDS.join(", ")}`,
    );
    this.name = "EvidencePackClassValidationError";
    this.rawClassId = rawClassId;
    this.allowedClassIds = ALLOWED_EVIDENCE_CLASS_IDS;
  }
}

export function normalizeEvidenceClassId(raw: string): WorkloadClass {
  const trimmed = raw.trim().toLowerCase();
  const normalized = EVIDENCE_CLASS_ALIASES[trimmed];
  if (!normalized) {
    throw new EvidencePackClassValidationError(raw);
  }
  return normalized;
}

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export interface CompetitiveArchitecturePlane {
  readonly planeId:
    | "VIRTUAL_SILICON_REPRESENTATION_PLANE"
    | "RECURSIVE_OPTIMIZATION_PLANE"
    | "PHYSICAL_EXECUTION_PLANE";
  readonly title: string;
  readonly mode: "SIMULATION_ONLY" | "DETERMINISTIC_CPU_GATE" | "CPU_LIVE";
  readonly role: string;
  readonly canOverrideCpuGate: boolean;
}

export const THREE_PLANE_ARCHITECTURE: readonly CompetitiveArchitecturePlane[] = Object.freeze([
  {
    planeId: "VIRTUAL_SILICON_REPRESENTATION_PLANE",
    title: "Virtual Silicon Representation Plane",
    mode: "SIMULATION_ONLY",
    role: "11D analytical workload modeling and candidate ranking; added evidence only.",
    canOverrideCpuGate: false,
  },
  {
    planeId: "RECURSIVE_OPTIMIZATION_PLANE",
    title: "Recursive Optimization Plane",
    mode: "DETERMINISTIC_CPU_GATE",
    role: "Monotone J_{t+1} <= J_t and VC_{t+1} >= VC_t acceptance gating with fail-closed rollback.",
    canOverrideCpuGate: false,
  },
  {
    planeId: "PHYSICAL_EXECUTION_PLANE",
    title: "Physical Execution Plane",
    mode: "CPU_LIVE",
    role: "Sole live customer execution substrate with exactness verification and SHA-256 sealing.",
    canOverrideCpuGate: true,
  },
]);

export interface VirtualCompetitivenessMilestoneEntry {
  readonly milestone: "M263" | "M264" | "M265" | "M266" | "M267";
  readonly title: string;
  readonly plane: CompetitiveArchitecturePlane["planeId"];
  readonly scope: string;
}

export const M263_TO_M267_MILESTONE_INDEX: readonly VirtualCompetitivenessMilestoneEntry[] =
  Object.freeze([
    {
      milestone: "M263",
      title: "Reproducible Baselines & Virtual Competitiveness Metric",
      plane: "PHYSICAL_EXECUTION_PLANE",
      scope: "Formalizes VC and Relative VC across all 4 workload classes with fail-closed VC = 0 on unverified outcomes.",
    },
    {
      milestone: "M264",
      title: "Virtual Silicon Prediction Accuracy & Calibration Harness",
      plane: "VIRTUAL_SILICON_REPRESENTATION_PLANE",
      scope: "Compares SIMULATION_ONLY analytical rankings against live CPU_LIVE measured outcomes with drift flags.",
    },
    {
      milestone: "M265",
      title: "Heterogeneous Allocation & Composition Optimizer",
      plane: "RECURSIVE_OPTIMIZATION_PLANE",
      scope: "Budget-constrained CPU composition with monotone VC / J gating and fail-closed rollback.",
    },
    {
      milestone: "M266",
      title: "Cross-Workbench Network-Effect Transfer Benchmark",
      plane: "PHYSICAL_EXECUTION_PLANE",
      scope: "Measures cold-start vs warm-transfer VC via M257 registry and M258 cross-Workbench reuse.",
    },
    {
      milestone: "M267",
      title: "Independent Verification Evidence Pack, Read-Only API & Workbench Proof Surface",
      plane: "PHYSICAL_EXECUTION_PLANE",
      scope: "Seals M253–M258 upstream digests with a pure independent verifier, GET API, and /workbench proof panel.",
    },
  ]);

export interface ClassCompetitiveEvidenceBody {
  readonly classId: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly m253ArtifactDigestSha256: string;
  readonly m254BenchmarkDigestSha256: string;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly baselineVC: number;
  readonly optimizedVC: number;
  readonly vcGainRatio: number;
  readonly referenceEnvelopeCostUnits: number;
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly relativeVC: number;
  readonly exactnessVerified: boolean;
  readonly monotoneGatePassed: boolean;
}

export interface ClassCompetitiveEvidenceRecord extends ClassCompetitiveEvidenceBody {
  readonly recordSha256: string;
}

export interface UpstreamManifestAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m254SuiteManifestSha256: string;
  readonly m256LedgerManifestSha256: string;
  readonly m257RegistryManifestSha256: string;
  readonly m258ReuseManifestSha256: string;
  readonly canonicalArchiveRootDigest: typeof CANONICAL_ARCHIVE_ROOT_DIGEST;
  readonly canonicalPortableModelRefDigest: typeof CANONICAL_PORTABLE_MODEL_REF_DIGEST;
}

export interface EvidencePackLiveCpuSummaryMs {
  readonly substrate: "CPU_LIVE";
  readonly includedInDigest: false;
  readonly totalMs: number;
  readonly cpuEvaluations: number;
  readonly note: string;
}

export interface EvidencePackHonestyPosture {
  readonly executionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly claimedAchievedSavings: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly costUnitQualification: "DETERMINISTIC_CPU_HARNESS_MODEL_UNITS_NOT_CUSTOMER_SAVINGS";
}

export interface IndependentEvidencePackBody {
  readonly schemaVersion: typeof M267_SCHEMA_VERSION;
  readonly contract: typeof M267_CONTRACT;
  readonly milestone: typeof M267_MILESTONE;
  readonly verticalOwnership: typeof M267_VERTICAL_OWNERSHIP;
  readonly coreMetric: typeof M267_CORE_METRIC;
  readonly vcFormula: typeof M267_VC_FORMULA;
  readonly filterClassId: WorkloadClass | null;
  readonly classCount: number;
  readonly classes: readonly ClassCompetitiveEvidenceRecord[];
  readonly summary: {
    readonly meanVcGainRatio: number;
    readonly meanRelativeVC: number;
    readonly allExactnessVerified: boolean;
    readonly allMonotoneGatePassed: boolean;
    readonly verifiedClassCount: number;
  };
  readonly upstreamAnchors: UpstreamManifestAnchors;
  readonly architecturePlanes: readonly CompetitiveArchitecturePlane[];
  readonly milestoneIndex: readonly VirtualCompetitivenessMilestoneEntry[];
  readonly honestyPosture: EvidencePackHonestyPosture;
  readonly honestyFooter: typeof M267_HONESTY_FOOTER;
}

export interface IndependentEvidencePack extends IndependentEvidencePackBody {
  readonly evidencePackSha256: string;
  readonly liveCpuSummaryMs: EvidencePackLiveCpuSummaryMs;
}

export interface BuildEvidencePackOptions {
  readonly classId?: string;
}

export function computeClassRecordSha256(body: ClassCompetitiveEvidenceBody): string {
  return hashOf(body);
}

export function computeEvidencePackSha256(body: IndependentEvidencePackBody): string {
  return hashOf(body);
}

function buildClassRecordBody(input: {
  classId: WorkloadClass;
  stateSignatureSha256: string;
  m253ArtifactDigestSha256: string;
  m254BenchmarkDigestSha256: string;
  baselineJ: number;
  optimizedJ: number;
  referenceEnvelopeCostUnits: number;
  exactnessVerified: boolean;
  monotoneGatePassed: boolean;
}): ClassCompetitiveEvidenceBody {
  const baselineJ = round6(input.baselineJ);
  const optimizedJ = round6(input.optimizedJ);
  const referenceEnvelopeCostUnits = round6(input.referenceEnvelopeCostUnits);

  const baselineVC =
    input.exactnessVerified && baselineJ > 0 ? round6(1 / baselineJ) : 0;
  const optimizedVC =
    input.exactnessVerified && optimizedJ > 0 ? round6(1 / optimizedJ) : 0;
  const vcGainRatio =
    input.exactnessVerified && baselineVC > 0 ? round6(optimizedVC / baselineVC) : 0;
  const referenceVC =
    referenceEnvelopeCostUnits > 0 ? round6(1 / referenceEnvelopeCostUnits) : 0;
  const relativeVC =
    input.exactnessVerified && referenceVC > 0 ? round6(optimizedVC / referenceVC) : 0;

  return {
    classId: input.classId,
    stateSignatureSha256: input.stateSignatureSha256,
    m253ArtifactDigestSha256: input.m253ArtifactDigestSha256,
    m254BenchmarkDigestSha256: input.m254BenchmarkDigestSha256,
    baselineJ,
    optimizedJ,
    baselineVC,
    optimizedVC,
    vcGainRatio,
    referenceEnvelopeCostUnits,
    referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU",
    relativeVC,
    exactnessVerified: input.exactnessVerified,
    monotoneGatePassed: input.monotoneGatePassed,
  };
}

export function buildIndependentEvidencePack(
  options: BuildEvidencePackOptions = {},
): IndependentEvidencePack {
  const filterClassId: WorkloadClass | null =
    options.classId !== undefined ? normalizeEvidenceClassId(options.classId) : null;

  const t0 = performance.now();
  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const ledger = buildVerifiedCostLedger();
  const registryBuild = buildCanonicalArtifactRegistry();
  const reuseEval = runCrossWorkbenchReuseEvaluation();
  const elapsedMs = performance.now() - t0;

  const targetClasses: readonly WorkloadClass[] = filterClassId
    ? [filterClassId]
    : WORKLOAD_CLASSES;

  const classes: ClassCompetitiveEvidenceRecord[] = targetClasses.map((cls) => {
    const artifact = harness.artifacts.find((a) => a.workloadClass === cls);
    const bench = suite.classes.find((c) => c.classId === cls);
    if (!artifact || !bench) {
      throw new Error(`Missing upstream M253/M254 result for workload class "${cls}".`);
    }
    const exactnessVerified =
      artifact.exactnessVerified && bench.exactness.exactnessVerified;
    const body = buildClassRecordBody({
      classId: cls,
      stateSignatureSha256: artifact.stateSignatureSha256,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
      m254BenchmarkDigestSha256: bench.benchmarkDigestSha256,
      baselineJ: artifact.baselineJ,
      optimizedJ: artifact.finalJ,
      referenceEnvelopeCostUnits: bench.deterministicBenchmarkUnits.structuredUnits,
      exactnessVerified,
      monotoneGatePassed: artifact.monotoneInvariantHeld,
    });
    return {
      ...body,
      recordSha256: computeClassRecordSha256(body),
    };
  });

  const meanVcGainRatio =
    classes.length > 0
      ? round6(classes.reduce((acc, r) => acc + r.vcGainRatio, 0) / classes.length)
      : 0;
  const meanRelativeVC =
    classes.length > 0
      ? round6(classes.reduce((acc, r) => acc + r.relativeVC, 0) / classes.length)
      : 0;

  const upstreamAnchors: UpstreamManifestAnchors = {
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    m256LedgerManifestSha256: ledger.ledgerManifestSha256,
    m257RegistryManifestSha256: registryBuild.manifest.registryManifestSha256,
    m258ReuseManifestSha256: reuseEval.manifest.reuseManifestSha256,
    canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  };

  const honestyPosture: EvidencePackHonestyPosture = {
    executionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU",
    fourDScpStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    claimedAchievedSavings: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    costUnitQualification: "DETERMINISTIC_CPU_HARNESS_MODEL_UNITS_NOT_CUSTOMER_SAVINGS",
  };

  const packBody: IndependentEvidencePackBody = {
    schemaVersion: M267_SCHEMA_VERSION,
    contract: M267_CONTRACT,
    milestone: M267_MILESTONE,
    verticalOwnership: M267_VERTICAL_OWNERSHIP,
    coreMetric: M267_CORE_METRIC,
    vcFormula: M267_VC_FORMULA,
    filterClassId,
    classCount: classes.length,
    classes,
    summary: {
      meanVcGainRatio,
      meanRelativeVC,
      allExactnessVerified: classes.every((r) => r.exactnessVerified),
      allMonotoneGatePassed: classes.every((r) => r.monotoneGatePassed),
      verifiedClassCount: classes.filter((r) => r.exactnessVerified).length,
    },
    upstreamAnchors,
    architecturePlanes: THREE_PLANE_ARCHITECTURE,
    milestoneIndex: M263_TO_M267_MILESTONE_INDEX,
    honestyPosture,
    honestyFooter: M267_HONESTY_FOOTER,
  };

  const harnessEvals = harness.artifacts.reduce(
    (sum, a) => sum + a.liveCpuRunSummary.evaluations,
    0,
  );
  const totalCpuEvaluations =
    harnessEvals + reuseEval.manifest.liveCpuSummaryMs.cpuEvaluations;

  return {
    ...packBody,
    evidencePackSha256: computeEvidencePackSha256(packBody),
    liveCpuSummaryMs: {
      substrate: "CPU_LIVE",
      includedInDigest: false,
      totalMs: round6(Math.max(elapsedMs, 0.001)),
      cpuEvaluations: totalCpuEvaluations,
      note: "Wall-clock CPU_LIVE telemetry is reported separately and excluded from evidencePackSha256.",
    },
  };
}

export interface IndependentVerificationResult {
  readonly verified: boolean;
  readonly failureReasons: readonly string[];
}

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

/**
 * Pure, fail-closed independent verifier for an IndependentEvidencePack.
 * Recomputes every per-class recordSha256, derived VC/Relative VC ratios,
 * summary aggregates, honesty posture invariants, canonical anchors, and the
 * top-level evidencePackSha256 without trusting caller assertions.
 */
export function verifyIndependentEvidencePack(
  pack: IndependentEvidencePack,
): IndependentVerificationResult {
  const failureReasons: string[] = [];

  if (pack.schemaVersion !== M267_SCHEMA_VERSION) {
    failureReasons.push(`Unexpected schemaVersion: ${String(pack.schemaVersion)}`);
  }
  if (pack.contract !== M267_CONTRACT) {
    failureReasons.push(`Unexpected contract: ${String(pack.contract)}`);
  }
  if (pack.milestone !== M267_MILESTONE) {
    failureReasons.push(`Unexpected milestone: ${String(pack.milestone)}`);
  }
  if (pack.coreMetric !== M267_CORE_METRIC) {
    failureReasons.push("coreMetric does not match canonical metric.");
  }
  if (pack.vcFormula !== M267_VC_FORMULA) {
    failureReasons.push("vcFormula does not match canonical VC formula.");
  }
  if (pack.honestyFooter !== M267_HONESTY_FOOTER) {
    failureReasons.push("honestyFooter does not match verbatim honesty footer.");
  }

  // Verify honesty posture invariants
  const hp = pack.honestyPosture;
  if (hp.executionSubstrate !== "CPU_LIVE") {
    failureReasons.push("honestyPosture.executionSubstrate must be CPU_LIVE.");
  }
  if (hp.gpuTpuStatus !== "NOT_AVAILABLE") {
    failureReasons.push("honestyPosture.gpuTpuStatus must be NOT_AVAILABLE.");
  }
  if (hp.virtualSiliconMode !== "SIMULATION_ONLY") {
    failureReasons.push("honestyPosture.virtualSiliconMode must be SIMULATION_ONLY.");
  }
  if (hp.evidenceOnly !== true) {
    failureReasons.push("honestyPosture.evidenceOnly must be true.");
  }
  if (hp.canOverrideCpuGate !== false) {
    failureReasons.push("honestyPosture.canOverrideCpuGate must be false.");
  }
  if (hp.referenceEnvelopeStatus !== "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU") {
    failureReasons.push(
      "honestyPosture.referenceEnvelopeStatus must be MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU.",
    );
  }
  if (hp.claimedAchievedSavings !== false) {
    failureReasons.push("honestyPosture.claimedAchievedSavings must be false.");
  }
  if (hp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    failureReasons.push(
      "honestyPosture.customerSavingsStatus must be UNMEASURED_UNTIL_CUSTOMER_RUN.",
    );
  }
  if (hp.acquisitionGate !== "LOCKED (0 of 5)") {
    failureReasons.push("honestyPosture.acquisitionGate must be LOCKED (0 of 5).");
  }

  // Verify upstream anchors format and canonical digests
  const ua = pack.upstreamAnchors;
  const anchorChecks: readonly [string, string][] = [
    ["m253HarnessManifestSha256", ua.m253HarnessManifestSha256],
    ["m254SuiteManifestSha256", ua.m254SuiteManifestSha256],
    ["m256LedgerManifestSha256", ua.m256LedgerManifestSha256],
    ["m257RegistryManifestSha256", ua.m257RegistryManifestSha256],
    ["m258ReuseManifestSha256", ua.m258ReuseManifestSha256],
  ];
  for (const [name, value] of anchorChecks) {
    if (!SHA256_HEX_RE.test(value)) {
      failureReasons.push(`upstreamAnchors.${name} is not a valid 64-hex SHA-256 digest.`);
    }
  }
  if (ua.canonicalArchiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST) {
    failureReasons.push("canonicalArchiveRootDigest mismatch.");
  }
  if (ua.canonicalPortableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST) {
    failureReasons.push("canonicalPortableModelRefDigest mismatch.");
  }

  // Verify class count and per-class record hashes & derived VC values
  if (pack.classCount !== pack.classes.length || pack.classes.length === 0) {
    failureReasons.push("classCount does not match non-empty classes array length.");
  }

  for (const rec of pack.classes) {
    const recomputedBody = buildClassRecordBody({
      classId: rec.classId,
      stateSignatureSha256: rec.stateSignatureSha256,
      m253ArtifactDigestSha256: rec.m253ArtifactDigestSha256,
      m254BenchmarkDigestSha256: rec.m254BenchmarkDigestSha256,
      baselineJ: rec.baselineJ,
      optimizedJ: rec.optimizedJ,
      referenceEnvelopeCostUnits: rec.referenceEnvelopeCostUnits,
      exactnessVerified: rec.exactnessVerified,
      monotoneGatePassed: rec.monotoneGatePassed,
    });
    if (
      rec.baselineVC !== recomputedBody.baselineVC ||
      rec.optimizedVC !== recomputedBody.optimizedVC ||
      rec.vcGainRatio !== recomputedBody.vcGainRatio ||
      rec.relativeVC !== recomputedBody.relativeVC
    ) {
      failureReasons.push(`Class "${rec.classId}" derived VC/Relative VC fields do not match J/reference inputs.`);
    }
    if (!rec.exactnessVerified && (rec.baselineVC !== 0 || rec.optimizedVC !== 0 || rec.relativeVC !== 0)) {
      failureReasons.push(`Class "${rec.classId}" unverified record must have fail-closed VC = 0.`);
    }
    const rawBody: ClassCompetitiveEvidenceBody = {
      classId: rec.classId,
      stateSignatureSha256: rec.stateSignatureSha256,
      m253ArtifactDigestSha256: rec.m253ArtifactDigestSha256,
      m254BenchmarkDigestSha256: rec.m254BenchmarkDigestSha256,
      baselineJ: rec.baselineJ,
      optimizedJ: rec.optimizedJ,
      baselineVC: rec.baselineVC,
      optimizedVC: rec.optimizedVC,
      vcGainRatio: rec.vcGainRatio,
      referenceEnvelopeCostUnits: rec.referenceEnvelopeCostUnits,
      referenceEnvelopeStatus: rec.referenceEnvelopeStatus,
      relativeVC: rec.relativeVC,
      exactnessVerified: rec.exactnessVerified,
      monotoneGatePassed: rec.monotoneGatePassed,
    };
    const expectedRecordSha = computeClassRecordSha256(rawBody);
    if (rec.recordSha256 !== expectedRecordSha) {
      failureReasons.push(
        `Class "${rec.classId}" recordSha256 mismatch (expected ${expectedRecordSha.slice(0, 12)}..., got ${String(rec.recordSha256).slice(0, 12)}...).`,
      );
    }
  }

  // Verify summary aggregates
  if (pack.classes.length > 0) {
    const expectedMeanGain = round6(
      pack.classes.reduce((acc, r) => acc + r.vcGainRatio, 0) / pack.classes.length,
    );
    const expectedMeanRel = round6(
      pack.classes.reduce((acc, r) => acc + r.relativeVC, 0) / pack.classes.length,
    );
    if (pack.summary.meanVcGainRatio !== expectedMeanGain) {
      failureReasons.push("summary.meanVcGainRatio mismatch.");
    }
    if (pack.summary.meanRelativeVC !== expectedMeanRel) {
      failureReasons.push("summary.meanRelativeVC mismatch.");
    }
    if (pack.summary.allExactnessVerified !== pack.classes.every((r) => r.exactnessVerified)) {
      failureReasons.push("summary.allExactnessVerified mismatch.");
    }
    if (pack.summary.allMonotoneGatePassed !== pack.classes.every((r) => r.monotoneGatePassed)) {
      failureReasons.push("summary.allMonotoneGatePassed mismatch.");
    }
    if (
      pack.summary.verifiedClassCount !==
      pack.classes.filter((r) => r.exactnessVerified).length
    ) {
      failureReasons.push("summary.verifiedClassCount mismatch.");
    }
  }

  // Recompute top-level evidencePackSha256
  const bodyForHash: IndependentEvidencePackBody = {
    schemaVersion: pack.schemaVersion,
    contract: pack.contract,
    milestone: pack.milestone,
    verticalOwnership: pack.verticalOwnership,
    coreMetric: pack.coreMetric,
    vcFormula: pack.vcFormula,
    filterClassId: pack.filterClassId,
    classCount: pack.classCount,
    classes: pack.classes,
    summary: pack.summary,
    upstreamAnchors: pack.upstreamAnchors,
    architecturePlanes: pack.architecturePlanes,
    milestoneIndex: pack.milestoneIndex,
    honestyPosture: pack.honestyPosture,
    honestyFooter: pack.honestyFooter,
  };
  const expectedPackSha = computeEvidencePackSha256(bodyForHash);
  if (pack.evidencePackSha256 !== expectedPackSha) {
    failureReasons.push(
      `evidencePackSha256 mismatch (expected ${expectedPackSha.slice(0, 12)}..., got ${String(pack.evidencePackSha256).slice(0, 12)}...).`,
    );
  }

  return {
    verified: failureReasons.length === 0,
    failureReasons,
  };
}
