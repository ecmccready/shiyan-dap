/**
 * M270 - Proprietary 11D Workload Fingerprinting & Structural Similarity Kernel
 * (aethel.self-advancement.workload-fingerprinting-kernel/1). PR 3 of 20 in the
 * M268-M287 sequential rollout for the Compute/Silicon first vertical.
 *
 * Maps every canonical Compute/Silicon workload class into a canonical normalized
 * 11-dimensional STRUCTURAL descriptor (each dimension in [0, 1]) derived
 * deterministically from verified origin/main workload profiles and CPU_LIVE
 * runs:
 *   - M253 canonical 11D workload-state seeds (normalized by the M253 rule),
 *   - M253 verified optimization artifacts (baseline 5-term deterministic cost
 *     breakdown, exactness and monotone-invariant flags, artifact seals),
 *   - M254 reference-suite 11D workload fingerprints (problem-shape derived),
 *   - M258 published-artifact digests and M266 transfer records (anchors).
 *
 * On top of the descriptor it provides:
 *   - a SHA-256 fingerprint digest per workload,
 *   - a weighted cosine and weighted L2 similarity kernel with a symmetric
 *     N x N pairwise similarity matrix (unit diagonal, [0, 1] scores),
 *   - a fail-closed warm-start candidate selector that only ever returns
 *     artifacts whose seals re-verify against origin/main, and that never
 *     fabricates a transfer lift (a warm-start match is a candidate only; any
 *     reuse must still be re-verified on CPU_LIVE by the M258 gate),
 *   - adversarial and out-of-distribution fault probes.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and can never override the CPU gate. The
 * structural descriptors are deterministic model features, not hardware
 * measurements; no GPU / TPU numbers and no achieved customer savings are
 * claimed or implied.
 *
 * Pure computation: no writes, no persistence, no network.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_WORKLOAD_SEEDS,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  normalizeWorkloadState11D,
  runProductionExecutionHarness,
  workloadStateSignatureSha256,
  type NormalizedWorkloadState11D,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  WORKLOAD_FINGERPRINT_DIMENSIONS,
  runBlackwellReferenceSuite,
  type WorkloadFingerprint11D,
} from "../production-execution/blackwell-reference-suite";
import {
  recomputeM253ArtifactSeal,
  runCrossWorkbenchReuseEvaluation,
} from "../production-execution/cross-workbench-reuse";
import {
  runCrossWorkbenchTransferBenchmark,
  verifyTransferManifestSeal,
  verifyTransferRecordSeal,
} from "../virtual-competitiveness/cross-workbench-transfer";

export const M270_CONTRACT = "aethel.self-advancement.workload-fingerprinting-kernel/1" as const;
export const M270_MILESTONE = "M270" as const;
export const M270_SCHEMA_VERSION = "m270-workload-fingerprinting-manifest-v1" as const;
export const M270_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M270_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M270_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const EXPECTED_M253_HARNESS_MANIFEST_SHA256 =
  "b65e266b3034608752441a5906f73a69d3c4d5f2489a1205af9b5d54c545ec15" as const;
export const EXPECTED_M258_REUSE_MANIFEST_SHA256 =
  "f67753e40af19faf22b0725a4fbc4a018817b61d94b120c7926423df6b19d42c" as const;
export const EXPECTED_M266_TRANSFER_MANIFEST_SHA256 =
  "d51c45efcbd3ecdf6f498f0c5b66aafa4b40d7187fcfa456b8f064cbeaabfe5f" as const;

// ---------------------------------------------------------------------------
// Canonical 11D structural descriptor schema
// ---------------------------------------------------------------------------

export const STRUCTURAL_DIMENSIONS = Object.freeze([
  "computeIntensity",
  "memoryBandwidthPressure",
  "cacheReuseLocality",
  "interconnectContention",
  "synchronizationOverhead",
  "controlFlowDivergence",
  "tensorRegularity",
  "workingSetFootprint",
  "pipelineDepthSensitivity",
  "numericalPrecisionConstraint",
  "tailLatencySensitivity",
] as const);

export type StructuralDimension = (typeof STRUCTURAL_DIMENSIONS)[number];

export type StructuralVector11D = { readonly [K in StructuralDimension]: number };

export interface StructuralDimensionSpec {
  readonly dimension: StructuralDimension;
  readonly meaning: string;
  readonly extraction: string;
  readonly weight: number;
}

/**
 * Documented physical / computational meaning and deterministic extraction rule
 * for each structural dimension. Inputs:
 *   S = M253 normalized canonical seed (11 dims in [0, 1])
 *   F = M254 reference fingerprint re-expressed on the M253 bounds and
 *       normalized by the M253 rule (11 dims in [0, 1])
 *   B = M253 verified artifact baseline 5-term deterministic cost breakdown
 *   share(x) = x / B.totalJ
 * Proprietary fixed similarity weights sum to 1.
 */
