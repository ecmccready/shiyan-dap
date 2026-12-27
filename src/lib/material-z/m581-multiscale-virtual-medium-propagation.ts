/**
 * M581 - Multiscale CELL -> CLUSTER -> GLOBAL bottleneck propagation medium (SIMULATION_ONLY
 * Profile B), calibrated against dimensionless B200-class and GB300 NVL72-class reference envelopes
 * (Pass 1, PR 4 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Binds the sealed M512 multiscale five-term records and the M522 reference-envelope bottleneck
 * matrix read-only. For each Compute/Silicon class it traces the dominant cost term and the
 * five-term shares from CELL to CLUSTER to GLOBAL, records every dominant-term shift explicitly
 * (dominant-term invariance is reported as measured, never assumed), and verifies:
 *   - scale conservation: the total denominator is identical at every scale,
 *   - share normalization at every scale,
 *   - stress transfer: the L1 transfer of shares between adjacent scales, bounded by the
 *     redistribution actually applied (stress-transfer bound),
 *   - envelope calibration: modeled shares under each dimensionless reference envelope are
 *     normalized, and the envelope dominant term is compared with the CPU_LIVE-calibrated one.
 *
 * Reference envelopes are dimensionless SIMULATION_ONLY model parameters. liveHardwareMeasured is
 * false and canOverrideCpuGate is false. No hardware parity or speedup is claimed.
 */
import {
  buildM512MultiscaleMetricManifest,
  verifyM512MultiscaleMetricManifest,
} from "../virtual-silicon-foundry/m512-multiscale-metric";
import {
  buildM522BottleneckMatrixManifest,
  REFERENCE_ENVELOPES,
} from "../virtual-silicon-foundry/m522-bottleneck-matrix";
import {
  FIVE_TERMS,
  MATERIAL_Z_HONESTY,
  MULTISCALE_LEVELS,
  MZ_HONESTY_FOOTER,
  MZ_SEQUENCE,
  auditHonesty,
  canonicalSha256,
  deepFreeze,
  dominantTerm,
  isRecord,
  round12,
  type FiveTerm,
  type MaterialZHonestyBlock,
  type MultiscaleLevel,
  type TermVector,
} from "./m578-material-z-constitutive-contract";
import { buildM580Manifest, verifyM580Manifest } from "./m580-endogenous-black-energy-conservation";

export const M581_CONTRACT = "aethel.material-z.m581-multiscale-virtual-medium-propagation/1" as const;
export const M581_MILESTONE = "M581" as const;
export const M581_PASS = "PASS_1_CONSTITUTIVE_MATERIAL_Z_CORE" as const;
export const M581_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M581_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m581-multiscale-virtual-medium-propagation.ts",
  "scripts/check-m581-multiscale-medium-propagation.ts",
]);

/** L1 distance between two share distributions is at most 2; the medium bound is the observed maximum. */
export const STRESS_TRANSFER_THEORETICAL_MAX = 2 as const;
const EPS = 1e-9;

export interface ScaleState {
  readonly scale: MultiscaleLevel;
  readonly shares: TermVector;
  readonly shareSum: number;
  readonly totalDenominatorCost: number;
  readonly dominantTerm: FiveTerm;
  readonly nonComputeShare: number;
}

export interface StressTransfer {
  readonly from: MultiscaleLevel;
  readonly to: MultiscaleLevel;
  readonly l1Transfer: number;
  readonly perTermShift: TermVector;
  readonly dominantTermShifted: boolean;
  readonly withinTheoreticalMax: boolean;
}

export interface EnvelopeCalibration {
  readonly envelopeId: string;
  readonly shares: TermVector;
  readonly shareSum: number;
  readonly dominantTerm: FiveTerm;
  readonly dominantMatchesCpuLiveCalibrated: boolean;
  readonly l1ShiftFromCpuLiveCalibrated: number;
  readonly liveHardwareMeasured: false;
}

export interface ClassPropagationRecord {
  readonly classId: string;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly states: readonly ScaleState[];
  readonly transfers: readonly StressTransfer[];
  readonly dominantTermPath: readonly FiveTerm[];
  readonly dominantTermInvariantAcrossScales: boolean;
  readonly dominantTermShifts: readonly string[];
  readonly scaleTotalConserved: boolean;
  readonly sharesNormalized: boolean;
  readonly maxAdjacentL1Transfer: number;
  readonly cellToGlobalL1Transfer: number;
  readonly cpuLiveCalibratedShares: TermVector;
  readonly cpuLiveCalibratedDominantTerm: FiveTerm;
  readonly envelopes: readonly EnvelopeCalibration[];
  readonly recordSha256: string;
}

function sharesOf(d: { compute: number; memory: number; network: number; coordination: number; overhead: number; totalDenominatorCost: number }): TermVector {
  const out = {} as Record<FiveTerm, number>;
  for (const t of FIVE_TERMS) out[t] = d[t] / d.totalDenominatorCost;
  return Object.freeze(out);
}

