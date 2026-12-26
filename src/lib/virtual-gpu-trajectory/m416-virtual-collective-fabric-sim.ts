/**
 * M416 Virtual Collective & Fabric Saturation Simulator
 * (aethel.virtual-gpu-trajectory.m416-virtual-collective-fabric-sim/1).
 * PR 9 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready
 * Asset Moat sequential additive rollout (Pass 2). SIMULATION_ONLY.
 *
 * Couples three merged live-anchored models into virtual collective saturation envelopes across
 * CELL -> CLUSTER -> GLOBAL for the 5 M333 foundry topologies:
 *   - M333 foundry topology catalog: node count, average hops, bisection factor, diameter
 *   - M390 Black Matter virtual material: effective impedance Z, contention damping, virtual channel capacity V
 *   - M391 Black Energy surface model: endogenous Black Energy E from the live M254 interconnect-network
 *     CPU_LIVE surface measurement
 *
 * For collective pattern c in {ALL_REDUCE, ALL_TO_ALL} on topology t at tier s:
 *   volume factor   f_AR  = 2 * (n - 1) / n          f_A2A = n - 1
 *   virtual demand  Q_c   = f_c * (0.5 + 0.5 * B_ic) * (1 + hopPressure)   (B_ic = live interconnect communication state)
 *   virtual supply  W     = mean(V_B, V_L) * (1 + E_ic) / (1 + mean(Z_B, Z_L))
 *   saturation      Sat_c = Q_c / (Q_c + W)           in (0, 1)
 *   load ratio      Lr_c  = Q_c / W                   (unbounded above; separates cells that all sit near Sat = 1)
 *   envelope        SAFE Sat < 0.5, WATCH 0.5 <= Sat < 0.8, SATURATED Sat >= 0.8
 *
 * The tier name GLOBAL is a scale-tier label only. All values are virtual model units; no fabric
 * hardware (and no physical interconnect) is measured or claimed.
 */
import { createHash } from "node:crypto";
import {
  M333_CONTRACT,
  M333_SCALE_TIERS,
  buildFoundryTopologyCatalog,
  type FoundryScaleTier,
  type FoundryTopologyId,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import {
  M390_CONTRACT,
  buildM390BlackMatterVirtualMaterialManifest,
  type M390MaterialTensor,
} from "../nonlinear-foundry/m390-black-matter-virtual-material";
import {
  M391_CONTRACT,
  buildM391BlackEnergySurfaceModelManifest,
} from "../nonlinear-foundry/m391-black-energy-surface-model";

export const M416_CONTRACT = "aethel.virtual-gpu-trajectory.m416-virtual-collective-fabric-sim/1" as const;
export const M416_MILESTONE = "M416" as const;
export const M416_PR_POSITION = "PR 9 of 20" as const;
export const M416_PASS = "PASS_2_VIRTUAL_GPU_METRICS_PLANE" as const;
export const M416_SEQUENCE =
  "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat Sequential Additive Rollout" as const;
export const M416_METRIC_UNIT = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;
export const M416_COLLECTIVES = Object.freeze(["ALL_REDUCE", "ALL_TO_ALL"] as const);
export type M416Collective = (typeof M416_COLLECTIVES)[number];
export type M416Envelope = "SAFE" | "WATCH" | "SATURATED";

export const M416_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m416-virtual-collective-fabric-sim.ts",
  "scripts/check-m416-virtual-collective-fabric-sim.ts",
]);

export const M416_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M416HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly metricUnit: typeof M416_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly physicalInterconnectMeasured: false;
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly noExternalCeilingAssumed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M416_HONESTY: M416HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  metricUnit: M416_METRIC_UNIT,
  physicalGpuMeasured: false,
  physicalInterconnectMeasured: false,
  virtualMaterialModel: true,
  physicalSiliconRequired: false,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  noExternalCeilingAssumed: true,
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

export function envelopeOf(sat: number): M416Envelope {
  if (sat < 0.5) return "SAFE";
  if (sat < 0.8) return "WATCH";
  return "SATURATED";
}