export const STRUCTURAL_DESCRIPTOR_SCHEMA: readonly StructuralDimensionSpec[] = Object.freeze([
  Object.freeze({
    dimension: "computeIntensity" as const,
    meaning: "Arithmetic intensity (FLOPs per byte moved); high means compute-bound, low means bandwidth-bound.",
    extraction: "mean(S.computeIntensityFlopsPerByte, F.computeIntensityFlopsPerByte)",
    weight: 0.12,
  }),
  Object.freeze({
    dimension: "memoryBandwidthPressure" as const,
    meaning: "Pressure on the memory / cache hierarchy bandwidth.",
    extraction: "mean(S.cacheHierarchyPressure, F.cacheHierarchyPressure, share(B.memory))",
    weight: 0.1,
  }),
  Object.freeze({
    dimension: "cacheReuseLocality" as const,
    meaning: "Degree of working-set reuse in cache (temporal / spatial locality).",
    extraction: "S.workingSetLocalityRatio",
    weight: 0.1,
  }),
  Object.freeze({
    dimension: "interconnectContention" as const,
    meaning: "Contention on inter-rank communication (volume and collective fan-out).",
    extraction: "mean(S.communicationVolumeBytes, S.collectiveTopologyFanout, F.communicationVolumeBytes, share(B.communication))",
    weight: 0.1,
  }),
  Object.freeze({
    dimension: "synchronizationOverhead" as const,
    meaning: "Coordination / synchronization cost across orchestration fan-out.",
    extraction: "mean(S.orchestrationFanout, F.orchestrationFanout, share(B.orchestration))",
    weight: 0.08,
  }),
  Object.freeze({
    dimension: "controlFlowDivergence" as const,
    meaning: "Structural proxy for irregular control / verification work relative to useful compute.",
    extraction: "mean(S.verificationOverheadRatio, F.verificationOverheadRatio)",
    weight: 0.08,
  }),
  Object.freeze({
    dimension: "tensorRegularity" as const,
    meaning: "Regularity of the tensor / matrix shape (dense, regularly tiled structure).",
    extraction: "mean(S.matrixDimScale, F.matrixDimScale)",
    weight: 0.08,
  }),
  Object.freeze({
    dimension: "workingSetFootprint" as const,
    meaning: "Size of the memory working set relative to the profile bound.",
    extraction: "mean(S.memoryFootprintBytes, F.memoryFootprintBytes)",
    weight: 0.08,
  }),
  Object.freeze({
    dimension: "pipelineDepthSensitivity" as const,
    meaning: "Sensitivity to sequential pipeline / sequence / batch depth.",
    extraction: "mean(S.sequenceBatchDepth, F.sequenceBatchDepth)",
    weight: 0.1,
  }),
  Object.freeze({
    dimension: "numericalPrecisionConstraint" as const,
    meaning: "Strictness of the bit-exact verification requirement on the produced output.",
    extraction: "0.5 + 0.5 * mean(S.verificationOverheadRatio, share(B.verification)) when exactnessVerified and monotoneInvariantHeld, else 0",
    weight: 0.08,
  }),
  Object.freeze({
    dimension: "tailLatencySensitivity" as const,
    meaning: "Sensitivity of end-to-end latency to the slowest sequential stage (depth and fan-out).",
    extraction: "mean(S.sequenceBatchDepth, S.orchestrationFanout, F.sequenceBatchDepth)",
    weight: 0.08,
  }),
]);

export const STRUCTURAL_WEIGHTS: StructuralVector11D = Object.freeze(
  Object.fromEntries(STRUCTURAL_DESCRIPTOR_SCHEMA.map((s) => [s.dimension, s.weight])) as StructuralVector11D,
);

export const DEFAULT_SIMILARITY_THRESHOLD = 0.75 as const;
export const DEFAULT_OOD_MAX_WEIGHTED_L2_DISTANCE = 0.35 as const;

const SIM_PLACES = 12;

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  const r = Math.round(x * f) / f;
  return r === 0 ? 0 : r;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function mean(values: readonly number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function normalizeM254Fingerprint(classId: WorkloadClass, values: WorkloadFingerprint11D): NormalizedWorkloadState11D {
  const state = {
    workloadClass: classId,
    computeIntensityFlopsPerByte: values.computeIntensityFlopsPerByte,
    matrixDimScale: values.matrixDimScale,
    memoryFootprintBytes: values.memoryFootprintBytes,
    workingSetLocalityRatio: values.workingSetLocalityRatio,
    cacheHierarchyPressure: values.cacheHierarchyPressure,
    communicationVolumeBytes: values.communicationVolumeBytes,
    collectiveTopologyFanout: values.collectiveTopologyFanout,
    sequenceBatchDepth: values.sequenceBatchDepth,
    verificationOverheadRatio: values.verificationOverheadRatio,
    orchestrationFanout: values.orchestrationFanout,
    targetCostBudgetUnits: values.targetCostBudgetUnits,
  };
  for (const d of WORKLOAD_FINGERPRINT_DIMENSIONS) {
    if (!Number.isFinite(values[d])) {
      throw new Error("M254 fingerprint dimension " + d + " is not finite for " + classId);
    }
  }
  return normalizeWorkloadState11D(state);
}

// ---------------------------------------------------------------------------
// Structural vector validation
// ---------------------------------------------------------------------------

export type VectorValidationFailure =
  | "NOT_AN_OBJECT"
  | "MISSING_DIMENSION"
  | "NON_FINITE_DIMENSION"
  | "OUT_OF_RANGE_DIMENSION"
  | "ZERO_VECTOR_DEGENERATE";

export type VectorValidation =
  | { readonly valid: true; readonly vector: StructuralVector11D }
  | { readonly valid: false; readonly failure: VectorValidationFailure; readonly detail: string };

/** Fail-closed validation of an arbitrary query as a canonical 11D structural vector. */
export function validateStructuralVector(input: unknown): VectorValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { valid: false, failure: "NOT_AN_OBJECT", detail: "query must be an object with the 11 structural dimensions" };
  }
  const rec = input as Record<string, unknown>;
  const out: Record<string, number> = {};
  let sumSq = 0;
  for (const dim of STRUCTURAL_DIMENSIONS) {
    if (!(dim in rec)) {
      return { valid: false, failure: "MISSING_DIMENSION", detail: dim + " is missing" };
    }
    const v = rec[dim];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      return { valid: false, failure: "NON_FINITE_DIMENSION", detail: dim + " must be a finite number" };
    }
    if (v < 0 || v > 1) {
      return { valid: false, failure: "OUT_OF_RANGE_DIMENSION", detail: dim + " must lie in [0, 1]" };
    }
    out[dim] = v;
    sumSq += v * v;
  }
  if (sumSq === 0) {
    return { valid: false, failure: "ZERO_VECTOR_DEGENERATE", detail: "the zero vector has undefined cosine similarity" };
  }
  return { valid: true, vector: Object.freeze(out) as StructuralVector11D };
}

// ---------------------------------------------------------------------------
// Similarity kernel
// ---------------------------------------------------------------------------

export interface SimilarityScore {
  readonly weightedCosine: number;
  readonly weightedL2Similarity: number;
  readonly weightedL2Distance: number;
  /** Combined similarity used for ranking: mean(weightedCosine, weightedL2Similarity). */
  readonly combined: number;
}

