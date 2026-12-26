import {
  EVAL_CLASS_IDS,
  M473_CONTRACT,
  M473_HONESTY_FOOTER,
  M473_HONESTY_MARKERS,
  M473_PASS,
  M473_SEQUENCE,
  SHA256_HEX_RE,
  buildM473EvalSpecPack,
  canonicalSha256,
  isPlainRecord,
  round12,
  verifyHonestyMarkers,
  verifyM473EvalSpecPack,
  type EvalClassId,
  type EvalHonestyMarkers,
  type M473EvalSpecPack,
} from "./m473-eval-spec";
import {
  M434_CONTRACT,
  runM434ThreeWayAccuracyBenchmark,
} from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import {
  M435_CONTRACT,
  runM435SecantModulusRankBenchmark,
} from "../equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import {
  M413_CONTRACT,
  buildM413VirtualGpuMetricPlaneManifest,
} from "../virtual-gpu-trajectory/m413-virtual-gpu-metric-plane";

export const M474_CONTRACT = "aethel.aethel-asset.m474-self-contained-eval-runner/1" as const;
export const M474_MILESTONE = "M474" as const;
export const M474_PR_POSITION = "Pass 2, PR 2 of 5" as const;

export type EvalClassPromotion = "PROMOTED" | "NOT_PROMOTED";

export interface FiveTermValueBreakdown {
  readonly projectionMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly verifiedUsefulComputationUnits: number;
  readonly computeTerm: number;
  readonly memoryTerm: number;
  readonly networkTerm: number;
  readonly coordinationTerm: number;
  readonly overheadTerm: number;
  readonly totalCostDenominator: number;
  readonly valueScore: number;
}

export interface EvalClassResult {
  readonly classId: EvalClassId;
  readonly substrate: "CPU_LIVE";
  readonly heldOutCount: number;
  readonly equivalentLinearRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly maxAllowedRmse: number;
  readonly meetsRmseThreshold: boolean;
  readonly beatsPureLinear: boolean;
  readonly beatsGlobalNonlinear: boolean;
  readonly promotion: EvalClassPromotion;
  readonly dominantVirtualPressure: string;
  readonly virtualRidgeSide: string;
  readonly structuredObservedCostRatio: number;
  readonly fiveTermValue: FiveTermValueBreakdown;
  readonly classResultSha256: string;
}

export interface EvalRankSummary {
  readonly substrate: "CPU_LIVE";
  readonly secantHeldOutKendallTau: number;
  readonly pureLinearHeldOutKendallTau: number;
  readonly globalNonlinearHeldOutKendallTau: number;
  readonly secantFullCatalogKendallTau: number;
  readonly heldOutInversionCount: number;
  readonly heldOutPairCount: number;
  readonly heldOutTop1Hit: boolean;
  readonly liveTopStrategyId: string;
  readonly meetsRankThresholds: boolean;
  readonly promotion: EvalClassPromotion;
  readonly rankSummarySha256: string;
}

export interface EvalUpstreamAnchors {
  readonly m473Contract: typeof M473_CONTRACT;
  readonly m473SpecPackSha256: string;
  readonly m434Contract: typeof M434_CONTRACT;
  readonly m434BenchmarkManifestSha256: string;
  readonly m435Contract: typeof M435_CONTRACT;
  readonly m435RankManifestSha256: string;
  readonly m413Contract: typeof M413_CONTRACT;
  readonly m413VirtualGpuMetricPlaneManifestSha256: string;
}

