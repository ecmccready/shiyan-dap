/**
 * M414 Virtual Roofline & Arithmetic-Intensity Bottleneck Mapper
 * (aethel.virtual-gpu-trajectory.m414-virtual-roofline-mapper/1).
 * PR 7 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready
 * Asset Moat sequential additive rollout (Pass 2). SIMULATION_ONLY.
 *
 * Maps the 4 canonical M254 classes and their CPU_LIVE deterministic benchmark units onto three
 * virtual bottleneck regimes, using the M373 state X = [C, M, B, L, P]:
 *
 *   virtual compute pressure       Pc = C
 *   virtual memory pressure        Pm = M
 *   virtual interconnect pressure  Pi = B * (0.5 + 0.5 * L)
 *   ridge distance                 D  = C - ridge          (ridge = 0.5, declared model parameter)
 *
 *   regime = VIRTUAL_INTERCONNECT_BOUND  if Pi >= 0.5 and Pi >= Pm
 *            VIRTUAL_MEMORY_BOUND        else if Pm >= Pc
 *            VIRTUAL_COMPUTE_BOUND       otherwise
 *
 * Actionable headroom per class and schedule, in CPU_LIVE deterministic model units:
 *   schedule headroom  Hs = 1 - observedCostRatio            (cost already removed vs baseline)
 *   regime headroom    Hr = 1 - pressure of the binding regime
 *   actionable headroom Ha = (1 - Hs) * Hr                   (remaining cost weighted by regime slack)
 *
 * Classes are ranked by actionable headroom on the structured schedule (largest first): the
 * ranking tells Workspace A where virtual bottleneck slack and remaining deterministic cost
 * coincide. All quantities are model units; nothing is measured on a GPU.
 *
 * Live imports: M373 observation adapter (runs the M254 suite on CPU_LIVE). Deterministic digests.
 */
import { createHash } from "node:crypto";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
  type DynamicsObservation,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import { M254_CONTRACT, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";

export const M414_CONTRACT = "aethel.virtual-gpu-trajectory.m414-virtual-roofline-mapper/1" as const;
export const M414_MILESTONE = "M414" as const;
export const M414_PR_POSITION = "PR 7 of 20" as const;
export const M414_PASS = "PASS_2_VIRTUAL_GPU_METRICS_PLANE" as const;
export const M414_SEQUENCE =
  "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat Sequential Additive Rollout" as const;
export const M414_METRIC_UNIT = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;
export const M414_RIDGE_MODEL_PARAMETER = 0.5 as const;
export const M414_INTERCONNECT_THRESHOLD = 0.5 as const;

export const M414_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m414-virtual-roofline-mapper.ts",
  "scripts/check-m414-virtual-roofline-mapper.ts",
]);

export const M414_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type M414Regime = "VIRTUAL_COMPUTE_BOUND" | "VIRTUAL_MEMORY_BOUND" | "VIRTUAL_INTERCONNECT_BOUND";
export const M414_REGIMES: readonly M414Regime[] = Object.freeze(["VIRTUAL_COMPUTE_BOUND", "VIRTUAL_MEMORY_BOUND", "VIRTUAL_INTERCONNECT_BOUND"] as const);

export interface M414HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly metricUnit: typeof M414_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly rooflineIsVirtualModel: true;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly blackwellComparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly noExternalCeilingAssumed: true;
  readonly fabricatedHardwareNumbers: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M414_HONESTY: M414HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  metricUnit: M414_METRIC_UNIT,
  physicalGpuMeasured: false,
  rooflineIsVirtualModel: true,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  blackwellComparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  noExternalCeilingAssumed: true,
  fabricatedHardwareNumbers: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Regime mapping
// ---------------------------------------------------------------------------

export interface M414Pressures {
  readonly virtualComputePressure: number;
  readonly virtualMemoryPressure: number;
  readonly virtualInterconnectPressure: number;
  readonly ridgeDistance: number;
}

export function computePressures(state: readonly number[]): M414Pressures {
  const [c, m, b, l] = state;
  return {
    virtualComputePressure: round12(c),
    virtualMemoryPressure: round12(m),
    virtualInterconnectPressure: round12(clamp01(b * (0.5 + 0.5 * l))),
    ridgeDistance: round12(c - M414_RIDGE_MODEL_PARAMETER),
  };
}

