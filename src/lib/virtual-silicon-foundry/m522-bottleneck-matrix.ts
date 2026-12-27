/**
 * M522: Reference-Envelope Bottleneck Sensitivity Matrix.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive
 * Architecture Builder, Pass 3, PR 2 of 5.
 *
 * Compares dimensionless bottleneck shares and shifts across the five Value denominator terms
 * (Compute, Memory, Network, Coordination, Overhead) between two reference envelopes:
 *   - B200_CLASS_SINGLE_NODE_REF
 *   - GB300_NVL72_CLASS_RACK_REF
 *
 * Both envelopes are declared dimensionless SIMULATION_ONLY model parameters (relative emphasis
 * weights). They are NOT vendor specifications and carry zero FLOPS, HBM, or interconnect hardware
 * numbers. The starting shares per class are the M469 five-term decomposition shares, which are
 * calibrated to CPU_LIVE total cost (decomposition itself SIMULATION_ONLY).
 *
 * modeledShare_t = normalize(cpuLiveCalibratedShare_t * envelopeEmphasis_t)
 * shift_t = rackModeledShare_t - singleNodeModeledShare_t
 *
 * liveHardwareMeasured: false. canOverrideCpuGate: false. Profile B reference-envelope modeling only.
 */
import { isRecord, round12, sha256Json, SHA256_RE } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { M254_HONESTY_FOOTER, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { buildM469FiveTermValueManifest, FIVE_TERM_NAMES, type FiveTermName } from "../aethel-asset/m469-five-term-value";

export const VSF_SEQUENCE = "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const VSF_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export interface FoundryHonestyBoundary {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING";
  readonly profileC: "NOT_ESTABLISHED_PHYSICAL_SILICON";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly zeroHardwareParityOrSpeedupClaim: true;
}

export const FOUNDRY_HONESTY: FoundryHonestyBoundary = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" as const,
  profileB: "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING" as const,
  profileC: "NOT_ESTABLISHED_PHYSICAL_SILICON" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  liveHardwareMeasured: false as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  scp4dStatus: "STUB_ONLY" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
  zeroHardwareParityOrSpeedupClaim: true as const,
});

export const M522_CONTRACT = "aethel.virtual-silicon-foundry.m522-reference-envelope-bottleneck-matrix/1" as const;
export const M522_MILESTONE = "M522" as const;
export const M522_PASS = "PASS_3_CPU_ONLY_BENCHMARKS_ENVELOPE_MATRIX_MERKLE_GATE_API" as const;

export type ReferenceEnvelopeId = "B200_CLASS_SINGLE_NODE_REF" | "GB300_NVL72_CLASS_RACK_REF";

export const REFERENCE_ENVELOPE_IDS: readonly ReferenceEnvelopeId[] = Object.freeze([
  "B200_CLASS_SINGLE_NODE_REF",
  "GB300_NVL72_CLASS_RACK_REF",
] as const);

export type TermVector = Readonly<Record<FiveTermName, number>>;

export interface ReferenceEnvelopeDefinition {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly referenceRole: "SINGLE_NODE_REFERENCE_ENVELOPE" | "RACK_SCALE_REFERENCE_ENVELOPE";
  readonly emphasis: TermVector;
  readonly parameterKind: "DIMENSIONLESS_MODEL_EMPHASIS_WEIGHT";
  readonly vendorSpecification: false;
  readonly containsHardwarePerformanceNumbers: false;
  readonly mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
  readonly liveHardwareMeasured: false;
}

/**
 * Dimensionless emphasis weights. These are modeling assumptions that express a relative
 * single-node versus rack-scale bottleneck emphasis. They are not measured hardware constants.
 */
