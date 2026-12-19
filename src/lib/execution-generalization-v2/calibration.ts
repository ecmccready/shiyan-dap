/**
 * Real Measured Host CPU Cost Calibration for M175 (aethel.generalization-v2/1).
 *
 * Runs genuine warm-up + measured repeats on the host CPU using process.hrtime.bigint(),
 * process.cpuUsage(), and process.memoryUsage().rss.
 *
 * Live wall-clock/CPU telemetry is returned in HostCpuCalibrationSummary (excluded from the
 * deterministic certification SHA-256), while deterministic pass/fail invariants are returned in
 * CalibrationInvariantVerdict.
 */
import { round3, round6 } from "../execution-protocol/contract";
import {
  deepFreeze,
  type CalibrationInvariantVerdict,
  type HeldOutEvaluationRecord,
  type HostCpuCalibrationRun,
  type HostCpuCalibrationSummary,
  type StrategyArchetype,
} from "./contract";
import { executeWorkloadStrategy, type MaterializedWorkload } from "./workloads";

function rankArray(values: readonly number[]): number[] {
  const indexed = values.map((v, idx) => ({ v, idx }));
  indexed.sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length).fill(0);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j += 1;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

function computeSpearman(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const rx = rankArray(xs);
  const ry = rankArray(ys);
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i += 1) {
    meanX += rx[i];
    meanY += ry[i];
  }
  meanX /= n;
  meanY /= n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = rx[i] - meanX;
    const dy = ry[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  if (denom === 0) return 0;
  return round6(cov / denom);
}

function computePairwiseConcordance(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  let totalPairs = 0;
  let concordant = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const dx = xs[i] - xs[j];
      if (dx === 0) continue;
      totalPairs += 1;
      const dy = ys[i] - ys[j];
      if ((dx > 0 && dy > 0) || (dx < 0 && dy < 0)) {
        concordant += 1;
      }
    }
  }
  return totalPairs === 0 ? 0 : round6(concordant / totalPairs);
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function measureSingleStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
  role: "BASELINE" | "ZERO_SHOT",
  measuredRepeats: number,
): HostCpuCalibrationRun {
  // Warm up JIT before measuring.
  let lastOutcome = executeWorkloadStrategy(w, strategy);
  lastOutcome = executeWorkloadStrategy(w, strategy);

  const rssBefore = process.memoryUsage().rss;
  const cpuBefore = process.cpuUsage();
  const t0 = process.hrtime.bigint();

  let checksumSink = 0;
  for (let r = 0; r < measuredRepeats; r += 1) {
    lastOutcome = executeWorkloadStrategy(w, strategy);
    checksumSink = (checksumSink + lastOutcome.output[0]) | 0;
  }

  const t1 = process.hrtime.bigint();
  const cpuDelta = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;

  // Prevent dead-code elimination.
  if (checksumSink === Number.NaN) {
    throw new Error("unreachable");
  }

  const wallTimeNs = Number(t1 - t0);
  const wallTimeMs = round3(Math.max(0.001, wallTimeNs / 1e6));
  const cpuUserUs = cpuDelta.user;
  const cpuSystemUs = cpuDelta.system;
  const cpuTotalUs = Math.max(1, cpuUserUs + cpuSystemUs);
  const totalOutcomes = lastOutcome.verifiedUsefulOutcomes * measuredRepeats;
  const totalModelCost = lastOutcome.totalComputeCost * measuredRepeats;
  const verifiedOutcomesPerCpuMs = round3(totalOutcomes / (cpuTotalUs / 1000));
  const usPerModelCostUnit = round6(cpuTotalUs / Math.max(1, totalModelCost));

  return deepFreeze({
    instanceId: w.instance.instanceId,
    familyId: w.instance.familyId as HostCpuCalibrationRun["familyId"],
    strategy,
    role,
    measuredRepeats,
    deterministicComputeCost: lastOutcome.totalComputeCost,
    verifiedUsefulOutcomes: lastOutcome.verifiedUsefulOutcomes,
    wallTimeMs,
    cpuUserUs,
    cpuSystemUs,
    cpuTotalUs,
    rssDeltaBytes: rssAfter - rssBefore,
    verifiedOutcomesPerCpuMs,
    usPerModelCostUnit,
  });
}

export interface HostCalibrationResult {
  readonly summary: HostCpuCalibrationSummary;
  readonly invariants: CalibrationInvariantVerdict;
}

