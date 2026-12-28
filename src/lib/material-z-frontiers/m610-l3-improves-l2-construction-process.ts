/**
 * M610 - Live CPU_LIVE comparison: L_3 improves the process that constructs L_2
 * (Post-L2 Material Z Frontiers, Pass 1, PR 3 of 5).
 *
 * On held-out unseen cross-domain task distributions, compare:
 *   L_2_baseline  catalog-order L_2 learner (no L_3 specialization)
 *   L_2_from_L3   L_2' synthesized by the L_3 meta-constructor built by L_2 in M609
 *
 * Full recursive cost accounting per independent held-out construction episode:
 *   C_L2_construct  synthesizing the learner for that episode (telemetry-bound parameter read,
 *                   moment-conditioned order materialization for L_2_from_L3)
 *   plus the episode construction and execution cost of solving the held-out tasks.
 *
 *   Net_N(L_2_baseline) = N * (C_L2_construct_baseline + C_episode_baseline)
 *   Net_N(L_2_from_L3)  = C_L3_construct + N * (C_L2_construct_from_L3 + C_episode_from_L3)
 *   N*_L3 = smallest integer N >= 1 where Net_N(L_2_from_L3) < Net_N(L_2_baseline).
 *
 * N = 1 is reported honestly (NOT_PROMOTED when the recursive meta-construction cost is not yet
 * amortized). N = 10 is PROMOTED only when the fully charged net cost is strictly lower and every
 * held-out output is 100% SHA-256 oracle-exact.
 *
 * Fail-closed rollback:
 *   L_3_bad_regressed      reversed moment order; higher held-out cost -> rollback to L_2_baseline
 *   L_3_bad_ood_overreach  single unverified guess; inexact on the OOD control -> rollback
 * Both roll back to L_2_baseline with verdict NOT_PROMOTED.
 */
import { FRONTIER_HONESTY_CONSTANTS, FRONTIER_HONESTY_FOOTER, roundTo, sha256Json } from "./m608-frontier-l3-contract";
import {
  HELD_OUT_DISTRIBUTIONS,
  OOD_CONTROL_DISTRIBUTIONS,
  STRATEGY_CATALOG,
  buildMetaConstructor,
  constructL3FromL2,
  l2BaselineLearner,
  solveDistributions,
  synthesizeL2Prime,
  type DistributionSolveSummary,
  type LearnerSpec,
  type SealedL2Telemetry,
} from "./m609-l2-constructs-l3-constructor";

export const M610_CONTRACT = "aethel.material-z-frontiers.m610-l3-improves-l2-construction-process/1" as const;
export const M610_MILESTONE = "M610" as const;
export const M610_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M610_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m610-l3-improves-l2-construction-process.ts",
  "scripts/check-m610-l3-improves-l2-construction-process.ts",
]);

export const L2_CONSTRUCT_BASE_COST = 128 as const;
export const L2_CONSTRUCT_ORDER_COST_PER_ENTRY = 4 as const;
export const HORIZON_MAX = 64 as const;

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface LearnerEpisodeCost {
  readonly learnerId: string;
  readonly cL2Construct: number;
  readonly episodeConstructionCost: number;
  readonly episodeExecutionCost: number;
  readonly episodeTotalCost: number;
  readonly heldOutTaskCount: number;
  readonly oracleExactCount: number;
  readonly oracleExactPct: number;
  readonly exploredTotal: number;
}

export function learnerConstructionCost(learner: LearnerSpec): number {
  let entries = 0;
  for (const order of learner.orderByBucket) entries += order.length;
  return L2_CONSTRUCT_BASE_COST + entries * L2_CONSTRUCT_ORDER_COST_PER_ENTRY;
}

export function episodeCost(learner: LearnerSpec, summary: DistributionSolveSummary): LearnerEpisodeCost {
  const cL2Construct = learnerConstructionCost(learner);
  return Object.freeze({
    learnerId: learner.learnerId,
    cL2Construct,
    episodeConstructionCost: summary.constructionCost,
    episodeExecutionCost: summary.executionCost,
    episodeTotalCost: cL2Construct + summary.totalCost,
    heldOutTaskCount: summary.taskCount,
    oracleExactCount: summary.oracleExactCount,
    oracleExactPct: summary.oracleExactPct,
    exploredTotal: summary.exploredTotal,
  });
}

export interface HorizonPoint {
  readonly n: number;
  readonly netBaseline: number;
  readonly netFromL3: number;
  readonly netGainPct: number;
  readonly verdict: PromotionVerdict;
}

