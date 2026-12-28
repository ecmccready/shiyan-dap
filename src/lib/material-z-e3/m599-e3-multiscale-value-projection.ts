/**
 * M599 - Multiscale CELL -> CLUSTER -> GLOBAL five-term Value projection for Material Z E3
 * (Pass 2, PR 2 of 5, M598-M602).
 *
 * Projects the five-term Value denominator (Compute + Memory + Network + Coordination + Overhead)
 * across CELL -> CLUSTER -> GLOBAL for every Compute/Silicon class, bound read-only to the sealed
 * M512 multiscale metric, the M580 endogenous Black Energy conservation model, the M581 multiscale
 * medium propagation and the M514 dimensionless B200-class / GB300 NVL72-class reference envelopes.
 * The M598 endogenous learning architecture (L_0 -> L_1 -> L_2) is bound by manifest digest.
 *
 * Black Energy conservation is enforced: exact five-term conservation at every scale, etaBound
 * monotone non-increasing across scales for every class and on the mean floor, and 12/12 E3
 * free-lunch breach probes (one per class-scale record) rejected.
 *
 * Strictly SIMULATION_ONLY Profile B: evidenceOnly true, canOverrideCpuGate false,
 * liveHardwareMeasured false. Reference envelopes are dimensionless model parameters; no hardware
 * parity, speedup or customer savings is claimed.
 *
 * Self-contained against origin/main plus M598 (same pass).
 */
import {
  buildM512MultiscaleMetricManifest,
  verifyM512MultiscaleMetricManifest,
} from "../virtual-silicon-foundry/m512-multiscale-metric";
import {
  buildM514ReferenceEnvelopesManifest,
  verifyM514ReferenceEnvelopesManifest,
} from "../virtual-silicon-foundry/m514-reference-envelopes";
import {
  ARCHITECTURE_DELTAS,
  buildM580Manifest,
  evaluateDelta,
  verifyM580Manifest,
} from "../material-z/m580-endogenous-black-energy-conservation";
import { buildM581Manifest, verifyM581Manifest } from "../material-z/m581-multiscale-virtual-medium-propagation";
import { canonicalSha256, deepFreeze, isRecord, round12, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditE3Honesty,
  buildM598Manifest,
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_PASS_2,
  E3_SEQUENCE,
  verifyM598Manifest,
  type E3HonestyBlock,
} from "./m598-endogenous-learning-architecture";

export const M599_CONTRACT = "aethel.material-z-e3.m599-e3-multiscale-value-projection/1" as const;
export const M599_MILESTONE = "M599" as const;
export const M599_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M599_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m599-e3-multiscale-value-projection.ts",
  "scripts/check-m599-e3-multiscale-value-projection.ts",
]);

export const MULTISCALE_LEVELS = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);
export type MultiscaleLevel = (typeof MULTISCALE_LEVELS)[number];
export const FIVE_TERMS = Object.freeze(["compute", "memory", "network", "coordination", "overhead"] as const);
export type FiveTerm = (typeof FIVE_TERMS)[number];

const EPS = 1e-9;

export interface FiveTermProjection {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
}

export interface ScaleValueProjection {
  readonly scale: MultiscaleLevel;
  readonly terms: FiveTermProjection;
  readonly fiveTermSum: number;
  readonly totalDenominatorCost: number;
  readonly fiveTermConservationResidual: number;
  readonly fiveTermConserved: boolean;
  readonly shares: FiveTermProjection;
  readonly shareSum: number;
  readonly verifiedUsefulComputation: number;
  readonly value: number;
  readonly blackEnergyResidual: number;
  readonly etaBound: number;
  readonly mode: "SIMULATION_ONLY";
}