function vec(v: StructuralVector11D): number[] {
  return STRUCTURAL_DIMENSIONS.map((d) => v[d]);
}

function wts(): number[] {
  return STRUCTURAL_DIMENSIONS.map((d) => STRUCTURAL_WEIGHTS[d]);
}

/** Weighted similarity kernel over two validated structural vectors. Symmetric and bounded to [0, 1]. */
export function computeStructuralSimilarity(a: StructuralVector11D, b: StructuralVector11D): SimilarityScore {
  const av = vec(a);
  const bv = vec(b);
  const w = wts();
  let dot = 0;
  let na = 0;
  let nb = 0;
  let dist = 0;
  let wsum = 0;
  let identical = true;
  for (let i = 0; i < av.length; i++) {
    dot += w[i] * av[i] * bv[i];
    na += w[i] * av[i] * av[i];
    nb += w[i] * bv[i] * bv[i];
    dist += w[i] * (av[i] - bv[i]) * (av[i] - bv[i]);
    wsum += w[i];
    if (av[i] !== bv[i]) identical = false;
  }
  const maxDist = Math.sqrt(wsum);
  const l2 = Math.sqrt(dist);
  let cosine = na > 0 && nb > 0 ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  let l2sim = 1 - l2 / maxDist;
  if (identical) {
    cosine = 1;
    l2sim = 1;
  }
  cosine = clamp01(roundTo(cosine, SIM_PLACES));
  l2sim = clamp01(roundTo(l2sim, SIM_PLACES));
  return Object.freeze({
    weightedCosine: cosine,
    weightedL2Similarity: l2sim,
    weightedL2Distance: roundTo(l2, SIM_PLACES),
    combined: clamp01(roundTo((cosine + l2sim) / 2, SIM_PLACES)),
  });
}

// ---------------------------------------------------------------------------
// Upstream corpus
// ---------------------------------------------------------------------------

export interface WorkloadFingerprintSignature {
  readonly workloadClass: WorkloadClass;
  readonly structuralVector11D: StructuralVector11D;
  readonly vector: readonly number[];
  readonly m253StateSignatureSha256: string;
  readonly m254FingerprintSha256: string;
  readonly m253ArtifactDigestSha256: string;
  readonly m258PublicationSealSha256: string;
  readonly m266TransferRecordSha256: string;
  readonly fingerprintSha256: string;
}

export interface VerifiedWarmStartArtifact {
  readonly workloadClass: WorkloadClass;
  readonly artifactDigestSha256: string;
  readonly publicationSealSha256: string;
  readonly transferRecordSha256: string;
  readonly stateSignatureSha256: string;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly sealVerified: boolean;
  readonly structuralVector11D: StructuralVector11D;
  readonly fingerprintSha256: string;
}

interface Corpus {
  readonly signatures: readonly WorkloadFingerprintSignature[];
  readonly artifacts: readonly VerifiedWarmStartArtifact[];
  readonly upstream: UpstreamAnchors;
}

export interface UpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m253HarnessManifestMatchesExpected: boolean;
  readonly m253ArtifactSealsVerified: number;
  readonly m254SuiteManifestSha256: string;
  readonly m258ReuseManifestSha256: string;
  readonly m258ReuseManifestMatchesExpected: boolean;
  readonly m258PublishedDigestsMatchM253: boolean;
  readonly m266TransferManifestSha256: string;
  readonly m266TransferManifestMatchesExpected: boolean;
  readonly m266TransferManifestSealVerified: boolean;
  readonly m266TransferRecordSealsVerified: number;
  readonly m266RegistryDigestsMatchM253: boolean;
  readonly allUpstreamSealsVerified: boolean;
}

