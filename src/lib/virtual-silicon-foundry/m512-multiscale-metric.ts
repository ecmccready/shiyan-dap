/**
 * M512: Multiscale Virtual Silicon Metric (CELL -> CLUSTER -> GLOBAL).
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture &
 * Recursive Architecture Builder, Pass 1, PR 2 of 5.
 *
 * Models the canonical five-term Value equation
 *   Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)
 * across three scales for each of the 4 Compute/Silicon workload classes:
 *   CELL    - tile / kernel
 *   CLUSTER - node / domain
 *   GLOBAL  - rack / fabric
 *
 * Calibration anchors are CPU_LIVE: the M469 five-term Value manifest (itself anchored to
 * exactness-verified CPU_LIVE rows) and the M434 held-out CPU_LIVE three-way benchmark.
 * The multiscale redistribution across scales is a deterministic model and is strictly tagged
 * PROFILE_B_VIRTUAL_REFERENCE / SIMULATION_ONLY, evidence-only, canOverrideCpuGate: false.
 *
 * Conservation: at every scale the five terms sum exactly to the CPU_LIVE-calibrated total
 * denominator cost, and Value equals numerator / denominator.
 *
 * Read-only, deterministic, zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  canonicalSha256,
  EL_CLASS_IDS,
  EL_HONESTY_FOOTER,
  isRecord,
  round12,
  type ElClassId,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import {
  runM434ThreeWayAccuracyBenchmark,
  verifyM434BenchmarkManifest,
} from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import {
  buildM469FiveTermValueManifest,
  FIVE_TERM_NAMES,
  verifyM469FiveTermValueManifest,
  type FiveTermName,
} from "../aethel-asset/m469-five-term-value";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import { buildM511ProfileContractManifest, verifyM511ProfileContractManifest } from "./m511-profile-contract";

export const M512_CONTRACT = "aethel.virtual-silicon-foundry.m512-multiscale-metric/1" as const;
export const M512_MILESTONE = "M512" as const;
export const M512_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M512_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M512_PASS = "PASS_1_PROFILE_CONTRACT_MULTISCALE_METRIC_BOUNDARY_REFERENCE_ENVELOPES_GATE" as const;
export const M512_HONESTY_FOOTER = EL_HONESTY_FOOTER;
export const M512_EQUATION =
  "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M512: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m512-multiscale-metric.ts",
  "scripts/check-m512-multiscale-metric.ts",
]);

export type MultiscaleLevel = "CELL" | "CLUSTER" | "GLOBAL";
export const MULTISCALE_LEVELS: readonly MultiscaleLevel[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);

export const MULTISCALE_LEVEL_SCOPE: Readonly<Record<MultiscaleLevel, string>> = Object.freeze({
  CELL: "tile / kernel",
  CLUSTER: "node / domain",
  GLOBAL: "rack / fabric",
});

export type FiveTermVector = Readonly<Record<FiveTermName, number>>;

/**
 * Deterministic scale redistribution weights. CELL keeps work local (less network and
 * coordination), GLOBAL exposes rack/fabric network and coordination cost. Weights are
 * renormalized so the five terms always sum to the CPU_LIVE-calibrated total cost.
 */
export const MULTISCALE_REDISTRIBUTION_WEIGHTS: Readonly<Record<MultiscaleLevel, FiveTermVector>> = Object.freeze({
  CELL: Object.freeze({ compute: 1.1, memory: 1.05, network: 0.35, coordination: 0.45, overhead: 0.9 }),
  CLUSTER: Object.freeze({ compute: 1.0, memory: 1.0, network: 1.0, coordination: 1.0, overhead: 1.0 }),
  GLOBAL: Object.freeze({ compute: 0.9, memory: 0.95, network: 1.6, coordination: 1.5, overhead: 1.2 }),
});

export interface MultiscaleFiveTermBreakdown {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalDenominatorCost: number;
  readonly conservationResidual: number;
}

export interface MultiscaleValueRecord {
  readonly recordId: string;
  readonly classId: ElClassId;
  readonly scale: MultiscaleLevel;
  readonly scaleScope: string;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly calibrationSubstrate: "CPU_LIVE";
  readonly sourceM469StructuredRecordSha256: string;
  readonly verifiedUsefulComputation: number;
  readonly denominator: MultiscaleFiveTermBreakdown;
  readonly value: number;
  readonly formulaIdentityResidual: number;
  readonly dominantDenominatorTerm: FiveTermName;
  readonly recordSha256: string;
}