export const REFERENCE_ENVELOPES: readonly ReferenceEnvelopeDefinition[] = Object.freeze([
  Object.freeze({
    envelopeId: "B200_CLASS_SINGLE_NODE_REF" as const,
    referenceRole: "SINGLE_NODE_REFERENCE_ENVELOPE" as const,
    emphasis: Object.freeze({ compute: 1.25, memory: 1.15, network: 0.7, coordination: 0.75, overhead: 1.0 }),
    parameterKind: "DIMENSIONLESS_MODEL_EMPHASIS_WEIGHT" as const,
    vendorSpecification: false as const,
    containsHardwarePerformanceNumbers: false as const,
    mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const,
    liveHardwareMeasured: false as const,
  }),
  Object.freeze({
    envelopeId: "GB300_NVL72_CLASS_RACK_REF" as const,
    referenceRole: "RACK_SCALE_REFERENCE_ENVELOPE" as const,
    emphasis: Object.freeze({ compute: 1.05, memory: 1.0, network: 1.35, coordination: 1.3, overhead: 0.95 }),
    parameterKind: "DIMENSIONLESS_MODEL_EMPHASIS_WEIGHT" as const,
    vendorSpecification: false as const,
    containsHardwarePerformanceNumbers: false as const,
    mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const,
    liveHardwareMeasured: false as const,
  }),
]);

export interface EnvelopeModeledShares {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly shares: TermVector;
  readonly shareSum: number;
  readonly dominantTerm: FiveTermName;
  readonly mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
}

export interface BottleneckShiftCell {
  readonly term: FiveTermName;
  readonly cpuLiveCalibratedShare: number;
  readonly singleNodeModeledShare: number;
  readonly rackScaleModeledShare: number;
  readonly dimensionlessShiftRackMinusSingleNode: number;
}

export interface ClassBottleneckMatrixRow {
  readonly classId: BenchmarkClassId;
  readonly scheduleKind: "STRUCTURED";
  readonly sourceRecordSha256: string;
  readonly cpuLiveCalibratedShares: TermVector;
  readonly singleNode: EnvelopeModeledShares;
  readonly rackScale: EnvelopeModeledShares;
  readonly cells: readonly BottleneckShiftCell[];
  readonly dominantTermShifted: boolean;
  readonly largestAbsoluteShiftTerm: FiveTermName;
  readonly largestAbsoluteShift: number;
  readonly liveHardwareMeasured: false;
  readonly rowSha256: string;
}

export interface M522BottleneckMatrixManifest {
  readonly contract: typeof M522_CONTRACT;
  readonly milestone: typeof M522_MILESTONE;
  readonly sequence: typeof VSF_SEQUENCE;
  readonly pass: typeof M522_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly sourceM469FiveTermValueManifestSha256: string;
  readonly envelopes: readonly ReferenceEnvelopeDefinition[];
  readonly terms: readonly FiveTermName[];
  readonly classCount: 4;
  readonly rows: readonly ClassBottleneckMatrixRow[];
  readonly allSharesNormalized: boolean;
  readonly allShiftsDimensionless: boolean;
  readonly liveHardwareMeasured: false;
  readonly referenceEnvelopeMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
  readonly disclosure: string;
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof VSF_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m522BottleneckMatrixManifestSha256: string;
}

export interface M522Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export const M522_DISCLOSURE =
  "Reference envelopes are dimensionless SIMULATION_ONLY model parameters named after B200-class single-node and GB300 NVL72-class rack-scale reference architectures. No live accelerator was measured, no vendor performance number is used, and no hardware parity or speedup is claimed." as const;

function normalize(raw: TermVector): TermVector {
  const sum = FIVE_TERM_NAMES.reduce((acc, t) => acc + raw[t], 0);
  if (!(sum > 0)) throw new Error("M522: non-positive share sum");
  const out: Record<FiveTermName, number> = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  let acc = 0;
  for (const t of FIVE_TERM_NAMES.slice(0, 4)) {
    out[t] = round12(raw[t] / sum);
    acc += out[t];
  }
  out.overhead = round12(1 - acc);
  return Object.freeze(out);
}

function dominant(shares: TermVector): FiveTermName {
  let best: FiveTermName = "compute";
  for (const t of FIVE_TERM_NAMES) if (shares[t] > shares[best]) best = t;
  return best;
}

function modeled(env: ReferenceEnvelopeDefinition, base: TermVector): EnvelopeModeledShares {
  const raw: Record<FiveTermName, number> = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
  for (const t of FIVE_TERM_NAMES) raw[t] = base[t] * env.emphasis[t];
  const shares = normalize(raw);
  const shareSum = round12(FIVE_TERM_NAMES.reduce((acc, t) => acc + shares[t], 0));
  return Object.freeze({
    envelopeId: env.envelopeId,
    shares,
    shareSum,
    dominantTerm: dominant(shares),
    mode: "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const,
  });
}