function buildCorpus(): Corpus {
  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const reuse = runCrossWorkbenchReuseEvaluation();
  const transfer = runCrossWorkbenchTransferBenchmark();

  const artifactsByClass = new Map<WorkloadClass, VerifiedOptimizationArtifact>();
  for (const a of harness.artifacts) artifactsByClass.set(a.workloadClass, a);

  let m253Seals = 0;
  for (const a of harness.artifacts) {
    if (recomputeM253ArtifactSeal(a) === a.artifactDigestSha256) m253Seals++;
  }
  const publishedMatches = WORKLOAD_CLASSES.every((cls) => {
    const p = reuse.manifest.published.find((x) => x.workloadClass === cls);
    const a = artifactsByClass.get(cls);
    return p !== undefined && a !== undefined && p.artifactDigestSha256 === a.artifactDigestSha256;
  });
  let recordSeals = 0;
  for (const r of transfer.classRecords) {
    if (verifyTransferRecordSeal(r)) recordSeals++;
  }
  const registryMatches = WORKLOAD_CLASSES.every((cls) => {
    const r = transfer.classRecords.find((x) => x.workloadClass === cls);
    const a = artifactsByClass.get(cls);
    return (
      r !== undefined &&
      a !== undefined &&
      r.registryArtifactDigestSha256 === a.artifactDigestSha256 &&
      r.registryArtifactMatchesM258Source
    );
  });

  const upstream: UpstreamAnchors = {
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m253HarnessManifestMatchesExpected: harness.harnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256,
    m253ArtifactSealsVerified: m253Seals,
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    m258ReuseManifestSha256: reuse.manifest.reuseManifestSha256,
    m258ReuseManifestMatchesExpected: reuse.manifest.reuseManifestSha256 === EXPECTED_M258_REUSE_MANIFEST_SHA256,
    m258PublishedDigestsMatchM253: publishedMatches,
    m266TransferManifestSha256: transfer.transferManifestSha256,
    m266TransferManifestMatchesExpected: transfer.transferManifestSha256 === EXPECTED_M266_TRANSFER_MANIFEST_SHA256,
    m266TransferManifestSealVerified: verifyTransferManifestSeal(transfer),
    m266TransferRecordSealsVerified: recordSeals,
    m266RegistryDigestsMatchM253: registryMatches,
    allUpstreamSealsVerified: false,
  };
  const allOk =
    upstream.m253HarnessManifestMatchesExpected &&
    m253Seals === WORKLOAD_CLASSES.length &&
    upstream.m258ReuseManifestMatchesExpected &&
    publishedMatches &&
    upstream.m266TransferManifestMatchesExpected &&
    upstream.m266TransferManifestSealVerified &&
    recordSeals === transfer.classRecords.length &&
    registryMatches;
  const upstreamFinal: UpstreamAnchors = { ...upstream, allUpstreamSealsVerified: allOk };

  const signatures: WorkloadFingerprintSignature[] = [];
  const artifacts: VerifiedWarmStartArtifact[] = [];
  for (const cls of WORKLOAD_CLASSES) {
    const seed = CANONICAL_WORKLOAD_SEEDS[cls];
    const artifact = artifactsByClass.get(cls);
    const suiteClass = suite.classes.find((c) => c.classId === cls);
    const published = reuse.manifest.published.find((p) => p.workloadClass === cls);
    const record = transfer.classRecords.find((r) => r.workloadClass === cls);
    if (!artifact || !suiteClass || !published || !record || record.transferRecordSha256 === undefined) {
      throw new Error("upstream corpus incomplete for " + cls);
    }
    const S = normalizeWorkloadState11D(seed);
    const F = normalizeM254Fingerprint(cls, suiteClass.fingerprint11D.values);
    const B = artifact.baselineBreakdown;
    const total = B.totalJ;
    if (!(total > 0)) throw new Error("baseline totalJ must be positive for " + cls);
    const verified = artifact.exactnessVerified && artifact.monotoneInvariantHeld;
    const raw: Record<StructuralDimension, number> = {
      computeIntensity: mean([S.computeIntensityFlopsPerByte, F.computeIntensityFlopsPerByte]),
      memoryBandwidthPressure: mean([S.cacheHierarchyPressure, F.cacheHierarchyPressure, B.memory / total]),
      cacheReuseLocality: S.workingSetLocalityRatio,
      interconnectContention: mean([
        S.communicationVolumeBytes,
        S.collectiveTopologyFanout,
        F.communicationVolumeBytes,
        B.communication / total,
      ]),
      synchronizationOverhead: mean([S.orchestrationFanout, F.orchestrationFanout, B.orchestration / total]),
      controlFlowDivergence: mean([S.verificationOverheadRatio, F.verificationOverheadRatio]),
      tensorRegularity: mean([S.matrixDimScale, F.matrixDimScale]),
      workingSetFootprint: mean([S.memoryFootprintBytes, F.memoryFootprintBytes]),
      pipelineDepthSensitivity: mean([S.sequenceBatchDepth, F.sequenceBatchDepth]),
      numericalPrecisionConstraint: verified
        ? 0.5 + 0.5 * mean([S.verificationOverheadRatio, B.verification / total])
        : 0,
      tailLatencySensitivity: mean([S.sequenceBatchDepth, S.orchestrationFanout, F.sequenceBatchDepth]),
    };
    const vecOut: Record<string, number> = {};
    for (const d of STRUCTURAL_DIMENSIONS) vecOut[d] = roundTo(clamp01(raw[d]), 9);
    const structural = Object.freeze(vecOut) as StructuralVector11D;
    const stateSig = workloadStateSignatureSha256(seed);
    const fingerprintSha256 = hashOf({
      schema: "m270-structural-fingerprint-11d-v1",
      workloadClass: cls,
      dimensions: STRUCTURAL_DIMENSIONS,
      vector: STRUCTURAL_DIMENSIONS.map((d) => structural[d]),
      m253StateSignatureSha256: stateSig,
      m254FingerprintSha256: suiteClass.fingerprint11D.fingerprintSha256,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
    });
    const sealVerified =
      recomputeM253ArtifactSeal(artifact) === artifact.artifactDigestSha256 &&
      published.artifactDigestSha256 === artifact.artifactDigestSha256 &&
      record.registryArtifactDigestSha256 === artifact.artifactDigestSha256 &&
      verifyTransferRecordSeal(record) &&
      verified;
    signatures.push(
      Object.freeze({
        workloadClass: cls,
        structuralVector11D: structural,
        vector: Object.freeze(STRUCTURAL_DIMENSIONS.map((d) => structural[d])),
        m253StateSignatureSha256: stateSig,
        m254FingerprintSha256: suiteClass.fingerprint11D.fingerprintSha256,
        m253ArtifactDigestSha256: artifact.artifactDigestSha256,
        m258PublicationSealSha256: published.publicationSealSha256,
        m266TransferRecordSha256: record.transferRecordSha256,
        fingerprintSha256,
      }),
    );
    artifacts.push(
      Object.freeze({
        workloadClass: cls,
        artifactDigestSha256: artifact.artifactDigestSha256,
        publicationSealSha256: published.publicationSealSha256,
        transferRecordSha256: record.transferRecordSha256,
        stateSignatureSha256: stateSig,
        exactnessVerified: artifact.exactnessVerified,
        monotoneInvariantHeld: artifact.monotoneInvariantHeld,
        sealVerified,
        structuralVector11D: structural,
        fingerprintSha256,
      }),
    );
  }
  return { signatures, artifacts, upstream: upstreamFinal };
}

/** A candidate artifact as presented to the selector; digests may be tampered by a caller. */
export interface WarmStartArtifactCandidate {
  readonly workloadClass: WorkloadClass;
  readonly artifactDigestSha256: string;
  readonly publicationSealSha256: string;
  readonly transferRecordSha256: string;
  readonly structuralVector11D: StructuralVector11D;
}

export function loadVerifiedWarmStartArtifacts(): readonly VerifiedWarmStartArtifact[] {
  return buildCorpus().artifacts;
}

// ---------------------------------------------------------------------------
// Warm-start candidate selector
// ---------------------------------------------------------------------------

export type WarmStartDecision = "WARM_START_MATCHED" | "COLD_START_FALLBACK" | "REJECTED_INVALID_VECTOR";