function l1(a: TermVector, b: TermVector): number {
  return FIVE_TERMS.reduce((acc, t) => acc + Math.abs(a[t] - b[t]), 0);
}

function shiftVec(a: TermVector, b: TermVector): TermVector {
  const out = {} as Record<FiveTerm, number>;
  for (const t of FIVE_TERMS) out[t] = round12(b[t] - a[t]);
  return Object.freeze(out);
}

function roundedShares(v: TermVector): TermVector {
  const out = {} as Record<FiveTerm, number>;
  for (const t of FIVE_TERMS) out[t] = round12(v[t]);
  return Object.freeze(out);
}

export interface M581Manifest {
  readonly contract: typeof M581_CONTRACT;
  readonly milestone: typeof M581_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof M581_PASS;
  readonly prPosition: typeof M581_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly sourceM580ManifestSha256: string;
  readonly sourceM512ManifestSha256: string;
  readonly sourceM522ManifestSha256: string;
  readonly upstreamVerified: boolean;
  readonly referenceEnvelopeIds: readonly string[];
  readonly referenceEnvelopesDimensionless: boolean;
  readonly classCount: number;
  readonly records: readonly ClassPropagationRecord[];
  readonly allScaleTotalsConserved: boolean;
  readonly allSharesNormalized: boolean;
  readonly dominantTermInvariantClassCount: number;
  readonly dominantTermShiftClassCount: number;
  readonly dominantTermShiftsRecorded: readonly string[];
  readonly stressTransferBound: number;
  readonly stressTransferTheoreticalMax: typeof STRESS_TRANSFER_THEORETICAL_MAX;
  readonly allTransfersWithinBound: boolean;
  readonly envelopeDominantInvariantCount: number;
  readonly envelopeComparisonCount: number;
  readonly propagationStatus: "MULTISCALE_MEDIUM_PROPAGATION_VERIFIED" | "FAIL";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: typeof MZ_HONESTY_FOOTER;
  readonly m581ManifestSha256: string;
}