export interface ClassMultiscaleSummary {
  readonly classId: ElClassId;
  readonly cpuLiveCalibratedTotalCost: number;
  readonly cpuLiveCalibratedVerifiedUsefulComputation: number;
  readonly cpuLiveStructuredValue: number;
  readonly m434HeldOutEquivalentLinearRmse: number;
  readonly scales: readonly MultiscaleValueRecord[];
  readonly cellToGlobalValueRatio: number;
  readonly networkPlusCoordinationShareCell: number;
  readonly networkPlusCoordinationShareGlobal: number;
}

export interface ScaleAggregate {
  readonly scale: MultiscaleLevel;
  readonly meanValue: number;
  readonly meanNetworkPlusCoordinationShare: number;
}

export interface M512MultiscaleMetricManifest {
  readonly contract: typeof M512_CONTRACT;
  readonly milestone: typeof M512_MILESTONE;
  readonly prPosition: typeof M512_PR_POSITION;
  readonly sequence: typeof M512_SEQUENCE;
  readonly pass: typeof M512_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly equation: typeof M512_EQUATION;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly sourceM511ManifestSha256: string;
  readonly sourceM469ManifestSha256: string;
  readonly sourceM434ManifestSha256: string;
  readonly upstreamEvidenceVerified: boolean;
  readonly classCount: 4;
  readonly scaleCount: 3;
  readonly recordCount: number;
  readonly classSummaries: readonly ClassMultiscaleSummary[];
  readonly scaleAggregates: readonly ScaleAggregate[];
  readonly allConservationInvariantsHold: boolean;
  readonly allFormulaIdentitiesHold: boolean;
  readonly allTermsStrictlyPositive: boolean;
  readonly globalNetworkCoordinationShareExceedsCell: boolean;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M512_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m512MultiscaleMetricManifestSha256: string;
}

export interface M512Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export const MULTISCALE_CONSERVATION_EPS = 1e-8;

function dominantTerm(v: FiveTermVector): FiveTermName {
  let best: FiveTermName = "compute";
  for (const t of FIVE_TERM_NAMES) if (v[t] > v[best]) best = t;
  return best;
}

export function redistributeAcrossScale(base: FiveTermVector, totalCost: number, scale: MultiscaleLevel): MultiscaleFiveTermBreakdown {
  const w = MULTISCALE_REDISTRIBUTION_WEIGHTS[scale];
  let weightSum = 0;
  for (const t of FIVE_TERM_NAMES) weightSum += base[t] * w[t];
  const compute = round12((totalCost * base.compute * w.compute) / weightSum);
  const memory = round12((totalCost * base.memory * w.memory) / weightSum);
  const network = round12((totalCost * base.network * w.network) / weightSum);
  const coordination = round12((totalCost * base.coordination * w.coordination) / weightSum);
  const overhead = round12(totalCost - compute - memory - network - coordination);
  const sum = compute + memory + network + coordination + overhead;
  return Object.freeze({
    compute,
    memory,
    network,
    coordination,
    overhead,
    totalDenominatorCost: round12(totalCost),
    conservationResidual: round12(sum - totalCost),
  });
}

let cached: M512MultiscaleMetricManifest | null = null;