export type WarmStartReason =
  | "TOP_SIMILARITY_AT_OR_ABOVE_THRESHOLD"
  | "TOP_SIMILARITY_BELOW_THRESHOLD"
  | "OUT_OF_DISTRIBUTION"
  | "NO_VERIFIED_ARTIFACT_CANDIDATES"
  | "INVALID_QUERY_VECTOR"
  | "INVALID_THRESHOLD";

export interface RankedWarmStartCandidate {
  readonly rank: number;
  readonly workloadClass: WorkloadClass;
  readonly artifactDigestSha256: string;
  readonly similarity: SimilarityScore;
}

export interface RejectedArtifactCandidate {
  readonly workloadClass: string;
  readonly artifactDigestSha256: string;
  readonly reason: "ARTIFACT_DIGEST_UNVERIFIED" | "ARTIFACT_CLASS_UNKNOWN" | "ARTIFACT_STRUCTURE_MISMATCH";
}

export interface WarmStartSelection {
  readonly decision: WarmStartDecision;
  readonly reason: WarmStartReason;
  readonly vectorFailure: VectorValidationFailure | null;
  readonly similarityThreshold: number;
  readonly oodMaxWeightedL2Distance: number;
  readonly topWorkloadClass: WorkloadClass | null;
  readonly topSimilarity: number | null;
  readonly topWeightedL2Distance: number | null;
  readonly selectedArtifactDigestSha256: string | null;
  readonly selectedArtifactVerified: boolean;
  readonly rankedCandidates: readonly RankedWarmStartCandidate[];
  readonly rejectedCandidates: readonly RejectedArtifactCandidate[];
  /** Always null: the selector never claims or fabricates a transfer lift. */
  readonly claimedTransferLift: null;
  readonly requiresCpuLiveReverificationBeforeReuse: true;
  readonly substrate: "CPU_LIVE";
}

export interface WarmStartOptions {
  readonly similarityThreshold?: number;
  readonly oodMaxWeightedL2Distance?: number;
  /** Candidate artifacts to consider; defaults to the verified origin/main corpus. */
  readonly candidates?: readonly WarmStartArtifactCandidate[];
}

