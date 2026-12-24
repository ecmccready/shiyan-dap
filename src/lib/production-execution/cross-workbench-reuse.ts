/**
 * M258: Cross-Workbench Artifact Reuse and Network-Effect Engine.
 *
 * Workspace A <-> Workbench B verified optimization artifact warm-start reuse built
 * only on the M253 production execution harness (origin/main):
 *
 * - Multi-workbench topology: workbench-b-compute-silicon (publisher),
 *   workbench-b-telemetry-gov and workspace-a-customer-runner (requesters).
 * - 11D normalized Euclidean distance over the M253 normalized workload state.
 * - Candidate lookup: exact stateSignatureSha256 hit, bounded same-class nearest
 *   11D neighbour (l2Distance <= maxL2Distance, default 0.35), else cold-start fallback.
 * - Fail-closed re-verification: a transferred acceptedPlan is NEVER trusted blindly.
 *   It is re-executed on the target workload's live CPU_LIVE kernel (M253
 *   evaluateExecutionPlan) together with the unoptimized baseline, and is applied
 *   only if the source artifact is verified, the target output is exact, and the
 *   warm-start cost does not regress versus the target baseline.
 * - Deterministic SHA-256-sealed CrossWorkbenchReuseManifest; live host wall-clock
 *   telemetry is reported separately and excluded from reuseManifestSha256.
 *
 * Cost values are deterministic CPU harness model units, not commercial savings.
 * CPU_LIVE is the sole live substrate. Virtual Silicon is SIMULATION_ONLY added evidence only.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  BASELINE_EXECUTION_PLAN,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  WORKLOAD_STATE_DIMENSIONS,
  evaluateExecutionPlan,
  normalizeWorkloadState11D,
  runProductionExecutionHarness,
  validateExecutionPlan,
  validateWorkloadState11D,
  workloadStateSignatureSha256,
  type CommercialPosture,
  type ExecutionPlan,
  type NormalizedWorkloadState11D,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
  type WorkloadState11D,
} from "./recursive-cost-harness";

export const M258_CONTRACT = "aethel.production-execution.cross-workbench-reuse/1" as const;
export const M258_MILESTONE = "M258" as const;
export const M258_MANIFEST_SCHEMA = "m258-cross-workbench-reuse-manifest-v1" as const;
export const M258_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M258_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M258_DEFAULT_MAX_L2_DISTANCE = 0.35 as const;

export const M258_COMMERCIAL_POSTURE: CommercialPosture = Object.freeze({
  coreMetric: "Verified useful outcomes / Total compute cost",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  substrate: "CPU_LIVE",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface VirtualSiliconEvidencePosture {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export const M258_VIRTUAL_SILICON_EVIDENCE: VirtualSiliconEvidencePosture = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

export const M258_CANONICAL_ANCHORS = Object.freeze({
  archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
  portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
});

// ---------------------------------------------------------------------------
// Multi-workbench topology
// ---------------------------------------------------------------------------

export type WorkbenchNodeId =
  | "workbench-b-compute-silicon"
  | "workbench-b-telemetry-gov"
  | "workspace-a-customer-runner";

export const WORKBENCH_NODES: readonly WorkbenchNodeId[] = Object.freeze([
  "workbench-b-compute-silicon",
  "workbench-b-telemetry-gov",
  "workspace-a-customer-runner",
]);

export const M258_PUBLISHER_NODE: WorkbenchNodeId = "workbench-b-compute-silicon";

export interface PublishedArtifact {
  readonly publisher: WorkbenchNodeId;
  readonly artifact: VerifiedOptimizationArtifact;
  readonly publicationSealSha256: string;
}

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

function isHex64(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

/** Recomputes the M253 artifact content seal (liveCpuRunSummary is excluded, as in M253). */
export function recomputeM253ArtifactSeal(artifact: VerifiedOptimizationArtifact): string | null {
  try {
    const copy = JSON.parse(JSON.stringify(artifact)) as Record<string, unknown>;
    delete copy.artifactDigestSha256;
    delete copy.liveCpuRunSummary;
    return hashOf(copy);
  } catch {
    return null;
  }
}

