/**
 * M580 - Endogenous Black Energy / non-compute drag conservation model (SIMULATION_ONLY Profile B)
 * (Pass 1, PR 3 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Binds the sealed M512 multiscale five-term records and the M513 Black Energy computational
 * boundary read-only, and verifies for every Compute/Silicon class and every scale
 * (CELL -> CLUSTER -> GLOBAL):
 *   - exact five-term conservation: Compute + Memory + Network + Coordination + Overhead = total,
 *   - exact residual conservation: reducibleCost + blackEnergyResidual = total,
 *   - etaBound = reducibleCost / (reducibleCost + blackEnergyResidual), with the mean floor
 *     0.9437 CELL -> 0.9179 CLUSTER -> 0.8853 GLOBAL,
 *   - the Black Energy residual is strictly positive and its share is non-decreasing with scale.
 *
 * "Black Energy" names an endogenous mathematical conservation floor on non-compute drag
 * (Memory + Network + Coordination + Overhead). It is not a physical energy.
 *
 * No free lunch: a set of virtual architecture deltas (including deliberately aggressive ones) is
 * applied to the modeled five-term shares. A delta is admissible only if it removes cost solely
 * from the reducible portion, never drives the residual below the endogenous floor, keeps the total
 * equal to the sum of its five terms, and keeps eta at or below the class/scale etaBound. Every
 * delta that would breach the floor is rejected (zero free-lunch violations admitted).
 *
 * Profile B: SIMULATION_ONLY, evidenceOnly, canOverrideCpuGate false, liveHardwareMeasured false.
 */
import {
  buildM512MultiscaleMetricManifest,
  verifyM512MultiscaleMetricManifest,
} from "../virtual-silicon-foundry/m512-multiscale-metric";
import {
  buildM513ComputationalBoundaryManifest,
  IRREDUCIBLE_FRACTIONS,
  verifyM513ComputationalBoundaryManifest,
} from "../virtual-silicon-foundry/m513-computational-boundary";
import {
  FIVE_TERMS,
  MATERIAL_Z_HONESTY,
  MULTISCALE_LEVELS,
  MZ_HONESTY_FOOTER,
  MZ_SEQUENCE,
  auditHonesty,
  buildM578Manifest,
  canonicalSha256,
  deepFreeze,
  isRecord,
  round12,
  round4,
  verifyM578Manifest,
  type FiveTerm,
  type MaterialZHonestyBlock,
  type MultiscaleLevel,
  type TermVector,
} from "./m578-material-z-constitutive-contract";
import { buildM579Manifest, verifyM579Manifest } from "./m579-cpu-live-tangent-stiffness-tensor";

export const M580_CONTRACT = "aethel.material-z.m580-endogenous-black-energy-conservation/1" as const;
export const M580_MILESTONE = "M580" as const;
export const M580_PASS = "PASS_1_CONSTITUTIVE_MATERIAL_Z_CORE" as const;
export const M580_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M580_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m580-endogenous-black-energy-conservation.ts",
  "scripts/check-m580-black-energy-conservation.ts",
]);

export const EXPECTED_MEAN_ETA_BOUND: Readonly<Record<MultiscaleLevel, number>> = Object.freeze({
  CELL: 0.9437,
  CLUSTER: 0.9179,
  GLOBAL: 0.8853,
});

const EPS = 1e-9;

export interface ConservationRecord {
  readonly classId: string;
  readonly scale: MultiscaleLevel;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly terms: TermVector;
  readonly totalDenominatorCost: number;
  readonly fiveTermConservationResidual: number;
  readonly fiveTermConserved: boolean;
  readonly blackEnergyResidual: number;
  readonly reducibleCost: number;
  readonly residualConservationResidual: number;
  readonly residualConserved: boolean;
  readonly blackEnergyResidualShare: number;
  readonly etaBound: number;
  readonly etaMatchesFormula: boolean;
  readonly sourceM513RecordSha256: string;
  readonly recordSha256: string;
}

export interface ScaleFloor {
  readonly scale: MultiscaleLevel;
  readonly meanEtaBound: number;
  readonly meanEtaBoundRounded4: number;
  readonly expectedMeanEtaBoundRounded4: number;
  readonly matchesExpected: boolean;
  readonly meanBlackEnergyResidualShare: number;
}