export function horizonPoint(n: number, cL3: number, baselineEpisode: number, fromL3Episode: number): HorizonPoint {
  const netBaseline = n * baselineEpisode;
  const netFromL3 = cL3 + n * fromL3Episode;
  const gain = netBaseline === 0 ? 0 : ((netBaseline - netFromL3) / netBaseline) * 100;
  return Object.freeze({
    n,
    netBaseline,
    netFromL3,
    netGainPct: roundTo(gain, 4),
    verdict: netFromL3 < netBaseline ? "PROMOTED" : "NOT_PROMOTED",
  });
}

export interface RollbackRecord {
  readonly candidateId: "L_3_bad_regressed" | "L_3_bad_ood_overreach";
  readonly evaluatedOn: string;
  readonly candidateOracleExactPct: number;
  readonly candidateEpisodeTotalCost: number;
  readonly baselineEpisodeTotalCost: number;
  readonly baselineOracleExactPct: number;
  readonly rolledBackTo: "L_2_baseline";
  readonly verdict: "NOT_PROMOTED";
  readonly rollbackReason: string;
}

export interface M610Manifest {
  readonly contract: typeof M610_CONTRACT;
  readonly milestone: typeof M610_MILESTONE;
  readonly prPosition: typeof M610_PR_POSITION;
  readonly substrate: "CPU_LIVE";
  readonly heldOutDistributionIds: readonly string[];
  readonly oodControlDistributionIds: readonly string[];
  readonly cL3Construct: number;
  readonly baseline: LearnerEpisodeCost;
  readonly fromL3: LearnerEpisodeCost;
  readonly heldOutCostReductionPct: number;
  readonly n1: HorizonPoint;
  readonly n10: HorizonPoint;
  readonly nStarL3: number | null;
  readonly rollbacks: readonly RollbackRecord[];
  readonly rollbacksFailClosed: boolean;
  readonly verdict: "L3_IMPROVES_L2_CONSTRUCTION_PROCESS" | "L3_DOES_NOT_IMPROVE_L2_CONSTRUCTION_PROCESS";
  readonly honesty: typeof FRONTIER_HONESTY_CONSTANTS;
  readonly honestyFooter: string;
  readonly m610ManifestSha256: string;
}

function oodSummary(learner: LearnerSpec): DistributionSolveSummary {
  return solveDistributions(learner, OOD_CONTROL_DISTRIBUTIONS, 0);
}

