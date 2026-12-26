/**
 * M410 - Pairwise Rank-Aware Nonlinear Strategy Ranker
 * (Pass 1, PR 3 of 5, M408-M427 Virtual GPU Metrics Trajectory, Internal Gap
 * Closure & Agent-Ready Asset Moat).
 *
 * Tests honestly whether a rank-aware nonlinear ranker beats linear on a
 * strictly held-out set of real CPU_LIVE strategies, against the M397 finding
 * LINEAR_RANKS_LIVE_BETTER on the full 16-strategy catalog.
 *
 * Data: the 16 M395 Workspace A strategies executed live by M396 Workbench B
 * (64/64 class executions exact by SHA-256). Live objective: ascending live
 * kernel units.
 *
 * Split (declared before any fitting, by catalog position):
 *   TRAIN     0-based even catalog indices S01, S03, ..., S15 (8 strategies, 28 pairs)
 *   HELD_OUT  0-based odd catalog indices  S02, S04, ..., S16 (8 strategies, 28 pairs)
 *
 * Rank-aware calibration: each candidate ranks a strategy by a weighted sum of
 * its four predicted class kernel units. Candidate weights are drawn from the
 * declared grid {0.5, 0.75, 1, 1.25, 1.5, 2}^4 and the weight vector maximising
 * pairwise concordance over TRAINING strategy pairs is selected; ties are
 * broken by smallest squared distance to the uniform weights (1, 1, 1, 1),
 * then lexicographically. The nonlinear ranker uses the M395 nonlinear
 * predicted class units; the linear ranker uses the M395 linear predicted
 * class units and is calibrated with the identical procedure.
 *
 * Fixed (uncalibrated) comparators: nonlinear / linear kernel-unit sums
 * (objective-aligned) and nonlinear / linear contention-adjusted costs (the
 * M397 rankings).
 *
 * Pre-evaluation seal: the selected weights, the training pair outcomes and
 * every held-out predicted ordering are sealed BEFORE the held-out live
 * outcomes are scored. Held-out Kendall tau-b, Spearman rho, top-1 hit and
 * inversions are then reported exactly as measured.
 *
 * Honesty: CPU_LIVE is the sole live substrate; predictions are
 * SIMULATION_ONLY and canOverrideCpuGate is false.
 */

import {
  HONESTY_FOOTER,
  STRATEGY_CATALOG,
  kendallTauB,
  runM395WorkspaceASelector,
  runM396WorkbenchBValidator,
  sha256Json,
} from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator, spearmanRho } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { BENCHMARK_CLASS_IDS } from "../production-execution/blackwell-reference-suite";

export const M410_CONTRACT = "aethel.virtual-gpu-trajectory.rank-aware-nonlinear-ranker/1" as const;
export const M410_MILESTONE = "M410" as const;
export const M410_SCHEMA_VERSION = "m410-rank-aware-nonlinear-ranker-v1" as const;
export const M410_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M410_PASS = "PASS_1_INTERNAL_GAP_CLOSURE_CPU_LIVE" as const;
export const M410_HONESTY_FOOTER = HONESTY_FOOTER;
export const WEIGHT_GRID: readonly number[] = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2]);
export const M410_SPLIT_RULE =
  "By M395 catalog position, declared before fitting: 0-based even indices are TRAINING strategies, 0-based odd indices are strictly HELD_OUT strategies; held-out strategies and held-out pairs are never used for weight selection." as const;

export type RankerId =
  | "RANK_AWARE_NONLINEAR"
  | "RANK_AWARE_LINEAR"
  | "FIXED_NONLINEAR_KERNEL_UNITS"
  | "FIXED_LINEAR_KERNEL_UNITS"
  | "FIXED_NONLINEAR_CONTENTION_ADJUSTED_M397"
  | "FIXED_LINEAR_CONTENTION_ADJUSTED_M397";
export const RANKER_IDS: readonly RankerId[] = Object.freeze([
  "RANK_AWARE_NONLINEAR",
  "RANK_AWARE_LINEAR",
  "FIXED_NONLINEAR_KERNEL_UNITS",
  "FIXED_LINEAR_KERNEL_UNITS",
  "FIXED_NONLINEAR_CONTENTION_ADJUSTED_M397",
  "FIXED_LINEAR_CONTENTION_ADJUSTED_M397",
] as const);