export interface M474EvalRunManifest {
  readonly schemaVersion: "m474-self-contained-eval-run-v1";
  readonly contract: typeof M474_CONTRACT;
  readonly milestone: typeof M474_MILESTONE;
  readonly sequence: typeof M473_SEQUENCE;
  readonly pass: typeof M473_PASS;
  readonly prPosition: typeof M474_PR_POSITION;
  readonly anchors: EvalUpstreamAnchors;
  readonly classResults: readonly EvalClassResult[];
  readonly overallEquivalentLinearRmse: number;
  readonly overallPureLinearRmse: number;
  readonly overallGlobalNonlinearRmse: number;
  readonly overallRmseMeetsThreshold: boolean;
  readonly overallPromotion: EvalClassPromotion;
  readonly rankSummary: EvalRankSummary;
  readonly aggregateFiveTermValueScore: number;
  readonly allExactnessVerified: boolean;
  readonly allThresholdsMet: boolean;
  readonly preservedNonWinDisclosures: readonly string[];
  readonly honesty: EvalHonestyMarkers;
  readonly honestyFooter: typeof M473_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: Readonly<{
    includedInDigest: false;
    executionMs: number;
  }>;
  readonly specInputSha256: string;
  readonly evalOutputSha256: string;
}

export interface M474Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

const PRESERVED_NON_WIN_DISCLOSURES: readonly string[] = Object.freeze([
  "M431 asymptotic regime blender overshot on interconnect-network and llm-inference-runtime; preserved honestly.",
  "M436 tangent step rolled back llm-inference-runtime segment 48->64 (predicted +1.2625 vs live -1.0420).",
  "M438 recursive self() promoted T1-T2 and rolled back T3-T5 cleanly.",
  "M449 out-of-range extrapolation remains NOT_PROMOTED (0.3109 RMSE); held-out wins are within-family interpolation.",
]);

export function sealM474Output(manifest: Omit<M474EvalRunManifest, "evalOutputSha256" | "excludedWallClockTelemetry">): string {
  return canonicalSha256(manifest);
}

let cachedRun: M474EvalRunManifest | null = null;

