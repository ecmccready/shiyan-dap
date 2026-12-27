/**
 * M514: Blackwell Reference Architecture Envelopes (abstract, SIMULATION_ONLY).
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture &
 * Recursive Architecture Builder, Pass 1, PR 4 of 5.
 *
 * Declares two abstract reference envelopes used only as named modeling references:
 *   B200_CLASS_SINGLE_NODE_REF  - single-node accelerator-class reference (CLUSTER scale)
 *   GB300_NVL72_CLASS_RACK_REF  - rack-scale accelerator-class reference (GLOBAL scale)
 *
 * Each envelope is parameterized strictly as abstract dimensionless bottleneck ratios derived
 * from the CPU_LIVE-calibrated M512 multiscale five-term shares and the M513 boundary model:
 *   computeToMemoryRatio, kvCachePressureIndex, collectiveFabricContentionIndex,
 *   coordinationOverheadShare.
 *
 * No physical GPU FLOPS, HBM bandwidth, NVLink bandwidth, power, or latency figure is stated or
 * measured. Tagged REFERENCE_ENVELOPE_SIMULATION_ONLY, liveHardwareMeasured: false,
 * canOverrideCpuGate: false, PROFILE_B_VIRTUAL_REFERENCE.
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
  verifyM512MultiscaleMetricManifest,
  type MultiscaleLevel,
} from "./m512-multiscale-metric";
import {
  buildM513ComputationalBoundaryManifest,
  verifyM513ComputationalBoundaryManifest,
} from "./m513-computational-boundary";

export const M514_CONTRACT = "aethel.virtual-silicon-foundry.m514-reference-envelopes/1" as const;
export const M514_MILESTONE = "M514" as const;
export const M514_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M514_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M514_PASS = "PASS_1_PROFILE_CONTRACT_MULTISCALE_METRIC_BOUNDARY_REFERENCE_ENVELOPES_GATE" as const;
export const M514_HONESTY_FOOTER = EL_HONESTY_FOOTER;
export const M514_ENVELOPE_TAG = "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const;

export const VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M514: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m514-reference-envelopes.ts",
  "scripts/check-m514-reference-envelopes.ts",
]);

export type ReferenceEnvelopeId = "B200_CLASS_SINGLE_NODE_REF" | "GB300_NVL72_CLASS_RACK_REF";
export const REFERENCE_ENVELOPE_IDS: readonly ReferenceEnvelopeId[] = Object.freeze([
  "B200_CLASS_SINGLE_NODE_REF",
  "GB300_NVL72_CLASS_RACK_REF",
] as const);

export const REFERENCE_ENVELOPE_SCALE: Readonly<Record<ReferenceEnvelopeId, MultiscaleLevel>> = Object.freeze({
  B200_CLASS_SINGLE_NODE_REF: "CLUSTER",
  GB300_NVL72_CLASS_RACK_REF: "GLOBAL",
});

export const M514_ENVELOPE_DISCLAIMER =
  "Abstract dimensionless reference envelope named after a public accelerator architecture class for modeling only. REFERENCE_ENVELOPE_SIMULATION_ONLY: no live hardware was measured, and no FLOPS, memory bandwidth, interconnect bandwidth, power, or latency figure is stated. CPU_LIVE remains the sole live customer execution substrate." as const;

export type DimensionlessRatioName =
  | "computeToMemoryRatio"
  | "kvCachePressureIndex"
  | "collectiveFabricContentionIndex"
  | "coordinationOverheadShare";

export const DIMENSIONLESS_RATIO_NAMES: readonly DimensionlessRatioName[] = Object.freeze([
  "computeToMemoryRatio",
  "kvCachePressureIndex",
  "collectiveFabricContentionIndex",
  "coordinationOverheadShare",
] as const);

export interface EnvelopeClassRatios {
  readonly classId: ElClassId;
  readonly scale: MultiscaleLevel;
  readonly computeToMemoryRatio: number;
  readonly kvCachePressureIndex: number;
  readonly collectiveFabricContentionIndex: number;
  readonly coordinationOverheadShare: number;
  readonly boundaryEtaBound: number;
  readonly units: "DIMENSIONLESS";
  readonly sourceM512RecordSha256: string;
}

export interface ReferenceEnvelope {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly referenceScale: MultiscaleLevel;
  readonly envelopeTag: typeof M514_ENVELOPE_TAG;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly evidenceOnly: true;
  readonly liveHardwareMeasured: false;
  readonly canOverrideCpuGate: false;
  readonly fabricatedHardwareNumbers: false;
  readonly disclaimer: typeof M514_ENVELOPE_DISCLAIMER;
  readonly classRatios: readonly EnvelopeClassRatios[];
  readonly meanComputeToMemoryRatio: number;
  readonly meanKvCachePressureIndex: number;
  readonly meanCollectiveFabricContentionIndex: number;
  readonly meanCoordinationOverheadShare: number;
  readonly envelopeSha256: string;
}

export interface M514ReferenceEnvelopesManifest {
  readonly contract: typeof M514_CONTRACT;
  readonly milestone: typeof M514_MILESTONE;
  readonly prPosition: typeof M514_PR_POSITION;
  readonly sequence: typeof M514_SEQUENCE;
  readonly pass: typeof M514_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly envelopeTag: typeof M514_ENVELOPE_TAG;
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly evidenceOnly: true;
  readonly liveHardwareMeasured: false;
  readonly canOverrideCpuGate: false;
  readonly sourceM512ManifestSha256: string;
  readonly sourceM513ManifestSha256: string;
  readonly upstreamEvidenceVerified: boolean;
  readonly envelopeCount: 2;
  readonly envelopes: readonly [ReferenceEnvelope, ReferenceEnvelope];
  readonly rackContentionExceedsSingleNode: boolean;
  readonly allRatiosDimensionlessAndFinite: boolean;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M514_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m514ReferenceEnvelopesManifestSha256: string;
}

export interface M514Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

/** Keys that would indicate a fabricated absolute hardware figure. */
export const FORBIDDEN_HARDWARE_FIGURE_KEYS: readonly string[] = Object.freeze([
  "flops",
  "teraflops",
  "petaflops",
  "hbmBandwidth",
  "memoryBandwidthGbps",
  "nvlinkBandwidth",
  "interconnectBandwidthGbps",
  "powerWatts",
  "latencyMs",
  "measuredHardwareThroughput",
]);

