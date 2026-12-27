/**
 * M513: Black Energy & Planck-Inspired Computational Boundary Model.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture &
 * Recursive Architecture Builder, Pass 1, PR 3 of 5.
 *
 * Deterministic mathematical model over the M512 multiscale five-term records. For each
 * Compute/Silicon class and scale (CELL, CLUSTER, GLOBAL) it computes:
 *   - blackEnergyResidual: the residual irreducible coordination + memory cost share that
 *     remains after the reducible portion of those terms is removed (dimensionless cost units),
 *   - etaBound: a dimensionless overhead-floor efficiency ratio in (0, 1],
 *       etaBound = reducibleCost / (reducibleCost + blackEnergyResidual)
 *     so etaBound -> 1 only if the irreducible residual vanished, which the model forbids.
 *
 * "Black Energy" and "Planck-inspired" are used strictly as names for this mathematical
 * boundary model: a floor on coordination/memory cost below which modeled efficiency cannot
 * be pushed. There is zero physical quantum, Planck-scale, or hardware claim.
 * Tagged MATHEMATICAL_MODEL_SIMULATION_ONLY, PROFILE_B_VIRTUAL_REFERENCE, evidence-only.
 *
 * Read-only, deterministic, zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
  round12,
  type ElClassId,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import {
  buildM512MultiscaleMetricManifest,
  MULTISCALE_LEVELS,
  verifyM512MultiscaleMetricManifest,
  type MultiscaleLevel,
} from "./m512-multiscale-metric";

export const M513_CONTRACT = "aethel.virtual-silicon-foundry.m513-computational-boundary/1" as const;
export const M513_MILESTONE = "M513" as const;
export const M513_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M513_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M513_PASS = "PASS_1_PROFILE_CONTRACT_MULTISCALE_METRIC_BOUNDARY_REFERENCE_ENVELOPES_GATE" as const;
export const M513_HONESTY_FOOTER = EL_HONESTY_FOOTER;
export const M513_MODEL_TAG = "MATHEMATICAL_MODEL_SIMULATION_ONLY" as const;
export const M513_ETA_FORMULA = "etaBound = reducibleCost / (reducibleCost + blackEnergyResidual)" as const;

export const VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M513: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m513-computational-boundary.ts",
  "scripts/check-m513-computational-boundary.ts",
]);

/**
 * Irreducible fractions of the coordination and memory terms per scale. Larger scales carry a
 * larger irreducible coordination floor because more participants must agree.
 */
export const IRREDUCIBLE_FRACTIONS: Readonly<
  Record<MultiscaleLevel, Readonly<{ coordination: number; memory: number }>>
> = Object.freeze({
  CELL: Object.freeze({ coordination: 0.2, memory: 0.1 }),
  CLUSTER: Object.freeze({ coordination: 0.3, memory: 0.12 }),
  GLOBAL: Object.freeze({ coordination: 0.4, memory: 0.15 }),
});

export interface ComputationalBoundaryRecord {
  readonly recordId: string;
  readonly classId: ElClassId;
  readonly scale: MultiscaleLevel;
  readonly modelTag: typeof M513_MODEL_TAG;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalQuantumClaim: false;
  readonly sourceM512RecordSha256: string;
  readonly totalDenominatorCost: number;
  readonly coordinationCost: number;
  readonly memoryCost: number;
  readonly irreducibleCoordination: number;
  readonly irreducibleMemory: number;
  readonly blackEnergyResidual: number;
  readonly blackEnergyResidualShare: number;
  readonly reducibleCost: number;
  readonly etaBound: number;
  readonly etaWithinOpenClosedUnitInterval: boolean;
  readonly residualConservationResidual: number;
  readonly recordSha256: string;
}

export interface ScaleBoundaryAggregate {
  readonly scale: MultiscaleLevel;
  readonly meanEtaBound: number;
  readonly meanBlackEnergyResidualShare: number;
}

export interface M513ComputationalBoundaryManifest {
  readonly contract: typeof M513_CONTRACT;
  readonly milestone: typeof M513_MILESTONE;
  readonly prPosition: typeof M513_PR_POSITION;
  readonly sequence: typeof M513_SEQUENCE;
  readonly pass: typeof M513_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly modelTag: typeof M513_MODEL_TAG;
  readonly etaFormula: typeof M513_ETA_FORMULA;
  readonly modelDisclaimer: string;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalQuantumClaim: false;
  readonly sourceM512ManifestSha256: string;
  readonly upstreamEvidenceVerified: boolean;
  readonly recordCount: number;
  readonly records: readonly ComputationalBoundaryRecord[];
  readonly scaleAggregates: readonly ScaleBoundaryAggregate[];
  readonly allEtaWithinOpenClosedUnitInterval: boolean;
  readonly allResidualsStrictlyPositive: boolean;
  readonly residualShareNonDecreasingWithScale: boolean;
  readonly minEtaBound: number;
  readonly maxEtaBound: number;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M513_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m513ComputationalBoundaryManifestSha256: string;
}

