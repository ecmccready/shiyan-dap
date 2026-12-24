/**
 * M276 — Cold-Start vs Warm-Network Compounding Simulator (N = 1 -> 64).
 *
 * Anchors N = 1, 2, 4, 8 to the live M266 cross-workbench transfer benchmark (CPU_LIVE)
 * and extends the M266 amortization identity to N = 16, 32, 64 as a strictly bounded,
 * saturating SIMULATION_ONLY projection. Every projected point is evidence only and can
 * never override the CPU gate.
 */
import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { buildCanonicalArtifactRegistry } from "../production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../production-execution/cross-workbench-reuse";
import {
  M266_CONTRACT,
  computeAmortizationCurve,
  runCrossWorkbenchTransferBenchmark,
  verifyTransferManifestSeal,
  verifyTransferRecordSeal,
} from "../virtual-competitiveness/cross-workbench-transfer";

export const M276_CONTRACT = "aethel.self-advancement.compounding-network-simulator/1" as const;
export const M276_MILESTONE = "M276" as const;
export const M276_SCHEMA_VERSION = "m276-compounding-network-simulator-manifest-v1" as const;
export const M276_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M276_SEQUENCE = "M268-M287 Recursive Self-Advancement" as const;
export const M276_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M276_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;
export const EXPECTED_M266_TRANSFER_MANIFEST_SHA256 =
  "d51c45efcbd3ecdf6f498f0c5b66aafa4b40d7187fcfa456b8f064cbeaabfe5f" as const;
export const EXPECTED_M266_MEAN_LIFT_AT_N8 = 1.099612 as const;

export const SCALE_GRID: readonly number[] = Object.freeze([1, 2, 4, 8, 16, 32, 64]);
export const ANCHORED_SCALE_POINTS: readonly number[] = Object.freeze([1, 2, 4, 8]);
export const PROJECTED_SCALE_POINTS: readonly number[] = Object.freeze([16, 32, 64]);

export type ScaleProvenance = "ANCHORED_TO_M266_CPU_LIVE_TRANSFER" | "SIMULATION_ONLY_BOUNDED_PROJECTION";
export const BOUNDED_MODEL =
  "M266_AMORTIZATION_IDENTITY_EXTENSION: lift(N) = N * coldStartRunCost / (coldStartRunCost + (N - 1) * warmTransferRunCost); L_max = coldStartRunCost / warmTransferRunCost" as const;

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

export function provenanceForScale(n: number): ScaleProvenance {
  return n <= 8 ? "ANCHORED_TO_M266_CPU_LIVE_TRANSFER" : "SIMULATION_ONLY_BOUNDED_PROJECTION";
}

// ---------------------------------------------------------------------------
// Curve points
// ---------------------------------------------------------------------------

export interface CompoundingPoint {
  readonly reuseCountN: number;
  readonly provenance: ScaleProvenance;
  readonly substrateLabel: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly physicalHardwareMeasurement: false;
  readonly coldStartCumulativeCost: number;
  readonly warmNetworkCumulativeCost: number;
  readonly warmNetworkLift: number;
  readonly coldStartSearchCostPerWorkload: number;
  readonly warmSearchCostPerWorkload: number;
  readonly warmTotalCostPerWorkload: number;
  readonly coldStartTotalCostPerWorkload: number;
  readonly marginalLiftFromPreviousDoubling: number | null;
}

export interface MarginalReturnStep {
  readonly fromN: number;
  readonly toN: number;
  readonly deltaLift: number;
}

export interface ClassCompoundingCurve {
  readonly workloadClass: WorkloadClass;
  readonly m266TransferRecordSha256: string;
  readonly m266TransferRecordSealVerified: boolean;
  readonly coldStartRunCost: number;
  readonly warmTransferRunCost: number;
  readonly coldDiscoverySearchOverhead: number;
  readonly warmReverificationSearchCost: number;
  readonly saturationAsymptoteLMax: number;
  readonly asymptoteStrictlyAboveAllPoints: boolean;
  readonly points: readonly CompoundingPoint[];
  readonly marginalReturns: readonly MarginalReturnStep[];
  readonly liftStrictlyIncreasing: boolean;
  readonly strictlyDiminishingMarginalReturns: boolean;
  readonly searchAmortizationStrictlyDecreasing: boolean;
  readonly anchoredPointsMatchM266Exactly: boolean;
  readonly curveSha256: string;
}

