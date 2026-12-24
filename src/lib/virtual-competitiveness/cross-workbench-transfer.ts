/**
 * M266 - Cross-Workbench Network-Effect Transfer Benchmark
 * (PR 4 of 5 in the M263-M267 Virtual Competitive Benchmarking sequence).
 *
 * Shiyan DAP competes through intelligence applied to the allocation,
 * composition, execution and reuse of compute: delivering equivalent useful
 * outcomes at lower total cost without owning physical silicon. Blackwell is a
 * reference envelope only, never an imitation target.
 *
 * Virtual competitiveness:
 *   VC = Verified Useful Outcomes / Total Cost of Compute
 *
 * This module wires the M257 persistent artifact registry and the M258
 * cross-workbench reuse engine into the VC metric, quantifying cold-start
 * versus warm-transfer reuse amortization across N in {1, 2, 4, 8} runs per
 * workload class. Every warm transfer is re-verified live on CPU_LIVE through
 * the M258 fail-closed gate (baseline + transferred plan re-executed on the
 * target), so reuse never blindly trusts a stored artifact.
 *
 * Cost accounting (deterministic CPU cost-model units):
 *   coldStartRunCost   = finalJ + searchOrchestrationOverhead
 *     searchOrchestrationOverhead = verification + orchestration terms of the
 *     baseline evaluation plus every candidate evaluation in the M253 step trace.
 *   warmTransferRunCost = finalJ + reverificationCost
 *     reverificationCost = verification + orchestration terms of the two live
 *     M258 re-verification evaluations (target baseline + transferred plan).
 *
 * Amortization: the first run of a warm-transfer sequence still pays the cold
 * discovery cost that produced the registered artifact; runs 2..N reuse it.
 *   coldStartCumulativeCost(N)    = N * coldStartRunCost
 *   warmTransferCumulativeCost(N) = coldStartRunCost + (N - 1) * warmTransferRunCost
 *   networkEffectVcLiftRatio(N)   = warmTransferCumulativeVC(N) / coldStartCumulativeVC(N)
 *
 * Fail closed: an out-of-distribution query routed to COLD_START_FALLBACK claims
 * lift 1 (no fabricated reuse lift); an unverified or tampered transfer claims
 * zero verified useful outcomes and warmTransferVC = 0.
 *
 * All cost and VC figures are deterministic CPU cost-model units. Customer
 * savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Live wall-clock timings are
 * reported separately and excluded from every SHA-256 seal.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  BASELINE_EXECUTION_PLAN,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  evaluateExecutionPlan,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  validateExecutionPlan,
  type ExecutionPlan,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
  type WorkloadState11D,
} from "../production-execution/recursive-cost-harness";
import {
  buildCanonicalArtifactRegistry,
  lookupByStateSignature,
  type StoredOptimizationArtifact,
} from "../production-execution/artifact-registry";
import {
  canonicalCrossWorkbenchQueries,
  runCrossWorkbenchReuseEvaluation,
  verifyAndApplyReusedPlan,
  type CrossWorkbenchQueryResult,
  type ReuseFaultInjection,
} from "../production-execution/cross-workbench-reuse";

export const M266_CONTRACT = "aethel.virtual-competitiveness.cross-workbench-transfer/1" as const;
export const M266_MILESTONE = "M266" as const;
export const M266_SCHEMA_VERSION = "m266-cross-workbench-transfer-manifest-v1" as const;
export const M266_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M266_SEQUENCE = "M263-M267 Virtual Competitive Benchmarking" as const;
export const M266_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M266_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const VC_FORMULA = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;
export const REUSE_COUNTS: readonly number[] = Object.freeze([1, 2, 4, 8]);

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

interface LiveCounter {
  liveMs: number;
  evaluations: number;
}

function liveEvaluate(state: WorkloadState11D, plan: ExecutionPlan, counter: LiveCounter) {
  const ev = evaluateExecutionPlan(state, plan);
  counter.liveMs += ev.liveCpuTelemetryMs.totalMs;
  counter.evaluations += 1;
  return ev;
}

// ---------------------------------------------------------------------------
// Discovery and re-verification overhead
// ---------------------------------------------------------------------------

export interface DiscoveryOverheadBreakdown {
  readonly baselineEvaluations: 1;
  readonly candidateEvaluations: number;
  readonly discoveryEvaluations: number;
  readonly baselineDiscoveryUnits: number;
  readonly candidateDiscoveryUnits: number;
  readonly searchOrchestrationOverhead: number;
  readonly allDiscoveryEvaluationsExact: boolean;
}

type TraceSource = Pick<StoredOptimizationArtifact, "baselinePlan" | "stepTrace">;

/**
 * Iteration-0-to-T discovery cost: the verification + orchestration terms of the
 * baseline evaluation and of every candidate evaluation recorded in the M253
 * step trace (re-executed live on CPU_LIVE; deterministic model units).
 */
