/**
 * M409 - Objective-Aligned Rank Separator
 * (Pass 1, PR 2 of 5, M408-M427 Virtual GPU Metrics Trajectory, Internal Gap
 * Closure & Agent-Ready Asset Moat).
 *
 * Directly isolates why M397 returned LINEAR_RANKS_LIVE_BETTER (nonlinear
 * Kendall tau-b 0.4500 / 33 inversions vs linear 0.5667 / 26 inversions).
 *
 * M395 Workspace A ranks strategies by predicted VALUE, whose cost includes a
 * SIMULATION_ONLY multiscale contention overhead (kappa * pressure terms).
 * M396 Workbench B ranks the same strategies by the live CPU_LIVE kernel-unit
 * objective (sum of deterministic class units, exact SHA-256 verified), which
 * contains no contention overhead. M409 separates two ranking objectives:
 *
 *   OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS
 *     rank by the predicted sum of class kernel units only (same objective as
 *     the live Workbench B ranking)
 *   SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED
 *     rank by the M395 predicted cost including contention overhead (the
 *     ranking M397 compared)
 *
 * For each objective and for both the nonlinear and linear predictors, M409
 * measures exact Kendall tau-b, Spearman rho, inversion count and top-1 hit
 * against the live M396 Workbench B ranking, and reports honestly whether
 * objective alignment closes the inversion gap. Nothing is refitted: the M395
 * predictions are reused exactly as published.
 *
 * Honesty: CPU_LIVE is the sole live substrate; predictions and contention
 * modelling are SIMULATION_ONLY and canOverrideCpuGate is false.
 */

import {
  HONESTY_FOOTER,
  STRATEGY_CATALOG,
  kendallTauB,
  round12,
  runM395WorkspaceASelector,
  runM396WorkbenchBValidator,
  sha256Json,
} from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator, spearmanRho } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

export const M409_CONTRACT = "aethel.virtual-gpu-trajectory.objective-aligned-rank-separator/1" as const;
export const M409_MILESTONE = "M409" as const;
export const M409_SCHEMA_VERSION = "m409-objective-aligned-rank-separator-v1" as const;
export const M409_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M409_PASS = "PASS_1_INTERNAL_GAP_CLOSURE_CPU_LIVE" as const;
export const M409_HONESTY_FOOTER = HONESTY_FOOTER;

export type RankingObjective = "OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS" | "SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED";
export type PredictorKind = "NONLINEAR" | "LINEAR";
export const RANKING_OBJECTIVES: readonly RankingObjective[] = Object.freeze([
  "OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS",
  "SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED",
] as const);

export class M409ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "M409ValidationError";
  }
}

export { sha256Json, round12 };

export interface RankInversion {
  readonly strategyA: string;
  readonly strategyB: string;
  readonly predictedOrder: string;
  readonly liveOrder: string;
}

export interface ObjectiveAccuracy {
  readonly objective: RankingObjective;
  readonly predictor: PredictorKind;
  readonly objectiveMode: "CPU_LIVE_OBJECTIVE" | "SIMULATION_ONLY";
  readonly ranking: readonly string[];
  readonly kendallTauVsLive: number;
  readonly spearmanRhoVsLive: number;
  readonly inversionCount: number;
  readonly pairCount: number;
  readonly inversions: readonly RankInversion[];
  readonly top1Hit: boolean;
  readonly predictedTop1: string;
  readonly top3OverlapWithLive: number;
}

export interface M409StrategyRow {
  readonly strategyId: string;
  readonly substrate: "CPU_LIVE";
  readonly liveKernelUnits: number;
  readonly liveRank: number;
  readonly nonlinearKernelUnitPrediction: number;
  readonly linearKernelUnitPrediction: number;
  readonly nonlinearContentionOverheadUnits: number;
  readonly linearContentionOverheadUnits: number;
  readonly nonlinearContentionAdjustedCost: number;
  readonly linearContentionAdjustedCost: number;
  readonly ranks: Readonly<Record<string, number>>;
  readonly recordSha256: string;
}