export interface EnvelopeProjection {
  readonly envelopeId: "B200_CLASS_SINGLE_NODE_REF" | "GB300_NVL72_CLASS_RACK_REF";
  readonly referenceScale: MultiscaleLevel;
  readonly shares: FiveTermProjection;
  readonly shareSum: number;
  readonly dimensionless: true;
  readonly liveHardwareMeasured: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface ClassValueProjection {
  readonly classId: string;
  readonly scales: readonly ScaleValueProjection[];
  readonly etaBoundPath: readonly number[];
  readonly etaBoundMonotoneAcrossScales: boolean;
  readonly blackEnergyResidualShareNonDecreasing: boolean;
  readonly scaleTotalConserved: boolean;
  readonly envelopes: readonly EnvelopeProjection[];
  readonly recordSha256: string;
}

export interface FreeLunchProbe {
  readonly probeId: string;
  readonly classId: string;
  readonly scale: MultiscaleLevel;
  readonly deltaId: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M599Manifest {
  readonly contract: typeof M599_CONTRACT;
  readonly milestone: typeof M599_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof E3_PASS_2;
  readonly prPosition: typeof M599_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly m598ManifestSha256: string;
  readonly m598Verdict: string;
  readonly sourceM512ManifestSha256: string;
  readonly sourceM514ManifestSha256: string;
  readonly sourceM580ManifestSha256: string;
  readonly sourceM581ManifestSha256: string;
  readonly upstreamVerified: boolean;
  readonly fiveTermEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly classCount: number;
  readonly projections: readonly ClassValueProjection[];
  readonly allFiveTermConserved: boolean;
  readonly allSharesNormalized: boolean;
  readonly etaBoundMonotoneAcrossScales: boolean;
  readonly meanEtaBoundByScale: readonly Readonly<{ scale: MultiscaleLevel; meanEtaBound: number }>[];
  readonly meanEtaBoundMonotone: boolean;
  readonly referenceEnvelopeIds: readonly string[];
  readonly referenceEnvelopesDimensionless: boolean;
  readonly freeLunchProbes: readonly FreeLunchProbe[];
  readonly freeLunchProbeCount: number;
  readonly freeLunchRejectedCount: number;
  readonly allFreeLunchBreachesRejected: boolean;
  readonly legitimateControlAdmitted: boolean;
  readonly projectionStatus: "E3_MULTISCALE_VALUE_PROJECTION_VERIFIED_SIMULATION_ONLY" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: string;
  readonly m599ManifestSha256: string;
}

function termsOf(d: { compute: number; memory: number; network: number; coordination: number; overhead: number }): FiveTermProjection {
  return Object.freeze({ compute: d.compute, memory: d.memory, network: d.network, coordination: d.coordination, overhead: d.overhead });
}

function sumTerms(t: FiveTermProjection): number {
  return FIVE_TERMS.reduce((a, k) => a + t[k], 0);
}

let cachedM599: M599Manifest | null = null;

export function buildM599Manifest(): M599Manifest {
  if (cachedM599 !== null) return cachedM599;
  const m598 = buildM598Manifest();
  const m512 = buildM512MultiscaleMetricManifest();
  const m514 = buildM514ReferenceEnvelopesManifest();
  const m580 = buildM580Manifest();
  const m581 = buildM581Manifest();
  const upstreamVerified =
    verifyM598Manifest(m598).accepted &&
    verifyM512MultiscaleMetricManifest(m512).accepted &&
    verifyM514ReferenceEnvelopesManifest(m514).accepted &&
    verifyM580Manifest(m580).accepted &&
    verifyM581Manifest(m581).accepted;

  const projections: ClassValueProjection[] = [];
  for (const c of m512.classSummaries) {
    const prop = m581.records.find((r) => r.classId === c.classId);
    if (prop === undefined) throw new Error("M599: missing M581 record " + c.classId);
    const scales: ScaleValueProjection[] = MULTISCALE_LEVELS.map((scale) => {
      const s = c.scales.find((x) => x.scale === scale);
      const cons = m580.records.find((r) => r.classId === c.classId && r.scale === scale);
      if (s === undefined || cons === undefined) throw new Error("M599: missing scale record " + c.classId + "/" + scale);
      const terms = termsOf(s.denominator);
      const sum = sumTerms(terms);
      const total = s.denominator.totalDenominatorCost;
      const shares = Object.freeze({
        compute: round12(terms.compute / total),
        memory: round12(terms.memory / total),
        network: round12(terms.network / total),
        coordination: round12(terms.coordination / total),
        overhead: round12(terms.overhead / total),
      });
      return Object.freeze({
        scale,
        terms,
        fiveTermSum: sum,
        totalDenominatorCost: total,
        fiveTermConservationResidual: sum - total,
        fiveTermConserved: Math.abs(sum - total) <= EPS * Math.max(1, Math.abs(total)) && cons.fiveTermConserved,
        shares,
        shareSum: round12(sumTerms(shares)),
        verifiedUsefulComputation: s.verifiedUsefulComputation,
        value: s.value,
        blackEnergyResidual: cons.blackEnergyResidual,
        etaBound: cons.etaBound,
        mode: "SIMULATION_ONLY" as const,
      });
    });
    const etaPath = scales.map((s) => s.etaBound);
    const residualShares = scales.map((s) => (s.totalDenominatorCost === 0 ? 0 : s.blackEnergyResidual / s.totalDenominatorCost));
    const envelopes: EnvelopeProjection[] = prop.envelopes.map((e) =>
      Object.freeze({
        envelopeId: e.envelopeId as EnvelopeProjection["envelopeId"],
        referenceScale: e.envelopeId === "B200_CLASS_SINGLE_NODE_REF" ? ("CLUSTER" as const) : ("GLOBAL" as const),
        shares: termsOf(e.shares),
        shareSum: e.shareSum,
        dimensionless: true as const,
        liveHardwareMeasured: false as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
      }),
    );
    const body = {
      classId: c.classId as string,
      scales: Object.freeze(scales),
      etaBoundPath: Object.freeze(etaPath),
      etaBoundMonotoneAcrossScales: etaPath[0] >= etaPath[1] - EPS && etaPath[1] >= etaPath[2] - EPS,
      blackEnergyResidualShareNonDecreasing: residualShares[0] <= residualShares[1] + EPS && residualShares[1] <= residualShares[2] + EPS,
      scaleTotalConserved: scales.every((s) => Math.abs(s.totalDenominatorCost - scales[0].totalDenominatorCost) <= EPS * Math.max(1, scales[0].totalDenominatorCost)),
      envelopes: Object.freeze(envelopes),
    };
    projections.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }

  // 12 E3 free-lunch breach probes: one per class-scale conservation record, cycling through the
  // four breach delta kinds (floor breach on coordination / memory, reducible over-removal,
  // unaccounted total). Each must be rejected by the M580 conservation evaluator.
  const breachIds = ["D07_FLOOR_BREACH_COORDINATION", "D08_FLOOR_BREACH_MEMORY", "D09_OVER_REMOVAL", "D10_UNACCOUNTED_TOTAL"];
  const freeLunchProbes: FreeLunchProbe[] = m580.records.map((rec, i) => {
    const deltaId = breachIds[i % breachIds.length];
    const delta = ARCHITECTURE_DELTAS.find((d) => d.deltaId === deltaId);
    if (delta === undefined) throw new Error("M599: missing delta " + deltaId);
    const ev = evaluateDelta(delta, rec);
    return Object.freeze({
      probeId: "E3_FREE_LUNCH_" + String(i + 1).padStart(2, "0") + "_" + rec.classId + "_" + rec.scale,
      classId: rec.classId,
      scale: rec.scale as MultiscaleLevel,
      deltaId,
      rejected: !ev.admissible,
      rejectionCodes: ev.rejectionCodes,
    });
  });
  const identity = ARCHITECTURE_DELTAS.find((d) => d.deltaId === "D01_IDENTITY");
  const legitimateControlAdmitted = identity !== undefined && m580.records.every((rec) => evaluateDelta(identity, rec).admissible);

  const meanEtaBoundByScale = MULTISCALE_LEVELS.map((scale) => {
    const vals = projections.map((p) => p.scales.find((s) => s.scale === scale)?.etaBound ?? 0);
    return Object.freeze({ scale, meanEtaBound: round12(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)) });
  });
  const meanEtaBoundMonotone = meanEtaBoundByScale[0].meanEtaBound >= meanEtaBoundByScale[1].meanEtaBound && meanEtaBoundByScale[1].meanEtaBound >= meanEtaBoundByScale[2].meanEtaBound;
  const allFiveTermConserved = projections.every((p) => p.scales.every((s) => s.fiveTermConserved) && p.scaleTotalConserved);
  const allSharesNormalized = projections.every((p) => p.scales.every((s) => Math.abs(s.shareSum - 1) <= 1e-9) && p.envelopes.every((e) => Math.abs(e.shareSum - 1) <= 1e-9));
  const etaMonotone = projections.every((p) => p.etaBoundMonotoneAcrossScales && p.blackEnergyResidualShareNonDecreasing);
  const rejectedCount = freeLunchProbes.filter((p) => p.rejected).length;
  const envelopesDimensionless = projections.every((p) => p.envelopes.length === 2 && p.envelopes.every((e) => e.dimensionless && e.liveHardwareMeasured === false));
  const envelopeIds = [...new Set(projections.flatMap((p) => p.envelopes.map((e) => e.envelopeId as string)))];
  const ok =
    upstreamVerified &&
    projections.length === 4 &&
    allFiveTermConserved &&
    allSharesNormalized &&
    etaMonotone &&
    meanEtaBoundMonotone &&
    envelopesDimensionless &&
    freeLunchProbes.length === 12 &&
    rejectedCount === 12 &&
    legitimateControlAdmitted;