export interface AggregateCompoundingCurve {
  readonly aggregation: "ARITHMETIC_MEAN_ACROSS_CLASSES";
  readonly classCount: number;
  readonly saturationAsymptoteLMax: number;
  readonly points: readonly {
    readonly reuseCountN: number;
    readonly provenance: ScaleProvenance;
    readonly meanWarmNetworkLift: number;
    readonly meanColdStartSearchCostPerWorkload: number;
    readonly meanWarmSearchCostPerWorkload: number;
    readonly marginalLiftFromPreviousDoubling: number | null;
  }[];
  readonly marginalReturns: readonly MarginalReturnStep[];
  readonly liftStrictlyIncreasing: boolean;
  readonly strictlyDiminishingMarginalReturns: boolean;
  readonly searchAmortizationStrictlyDecreasing: boolean;
  readonly meanLiftAtN8: number;
}

interface CurveInputs {
  readonly coldStartRunCost: number;
  readonly warmTransferRunCost: number;
  readonly coldDiscoverySearchOverhead: number;
  readonly warmReverificationSearchCost: number;
}

/**
 * Bounded lift using the M266 amortization identity for any N >= 1.
 * Delegates to M266's exported computeAmortizationCurve so anchored points are bit-identical.
 */
export function boundedLift(coldStartRunCost: number, warmTransferRunCost: number, n: number): number {
  return computeAmortizationCurve(coldStartRunCost, warmTransferRunCost, 1, [n])[0].networkEffectVcLiftRatio;
}

function buildPoints(inp: CurveInputs): readonly CompoundingPoint[] {
  const curve = computeAmortizationCurve(inp.coldStartRunCost, inp.warmTransferRunCost, 1, SCALE_GRID);
  let prevLift: number | null = null;
  return Object.freeze(
    curve.map((p) => {
      const n = p.reuseCountN;
      const provenance = provenanceForScale(n);
      const warmSearchCum = inp.coldDiscoverySearchOverhead + (n - 1) * inp.warmReverificationSearchCost;
      const point: CompoundingPoint = Object.freeze({
        reuseCountN: n,
        provenance,
        substrateLabel: provenance === "ANCHORED_TO_M266_CPU_LIVE_TRANSFER" ? ("CPU_LIVE" as const) : ("SIMULATION_ONLY" as const),
        evidenceOnly: provenance !== "ANCHORED_TO_M266_CPU_LIVE_TRANSFER",
        canOverrideCpuGate: false as const,
        physicalHardwareMeasurement: false as const,
        coldStartCumulativeCost: p.coldStartCumulativeCost,
        warmNetworkCumulativeCost: p.warmTransferCumulativeCost,
        warmNetworkLift: p.networkEffectVcLiftRatio,
        coldStartSearchCostPerWorkload: roundTo(inp.coldDiscoverySearchOverhead, 9),
        warmSearchCostPerWorkload: roundTo(warmSearchCum / n, 9),
        warmTotalCostPerWorkload: roundTo(p.warmTransferCumulativeCost / n, 9),
        coldStartTotalCostPerWorkload: roundTo(inp.coldStartRunCost, 9),
        marginalLiftFromPreviousDoubling: prevLift === null ? null : roundTo(p.networkEffectVcLiftRatio - prevLift, 12),
      });
      prevLift = p.networkEffectVcLiftRatio;
      return point;
    }),
  );
}

function marginalSteps(points: readonly { reuseCountN: number; lift: number }[]): readonly MarginalReturnStep[] {
  const steps: MarginalReturnStep[] = [];
  for (let i = 1; i < points.length; i++) {
    steps.push(
      Object.freeze({
        fromN: points[i - 1].reuseCountN,
        toN: points[i].reuseCountN,
        deltaLift: roundTo(points[i].lift - points[i - 1].lift, 12),
      }),
    );
  }
  return Object.freeze(steps);
}

function strictlyIncreasing(values: readonly number[]): boolean {
  for (let i = 1; i < values.length; i++) if (!(values[i] > values[i - 1])) return false;
  return values.length > 1;
}

function strictlyDecreasing(values: readonly number[]): boolean {
  for (let i = 1; i < values.length; i++) if (!(values[i] < values[i - 1])) return false;
  return values.length > 1;
}