export interface M513Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export const M513_MODEL_DISCLAIMER =
  "Black Energy and Planck-inspired computational boundary are names for a deterministic mathematical floor model over CPU_LIVE-calibrated SIMULATION_ONLY cost shares. No physical quantum, Planck-scale, energy-hardware, or accelerator measurement is claimed." as const;

let cached: M513ComputationalBoundaryManifest | null = null;

export function buildM513ComputationalBoundaryManifestUncached(): M513ComputationalBoundaryManifest {
  const m512 = buildM512MultiscaleMetricManifest();
  const upstreamEvidenceVerified = verifyM512MultiscaleMetricManifest(m512).accepted;
  const records: ComputationalBoundaryRecord[] = [];
  for (const c of m512.classSummaries) {
    for (const r of c.scales) {
      const f = IRREDUCIBLE_FRACTIONS[r.scale];
      const total = r.denominator.totalDenominatorCost;
      const irreducibleCoordination = round12(r.denominator.coordination * f.coordination);
      const irreducibleMemory = round12(r.denominator.memory * f.memory);
      const blackEnergyResidual = round12(irreducibleCoordination + irreducibleMemory);
      const reducibleCost = round12(total - blackEnergyResidual);
      const etaBound = round12(reducibleCost / (reducibleCost + blackEnergyResidual));
      const body = {
        recordId: "m513-" + c.classId + "-" + r.scale.toLowerCase(),
        classId: c.classId,
        scale: r.scale,
        modelTag: M513_MODEL_TAG,
        profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        physicalQuantumClaim: false as const,
        sourceM512RecordSha256: r.recordSha256,
        totalDenominatorCost: total,
        coordinationCost: r.denominator.coordination,
        memoryCost: r.denominator.memory,
        irreducibleCoordination,
        irreducibleMemory,
        blackEnergyResidual,
        blackEnergyResidualShare: round12(blackEnergyResidual / total),
        reducibleCost,
        etaBound,
        etaWithinOpenClosedUnitInterval: etaBound > 0 && etaBound <= 1,
        residualConservationResidual: round12(reducibleCost + blackEnergyResidual - total),
      };
      records.push(Object.freeze({ ...body, recordSha256: canonicalSha256(body) }));
    }
  }

  const scaleAggregates: ScaleBoundaryAggregate[] = MULTISCALE_LEVELS.map((scale) => {
    const rs = records.filter((r) => r.scale === scale);
    return Object.freeze({
      scale,
      meanEtaBound: round12(rs.reduce((a, r) => a + r.etaBound, 0) / rs.length),
      meanBlackEnergyResidualShare: round12(rs.reduce((a, r) => a + r.blackEnergyResidualShare, 0) / rs.length),
    });
  });

  const residualShareNonDecreasingWithScale = m512.classSummaries.every((c) => {
    const rs = records.filter((r) => r.classId === c.classId);
    const cell = rs.find((r) => r.scale === "CELL");
    const cluster = rs.find((r) => r.scale === "CLUSTER");
    const global = rs.find((r) => r.scale === "GLOBAL");
    return (
      cell !== undefined &&
      cluster !== undefined &&
      global !== undefined &&
      cell.blackEnergyResidualShare <= cluster.blackEnergyResidualShare &&
      cluster.blackEnergyResidualShare <= global.blackEnergyResidualShare
    );
  });

  const etas = records.map((r) => r.etaBound);
  const body = {
    contract: M513_CONTRACT,
    milestone: M513_MILESTONE,
    prPosition: M513_PR_POSITION,
    sequence: M513_SEQUENCE,
    pass: M513_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M513,
    modelTag: M513_MODEL_TAG,
    etaFormula: M513_ETA_FORMULA,
    modelDisclaimer: M513_MODEL_DISCLAIMER,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    physicalQuantumClaim: false as const,
    sourceM512ManifestSha256: m512.m512MultiscaleMetricManifestSha256,
    upstreamEvidenceVerified,
    recordCount: records.length,
    records: Object.freeze(records),
    scaleAggregates: Object.freeze(scaleAggregates),
    allEtaWithinOpenClosedUnitInterval: records.every((r) => r.etaWithinOpenClosedUnitInterval),
    allResidualsStrictlyPositive: records.every((r) => r.blackEnergyResidual > 0),
    residualShareNonDecreasingWithScale,
    minEtaBound: Math.min(...etas),
    maxEtaBound: Math.max(...etas),
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M513_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m513ComputationalBoundaryManifestSha256: canonicalSha256(body) });
}