/** Publishes an M253 verified artifact from a workbench node with a publication seal. */
export function publishArtifact(publisher: WorkbenchNodeId, artifact: VerifiedOptimizationArtifact): PublishedArtifact {
  return Object.freeze({
    publisher,
    artifact,
    publicationSealSha256: hashOf({
      schema: "m258-published-artifact-v1",
      publisher,
      stateSignatureSha256: artifact.stateSignatureSha256,
      artifactDigestSha256: artifact.artifactDigestSha256,
    }),
  });
}

// ---------------------------------------------------------------------------
// 11D normalized distance and candidate lookup
// ---------------------------------------------------------------------------

/** Euclidean distance across the 11 M253 normalized workload-state dimensions. */
export function computeNormalized11DDistance(
  a: NormalizedWorkloadState11D,
  b: NormalizedWorkloadState11D,
): number {
  let sum = 0;
  for (const dim of WORKLOAD_STATE_DIMENSIONS) {
    const d = a[dim] - b[dim];
    sum += d * d;
  }
  return roundTo(Math.sqrt(sum), 12);
}

export type MatchType = "EXACT_SIGNATURE_HIT" | "NEAREST_11D_WARM_START" | "COLD_START_FALLBACK";

export interface CandidateLookupResult {
  readonly matchType: MatchType;
  readonly targetStateSignatureSha256: string;
  readonly targetWorkloadClass: WorkloadClass;
  readonly l2Distance: number | null;
  readonly maxL2Distance: number;
  readonly candidate: PublishedArtifact | null;
  readonly sameClassCandidatesConsidered: number;
}

export interface LookupOptions {
  readonly maxL2Distance?: number;
}

export function findReusableArtifactCandidate(
  targetInput: WorkloadState11D,
  published: readonly PublishedArtifact[],
  options: LookupOptions = {},
): CandidateLookupResult {
  const target = validateWorkloadState11D(targetInput);
  const maxL2Distance = options.maxL2Distance ?? M258_DEFAULT_MAX_L2_DISTANCE;
  if (!Number.isFinite(maxL2Distance) || maxL2Distance < 0) {
    throw new RangeError("maxL2Distance must be a finite non-negative number");
  }
  const targetSig = workloadStateSignatureSha256(target);
  const targetNorm = normalizeWorkloadState11D(target);

  const exact = published
    .filter((p) => p.artifact.stateSignatureSha256 === targetSig && p.artifact.workloadClass === target.workloadClass)
    .sort((x, y) => x.artifact.artifactDigestSha256.localeCompare(y.artifact.artifactDigestSha256));
  const sameClass = published.filter((p) => p.artifact.workloadClass === target.workloadClass);

  if (exact.length > 0) {
    return {
      matchType: "EXACT_SIGNATURE_HIT",
      targetStateSignatureSha256: targetSig,
      targetWorkloadClass: target.workloadClass,
      l2Distance: 0,
      maxL2Distance,
      candidate: exact[0],
      sameClassCandidatesConsidered: sameClass.length,
    };
  }

  let best: PublishedArtifact | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const p of sameClass) {
    const d = computeNormalized11DDistance(targetNorm, p.artifact.normalizedState11D);
    if (
      d < bestDist ||
      (d === bestDist && best !== null && p.artifact.artifactDigestSha256 < best.artifact.artifactDigestSha256)
    ) {
      best = p;
      bestDist = d;
    }
  }

  if (best !== null && bestDist <= maxL2Distance) {
    return {
      matchType: "NEAREST_11D_WARM_START",
      targetStateSignatureSha256: targetSig,
      targetWorkloadClass: target.workloadClass,
      l2Distance: bestDist,
      maxL2Distance,
      candidate: best,
      sameClassCandidatesConsidered: sameClass.length,
    };
  }

  return {
    matchType: "COLD_START_FALLBACK",
    targetStateSignatureSha256: targetSig,
    targetWorkloadClass: target.workloadClass,
    l2Distance: best !== null ? bestDist : null,
    maxL2Distance,
    candidate: null,
    sameClassCandidatesConsidered: sameClass.length,
  };
}

// ---------------------------------------------------------------------------
// Fail-closed re-verification gate
// ---------------------------------------------------------------------------