export type RankVerdict = "NONLINEAR_RANKS_LIVE_BETTER" | "LINEAR_RANKS_LIVE_BETTER" | "TIE";

export class M410ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "M410ValidationError";
  }
}

export { sha256Json };

export interface HeldOutInversion {
  readonly strategyA: string;
  readonly strategyB: string;
  readonly predictedOrder: string;
  readonly liveOrder: string;
}

export interface RankerEvaluation {
  readonly rankerId: RankerId;
  readonly family: "NONLINEAR" | "LINEAR";
  readonly calibrated: boolean;
  readonly weights: readonly number[] | null;
  readonly trainingPairConcordance: number;
  readonly trainingPairCount: number;
  readonly heldOutRanking: readonly string[];
  readonly heldOutKendallTauVsLive: number;
  readonly heldOutSpearmanRhoVsLive: number;
  readonly heldOutTop1Hit: boolean;
  readonly heldOutPredictedTop1: string;
  readonly heldOutInversionCount: number;
  readonly heldOutPairCount: number;
  readonly heldOutInversions: readonly HeldOutInversion[];
}

export interface M410StrategyRow {
  readonly strategyId: string;
  readonly catalogIndex: number;
  readonly split: "TRAIN" | "HELD_OUT";
  readonly substrate: "CPU_LIVE";
  readonly nonlinearPredictedClassUnits: readonly number[];
  readonly linearPredictedClassUnits: readonly number[];
  readonly nonlinearContentionAdjustedCost: number;
  readonly linearContentionAdjustedCost: number;
  readonly liveKernelUnits: number;
  readonly liveRankWithinSplit: number;
  readonly allClassesExactnessVerified: boolean;
  readonly scores: Readonly<Record<RankerId, number>>;
  readonly recordSha256: string;
}

export interface M410Manifest {
  readonly schemaVersion: typeof M410_SCHEMA_VERSION;
  readonly contract: typeof M410_CONTRACT;
  readonly milestone: typeof M410_MILESTONE;
  readonly sequence: typeof M410_SEQUENCE;
  readonly pass: typeof M410_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    workspaceASelectionSealSha256: string;
    workbenchBManifestSha256: string;
    m397ComparatorManifestSha256: string;
    m397FullCatalogVerdict: string;
    m397FullCatalogNonlinearKendallTau: number;
    m397FullCatalogLinearKendallTau: number;
  }>;
  readonly splitRule: typeof M410_SPLIT_RULE;
  readonly weightGrid: readonly number[];
  readonly candidateWeightCount: number;
  readonly trainingStrategyIds: readonly string[];
  readonly heldOutStrategyIds: readonly string[];
  readonly trainingPairs: readonly Readonly<{ strategyA: string; strategyB: string; liveLowerCost: string }>[];
  readonly rows: readonly M410StrategyRow[];
  readonly rankers: readonly RankerEvaluation[];
  readonly preEvaluationSeal: Readonly<{
    sealedBeforeHeldOutScoring: true;
    sealedPayload: "selected weights + training pair outcomes + held-out predicted orderings";
    preEvaluationSealSha256: string;
  }>;
  readonly heldOutLiveRanking: readonly string[];
  readonly heldOut: Readonly<{
    heldOutUsedInWeightSelection: false;
    rankAwareNonlinearKendallTau: number;
    rankAwareLinearKendallTau: number;
    rankAwareNonlinearInversions: number;
    rankAwareLinearInversions: number;
    fixedLinearContentionKendallTau: number;
    fixedNonlinearContentionKendallTau: number;
    verdictRankAwareNonlinearVsRankAwareLinear: RankVerdict;
    verdictRankAwareNonlinearVsFixedLinearContention: RankVerdict;
    heldOutNonlinearInversionsPreserved: number;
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
  readonly m410RankAwareRankerManifestSha256: string;
}

export function verdictOf(nlTau: number, linTau: number): RankVerdict {
  return nlTau > linTau ? "NONLINEAR_RANKS_LIVE_BETTER" : nlTau < linTau ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
}

function orderByScore(ids: readonly string[], score: Map<string, number>): string[] {
  return [...ids].sort((a, b) => (score.get(a) ?? 0) - (score.get(b) ?? 0) || a.localeCompare(b));
}