export function buildM513ComputationalBoundaryManifest(): M513ComputationalBoundaryManifest {
  if (cached === null) cached = buildM513ComputationalBoundaryManifestUncached();
  return cached;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export function verifyM513ComputationalBoundaryManifest(candidate: unknown): M513Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["M513_NOT_AN_OBJECT"] };
  const expected = buildM513ComputationalBoundaryManifest();
  if (candidate.contract !== M513_CONTRACT) codes.push("M513_CONTRACT_MISMATCH");
  if (candidate.modelTag !== M513_MODEL_TAG) codes.push("M513_MODEL_TAG_CHANGED");
  if (candidate.profileId !== "PROFILE_B_VIRTUAL_REFERENCE") codes.push("M513_PROFILE_NOT_B");
  if (candidate.evidenceOnly !== true) codes.push("M513_NOT_EVIDENCE_ONLY");
  if (candidate.canOverrideCpuGate !== false) codes.push("M513_CPU_GATE_OVERRIDE");
  if (candidate.physicalQuantumClaim !== false) codes.push("M513_PHYSICAL_QUANTUM_CLAIMED");
  if (candidate.modelDisclaimer !== M513_MODEL_DISCLAIMER) codes.push("M513_DISCLAIMER_CHANGED");
  if (candidate.sourceM512ManifestSha256 !== expected.sourceM512ManifestSha256) codes.push("M513_M512_ANCHOR_MISMATCH");

  const records = candidate.records;
  if (!Array.isArray(records) || records.length !== 12) codes.push("M513_RECORD_COUNT_INVALID");
  else {
    for (const r of records) {
      if (!isRecord(r)) {
        codes.push("M513_RECORD_MALFORMED");
        continue;
      }
      const eta = r.etaBound;
      if (typeof eta !== "number" || !Number.isFinite(eta) || !(eta > 0 && eta <= 1)) codes.push("M513_ETA_OUT_OF_BOUNDS");
      const residual = r.blackEnergyResidual;
      const reducible = r.reducibleCost;
      const total = r.totalDenominatorCost;
      if (typeof residual !== "number" || !(residual > 0)) codes.push("M513_RESIDUAL_NOT_STRICTLY_POSITIVE");
      if (
        typeof residual === "number" &&
        typeof reducible === "number" &&
        typeof total === "number" &&
        Math.abs(reducible + residual - total) > 1e-7
      ) {
        codes.push("M513_RESIDUAL_CONSERVATION_VIOLATED");
      }
      if (
        typeof residual === "number" &&
        typeof reducible === "number" &&
        typeof eta === "number" &&
        Math.abs(eta - reducible / (reducible + residual)) > 1e-7
      ) {
        codes.push("M513_ETA_FORMULA_VIOLATED");
      }
      if (r.modelTag !== M513_MODEL_TAG) codes.push("M513_RECORD_MODEL_TAG_CHANGED");
      if (r.physicalQuantumClaim !== false) codes.push("M513_RECORD_PHYSICAL_QUANTUM_CLAIMED");
      if (r.canOverrideCpuGate !== false) codes.push("M513_RECORD_CPU_GATE_OVERRIDE");
    }
  }

  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("M513_HONESTY_MISSING");
  else {
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("M513_GPU_TPU_CLAIMED");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M513_PHYSICAL_CHIP_ESTABLISHED");
    if (honesty.canOverrideCpuGate !== false) codes.push("M513_HONESTY_CPU_GATE_OVERRIDE");
    if (honesty.claimedAchievedSavings !== false) codes.push("M513_ACHIEVED_SAVINGS_CLAIMED");
    if (honesty.physicalBoardStatus !== "needs real board") codes.push("M513_BOARD_STATUS_CHANGED");
  }

  const digest = candidate.m513ComputationalBoundaryManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) codes.push("M513_DIGEST_MALFORMED");
  else {
    const { m513ComputationalBoundaryManifestSha256: _ignored, ...rest } = candidate;
    void _ignored;
    if (canonicalSha256(rest) !== digest) codes.push("M513_DIGEST_MISMATCH");
    if (digest !== expected.m513ComputationalBoundaryManifestSha256) codes.push("M513_DIGEST_NOT_CANONICAL");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
