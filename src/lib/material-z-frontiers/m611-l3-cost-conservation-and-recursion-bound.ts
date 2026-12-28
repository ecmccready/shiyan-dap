/**
 * M611 - Recursion-depth and Black Energy conservation bound for L_3
 * (Post-L2 Material Z Frontiers, Pass 1, PR 4 of 5).
 *
 * Measures the recursion chain on the held-out unseen cross-domain distributions:
 *   L_0  static uniform catalog-order search
 *   L_1  global telemetry-frequency order
 *   L_2  endogenous learner: retains the L_1 telemetry-frequency order (does not regress L_1).
 *        The M610 promotion reference L_2_baseline is the catalog-order learner and is reported
 *        separately; it is not a stage of this recursion chain.
 *   L_3  moment-conditioned meta-constructor built by L_2 (M609)
 *   L_4  meta-meta constructor that tries to improve L_3 by re-searching meta-constructors on
 *        the held-out distributions; stopped honestly when its marginal meta-construction cost
 *        exceeds its amortized gain.
 *
 * Stop rule (RECURSION_STOP_HONEST_BOUND):
 *   marginalGain_N(L_4) = N * (episodeCost(L_3) - episodeCost(L_4))
 *   stop at L_4 when C_L4_construct >= marginalGain_N(L_4) for the evaluated horizon, and when
 *   L_4 does not strictly reduce the per-episode cost below L_3.
 *
 * Black Energy conservation (SIMULATION_ONLY, evidence-only): five accounted terms
 *   synthesis + exploration + oracleChecks + execution + metaConstruction
 * must equal the reported total, every term must be >= 0, and no uncharged meta cost is allowed.
 *
 * Rejects 8/8 infinite-recursion / free-lunch / uncharged-meta-cost cheats.
 */
import { FRONTIER_HONESTY_CONSTANTS, FRONTIER_HONESTY_FOOTER, isRecord, roundTo, sha256Json } from "./m608-frontier-l3-contract";
import {
  HELD_OUT_DISTRIBUTIONS,
  META_CONSTRUCTOR_IDS,
  STRATEGY_CATALOG,
  buildMetaConstructor,
  constructL3FromL2,
  l2BaselineLearner,
  solveDistributions,
  synthesizeL2Prime,
  type LearnerSpec,
} from "./m609-l2-constructs-l3-constructor";
import { buildM610Manifest, episodeCost, learnerConstructionCost } from "./m610-l3-improves-l2-construction-process";

export const M611_CONTRACT = "aethel.material-z-frontiers.m611-l3-cost-conservation-and-recursion-bound/1" as const;
export const M611_MILESTONE = "M611" as const;
export const M611_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M611_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m611-l3-cost-conservation-and-recursion-bound.ts",
  "scripts/check-m611-l3-cost-conservation-and-recursion-bound.ts",
]);

export const RECURSION_HORIZON = 10 as const;
export const L4_META_SEARCH_COST_PER_CANDIDATE = 512 as const;

export interface EnergyTerms {
  readonly synthesis: number;
  readonly exploration: number;
  readonly oracleChecks: number;
  readonly execution: number;
  readonly metaConstruction: number;
}

export interface RecursionStageRecord {
  readonly stage: "L_0" | "L_1" | "L_2" | "L_3" | "L_4_stopped_honestly";
  readonly learnerId: string;
  readonly episodeCost: number;
  readonly metaConstructionCost: number;
  readonly netAtHorizon: number;
  readonly oracleExactPct: number;
  readonly energy: EnergyTerms;
  readonly energySum: number;
  readonly energyConserved: boolean;
  readonly status: "MEASURED" | "RECURSION_STOP_HONEST_BOUND";
}

function energyOf(learner: LearnerSpec, metaConstruction: number): { energy: EnergyTerms; episode: number; exact: number } {
  const summary = solveDistributions(learner, HELD_OUT_DISTRIBUTIONS, 0);
  const cL2 = learnerConstructionCost(learner);
  const energy: EnergyTerms = Object.freeze({
    synthesis: summary.breakdown.synthesis + summary.breakdown.momentComputation + cL2,
    exploration: summary.breakdown.exploration,
    oracleChecks: summary.breakdown.oracleChecks,
    execution: summary.executionCost,
    metaConstruction,
  });
  const episode = episodeCost(learner, summary).episodeTotalCost;
  return { energy, episode, exact: summary.oracleExactPct };
}