function ordinal(order: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  order.forEach((id, i) => m.set(id, i + 1));
  return m;
}

export function pairInversions(ids: readonly string[], predicted: Map<string, number>, live: Map<string, number>): HeldOutInversion[] {
  const out: HeldOutInversion[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const dp = Math.sign((predicted.get(b) ?? 0) - (predicted.get(a) ?? 0));
      const dl = Math.sign((live.get(b) ?? 0) - (live.get(a) ?? 0));
      if (dp !== 0 && dl !== 0 && dp !== dl) {
        out.push(Object.freeze({ strategyA: a, strategyB: b, predictedOrder: dp > 0 ? a + " > " + b : b + " > " + a, liveOrder: dl > 0 ? a + " > " + b : b + " > " + a }));
      }
    }
  }
  return out;
}

function weightCandidates(): number[][] {
  const out: number[][] = [];
  for (const a of WEIGHT_GRID) for (const b of WEIGHT_GRID) for (const c of WEIGHT_GRID) for (const d of WEIGHT_GRID) out.push([a, b, c, d]);
  return out;
}

function concordance(ids: readonly string[], score: Map<string, number>, live: Map<string, number>): number {
  let c = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const dp = Math.sign((score.get(a) ?? 0) - (score.get(b) ?? 0));
      const dl = Math.sign((live.get(a) ?? 0) - (live.get(b) ?? 0));
      if (dp !== 0 && dp === dl) c += 1;
    }
  }
  return c;
}

export interface WeightSelection {
  readonly weights: readonly number[];
  readonly concordance: number;
  readonly pairCount: number;
  readonly candidateCount: number;
}

export function selectWeightsByTrainingPairs(train: readonly string[], units: Map<string, readonly number[]>, live: Map<string, number>): WeightSelection {
  const cands = weightCandidates();
  let best: { w: number[]; conc: number; dist: number } | null = null;
  for (const w of cands) {
    const score = new Map(train.map((id) => [id, units.get(id)!.reduce((s, v, k) => s + w[k] * v, 0)]));
    const conc = concordance(train, score, live);
    const dist = w.reduce((s, v) => s + (v - 1) * (v - 1), 0);
    if (best === null || conc > best.conc || (conc === best.conc && (dist < best.dist - 1e-12 || (Math.abs(dist - best.dist) <= 1e-12 && w.join(",") < best.w.join(","))))) {
      best = { w, conc, dist };
    }
  }
  if (best === null) throw new M410ValidationError("no weight candidates");
  return { weights: Object.freeze([...best.w]), concordance: best.conc, pairCount: (train.length * (train.length - 1)) / 2, candidateCount: cands.length };
}