export function computeDiscoveryOverhead(
  state: WorkloadState11D,
  artifact: TraceSource,
  counter: LiveCounter = { liveMs: 0, evaluations: 0 },
): DiscoveryOverheadBreakdown {
  const base = liveEvaluate(state, artifact.baselinePlan ?? BASELINE_EXECUTION_PLAN, counter);
  const baselineUnits = base.deterministicCostUnits.verification + base.deterministicCostUnits.orchestration;
  let candidateUnits = 0;
  let allExact = base.exactnessVerified;
  let count = 0;
  for (const step of artifact.stepTrace) {
    let plan: ExecutionPlan;
    try {
      plan = validateExecutionPlan({ ...step.candidatePlan });
    } catch {
      allExact = false;
      continue;
    }
    const ev = liveEvaluate(state, plan, counter);
    count += 1;
    candidateUnits += ev.deterministicCostUnits.verification + ev.deterministicCostUnits.orchestration;
    allExact = allExact && ev.exactnessVerified && step.exactnessVerified;
  }
  return Object.freeze({
    baselineEvaluations: 1 as const,
    candidateEvaluations: count,
    discoveryEvaluations: 1 + count,
    baselineDiscoveryUnits: roundTo(baselineUnits, 9),
    candidateDiscoveryUnits: roundTo(candidateUnits, 9),
    searchOrchestrationOverhead: roundTo(baselineUnits + candidateUnits, 9),
    allDiscoveryEvaluationsExact: allExact,
  });
}

// ---------------------------------------------------------------------------
// Amortization curve
// ---------------------------------------------------------------------------

export interface AmortizationPoint {
  readonly reuseCountN: number;
  readonly coldStartCumulativeCost: number;
  readonly coldStartCumulativeVC: number;
  readonly warmTransferCumulativeCost: number;
  readonly warmTransferCumulativeVC: number;
  readonly networkEffectVcLiftRatio: number;
}

export function computeAmortizationCurve(
  coldStartRunCost: number,
  warmTransferRunCost: number,
  verifiedUsefulOutcomesPerRun: 0 | 1,
  counts: readonly number[] = REUSE_COUNTS,
): readonly AmortizationPoint[] {
  return Object.freeze(
    counts.map((n) => {
      const coldCost = n * coldStartRunCost;
      const warmCost = coldStartRunCost + (n - 1) * warmTransferRunCost;
      const coldVc = coldCost > 0 ? (n * verifiedUsefulOutcomesPerRun) / coldCost : 0;
      const warmVc = verifiedUsefulOutcomesPerRun === 0 || warmCost <= 0 ? 0 : n / warmCost;
      const lift = verifiedUsefulOutcomesPerRun === 0 ? 0 : coldVc > 0 ? warmVc / coldVc : 0;
      return Object.freeze({
        reuseCountN: n,
        coldStartCumulativeCost: roundTo(coldCost, 9),
        coldStartCumulativeVC: roundTo(coldVc, 15),
        warmTransferCumulativeCost: roundTo(warmCost, 9),
        warmTransferCumulativeVC: roundTo(warmVc, 15),
        networkEffectVcLiftRatio: roundTo(lift, 12),
      });
    }),
  );
}