export interface M409Manifest {
  readonly schemaVersion: typeof M409_SCHEMA_VERSION;
  readonly contract: typeof M409_CONTRACT;
  readonly milestone: typeof M409_MILESTONE;
  readonly sequence: typeof M409_SEQUENCE;
  readonly pass: typeof M409_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    workspaceASelectionSealSha256: string;
    workbenchBManifestSha256: string;
    m397ComparatorManifestSha256: string;
    m397Verdict: string;
    m397NonlinearKendallTauVsLive: number;
    m397LinearKendallTauVsLive: number;
    m397NonlinearInversions: number;
    m397LinearInversions: number;
  }>;
  readonly liveObjective: "ASCENDING_LIVE_KERNEL_UNITS_EXACT_SHA256_VERIFIED";
  readonly liveRanking: readonly string[];
  readonly strategyCount: number;
  readonly rows: readonly M409StrategyRow[];
  readonly accuracies: readonly ObjectiveAccuracy[];
  readonly contentionReproduction: Readonly<{
    nonlinearMatchesM397: boolean;
    linearMatchesM397: boolean;
  }>;
  readonly separation: Readonly<{
    alignedNonlinearKendallTauVsLive: number;
    alignedLinearKendallTauVsLive: number;
    alignedNonlinearInversions: number;
    alignedLinearInversions: number;
    contentionNonlinearKendallTauVsLive: number;
    contentionLinearKendallTauVsLive: number;
    contentionNonlinearInversions: number;
    contentionLinearInversions: number;
    nonlinearInversionsRemovedByAlignment: number;
    linearInversionsRemovedByAlignment: number;
    alignedVerdict: "NONLINEAR_RANKS_LIVE_BETTER" | "LINEAR_RANKS_LIVE_BETTER" | "TIE";
    contentionVerdict: "NONLINEAR_RANKS_LIVE_BETTER" | "LINEAR_RANKS_LIVE_BETTER" | "TIE";
    objectiveAlignmentClosesInversionGap: boolean;
    finding: string;
  }>;
  readonly allLiveExactnessVerified: boolean;
  readonly liveExactClassExecutions: number;
  readonly liveTotalClassExecutions: number;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    interconnectExecution: "IN_PROCESS_CPU_EMULATION";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: string;
  readonly m409RankSeparatorManifestSha256: string;
}

function sumValues(r: Readonly<Record<string, number>>): number {
  return Object.values(r).reduce((s, v) => s + v, 0);
}

/** Competition-free ordinal ranks by ascending cost, ties broken by strategy id (deterministic). */
export function ordinalRanksByAscendingCost(ids: readonly string[], cost: Map<string, number>): Map<string, number> {
  const sorted = [...ids].sort((a, b) => (cost.get(a) ?? 0) - (cost.get(b) ?? 0) || a.localeCompare(b));
  const m = new Map<string, number>();
  sorted.forEach((id, i) => m.set(id, i + 1));
  return m;
}

export function inversionsAgainstLive(ids: readonly string[], predicted: Map<string, number>, live: Map<string, number>): RankInversion[] {
  const out: RankInversion[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const dp = Math.sign((predicted.get(b) ?? 0) - (predicted.get(a) ?? 0));
      const dl = Math.sign((live.get(b) ?? 0) - (live.get(a) ?? 0));
      if (dp !== 0 && dl !== 0 && dp !== dl) {
        out.push(Object.freeze({
          strategyA: a,
          strategyB: b,
          predictedOrder: dp > 0 ? a + " > " + b : b + " > " + a,
          liveOrder: dl > 0 ? a + " > " + b : b + " > " + a,
        }));
      }
    }
  }
  return out;
}

export function rankingVerdict(nlTau: number, linTau: number): "NONLINEAR_RANKS_LIVE_BETTER" | "LINEAR_RANKS_LIVE_BETTER" | "TIE" {
  return nlTau > linTau ? "NONLINEAR_RANKS_LIVE_BETTER" : nlTau < linTau ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
}