export function runM474SelfContainedEvalUncached(
  specPack: M473EvalSpecPack = buildM473EvalSpecPack(),
): M474EvalRunManifest {
  const t0 = Date.now();
  const specCheck = verifyM473EvalSpecPack(specPack);
  if (!specCheck.valid) {
    throw new Error("M474: invalid M473 spec pack: " + specCheck.reasons.join(","));
  }

  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const m413 = buildM413VirtualGpuMetricPlaneManifest();

  const perClassById = new Map(m434.perClass.map((c) => [c.scope, c]));
  const vgpuById = new Map(m413.classSummaries.map((c) => [c.classId, c]));

  const classResults: EvalClassResult[] = specPack.classSpecs.map((spec) => {
    const acc = perClassById.get(spec.classId);
    const vgpu = vgpuById.get(spec.classId);
    if (!acc || !vgpu) {
      throw new Error("M474: missing upstream evaluation data for class " + spec.classId);
    }

    const w = spec.fiveTermWeights;
    const b = vgpu.baseline;
    const useful = round12(1 / Math.max(0.05, vgpu.structuredObservedCostRatio));
    const computeTerm = round12(w.compute * (1 - b.virtualWarpOccupancyEfficiencyProxy * 0.5));
    const memoryTerm = round12(w.memory * (0.5 + b.virtualMemoryBandwidthUtilizationProxy * 0.5));
    const networkTerm = round12(w.network * (0.5 + b.virtualCollectiveFabricSaturationProxy * 0.5));
    const coordinationTerm = round12(w.coordination * (0.5 + Math.abs(b.virtualRooflineRidgeDistance)));
    const overheadTerm = round12(w.overhead * (1 - b.virtualSramKvCacheResidencyRatio * 0.3));
    const denom = round12(computeTerm + memoryTerm + networkTerm + coordinationTerm + overheadTerm);
    const valueScore = round12(useful / denom);

    const fiveTermValue: FiveTermValueBreakdown = Object.freeze({
      projectionMode: "SIMULATION_ONLY",
      evidenceOnly: true,
      verifiedUsefulComputationUnits: useful,
      computeTerm,
      memoryTerm,
      networkTerm,
      coordinationTerm,
      overheadTerm,
      totalCostDenominator: denom,
      valueScore,
    });

    const meetsRmseThreshold = acc.equivalentLinearRmse <= spec.maxEquivalentLinearRmse;
    const promotion: EvalClassPromotion =
      acc.promotion === "PROMOTED" && meetsRmseThreshold ? "PROMOTED" : "NOT_PROMOTED";

    const rowBody = {
      classId: spec.classId,
      substrate: "CPU_LIVE" as const,
      heldOutCount: acc.heldOutCount,
      equivalentLinearRmse: round12(acc.equivalentLinearRmse),
      pureLinearRmse: round12(acc.pureLinearRmse),
      globalNonlinearRmse: round12(acc.globalNonlinearRmse),
      maxAllowedRmse: spec.maxEquivalentLinearRmse,
      meetsRmseThreshold,
      beatsPureLinear: acc.equivalentLinearBeatsPureLinear,
      beatsGlobalNonlinear: acc.equivalentLinearBeatsGlobalNonlinear,
      promotion,
      dominantVirtualPressure: vgpu.dominantVirtualPressure,
      virtualRidgeSide: vgpu.virtualRidgeSide,
      structuredObservedCostRatio: round12(vgpu.structuredObservedCostRatio),
      fiveTermValue,
    };

    return Object.freeze({
      ...rowBody,
      classResultSha256: canonicalSha256(rowBody),
    });
  });

  const secantRanker = m435.rankers.find(
    (r) => Math.abs(r.heldOutKendallTauVsLive - m435.comparison.secantKendallTau) < 1e-12,
  );
  if (!secantRanker) {
    throw new Error("M474: could not locate secant ranker in M435 manifest");
  }

  const meetsRankThresholds =
    m435.comparison.secantKendallTau >= specPack.thresholds.minHeldOutKendallTau &&
    secantRanker.fullCatalogKendallTauVsLive >= specPack.thresholds.minFullCatalogKendallTau &&
    secantRanker.heldOutTop1Hit === true &&
    m435.comparison.promotion === "PROMOTED";

  const rankBody = {
    substrate: "CPU_LIVE" as const,
    secantHeldOutKendallTau: round12(m435.comparison.secantKendallTau),
    pureLinearHeldOutKendallTau: round12(m435.comparison.pureLinearKendallTau),
    globalNonlinearHeldOutKendallTau: round12(m435.comparison.globalNonlinearKendallTau),
    secantFullCatalogKendallTau: round12(secantRanker.fullCatalogKendallTauVsLive),
    heldOutInversionCount: secantRanker.heldOutInversionCount,
    heldOutPairCount: secantRanker.heldOutPairCount,
    heldOutTop1Hit: secantRanker.heldOutTop1Hit,
    liveTopStrategyId: m435.liveTopStrategyId,
    meetsRankThresholds,
    promotion: (meetsRankThresholds ? "PROMOTED" : "NOT_PROMOTED") as EvalClassPromotion,
  };

  const rankSummary: EvalRankSummary = Object.freeze({
    ...rankBody,
    rankSummarySha256: canonicalSha256(rankBody),
  });

  const aggregateFiveTermValueScore = round12(
    classResults.reduce((acc, r) => acc + r.fiveTermValue.valueScore, 0) / classResults.length,
  );

  const overallRmseMeetsThreshold =
    m434.overall.equivalentLinearRmse <= specPack.thresholds.maxOverallEquivalentLinearRmse;
  const allExactnessVerified =
    m434.allExactnessVerified && m435.allExactnessVerified && m413.allRowsExactnessVerified;
  const allThresholdsMet =
    overallRmseMeetsThreshold &&
    m434.overall.promotion === "PROMOTED" &&
    classResults.every((r) => r.promotion === "PROMOTED") &&
    meetsRankThresholds &&
    allExactnessVerified;

  const anchors: EvalUpstreamAnchors = Object.freeze({
    m473Contract: M473_CONTRACT,
    m473SpecPackSha256: specPack.specPackSha256,
    m434Contract: M434_CONTRACT,
    m434BenchmarkManifestSha256: m434.m434BenchmarkManifestSha256,
    m435Contract: M435_CONTRACT,
    m435RankManifestSha256: m435.m435RankManifestSha256,
    m413Contract: M413_CONTRACT,
    m413VirtualGpuMetricPlaneManifestSha256: m413.m413VirtualGpuMetricPlaneManifestSha256,
  });

  const body = {
    schemaVersion: "m474-self-contained-eval-run-v1" as const,
    contract: M474_CONTRACT,
    milestone: M474_MILESTONE,
    sequence: M473_SEQUENCE,
    pass: M473_PASS,
    prPosition: M474_PR_POSITION,
    anchors,
    classResults: Object.freeze(classResults),
    overallEquivalentLinearRmse: round12(m434.overall.equivalentLinearRmse),
    overallPureLinearRmse: round12(m434.overall.pureLinearRmse),
    overallGlobalNonlinearRmse: round12(m434.overall.globalNonlinearRmse),
    overallRmseMeetsThreshold,
    overallPromotion: (
      m434.overall.promotion === "PROMOTED" && overallRmseMeetsThreshold ? "PROMOTED" : "NOT_PROMOTED"
    ) as EvalClassPromotion,
    rankSummary,
    aggregateFiveTermValueScore,
    allExactnessVerified,
    allThresholdsMet,
    preservedNonWinDisclosures: PRESERVED_NON_WIN_DISCLOSURES,
    honesty: M473_HONESTY_MARKERS,
    honestyFooter: M473_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
    specInputSha256: specPack.specPackSha256,
  };

  const evalOutputSha256 = sealM474Output(body);
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: Object.freeze({
      includedInDigest: false as const,
      executionMs: Math.max(0, Date.now() - t0),
    }),
    evalOutputSha256,
  });
}