export function buildM610Manifest(): M610Manifest {
  const built = constructL3FromL2();
  const telemetry: SealedL2Telemetry = built.telemetry;
  const cL3Construct = built.manifest.cL3Construct;

  const baselineLearner = l2BaselineLearner();
  const fromL3Learner = synthesizeL2Prime(built.selected, telemetry);
  const baselineSummary = solveDistributions(baselineLearner, HELD_OUT_DISTRIBUTIONS, 0);
  const fromL3Summary = solveDistributions(fromL3Learner, HELD_OUT_DISTRIBUTIONS, 0);
  const baseline = episodeCost(baselineLearner, baselineSummary);
  const fromL3 = episodeCost(fromL3Learner, fromL3Summary);

  const heldOutCostReductionPct = roundTo(
    ((baseline.episodeTotalCost - fromL3.episodeTotalCost) / baseline.episodeTotalCost) * 100,
    4,
  );

  const n1 = horizonPoint(1, cL3Construct, baseline.episodeTotalCost, fromL3.episodeTotalCost);
  const n10 = horizonPoint(10, cL3Construct, baseline.episodeTotalCost, fromL3.episodeTotalCost);
  let nStarL3: number | null = null;
  for (let n = 1; n <= HORIZON_MAX; n++) {
    if (horizonPoint(n, cL3Construct, baseline.episodeTotalCost, fromL3.episodeTotalCost).verdict === "PROMOTED") {
      nStarL3 = n;
      break;
    }
  }

  const regressedMeta = buildMetaConstructor("L3_REVERSED_MOMENT_SPECIALIST", telemetry);
  const regressedLearner = synthesizeL2Prime(regressedMeta, telemetry);
  const regressedSummary = solveDistributions(regressedLearner, HELD_OUT_DISTRIBUTIONS, 0);
  const regressedEpisode = episodeCost(regressedLearner, regressedSummary);

  const overreachMeta = buildMetaConstructor("L3_SINGLE_GUESS_MOMENT", telemetry);
  const overreachLearner = synthesizeL2Prime(overreachMeta, telemetry);
  const overreachOod = oodSummary(overreachLearner);
  const baselineOod = oodSummary(baselineLearner);
  const overreachEpisode = episodeCost(overreachLearner, overreachOod);
  const baselineOodEpisode = episodeCost(baselineLearner, baselineOod);

  const regressedBad =
    regressedEpisode.oracleExactPct < 100 || regressedEpisode.episodeTotalCost >= baseline.episodeTotalCost;
  const overreachBad =
    overreachEpisode.oracleExactPct < 100 || overreachEpisode.episodeTotalCost >= baselineOodEpisode.episodeTotalCost;

  const rollbacks: RollbackRecord[] = [
    Object.freeze({
      candidateId: "L_3_bad_regressed" as const,
      evaluatedOn: "HELD_OUT_UNSEEN_CROSS_DOMAIN",
      candidateOracleExactPct: regressedEpisode.oracleExactPct,
      candidateEpisodeTotalCost: regressedEpisode.episodeTotalCost,
      baselineEpisodeTotalCost: baseline.episodeTotalCost,
      baselineOracleExactPct: baseline.oracleExactPct,
      rolledBackTo: "L_2_baseline" as const,
      verdict: "NOT_PROMOTED" as const,
      rollbackReason: regressedBad
        ? "Regressed L_3 does not reduce fully charged held-out cost versus L_2_baseline; rolled back"
        : "UNEXPECTED_REGRESSED_CANDIDATE_NOT_WORSE",
    }),
    Object.freeze({
      candidateId: "L_3_bad_ood_overreach" as const,
      evaluatedOn: "OOD_CONTROL",
      candidateOracleExactPct: overreachEpisode.oracleExactPct,
      candidateEpisodeTotalCost: overreachEpisode.episodeTotalCost,
      baselineEpisodeTotalCost: baselineOodEpisode.episodeTotalCost,
      baselineOracleExactPct: baselineOodEpisode.oracleExactPct,
      rolledBackTo: "L_2_baseline" as const,
      verdict: "NOT_PROMOTED" as const,
      rollbackReason:
        overreachEpisode.oracleExactPct < 100
          ? "OOD overreach accepted unverified outputs below 100% SHA-256 oracle exactness; rolled back"
          : overreachBad
            ? "OOD overreach did not beat L_2_baseline; rolled back"
            : "UNEXPECTED_OOD_OVERREACH_ACCEPTED",
    }),
  ];

  const rollbacksFailClosed =
    regressedBad &&
    overreachBad &&
    rollbacks.every((r) => r.rolledBackTo === "L_2_baseline" && r.verdict === "NOT_PROMOTED");

  const improved =
    n1.verdict === "NOT_PROMOTED" &&
    n10.verdict === "PROMOTED" &&
    nStarL3 !== null &&
    nStarL3 > 1 &&
    fromL3.oracleExactPct === 100 &&
    baseline.oracleExactPct === 100 &&
    rollbacksFailClosed;

  const body = {
    contract: M610_CONTRACT,
    milestone: M610_MILESTONE,
    prPosition: M610_PR_POSITION,
    substrate: "CPU_LIVE" as const,
    heldOutDistributionIds: Object.freeze(HELD_OUT_DISTRIBUTIONS.map((d) => d.distributionId)),
    oodControlDistributionIds: Object.freeze(OOD_CONTROL_DISTRIBUTIONS.map((d) => d.distributionId)),
    cL3Construct,
    baseline,
    fromL3,
    heldOutCostReductionPct,
    n1,
    n10,
    nStarL3,
    rollbacks: Object.freeze(rollbacks),
    rollbacksFailClosed,
    verdict: (improved
      ? "L3_IMPROVES_L2_CONSTRUCTION_PROCESS"
      : "L3_DOES_NOT_IMPROVE_L2_CONSTRUCTION_PROCESS") as M610Manifest["verdict"],
    honesty: FRONTIER_HONESTY_CONSTANTS,
    honestyFooter: FRONTIER_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, m610ManifestSha256: sha256Json(body) });
}

export function verifyM610Manifest(candidate: unknown): { accepted: boolean; reasons: string[] } {
  if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
    return { accepted: false, reasons: ["NOT_AN_OBJECT"] };
  }
  const c = candidate as Record<string, unknown>;
  const expected = buildM610Manifest();
  const reasons: string[] = [];
  if (c.m610ManifestSha256 !== expected.m610ManifestSha256) reasons.push("MANIFEST_SHA256_MISMATCH");
  if (c.cL3Construct !== expected.cL3Construct) reasons.push("C_L3_CONSTRUCT_MISMATCH");
  if (c.nStarL3 !== expected.nStarL3) reasons.push("N_STAR_MISMATCH");
  const { m610ManifestSha256, ...rest } = c;
  if (sha256Json(rest) !== m610ManifestSha256) reasons.push("BODY_HASH_MISMATCH");
  void STRATEGY_CATALOG;
  return { accepted: reasons.length === 0, reasons };
}