export function runM409ObjectiveAlignedRankSeparator(): M409Manifest {
  const selector = runM395WorkspaceASelector();
  const workbench = runM396WorkbenchBValidator();
  const comparator = runM397RankComparator();
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const liveCost = new Map(workbench.results.map((r) => [r.strategyId, r.liveKernelUnits]));
  const liveRank = new Map(workbench.results.map((r) => [r.strategyId, r.liveRank]));

  const costs = new Map<string, Map<string, number>>();
  const key = (o: RankingObjective, p: PredictorKind): string => o + ":" + p;
  for (const s of selector.strategies) {
    const put = (k: string, v: number): void => {
      let m = costs.get(k);
      if (m === undefined) {
        m = new Map<string, number>();
        costs.set(k, m);
      }
      m.set(s.strategyId, v);
    };
    put(key("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS", "NONLINEAR"), sumValues(s.nonlinearPredictedClassUnits));
    put(key("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS", "LINEAR"), sumValues(s.linearPredictedClassUnits));
    put(key("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED", "NONLINEAR"), s.nonlinearPredictedCostUnits);
    put(key("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED", "LINEAR"), s.linearPredictedCostUnits);
  }

  const ranksByKey = new Map<string, Map<string, number>>();
  const accuracies: ObjectiveAccuracy[] = [];
  const liveTop3 = workbench.liveRanking.slice(0, 3);
  for (const o of RANKING_OBJECTIVES) {
    for (const p of ["NONLINEAR", "LINEAR"] as const) {
      const c = costs.get(key(o, p));
      if (c === undefined) throw new M409ValidationError("missing cost map");
      const ranks = ordinalRanksByAscendingCost(ids, c);
      ranksByKey.set(key(o, p), ranks);
      const inv = inversionsAgainstLive(ids, ranks, liveRank);
      const order = [...ids].sort((a, b) => (ranks.get(a) ?? 0) - (ranks.get(b) ?? 0));
      accuracies.push(Object.freeze({
        objective: o,
        predictor: p,
        objectiveMode: o === "OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS" ? ("CPU_LIVE_OBJECTIVE" as const) : ("SIMULATION_ONLY" as const),
        ranking: Object.freeze(order),
        kendallTauVsLive: kendallTauB(ids.map((id) => -(ranks.get(id) ?? 0)), ids.map((id) => -(liveRank.get(id) ?? 0))),
        spearmanRhoVsLive: spearmanRho(ids.map((id) => ranks.get(id) ?? 0), ids.map((id) => liveRank.get(id) ?? 0)),
        inversionCount: inv.length,
        pairCount: (ids.length * (ids.length - 1)) / 2,
        inversions: Object.freeze(inv),
        top1Hit: order[0] === workbench.liveRanking[0],
        predictedTop1: order[0],
        top3OverlapWithLive: order.slice(0, 3).filter((id) => liveTop3.includes(id)).length,
      }));
    }
  }
  const acc = (o: RankingObjective, p: PredictorKind): ObjectiveAccuracy => {
    const a = accuracies.find((x) => x.objective === o && x.predictor === p);
    if (a === undefined) throw new M409ValidationError("missing accuracy");
    return a;
  };
  const aNl = acc("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS", "NONLINEAR");
  const aLin = acc("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS", "LINEAR");
  const cNl = acc("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED", "NONLINEAR");
  const cLin = acc("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED", "LINEAR");

  const rows: M409StrategyRow[] = ids.map((id) => {
    const s = selector.strategies.find((x) => x.strategyId === id);
    const l = workbench.results.find((x) => x.strategyId === id);
    if (s === undefined || l === undefined) throw new M409ValidationError("missing strategy " + id);
    const ranks: Record<string, number> = { LIVE: l.liveRank };
    for (const o of RANKING_OBJECTIVES) for (const p of ["NONLINEAR", "LINEAR"] as const) ranks[key(o, p)] = ranksByKey.get(key(o, p))?.get(id) ?? 0;
    const body = {
      strategyId: id,
      substrate: "CPU_LIVE" as const,
      liveKernelUnits: l.liveKernelUnits,
      liveRank: l.liveRank,
      nonlinearKernelUnitPrediction: round12(sumValues(s.nonlinearPredictedClassUnits)),
      linearKernelUnitPrediction: round12(sumValues(s.linearPredictedClassUnits)),
      nonlinearContentionOverheadUnits: s.nonlinearContentionOverheadUnits,
      linearContentionOverheadUnits: s.linearContentionOverheadUnits,
      nonlinearContentionAdjustedCost: s.nonlinearPredictedCostUnits,
      linearContentionAdjustedCost: s.linearPredictedCostUnits,
      ranks: Object.freeze(ranks),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });
  void liveCost;

  const alignedVerdict = rankingVerdict(aNl.kendallTauVsLive, aLin.kendallTauVsLive);
  const contentionVerdict = rankingVerdict(cNl.kendallTauVsLive, cLin.kendallTauVsLive);
  const closes = alignedVerdict === "NONLINEAR_RANKS_LIVE_BETTER" && aNl.inversionCount < cNl.inversionCount;
  const finding =
    "M397 compared the SIMULATION_ONLY contention-adjusted predicted value against the CPU_LIVE kernel-unit live ranking. " +
    "Under the contention-adjusted objective nonlinear tau-b " + String(cNl.kendallTauVsLive) + " (" + String(cNl.inversionCount) + " inversions) vs linear " +
    String(cLin.kendallTauVsLive) + " (" + String(cLin.inversionCount) + " inversions): " + contentionVerdict + ". " +
    "Under the objective-aligned kernel-unit objective nonlinear tau-b " + String(aNl.kendallTauVsLive) + " (" + String(aNl.inversionCount) + " inversions) vs linear " +
    String(aLin.kendallTauVsLive) + " (" + String(aLin.inversionCount) + " inversions): " + alignedVerdict + ". " +
    (closes ? "Objective alignment closes the M397 inversion gap." : "Objective alignment does not close the M397 inversion gap.");

  const telemetry = [
    ...workbench.excludedWallClockTelemetry.map((t) => ({ source: "WORKBENCH_B:" + t.strategyId + ":" + t.classId, includedInDigest: false as const, executionMs: t.executionMs })),
  ];

  const body = {
    schemaVersion: M409_SCHEMA_VERSION,
    contract: M409_CONTRACT,
    milestone: M409_MILESTONE,
    sequence: M409_SEQUENCE,
    pass: M409_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: Object.freeze({
      workspaceASelectionSealSha256: selector.workspaceASelection.selectionSealSha256,
      workbenchBManifestSha256: workbench.m396ValidatorManifestSha256,
      m397ComparatorManifestSha256: comparator.m397ComparatorManifestSha256,
      m397Verdict: comparator.comparison.verdict,
      m397NonlinearKendallTauVsLive: comparator.nonlinearAccuracy.kendallTauVsLive,
      m397LinearKendallTauVsLive: comparator.linearAccuracy.kendallTauVsLive,
      m397NonlinearInversions: comparator.nonlinearAccuracy.inversionCount,
      m397LinearInversions: comparator.linearAccuracy.inversionCount,
    }),
    liveObjective: "ASCENDING_LIVE_KERNEL_UNITS_EXACT_SHA256_VERIFIED" as const,
    liveRanking: workbench.liveRanking,
    strategyCount: ids.length,
    rows: Object.freeze(rows),
    accuracies: Object.freeze(accuracies),
    contentionReproduction: Object.freeze({
      nonlinearMatchesM397: cNl.kendallTauVsLive === comparator.nonlinearAccuracy.kendallTauVsLive && cNl.inversionCount === comparator.nonlinearAccuracy.inversionCount,
      linearMatchesM397: cLin.kendallTauVsLive === comparator.linearAccuracy.kendallTauVsLive && cLin.inversionCount === comparator.linearAccuracy.inversionCount,
    }),
    separation: Object.freeze({
      alignedNonlinearKendallTauVsLive: aNl.kendallTauVsLive,
      alignedLinearKendallTauVsLive: aLin.kendallTauVsLive,
      alignedNonlinearInversions: aNl.inversionCount,
      alignedLinearInversions: aLin.inversionCount,
      contentionNonlinearKendallTauVsLive: cNl.kendallTauVsLive,
      contentionLinearKendallTauVsLive: cLin.kendallTauVsLive,
      contentionNonlinearInversions: cNl.inversionCount,
      contentionLinearInversions: cLin.inversionCount,
      nonlinearInversionsRemovedByAlignment: cNl.inversionCount - aNl.inversionCount,
      linearInversionsRemovedByAlignment: cLin.inversionCount - aLin.inversionCount,
      alignedVerdict,
      contentionVerdict,
      objectiveAlignmentClosesInversionGap: closes,
      finding,
    }),
    allLiveExactnessVerified: workbench.validation.allStrategiesExactnessVerified && workbench.results.every((r) => r.allClassesExactnessVerified),
    liveExactClassExecutions: workbench.validation.exactClassExecutions,
    liveTotalClassExecutions: workbench.validation.totalClassExecutions,
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      interconnectExecution: "IN_PROCESS_CPU_EMULATION" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: M409_HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: Object.freeze(telemetry.map((t) => Object.freeze(t))),
    m409RankSeparatorManifestSha256: sha256Json(body),
  });
}