export type ReuseFaultInjection = "UNVERIFIED_SOURCE" | "EXACTNESS_FAILURE" | "REGRESSIVE_WARM_START";

export type ReuseDecision =
  | "ACCEPTED_REVERIFIED_WARM_START"
  | "REJECTED_FALLBACK_TO_COLD_START"
  | "COLD_START_FALLBACK";

export type AppliedPlanSource = "TRANSFERRED_VERIFIED_ARTIFACT" | "COLD_BASELINE_FALLBACK";

export type ReuseRejectionReason =
  | "SOURCE_ARTIFACT_UNVERIFIED"
  | "SOURCE_ARTIFACT_SEAL_MISMATCH"
  | "SOURCE_PLAN_INVALID"
  | "WORKLOAD_CLASS_MISMATCH"
  | "TARGET_EXACTNESS_FAILURE"
  | "WARM_START_REGRESSION"
  | null;

export interface ReuseVerificationResult {
  readonly reuseDecision: ReuseDecision;
  readonly appliedPlanSource: AppliedPlanSource;
  readonly rejectionReason: ReuseRejectionReason;
  readonly faultInjection: ReuseFaultInjection | null;
  readonly targetWorkloadClass: WorkloadClass;
  readonly targetStateSignatureSha256: string;
  readonly sourceArtifactDigestSha256: string | null;
  readonly sourcePublisher: WorkbenchNodeId | null;
  readonly sourceExactnessVerified: boolean | null;
  readonly sourceMonotoneInvariantHeld: boolean | null;
  readonly sourceSealVerified: boolean | null;
  readonly targetExactnessVerified: boolean;
  readonly targetBaselineJ: number;
  readonly warmStartJ: number | null;
  readonly appliedJ: number;
  readonly deterministicModelUnitDelta: number;
  readonly appliedPlan: ExecutionPlan;
  readonly appliedOutputDigestSha256: string;
  readonly targetReferenceDigestSha256: string;
  readonly substrate: "CPU_LIVE";
  readonly liveCpuMs: number;
  readonly cpuEvaluations: number;
}

export interface ReverifyOptions {
  /** Test-only hook to exercise the fail-closed rejection paths. */
  readonly faultInjection?: ReuseFaultInjection;
}