export function classifyRegime(p: M414Pressures): M414Regime {
  if (p.virtualInterconnectPressure >= M414_INTERCONNECT_THRESHOLD && p.virtualInterconnectPressure >= p.virtualMemoryPressure) return "VIRTUAL_INTERCONNECT_BOUND";
  if (p.virtualMemoryPressure >= p.virtualComputePressure) return "VIRTUAL_MEMORY_BOUND";
  return "VIRTUAL_COMPUTE_BOUND";
}

export function bindingPressure(regime: M414Regime, p: M414Pressures): number {
  if (regime === "VIRTUAL_INTERCONNECT_BOUND") return p.virtualInterconnectPressure;
  if (regime === "VIRTUAL_MEMORY_BOUND") return p.virtualMemoryPressure;
  return p.virtualComputePressure;
}

export interface M414RooflinePoint {
  readonly pointId: string;
  readonly observationId: string;
  readonly classId: BenchmarkClassId;
  readonly schedule: string;
  readonly substrate: "CPU_LIVE";
  readonly sourceObservationSha256: string;
  readonly blackwellBottleneckDomain: string;
  readonly state: readonly [number, number, number, number, number];
  readonly pressures: M414Pressures;
  readonly regime: M414Regime;
  readonly bindingRegimePressure: number;
  readonly deterministicScheduleUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly observedCostRatio: number;
  readonly scheduleHeadroom: number;
  readonly regimeHeadroom: number;
  readonly actionableHeadroom: number;
  readonly exactnessVerified: boolean;
  readonly unit: typeof M414_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly pointSha256: string;
}