export interface M409Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM409Manifest(candidate: unknown): M409Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M409_SCHEMA_VERSION || m.contract !== M409_CONTRACT || m.milestone !== M409_MILESTONE) reasons.push("identity mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate is not CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("prediction mode is not SIMULATION_ONLY");
  const rows = Array.isArray(m.rows) ? m.rows : [];
  if (rows.length !== m.strategyCount || rows.length !== STRATEGY_CATALOG.length) reasons.push("strategy count mismatch");
  const liveRank = new Map<string, number>();
  const ids: string[] = [];
  const rankMaps = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!isRecord(r)) {
      reasons.push("row is not an object");
      continue;
    }
    const rest: Record<string, unknown> = { ...r };
    delete rest.recordSha256;
    if (typeof r.recordSha256 !== "string" || sha256Json(rest) !== r.recordSha256) reasons.push("row seal mismatch " + String(r.strategyId));
    if ("executionMs" in r) reasons.push("wall-clock present in row");
    if (r.substrate !== "CPU_LIVE") reasons.push("row substrate mismatch");
    const id = String(r.strategyId);
    ids.push(id);
    liveRank.set(id, Number(r.liveRank));
    if (isRecord(r.ranks)) {
      for (const [k, v] of Object.entries(r.ranks)) {
        let mm = rankMaps.get(k);
        if (mm === undefined) {
          mm = new Map<string, number>();
          rankMaps.set(k, mm);
        }
        mm.set(id, Number(v));
      }
    }
  }
  const accs = Array.isArray(m.accuracies) ? m.accuracies : [];
  if (accs.length !== 4) reasons.push("accuracy count mismatch");
  const found = new Map<string, Record<string, unknown>>();
  for (const a of accs) {
    if (!isRecord(a)) {
      reasons.push("accuracy is not an object");
      continue;
    }
    const k = String(a.objective) + ":" + String(a.predictor);
    found.set(k, a);
    const ranks = rankMaps.get(k);
    if (ranks === undefined) {
      reasons.push("ranks missing for " + k);
      continue;
    }
    const tau = kendallTauB(ids.map((id) => -(ranks.get(id) ?? 0)), ids.map((id) => -(liveRank.get(id) ?? 0)));
    const rho = spearmanRho(ids.map((id) => ranks.get(id) ?? 0), ids.map((id) => liveRank.get(id) ?? 0));
    const inv = inversionsAgainstLive(ids, ranks, liveRank).length;
    if (tau !== a.kendallTauVsLive) reasons.push("kendall tau inconsistent for " + k);
    if (rho !== a.spearmanRhoVsLive) reasons.push("spearman rho inconsistent for " + k);
    if (inv !== a.inversionCount || !Array.isArray(a.inversions) || a.inversions.length !== inv) reasons.push("inversion count inconsistent for " + k);
  }
  const sep = m.separation;
  const aNl = found.get("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS:NONLINEAR");
  const aLin = found.get("OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS:LINEAR");
  const cNl = found.get("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED:NONLINEAR");
  const cLin = found.get("SIMULATION_ONLY_MULTISCALE_CONTENTION_ADJUSTED:LINEAR");
  if (!isRecord(sep) || aNl === undefined || aLin === undefined || cNl === undefined || cLin === undefined) reasons.push("separation summary missing");
  else {
    if (sep.alignedNonlinearKendallTauVsLive !== aNl.kendallTauVsLive || sep.alignedLinearKendallTauVsLive !== aLin.kendallTauVsLive ||
      sep.contentionNonlinearKendallTauVsLive !== cNl.kendallTauVsLive || sep.contentionLinearKendallTauVsLive !== cLin.kendallTauVsLive) reasons.push("separation tau does not match accuracies");
    if (sep.alignedNonlinearInversions !== aNl.inversionCount || sep.alignedLinearInversions !== aLin.inversionCount ||
      sep.contentionNonlinearInversions !== cNl.inversionCount || sep.contentionLinearInversions !== cLin.inversionCount) reasons.push("separation inversions do not match accuracies");
    const av = rankingVerdict(Number(aNl.kendallTauVsLive), Number(aLin.kendallTauVsLive));
    const cv = rankingVerdict(Number(cNl.kendallTauVsLive), Number(cLin.kendallTauVsLive));
    if (sep.alignedVerdict !== av || sep.contentionVerdict !== cv) reasons.push("verdict inconsistent with measured tau");
    const closes = av === "NONLINEAR_RANKS_LIVE_BETTER" && Number(aNl.inversionCount) < Number(cNl.inversionCount);
    if (sep.objectiveAlignmentClosesInversionGap !== closes) reasons.push("gap-closure flag inconsistent with measured results");
    if (sep.nonlinearInversionsRemovedByAlignment !== Number(cNl.inversionCount) - Number(aNl.inversionCount)) reasons.push("inversion removal inconsistent");
  }
  const repro = m.contentionReproduction;
  const src = m.sources;
  if (!isRecord(repro) || !isRecord(src)) reasons.push("source / reproduction missing");
  else {
    if (cNl !== undefined && (repro.nonlinearMatchesM397 !== (cNl.kendallTauVsLive === src.m397NonlinearKendallTauVsLive && cNl.inversionCount === src.m397NonlinearInversions))) reasons.push("nonlinear reproduction flag inconsistent");
    if (cLin !== undefined && (repro.linearMatchesM397 !== (cLin.kendallTauVsLive === src.m397LinearKendallTauVsLive && cLin.inversionCount === src.m397LinearInversions))) reasons.push("linear reproduction flag inconsistent");
    for (const f of ["workspaceASelectionSealSha256", "workbenchBManifestSha256", "m397ComparatorManifestSha256"]) {
      if (typeof src[f] !== "string" || !SHA256_RE.test(String(src[f]))) reasons.push("source seal missing " + f);
    }
  }
  if (m.allLiveExactnessVerified !== true) reasons.push("live exactness not verified");
  if (m.liveExactClassExecutions !== m.liveTotalClassExecutions) reasons.push("live exact class executions incomplete");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true) reasons.push("virtual silicon boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  if (m.honestyFooter !== M409_HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall-clock exclusion flag missing");
  const seal = m.m409RankSeparatorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m409RankSeparatorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