export function verifyAndApplyReusedPlan(
  targetInput: WorkloadState11D,
  candidate: PublishedArtifact | VerifiedOptimizationArtifact | null,
  options: ReverifyOptions = {},
): ReuseVerificationResult {
  const target = validateWorkloadState11D(targetInput);
  const targetSig = workloadStateSignatureSha256(target);
  const fault = options.faultInjection ?? null;

  const baselineEval = evaluateExecutionPlan(target, BASELINE_EXECUTION_PLAN);
  let liveCpuMs = baselineEval.liveCpuTelemetryMs.totalMs;
  let cpuEvaluations = 1;
  const targetBaselineJ = baselineEval.deterministicCostUnits.totalJ;

  const coldResult = (
    decision: "REJECTED_FALLBACK_TO_COLD_START" | "COLD_START_FALLBACK",
    reason: ReuseRejectionReason,
    src: {
      digest: string | null;
      publisher: WorkbenchNodeId | null;
      exact: boolean | null;
      monotone: boolean | null;
      seal: boolean | null;
      warmJ: number | null;
      targetExact: boolean;
    },
  ): ReuseVerificationResult => ({
    reuseDecision: decision,
    appliedPlanSource: "COLD_BASELINE_FALLBACK",
    rejectionReason: reason,
    faultInjection: fault,
    targetWorkloadClass: target.workloadClass,
    targetStateSignatureSha256: targetSig,
    sourceArtifactDigestSha256: src.digest,
    sourcePublisher: src.publisher,
    sourceExactnessVerified: src.exact,
    sourceMonotoneInvariantHeld: src.monotone,
    sourceSealVerified: src.seal,
    targetExactnessVerified: src.targetExact,
    targetBaselineJ,
    warmStartJ: src.warmJ,
    appliedJ: targetBaselineJ,
    deterministicModelUnitDelta: 0,
    appliedPlan: BASELINE_EXECUTION_PLAN,
    appliedOutputDigestSha256: baselineEval.outputDigestSha256,
    targetReferenceDigestSha256: baselineEval.referenceDigestSha256,
    substrate: "CPU_LIVE",
    liveCpuMs,
    cpuEvaluations,
  });

  if (candidate === null) {
    return coldResult("COLD_START_FALLBACK", null, {
      digest: null,
      publisher: null,
      exact: null,
      monotone: null,
      seal: null,
      warmJ: null,
      targetExact: baselineEval.exactnessVerified,
    });
  }

  const published: PublishedArtifact | null =
    "artifact" in candidate && "publisher" in candidate ? (candidate as PublishedArtifact) : null;
  const artifact: VerifiedOptimizationArtifact = published ? published.artifact : (candidate as VerifiedOptimizationArtifact);
  const publisher = published ? published.publisher : null;

  const sourceExactnessVerified = artifact.exactnessVerified === true && fault !== "UNVERIFIED_SOURCE";
  const sourceMonotoneInvariantHeld = artifact.monotoneInvariantHeld === true;
  const recomputedSeal = recomputeM253ArtifactSeal(artifact);
  const sourceSealVerified = recomputedSeal !== null && recomputedSeal === artifact.artifactDigestSha256;
  const publicationSealVerified =
    published === null ||
    published.publicationSealSha256 ===
      hashOf({
        schema: "m258-published-artifact-v1",
        publisher: published.publisher,
        stateSignatureSha256: artifact.stateSignatureSha256,
        artifactDigestSha256: artifact.artifactDigestSha256,
      });

  const srcBase = {
    digest: isHex64(artifact.artifactDigestSha256) ? artifact.artifactDigestSha256 : null,
    publisher,
  };

  if (!sourceExactnessVerified || !sourceMonotoneInvariantHeld) {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "SOURCE_ARTIFACT_UNVERIFIED", {
      ...srcBase,
      exact: sourceExactnessVerified,
      monotone: sourceMonotoneInvariantHeld,
      seal: sourceSealVerified,
      warmJ: null,
      targetExact: baselineEval.exactnessVerified,
    });
  }
  if (!sourceSealVerified || !publicationSealVerified) {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "SOURCE_ARTIFACT_SEAL_MISMATCH", {
      ...srcBase,
      exact: sourceExactnessVerified,
      monotone: sourceMonotoneInvariantHeld,
      seal: false,
      warmJ: null,
      targetExact: baselineEval.exactnessVerified,
    });
  }
  if (artifact.workloadClass !== target.workloadClass) {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "WORKLOAD_CLASS_MISMATCH", {
      ...srcBase,
      exact: sourceExactnessVerified,
      monotone: sourceMonotoneInvariantHeld,
      seal: sourceSealVerified,
      warmJ: null,
      targetExact: baselineEval.exactnessVerified,
    });
  }

  let plan: ExecutionPlan;
  try {
    plan = validateExecutionPlan({ ...artifact.acceptedPlan });
  } catch {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "SOURCE_PLAN_INVALID", {
      ...srcBase,
      exact: sourceExactnessVerified,
      monotone: sourceMonotoneInvariantHeld,
      seal: sourceSealVerified,
      warmJ: null,
      targetExact: baselineEval.exactnessVerified,
    });
  }

  // Live CPU_LIVE re-execution of the transferred plan on the TARGET workload.
  const warmEval = evaluateExecutionPlan(target, plan);
  liveCpuMs += warmEval.liveCpuTelemetryMs.totalMs;
  cpuEvaluations += 1;

  const targetExactnessVerified = warmEval.exactnessVerified === true && fault !== "EXACTNESS_FAILURE";
  const measuredWarmJ = warmEval.deterministicCostUnits.totalJ;
  const warmStartJ = fault === "REGRESSIVE_WARM_START" ? roundTo(targetBaselineJ + 1, 9) : measuredWarmJ;

  const srcFull = {
    ...srcBase,
    exact: sourceExactnessVerified,
    monotone: sourceMonotoneInvariantHeld,
    seal: sourceSealVerified,
    warmJ: warmStartJ,
    targetExact: targetExactnessVerified,
  };

  if (!targetExactnessVerified) {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "TARGET_EXACTNESS_FAILURE", srcFull);
  }
  if (!(warmStartJ <= targetBaselineJ)) {
    return coldResult("REJECTED_FALLBACK_TO_COLD_START", "WARM_START_REGRESSION", srcFull);
  }

  return {
    reuseDecision: "ACCEPTED_REVERIFIED_WARM_START",
    appliedPlanSource: "TRANSFERRED_VERIFIED_ARTIFACT",
    rejectionReason: null,
    faultInjection: fault,
    targetWorkloadClass: target.workloadClass,
    targetStateSignatureSha256: targetSig,
    sourceArtifactDigestSha256: srcBase.digest,
    sourcePublisher: publisher,
    sourceExactnessVerified,
    sourceMonotoneInvariantHeld,
    sourceSealVerified,
    targetExactnessVerified,
    targetBaselineJ,
    warmStartJ,
    appliedJ: warmStartJ,
    deterministicModelUnitDelta: roundTo(targetBaselineJ - warmStartJ, 9),
    appliedPlan: plan,
    appliedOutputDigestSha256: warmEval.outputDigestSha256,
    targetReferenceDigestSha256: warmEval.referenceDigestSha256,
    substrate: "CPU_LIVE",
    liveCpuMs,
    cpuEvaluations,
  };
}

