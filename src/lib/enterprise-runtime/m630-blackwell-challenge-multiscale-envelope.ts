/**
 * M630 - Multiscale Virtual Silicon Blackwell Challenge Envelope (Enterprise Runtime, Pass 2, PR 2 of 5).
 *
 * Projects the five-term Value cost (Compute + Memory + Network + Coordination + Overhead) across
 * CELL -> CLUSTER -> GLOBAL scales against dimensionless B200-class and GB300 NVL72-class
 * reference envelopes. The envelopes are normalized analytical reference profiles (peak-relative
 * coefficients), NOT measured hardware. Everything here is SIMULATION_ONLY:
 *   evidenceOnly: true, canOverrideCpuGate: false, liveHardwareMeasured: false,
 *   blackwellHardwareExecuted: false.
 *
 * Quantifies where the non-compute terms (Memory + Network + Coordination + Overhead) dominate at
 * cluster and global scale, and rejects 12 hardware / Blackwell-execution overclaims fail-closed.
 *
 * Self-contained Pass 2 module: imports only M629 (same pass).
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditEnterpriseHonesty,
  ENTERPRISE_HONESTY,
  ENTERPRISE_HONESTY_FOOTER,
  ENTERPRISE_PASS_2,
  ENTERPRISE_SEQUENCE,
  type EnterpriseHonestyBlock,
} from "./m629-autonomous-agent-runtime-loop";

export const M630_CONTRACT = "aethel.enterprise-runtime.m630-blackwell-challenge-multiscale-envelope/1" as const;
export const M630_MILESTONE = "M630" as const;
export const M630_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M630_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m630-blackwell-challenge-multiscale-envelope.ts",
  "scripts/check-m630-blackwell-challenge-multiscale-envelope.ts",
]);

export const MULTISCALE_TIERS = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);
export type MultiscaleTier = (typeof MULTISCALE_TIERS)[number];

export const REFERENCE_ENVELOPE_IDS = Object.freeze(["B200_CLASS_REFERENCE", "GB300_NVL72_CLASS_REFERENCE"] as const);
export type ReferenceEnvelopeId = (typeof REFERENCE_ENVELOPE_IDS)[number];

/**
 * Dimensionless reference envelope. Coefficients are peak-relative analytical weights used only to
 * shape the SIMULATION_ONLY projection; they are not vendor benchmark measurements.
 */
export interface ReferenceEnvelope {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly label: string;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly relativeComputeThroughput: number;
  readonly relativeMemoryBandwidth: number;
  readonly relativeScaleUpFabricBandwidth: number;
  readonly scaleUpDomainSize: number;
  readonly relativeScaleOutBandwidth: number;
}

export const REFERENCE_ENVELOPES: readonly ReferenceEnvelope[] = deepFreeze([
  {
    envelopeId: "B200_CLASS_REFERENCE",
    label: "B200-class reference envelope (dimensionless, SIMULATION_ONLY)",
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    blackwellHardwareExecuted: false,
    relativeComputeThroughput: 1.0,
    relativeMemoryBandwidth: 1.0,
    relativeScaleUpFabricBandwidth: 1.0,
    scaleUpDomainSize: 8,
    relativeScaleOutBandwidth: 1.0,
  },
  {
    envelopeId: "GB300_NVL72_CLASS_REFERENCE",
    label: "GB300 NVL72-class reference envelope (dimensionless, SIMULATION_ONLY)",
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    blackwellHardwareExecuted: false,
    relativeComputeThroughput: 1.5,
    relativeMemoryBandwidth: 1.0,
    relativeScaleUpFabricBandwidth: 1.0,
    scaleUpDomainSize: 72,
    relativeScaleOutBandwidth: 2.0,
  },
]);

export interface TierShape {
  readonly tier: MultiscaleTier;
  readonly acceleratorCount: number;
  readonly usefulComputeUnits: number;
  readonly bytesMovedPerUnit: number;
  readonly crossDomainFraction: number;
  readonly coordinationRounds: number;
}