export function runM474SelfContainedEval(): M474EvalRunManifest {
  if (cachedRun === null) {
    cachedRun = runM474SelfContainedEvalUncached();
  }
  return cachedRun;
}

export function verifyM474EvalRun(candidate: unknown): M474Verification {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return { valid: false, reasons: ["NOT_A_RECORD"] };
  }
  if (candidate.contract !== M474_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M474_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.honestyFooter !== M473_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER_MISMATCH");
  reasons.push(...verifyHonestyMarkers(candidate.honesty));

  if (!Array.isArray(candidate.classResults) || candidate.classResults.length !== EVAL_CLASS_IDS.length) {
    reasons.push("CLASS_RESULTS_COUNT_MISMATCH");
  } else {
    for (const row of candidate.classResults) {
      if (!isPlainRecord(row) || typeof row.classResultSha256 !== "string") {
        reasons.push("INVALID_CLASS_RESULT_ROW");
        continue;
      }
      if (row.substrate !== "CPU_LIVE") reasons.push("INVALID_ROW_SUBSTRATE:" + String(row.classId));
      if (!isPlainRecord(row.fiveTermValue) || row.fiveTermValue.projectionMode !== "SIMULATION_ONLY") {
        reasons.push("FIVE_TERM_VALUE_PROJECTION_VIOLATION:" + String(row.classId));
      }
      const rowCopy = { ...row };
      delete rowCopy.classResultSha256;
      if (canonicalSha256(rowCopy) !== row.classResultSha256) {
        reasons.push("CLASS_RESULT_DIGEST_MISMATCH:" + String(row.classId));
      }
    }
  }

  if (!isPlainRecord(candidate.rankSummary) || typeof candidate.rankSummary.rankSummarySha256 !== "string") {
    reasons.push("INVALID_RANK_SUMMARY");
  } else {
    const rankCopy = { ...candidate.rankSummary };
    delete rankCopy.rankSummarySha256;
    if (canonicalSha256(rankCopy) !== candidate.rankSummary.rankSummarySha256) {
      reasons.push("RANK_SUMMARY_DIGEST_MISMATCH");
    }
  }

  const providedSha = candidate.evalOutputSha256;
  if (typeof providedSha !== "string" || !SHA256_HEX_RE.test(providedSha)) {
    reasons.push("INVALID_OUTPUT_DIGEST_FORMAT");
  } else {
    const body = { ...candidate };
    delete body.evalOutputSha256;
    delete body.excludedWallClockTelemetry;
    if (canonicalSha256(body) !== providedSha) {
      reasons.push("OUTPUT_DIGEST_MISMATCH");
    }
  }

  return { valid: reasons.length === 0, reasons };
}