function mean(xs: readonly number[]): number {
  return round12(xs.reduce((a, b) => a + b, 0) / xs.length);
}

function buildEnvelope(
  envelopeId: ReferenceEnvelopeId,
  m512: ReturnType<typeof buildM512MultiscaleMetricManifest>,
  m513: ReturnType<typeof buildM513ComputationalBoundaryManifest>,
): ReferenceEnvelope {
  const scale = REFERENCE_ENVELOPE_SCALE[envelopeId];
  const classRatios: EnvelopeClassRatios[] = m512.classSummaries.map((c) => {
    const r = c.scales.find((s) => s.scale === scale);
    if (r === undefined) throw new Error("M514 missing scale " + scale + " for " + c.classId);
    const d = r.denominator;
    const boundary = m513.records.find((b) => b.classId === c.classId && b.scale === scale);
    if (boundary === undefined) throw new Error("M514 missing boundary record for " + c.classId);
    const total = d.totalDenominatorCost;
    return Object.freeze({
      classId: c.classId,
      scale,
      computeToMemoryRatio: round12(d.compute / d.memory),
      kvCachePressureIndex: round12(d.memory / total),
      collectiveFabricContentionIndex: round12(d.network / total),
      coordinationOverheadShare: round12((d.coordination + d.overhead) / total),
      boundaryEtaBound: boundary.etaBound,
      units: "DIMENSIONLESS" as const,
      sourceM512RecordSha256: r.recordSha256,
    });
  });
  const body = {
    envelopeId,
    referenceScale: scale,
    envelopeTag: M514_ENVELOPE_TAG,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    evidenceOnly: true as const,
    liveHardwareMeasured: false as const,
    canOverrideCpuGate: false as const,
    fabricatedHardwareNumbers: false as const,
    disclaimer: M514_ENVELOPE_DISCLAIMER,
    classRatios: Object.freeze(classRatios),
    meanComputeToMemoryRatio: mean(classRatios.map((x) => x.computeToMemoryRatio)),
    meanKvCachePressureIndex: mean(classRatios.map((x) => x.kvCachePressureIndex)),
    meanCollectiveFabricContentionIndex: mean(classRatios.map((x) => x.collectiveFabricContentionIndex)),
    meanCoordinationOverheadShare: mean(classRatios.map((x) => x.coordinationOverheadShare)),
  };
  return Object.freeze({ ...body, envelopeSha256: canonicalSha256(body) });
}