export function runHostCpuCalibration(
  heldOutWorkloads: readonly MaterializedWorkload[],
  evalRecords: readonly HeldOutEvaluationRecord[],
  measuredRepeats = 12,
): HostCalibrationResult {
  const byId = new Map<string, HeldOutEvaluationRecord>();
  for (const rec of evalRecords) {
    byId.set(rec.instanceId, rec);
  }

  const measuredRuns: HostCpuCalibrationRun[] = [];
  let baselineTotalWallMs = 0;
  let zeroShotTotalWallMs = 0;
  let baselineTotalCpuUs = 0;
  let zeroShotTotalCpuUs = 0;
  let zeroShotBeatsOrMatchesBaselineCount = 0;

  for (const w of heldOutWorkloads) {
    const rec = byId.get(w.instance.instanceId);
    if (!rec) {
      throw new Error("Missing held-out evaluation record for " + w.instance.instanceId);
    }

    const baseRun = measureSingleStrategy(w, "baseline_scalar_scan", "BASELINE", measuredRepeats);
    const zsRun = measureSingleStrategy(w, rec.zeroShotStrategy, "ZERO_SHOT", measuredRepeats);
    measuredRuns.push(baseRun, zsRun);

    baselineTotalWallMs += baseRun.wallTimeMs;
    zeroShotTotalWallMs += zsRun.wallTimeMs;
    baselineTotalCpuUs += baseRun.cpuTotalUs;
    zeroShotTotalCpuUs += zsRun.cpuTotalUs;

    if (zsRun.wallTimeMs <= baseRun.wallTimeMs * 1.05) {
      zeroShotBeatsOrMatchesBaselineCount += 1;
    }
  }

  const modelCosts = measuredRuns.map((r) => r.deterministicComputeCost);
  const measuredWallMs = measuredRuns.map((r) => r.wallTimeMs);
  const spearmanRankCorrelation = computeSpearman(modelCosts, measuredWallMs);
  const pairwiseMonotonicConcordance = computePairwiseConcordance(modelCosts, measuredWallMs);
  const medianUsPerModelCostUnit = round6(median(measuredRuns.map((r) => r.usPerModelCostUnit)));

  const totalMeasuredWallMs = round3(baselineTotalWallMs + zeroShotTotalWallMs);
  const totalMeasuredCpuUs = baselineTotalCpuUs + zeroShotTotalCpuUs;
  const realWallSpeedupRatio = round3(baselineTotalWallMs / Math.max(0.001, zeroShotTotalWallMs));
  const realCpuSpeedupRatio = round3(baselineTotalCpuUs / Math.max(1, zeroShotTotalCpuUs));

  const summary: HostCpuCalibrationSummary = deepFreeze({
    measuredRuns: Object.freeze(measuredRuns),
    totalMeasuredWallMs,
    totalMeasuredCpuUs,
    medianUsPerModelCostUnit,
    spearmanRankCorrelation,
    pairwiseMonotonicConcordance,
    baselineTotalWallMs: round3(baselineTotalWallMs),
    zeroShotTotalWallMs: round3(zeroShotTotalWallMs),
    baselineTotalCpuUs,
    zeroShotTotalCpuUs,
    realWallSpeedupRatio,
    realCpuSpeedupRatio,
    zeroShotBeatsOrMatchesBaselineCount,
    totalHeldOutInstances: heldOutWorkloads.length,
    hostRuntimeNote:
      "Live host CPU measurements via process.hrtime.bigint() and process.cpuUsage(); excluded from deterministic bundleSha256.",
  });

  const allTimingsPositive = measuredRuns.every((r) => r.wallTimeMs > 0 && r.cpuTotalUs > 0);
  const pairwiseConcordanceAtLeastFloor = pairwiseMonotonicConcordance >= 0.7;
  const spearmanCorrelationAtLeastFloor = spearmanRankCorrelation >= 0.65;
  const zeroShotRealCpuAdvantageConfirmed = realWallSpeedupRatio >= 1.5 && realCpuSpeedupRatio >= 1.5;
  const zeroShotBeatsOrMatchesMajority =
    zeroShotBeatsOrMatchesBaselineCount >= Math.ceil(heldOutWorkloads.length * 0.75);

  const invariants: CalibrationInvariantVerdict = deepFreeze({
    allTimingsPositive,
    pairwiseConcordanceAtLeastFloor,
    spearmanCorrelationAtLeastFloor,
    zeroShotRealCpuAdvantageConfirmed,
    zeroShotBeatsOrMatchesMajority,
    passed:
      allTimingsPositive &&
      pairwiseConcordanceAtLeastFloor &&
      spearmanCorrelationAtLeastFloor &&
      zeroShotRealCpuAdvantageConfirmed &&
      zeroShotBeatsOrMatchesMajority,
  });

  return { summary, invariants };
}