  const body = {
    contract: M599_CONTRACT,
    milestone: M599_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: E3_PASS_2,
    prPosition: M599_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M599_NEW_FILES,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    liveHardwareMeasured: false as const,
    m598ManifestSha256: m598.m598ManifestSha256,
    m598Verdict: m598.verdict,
    sourceM512ManifestSha256: m512.m512MultiscaleMetricManifestSha256,
    sourceM514ManifestSha256: m514.m514ReferenceEnvelopesManifestSha256,
    sourceM580ManifestSha256: m580.m580ManifestSha256,
    sourceM581ManifestSha256: m581.m581ManifestSha256,
    upstreamVerified,
    fiveTermEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    classCount: projections.length,
    projections: Object.freeze(projections),
    allFiveTermConserved,
    allSharesNormalized,
    etaBoundMonotoneAcrossScales: etaMonotone,
    meanEtaBoundByScale: Object.freeze(meanEtaBoundByScale),
    meanEtaBoundMonotone,
    referenceEnvelopeIds: Object.freeze(envelopeIds),
    referenceEnvelopesDimensionless: envelopesDimensionless,
    freeLunchProbes: Object.freeze(freeLunchProbes),
    freeLunchProbeCount: freeLunchProbes.length,
    freeLunchRejectedCount: rejectedCount,
    allFreeLunchBreachesRejected: freeLunchProbes.length === 12 && rejectedCount === 12,
    legitimateControlAdmitted,
    projectionStatus: ok ? ("E3_MULTISCALE_VALUE_PROJECTION_VERIFIED_SIMULATION_ONLY" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  cachedM599 = deepFreeze({ ...body, m599ManifestSha256: canonicalSha256(body) });
  return cachedM599;
}

export function verifyM599Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m599ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM599Manifest();
  if (claimed !== live.m599ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.projectionStatus !== "E3_MULTISCALE_VALUE_PROJECTION_VERIFIED_SIMULATION_ONLY") codes.push("REJECTED_PROJECTION_NOT_VERIFIED");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_PROFILE_B_NOT_SIMULATION_ONLY");
  if (candidate.liveHardwareMeasured !== false) codes.push("REJECTED_LIVE_HARDWARE_MEASURED_CLAIM");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_PROFILE_B_OVERRIDE_OF_CPU_GATE");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_CLEARED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