export interface M416CollectiveCell {
  readonly cellId: string;
  readonly topology: FoundryTopologyId;
  readonly scaleTier: FoundryScaleTier;
  readonly collective: M416Collective;
  readonly nodeCount: number;
  readonly volumeFactor: number;
  readonly hopPressure: number;
  readonly liveInterconnectCommunicationState: number;
  readonly blackMatterBandwidthImpedance: number;
  readonly blackMatterLatencyImpedance: number;
  readonly blackMatterBandwidthCapacity: number;
  readonly blackMatterLatencyCapacity: number;
  readonly blackEnergyInterconnect: number;
  readonly virtualDemand: number;
  readonly virtualSupply: number;
  readonly virtualSaturation: number;
  readonly virtualLoadRatio: number;
  readonly envelope: M416Envelope;
  readonly materialSha256: string;
  readonly unit: typeof M416_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cellSha256: string;
}

export function buildCell(
  material: M390MaterialTensor,
  nodeCount: number,
  collective: M416Collective,
  bIc: number,
  eIc: number,
): M416CollectiveCell {
  if (!(nodeCount >= 2)) throw new Error("M416: node count must be >= 2");
  const f = collective === "ALL_REDUCE" ? (2 * (nodeCount - 1)) / nodeCount : nodeCount - 1;
  const q = f * (0.5 + 0.5 * bIc) * (1 + material.hopPressure);
  const zB = material.effectiveImpedance[2];
  const zL = material.effectiveImpedance[3];
  const vB = material.virtualChannelCapacity[2];
  const vL = material.virtualChannelCapacity[3];
  const w = (((vB + vL) / 2) * (1 + eIc)) / (1 + (zB + zL) / 2);
  const sat = q / (q + w);
  const body = {
    cellId: "m416-" + material.topology + "-" + material.scaleTier.toLowerCase() + "-" + collective.toLowerCase(),
    topology: material.topology,
    scaleTier: material.scaleTier,
    collective,
    nodeCount,
    volumeFactor: round12(f),
    hopPressure: material.hopPressure,
    liveInterconnectCommunicationState: round12(bIc),
    blackMatterBandwidthImpedance: zB,
    blackMatterLatencyImpedance: zL,
    blackMatterBandwidthCapacity: vB,
    blackMatterLatencyCapacity: vL,
    blackEnergyInterconnect: round12(eIc),
    virtualDemand: round12(q),
    virtualSupply: round12(w),
    virtualSaturation: round12(sat),
    virtualLoadRatio: round12(q / w),
    envelope: envelopeOf(sat),
    materialSha256: material.materialSha256,
    unit: M416_METRIC_UNIT,
    physicalGpuMeasured: false as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
  };
  return { ...body, cellSha256: canonicalSha256(body) };
}

export interface M416TierEnvelope {
  readonly topology: FoundryTopologyId;
  readonly collective: M416Collective;
  readonly cellSaturation: number;
  readonly clusterSaturation: number;
  readonly globalTierSaturation: number;
  readonly saturationNonDecreasingAcrossTiers: boolean;
  readonly envelopes: readonly M416Envelope[];
}