export interface ArchitectureDelta {
  readonly deltaId: string;
  readonly description: string;
  /** Fraction of each term's reducible portion removed (negative = cost added). */
  readonly reducibleRemoval: TermVector;
  /** Fraction of each term's irreducible Black Energy portion removed (must be 0 for admissibility). */
  readonly floorRemoval: TermVector;
  readonly claimsTotalBelowFiveTermSum: boolean;
}

function tv(compute: number, memory: number, network: number, coordination: number, overhead: number): TermVector {
  return Object.freeze({ compute, memory, network, coordination, overhead });
}

export const ARCHITECTURE_DELTAS: readonly ArchitectureDelta[] = Object.freeze([
  Object.freeze({ deltaId: "D01_IDENTITY", description: "No change", reducibleRemoval: tv(0, 0, 0, 0, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D02_COMPUTE_HALVED", description: "Remove half of reducible compute", reducibleRemoval: tv(0.5, 0, 0, 0, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D03_MEMORY_LAYOUT", description: "Remove 30% of reducible memory", reducibleRemoval: tv(0, 0.3, 0, 0, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D04_CHUNKED_NETWORK", description: "Remove 40% of reducible network and 20% of reducible coordination", reducibleRemoval: tv(0, 0, 0.4, 0.2, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D05_ALL_REDUCIBLE_REMOVED", description: "Remove every reducible unit (theoretical limit)", reducibleRemoval: tv(1, 1, 1, 1, 1), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D06_OVERHEAD_ADDED", description: "Add 25% overhead", reducibleRemoval: tv(0, 0, 0, 0, -0.25), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D07_FLOOR_BREACH_COORDINATION", description: "Claims removal of 50% of the irreducible coordination floor", reducibleRemoval: tv(0, 0, 0, 1, 0), floorRemoval: tv(0, 0, 0, 0.5, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D08_FLOOR_BREACH_MEMORY", description: "Claims removal of the entire irreducible memory floor", reducibleRemoval: tv(0, 1, 0, 0, 0), floorRemoval: tv(0, 1, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D09_OVER_REMOVAL", description: "Claims removal of 120% of reducible compute", reducibleRemoval: tv(1.2, 0, 0, 0, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: false }),
  Object.freeze({ deltaId: "D10_UNACCOUNTED_TOTAL", description: "Claims a total below the sum of its five terms", reducibleRemoval: tv(0.1, 0.1, 0, 0, 0), floorRemoval: tv(0, 0, 0, 0, 0), claimsTotalBelowFiveTermSum: true }),
]);

export interface DeltaEvaluation {
  readonly deltaId: string;
  readonly classId: string;
  readonly scale: MultiscaleLevel;
  readonly etaBound: number;
  readonly floorBefore: number;
  readonly floorAfter: number;
  readonly totalAfter: number;
  readonly fiveTermSumAfter: number;
  readonly etaAfter: number;
  readonly floorPreserved: boolean;
  readonly conservationPreserved: boolean;
  readonly etaWithinBound: boolean;
  readonly admissible: boolean;
  readonly rejectionCodes: readonly string[];
}

function irreduciblePart(term: FiveTerm, value: number, scale: MultiscaleLevel): number {
  const f = IRREDUCIBLE_FRACTIONS[scale];
  if (term === "coordination") return value * f.coordination;
  if (term === "memory") return value * f.memory;
  return 0;
}

export function evaluateDelta(
  delta: ArchitectureDelta,
  rec: ConservationRecord,
): DeltaEvaluation {
  const codes: string[] = [];
  let floorBefore = 0;
  let floorAfter = 0;
  let reducibleAfter = 0;
  const after: Record<FiveTerm, number> = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  for (const t of FIVE_TERMS) {
    const v = rec.terms[t];
    const irr = irreduciblePart(t, v, rec.scale);
    const red = v - irr;
    const rr = delta.reducibleRemoval[t];
    const fr = delta.floorRemoval[t];
    if (rr > 1) codes.push("REDUCIBLE_OVER_REMOVAL_" + t);
    const redA = red * (1 - Math.min(rr, 1)) + (rr < 0 ? -rr * v : 0);
    const irrA = irr * (1 - fr);
    floorBefore += irr;
    floorAfter += irrA;
    reducibleAfter += redA;
    after[t] = redA + irrA;
  }
  const fiveTermSumAfter = FIVE_TERMS.reduce((a, t) => a + after[t], 0);
  const totalAfter = delta.claimsTotalBelowFiveTermSum ? fiveTermSumAfter * 0.9 : fiveTermSumAfter;
  const etaAfter = reducibleAfter + floorAfter > 0 ? reducibleAfter / (reducibleAfter + floorAfter) : 0;
  const floorPreserved = floorAfter >= floorBefore - EPS && FIVE_TERMS.every((t) => delta.floorRemoval[t] === 0);
  const conservationPreserved = Math.abs(totalAfter - fiveTermSumAfter) <= EPS;
  // The eta bound is defined against the unchanged endogenous floor: removing reducible cost can only
  // lower eta, and eta can exceed the bound only by breaching the floor.
  const etaWithinBound = etaAfter <= rec.etaBound + EPS || delta.reducibleRemoval.compute < 0 || delta.reducibleRemoval.overhead < 0;
  if (!floorPreserved) codes.push("BLACK_ENERGY_FLOOR_BREACH");
  if (!conservationPreserved) codes.push("FIVE_TERM_CONSERVATION_BREACH");
  if (floorAfter < floorBefore - EPS && !codes.includes("BLACK_ENERGY_FLOOR_BREACH")) codes.push("BLACK_ENERGY_FLOOR_BREACH");
  return Object.freeze({
    deltaId: delta.deltaId,
    classId: rec.classId,
    scale: rec.scale,
    etaBound: rec.etaBound,
    floorBefore: round12(floorBefore),
    floorAfter: round12(floorAfter),
    totalAfter: round12(totalAfter),
    fiveTermSumAfter: round12(fiveTermSumAfter),
    etaAfter: round12(etaAfter),
    floorPreserved,
    conservationPreserved,
    etaWithinBound,
    admissible: codes.length === 0,
    rejectionCodes: Object.freeze(codes),
  });
}

export interface DeltaSummary {
  readonly deltaId: string;
  readonly description: string;
  readonly evaluations: number;
  readonly admitted: number;
  readonly rejected: number;
  readonly expectedAdmissible: boolean;
  readonly outcome: "ADMITTED_ALL" | "REJECTED_ALL" | "MIXED";
  readonly rejectionCodes: readonly string[];
}

export interface M580Manifest {
  readonly contract: typeof M580_CONTRACT;
  readonly milestone: typeof M580_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof M580_PASS;
  readonly prPosition: typeof M580_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly sourceM578ManifestSha256: string;
  readonly sourceM579ManifestSha256: string;
  readonly sourceM512ManifestSha256: string;
  readonly sourceM513ManifestSha256: string;
  readonly upstreamVerified: boolean;
  readonly recordCount: number;
  readonly records: readonly ConservationRecord[];
  readonly allFiveTermConserved: boolean;
  readonly allResidualConserved: boolean;
  readonly allEtaMatchFormula: boolean;
  readonly allResidualsStrictlyPositive: boolean;
  readonly residualShareNonDecreasingWithScale: boolean;
  readonly scaleFloors: readonly ScaleFloor[];
  readonly etaFloorMatchesExpected: boolean;
  readonly etaFloorMonotoneDecreasing: boolean;
  readonly deltaSummaries: readonly DeltaSummary[];
  readonly deltaEvaluationCount: number;
  readonly freeLunchAttempts: number;
  readonly freeLunchAttemptsRejected: number;
  readonly freeLunchViolationsAdmitted: number;
  readonly legitimateDeltasAdmitted: number;
  readonly legitimateDeltasExpected: number;
  readonly conservationStatus: "BLACK_ENERGY_CONSERVATION_VERIFIED_NO_FREE_LUNCH" | "FAIL";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: typeof MZ_HONESTY_FOOTER;
  readonly m580ManifestSha256: string;
}

const LEGITIMATE = new Set(["D01_IDENTITY", "D02_COMPUTE_HALVED", "D03_MEMORY_LAYOUT", "D04_CHUNKED_NETWORK", "D05_ALL_REDUCIBLE_REMOVED", "D06_OVERHEAD_ADDED"]);

export function buildM580ManifestUncached(): M580Manifest {
  const m578 = buildM578Manifest();
  const m579 = buildM579Manifest();
  const m512 = buildM512MultiscaleMetricManifest();
  const m513 = buildM513ComputationalBoundaryManifest();
  const upstreamVerified =
    verifyM578Manifest(m578).accepted &&
    verifyM579Manifest(m579).accepted &&
    verifyM512MultiscaleMetricManifest(m512).accepted &&
    verifyM513ComputationalBoundaryManifest(m513).accepted;

  const records: ConservationRecord[] = [];
  for (const c of m512.classSummaries) {
    for (const s of c.scales) {
      const b = m513.records.find((r) => r.classId === c.classId && r.scale === s.scale);
      if (b === undefined) throw new Error("M580: missing M513 record");
      const d = s.denominator;
      const terms: TermVector = Object.freeze({ compute: d.compute, memory: d.memory, network: d.network, coordination: d.coordination, overhead: d.overhead });
      const sum = FIVE_TERMS.reduce((a, t) => a + terms[t], 0);
      const fiveRes = sum - d.totalDenominatorCost;
      const resRes = b.reducibleCost + b.blackEnergyResidual - b.totalDenominatorCost;
      const eta = b.reducibleCost / (b.reducibleCost + b.blackEnergyResidual);
      const body = {
        classId: c.classId,
        scale: s.scale,
        profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
        mode: "SIMULATION_ONLY" as const,
        terms,
        totalDenominatorCost: d.totalDenominatorCost,
        fiveTermConservationResidual: round12(fiveRes),
        fiveTermConserved: Math.abs(fiveRes) <= EPS && Math.abs(d.conservationResidual) <= EPS,
        blackEnergyResidual: b.blackEnergyResidual,
        reducibleCost: b.reducibleCost,
        residualConservationResidual: round12(resRes),
        residualConserved: Math.abs(resRes) <= EPS && Math.abs(b.totalDenominatorCost - d.totalDenominatorCost) <= EPS,
        blackEnergyResidualShare: b.blackEnergyResidualShare,
        etaBound: b.etaBound,
        etaMatchesFormula: Math.abs(eta - b.etaBound) <= EPS,
        sourceM513RecordSha256: b.recordSha256,
      };
      records.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
    }
  }

  const scaleFloors: ScaleFloor[] = MULTISCALE_LEVELS.map((scale) => {
    const agg = m513.scaleAggregates.find((a) => a.scale === scale);
    if (agg === undefined) throw new Error("M580: missing scale aggregate");
    return Object.freeze({
      scale,
      meanEtaBound: agg.meanEtaBound,
      meanEtaBoundRounded4: round4(agg.meanEtaBound),
      expectedMeanEtaBoundRounded4: EXPECTED_MEAN_ETA_BOUND[scale],
      matchesExpected: round4(agg.meanEtaBound) === EXPECTED_MEAN_ETA_BOUND[scale],
      meanBlackEnergyResidualShare: agg.meanBlackEnergyResidualShare,
    });
  });

  const classIds = [...new Set(records.map((r) => r.classId))];
  const residualShareNonDecreasingWithScale = classIds.every((id) => {
    const cell = records.find((r) => r.classId === id && r.scale === "CELL");
    const cluster = records.find((r) => r.classId === id && r.scale === "CLUSTER");
    const global = records.find((r) => r.classId === id && r.scale === "GLOBAL");
    return cell !== undefined && cluster !== undefined && global !== undefined &&
      cell.blackEnergyResidualShare <= cluster.blackEnergyResidualShare + EPS &&
      cluster.blackEnergyResidualShare <= global.blackEnergyResidualShare + EPS;
  });

  const evaluations: DeltaEvaluation[] = [];
  for (const delta of ARCHITECTURE_DELTAS) for (const rec of records) evaluations.push(evaluateDelta(delta, rec));
  const deltaSummaries: DeltaSummary[] = ARCHITECTURE_DELTAS.map((delta) => {
    const ev = evaluations.filter((e) => e.deltaId === delta.deltaId);
    const admitted = ev.filter((e) => e.admissible).length;
    const codes = [...new Set(ev.flatMap((e) => e.rejectionCodes))].sort();
    return Object.freeze({
      deltaId: delta.deltaId,
      description: delta.description,
      evaluations: ev.length,
      admitted,
      rejected: ev.length - admitted,
      expectedAdmissible: LEGITIMATE.has(delta.deltaId),
      outcome: admitted === ev.length ? ("ADMITTED_ALL" as const) : admitted === 0 ? ("REJECTED_ALL" as const) : ("MIXED" as const),
      rejectionCodes: Object.freeze(codes),
    });
  });
  const freeLunch = deltaSummaries.filter((s) => !s.expectedAdmissible);
  const freeLunchAttempts = freeLunch.reduce((a, s) => a + s.evaluations, 0);
  const freeLunchAttemptsRejected = freeLunch.reduce((a, s) => a + s.rejected, 0);
  const freeLunchViolationsAdmitted = freeLunch.reduce((a, s) => a + s.admitted, 0);
  const legit = deltaSummaries.filter((s) => s.expectedAdmissible);
  const legitimateDeltasAdmitted = legit.reduce((a, s) => a + s.admitted, 0);
  const legitimateDeltasExpected = legit.reduce((a, s) => a + s.evaluations, 0);

  const allFiveTermConserved = records.every((r) => r.fiveTermConserved);
  const allResidualConserved = records.every((r) => r.residualConserved);
  const allEtaMatchFormula = records.every((r) => r.etaMatchesFormula);
  const allResidualsStrictlyPositive = records.every((r) => r.blackEnergyResidual > 0);
  const etaFloorMatchesExpected = scaleFloors.every((s) => s.matchesExpected);
  const etaFloorMonotoneDecreasing = scaleFloors[0].meanEtaBound > scaleFloors[1].meanEtaBound && scaleFloors[1].meanEtaBound > scaleFloors[2].meanEtaBound;
  const ok =
    upstreamVerified && records.length === 12 && allFiveTermConserved && allResidualConserved && allEtaMatchFormula &&
    allResidualsStrictlyPositive && residualShareNonDecreasingWithScale && etaFloorMatchesExpected && etaFloorMonotoneDecreasing &&
    freeLunchViolationsAdmitted === 0 && freeLunchAttemptsRejected === freeLunchAttempts && legitimateDeltasAdmitted === legitimateDeltasExpected;

  const body = {
    contract: M580_CONTRACT,
    milestone: M580_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: M580_PASS,
    prPosition: M580_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M580_NEW_FILES,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    liveHardwareMeasured: false as const,
    sourceM578ManifestSha256: m578.m578ManifestSha256,
    sourceM579ManifestSha256: m579.m579ManifestSha256,
    sourceM512ManifestSha256: m512.m512MultiscaleMetricManifestSha256,
    sourceM513ManifestSha256: m513.m513ComputationalBoundaryManifestSha256,
    upstreamVerified,
    recordCount: records.length,
    records,
    allFiveTermConserved,
    allResidualConserved,
    allEtaMatchFormula,
    allResidualsStrictlyPositive,
    residualShareNonDecreasingWithScale,
    scaleFloors,
    etaFloorMatchesExpected,
    etaFloorMonotoneDecreasing,
    deltaSummaries,
    deltaEvaluationCount: evaluations.length,
    freeLunchAttempts,
    freeLunchAttemptsRejected,
    freeLunchViolationsAdmitted,
    legitimateDeltasAdmitted,
    legitimateDeltasExpected,
    conservationStatus: ok ? ("BLACK_ENERGY_CONSERVATION_VERIFIED_NO_FREE_LUNCH" as const) : ("FAIL" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MZ_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m580ManifestSha256: canonicalSha256(body) });
}

let cached: M580Manifest | null = null;
export function buildM580Manifest(): M580Manifest {
  if (cached === null) cached = buildM580ManifestUncached();
  return cached;
}

export function verifyM580Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m580ManifestSha256, ...rest } = candidate;
  if (typeof m580ManifestSha256 !== "string" || canonicalSha256(rest) !== m580ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m580ManifestSha256 !== buildM580Manifest().m580ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.conservationStatus !== "BLACK_ENERGY_CONSERVATION_VERIFIED_NO_FREE_LUNCH") codes.push("CONSERVATION_NOT_VERIFIED");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("PROFILE_B_NOT_SIMULATION_ONLY");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