// ---------------------------------------------------------------------------
// Canonical cross-workbench evaluation
// ---------------------------------------------------------------------------

export interface CrossWorkbenchQuerySpec {
  readonly queryId: string;
  readonly requester: WorkbenchNodeId;
  readonly expectedMatchType: MatchType;
  readonly targetState: WorkloadState11D;
}

export const M258_NEARBY_PERTURBATION_FACTOR = 1.1 as const;

function nearbyMatrixState(): WorkloadState11D {
  const base = CANONICAL_WORKLOAD_SEEDS["matrix-mult"];
  return Object.freeze({
    ...base,
    matrixDimScale: base.matrixDimScale * M258_NEARBY_PERTURBATION_FACTOR,
    memoryFootprintBytes: base.memoryFootprintBytes * M258_NEARBY_PERTURBATION_FACTOR,
  });
}

function farOutOfDistributionMatrixState(): WorkloadState11D {
  const base = CANONICAL_WORKLOAD_SEEDS["matrix-mult"];
  return Object.freeze({
    ...base,
    computeIntensityFlopsPerByte: 1,
    matrixDimScale: 32,
    memoryFootprintBytes: 4096,
    workingSetLocalityRatio: 0.99,
    cacheHierarchyPressure: 0.01,
    communicationVolumeBytes: 1024,
    collectiveTopologyFanout: 64,
    sequenceBatchDepth: 100_000,
    verificationOverheadRatio: 0.9,
    orchestrationFanout: 200,
    targetCostBudgetUnits: 1_000_000,
  });
}

export function canonicalCrossWorkbenchQueries(): readonly CrossWorkbenchQuerySpec[] {
  const requesters: readonly WorkbenchNodeId[] = [
    "workspace-a-customer-runner",
    "workbench-b-telemetry-gov",
    "workspace-a-customer-runner",
    "workbench-b-telemetry-gov",
  ];
  const exact: CrossWorkbenchQuerySpec[] = WORKLOAD_CLASSES.map((cls, i) => ({
    queryId: "Q" + String(i + 1) + "-exact-" + cls,
    requester: requesters[i],
    expectedMatchType: "EXACT_SIGNATURE_HIT" as const,
    targetState: CANONICAL_WORKLOAD_SEEDS[cls],
  }));
  return Object.freeze([
    ...exact,
    Object.freeze({
      queryId: "Q5-nearby-11d-matrix-mult",
      requester: "workspace-a-customer-runner" as const,
      expectedMatchType: "NEAREST_11D_WARM_START" as const,
      targetState: nearbyMatrixState(),
    }),
    Object.freeze({
      queryId: "Q6-far-ood-matrix-mult",
      requester: "workbench-b-telemetry-gov" as const,
      expectedMatchType: "COLD_START_FALLBACK" as const,
      targetState: farOutOfDistributionMatrixState(),
    }),
  ]);
}