export function buildM522BottleneckMatrixManifest(): M522BottleneckMatrixManifest {
  const m469 = buildM469FiveTermValueManifest();
  const single = REFERENCE_ENVELOPES[0];
  const rack = REFERENCE_ENVELOPES[1];
  const rows: ClassBottleneckMatrixRow[] = [];
  for (const summary of m469.classSummaries) {
    const d = summary.structured.denominator;
    const base = normalize({
      compute: d.compute,
      memory: d.memory,
      network: d.network,
      coordination: d.coordination,
      overhead: d.overhead,
    });
    const singleNode = modeled(single, base);
    const rackScale = modeled(rack, base);
    const cells: readonly BottleneckShiftCell[] = Object.freeze(
      FIVE_TERM_NAMES.map((term) =>
        Object.freeze({
          term,
          cpuLiveCalibratedShare: base[term],
          singleNodeModeledShare: singleNode.shares[term],
          rackScaleModeledShare: rackScale.shares[term],
          dimensionlessShiftRackMinusSingleNode: round12(rackScale.shares[term] - singleNode.shares[term]),
        }),
      ),
    );
    let largestAbsoluteShiftTerm: FiveTermName = "compute";
    for (const c of cells) {
      const prev = cells.find((x) => x.term === largestAbsoluteShiftTerm);
      if (prev !== undefined && Math.abs(c.dimensionlessShiftRackMinusSingleNode) > Math.abs(prev.dimensionlessShiftRackMinusSingleNode)) {
        largestAbsoluteShiftTerm = c.term;
      }
    }
    const largest = cells.find((x) => x.term === largestAbsoluteShiftTerm);
    const body = {
      classId: summary.classId as BenchmarkClassId,
      scheduleKind: "STRUCTURED" as const,
      sourceRecordSha256: summary.structured.recordSha256,
      cpuLiveCalibratedShares: base,
      singleNode,
      rackScale,
      cells,
      dominantTermShifted: singleNode.dominantTerm !== rackScale.dominantTerm,
      largestAbsoluteShiftTerm,
      largestAbsoluteShift: largest === undefined ? 0 : round12(Math.abs(largest.dimensionlessShiftRackMinusSingleNode)),
      liveHardwareMeasured: false as const,
    };
    rows.push(Object.freeze({ ...body, rowSha256: sha256Json(body) }));
  }

  const manifestBody = {
    contract: M522_CONTRACT,
    milestone: M522_MILESTONE,
    sequence: VSF_SEQUENCE,
    pass: M522_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    sourceM469FiveTermValueManifestSha256: m469.m469FiveTermValueManifestSha256,
    envelopes: REFERENCE_ENVELOPES,
    terms: FIVE_TERM_NAMES,
    classCount: 4 as const,
    rows: Object.freeze(rows),
    allSharesNormalized: rows.every(
      (r) => Math.abs(r.singleNode.shareSum - 1) <= 1e-9 && Math.abs(r.rackScale.shareSum - 1) <= 1e-9,
    ),
    allShiftsDimensionless: rows.every((r) =>
      r.cells.every((c) => Math.abs(c.dimensionlessShiftRackMinusSingleNode) <= 1 && Number.isFinite(c.dimensionlessShiftRackMinusSingleNode)),
    ),
    liveHardwareMeasured: false as const,
    referenceEnvelopeMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const,
    disclosure: M522_DISCLOSURE,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: VSF_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...manifestBody, m522BottleneckMatrixManifestSha256: sha256Json(manifestBody) });
}

export function verifyM522BottleneckMatrixManifest(candidate: unknown): M522Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m522BottleneckMatrixManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM522BottleneckMatrixManifest();
  if (claimed !== live.m522BottleneckMatrixManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
  const h = candidate.honesty;
  if (!isRecord(h)) codes.push("REJECTED_MALFORMED_HONESTY");
  else {
    if (h.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
    if (h.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_INVALID_MODEL_MODE");
    if (h.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
    if (h.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
    if (h.claimedAchievedSavings !== false) codes.push("REJECTED_SAVINGS_OVERCLAIM");
    if (h.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