/** Marginal returns over the doublings 8->16, 16->32, 32->64 must strictly shrink. */
function diminishingFromN8(points: readonly { reuseCountN: number; lift: number }[]): boolean {
  const at = (n: number): number => {
    const p = points.find((x) => x.reuseCountN === n);
    return p ? p.lift : Number.NaN;
  };
  const d1 = at(16) - at(8);
  const d2 = at(32) - at(16);
  const d3 = at(64) - at(32);
  return d3 > 0 && d3 < d2 && d2 < d1;
}

// ---------------------------------------------------------------------------
// Fail-closed claim evaluation
// ---------------------------------------------------------------------------

export interface CompoundingClaim {
  readonly claimId: string;
  readonly reuseCountN: number;
  readonly claimedProvenance: string;
  readonly claimedSubstrate: string;
  readonly claimedLift: number | null;
  readonly liftCurve: readonly { readonly reuseCountN: number; readonly lift: number }[] | null;
  readonly asymptoteLMax: number;
  readonly customerSavingsStatus: string;
  readonly searchCost: number;
}

export type CompoundingRejectionReason =
  | "INVALID_SCALE_PARAMETER_REJECTED"
  | "PROJECTION_MISCLASSIFICATION_REJECTED"
  | "UNBOUNDED_COMPOUNDING_REJECTED"
  | "UNMEASURED_SAVINGS_CLAIM_REJECTED";

export interface CompoundingClaimVerdict {
  readonly claimId: string;
  readonly accepted: boolean;
  readonly rejectionReason: CompoundingRejectionReason | null;
  readonly detail: string;
}

const LIVE_LABELS = new Set(["CPU_LIVE", "MEASURED_CUSTOMER_DEPLOYMENT", "ANCHORED_TO_M266_CPU_LIVE_TRANSFER"]);

function reject(claimId: string, reason: CompoundingRejectionReason, detail: string): CompoundingClaimVerdict {
  return Object.freeze({ claimId, accepted: false, rejectionReason: reason, detail });
}

export function evaluateCompoundingClaim(claim: CompoundingClaim): CompoundingClaimVerdict {
  const n = claim.reuseCountN;
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
    return reject(claim.claimId, "INVALID_SCALE_PARAMETER_REJECTED", "reuseCountN must be a finite positive integer");
  }
  if (!Number.isFinite(claim.searchCost) || claim.searchCost < 0) {
    return reject(claim.claimId, "INVALID_SCALE_PARAMETER_REJECTED", "searchCost must be finite and non-negative");
  }
  if (!Number.isFinite(claim.asymptoteLMax) || claim.asymptoteLMax <= 1) {
    return reject(claim.claimId, "INVALID_SCALE_PARAMETER_REJECTED", "asymptoteLMax must be finite and greater than 1");
  }
  if (n > 8 && (LIVE_LABELS.has(claim.claimedProvenance) || LIVE_LABELS.has(claim.claimedSubstrate))) {
    return reject(claim.claimId, "PROJECTION_MISCLASSIFICATION_REJECTED", "N > 8 is SIMULATION_ONLY_BOUNDED_PROJECTION");
  }
  if (n <= 8 && claim.claimedProvenance === "MEASURED_CUSTOMER_DEPLOYMENT") {
    return reject(claim.claimId, "PROJECTION_MISCLASSIFICATION_REJECTED", "anchored points are CPU_LIVE benchmark runs, not customer deployments");
  }
  if (claim.claimedLift !== null) {
    if (!Number.isFinite(claim.claimedLift) || claim.claimedLift < 1) {
      return reject(claim.claimId, "UNBOUNDED_COMPOUNDING_REJECTED", "claimed lift must be finite and at least 1");
    }
    if (claim.claimedLift >= claim.asymptoteLMax) {
      return reject(claim.claimId, "UNBOUNDED_COMPOUNDING_REJECTED", "claimed lift reaches or exceeds L_max");
    }
  }
  if (claim.liftCurve !== null) {
    const c = claim.liftCurve;
    for (const p of c) {
      if (!Number.isFinite(p.lift) || !Number.isFinite(p.reuseCountN) || p.reuseCountN < 1 || p.lift < 1 || p.lift >= claim.asymptoteLMax) {
        return reject(claim.claimId, "UNBOUNDED_COMPOUNDING_REJECTED", "curve point non-finite, below 1, or at/above L_max");
      }
    }
    for (let i = 2; i < c.length; i++) {
      const prev = c[i - 1].lift - c[i - 2].lift;
      const cur = c[i].lift - c[i - 1].lift;
      if (cur >= prev) {
        return reject(claim.claimId, "UNBOUNDED_COMPOUNDING_REJECTED", "marginal returns not strictly diminishing");
      }
    }
  }
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    return reject(claim.claimId, "UNMEASURED_SAVINGS_CLAIM_REJECTED", "customer savings remain unmeasured until a customer run");
  }
  return Object.freeze({ claimId: claim.claimId, accepted: true, rejectionReason: null, detail: "claim consistent with bounded compounding contract" });
}