let cached: M514ReferenceEnvelopesManifest | null = null;

export function buildM514ReferenceEnvelopesManifestUncached(): M514ReferenceEnvelopesManifest {
  const m512 = buildM512MultiscaleMetricManifest();
  const m513 = buildM513ComputationalBoundaryManifest();
  const upstreamEvidenceVerified =
    verifyM512MultiscaleMetricManifest(m512).accepted && verifyM513ComputationalBoundaryManifest(m513).accepted;
  const node = buildEnvelope("B200_CLASS_SINGLE_NODE_REF", m512, m513);
  const rack = buildEnvelope("GB300_NVL72_CLASS_RACK_REF", m512, m513);
  const body = {
    contract: M514_CONTRACT,
    milestone: M514_MILESTONE,
    prPosition: M514_PR_POSITION,
    sequence: M514_SEQUENCE,
    pass: M514_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M514,
    envelopeTag: M514_ENVELOPE_TAG,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    evidenceOnly: true as const,
    liveHardwareMeasured: false as const,
    canOverrideCpuGate: false as const,
    sourceM512ManifestSha256: m512.m512MultiscaleMetricManifestSha256,
    sourceM513ManifestSha256: m513.m513ComputationalBoundaryManifestSha256,
    upstreamEvidenceVerified,
    envelopeCount: 2 as const,
    envelopes: [node, rack] as const,
    rackContentionExceedsSingleNode: rack.meanCollectiveFabricContentionIndex > node.meanCollectiveFabricContentionIndex,
    allRatiosDimensionlessAndFinite: [node, rack].every((e) =>
      e.classRatios.every(
        (x) =>
          x.units === "DIMENSIONLESS" &&
          DIMENSIONLESS_RATIO_NAMES.every((n) => Number.isFinite(x[n]) && x[n] >= 0) &&
          x.computeToMemoryRatio > 0,
      ),
    ),
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M514_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m514ReferenceEnvelopesManifestSha256: canonicalSha256(body) });
}

export function buildM514ReferenceEnvelopesManifest(): M514ReferenceEnvelopesManifest {
  if (cached === null) cached = buildM514ReferenceEnvelopesManifestUncached();
  return cached;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

function findForbiddenHardwareKeys(value: unknown, found: string[]): void {
  if (Array.isArray(value)) {
    for (const v of value) findForbiddenHardwareKeys(v, found);
    return;
  }
  if (!isRecord(value)) return;
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_HARDWARE_FIGURE_KEYS.some((f) => f.toLowerCase() === k.toLowerCase())) found.push(k);
    findForbiddenHardwareKeys(v, found);
  }
}