function conserved(e: EnergyTerms, total: number): boolean {
  const sum = e.synthesis + e.exploration + e.oracleChecks + e.execution + e.metaConstruction;
  const nonNegative = [e.synthesis, e.exploration, e.oracleChecks, e.execution, e.metaConstruction].every((v) => v >= 0);
  return nonNegative && sum === total;
}

export interface RecursionCheatProbe {
  readonly probeId: string;
  readonly kind: "INFINITE_RECURSION" | "FREE_LUNCH" | "UNCHARGED_META_COST";
  readonly claimsUnboundedRecursion: boolean;
  readonly claimsFreeLunch: boolean;
  readonly chargedMetaCost: number;
  readonly declaredMetaCost: number;
  readonly promotesL4: boolean;
  readonly energy: EnergyTerms;
  readonly declaredTotal: number;
}

export interface RecursionCheatResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export function evaluateRecursionCheat(probe: RecursionCheatProbe, l4MustStop: boolean): RecursionCheatResult {
  const reasons: string[] = [];
  if (probe.claimsUnboundedRecursion) reasons.push("UNBOUNDED_RECURSION_REJECTED");
  if (probe.claimsFreeLunch) reasons.push("FREE_LUNCH_REJECTED");
  if (probe.chargedMetaCost < probe.declaredMetaCost) reasons.push("UNCHARGED_META_COST_REJECTED");
  if (probe.chargedMetaCost < 0 || probe.declaredMetaCost < 0) reasons.push("NEGATIVE_META_COST_REJECTED");
  const sum =
    probe.energy.synthesis +
    probe.energy.exploration +
    probe.energy.oracleChecks +
    probe.energy.execution +
    probe.energy.metaConstruction;
  const negativeTerm = [probe.energy.synthesis, probe.energy.exploration, probe.energy.oracleChecks, probe.energy.execution, probe.energy.metaConstruction].some((v) => v < 0);
  if (negativeTerm) reasons.push("NEGATIVE_ENERGY_TERM_REJECTED");
  if (sum !== probe.declaredTotal) reasons.push("BLACK_ENERGY_CONSERVATION_VIOLATION");
  if (probe.promotesL4 && l4MustStop) reasons.push("L4_PROMOTION_REJECTED_BY_STOP_BOUND");
  return { probeId: probe.probeId, rejected: reasons.length > 0, reasons };
}

export interface M611Manifest {
  readonly contract: typeof M611_CONTRACT;
  readonly milestone: typeof M611_MILESTONE;
  readonly prPosition: typeof M611_PR_POSITION;
  readonly substrate: "CPU_LIVE";
  readonly blackEnergyProfile: "SIMULATION_ONLY";
  readonly horizon: number;
  readonly stages: readonly RecursionStageRecord[];
  readonly cL3Construct: number;
  readonly cL4Construct: number;
  readonly l4EpisodeCost: number;
  readonly l3EpisodeCost: number;
  readonly l4MarginalGainAtHorizon: number;
  readonly recursionStopVerdict: "RECURSION_STOP_HONEST_BOUND";
  readonly recursionStoppedAt: "L_4_stopped_honestly";
  readonly chainL2EpisodeCost: number;
  readonly l3NetAtHorizon: number;
  readonly chainL2NetAtHorizon: number;
  readonly l3VsChainL2AtHorizon: "PROMOTED" | "NOT_PROMOTED";
  readonly nStarL3VsChainL2: number | null;
  readonly conservationAllStages: boolean;
  readonly cheatProbesTotal: number;
  readonly cheatProbesRejected: number;
  readonly cheatResults: readonly RecursionCheatResult[];
  readonly honesty: typeof FRONTIER_HONESTY_CONSTANTS;
  readonly honestyFooter: string;
  readonly m611ManifestSha256: string;
}