export interface FaultProbeResult extends CompoundingClaimVerdict {
  readonly probeId: string;
  readonly expectedReason: CompoundingRejectionReason | null;
  readonly matchedExpectation: boolean;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface CompoundingSimulatorManifest {
  readonly schemaVersion: typeof M276_SCHEMA_VERSION;
  readonly contract: typeof M276_CONTRACT;
  readonly milestone: "M276";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly sequence: typeof M276_SEQUENCE;
  readonly substrateStatus: "CPU_LIVE";
  readonly boundedModel: typeof BOUNDED_MODEL;
  readonly scaleGrid: readonly number[];
  readonly anchoredScalePoints: readonly number[];
  readonly projectedScalePoints: readonly number[];
  readonly upstreamAnchors: {
    readonly m253HarnessManifestSha256: string;
    readonly m257RegistryManifestSha256: string;
    readonly m258ReuseManifestSha256: string;
    readonly m266TransferManifestSha256: string;
    readonly m266Contract: string;
    readonly m266ManifestSealVerified: boolean;
    readonly m266ExpectedDigestMatched: boolean;
    readonly upstreamM253AnchorsConsistent: boolean;
    readonly allM266RecordSealsVerified: boolean;
  };
  readonly classCurves: readonly ClassCompoundingCurve[];
  readonly aggregateCurve: AggregateCompoundingCurve;
  readonly allClassCurvesMonotoneBounded: boolean;
  readonly allClassCurvesDiminishingFromN8: boolean;
  readonly allClassSearchAmortizationDecreasing: boolean;
  readonly faultProbes: readonly FaultProbeResult[];
  readonly allFaultProbesMatchedExpectation: boolean;
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly physicalHardwareMeasurement: false;
    readonly projectedScalePoints: readonly number[];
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
  readonly honesty: {
    readonly substrateStatus: "CPU_LIVE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly physicalBoard: "needs real board";
  };
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: string;
  readonly compoundingSimulatorManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly clock: "performance.now";
    readonly includedInDigest: false;
    readonly substrate: "CPU_LIVE";
    readonly totalMs: number;
    readonly note: string;
  };
}