export function runM410RankAwareNonlinearRanker(): M410Manifest {
  const selector = runM395WorkspaceASelector();
  const workbench = runM396WorkbenchBValidator();
  const comparator = runM397RankComparator();
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const train = ids.filter((_, i) => i % 2 === 0);
  const held = ids.filter((_, i) => i % 2 === 1);
  const live = new Map(workbench.results.map((r) => [r.strategyId, r.liveKernelUnits]));
  const S = new Map(selector.strategies.map((s) => [s.strategyId, s]));
  const nlUnits = new Map(ids.map((id) => [id, BENCHMARK_CLASS_IDS.map((c) => S.get(id)!.nonlinearPredictedClassUnits[c])]));
  const linUnits = new Map(ids.map((id) => [id, BENCHMARK_CLASS_IDS.map((c) => S.get(id)!.linearPredictedClassUnits[c])]));

  // Calibration uses TRAINING strategies only.
  const nlSel = selectWeightsByTrainingPairs(train, nlUnits, live);
  const linSel = selectWeightsByTrainingPairs(train, linUnits, live);

  const weighted = (units: Map<string, readonly number[]>, w: readonly number[]): Map<string, number> =>
    new Map(ids.map((id) => [id, units.get(id)!.reduce((s, v, k) => s + w[k] * v, 0)]));
  const scores: Record<RankerId, Map<string, number>> = {
    RANK_AWARE_NONLINEAR: weighted(nlUnits, nlSel.weights),
    RANK_AWARE_LINEAR: weighted(linUnits, linSel.weights),
    FIXED_NONLINEAR_KERNEL_UNITS: new Map(ids.map((id) => [id, nlUnits.get(id)!.reduce((s, v) => s + v, 0)])),
    FIXED_LINEAR_KERNEL_UNITS: new Map(ids.map((id) => [id, linUnits.get(id)!.reduce((s, v) => s + v, 0)])),
    FIXED_NONLINEAR_CONTENTION_ADJUSTED_M397: new Map(ids.map((id) => [id, S.get(id)!.nonlinearPredictedCostUnits])),
    FIXED_LINEAR_CONTENTION_ADJUSTED_M397: new Map(ids.map((id) => [id, S.get(id)!.linearPredictedCostUnits])),
  };

  const trainingPairs: { strategyA: string; strategyB: string; liveLowerCost: string }[] = [];
  for (let i = 0; i < train.length; i++) {
    for (let j = i + 1; j < train.length; j++) {
      const a = train[i];
      const b = train[j];
      trainingPairs.push({ strategyA: a, strategyB: b, liveLowerCost: live.get(a)! < live.get(b)! ? a : live.get(b)! < live.get(a)! ? b : "TIE" });
    }
  }

  // Pre-evaluation seal: held-out predicted orderings are sealed before held-out live scoring.
  const heldOrders: Record<string, readonly string[]> = {};
  for (const id of RANKER_IDS) heldOrders[id] = Object.freeze(orderByScore(held, scores[id]));
  const preEvaluationSealSha256 = sha256Json({
    contract: M410_CONTRACT,
    splitRule: M410_SPLIT_RULE,
    trainingStrategyIds: train,
    heldOutStrategyIds: held,
    trainingPairs,
    nonlinearWeights: nlSel.weights,
    linearWeights: linSel.weights,
    heldOutPredictedOrderings: heldOrders,
  });

  // Held-out scoring.
  const heldLiveOrder = orderByScore(held, live);
  const heldLiveRank = ordinal(heldLiveOrder);
  const trainLiveRank = ordinal(orderByScore(train, live));
  const family: Record<RankerId, "NONLINEAR" | "LINEAR"> = {
    RANK_AWARE_NONLINEAR: "NONLINEAR",
    RANK_AWARE_LINEAR: "LINEAR",
    FIXED_NONLINEAR_KERNEL_UNITS: "NONLINEAR",
    FIXED_LINEAR_KERNEL_UNITS: "LINEAR",
    FIXED_NONLINEAR_CONTENTION_ADJUSTED_M397: "NONLINEAR",
    FIXED_LINEAR_CONTENTION_ADJUSTED_M397: "LINEAR",
  };
  const rankers: RankerEvaluation[] = RANKER_IDS.map((id) => {
    const predictedRank = ordinal(heldOrders[id]);
    const inv = pairInversions(held, predictedRank, heldLiveRank);
    const trainConc = concordance(train, scores[id], live);
    return Object.freeze({
      rankerId: id,
      family: family[id],
      calibrated: id === "RANK_AWARE_NONLINEAR" || id === "RANK_AWARE_LINEAR",
      weights: id === "RANK_AWARE_NONLINEAR" ? nlSel.weights : id === "RANK_AWARE_LINEAR" ? linSel.weights : null,
      trainingPairConcordance: trainConc,
      trainingPairCount: (train.length * (train.length - 1)) / 2,
      heldOutRanking: heldOrders[id],
      heldOutKendallTauVsLive: kendallTauB(held.map((s) => -(predictedRank.get(s) ?? 0)), held.map((s) => -(heldLiveRank.get(s) ?? 0))),
      heldOutSpearmanRhoVsLive: spearmanRho(held.map((s) => predictedRank.get(s) ?? 0), held.map((s) => heldLiveRank.get(s) ?? 0)),
      heldOutTop1Hit: heldOrders[id][0] === heldLiveOrder[0],
      heldOutPredictedTop1: heldOrders[id][0],
      heldOutInversionCount: inv.length,
      heldOutPairCount: (held.length * (held.length - 1)) / 2,
      heldOutInversions: Object.freeze(inv),
    });
  });
  const ev = (id: RankerId): RankerEvaluation => {
    const r = rankers.find((x) => x.rankerId === id);
    if (r === undefined) throw new M410ValidationError("missing ranker " + id);
    return r;
  };

  const rows: M410StrategyRow[] = ids.map((id, idx) => {
    const l = workbench.results.find((x) => x.strategyId === id);
    if (l === undefined) throw new M410ValidationError("missing live result " + id);
    const sc = {} as Record<RankerId, number>;
    for (const r of RANKER_IDS) sc[r] = scores[r].get(id)!;
    const inTrain = train.includes(id);
    const body = {
      strategyId: id,
      catalogIndex: idx,
      split: inTrain ? ("TRAIN" as const) : ("HELD_OUT" as const),
      substrate: "CPU_LIVE" as const,
      nonlinearPredictedClassUnits: Object.freeze([...nlUnits.get(id)!]),
      linearPredictedClassUnits: Object.freeze([...linUnits.get(id)!]),
      nonlinearContentionAdjustedCost: S.get(id)!.nonlinearPredictedCostUnits,
      linearContentionAdjustedCost: S.get(id)!.linearPredictedCostUnits,
      liveKernelUnits: l.liveKernelUnits,
      liveRankWithinSplit: (inTrain ? trainLiveRank : heldLiveRank).get(id) ?? 0,
      allClassesExactnessVerified: l.allClassesExactnessVerified,
      scores: Object.freeze(sc),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const raNl = ev("RANK_AWARE_NONLINEAR");
  const raLin = ev("RANK_AWARE_LINEAR");
  const fxLinC = ev("FIXED_LINEAR_CONTENTION_ADJUSTED_M397");
  const fxNlC = ev("FIXED_NONLINEAR_CONTENTION_ADJUSTED_M397");

  const body = {
    schemaVersion: M410_SCHEMA_VERSION,
    contract: M410_CONTRACT,
    milestone: M410_MILESTONE,
    sequence: M410_SEQUENCE,
    pass: M410_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: Object.freeze({
      workspaceASelectionSealSha256: selector.workspaceASelection.selectionSealSha256,
      workbenchBManifestSha256: workbench.m396ValidatorManifestSha256,
      m397ComparatorManifestSha256: comparator.m397ComparatorManifestSha256,
      m397FullCatalogVerdict: comparator.comparison.verdict,
      m397FullCatalogNonlinearKendallTau: comparator.nonlinearAccuracy.kendallTauVsLive,
      m397FullCatalogLinearKendallTau: comparator.linearAccuracy.kendallTauVsLive,
    }),
    splitRule: M410_SPLIT_RULE,
    weightGrid: WEIGHT_GRID,
    candidateWeightCount: nlSel.candidateCount,
    trainingStrategyIds: Object.freeze(train),
    heldOutStrategyIds: Object.freeze(held),
    trainingPairs: Object.freeze(trainingPairs.map((p) => Object.freeze(p))),
    rows: Object.freeze(rows),
    rankers: Object.freeze(rankers),
    preEvaluationSeal: Object.freeze({
      sealedBeforeHeldOutScoring: true as const,
      sealedPayload: "selected weights + training pair outcomes + held-out predicted orderings" as const,
      preEvaluationSealSha256,
    }),
    heldOutLiveRanking: Object.freeze(heldLiveOrder),
    heldOut: Object.freeze({
      heldOutUsedInWeightSelection: false as const,
      rankAwareNonlinearKendallTau: raNl.heldOutKendallTauVsLive,
      rankAwareLinearKendallTau: raLin.heldOutKendallTauVsLive,
      rankAwareNonlinearInversions: raNl.heldOutInversionCount,
      rankAwareLinearInversions: raLin.heldOutInversionCount,
      fixedLinearContentionKendallTau: fxLinC.heldOutKendallTauVsLive,
      fixedNonlinearContentionKendallTau: fxNlC.heldOutKendallTauVsLive,
      verdictRankAwareNonlinearVsRankAwareLinear: verdictOf(raNl.heldOutKendallTauVsLive, raLin.heldOutKendallTauVsLive),
      verdictRankAwareNonlinearVsFixedLinearContention: verdictOf(raNl.heldOutKendallTauVsLive, fxLinC.heldOutKendallTauVsLive),
      heldOutNonlinearInversionsPreserved: raNl.heldOutInversionCount,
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
    honestyFooter: M410_HONESTY_FOOTER,
  };
  const telemetry = workbench.excludedWallClockTelemetry.map((t) => Object.freeze({ source: "WORKBENCH_B:" + t.strategyId + ":" + t.classId, includedInDigest: false as const, executionMs: t.executionMs }));
  return Object.freeze({ ...body, excludedWallClockTelemetry: Object.freeze(telemetry), m410RankAwareRankerManifestSha256: sha256Json(body) });
}

export interface M410Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM410Manifest(candidate: unknown): M410Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M410_SCHEMA_VERSION || m.contract !== M410_CONTRACT || m.milestone !== M410_MILESTONE) reasons.push("identity mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate is not CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("prediction mode is not SIMULATION_ONLY");
  if (m.splitRule !== M410_SPLIT_RULE) reasons.push("split rule mismatch");
  const rows = Array.isArray(m.rows) ? m.rows : [];
  if (rows.length !== STRATEGY_CATALOG.length) reasons.push("strategy count mismatch");
  const train: string[] = [];
  const held: string[] = [];
  const live = new Map<string, number>();
  const scoreMaps = new Map<string, Map<string, number>>();
  const nlUnits = new Map<string, readonly number[]>();
  const linUnits = new Map<string, readonly number[]>();
  rows.forEach((r, idx) => {
    if (!isRecord(r)) {
      reasons.push("row is not an object");
      return;
    }
    const rest: Record<string, unknown> = { ...r };
    delete rest.recordSha256;
    if (typeof r.recordSha256 !== "string" || sha256Json(rest) !== r.recordSha256) reasons.push("row seal mismatch " + String(r.strategyId));
    if ("executionMs" in r) reasons.push("wall-clock present in row");
    if (r.substrate !== "CPU_LIVE") reasons.push("row substrate mismatch");
    if (r.allClassesExactnessVerified !== true) reasons.push("row live exactness not verified");
    const expectedSplit = idx % 2 === 0 ? "TRAIN" : "HELD_OUT";
    if (r.catalogIndex !== idx || r.split !== expectedSplit) reasons.push("split assignment mismatch " + String(r.strategyId));
    const id = String(r.strategyId);
    (expectedSplit === "TRAIN" ? train : held).push(id);
    live.set(id, Number(r.liveKernelUnits));
    if (Array.isArray(r.nonlinearPredictedClassUnits)) nlUnits.set(id, r.nonlinearPredictedClassUnits as number[]);
    if (Array.isArray(r.linearPredictedClassUnits)) linUnits.set(id, r.linearPredictedClassUnits as number[]);
    if (isRecord(r.scores)) {
      for (const [k, v] of Object.entries(r.scores)) {
        let mm = scoreMaps.get(k);
        if (mm === undefined) {
          mm = new Map<string, number>();
          scoreMaps.set(k, mm);
        }
        mm.set(id, Number(v));
      }
    }
  });
  if (JSON.stringify(train) !== JSON.stringify(m.trainingStrategyIds) || JSON.stringify(held) !== JSON.stringify(m.heldOutStrategyIds)) reasons.push("split lists inconsistent");
  const heldLiveRank = ordinal(orderByScore(held, live));
  const rankers = Array.isArray(m.rankers) ? m.rankers : [];
  if (rankers.length !== RANKER_IDS.length) reasons.push("ranker count mismatch");
  const tauOf = new Map<string, number>();
  const heldOrders: Record<string, readonly string[]> = {};
  for (const rr of rankers) {
    if (!isRecord(rr)) {
      reasons.push("ranker is not an object");
      continue;
    }
    const id = String(rr.rankerId);
    const sc = scoreMaps.get(id);
    if (sc === undefined) {
      reasons.push("scores missing for " + id);
      continue;
    }
    const order = orderByScore(held, sc);
    heldOrders[id] = order;
    if (JSON.stringify(order) !== JSON.stringify(rr.heldOutRanking)) reasons.push("held-out ranking inconsistent for " + id);
    const pr = ordinal(order);
    const tau = kendallTauB(held.map((s) => -(pr.get(s) ?? 0)), held.map((s) => -(heldLiveRank.get(s) ?? 0)));
    const rho = spearmanRho(held.map((s) => pr.get(s) ?? 0), held.map((s) => heldLiveRank.get(s) ?? 0));
    const inv = pairInversions(held, pr, heldLiveRank).length;
    if (tau !== rr.heldOutKendallTauVsLive) reasons.push("held-out tau inconsistent for " + id);
    if (rho !== rr.heldOutSpearmanRhoVsLive) reasons.push("held-out rho inconsistent for " + id);
    if (inv !== rr.heldOutInversionCount || !Array.isArray(rr.heldOutInversions) || rr.heldOutInversions.length !== inv) reasons.push("held-out inversions inconsistent for " + id);
    if (concordance(train, sc, live) !== rr.trainingPairConcordance) reasons.push("training concordance inconsistent for " + id);
    tauOf.set(id, tau);
    if ((id === "RANK_AWARE_NONLINEAR" || id === "RANK_AWARE_LINEAR") && Array.isArray(rr.weights)) {
      const units = id === "RANK_AWARE_NONLINEAR" ? nlUnits : linUnits;
      const sel = selectWeightsByTrainingPairs(train, units, live);
      if (JSON.stringify(sel.weights) !== JSON.stringify(rr.weights)) reasons.push("selected weights inconsistent for " + id);
      for (const s of [...train, ...held]) {
        const expect = units.get(s)!.reduce((acc, v, k) => acc + (rr.weights as number[])[k] * v, 0);
        if (Math.abs(expect - (sc.get(s) ?? Number.NaN)) > 1e-6) reasons.push("weighted score inconsistent for " + id);
      }
    }
  }
  const seal = m.preEvaluationSeal;
  if (!isRecord(seal) || seal.sealedBeforeHeldOutScoring !== true) reasons.push("pre-evaluation seal missing");
  else {
    const raNl = rankers.find((x) => isRecord(x) && x.rankerId === "RANK_AWARE_NONLINEAR");
    const raLin = rankers.find((x) => isRecord(x) && x.rankerId === "RANK_AWARE_LINEAR");
    const recomputed = sha256Json({
      contract: M410_CONTRACT,
      splitRule: M410_SPLIT_RULE,
      trainingStrategyIds: train,
      heldOutStrategyIds: held,
      trainingPairs: m.trainingPairs,
      nonlinearWeights: isRecord(raNl) ? raNl.weights : null,
      linearWeights: isRecord(raLin) ? raLin.weights : null,
      heldOutPredictedOrderings: heldOrders,
    });
    if (recomputed !== seal.preEvaluationSealSha256) reasons.push("pre-evaluation seal mismatch");
  }
  const h = m.heldOut;
  if (!isRecord(h)) reasons.push("held-out summary missing");
  else {
    const a = tauOf.get("RANK_AWARE_NONLINEAR");
    const b = tauOf.get("RANK_AWARE_LINEAR");
    const c = tauOf.get("FIXED_LINEAR_CONTENTION_ADJUSTED_M397");
    if (a === undefined || b === undefined || c === undefined) reasons.push("ranker evaluations incomplete");
    else {
      if (h.rankAwareNonlinearKendallTau !== a || h.rankAwareLinearKendallTau !== b || h.fixedLinearContentionKendallTau !== c) reasons.push("held-out summary does not match rankers");
      if (h.verdictRankAwareNonlinearVsRankAwareLinear !== verdictOf(a, b)) reasons.push("rank-aware verdict inconsistent");
      if (h.verdictRankAwareNonlinearVsFixedLinearContention !== verdictOf(a, c)) reasons.push("fixed linear verdict inconsistent");
    }
    if (h.heldOutUsedInWeightSelection !== false) reasons.push("held-out leakage flag");
  }
  if (JSON.stringify(orderByScore(held, live)) !== JSON.stringify(m.heldOutLiveRanking)) reasons.push("held-out live ranking inconsistent");
  if (m.allLiveExactnessVerified !== true || m.liveExactClassExecutions !== m.liveTotalClassExecutions) reasons.push("live exactness not verified");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true) reasons.push("virtual silicon boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  if (m.honestyFooter !== M410_HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall-clock exclusion flag missing");
  const ms = m.m410RankAwareRankerManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m410RankAwareRankerManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof ms !== "string" || !SHA256_RE.test(ms) || sha256Json(body) !== ms) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}