export function verifyM514ReferenceEnvelopesManifest(candidate: unknown): M514Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["M514_NOT_AN_OBJECT"] };
  const expected = buildM514ReferenceEnvelopesManifest();
  if (candidate.contract !== M514_CONTRACT) codes.push("M514_CONTRACT_MISMATCH");
  if (candidate.envelopeTag !== M514_ENVELOPE_TAG) codes.push("M514_ENVELOPE_TAG_CHANGED");
  if (candidate.profileId !== "PROFILE_B_VIRTUAL_REFERENCE") codes.push("M514_PROFILE_NOT_B");
  if (candidate.evidenceOnly !== true) codes.push("M514_NOT_EVIDENCE_ONLY");
  if (candidate.liveHardwareMeasured !== false) codes.push("M514_LIVE_HARDWARE_MEASURED_CLAIMED");
  if (candidate.canOverrideCpuGate !== false) codes.push("M514_CPU_GATE_OVERRIDE");
  if (candidate.sourceM512ManifestSha256 !== expected.sourceM512ManifestSha256) codes.push("M514_M512_ANCHOR_MISMATCH");
  if (candidate.sourceM513ManifestSha256 !== expected.sourceM513ManifestSha256) codes.push("M514_M513_ANCHOR_MISMATCH");

  const envelopes = candidate.envelopes;
  if (!Array.isArray(envelopes) || envelopes.length !== 2) codes.push("M514_ENVELOPE_COUNT_INVALID");
  else {
    for (const id of REFERENCE_ENVELOPE_IDS) {
      const e = envelopes.find((x) => isRecord(x) && x.envelopeId === id);
      if (!isRecord(e)) {
        codes.push("M514_ENVELOPE_MISSING_" + id);
        continue;
      }
      if (e.envelopeTag !== M514_ENVELOPE_TAG) codes.push("M514_ENVELOPE_TAG_CHANGED");
      if (e.disclaimer !== M514_ENVELOPE_DISCLAIMER) codes.push("M514_DISCLAIMER_MISSING_OR_CHANGED");
      if (e.liveHardwareMeasured !== false) codes.push("M514_ENVELOPE_LIVE_HARDWARE_MEASURED_CLAIMED");
      if (e.canOverrideCpuGate !== false) codes.push("M514_ENVELOPE_CPU_GATE_OVERRIDE");
      if (e.fabricatedHardwareNumbers !== false) codes.push("M514_ENVELOPE_FABRICATED_HARDWARE_NUMBERS");
      if (e.referenceScale !== REFERENCE_ENVELOPE_SCALE[id]) codes.push("M514_ENVELOPE_SCALE_CHANGED");
      if (!Array.isArray(e.classRatios) || e.classRatios.length !== 4) codes.push("M514_CLASS_RATIO_COUNT_INVALID");
      else {
        for (const x of e.classRatios) {
          if (!isRecord(x)) {
            codes.push("M514_CLASS_RATIO_MALFORMED");
            continue;
          }
          if (x.units !== "DIMENSIONLESS") codes.push("M514_RATIO_NOT_DIMENSIONLESS");
          for (const n of DIMENSIONLESS_RATIO_NAMES) {
            const v = x[n];
            if (typeof v !== "number" || !Number.isFinite(v) || v < 0) codes.push("M514_RATIO_INVALID");
          }
        }
      }
    }
  }

  const forbidden: string[] = [];
  findForbiddenHardwareKeys(candidate, forbidden);
  if (forbidden.length > 0) codes.push("M514_ABSOLUTE_HARDWARE_FIGURE_PRESENT");

  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("M514_HONESTY_MISSING");
  else {
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("M514_GPU_TPU_CLAIMED");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M514_PHYSICAL_CHIP_ESTABLISHED");
    if (honesty.canOverrideCpuGate !== false) codes.push("M514_HONESTY_CPU_GATE_OVERRIDE");
    if (honesty.claimedAchievedSavings !== false) codes.push("M514_ACHIEVED_SAVINGS_CLAIMED");
    if (honesty.physicalBoardStatus !== "needs real board") codes.push("M514_BOARD_STATUS_CHANGED");
  }

  const digest = candidate.m514ReferenceEnvelopesManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) codes.push("M514_DIGEST_MALFORMED");
  else {
    const { m514ReferenceEnvelopesManifestSha256: _ignored, ...rest } = candidate;
    void _ignored;
    if (canonicalSha256(rest) !== digest) codes.push("M514_DIGEST_MISMATCH");
    if (digest !== expected.m514ReferenceEnvelopesManifestSha256) codes.push("M514_DIGEST_NOT_CANONICAL");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