export function buildM512MultiscaleMetricManifestUncached(): M512MultiscaleMetricManifest {
  const m511 = buildM511ProfileContractManifest();
  const m469 = buildM469FiveTermValueManifest();
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const upstreamEvidenceVerified =
    verifyM511ProfileContractManifest(m511).accepted &&
    verifyM469FiveTermValueManifest(m469).accepted &&
    verifyM434BenchmarkManifest(m434).ok;

  const classSummaries: ClassMultiscaleSummary[] = [];
  for (const summary of m469.classSummaries) {
    const d = summary.structured.denominator;
    const base: FiveTermVector = {
      compute: d.compute,
      memory: d.memory,
      network: d.network,
      coordination: d.coordination,
      overhead: d.overhead,
    };
    const totalCost = d.totalDenominatorCost;
    const useful = summary.structured.verifiedUsefulComputation;
    const scales: MultiscaleValueRecord[] = MULTISCALE_LEVELS.map((scale) => {
      const denominator = redistributeAcrossScale(base, totalCost, scale);
      const value = round12(useful / denominator.totalDenominatorCost);
      const body = {
        recordId: "m512-" + summary.classId + "-" + scale.toLowerCase(),
        classId: summary.classId,
        scale,
        scaleScope: MULTISCALE_LEVEL_SCOPE[scale],
        profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
        mode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        calibrationSubstrate: "CPU_LIVE" as const,
        sourceM469StructuredRecordSha256: summary.structured.recordSha256,
        verifiedUsefulComputation: useful,
        denominator,
        value,
        formulaIdentityResidual: round12(value - useful / denominator.totalDenominatorCost),
        dominantDenominatorTerm: dominantTerm(denominator),
      };
      return Object.freeze({ ...body, recordSha256: canonicalSha256(body) });
    });
    const cell = scales[0];
    const global = scales[2];
    const share = (r: MultiscaleValueRecord): number =>
      round12((r.denominator.network + r.denominator.coordination) / r.denominator.totalDenominatorCost);
    const perClass = m434.perClass.find((p) => p.scope === summary.classId);
    classSummaries.push(
      Object.freeze({
        classId: summary.classId,
        cpuLiveCalibratedTotalCost: totalCost,
        cpuLiveCalibratedVerifiedUsefulComputation: useful,
        cpuLiveStructuredValue: summary.structured.value,
        m434HeldOutEquivalentLinearRmse: perClass ? perClass.equivalentLinearRmse : m434.overall.equivalentLinearRmse,
        scales: Object.freeze(scales),
        cellToGlobalValueRatio: round12(cell.value / global.value),
        networkPlusCoordinationShareCell: share(cell),
        networkPlusCoordinationShareGlobal: share(global),
      }),
    );
  }

  const allRecords = classSummaries.flatMap((c) => c.scales);
  const scaleAggregates: ScaleAggregate[] = MULTISCALE_LEVELS.map((scale) => {
    const rs = allRecords.filter((r) => r.scale === scale);
    const meanValue = rs.reduce((a, r) => a + r.value, 0) / rs.length;
    const meanShare =
      rs.reduce((a, r) => a + (r.denominator.network + r.denominator.coordination) / r.denominator.totalDenominatorCost, 0) /
      rs.length;
    return Object.freeze({ scale, meanValue: round12(meanValue), meanNetworkPlusCoordinationShare: round12(meanShare) });
  });

  const body = {
    contract: M512_CONTRACT,
    milestone: M512_MILESTONE,
    prPosition: M512_PR_POSITION,
    sequence: M512_SEQUENCE,
    pass: M512_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M512,
    equation: M512_EQUATION,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    sourceM511ManifestSha256: m511.m511ProfileContractManifestSha256,
    sourceM469ManifestSha256: m469.m469FiveTermValueManifestSha256,
    sourceM434ManifestSha256: m434.m434BenchmarkManifestSha256,
    upstreamEvidenceVerified,
    classCount: 4 as const,
    scaleCount: 3 as const,
    recordCount: allRecords.length,
    classSummaries: Object.freeze(classSummaries),
    scaleAggregates: Object.freeze(scaleAggregates),
    allConservationInvariantsHold: allRecords.every(
      (r) => Math.abs(r.denominator.conservationResidual) <= MULTISCALE_CONSERVATION_EPS,
    ),
    allFormulaIdentitiesHold: allRecords.every((r) => Math.abs(r.formulaIdentityResidual) <= MULTISCALE_CONSERVATION_EPS),
    allTermsStrictlyPositive: allRecords.every((r) => FIVE_TERM_NAMES.every((t) => r.denominator[t] > 0)),
    globalNetworkCoordinationShareExceedsCell: classSummaries.every(
      (c) => c.networkPlusCoordinationShareGlobal > c.networkPlusCoordinationShareCell,
    ),
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M512_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  void EL_CLASS_IDS;
  return Object.freeze({ ...body, m512MultiscaleMetricManifestSha256: canonicalSha256(body) });
}

export function buildM512MultiscaleMetricManifest(): M512MultiscaleMetricManifest {
  if (cached === null) cached = buildM512MultiscaleMetricManifestUncached();
  return cached;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export function verifyM512MultiscaleMetricManifest(candidate: unknown): M512Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["M512_NOT_AN_OBJECT"] };
  const expected = buildM512MultiscaleMetricManifest();
  if (candidate.contract !== M512_CONTRACT) codes.push("M512_CONTRACT_MISMATCH");
  if (candidate.profileId !== "PROFILE_B_VIRTUAL_REFERENCE") codes.push("M512_PROFILE_NOT_B");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("M512_MODE_NOT_SIMULATION_ONLY");
  if (candidate.evidenceOnly !== true) codes.push("M512_NOT_EVIDENCE_ONLY");
  if (candidate.canOverrideCpuGate !== false) codes.push("M512_CPU_GATE_OVERRIDE");
  if (candidate.sourceM511ManifestSha256 !== expected.sourceM511ManifestSha256) codes.push("M512_M511_ANCHOR_MISMATCH");
  if (candidate.sourceM469ManifestSha256 !== expected.sourceM469ManifestSha256) codes.push("M512_M469_ANCHOR_MISMATCH");
  if (candidate.sourceM434ManifestSha256 !== expected.sourceM434ManifestSha256) codes.push("M512_M434_ANCHOR_MISMATCH");

  const summaries = candidate.classSummaries;
  if (!Array.isArray(summaries) || summaries.length !== 4) codes.push("M512_CLASS_COUNT_INVALID");
  else {
    for (const c of summaries) {
      if (!isRecord(c) || !Array.isArray(c.scales) || c.scales.length !== 3) {
        codes.push("M512_SCALE_COUNT_INVALID");
        continue;
      }
      for (const r of c.scales) {
        if (!isRecord(r) || !isRecord(r.denominator)) {
          codes.push("M512_RECORD_MALFORMED");
          continue;
        }
        const den = r.denominator;
        const nums = FIVE_TERM_NAMES.map((t) => den[t]);
        if (!nums.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0)) {
          codes.push("M512_TERM_NOT_STRICTLY_POSITIVE");
          continue;
        }
        const total = den.totalDenominatorCost;
        if (typeof total !== "number" || !(total > 0)) {
          codes.push("M512_TOTAL_COST_INVALID");
          continue;
        }
        const sum = (nums as number[]).reduce((a, b) => a + b, 0);
        if (Math.abs(sum - total) > 1e-7) codes.push("M512_CONSERVATION_VIOLATED");
        if (typeof c.cpuLiveCalibratedTotalCost === "number" && Math.abs(total - c.cpuLiveCalibratedTotalCost) > 1e-7) {
          codes.push("M512_TOTAL_COST_NOT_CPU_LIVE_CALIBRATED");
        }
        const useful = r.verifiedUsefulComputation;
        if (typeof useful !== "number" || typeof r.value !== "number" || Math.abs(r.value - useful / total) > 1e-7) {
          codes.push("M512_VALUE_FORMULA_VIOLATED");
        }
        if (r.profileId !== "PROFILE_B_VIRTUAL_REFERENCE" || r.mode !== "SIMULATION_ONLY") {
          codes.push("M512_RECORD_PROFILE_OR_MODE_CHANGED");
        }
        if (r.canOverrideCpuGate !== false || r.evidenceOnly !== true) codes.push("M512_RECORD_HONESTY_CHANGED");
      }
    }
  }

  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("M512_HONESTY_MISSING");
  else {
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("M512_GPU_TPU_CLAIMED");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M512_PHYSICAL_CHIP_ESTABLISHED");
    if (honesty.canOverrideCpuGate !== false) codes.push("M512_HONESTY_CPU_GATE_OVERRIDE");
    if (honesty.claimedAchievedSavings !== false) codes.push("M512_ACHIEVED_SAVINGS_CLAIMED");
    if (honesty.physicalBoardStatus !== "needs real board") codes.push("M512_BOARD_STATUS_CHANGED");
  }

  const digest = candidate.m512MultiscaleMetricManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) codes.push("M512_DIGEST_MALFORMED");
  else {
    const { m512MultiscaleMetricManifestSha256: _ignored, ...rest } = candidate;
    void _ignored;
    if (canonicalSha256(rest) !== digest) codes.push("M512_DIGEST_MISMATCH");
    if (digest !== expected.m512MultiscaleMetricManifestSha256) codes.push("M512_DIGEST_NOT_CANONICAL");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