export interface CrossWorkbenchQueryResult {
  readonly queryId: string;
  readonly requester: WorkbenchNodeId;
  readonly publisher: WorkbenchNodeId | null;
  readonly workloadClass: WorkloadClass;
  readonly expectedMatchType: MatchType;
  readonly matchType: MatchType;
  readonly targetStateSignatureSha256: string;
  readonly sourceStateSignatureSha256: string | null;
  readonly sourceArtifactDigestSha256: string | null;
  readonly l2Distance: number | null;
  readonly reuseDecision: ReuseDecision;
  readonly appliedPlanSource: AppliedPlanSource;
  readonly rejectionReason: ReuseRejectionReason;
  readonly targetExactnessVerified: boolean;
  readonly targetBaselineJ: number;
  readonly warmStartJ: number | null;
  readonly appliedJ: number;
  readonly deterministicModelUnitDelta: number;
  readonly appliedPlan: ExecutionPlan;
}

export interface NetworkEffectMetrics {
  readonly totalQueries: number;
  readonly exactHits: number;
  readonly nearestHits: number;
  readonly coldFallbacks: number;
  readonly reverifiedAccepted: number;
  readonly reverifiedRejected: number;
  readonly reuseAcceptanceRate: number;
  readonly totalDeterministicModelUnitDelta: number;
  readonly metricLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA";
}

export interface CrossWorkbenchReuseManifest {
  readonly schemaVersion: typeof M258_MANIFEST_SCHEMA;
  readonly contract: typeof M258_CONTRACT;
  readonly milestone: "M258";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: "ARTIFACT_REGISTRY_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly topology: {
    readonly nodes: readonly WorkbenchNodeId[];
    readonly publisher: WorkbenchNodeId;
    readonly requesters: readonly WorkbenchNodeId[];
  };
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
    readonly publishedArtifactDigests: readonly string[];
  };
  readonly maxL2Distance: number;
  readonly published: readonly {
    readonly publisher: WorkbenchNodeId;
    readonly workloadClass: WorkloadClass;
    readonly stateSignatureSha256: string;
    readonly artifactDigestSha256: string;
    readonly publicationSealSha256: string;
  }[];
  readonly queries: readonly CrossWorkbenchQueryResult[];
  readonly networkEffect: NetworkEffectMetrics;
  readonly failClosedPolicy: {
    readonly blindlyTrustsTransferredArtifact: false;
    readonly reexecutesOnTargetCpuLive: true;
    readonly requiresSourceVerified: true;
    readonly requiresTargetExactness: true;
    readonly requiresNonRegression: "warmStartJ <= targetBaselineJ";
  };
  readonly virtualSiliconEvidence: VirtualSiliconEvidencePosture;
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: typeof M258_CANONICAL_ANCHORS;
  readonly honestyFooter: string;
  readonly reuseManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly substrate: "CPU_LIVE";
    readonly cpuEvaluations: number;
    readonly totalMs: number;
    readonly note: string;
  };
}

export interface CrossWorkbenchReuseEvaluation {
  readonly manifest: CrossWorkbenchReuseManifest;
  readonly published: readonly PublishedArtifact[];
}