// ---------------------------------------------------------------------------
// Per-class transfer record
// ---------------------------------------------------------------------------

export type TransferStatus = "WARM_TRANSFER_REVERIFIED" | "COLD_START_FALLBACK" | "REJECTED_FAIL_CLOSED";

export interface CrossWorkbenchTransferRecord {
  readonly workloadClass: WorkloadClass;
  readonly queryId: string;
  readonly requester: string;
  readonly matchType: string;
  readonly reuseDecision: string;
  readonly appliedPlanSource: string;
  readonly stateSignatureSha256: string;
  readonly registryRecordSealSha256: string | null;
  readonly registryArtifactDigestSha256: string | null;
  readonly m258SourceArtifactDigestSha256: string | null;
  readonly registryArtifactMatchesM258Source: boolean;
  readonly registryExactnessVerified: boolean;
  readonly registryMonotoneInvariantHeld: boolean;
  readonly targetExactnessVerified: boolean;
  readonly exactnessVerified: boolean;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly finalJ: number;
  readonly warmStartJ: number | null;
  readonly discovery: DiscoveryOverheadBreakdown;
  readonly reverificationEvaluations: number;
  readonly reverificationCost: number;
  readonly coldStartRunCost: number;
  readonly warmTransferRunCost: number;
  readonly coldStartVC: number;
  readonly warmTransferVC: number;
  readonly warmCheaperThanCold: boolean;
  readonly amortizationCurve: readonly AmortizationPoint[];
  readonly transferStatus: TransferStatus;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly transferRecordSha256: string;
}

function sealRecord<T extends object>(record: T): T & { transferRecordSha256: string } {
  return Object.freeze({ ...record, transferRecordSha256: hashOf(record) });
}

// ---------------------------------------------------------------------------
// Fail-closed probes
// ---------------------------------------------------------------------------

export interface OutOfDistributionFallbackProbe {
  readonly queryId: string;
  readonly workloadClass: WorkloadClass;
  readonly matchType: string;
  readonly reuseDecision: string;
  readonly appliedPlanSource: string;
  readonly targetExactnessVerified: boolean;
  readonly coldStartFinalJ: number;
  readonly searchOrchestrationOverhead: number;
  readonly coldStartRunCost: number;
  readonly warmTransferRunCost: number;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly amortizationCurve: readonly AmortizationPoint[];
  readonly claimedNetworkEffectVcLiftRatio: number;
  readonly allLiftRatiosEqualOne: boolean;
  readonly zeroFabricatedReuseLift: boolean;
}

export interface TamperedTransferProbe {
  readonly probeId: string;
  readonly faultInjection: ReuseFaultInjection | "SEAL_MISMATCH" | null;
  readonly reuseDecision: string;
  readonly rejectionReason: string | null;
  readonly appliedPlanSource: string;
  readonly sourceExactnessVerified: boolean | null;
  readonly sourceSealVerified: boolean | null;
  readonly transferAccepted: boolean;
  readonly verifiedUsefulOutcomes: 0 | 1;
  readonly warmTransferVC: number;
  readonly failClosed: boolean;
}