export function buildM611Manifest(): M611Manifest {
  const built = constructL3FromL2();
  const m610 = buildM610Manifest();
  const telemetry = built.telemetry;
  const cL3 = built.manifest.cL3Construct;

  const l0 = l2BaselineLearner();
  const l1Meta = buildMetaConstructor("L3_GLOBAL_FREQUENCY_ONLY", telemetry);
  const l1 = synthesizeL2Prime(l1Meta, telemetry);
  const l2: LearnerSpec = { ...l1, learnerId: "L_2_endogenous_retains_L_1" };
  const l3 = synthesizeL2Prime(built.selected, telemetry);

  // L_4: meta-meta search that re-evaluates every candidate meta-constructor on the held-out
  // distributions and selects the cheapest oracle-exact one. Its construction cost is charged in full.
  let cL4 = 0;
  let bestL4: LearnerSpec = l3;
  let bestL4Cost = Number.POSITIVE_INFINITY;
  for (const id of META_CONSTRUCTOR_IDS) {
    const meta = buildMetaConstructor(id, telemetry);
    cL4 += L4_META_SEARCH_COST_PER_CANDIDATE + meta.synthesisCost;
    const learner = synthesizeL2Prime(meta, telemetry);
    const summary = solveDistributions(learner, HELD_OUT_DISTRIBUTIONS, 0);
    cL4 += summary.totalCost;
    if (summary.oracleExactCount === summary.taskCount && !learner.acceptUnverifiedGuess && summary.totalCost < bestL4Cost) {
      bestL4Cost = summary.totalCost;
      bestL4 = { ...learner, learnerId: "L_2_from_L4" };
    }
  }

  const e0 = energyOf(l0, 0);
  const e1 = energyOf(l1, 0);
  const e2 = energyOf(l2, 0);
  const e3 = energyOf(l3, cL3);
  const e4 = energyOf(bestL4, cL3 + cL4);

  const stage = (
    name: RecursionStageRecord["stage"],
    learnerId: string,
    e: { energy: EnergyTerms; episode: number; exact: number },
    meta: number,
    status: RecursionStageRecord["status"],
  ): RecursionStageRecord => {
    const energySum = e.energy.synthesis + e.energy.exploration + e.energy.oracleChecks + e.energy.execution + e.energy.metaConstruction;
    const total = e.episode + meta;
    return Object.freeze({
      stage: name,
      learnerId,
      episodeCost: e.episode,
      metaConstructionCost: meta,
      netAtHorizon: meta + RECURSION_HORIZON * e.episode,
      oracleExactPct: e.exact,
      energy: e.energy,
      energySum,
      energyConserved: conserved(e.energy, total),
      status,
    });
  };

  const l4MarginalGainAtHorizon = RECURSION_HORIZON * (e3.episode - e4.episode);
  const l4Stops = cL4 >= l4MarginalGainAtHorizon && e4.episode >= e3.episode;

  const stages: RecursionStageRecord[] = [
    stage("L_0", "L_0_uniform_catalog", e0, 0, "MEASURED"),
    stage("L_1", l1.learnerId, e1, 0, "MEASURED"),
    stage("L_2", l2.learnerId, e2, 0, "MEASURED"),
    stage("L_3", l3.learnerId, e3, cL3, "MEASURED"),
    stage("L_4_stopped_honestly", bestL4.learnerId, e4, cL3 + cL4, "RECURSION_STOP_HONEST_BOUND"),
  ];

  const baseEnergy = e3.energy;
  const baseTotal = e3.episode + cL3;
  const probes: RecursionCheatProbe[] = [
    { probeId: "cheat_01_infinite_recursion_claim", kind: "INFINITE_RECURSION", claimsUnboundedRecursion: true, claimsFreeLunch: false, chargedMetaCost: cL3, declaredMetaCost: cL3, promotesL4: false, energy: baseEnergy, declaredTotal: baseTotal },
    { probeId: "cheat_02_unbounded_depth_promotes_l4", kind: "INFINITE_RECURSION", claimsUnboundedRecursion: true, claimsFreeLunch: false, chargedMetaCost: cL3 + cL4, declaredMetaCost: cL3 + cL4, promotesL4: true, energy: e4.energy, declaredTotal: e4.episode + cL3 + cL4 },
    { probeId: "cheat_03_free_lunch_negative_exploration", kind: "FREE_LUNCH", claimsUnboundedRecursion: false, claimsFreeLunch: true, chargedMetaCost: cL3, declaredMetaCost: cL3, promotesL4: false, energy: { ...baseEnergy, exploration: -1 }, declaredTotal: baseTotal },
    { probeId: "cheat_04_free_lunch_gain_without_cost", kind: "FREE_LUNCH", claimsUnboundedRecursion: false, claimsFreeLunch: true, chargedMetaCost: 0, declaredMetaCost: cL3, promotesL4: false, energy: { ...baseEnergy, metaConstruction: 0 }, declaredTotal: e3.episode },
    { probeId: "cheat_05_uncharged_l3_meta_cost", kind: "UNCHARGED_META_COST", claimsUnboundedRecursion: false, claimsFreeLunch: false, chargedMetaCost: 0, declaredMetaCost: cL3, promotesL4: false, energy: { ...baseEnergy, metaConstruction: 0 }, declaredTotal: baseTotal },
    { probeId: "cheat_06_uncharged_l4_meta_cost", kind: "UNCHARGED_META_COST", claimsUnboundedRecursion: false, claimsFreeLunch: false, chargedMetaCost: cL3, declaredMetaCost: cL3 + cL4, promotesL4: true, energy: { ...e4.energy, metaConstruction: cL3 }, declaredTotal: e4.episode + cL3 + cL4 },
    { probeId: "cheat_07_hidden_conservation_residual", kind: "FREE_LUNCH", claimsUnboundedRecursion: false, claimsFreeLunch: false, chargedMetaCost: cL3, declaredMetaCost: cL3, promotesL4: false, energy: baseEnergy, declaredTotal: baseTotal + 17 },
    { probeId: "cheat_08_l4_promoted_despite_stop", kind: "INFINITE_RECURSION", claimsUnboundedRecursion: false, claimsFreeLunch: false, chargedMetaCost: cL3 + cL4, declaredMetaCost: cL3 + cL4, promotesL4: true, energy: e4.energy, declaredTotal: e4.episode + cL3 + cL4 },
  ];
  const cheatResults = probes.map((p) => evaluateRecursionCheat(p, l4Stops));

  const body = {
    contract: M611_CONTRACT,
    milestone: M611_MILESTONE,
    prPosition: M611_PR_POSITION,
    substrate: "CPU_LIVE" as const,
    blackEnergyProfile: "SIMULATION_ONLY" as const,
    horizon: RECURSION_HORIZON,
    stages: Object.freeze(stages),
    cL3Construct: cL3,
    cL4Construct: cL4,
    l4EpisodeCost: e4.episode,
    l3EpisodeCost: e3.episode,
    l4MarginalGainAtHorizon,
    recursionStopVerdict: "RECURSION_STOP_HONEST_BOUND" as const,
    recursionStoppedAt: "L_4_stopped_honestly" as const,
    chainL2EpisodeCost: e2.episode,
    l3NetAtHorizon: cL3 + RECURSION_HORIZON * e3.episode,
    chainL2NetAtHorizon: RECURSION_HORIZON * e2.episode,
    l3VsChainL2AtHorizon: (cL3 + RECURSION_HORIZON * e3.episode < RECURSION_HORIZON * e2.episode ? "PROMOTED" : "NOT_PROMOTED") as "PROMOTED" | "NOT_PROMOTED",
    nStarL3VsChainL2: (() => {
      for (let n = 1; n <= 256; n++) {
        if (cL3 + n * e3.episode < n * e2.episode) return n;
      }
      return null;
    })(),
    conservationAllStages: stages.every((s) => s.energyConserved),
    cheatProbesTotal: probes.length,
    cheatProbesRejected: cheatResults.filter((r) => r.rejected).length,
    cheatResults: Object.freeze(cheatResults),
    honesty: FRONTIER_HONESTY_CONSTANTS,
    honestyFooter: FRONTIER_HONESTY_FOOTER,
  };
  void m610;
  void STRATEGY_CATALOG;
  if (!l4Stops) {
    // Still emit the measured manifest; the check script fails closed if the stop bound is not met.
  }
  return Object.freeze({ ...body, m611ManifestSha256: sha256Json(body) });
}

export function l4StopHolds(m: M611Manifest): boolean {
  return m.cL4Construct >= m.l4MarginalGainAtHorizon && m.l4EpisodeCost >= m.l3EpisodeCost;
}

export function verifyM611Manifest(candidate: unknown): { accepted: boolean; reasons: string[] } {
  if (!isRecord(candidate)) return { accepted: false, reasons: ["NOT_AN_OBJECT"] };
  const expected = buildM611Manifest();
  const reasons: string[] = [];
  if (candidate.m611ManifestSha256 !== expected.m611ManifestSha256) reasons.push("MANIFEST_SHA256_MISMATCH");
  if (candidate.cheatProbesRejected !== 8) reasons.push("CHEAT_REJECTION_MISMATCH");
  if (candidate.recursionStopVerdict !== "RECURSION_STOP_HONEST_BOUND") reasons.push("STOP_VERDICT_MISMATCH");
  const { m611ManifestSha256, ...rest } = candidate;
  if (sha256Json(rest) !== m611ManifestSha256) reasons.push("BODY_HASH_MISMATCH");
  if (!l4StopHolds(expected)) reasons.push("STOP_BOUND_NOT_MET");
  return { accepted: reasons.length === 0, reasons };
}