export function buildTierEnvelopes(cells: readonly M416CollectiveCell[]): M416TierEnvelope[] {
  const out: M416TierEnvelope[] = [];
  const keys = [...new Set(cells.map((c) => c.topology + "|" + c.collective))];
  for (const key of keys) {
    const [topology, collective] = key.split("|") as [FoundryTopologyId, M416Collective];
    const get = (tier: FoundryScaleTier): M416CollectiveCell => {
      const c = cells.find((x) => x.topology === topology && x.collective === collective && x.scaleTier === tier);
      if (!c) throw new Error("M416: missing cell " + key + " " + tier);
      return c;
    };
    const vals = M333_SCALE_TIERS.map((t) => get(t));
    out.push({
      topology,
      collective,
      cellSaturation: vals[0].virtualSaturation,
      clusterSaturation: vals[1].virtualSaturation,
      globalTierSaturation: vals[2].virtualSaturation,
      saturationNonDecreasingAcrossTiers: vals[0].virtualSaturation <= vals[1].virtualSaturation + 1e-12 && vals[1].virtualSaturation <= vals[2].virtualSaturation + 1e-12,
      envelopes: vals.map((v) => v.envelope),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateFabricClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.physicalGpuMeasured !== false || c.measuredOnGpu === true) codes.push("REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM");
  if (c.physicalInterconnectMeasured === true || c.hardwareInterconnectUsed === true) codes.push("REJECTED_PHYSICAL_INTERCONNECT_CLAIM");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NON_SIMULATION_MODE");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.collective !== undefined && !M416_COLLECTIVES.includes(c.collective as M416Collective)) codes.push("REJECTED_UNKNOWN_COLLECTIVE");
  if (c.claimedAchievedSavings === true) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  return { ok: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export interface M416AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM416AdversarialProbes(): M416AdversarialProbeResult[] {
  const good: Record<string, unknown> = { physicalGpuMeasured: false, virtualSiliconMode: "SIMULATION_ONLY", canOverrideCpuGate: false, physicalSiliconRequired: false, collective: "ALL_REDUCE" };
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV416_1", description: "physical GPU measurement claimed", claim: { ...good, physicalGpuMeasured: true } },
    { id: "ADV416_2", description: "measured on GPU claimed", claim: { ...good, measuredOnGpu: true } },
    { id: "ADV416_3", description: "physical interconnect measured", claim: { ...good, physicalInterconnectMeasured: true } },
    { id: "ADV416_4", description: "hardware interconnect used", claim: { ...good, hardwareInterconnectUsed: true } },
    { id: "ADV416_5", description: "mode not SIMULATION_ONLY", claim: { ...good, virtualSiliconMode: "LIVE" } },
    { id: "ADV416_6", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV416_7", description: "physical silicon required", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV416_8", description: "unknown collective", claim: { ...good, collective: "PHYSICAL_FABRIC_BROADCAST" } },
    { id: "ADV416_9", description: "customer savings claimed", claim: { ...good, claimedAchievedSavings: true } },
    { id: "ADV416_10", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateFabricClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  const ctl = validateFabricClaim(good);
  out.push({ probeId: "ADV416_0", description: "valid virtual fabric claim accepted (control)", rejectedFailClosed: !ctl.ok, rejectionCodes: ctl.rejectionCodes });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M416Manifest {
  readonly contract: typeof M416_CONTRACT;
  readonly milestone: typeof M416_MILESTONE;
  readonly prPosition: typeof M416_PR_POSITION;
  readonly pass: typeof M416_PASS;
  readonly sequence: typeof M416_SEQUENCE;
  readonly metricUnit: typeof M416_METRIC_UNIT;
  readonly anchors: Readonly<{
    m333Contract: typeof M333_CONTRACT;
    m390Contract: typeof M390_CONTRACT;
    m390ManifestSha256: string;
    m391Contract: typeof M391_CONTRACT;
    m391ManifestSha256: string;
    interconnectBaselineBlackEnergy: number;
    interconnectStructuredBlackEnergy: number;
    liveInterconnectCommunicationStateBaseline: number;
    liveInterconnectCommunicationStateStructured: number;
    liveImported: true;
  }>;
  readonly schedule: "baseline";
  readonly cellCount: number;
  readonly cells: readonly M416CollectiveCell[];
  readonly tierEnvelopes: readonly M416TierEnvelope[];
  readonly envelopeCounts: Readonly<Record<M416Envelope, number>>;
  readonly allToAllAtLeastAllReduce: boolean;
  readonly nonMonotoneTierEnvelopes: readonly string[];
  readonly loadRatioRanking: readonly { readonly rank: number; readonly cellId: string; readonly virtualLoadRatio: number; readonly virtualSaturation: number }[];
  readonly allCellsBounded: boolean;
  readonly adversarialProbes: readonly M416AdversarialProbeResult[];
  readonly adversarialRejectedCount: number;
  readonly adversarialProbeCount: number;
  readonly adversarialAllRejected: boolean;
  readonly controlAccepted: boolean;
  readonly honesty: M416HonestyBlock;
  readonly honestyFooter: typeof M416_HONESTY_FOOTER;
  readonly m416VirtualCollectiveFabricSimManifestSha256: string;
}

export function buildM416VirtualCollectiveFabricSimManifest(): M416Manifest {
  const catalog = buildFoundryTopologyCatalog();
  const m390 = buildM390BlackMatterVirtualMaterialManifest();
  const m391 = buildM391BlackEnergySurfaceModelManifest();
  const icBase = m391.records.find((r) => r.classId === "interconnect-network" && r.schedule === "baseline");
  const icStruct = m391.records.find((r) => r.classId === "interconnect-network" && r.schedule === "structured");
  if (!icBase || !icStruct) throw new Error("M416: M391 interconnect-network records missing");
  const bIc = icBase.surfaceState[2];
  const eIc = icBase.endogenousBlackEnergy;
  const cells: M416CollectiveCell[] = [];
  for (const material of m390.materials) {
    const entry = catalog.find((e) => e.topology === material.topology && e.scaleTier === material.scaleTier);
    if (!entry) throw new Error("M416: M333 catalog missing " + material.topology + " " + material.scaleTier);
    for (const collective of M416_COLLECTIVES) cells.push(buildCell(material, entry.graph.nodeCount, collective, bIc, eIc));
  }
  const tierEnvelopes = buildTierEnvelopes(cells);
  const envelopeCounts: Record<M416Envelope, number> = { SAFE: 0, WATCH: 0, SATURATED: 0 };
  for (const c of cells) envelopeCounts[c.envelope]++;
  let a2aGe = true;
  for (const c of cells.filter((x) => x.collective === "ALL_REDUCE")) {
    const other = cells.find((x) => x.collective === "ALL_TO_ALL" && x.topology === c.topology && x.scaleTier === c.scaleTier);
    if (!other || other.virtualSaturation < c.virtualSaturation - 1e-12) a2aGe = false;
  }
  const probes = runM416AdversarialProbes();
  const adv = probes.filter((p) => p.probeId !== "ADV416_0");
  const ctl = probes.find((p) => p.probeId === "ADV416_0");
  const body = {
    contract: M416_CONTRACT,
    milestone: M416_MILESTONE,
    prPosition: M416_PR_POSITION,
    pass: M416_PASS,
    sequence: M416_SEQUENCE,
    metricUnit: M416_METRIC_UNIT,
    anchors: {
      m333Contract: M333_CONTRACT,
      m390Contract: M390_CONTRACT,
      m390ManifestSha256: m390.m390BlackMatterVirtualMaterialManifestSha256,
      m391Contract: M391_CONTRACT,
      m391ManifestSha256: m391.m391BlackEnergySurfaceModelManifestSha256,
      interconnectBaselineBlackEnergy: icBase.endogenousBlackEnergy,
      interconnectStructuredBlackEnergy: icStruct.endogenousBlackEnergy,
      liveInterconnectCommunicationStateBaseline: bIc,
      liveInterconnectCommunicationStateStructured: icStruct.surfaceState[2],
      liveImported: true as const,
    },
    schedule: "baseline" as const,
    cellCount: cells.length,
    cells,
    tierEnvelopes,
    envelopeCounts,
    allToAllAtLeastAllReduce: a2aGe,
    loadRatioRanking: [...cells].sort((a, b) => a.virtualLoadRatio - b.virtualLoadRatio || a.cellId.localeCompare(b.cellId)).map((c, i) => ({ rank: i + 1, cellId: c.cellId, virtualLoadRatio: c.virtualLoadRatio, virtualSaturation: c.virtualSaturation })),
    nonMonotoneTierEnvelopes: tierEnvelopes.filter((t) => !t.saturationNonDecreasingAcrossTiers).map((t) => t.topology + ":" + t.collective),
    allCellsBounded: cells.every((c) => c.virtualSaturation > 0 && c.virtualSaturation < 1),
    adversarialProbes: probes,
    adversarialRejectedCount: adv.filter((p) => p.rejectedFailClosed).length,
    adversarialProbeCount: adv.length,
    adversarialAllRejected: adv.every((p) => p.rejectedFailClosed),
    controlAccepted: ctl !== undefined && !ctl.rejectedFailClosed,
    honesty: M416_HONESTY,
    honestyFooter: M416_HONESTY_FOOTER,
  };
  return { ...body, m416VirtualCollectiveFabricSimManifestSha256: canonicalSha256(body) };
}

export function verifyM416Manifest(candidate: unknown): { verified: boolean; rejectionCodes: string[] } {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m416VirtualCollectiveFabricSimManifestSha256") body[k] = c[k];
  if (c.m416VirtualCollectiveFabricSimManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M416_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.physicalGpuMeasured !== false || h.physicalInterconnectMeasured !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.evidenceOnly !== true) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  const cells = Array.isArray(c.cells) ? (c.cells as Array<Record<string, unknown>>) : [];
  if (cells.length !== 30 || cells.some((x) => x.physicalGpuMeasured !== false || x.canOverrideCpuGate !== false || x.virtualSiliconMode !== "SIMULATION_ONLY")) codes.push("REJECTED_CELL_INVARIANT_VIOLATION");
  if (c.adversarialAllRejected !== true || c.controlAccepted !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