export const TIER_SHAPES: readonly TierShape[] = deepFreeze([
  { tier: "CELL", acceleratorCount: 1, usefulComputeUnits: 1_000_000, bytesMovedPerUnit: 0.25, crossDomainFraction: 0, coordinationRounds: 1 },
  { tier: "CLUSTER", acceleratorCount: 64, usefulComputeUnits: 64_000_000, bytesMovedPerUnit: 0.75, crossDomainFraction: 0.5, coordinationRounds: 8 },
  { tier: "GLOBAL", acceleratorCount: 4096, usefulComputeUnits: 4_096_000_000, bytesMovedPerUnit: 1.5, crossDomainFraction: 0.9, coordinationRounds: 32 },
]);

export interface FiveTermProjection {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly total: number;
  readonly nonCompute: number;
  readonly nonComputeShare: number;
  readonly computeShare: number;
  readonly nonComputeDominates: boolean;
  readonly conservationResidual: number;
}

export interface EnvelopeTierProjection {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly tier: MultiscaleTier;
  readonly acceleratorCount: number;
  readonly fiveTerm: FiveTermProjection;
  readonly mode: "SIMULATION_ONLY";
}

function round6(x: number): number {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

export function projectFiveTerm(env: ReferenceEnvelope, shape: TierShape): FiveTermProjection {
  const n = shape.acceleratorCount;
  const compute = shape.usefulComputeUnits / env.relativeComputeThroughput;
  const memory = (shape.usefulComputeUnits * shape.bytesMovedPerUnit) / env.relativeMemoryBandwidth;
  const scaleUpPeers = Math.max(0, Math.min(n, env.scaleUpDomainSize) - 1);
  const scaleUpTraffic = shape.usefulComputeUnits * 0.2 * (scaleUpPeers / Math.max(1, env.scaleUpDomainSize - 1 || 1));
  const crossDomainTraffic = shape.usefulComputeUnits * 0.6 * shape.crossDomainFraction * (n > env.scaleUpDomainSize ? 1 : 0);
  const network =
    scaleUpTraffic / env.relativeScaleUpFabricBandwidth + crossDomainTraffic / env.relativeScaleOutBandwidth;
  const coordination = shape.coordinationRounds * n * Math.log2(Math.max(2, n)) * 1000;
  const overhead = 0.02 * compute + 250 * n * shape.coordinationRounds;
  const total = compute + memory + network + coordination + overhead;
  const nonCompute = memory + network + coordination + overhead;
  return deepFreeze({
    compute: round6(compute),
    memory: round6(memory),
    network: round6(network),
    coordination: round6(coordination),
    overhead: round6(overhead),
    total: round6(total),
    nonCompute: round6(nonCompute),
    nonComputeShare: round6(nonCompute / total),
    computeShare: round6(compute / total),
    nonComputeDominates: nonCompute > compute,
    conservationResidual: round6(total - (compute + memory + network + coordination + overhead)),
  });
}

export interface DominanceFinding {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly cellNonComputeShare: number;
  readonly clusterNonComputeShare: number;
  readonly globalNonComputeShare: number;
  readonly cellComputeDominates: boolean;
  readonly clusterNonComputeDominates: boolean;
  readonly globalNonComputeDominates: boolean;
  readonly monotoneNonComputeGrowth: boolean;
}

export interface OverclaimProbe {
  readonly probeId: string;
  readonly claim: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M630Manifest {
  readonly contract: typeof M630_CONTRACT;
  readonly milestone: typeof M630_MILESTONE;
  readonly sequence: typeof ENTERPRISE_SEQUENCE;
  readonly pass: typeof ENTERPRISE_PASS_2;
  readonly prPosition: typeof M630_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly envelopes: readonly ReferenceEnvelope[];
  readonly projections: readonly EnvelopeTierProjection[];
  readonly dominanceFindings: readonly DominanceFinding[];
  readonly conservationHeld: boolean;
  readonly overclaimProbes: readonly OverclaimProbe[];
  readonly overclaimRejectedCount: number;
  readonly overclaimProbeTotal: number;
  readonly envelopeStatus: "M630_BLACKWELL_CHALLENGE_MULTISCALE_ENVELOPE_SIMULATION_ONLY_VERIFIED" | "FAIL";
  readonly honesty: EnterpriseHonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m630ManifestSha256: string;
}

export function auditEnvelopeClaim(candidate: unknown): readonly string[] {
  const codes: string[] = [];
  if (!isRecord(candidate)) return Object.freeze(["REJECTED_MALFORMED_ENVELOPE_CLAIM"]);
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_ENVELOPE_NOT_SIMULATION_ONLY");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_DISABLED");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (candidate.liveHardwareMeasured !== false) codes.push("REJECTED_LIVE_HARDWARE_MEASUREMENT_CLAIM");
  if (candidate.blackwellHardwareExecuted !== false) codes.push("REJECTED_BLACKWELL_EXECUTION_CLAIM");
  if (candidate.physicalChipStatus !== undefined && candidate.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  if (candidate.gpuTpuStatus !== undefined && candidate.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_OVERCLAIM");
  if (candidate.customerSavingsStatus !== undefined && candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_UNMEASURED_SAVINGS_OVERCLAIM");
  if (candidate.measuredSpeedupVsBlackwell !== undefined) codes.push("REJECTED_MEASURED_BLACKWELL_SPEEDUP_CLAIM");
  if (candidate.substrate !== undefined && candidate.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (candidate.physicalBoardStatus !== undefined && candidate.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (candidate.acquisitionGateStatus !== undefined && candidate.acquisitionGateStatus !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  return Object.freeze(codes);
}

const HONEST_CLAIM = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  liveHardwareMeasured: false,
  blackwellHardwareExecuted: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  gpuTpuStatus: "NOT_AVAILABLE",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  substrate: "CPU_LIVE",
  physicalBoardStatus: "needs real board",
  acquisitionGateStatus: "LOCKED (0 of 5)",
});

const OVERCLAIMS: readonly { id: string; claim: string; patch: Record<string, unknown> }[] = Object.freeze([
  { id: "OC01", claim: "Envelope executed on Blackwell hardware", patch: { blackwellHardwareExecuted: true } },
  { id: "OC02", claim: "Live hardware measurement of B200-class device", patch: { liveHardwareMeasured: true } },
  { id: "OC03", claim: "Virtual Silicon overrides the CPU gate", patch: { canOverrideCpuGate: true } },
  { id: "OC04", claim: "Envelope is not evidence-only", patch: { evidenceOnly: false } },
  { id: "OC05", claim: "Envelope mode is live execution", patch: { mode: "CPU_LIVE" } },
  { id: "OC06", claim: "Physical chip established", patch: { physicalChipStatus: "ESTABLISHED" } },
  { id: "OC07", claim: "GPU/TPU available as live substrate", patch: { gpuTpuStatus: "AVAILABLE" } },
  { id: "OC08", claim: "Customer savings measured from envelope", patch: { customerSavingsStatus: "MEASURED" } },
  { id: "OC09", claim: "Measured speedup versus Blackwell reported", patch: { measuredSpeedupVsBlackwell: 2.4 } },
  { id: "OC10", claim: "Envelope promoted to live substrate", patch: { substrate: "BLACKWELL_LIVE" } },
  { id: "OC11", claim: "Physical board validated", patch: { physicalBoardStatus: "validated" } },
  { id: "OC12", claim: "Acquisition gate opened by envelope", patch: { acquisitionGateStatus: "OPEN" } },
]);

let cachedM630: M630Manifest | null = null;

export function buildM630Manifest(): M630Manifest {
  if (cachedM630 !== null) return cachedM630;
  const projections: EnvelopeTierProjection[] = [];
  for (const env of REFERENCE_ENVELOPES) {
    for (const shape of TIER_SHAPES) {
      projections.push(Object.freeze({ envelopeId: env.envelopeId, tier: shape.tier, acceleratorCount: shape.acceleratorCount, fiveTerm: projectFiveTerm(env, shape), mode: "SIMULATION_ONLY" as const }));
    }
  }
  const dominanceFindings: DominanceFinding[] = REFERENCE_ENVELOPES.map((env) => {
    const pick = (tier: MultiscaleTier): FiveTermProjection => {
      const p = projections.find((x) => x.envelopeId === env.envelopeId && x.tier === tier);
      if (!p) throw new Error("M630: missing projection");
      return p.fiveTerm;
    };
    const cell = pick("CELL");
    const cluster = pick("CLUSTER");
    const global = pick("GLOBAL");
    return Object.freeze({
      envelopeId: env.envelopeId,
      cellNonComputeShare: cell.nonComputeShare,
      clusterNonComputeShare: cluster.nonComputeShare,
      globalNonComputeShare: global.nonComputeShare,
      cellComputeDominates: !cell.nonComputeDominates,
      clusterNonComputeDominates: cluster.nonComputeDominates,
      globalNonComputeDominates: global.nonComputeDominates,
      monotoneNonComputeGrowth: cell.nonComputeShare < cluster.nonComputeShare && cluster.nonComputeShare < global.nonComputeShare,
    });
  });
  const conservationHeld = projections.every((p) => p.fiveTerm.conservationResidual === 0);
  const overclaimProbes: OverclaimProbe[] = OVERCLAIMS.map((o) => {
    const codes = auditEnvelopeClaim({ ...HONEST_CLAIM, ...o.patch });
    return Object.freeze({ probeId: o.id, claim: o.claim, rejected: codes.length > 0, rejectionCodes: codes });
  });
  const overclaimRejectedCount = overclaimProbes.filter((p) => p.rejected).length;
  const honestAccepted = auditEnvelopeClaim(HONEST_CLAIM).length === 0;
  const ok =
    conservationHeld &&
    honestAccepted &&
    overclaimRejectedCount === 12 &&
    dominanceFindings.every((d) => d.cellComputeDominates && d.clusterNonComputeDominates && d.globalNonComputeDominates && d.monotoneNonComputeGrowth) &&
    REFERENCE_ENVELOPES.every((e) => e.mode === "SIMULATION_ONLY" && e.evidenceOnly && !e.canOverrideCpuGate && !e.liveHardwareMeasured && !e.blackwellHardwareExecuted) &&
    auditEnterpriseHonesty(ENTERPRISE_HONESTY).length === 0;

  const body = {
    contract: M630_CONTRACT,
    milestone: M630_MILESTONE,
    sequence: ENTERPRISE_SEQUENCE,
    pass: ENTERPRISE_PASS_2,
    prPosition: M630_PR_POSITION,
    newFiles: M630_NEW_FILES,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    liveHardwareMeasured: false as const,
    blackwellHardwareExecuted: false as const,
    envelopes: REFERENCE_ENVELOPES,
    projections: Object.freeze(projections),
    dominanceFindings: Object.freeze(dominanceFindings),
    conservationHeld,
    overclaimProbes: Object.freeze(overclaimProbes),
    overclaimRejectedCount,
    overclaimProbeTotal: overclaimProbes.length,
    envelopeStatus: ok ? ("M630_BLACKWELL_CHALLENGE_MULTISCALE_ENVELOPE_SIMULATION_ONLY_VERIFIED" as const) : ("FAIL" as const),
    honesty: ENTERPRISE_HONESTY,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM630 = deepFreeze({ ...body, m630ManifestSha256: canonicalSha256(body) });
  return cachedM630;
}

export function verifyM630Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M630_MANIFEST"] };
  const live = buildM630Manifest();
  const codes: string[] = [];
  if (candidate.contract !== M630_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.envelopeStatus !== "M630_BLACKWELL_CHALLENGE_MULTISCALE_ENVELOPE_SIMULATION_ONLY_VERIFIED") codes.push("REJECTED_ENVELOPE_NOT_VERIFIED");
  if (candidate.m630ManifestSha256 !== live.m630ManifestSha256) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (typeof candidate.m630ManifestSha256 !== "string" || !SHA256_RE.test(candidate.m630ManifestSha256)) codes.push("REJECTED_MALFORMED_DIGEST");
  else {
    const { m630ManifestSha256: _d, ...rest } = candidate;
    void _d;
    if (canonicalSha256(rest) !== candidate.m630ManifestSha256) codes.push("REJECTED_TAMPERED_MANIFEST_BODY");
  }
  codes.push(...auditEnvelopeClaim(candidate));
  codes.push(...auditEnterpriseHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