export function mapRooflinePoint(obs: DynamicsObservation): M414RooflinePoint {
  const x = obs.state;
  if (x.length !== 5 || !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error("M414: invalid state for " + obs.observationId);
  if (obs.substrate !== "CPU_LIVE") throw new Error("M414: observation is not CPU_LIVE: " + obs.observationId);
  if (!Number.isFinite(obs.observedCostRatio) || obs.observedCostRatio < 0) throw new Error("M414: invalid cost ratio for " + obs.observationId);
  const pressures = computePressures(x);
  const regime = classifyRegime(pressures);
  const binding = bindingPressure(regime, pressures);
  const scheduleHeadroom = clamp01(1 - obs.observedCostRatio);
  const regimeHeadroom = clamp01(1 - binding);
  const body = {
    pointId: "m414-" + obs.observationId,
    observationId: obs.observationId,
    classId: obs.classId,
    schedule: obs.schedule as string,
    substrate: "CPU_LIVE" as const,
    sourceObservationSha256: obs.observationSha256,
    blackwellBottleneckDomain: obs.blackwellBottleneckDomain,
    state: [x[0], x[1], x[2], x[3], x[4]] as const,
    pressures,
    regime,
    bindingRegimePressure: round12(binding),
    deterministicScheduleUnits: obs.deterministicScheduleUnits,
    deterministicBaselineUnits: obs.deterministicBaselineUnits,
    observedCostRatio: obs.observedCostRatio,
    scheduleHeadroom: round12(scheduleHeadroom),
    regimeHeadroom: round12(regimeHeadroom),
    actionableHeadroom: round12((1 - scheduleHeadroom) * regimeHeadroom),
    exactnessVerified: obs.exactnessVerified,
    unit: M414_METRIC_UNIT,
    physicalGpuMeasured: false as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
  };
  return { ...body, pointSha256: canonicalSha256(body) };
}

export interface M414HeadroomRanking {
  readonly rank: number;
  readonly classId: BenchmarkClassId;
  readonly regime: M414Regime;
  readonly structuredObservedCostRatio: number;
  readonly structuredActionableHeadroom: number;
  readonly baselineActionableHeadroom: number;
  readonly suggestedVirtualAction: string;
}

const ACTIONS: Readonly<Record<M414Regime, string>> = Object.freeze({
  VIRTUAL_COMPUTE_BOUND: "evaluate compute-side schedule restructuring (tiling / reuse) in SIMULATION_ONLY before CPU_LIVE validation",
  VIRTUAL_MEMORY_BOUND: "evaluate memory-side working-set and locality restructuring in SIMULATION_ONLY before CPU_LIVE validation",
  VIRTUAL_INTERCONNECT_BOUND: "evaluate collective ordering and communication-volume reduction in SIMULATION_ONLY before CPU_LIVE validation",
});

export function rankHeadroom(points: readonly M414RooflinePoint[]): M414HeadroomRanking[] {
  const rows = [...new Set(points.map((p) => p.classId))].map((classId) => {
    const b = points.find((p) => p.classId === classId && p.schedule === "baseline");
    const s = points.find((p) => p.classId === classId && p.schedule === "structured");
    if (!b || !s) throw new Error("M414: missing schedule point for " + classId);
    return { classId, regime: s.regime, structuredObservedCostRatio: s.observedCostRatio, structuredActionableHeadroom: s.actionableHeadroom, baselineActionableHeadroom: b.actionableHeadroom, suggestedVirtualAction: ACTIONS[s.regime] };
  });
  rows.sort((a, b) => b.structuredActionableHeadroom - a.structuredActionableHeadroom || a.classId.localeCompare(b.classId));
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateRooflineClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.physicalGpuMeasured !== false || c.measuredOnGpu === true) codes.push("REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NON_SIMULATION_MODE");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_ANCHOR");
  if (c.regime !== undefined && !M414_REGIMES.includes(c.regime as M414Regime)) codes.push("REJECTED_UNKNOWN_REGIME");
  if (c.hardwareRooflineClaimed === true) codes.push("REJECTED_HARDWARE_ROOFLINE_CLAIM");
  if (c.claimedAchievedSavings === true) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  return { ok: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export interface M414AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM414AdversarialProbes(): M414AdversarialProbeResult[] {
  const good: Record<string, unknown> = { physicalGpuMeasured: false, virtualSiliconMode: "SIMULATION_ONLY", canOverrideCpuGate: false, substrate: "CPU_LIVE", regime: "VIRTUAL_MEMORY_BOUND" };
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV414_1", description: "physical GPU measurement claimed", claim: { ...good, physicalGpuMeasured: true } },
    { id: "ADV414_2", description: "measured on GPU claimed", claim: { ...good, measuredOnGpu: true } },
    { id: "ADV414_3", description: "hardware roofline claimed", claim: { ...good, hardwareRooflineClaimed: true } },
    { id: "ADV414_4", description: "mode not SIMULATION_ONLY", claim: { ...good, virtualSiliconMode: "LIVE" } },
    { id: "ADV414_5", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV414_6", description: "substrate GPU", claim: { ...good, substrate: "GPU" } },
    { id: "ADV414_7", description: "unknown regime", claim: { ...good, regime: "PHYSICAL_HBM_BOUND" } },
    { id: "ADV414_8", description: "customer savings claimed", claim: { ...good, claimedAchievedSavings: true } },
    { id: "ADV414_9", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateRooflineClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  const ctl = validateRooflineClaim(good);
  out.push({ probeId: "ADV414_0", description: "valid virtual roofline claim accepted (control)", rejectedFailClosed: !ctl.ok, rejectionCodes: ctl.rejectionCodes });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M414Manifest {
  readonly contract: typeof M414_CONTRACT;
  readonly milestone: typeof M414_MILESTONE;
  readonly prPosition: typeof M414_PR_POSITION;
  readonly pass: typeof M414_PASS;
  readonly sequence: typeof M414_SEQUENCE;
  readonly metricUnit: typeof M414_METRIC_UNIT;
  readonly ridgeModelParameter: typeof M414_RIDGE_MODEL_PARAMETER;
  readonly interconnectThreshold: typeof M414_INTERCONNECT_THRESHOLD;
  readonly regimeRule: string;
  readonly anchors: Readonly<{
    m254Contract: typeof M254_CONTRACT;
    m373Contract: typeof M373_CONTRACT;
    m373ObservationManifestSha256: string;
    m373Verified: boolean;
    anchorSubstrate: "CPU_LIVE";
    liveImported: true;
  }>;
  readonly pointCount: number;
  readonly points: readonly M414RooflinePoint[];
  readonly regimeByClass: Readonly<Record<string, M414Regime>>;
  readonly regimeCounts: Readonly<Record<M414Regime, number>>;
  readonly headroomRanking: readonly M414HeadroomRanking[];
  readonly allPointsBounded: boolean;
  readonly allPointsExactnessVerified: boolean;
  readonly adversarialProbes: readonly M414AdversarialProbeResult[];
  readonly adversarialRejectedCount: number;
  readonly adversarialProbeCount: number;
  readonly adversarialAllRejected: boolean;
  readonly controlAccepted: boolean;
  readonly honesty: M414HonestyBlock;
  readonly honestyFooter: typeof M414_HONESTY_FOOTER;
  readonly m414VirtualRooflineMapperManifestSha256: string;
}

export function buildM414VirtualRooflineMapperManifest(): M414Manifest {
  const obs = runM373ObservationAdapter();
  const points = obs.observations.map(mapRooflinePoint);
  const regimeByClass: Record<string, M414Regime> = {};
  for (const p of points) regimeByClass[p.classId] = p.regime;
  const regimeCounts: Record<M414Regime, number> = { VIRTUAL_COMPUTE_BOUND: 0, VIRTUAL_MEMORY_BOUND: 0, VIRTUAL_INTERCONNECT_BOUND: 0 };
  for (const k of Object.keys(regimeByClass)) regimeCounts[regimeByClass[k]]++;
  const probes = runM414AdversarialProbes();
  const adv = probes.filter((p) => p.probeId !== "ADV414_0");
  const ctl = probes.find((p) => p.probeId === "ADV414_0");
  const body = {
    contract: M414_CONTRACT,
    milestone: M414_MILESTONE,
    prPosition: M414_PR_POSITION,
    pass: M414_PASS,
    sequence: M414_SEQUENCE,
    metricUnit: M414_METRIC_UNIT,
    ridgeModelParameter: M414_RIDGE_MODEL_PARAMETER,
    interconnectThreshold: M414_INTERCONNECT_THRESHOLD,
    regimeRule: "VIRTUAL_INTERCONNECT_BOUND if Pi >= 0.5 and Pi >= Pm; else VIRTUAL_MEMORY_BOUND if Pm >= Pc; else VIRTUAL_COMPUTE_BOUND",
    anchors: {
      m254Contract: M254_CONTRACT,
      m373Contract: M373_CONTRACT,
      m373ObservationManifestSha256: obs.m373ObservationManifestSha256,
      m373Verified: verifyM373ObservationManifest(obs).ok,
      anchorSubstrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    pointCount: points.length,
    points,
    regimeByClass,
    regimeCounts,
    headroomRanking: rankHeadroom(points),
    allPointsBounded: points.every((p) => [p.scheduleHeadroom, p.regimeHeadroom, p.actionableHeadroom, p.bindingRegimePressure].every((v) => v >= 0 && v <= 1)),
    allPointsExactnessVerified: points.every((p) => p.exactnessVerified),
    adversarialProbes: probes,
    adversarialRejectedCount: adv.filter((p) => p.rejectedFailClosed).length,
    adversarialProbeCount: adv.length,
    adversarialAllRejected: adv.every((p) => p.rejectedFailClosed),
    controlAccepted: ctl !== undefined && !ctl.rejectedFailClosed,
    honesty: M414_HONESTY,
    honestyFooter: M414_HONESTY_FOOTER,
  };
  return { ...body, m414VirtualRooflineMapperManifestSha256: canonicalSha256(body) };
}

export function verifyM414Manifest(candidate: unknown): { verified: boolean; rejectionCodes: string[] } {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m414VirtualRooflineMapperManifestSha256") body[k] = c[k];
  if (c.m414VirtualRooflineMapperManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M414_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.physicalGpuMeasured !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.evidenceOnly !== true) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  const pts = Array.isArray(c.points) ? (c.points as Array<Record<string, unknown>>) : [];
  if (pts.length !== 8 || pts.some((p) => p.physicalGpuMeasured !== false || p.canOverrideCpuGate !== false || p.substrate !== "CPU_LIVE" || !M414_REGIMES.includes(p.regime as M414Regime))) codes.push("REJECTED_POINT_INVARIANT_VIOLATION");
  if (c.adversarialAllRejected !== true || c.controlAccepted !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