function isHex64(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function sameVector(a: StructuralVector11D, b: StructuralVector11D): boolean {
  return STRUCTURAL_DIMENSIONS.every((d) => a[d] === b[d]);
}

/**
 * Ranks verified origin/main artifacts for a query structural vector.
 * Fail-closed: invalid vectors are rejected, unverified / tampered artifacts are
 * dropped, and queries below the threshold or outside the distribution fall back
 * to cold start. Never fabricates transfer lift.
 */
export function selectWarmStartCandidate(query: unknown, options: WarmStartOptions = {}): WarmStartSelection {
  const threshold = options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD;
  const oodMax = options.oodMaxWeightedL2Distance ?? DEFAULT_OOD_MAX_WEIGHTED_L2_DISTANCE;
  const base = {
    similarityThreshold: threshold,
    oodMaxWeightedL2Distance: oodMax,
    topWorkloadClass: null,
    topSimilarity: null,
    topWeightedL2Distance: null,
    selectedArtifactDigestSha256: null,
    selectedArtifactVerified: false,
    rankedCandidates: Object.freeze([]) as readonly RankedWarmStartCandidate[],
    claimedTransferLift: null,
    requiresCpuLiveReverificationBeforeReuse: true as const,
    substrate: "CPU_LIVE" as const,
  };
  const validation = validateStructuralVector(query);
  if (!validation.valid) {
    return Object.freeze({
      ...base,
      decision: "REJECTED_INVALID_VECTOR" as const,
      reason: "INVALID_QUERY_VECTOR" as const,
      vectorFailure: validation.failure,
      rejectedCandidates: Object.freeze([]) as readonly RejectedArtifactCandidate[],
    });
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1 || !Number.isFinite(oodMax) || oodMax < 0) {
    return Object.freeze({
      ...base,
      decision: "COLD_START_FALLBACK" as const,
      reason: "INVALID_THRESHOLD" as const,
      vectorFailure: null,
      rejectedCandidates: Object.freeze([]) as readonly RejectedArtifactCandidate[],
    });
  }
  const verifiedCorpus = buildCorpus().artifacts.filter((a) => a.sealVerified);
  const presented: readonly WarmStartArtifactCandidate[] = options.candidates ?? verifiedCorpus;
  const rejected: RejectedArtifactCandidate[] = [];
  const accepted: VerifiedWarmStartArtifact[] = [];
  for (const c of presented) {
    const known = verifiedCorpus.find((v) => v.workloadClass === c.workloadClass);
    if (!known) {
      rejected.push({
        workloadClass: String(c.workloadClass),
        artifactDigestSha256: String(c.artifactDigestSha256),
        reason: "ARTIFACT_CLASS_UNKNOWN",
      });
      continue;
    }
    const digestsOk =
      isHex64(c.artifactDigestSha256) &&
      c.artifactDigestSha256 === known.artifactDigestSha256 &&
      c.publicationSealSha256 === known.publicationSealSha256 &&
      c.transferRecordSha256 === known.transferRecordSha256;
    if (!digestsOk) {
      rejected.push({
        workloadClass: String(c.workloadClass),
        artifactDigestSha256: String(c.artifactDigestSha256),
        reason: "ARTIFACT_DIGEST_UNVERIFIED",
      });
      continue;
    }
    const structureOk =
      validateStructuralVector(c.structuralVector11D).valid && sameVector(c.structuralVector11D, known.structuralVector11D);
    if (!structureOk) {
      rejected.push({
        workloadClass: String(c.workloadClass),
        artifactDigestSha256: String(c.artifactDigestSha256),
        reason: "ARTIFACT_STRUCTURE_MISMATCH",
      });
      continue;
    }
    if (!accepted.some((a) => a.workloadClass === known.workloadClass)) accepted.push(known);
  }
  const rejectedFrozen = Object.freeze(rejected.map((r) => Object.freeze(r)));
  if (accepted.length === 0) {
    return Object.freeze({
      ...base,
      decision: "COLD_START_FALLBACK" as const,
      reason: "NO_VERIFIED_ARTIFACT_CANDIDATES" as const,
      vectorFailure: null,
      rejectedCandidates: rejectedFrozen,
    });
  }
  const scored = accepted
    .map((a) => ({ a, s: computeStructuralSimilarity(validation.vector, a.structuralVector11D) }))
    .sort((x, y) =>
      y.s.combined !== x.s.combined
        ? y.s.combined - x.s.combined
        : x.a.artifactDigestSha256.localeCompare(y.a.artifactDigestSha256),
    );
  const ranked: readonly RankedWarmStartCandidate[] = Object.freeze(
    scored.map((x, i) =>
      Object.freeze({
        rank: i + 1,
        workloadClass: x.a.workloadClass,
        artifactDigestSha256: x.a.artifactDigestSha256,
        similarity: x.s,
      }),
    ),
  );
  const top = scored[0];
  const common = {
    ...base,
    vectorFailure: null,
    topWorkloadClass: top.a.workloadClass,
    topSimilarity: top.s.combined,
    topWeightedL2Distance: top.s.weightedL2Distance,
    rankedCandidates: ranked,
    rejectedCandidates: rejectedFrozen,
  };
  if (top.s.weightedL2Distance > oodMax) {
    return Object.freeze({ ...common, decision: "COLD_START_FALLBACK" as const, reason: "OUT_OF_DISTRIBUTION" as const });
  }
  if (top.s.combined < threshold) {
    return Object.freeze({
      ...common,
      decision: "COLD_START_FALLBACK" as const,
      reason: "TOP_SIMILARITY_BELOW_THRESHOLD" as const,
    });
  }
  return Object.freeze({
    ...common,
    decision: "WARM_START_MATCHED" as const,
    reason: "TOP_SIMILARITY_AT_OR_ABOVE_THRESHOLD" as const,
    selectedArtifactDigestSha256: top.a.artifactDigestSha256,
    selectedArtifactVerified: true,
  });
}

// ---------------------------------------------------------------------------
// Pairwise matrix, self-retrieval, probes
// ---------------------------------------------------------------------------

export interface PairwiseSimilarityMatrix {
  readonly classes: readonly WorkloadClass[];
  readonly combined: readonly (readonly number[])[];
  readonly weightedCosine: readonly (readonly number[])[];
  readonly weightedL2Similarity: readonly (readonly number[])[];
  readonly symmetric: boolean;
  readonly unitDiagonal: boolean;
  readonly boundedZeroToOne: boolean;
  readonly minOffDiagonalCombined: number;
  readonly maxOffDiagonalCombined: number;
}

export interface SelfRetrievalRecord {
  readonly workloadClass: WorkloadClass;
  readonly retrievedWorkloadClass: WorkloadClass | null;
  readonly selfSimilarity: number | null;
  readonly decision: WarmStartDecision;
  readonly retrievedSelf: boolean;
}

export interface FaultProbeRecord {
  readonly probeId: string;
  readonly faultKind:
    | "NAN_DIMENSION"
    | "OUT_OF_RANGE_DIMENSION"
    | "MISSING_DIMENSION"
    | "ZERO_VECTOR_DEGENERACY"
    | "OUT_OF_DISTRIBUTION_NOVEL_VECTOR"
    | "TAMPERED_ARTIFACT_DIGEST"
    | "UNVERIFIED_ARTIFACT_DIGEST";
  readonly decision: WarmStartDecision;
  readonly reason: WarmStartReason;
  readonly vectorFailure: VectorValidationFailure | null;
  readonly selectedArtifactDigestSha256: string | null;
  readonly claimedTransferLift: null;
  readonly failClosed: boolean;
}

export interface NearNeighborProbeRecord {
  readonly probeId: string;
  readonly sourceWorkloadClass: WorkloadClass;
  readonly perturbation: string;
  readonly decision: WarmStartDecision;
  readonly matchedWorkloadClass: WorkloadClass | null;
  readonly topSimilarity: number | null;
  readonly selectedArtifactDigestSha256: string | null;
  readonly selectedArtifactVerified: boolean;
  readonly matchedExpectedClass: boolean;
}

function perturb(v: StructuralVector11D, deltas: Partial<Record<StructuralDimension, number>>): StructuralVector11D {
  const out: Record<string, number> = {};
  for (const d of STRUCTURAL_DIMENSIONS) out[d] = roundTo(clamp01(v[d] + (deltas[d] ?? 0)), 9);
  return Object.freeze(out) as StructuralVector11D;
}

export interface WorkloadFingerprintingManifest {
  readonly schemaVersion: typeof M270_SCHEMA_VERSION;
  readonly contract: typeof M270_CONTRACT;
  readonly milestone: "M270";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly sequence: typeof M270_SEQUENCE;
  readonly descriptorSchema: readonly StructuralDimensionSpec[];
  readonly similarityKernel: {
    readonly weightedCosine: "sum(w*a*b) / sqrt(sum(w*a*a) * sum(w*b*b))";
    readonly weightedL2Similarity: "1 - sqrt(sum(w*(a-b)^2)) / sqrt(sum(w))";
    readonly combined: "mean(weightedCosine, weightedL2Similarity)";
    readonly weightsSum: number;
    readonly defaultSimilarityThreshold: number;
    readonly defaultOodMaxWeightedL2Distance: number;
  };
  readonly upstream: UpstreamAnchors;
  readonly signatures: readonly WorkloadFingerprintSignature[];
  readonly distinctFingerprintCount: number;
  readonly pairwiseSimilarity: PairwiseSimilarityMatrix;
  readonly selfRetrieval: readonly SelfRetrievalRecord[];
  readonly allSelfRetrieved: boolean;
  readonly nearNeighborProbes: readonly NearNeighborProbeRecord[];
  readonly allNearNeighborProbesMatched: boolean;
  readonly faultProbes: readonly FaultProbeRecord[];
  readonly allFaultProbesFailClosed: boolean;
  readonly honestyPosture: {
    readonly substrateStatus: "CPU_LIVE";
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly fabricatedHardwareNumbers: false;
    readonly physicalBoardStatus: "needs real board";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly honestyFooter: string;
  readonly fingerprintManifestSha256: string;
}

function buildPairwise(signatures: readonly WorkloadFingerprintSignature[]): PairwiseSimilarityMatrix {
  const n = signatures.length;
  const combined: number[][] = [];
  const cosine: number[][] = [];
  const l2sim: number[][] = [];
  for (let i = 0; i < n; i++) {
    combined.push([]);
    cosine.push([]);
    l2sim.push([]);
    for (let j = 0; j < n; j++) {
      // Symmetric by construction: evaluate the unordered pair in canonical index order.
      const [x, y] = i <= j ? [i, j] : [j, i];
      const s = computeStructuralSimilarity(signatures[x].structuralVector11D, signatures[y].structuralVector11D);
      combined[i].push(s.combined);
      cosine[i].push(s.weightedCosine);
      l2sim[i].push(s.weightedL2Similarity);
    }
  }
  let symmetric = true;
  let unitDiagonal = true;
  let bounded = true;
  let minOff = 1;
  let maxOff = 0;
  for (let i = 0; i < n; i++) {
    if (combined[i][i] !== 1 || cosine[i][i] !== 1 || l2sim[i][i] !== 1) unitDiagonal = false;
    for (let j = 0; j < n; j++) {
      if (combined[i][j] !== combined[j][i] || cosine[i][j] !== cosine[j][i] || l2sim[i][j] !== l2sim[j][i]) {
        symmetric = false;
      }
      for (const m of [combined, cosine, l2sim]) {
        if (!(m[i][j] >= 0 && m[i][j] <= 1)) bounded = false;
      }
      if (i !== j) {
        minOff = Math.min(minOff, combined[i][j]);
        maxOff = Math.max(maxOff, combined[i][j]);
      }
    }
  }
  return Object.freeze({
    classes: Object.freeze(signatures.map((s) => s.workloadClass)),
    combined: Object.freeze(combined.map((r) => Object.freeze(r))),
    weightedCosine: Object.freeze(cosine.map((r) => Object.freeze(r))),
    weightedL2Similarity: Object.freeze(l2sim.map((r) => Object.freeze(r))),
    symmetric,
    unitDiagonal,
    boundedZeroToOne: bounded,
    minOffDiagonalCombined: minOff,
    maxOffDiagonalCombined: maxOff,
  });
}

export function buildWorkloadFingerprintingManifest(): WorkloadFingerprintingManifest {
  const corpus = buildCorpus();
  const sigs = corpus.signatures;
  const byClass = (cls: WorkloadClass): StructuralVector11D => {
    const s = sigs.find((x) => x.workloadClass === cls);
    if (!s) throw new Error("missing signature " + cls);
    return s.structuralVector11D;
  };

  const pairwise = buildPairwise(sigs);

  const selfRetrieval: SelfRetrievalRecord[] = sigs.map((s) => {
    const sel = selectWarmStartCandidate(s.structuralVector11D);
    return Object.freeze({
      workloadClass: s.workloadClass,
      retrievedWorkloadClass: sel.topWorkloadClass,
      selfSimilarity: sel.topSimilarity,
      decision: sel.decision,
      retrievedSelf:
        sel.decision === "WARM_START_MATCHED" &&
        sel.topWorkloadClass === s.workloadClass &&
        sel.topSimilarity === 1 &&
        sel.selectedArtifactDigestSha256 === s.m253ArtifactDigestSha256,
    });
  });

  const nearSpecs: readonly { cls: WorkloadClass; deltas: Partial<Record<StructuralDimension, number>>; label: string }[] = [
    { cls: "matrix-mult", deltas: { computeIntensity: 0.02, tensorRegularity: -0.015 }, label: "computeIntensity +0.02, tensorRegularity -0.015" },
    { cls: "memory-hierarchy", deltas: { memoryBandwidthPressure: -0.02, cacheReuseLocality: 0.02 }, label: "memoryBandwidthPressure -0.02, cacheReuseLocality +0.02" },
    { cls: "interconnect-network", deltas: { interconnectContention: 0.02, synchronizationOverhead: 0.01 }, label: "interconnectContention +0.02, synchronizationOverhead +0.01" },
    { cls: "llm-inference-runtime", deltas: { pipelineDepthSensitivity: -0.02, tailLatencySensitivity: 0.015 }, label: "pipelineDepthSensitivity -0.02, tailLatencySensitivity +0.015" },
  ];
  const nearNeighborProbes: NearNeighborProbeRecord[] = nearSpecs.map((spec, i) => {
    const sel = selectWarmStartCandidate(perturb(byClass(spec.cls), spec.deltas));
    return Object.freeze({
      probeId: "NN" + String(i + 1) + "-" + spec.cls,
      sourceWorkloadClass: spec.cls,
      perturbation: spec.label,
      decision: sel.decision,
      matchedWorkloadClass: sel.decision === "WARM_START_MATCHED" ? sel.topWorkloadClass : null,
      topSimilarity: sel.topSimilarity,
      selectedArtifactDigestSha256: sel.selectedArtifactDigestSha256,
      selectedArtifactVerified: sel.selectedArtifactVerified,
      matchedExpectedClass: sel.decision === "WARM_START_MATCHED" && sel.topWorkloadClass === spec.cls && sel.selectedArtifactVerified,
    });
  });

  const mm = byClass("matrix-mult");
  const corpusCandidates: WarmStartArtifactCandidate[] = corpus.artifacts.map((a) => ({
    workloadClass: a.workloadClass,
    artifactDigestSha256: a.artifactDigestSha256,
    publicationSealSha256: a.publicationSealSha256,
    transferRecordSha256: a.transferRecordSha256,
    structuralVector11D: a.structuralVector11D,
  }));
  const flip = (h: string): string => (h[0] === "0" ? "1" : "0") + h.slice(1);
  // Only the otherwise-matching matrix-mult artifact is presented, with a tampered digest.
  const tampered = corpusCandidates
    .filter((c) => c.workloadClass === "matrix-mult")
    .map((c) => ({ ...c, artifactDigestSha256: flip(c.artifactDigestSha256) }));
  const unverified = corpusCandidates.map((c) => ({ ...c, transferRecordSha256: flip(c.transferRecordSha256) }));
  const missingDim: Record<string, number> = { ...mm };
  delete missingDim.tensorRegularity;
  const zeroVec = Object.fromEntries(STRUCTURAL_DIMENSIONS.map((d) => [d, 0]));
  // Novel out-of-distribution vector: complement of the canonical corpus centroid-like profile.
  const ood: Record<string, number> = {};
  for (const d of STRUCTURAL_DIMENSIONS) {
    const m = mean(sigs.map((s) => s.structuralVector11D[d]));
    ood[d] = roundTo(m < 0.5 ? 1 : 0, 9);
  }

  const faultInputs: readonly {
    id: string;
    kind: FaultProbeRecord["faultKind"];
    query: unknown;
    candidates?: readonly WarmStartArtifactCandidate[];
  }[] = [
    { id: "FP1-nan-dimension", kind: "NAN_DIMENSION", query: { ...mm, computeIntensity: Number.NaN } },
    { id: "FP2-out-of-range-high", kind: "OUT_OF_RANGE_DIMENSION", query: { ...mm, memoryBandwidthPressure: 1.25 } },
    { id: "FP3-out-of-range-negative", kind: "OUT_OF_RANGE_DIMENSION", query: { ...mm, cacheReuseLocality: -0.1 } },
    { id: "FP4-missing-dimension", kind: "MISSING_DIMENSION", query: missingDim },
    { id: "FP5-zero-vector", kind: "ZERO_VECTOR_DEGENERACY", query: zeroVec },
    { id: "FP6-ood-novel-vector", kind: "OUT_OF_DISTRIBUTION_NOVEL_VECTOR", query: ood },
    { id: "FP7-tampered-artifact-digest", kind: "TAMPERED_ARTIFACT_DIGEST", query: mm, candidates: tampered },
    { id: "FP8-unverified-transfer-record", kind: "UNVERIFIED_ARTIFACT_DIGEST", query: mm, candidates: unverified },
  ];
  const faultProbes: FaultProbeRecord[] = faultInputs.map((f) => {
    const sel = selectWarmStartCandidate(f.query, f.candidates ? { candidates: f.candidates } : {});
    const invalidKind =
      f.kind === "NAN_DIMENSION" ||
      f.kind === "OUT_OF_RANGE_DIMENSION" ||
      f.kind === "MISSING_DIMENSION" ||
      f.kind === "ZERO_VECTOR_DEGENERACY";
    let failClosed: boolean;
    if (invalidKind) {
      failClosed = sel.decision === "REJECTED_INVALID_VECTOR";
    } else if (f.kind === "TAMPERED_ARTIFACT_DIGEST") {
      failClosed =
        sel.decision === "COLD_START_FALLBACK" &&
        sel.selectedArtifactDigestSha256 === null &&
        sel.rejectedCandidates.some((r) => r.reason === "ARTIFACT_DIGEST_UNVERIFIED");
    } else if (f.kind === "UNVERIFIED_ARTIFACT_DIGEST") {
      failClosed = sel.decision === "COLD_START_FALLBACK" && sel.selectedArtifactDigestSha256 === null;
    } else {
      failClosed = sel.decision === "COLD_START_FALLBACK" && sel.selectedArtifactDigestSha256 === null;
    }
    return Object.freeze({
      probeId: f.id,
      faultKind: f.kind,
      decision: sel.decision,
      reason: sel.reason,
      vectorFailure: sel.vectorFailure,
      selectedArtifactDigestSha256: sel.selectedArtifactDigestSha256,
      claimedTransferLift: sel.claimedTransferLift,
      failClosed: failClosed && sel.claimedTransferLift === null,
    });
  });

  const body = {
    schemaVersion: M270_SCHEMA_VERSION,
    contract: M270_CONTRACT,
    milestone: M270_MILESTONE,
    firstVertical: M270_FIRST_VERTICAL,
    sequence: M270_SEQUENCE,
    descriptorSchema: STRUCTURAL_DESCRIPTOR_SCHEMA,
    similarityKernel: {
      weightedCosine: "sum(w*a*b) / sqrt(sum(w*a*a) * sum(w*b*b))" as const,
      weightedL2Similarity: "1 - sqrt(sum(w*(a-b)^2)) / sqrt(sum(w))" as const,
      combined: "mean(weightedCosine, weightedL2Similarity)" as const,
      weightsSum: roundTo(STRUCTURAL_DIMENSIONS.reduce((s, d) => s + STRUCTURAL_WEIGHTS[d], 0), 12),
      defaultSimilarityThreshold: DEFAULT_SIMILARITY_THRESHOLD,
      defaultOodMaxWeightedL2Distance: DEFAULT_OOD_MAX_WEIGHTED_L2_DISTANCE,
    },
    upstream: corpus.upstream,
    signatures: sigs,
    distinctFingerprintCount: new Set(sigs.map((s) => s.fingerprintSha256)).size,
    pairwiseSimilarity: pairwise,
    selfRetrieval: Object.freeze(selfRetrieval),
    allSelfRetrieved: selfRetrieval.every((r) => r.retrievedSelf),
    nearNeighborProbes: Object.freeze(nearNeighborProbes),
    allNearNeighborProbesMatched: nearNeighborProbes.every((p) => p.matchedExpectedClass),
    faultProbes: Object.freeze(faultProbes),
    allFaultProbesFailClosed: faultProbes.every((p) => p.failClosed),
    honestyPosture: Object.freeze({
      substrateStatus: "CPU_LIVE" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      fabricatedHardwareNumbers: false as const,
      physicalBoardStatus: "needs real board" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    honestyFooter: M270_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, fingerprintManifestSha256: hashOf(body) });
}

export function verifyWorkloadFingerprintingManifestSeal(m: WorkloadFingerprintingManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.fingerprintManifestSha256;
  return hashOf(rest) === m.fingerprintManifestSha256;
}