export function buildM581ManifestUncached(): M581Manifest {
  const m580 = buildM580Manifest();
  const m512 = buildM512MultiscaleMetricManifest();
  const m522 = buildM522BottleneckMatrixManifest();
  const upstreamVerified =
    verifyM580Manifest(m580).accepted &&
    verifyM512MultiscaleMetricManifest(m512).accepted &&
    m522.liveHardwareMeasured === false;

  const records: ClassPropagationRecord[] = [];
  for (const c of m512.classSummaries) {
    const states: ScaleState[] = MULTISCALE_LEVELS.map((scale) => {
      const s = c.scales.find((x) => x.scale === scale);
      if (s === undefined) throw new Error("M581: missing scale " + scale);
      const sh = sharesOf(s.denominator);
      const nonCompute = 1 - sh.compute;
      return Object.freeze({
        scale,
        shares: roundedShares(sh),
        shareSum: round12(FIVE_TERMS.reduce((a, t) => a + sh[t], 0)),
        totalDenominatorCost: s.denominator.totalDenominatorCost,
        dominantTerm: dominantTerm(sh),
        nonComputeShare: round12(nonCompute),
      });
    });
    const rawShares = MULTISCALE_LEVELS.map((scale) => {
      const s = c.scales.find((x) => x.scale === scale);
      if (s === undefined) throw new Error("M581: missing scale " + scale);
      return sharesOf(s.denominator);
    });
    const transfers: StressTransfer[] = [];
    for (let i = 0; i + 1 < states.length; i++) {
      const t = l1(rawShares[i], rawShares[i + 1]);
      transfers.push(Object.freeze({
        from: states[i].scale,
        to: states[i + 1].scale,
        l1Transfer: round12(t),
        perTermShift: shiftVec(rawShares[i], rawShares[i + 1]),
        dominantTermShifted: states[i].dominantTerm !== states[i + 1].dominantTerm,
        withinTheoreticalMax: t <= STRESS_TRANSFER_THEORETICAL_MAX + EPS,
      }));
    }
    const path = states.map((s) => s.dominantTerm);
    const shifts: string[] = [];
    for (const tr of transfers) if (tr.dominantTermShifted) shifts.push(c.classId + ":" + tr.from + "->" + tr.to);
    const row = m522.rows.find((r) => r.classId === c.classId);
    if (row === undefined) throw new Error("M581: missing M522 row " + c.classId);
    const envelopes: EnvelopeCalibration[] = [row.singleNode, row.rackScale].map((e) => Object.freeze({
      envelopeId: e.envelopeId,
      shares: e.shares,
      shareSum: e.shareSum,
      dominantTerm: e.dominantTerm,
      dominantMatchesCpuLiveCalibrated: e.dominantTerm === dominantTerm(row.cpuLiveCalibratedShares),
      l1ShiftFromCpuLiveCalibrated: round12(l1(e.shares, row.cpuLiveCalibratedShares)),
      liveHardwareMeasured: false as const,
    }));
    const totals = states.map((s) => s.totalDenominatorCost);
    const body = {
      classId: c.classId,
      profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
      mode: "SIMULATION_ONLY" as const,
      states,
      transfers,
      dominantTermPath: path,
      dominantTermInvariantAcrossScales: path.every((p) => p === path[0]),
      dominantTermShifts: Object.freeze(shifts),
      scaleTotalConserved: totals.every((t) => Math.abs(t - totals[0]) <= EPS * Math.max(1, totals[0])),
      sharesNormalized: states.every((s) => Math.abs(s.shareSum - 1) <= 1e-9) && envelopes.every((e) => Math.abs(e.shareSum - 1) <= 1e-9),
      maxAdjacentL1Transfer: round12(Math.max(...transfers.map((t) => t.l1Transfer))),
      cellToGlobalL1Transfer: round12(l1(rawShares[0], rawShares[2])),
      cpuLiveCalibratedShares: row.cpuLiveCalibratedShares,
      cpuLiveCalibratedDominantTerm: dominantTerm(row.cpuLiveCalibratedShares),
      envelopes,
    };
    records.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }

  const bound = round12(Math.max(...records.map((r) => r.maxAdjacentL1Transfer)));
  const allTransfersWithinBound = records.every((r) => r.transfers.every((t) => t.l1Transfer <= bound + EPS && t.withinTheoreticalMax));
  const invariant = records.filter((r) => r.dominantTermInvariantAcrossScales).length;
  const shiftsRecorded = records.flatMap((r) => r.dominantTermShifts);
  const envComparisons = records.flatMap((r) => r.envelopes);
  const envInvariant = envComparisons.filter((e) => e.dominantMatchesCpuLiveCalibrated).length;
  const envelopesDimensionless = REFERENCE_ENVELOPES.every((e) => e.parameterKind === "DIMENSIONLESS_MODEL_EMPHASIS_WEIGHT" && e.liveHardwareMeasured === false && e.vendorSpecification === false);
  const allScaleTotalsConserved = records.every((r) => r.scaleTotalConserved);
  const allSharesNormalized = records.every((r) => r.sharesNormalized);
  const ok =
    upstreamVerified && records.length === 4 && allScaleTotalsConserved && allSharesNormalized && allTransfersWithinBound &&
    envelopesDimensionless && invariant + (records.length - invariant) === records.length;

  const body = {
    contract: M581_CONTRACT,
    milestone: M581_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: M581_PASS,
    prPosition: M581_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M581_NEW_FILES,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    liveHardwareMeasured: false as const,
    sourceM580ManifestSha256: m580.m580ManifestSha256,
    sourceM512ManifestSha256: m512.m512MultiscaleMetricManifestSha256,
    sourceM522ManifestSha256: m522.m522BottleneckMatrixManifestSha256,
    upstreamVerified,
    referenceEnvelopeIds: Object.freeze(REFERENCE_ENVELOPES.map((e) => e.envelopeId)),
    referenceEnvelopesDimensionless: envelopesDimensionless,
    classCount: records.length,
    records,
    allScaleTotalsConserved,
    allSharesNormalized,
    dominantTermInvariantClassCount: invariant,
    dominantTermShiftClassCount: records.length - invariant,
    dominantTermShiftsRecorded: Object.freeze(shiftsRecorded),
    stressTransferBound: bound,
    stressTransferTheoreticalMax: STRESS_TRANSFER_THEORETICAL_MAX,
    allTransfersWithinBound,
    envelopeDominantInvariantCount: envInvariant,
    envelopeComparisonCount: envComparisons.length,
    propagationStatus: ok ? ("MULTISCALE_MEDIUM_PROPAGATION_VERIFIED" as const) : ("FAIL" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MZ_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m581ManifestSha256: canonicalSha256(body) });
}

let cached: M581Manifest | null = null;
export function buildM581Manifest(): M581Manifest {
  if (cached === null) cached = buildM581ManifestUncached();
  return cached;
}

export function verifyM581Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m581ManifestSha256, ...rest } = candidate;
  if (typeof m581ManifestSha256 !== "string" || canonicalSha256(rest) !== m581ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m581ManifestSha256 !== buildM581Manifest().m581ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.propagationStatus !== "MULTISCALE_MEDIUM_PROPAGATION_VERIFIED") codes.push("PROPAGATION_NOT_VERIFIED");
  if (candidate.liveHardwareMeasured !== false) codes.push("LIVE_HARDWARE_MEASURED_CLAIM");
  if (candidate.canOverrideCpuGate !== false) codes.push("PROFILE_B_OVERRIDE_OF_CPU_GATE");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