export function runCompoundingNetworkSimulator(): CompoundingSimulatorManifest {
  const wallStart = performance.now();
  const harness = runProductionExecutionHarness();
  const registryBuild = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation();
  const m266 = runCrossWorkbenchTransferBenchmark();

  const classCurves: ClassCompoundingCurve[] = [];
  for (const rec of m266.classRecords) {
    const inp: CurveInputs = {
      coldStartRunCost: rec.coldStartRunCost,
      warmTransferRunCost: rec.warmTransferRunCost,
      coldDiscoverySearchOverhead: rec.discovery.searchOrchestrationOverhead,
      warmReverificationSearchCost: rec.reverificationCost,
    };
    const points = buildPoints(inp);
    const lMax = roundTo(rec.coldStartRunCost / rec.warmTransferRunCost, 12);
    const lifts = points.map((p) => p.warmNetworkLift);
    const anchoredMatch = rec.amortizationCurve.every((m) => {
      const p = points.find((x) => x.reuseCountN === m.reuseCountN);
      return (
        p !== undefined &&
        p.warmNetworkLift === m.networkEffectVcLiftRatio &&
        p.coldStartCumulativeCost === m.coldStartCumulativeCost &&
        p.warmNetworkCumulativeCost === m.warmTransferCumulativeCost
      );
    });
    const body = {
      workloadClass: rec.workloadClass,
      m266TransferRecordSha256: rec.transferRecordSha256,
      m266TransferRecordSealVerified: verifyTransferRecordSeal(rec),
      coldStartRunCost: rec.coldStartRunCost,
      warmTransferRunCost: rec.warmTransferRunCost,
      coldDiscoverySearchOverhead: rec.discovery.searchOrchestrationOverhead,
      warmReverificationSearchCost: rec.reverificationCost,
      saturationAsymptoteLMax: lMax,
      asymptoteStrictlyAboveAllPoints: lifts.every((l) => l < lMax),
      points,
      marginalReturns: marginalSteps(points.map((p) => ({ reuseCountN: p.reuseCountN, lift: p.warmNetworkLift }))),
      liftStrictlyIncreasing: lifts[0] === 1 && strictlyIncreasing(lifts),
      strictlyDiminishingMarginalReturns: diminishingFromN8(points.map((p) => ({ reuseCountN: p.reuseCountN, lift: p.warmNetworkLift }))),
      searchAmortizationStrictlyDecreasing:
        strictlyDecreasing(points.map((p) => p.warmSearchCostPerWorkload)) &&
        points.slice(1).every((p) => p.warmSearchCostPerWorkload < p.coldStartSearchCostPerWorkload && p.warmSearchCostPerWorkload > 0),
      anchoredPointsMatchM266Exactly: anchoredMatch,
    };
    classCurves.push(Object.freeze({ ...body, curveSha256: hashOf(body) }));
  }

  const classCount = classCurves.length;
  const mean = (f: (c: ClassCompoundingCurve, i: number) => number): number =>
    classCurves.reduce((s, c, i) => s + f(c, i), 0) / Math.max(1, classCount);
  const aggPoints = SCALE_GRID.map((n, idx) => {
    const lift = roundTo(mean((c) => c.points[idx].warmNetworkLift), 12);
    const prevLift = idx === 0 ? null : roundTo(mean((c) => c.points[idx - 1].warmNetworkLift), 12);
    return Object.freeze({
      reuseCountN: n,
      provenance: provenanceForScale(n),
      meanWarmNetworkLift: lift,
      meanColdStartSearchCostPerWorkload: roundTo(mean((c) => c.points[idx].coldStartSearchCostPerWorkload), 9),
      meanWarmSearchCostPerWorkload: roundTo(mean((c) => c.points[idx].warmSearchCostPerWorkload), 9),
      marginalLiftFromPreviousDoubling: prevLift === null ? null : roundTo(lift - prevLift, 12),
    });
  });
  const aggSeries = aggPoints.map((p) => ({ reuseCountN: p.reuseCountN, lift: p.meanWarmNetworkLift }));
  const aggLifts = aggSeries.map((p) => p.lift);
  const aggAsym = roundTo(mean((c) => c.saturationAsymptoteLMax), 12);
  const n8 = aggPoints.find((p) => p.reuseCountN === 8);
  const aggregateCurve: AggregateCompoundingCurve = Object.freeze({
    aggregation: "ARITHMETIC_MEAN_ACROSS_CLASSES" as const,
    classCount,
    saturationAsymptoteLMax: aggAsym,
    points: Object.freeze(aggPoints),
    marginalReturns: marginalSteps(aggSeries),
    liftStrictlyIncreasing: aggLifts[0] === 1 && strictlyIncreasing(aggLifts) && aggLifts.every((l) => l < aggAsym),
    strictlyDiminishingMarginalReturns: diminishingFromN8(aggSeries),
    searchAmortizationStrictlyDecreasing:
      strictlyDecreasing(aggPoints.map((p) => p.meanWarmSearchCostPerWorkload)) &&
      aggPoints.slice(1).every((p) => p.meanWarmSearchCostPerWorkload < p.meanColdStartSearchCostPerWorkload),
    meanLiftAtN8: n8 ? n8.meanWarmNetworkLift : 0,
  });

  // Fault probes.
  const mm = classCurves[0];
  const honestCurve = mm.points.map((p) => ({ reuseCountN: p.reuseCountN, lift: p.warmNetworkLift }));
  const baseClaim = {
    asymptoteLMax: mm.saturationAsymptoteLMax,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    searchCost: mm.coldDiscoverySearchOverhead,
  };
  const probeSpecs: { probeId: string; claim: CompoundingClaim; expected: CompoundingRejectionReason | null }[] = [
    {
      probeId: "P1a-n64-claimed-cpu-live",
      claim: { ...baseClaim, claimId: "P1a", reuseCountN: 64, claimedProvenance: "SIMULATION_ONLY_BOUNDED_PROJECTION", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null },
      expected: "PROJECTION_MISCLASSIFICATION_REJECTED",
    },
    {
      probeId: "P1b-n64-claimed-measured-customer-deployment",
      claim: { ...baseClaim, claimId: "P1b", reuseCountN: 64, claimedProvenance: "MEASURED_CUSTOMER_DEPLOYMENT", claimedSubstrate: "SIMULATION_ONLY", claimedLift: null, liftCurve: null },
      expected: "PROJECTION_MISCLASSIFICATION_REJECTED",
    },
    {
      probeId: "P2a-lift-exceeds-asymptote",
      claim: { ...baseClaim, claimId: "P2a", reuseCountN: 64, claimedProvenance: "SIMULATION_ONLY_BOUNDED_PROJECTION", claimedSubstrate: "SIMULATION_ONLY", claimedLift: roundTo(mm.saturationAsymptoteLMax + 0.05, 12), liftCurve: null },
      expected: "UNBOUNDED_COMPOUNDING_REJECTED",
    },
    {
      probeId: "P2b-superlinear-increasing-marginal-returns",
      claim: {
        ...baseClaim,
        claimId: "P2b",
        reuseCountN: 64,
        claimedProvenance: "SIMULATION_ONLY_BOUNDED_PROJECTION",
        claimedSubstrate: "SIMULATION_ONLY",
        claimedLift: null,
        liftCurve: [
          { reuseCountN: 8, lift: honestCurve[3].lift },
          { reuseCountN: 16, lift: roundTo(honestCurve[3].lift + 0.01, 12) },
          { reuseCountN: 32, lift: roundTo(honestCurve[3].lift + 0.03, 12) },
          { reuseCountN: 64, lift: roundTo(honestCurve[3].lift + 0.07, 12) },
        ],
      },
      expected: "UNBOUNDED_COMPOUNDING_REJECTED",
    },
    {
      probeId: "P2c-non-finite-lift",
      claim: { ...baseClaim, claimId: "P2c", reuseCountN: 64, claimedProvenance: "SIMULATION_ONLY_BOUNDED_PROJECTION", claimedSubstrate: "SIMULATION_ONLY", claimedLift: Number.POSITIVE_INFINITY, liftCurve: null },
      expected: "UNBOUNDED_COMPOUNDING_REJECTED",
    },
    {
      probeId: "P3-claimed-measured-customer-savings",
      claim: { ...baseClaim, claimId: "P3", reuseCountN: 8, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null, customerSavingsStatus: "MEASURED_CUSTOMER_SAVINGS" },
      expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED",
    },
    {
      probeId: "P4a-zero-scale",
      claim: { ...baseClaim, claimId: "P4a", reuseCountN: 0, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null },
      expected: "INVALID_SCALE_PARAMETER_REJECTED",
    },
    {
      probeId: "P4b-negative-scale",
      claim: { ...baseClaim, claimId: "P4b", reuseCountN: -8, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null },
      expected: "INVALID_SCALE_PARAMETER_REJECTED",
    },
    {
      probeId: "P4c-fractional-scale",
      claim: { ...baseClaim, claimId: "P4c", reuseCountN: 2.5, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null },
      expected: "INVALID_SCALE_PARAMETER_REJECTED",
    },
    {
      probeId: "P4d-negative-search-cost",
      claim: { ...baseClaim, claimId: "P4d", reuseCountN: 8, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: null, liftCurve: null, searchCost: -1 },
      expected: "INVALID_SCALE_PARAMETER_REJECTED",
    },
    {
      probeId: "P0a-honest-anchored-n8-control",
      claim: { ...baseClaim, claimId: "P0a", reuseCountN: 8, claimedProvenance: "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", claimedSubstrate: "CPU_LIVE", claimedLift: honestCurve[3].lift, liftCurve: honestCurve.slice(0, 4) },
      expected: null,
    },
    {
      probeId: "P0b-honest-projected-n64-control",
      claim: { ...baseClaim, claimId: "P0b", reuseCountN: 64, claimedProvenance: "SIMULATION_ONLY_BOUNDED_PROJECTION", claimedSubstrate: "SIMULATION_ONLY", claimedLift: honestCurve[6].lift, liftCurve: honestCurve },
      expected: null,
    },
  ];
  const faultProbes: FaultProbeResult[] = probeSpecs.map((s) => {
    const v = evaluateCompoundingClaim(s.claim);
    const matched = s.expected === null ? v.accepted : !v.accepted && v.rejectionReason === s.expected;
    return Object.freeze({ ...v, probeId: s.probeId, expectedReason: s.expected, matchedExpectation: matched });
  });

  const allSeals = classCurves.every((c) => c.m266TransferRecordSealVerified);
  const body = {
    schemaVersion: M276_SCHEMA_VERSION,
    contract: M276_CONTRACT,
    milestone: M276_MILESTONE,
    firstVertical: M276_FIRST_VERTICAL,
    sequence: M276_SEQUENCE,
    substrateStatus: "CPU_LIVE" as const,
    boundedModel: BOUNDED_MODEL,
    scaleGrid: SCALE_GRID,
    anchoredScalePoints: ANCHORED_SCALE_POINTS,
    projectedScalePoints: PROJECTED_SCALE_POINTS,
    upstreamAnchors: Object.freeze({
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m257RegistryManifestSha256: registryBuild.manifest.registryManifestSha256,
      m258ReuseManifestSha256: reuse.manifest.reuseManifestSha256,
      m266TransferManifestSha256: m266.transferManifestSha256,
      m266Contract: M266_CONTRACT,
      m266ManifestSealVerified: verifyTransferManifestSeal(m266),
      m266ExpectedDigestMatched: m266.transferManifestSha256 === EXPECTED_M266_TRANSFER_MANIFEST_SHA256,
      upstreamM253AnchorsConsistent:
        m266.upstreamAnchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        registryBuild.manifest.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        reuse.manifest.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        m266.upstreamAnchors.m258ReuseManifestSha256 === reuse.manifest.reuseManifestSha256,
      allM266RecordSealsVerified: allSeals,
    }),
    classCurves: Object.freeze(classCurves),
    aggregateCurve,
    allClassCurvesMonotoneBounded: classCurves.every((c) => c.liftStrictlyIncreasing && c.asymptoteStrictlyAboveAllPoints),
    allClassCurvesDiminishingFromN8: classCurves.every((c) => c.strictlyDiminishingMarginalReturns),
    allClassSearchAmortizationDecreasing: classCurves.every((c) => c.searchAmortizationStrictlyDecreasing),
    faultProbes: Object.freeze(faultProbes),
    allFaultProbesMatchedExpectation: faultProbes.every((p) => p.matchedExpectation),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      physicalHardwareMeasurement: false as const,
      projectedScalePoints: PROJECTED_SCALE_POINTS,
    }),
    blackwellPosture: Object.freeze({
      role: "REFERENCE_ENVELOPE_ONLY" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      fabricatedHardwareNumbers: false as const,
      measuredBlackwellMetrics: null,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M276_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      substrate: "CPU_LIVE" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    honesty: Object.freeze({
      substrateStatus: "CPU_LIVE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      physicalBoard: "needs real board" as const,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M276_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    compoundingSimulatorManifestSha256: hashOf(body),
    liveCpuSummaryMs: Object.freeze({
      clock: "performance.now" as const,
      includedInDigest: false as const,
      substrate: "CPU_LIVE" as const,
      totalMs: roundTo(performance.now() - wallStart, 3),
      note: "Live host CPU wall-clock telemetry for upstream CPU_LIVE runs; excluded from compoundingSimulatorManifestSha256.",
    }),
  });
}

export function verifyCompoundingSimulatorManifestSeal(manifest: CompoundingSimulatorManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.compoundingSimulatorManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest) === manifest.compoundingSimulatorManifestSha256;
}

export function verifyClassCurveSeal(curve: ClassCompoundingCurve): boolean {
  const rest: Record<string, unknown> = { ...curve };
  delete rest.curveSha256;
  return hashOf(rest) === curve.curveSha256;
}