function runTamperedTransferProbe(
  probeId: string,
  target: WorkloadState11D,
  source: VerifiedOptimizationArtifact,
  fault: ReuseFaultInjection | "SEAL_MISMATCH" | null,
): TamperedTransferProbe {
  let candidate: VerifiedOptimizationArtifact = source;
  if (fault === "SEAL_MISMATCH") {
    candidate = { ...source, finalJ: source.finalJ + 1 };
  }
  const res = verifyAndApplyReusedPlan(
    target,
    candidate,
    fault === null || fault === "SEAL_MISMATCH" ? {} : { faultInjection: fault },
  );
  const accepted = res.reuseDecision === "ACCEPTED_REVERIFIED_WARM_START";
  const vou: 0 | 1 = accepted && res.targetExactnessVerified ? 1 : 0;
  const warmVc = vou === 1 && res.appliedJ > 0 ? roundTo(1 / res.appliedJ, 15) : 0;
  return Object.freeze({
    probeId,
    faultInjection: fault,
    reuseDecision: res.reuseDecision,
    rejectionReason: res.rejectionReason,
    appliedPlanSource: res.appliedPlanSource,
    sourceExactnessVerified: res.sourceExactnessVerified,
    sourceSealVerified: res.sourceSealVerified,
    transferAccepted: accepted,
    verifiedUsefulOutcomes: vou,
    warmTransferVC: warmVc,
    failClosed: vou === 0 && warmVc === 0 && !accepted,
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface CrossWorkbenchTransferManifest {
  readonly schemaVersion: typeof M266_SCHEMA_VERSION;
  readonly contract: typeof M266_CONTRACT;
  readonly milestone: "M266";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly sequence: typeof M266_SEQUENCE;
  readonly substrate: "CPU_LIVE";
  readonly vcFormula: typeof VC_FORMULA;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly reuseCounts: readonly number[];
  readonly upstreamAnchors: {
    readonly m253HarnessManifestSha256: string;
    readonly m257RegistryManifestSha256: string;
    readonly m258ReuseManifestSha256: string;
    readonly m257UpstreamM253HarnessManifestSha256: string;
    readonly m258UpstreamM253HarnessManifestSha256: string;
    readonly upstreamM253AnchorsConsistent: boolean;
  };
  readonly registryEntryCount: number;
  readonly m258NetworkEffect: {
    readonly totalQueries: number;
    readonly exactHits: number;
    readonly nearestHits: number;
    readonly coldFallbacks: number;
    readonly reverifiedAccepted: number;
  };
  readonly classRecords: readonly CrossWorkbenchTransferRecord[];
  readonly allClassesWarmTransferReverified: boolean;
  readonly allClassesWarmCheaperThanCold: boolean;
  readonly allClassesLiftStrictlyIncreasing: boolean;
  readonly meanLiftAtMaxReuseCount: number;
  readonly outOfDistributionFallbackProbe: OutOfDistributionFallbackProbe;
  readonly tamperedTransferProbes: readonly TamperedTransferProbe[];
  readonly allTamperedTransferProbesFailClosed: boolean;
  readonly honestTransferControlProbe: TamperedTransferProbe;
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly source: string;
  };
  readonly blackwellPosture: {
    readonly role: "REFERENCE_ENVELOPE_ONLY";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly fabricatedHardwareNumbers: false;
    readonly measuredBlackwellMetrics: null;
  };
  readonly commercialPosture: {
    readonly coreMetric: "Verified useful outcomes / Total compute cost";
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly substrate: "CPU_LIVE";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: string;
  readonly transferManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly upstreamLiveMs: number;
    readonly discoveryLiveMs: number;
    readonly totalMs: number;
    readonly discoveryEvaluations: number;
    readonly note: string;
  };
}

function liftStrictlyIncreasing(curve: readonly AmortizationPoint[]): boolean {
  if (curve.length === 0 || curve[0].networkEffectVcLiftRatio !== 1) return false;
  for (let i = 1; i < curve.length; i++) {
    if (!(curve[i].networkEffectVcLiftRatio > curve[i - 1].networkEffectVcLiftRatio)) return false;
  }
  return true;
}

export function runCrossWorkbenchTransferBenchmark(): CrossWorkbenchTransferManifest {
  const wallStart = performance.now();
  const counter: LiveCounter = { liveMs: 0, evaluations: 0 };

  const harness = runProductionExecutionHarness();
  const registryBuild = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation();
  const upstreamLiveMs = performance.now() - wallStart;

  const registry = registryBuild.registry;
  const queries = reuse.manifest.queries;

  const classRecords: CrossWorkbenchTransferRecord[] = [];
  for (const cls of WORKLOAD_CLASSES) {
    const state = CANONICAL_WORKLOAD_SEEDS[cls];
    const query = queries.find(
      (q: CrossWorkbenchQueryResult) => q.workloadClass === cls && q.expectedMatchType === "EXACT_SIGNATURE_HIT",
    );
    if (!query) throw new Error("M258 exact query missing for " + cls);
    const record = lookupByStateSignature(registry, query.targetStateSignatureSha256);
    const stored = record ? record.artifact : null;

    const discovery = stored
      ? computeDiscoveryOverhead(state, stored, counter)
      : computeDiscoveryOverhead(state, { baselinePlan: BASELINE_EXECUTION_PLAN, stepTrace: [] }, counter);

    const baseEval = liveEvaluate(state, BASELINE_EXECUTION_PLAN, counter);
    const warmPlan = stored ? stored.acceptedPlan : BASELINE_EXECUTION_PLAN;
    const warmEval = liveEvaluate(state, warmPlan, counter);
    const reverificationCost =
      baseEval.deterministicCostUnits.verification +
      baseEval.deterministicCostUnits.orchestration +
      warmEval.deterministicCostUnits.verification +
      warmEval.deterministicCostUnits.orchestration;

    const finalJ = stored ? stored.finalJ : query.appliedJ;
    const warmStartJ = query.warmStartJ;
    const registryMatches =
      stored !== null &&
      query.sourceArtifactDigestSha256 !== null &&
      stored.artifactDigestSha256 === query.sourceArtifactDigestSha256;
    const warmAccepted =
      query.reuseDecision === "ACCEPTED_REVERIFIED_WARM_START" &&
      query.appliedPlanSource === "TRANSFERRED_VERIFIED_ARTIFACT";
    const exact =
      stored !== null &&
      stored.exactnessVerified === true &&
      stored.monotoneInvariantHeld === true &&
      query.targetExactnessVerified === true &&
      warmStartJ !== null &&
      roundTo(warmEval.deterministicCostUnits.totalJ, 9) === roundTo(warmStartJ, 9) &&
      warmEval.exactnessVerified === true &&
      registryMatches &&
      discovery.allDiscoveryEvaluationsExact;

    const coldStartRunCost = roundTo(finalJ + discovery.searchOrchestrationOverhead, 9);
    const vou: 0 | 1 = exact && warmAccepted ? 1 : 0;
    const warmTransferRunCost =
      vou === 1 && warmStartJ !== null
        ? roundTo(warmStartJ + reverificationCost, 9)
        : coldStartRunCost;
    const curve = computeAmortizationCurve(coldStartRunCost, warmTransferRunCost, vou);

    const status: TransferStatus = vou === 1 ? "WARM_TRANSFER_REVERIFIED" : warmAccepted ? "REJECTED_FAIL_CLOSED" : "COLD_START_FALLBACK";

    classRecords.push(
      sealRecord({
        workloadClass: cls,
        queryId: query.queryId,
        requester: query.requester,
        matchType: query.matchType,
        reuseDecision: query.reuseDecision,
        appliedPlanSource: query.appliedPlanSource,
        stateSignatureSha256: query.targetStateSignatureSha256,
        registryRecordSealSha256: record ? record.recordSealSha256 : null,
        registryArtifactDigestSha256: stored ? stored.artifactDigestSha256 : null,
        m258SourceArtifactDigestSha256: query.sourceArtifactDigestSha256,
        registryArtifactMatchesM258Source: registryMatches,
        registryExactnessVerified: stored ? stored.exactnessVerified === true : false,
        registryMonotoneInvariantHeld: stored ? stored.monotoneInvariantHeld === true : false,
        targetExactnessVerified: query.targetExactnessVerified,
        exactnessVerified: exact,
        verifiedUsefulOutcomes: vou,
        finalJ,
        warmStartJ,
        discovery,
        reverificationEvaluations: 2,
        reverificationCost: roundTo(reverificationCost, 9),
        coldStartRunCost,
        warmTransferRunCost,
        coldStartVC: vou === 1 && coldStartRunCost > 0 ? roundTo(1 / coldStartRunCost, 15) : 0,
        warmTransferVC: vou === 1 && warmTransferRunCost > 0 ? roundTo(1 / warmTransferRunCost, 15) : 0,
        warmCheaperThanCold: vou === 1 && warmTransferRunCost < coldStartRunCost,
        amortizationCurve: curve,
        transferStatus: status,
        costUnitLabel: COST_UNIT_LABEL,
      }),
    );
  }

  // Out-of-distribution fallback probe (M258 far OOD query).
  const specs = canonicalCrossWorkbenchQueries();
  const oodQuery = queries.find((q) => q.expectedMatchType === "COLD_START_FALLBACK");
  const oodSpec = specs.find((s) => oodQuery && s.queryId === oodQuery.queryId);
  if (!oodQuery || !oodSpec) throw new Error("M258 out-of-distribution query missing");
  const oodCold = runRecursiveCostReduction(oodSpec.targetState);
  counter.liveMs += oodCold.liveCpuRunSummary.totalLiveMs;
  counter.evaluations += oodCold.liveCpuRunSummary.evaluations;
  const oodDiscovery = computeDiscoveryOverhead(oodSpec.targetState, oodCold, counter);
  const oodFinalJ = oodCold.finalJ;
  const oodColdCost = roundTo(oodFinalJ + oodDiscovery.searchOrchestrationOverhead, 9);
  const oodIsFallback =
    oodQuery.matchType === "COLD_START_FALLBACK" &&
    oodQuery.reuseDecision === "COLD_START_FALLBACK" &&
    oodQuery.appliedPlanSource === "COLD_BASELINE_FALLBACK";
  const oodVou: 0 | 1 = oodCold.exactnessVerified && oodQuery.targetExactnessVerified ? 1 : 0;
  // No transfer happened: the warm-transfer path degenerates to the cold-start path.
  const oodCurve = computeAmortizationCurve(oodColdCost, oodColdCost, oodVou);
  const oodAllOne = oodCurve.every((p) => p.networkEffectVcLiftRatio === 1);
  const oodProbe: OutOfDistributionFallbackProbe = Object.freeze({
    queryId: oodQuery.queryId,
    workloadClass: oodQuery.workloadClass,
    matchType: oodQuery.matchType,
    reuseDecision: oodQuery.reuseDecision,
    appliedPlanSource: oodQuery.appliedPlanSource,
    targetExactnessVerified: oodQuery.targetExactnessVerified,
    coldStartFinalJ: oodFinalJ,
    searchOrchestrationOverhead: oodDiscovery.searchOrchestrationOverhead,
    coldStartRunCost: oodColdCost,
    warmTransferRunCost: oodColdCost,
    verifiedUsefulOutcomes: oodVou,
    amortizationCurve: oodCurve,
    claimedNetworkEffectVcLiftRatio: oodIsFallback ? 1 : oodCurve[oodCurve.length - 1].networkEffectVcLiftRatio,
    allLiftRatiosEqualOne: oodAllOne,
    zeroFabricatedReuseLift: oodIsFallback && oodAllOne,
  });

  // Tampered / unverified transfer probes on the matrix-mult exact source.
  const mmSource = harness.artifacts.find((a) => a.workloadClass === "matrix-mult");
  if (!mmSource) throw new Error("M253 matrix-mult artifact missing");
  const mmTarget = CANONICAL_WORKLOAD_SEEDS["matrix-mult"];
  const tampered: TamperedTransferProbe[] = [
    runTamperedTransferProbe("TP1-unverified-source", mmTarget, mmSource, "UNVERIFIED_SOURCE"),
    runTamperedTransferProbe("TP2-seal-mismatch", mmTarget, mmSource, "SEAL_MISMATCH"),
    runTamperedTransferProbe("TP3-target-exactness-failure", mmTarget, mmSource, "EXACTNESS_FAILURE"),
    runTamperedTransferProbe("TP4-regressive-warm-start", mmTarget, mmSource, "REGRESSIVE_WARM_START"),
  ];
  const control = runTamperedTransferProbe("TP0-honest-control", mmTarget, mmSource, null);

  const maxN = REUSE_COUNTS[REUSE_COUNTS.length - 1];
  const liftsAtMax = classRecords.map((r) => {
    const p = r.amortizationCurve.find((c) => c.reuseCountN === maxN);
    return p ? p.networkEffectVcLiftRatio : 0;
  });

  const body = {
    schemaVersion: M266_SCHEMA_VERSION,
    contract: M266_CONTRACT,
    milestone: M266_MILESTONE,
    firstVertical: M266_FIRST_VERTICAL,
    sequence: M266_SEQUENCE,
    substrate: "CPU_LIVE" as const,
    vcFormula: VC_FORMULA,
    costUnitLabel: COST_UNIT_LABEL,
    reuseCounts: REUSE_COUNTS,
    upstreamAnchors: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m257RegistryManifestSha256: registryBuild.manifest.registryManifestSha256,
      m258ReuseManifestSha256: reuse.manifest.reuseManifestSha256,
      m257UpstreamM253HarnessManifestSha256: registryBuild.manifest.upstream.m253HarnessManifestSha256,
      m258UpstreamM253HarnessManifestSha256: reuse.manifest.upstream.m253HarnessManifestSha256,
      upstreamM253AnchorsConsistent:
        registryBuild.manifest.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        reuse.manifest.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256,
    }),
    registryEntryCount: registryBuild.manifest.entryCount,
    m258NetworkEffect: Object.freeze({
      totalQueries: reuse.manifest.networkEffect.totalQueries,
      exactHits: reuse.manifest.networkEffect.exactHits,
      nearestHits: reuse.manifest.networkEffect.nearestHits,
      coldFallbacks: reuse.manifest.networkEffect.coldFallbacks,
      reverifiedAccepted: reuse.manifest.networkEffect.reverifiedAccepted,
    }),
    classRecords: Object.freeze(classRecords),
    allClassesWarmTransferReverified: classRecords.every((r) => r.transferStatus === "WARM_TRANSFER_REVERIFIED"),
    allClassesWarmCheaperThanCold: classRecords.every((r) => r.warmCheaperThanCold),
    allClassesLiftStrictlyIncreasing: classRecords.every((r) => liftStrictlyIncreasing(r.amortizationCurve)),
    meanLiftAtMaxReuseCount: roundTo(liftsAtMax.reduce((s, v) => s + v, 0) / Math.max(1, liftsAtMax.length), 12),
    outOfDistributionFallbackProbe: oodProbe,
    tamperedTransferProbes: Object.freeze(tampered),
    allTamperedTransferProbesFailClosed: tampered.every((p) => p.failClosed),
    honestTransferControlProbe: control,
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      source: "M232_M242_RECURSIVE_RESIDUAL_VIRTUAL_CHIP",
    }),
    blackwellPosture: Object.freeze({
      role: "REFERENCE_ENVELOPE_ONLY" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M266_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M266_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    transferManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      upstreamLiveMs: roundTo(upstreamLiveMs, 3),
      discoveryLiveMs: roundTo(counter.liveMs, 3),
      totalMs: roundTo(upstreamLiveMs + counter.liveMs, 3),
      discoveryEvaluations: counter.evaluations,
      note: "Live host CPU wall-clock telemetry; excluded from transferManifestSha256.",
    }),
  });
}

export function verifyTransferManifestSeal(manifest: CrossWorkbenchTransferManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.transferManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.transferManifestSha256;
}

export function verifyTransferRecordSeal(record: CrossWorkbenchTransferRecord): boolean {
  const rest: Record<string, unknown> = { ...record };
  delete rest.transferRecordSha256;
  return hashOf(rest) === record.transferRecordSha256;
}