export function runCrossWorkbenchReuseEvaluation(
  options: LookupOptions = {},
): CrossWorkbenchReuseEvaluation {
  const maxL2Distance = options.maxL2Distance ?? M258_DEFAULT_MAX_L2_DISTANCE;
  const harness = runProductionExecutionHarness();
  let cpuEvaluations = harness.artifacts.reduce((s, a) => s + a.liveCpuRunSummary.evaluations, 0);
  let totalMs = harness.artifacts.reduce((s, a) => s + a.liveCpuRunSummary.totalLiveMs, 0);

  const published = harness.artifacts.map((a) => publishArtifact(M258_PUBLISHER_NODE, a));

  const queries: CrossWorkbenchQueryResult[] = [];
  for (const q of canonicalCrossWorkbenchQueries()) {
    const lookup = findReusableArtifactCandidate(q.targetState, published, { maxL2Distance });
    const verdict = verifyAndApplyReusedPlan(q.targetState, lookup.candidate);
    cpuEvaluations += verdict.cpuEvaluations;
    totalMs += verdict.liveCpuMs;
    queries.push({
      queryId: q.queryId,
      requester: q.requester,
      publisher: lookup.candidate ? lookup.candidate.publisher : null,
      workloadClass: lookup.targetWorkloadClass,
      expectedMatchType: q.expectedMatchType,
      matchType: lookup.matchType,
      targetStateSignatureSha256: lookup.targetStateSignatureSha256,
      sourceStateSignatureSha256: lookup.candidate ? lookup.candidate.artifact.stateSignatureSha256 : null,
      sourceArtifactDigestSha256: lookup.candidate ? lookup.candidate.artifact.artifactDigestSha256 : null,
      l2Distance: lookup.l2Distance,
      reuseDecision: verdict.reuseDecision,
      appliedPlanSource: verdict.appliedPlanSource,
      rejectionReason: verdict.rejectionReason,
      targetExactnessVerified: verdict.targetExactnessVerified,
      targetBaselineJ: verdict.targetBaselineJ,
      warmStartJ: verdict.warmStartJ,
      appliedJ: verdict.appliedJ,
      deterministicModelUnitDelta: verdict.deterministicModelUnitDelta,
      appliedPlan: verdict.appliedPlan,
    });
  }

  const accepted = queries.filter((q) => q.reuseDecision === "ACCEPTED_REVERIFIED_WARM_START").length;
  const rejected = queries.filter((q) => q.reuseDecision === "REJECTED_FALLBACK_TO_COLD_START").length;
  const networkEffect: NetworkEffectMetrics = {
    totalQueries: queries.length,
    exactHits: queries.filter((q) => q.matchType === "EXACT_SIGNATURE_HIT").length,
    nearestHits: queries.filter((q) => q.matchType === "NEAREST_11D_WARM_START").length,
    coldFallbacks: queries.filter((q) => q.matchType === "COLD_START_FALLBACK").length,
    reverifiedAccepted: accepted,
    reverifiedRejected: rejected,
    reuseAcceptanceRate: queries.length > 0 ? roundTo(accepted / queries.length, 9) : 0,
    totalDeterministicModelUnitDelta: roundTo(
      queries.reduce((s, q) => s + q.deterministicModelUnitDelta, 0),
      9,
    ),
    metricLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA",
  };

  const hashedPayload = {
    schemaVersion: M258_MANIFEST_SCHEMA,
    contract: M258_CONTRACT,
    milestone: M258_MILESTONE,
    firstVertical: M258_FIRST_VERTICAL,
    plane: "ARTIFACT_REGISTRY_PLANE" as const,
    substrate: "CPU_LIVE" as const,
    topology: {
      nodes: WORKBENCH_NODES,
      publisher: M258_PUBLISHER_NODE,
      requesters: Object.freeze(["workspace-a-customer-runner", "workbench-b-telemetry-gov"] as const),
    },
    upstream: {
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      publishedArtifactDigests: published.map((p) => p.artifact.artifactDigestSha256),
    },
    maxL2Distance,
    published: published.map((p) => ({
      publisher: p.publisher,
      workloadClass: p.artifact.workloadClass,
      stateSignatureSha256: p.artifact.stateSignatureSha256,
      artifactDigestSha256: p.artifact.artifactDigestSha256,
      publicationSealSha256: p.publicationSealSha256,
    })),
    queries,
    networkEffect,
    failClosedPolicy: {
      blindlyTrustsTransferredArtifact: false as const,
      reexecutesOnTargetCpuLive: true as const,
      requiresSourceVerified: true as const,
      requiresTargetExactness: true as const,
      requiresNonRegression: "warmStartJ <= targetBaselineJ" as const,
    },
    virtualSiliconEvidence: M258_VIRTUAL_SILICON_EVIDENCE,
    commercialPosture: M258_COMMERCIAL_POSTURE,
    canonicalAnchors: M258_CANONICAL_ANCHORS,
    honestyFooter: M258_HONESTY_FOOTER,
  };

  const manifest: CrossWorkbenchReuseManifest = {
    ...hashedPayload,
    reuseManifestSha256: hashOf(hashedPayload),
    liveCpuSummaryMs: {
      substrate: "CPU_LIVE",
      cpuEvaluations,
      totalMs,
      note: "Live host CPU wall-clock telemetry; excluded from reuseManifestSha256.",
    },
  };
  return { manifest, published };
}
