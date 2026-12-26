/**
 * M415 Virtual KV-Cache & Attention Decode Pressure Simulator
 * (aethel.virtual-gpu-trajectory.m415-virtual-kv-cache-pressure-sim/1).
 * PR 8 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready
 * Asset Moat sequential additive rollout (Pass 2). SIMULATION_ONLY.
 *
 * Models a nonlinear virtual KV-cache residency cliff across batch size and context length,
 * anchored to the live M254 llm-inference-runtime CPU_LIVE baseline:
 *
 *   anchor context   T0 = sequenceBatchDepth (live M254 llm shape, 96 decode steps)
 *   anchor footprint F0 = memoryFootprintBytes (live M254 llm fingerprint)
 *   virtual KV load  u(b, T) = b * T / T0                       (relative to the live anchor)
 *   cliff knee       k = 1 / max(cacheHierarchyPressure, eps)   (live anchor cache pressure sets the knee)
 *   residency        R(b, T) = 1 / (1 + (u / k) ^ q)            (q = 4, declared nonlinear steepness)
 *   decode pressure  Pdec(b, T) = 1 - R(b, T)
 *   virtual KV bytes Kv(b, T) = F0 * u(b, T)                    (model bytes, proportional to the live anchor)
 *
 * Safe decode envelope: grid cells with R >= 0.9 (SAFE), 0.5 <= R < 0.9 (WATCH), R < 0.5 (CLIFF).
 * The cliff onset for each batch is the smallest context length whose residency drops below 0.5.
 *
 * No latency, tokens-per-second or GPU memory numbers are produced or claimed. All quantities are
 * VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS derived from CPU_LIVE anchors.
 */
import { createHash } from "node:crypto";
import {
  runBlackwellReferenceSuite,
  M254_CONTRACT,
  type BenchmarkClassResult,
} from "../production-execution/blackwell-reference-suite";

export const M415_CONTRACT = "aethel.virtual-gpu-trajectory.m415-virtual-kv-cache-pressure-sim/1" as const;
export const M415_MILESTONE = "M415" as const;
export const M415_PR_POSITION = "PR 8 of 20" as const;
export const M415_PASS = "PASS_2_VIRTUAL_GPU_METRICS_PLANE" as const;
export const M415_SEQUENCE =
  "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat Sequential Additive Rollout" as const;
export const M415_METRIC_UNIT = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;
export const M415_CLIFF_STEEPNESS = 4 as const;
export const M415_SAFE_RESIDENCY = 0.9 as const;
export const M415_CLIFF_RESIDENCY = 0.5 as const;
export const M415_BATCH_SIZES: readonly number[] = Object.freeze([1, 2, 4, 8, 16, 32]);
export const M415_CONTEXT_LENGTHS: readonly number[] = Object.freeze([32, 64, 96, 128, 256, 512, 1024, 2048, 4096]);

export const M415_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m415-virtual-kv-cache-pressure-sim.ts",
  "scripts/check-m415-virtual-kv-cache-pressure-sim.ts",
]);

export const M415_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M415HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly metricUnit: typeof M415_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly fabricatedGpuLatencyOrThroughput: false;
  readonly kvCacheModelIsVirtual: true;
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

export const M415_HONESTY: M415HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  metricUnit: M415_METRIC_UNIT,
  physicalGpuMeasured: false,
  fabricatedGpuLatencyOrThroughput: false,
  kvCacheModelIsVirtual: true,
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

// ---------------------------------------------------------------------------
// Anchor and model
// ---------------------------------------------------------------------------

export interface M415LiveAnchor {
  readonly classId: "llm-inference-runtime";
  readonly substrate: "CPU_LIVE";
  readonly m254Contract: typeof M254_CONTRACT;
  readonly benchmarkDigestSha256: string;
  readonly fingerprintSha256: string;
  readonly anchorContextLength: number;
  readonly anchorBatchSize: 1;
  readonly anchorFootprintBytes: number;
  readonly anchorCacheHierarchyPressure: number;
  readonly anchorWorkingSetLocalityRatio: number;
  readonly dModel: number;
  readonly dHead: number;
  readonly baselineDeterministicUnits: number;
  readonly structuredDeterministicUnits: number;
  readonly structuredObservedCostRatio: number;
  readonly exactnessVerified: boolean;
  readonly cliffKneeLoad: number;
}

export function deriveAnchor(llm: BenchmarkClassResult): M415LiveAnchor {
  if (llm.classId !== "llm-inference-runtime" || llm.substrate !== "CPU_LIVE") throw new Error("M415: anchor must be the CPU_LIVE llm-inference-runtime class");
  const f = llm.fingerprint11D.values;
  const t0 = f.sequenceBatchDepth;
  if (!(t0 > 0)) throw new Error("M415: anchor context length must be positive");
  const units = llm.deterministicBenchmarkUnits;
  return {
    classId: "llm-inference-runtime",
    substrate: "CPU_LIVE",
    m254Contract: M254_CONTRACT,
    benchmarkDigestSha256: llm.benchmarkDigestSha256,
    fingerprintSha256: llm.fingerprint11D.fingerprintSha256,
    anchorContextLength: t0,
    anchorBatchSize: 1,
    anchorFootprintBytes: f.memoryFootprintBytes,
    anchorCacheHierarchyPressure: f.cacheHierarchyPressure,
    anchorWorkingSetLocalityRatio: f.workingSetLocalityRatio,
    dModel: llm.problemShape.dModel ?? 0,
    dHead: llm.problemShape.dHead ?? 0,
    baselineDeterministicUnits: units.baselineUnits,
    structuredDeterministicUnits: units.structuredUnits,
    structuredObservedCostRatio: round12(units.structuredUnits / units.baselineUnits),
    exactnessVerified: llm.exactness.exactnessVerified,
    cliffKneeLoad: round12(1 / Math.max(f.cacheHierarchyPressure, 1e-9)),
  };
}

export type M415EnvelopeZone = "SAFE" | "WATCH" | "CLIFF";

export function residency(load: number, knee: number): number {
  return 1 / (1 + Math.pow(load / knee, M415_CLIFF_STEEPNESS));
}

export function zoneOf(r: number): M415EnvelopeZone {
  if (r >= M415_SAFE_RESIDENCY) return "SAFE";
  if (r >= M415_CLIFF_RESIDENCY) return "WATCH";
  return "CLIFF";
}

export interface M415GridCell {
  readonly batchSize: number;
  readonly contextLength: number;
  readonly virtualKvLoad: number;
  readonly virtualKvModelBytes: number;
  readonly virtualKvResidencyRatio: number;
  readonly virtualDecodePressure: number;
  readonly zone: M415EnvelopeZone;
  readonly isLiveAnchor: boolean;
}

export function buildGrid(anchor: M415LiveAnchor): M415GridCell[] {
  const cells: M415GridCell[] = [];
  for (const b of M415_BATCH_SIZES) {
    for (const t of M415_CONTEXT_LENGTHS) {
      const u = (b * t) / anchor.anchorContextLength;
      const r = residency(u, anchor.cliffKneeLoad);
      cells.push({
        batchSize: b,
        contextLength: t,
        virtualKvLoad: round12(u),
        virtualKvModelBytes: round12(anchor.anchorFootprintBytes * u),
        virtualKvResidencyRatio: round12(r),
        virtualDecodePressure: round12(1 - r),
        zone: zoneOf(r),
        isLiveAnchor: b === 1 && t === anchor.anchorContextLength,
      });
    }
  }
  return cells;
}

export interface M415BatchEnvelope {
  readonly batchSize: number;
  readonly maxSafeContextLength: number | null;
  readonly maxWatchContextLength: number | null;
  readonly cliffOnsetContextLength: number | null;
  readonly analyticCliffOnsetContext: number;
  readonly analyticSafeContext: number;
}

export function buildEnvelopes(anchor: M415LiveAnchor, cells: readonly M415GridCell[]): M415BatchEnvelope[] {
  // R = 0.5 at u = k; R = 0.9 at u = k * (1/9)^(1/q).
  const safeLoad = anchor.cliffKneeLoad * Math.pow(1 / 9, 1 / M415_CLIFF_STEEPNESS);
  return M415_BATCH_SIZES.map((b) => {
    const row = cells.filter((c) => c.batchSize === b).sort((x, y) => x.contextLength - y.contextLength);
    const safe = row.filter((c) => c.zone === "SAFE");
    const watch = row.filter((c) => c.zone !== "CLIFF");
    const cliff = row.find((c) => c.zone === "CLIFF");
    return {
      batchSize: b,
      maxSafeContextLength: safe.length ? safe[safe.length - 1].contextLength : null,
      maxWatchContextLength: watch.length ? watch[watch.length - 1].contextLength : null,
      cliffOnsetContextLength: cliff ? cliff.contextLength : null,
      analyticCliffOnsetContext: round12((anchor.cliffKneeLoad * anchor.anchorContextLength) / b),
      analyticSafeContext: round12((safeLoad * anchor.anchorContextLength) / b),
    };
  });
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateKvClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.physicalGpuMeasured !== false || c.measuredOnGpu === true) codes.push("REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NON_SIMULATION_MODE");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_ANCHOR");
  if (c.gpuLatencyMs !== undefined || c.tokensPerSecond !== undefined || c.gpuMemoryGb !== undefined) codes.push("REJECTED_FABRICATED_GPU_LATENCY_OR_THROUGHPUT");
  if (c.claimedAchievedSavings === true) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  return { ok: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export interface M415AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM415AdversarialProbes(): M415AdversarialProbeResult[] {
  const good: Record<string, unknown> = { physicalGpuMeasured: false, virtualSiliconMode: "SIMULATION_ONLY", canOverrideCpuGate: false, substrate: "CPU_LIVE" };
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV415_1", description: "physical GPU measurement claimed", claim: { ...good, physicalGpuMeasured: true } },
    { id: "ADV415_2", description: "measured on GPU claimed", claim: { ...good, measuredOnGpu: true } },
    { id: "ADV415_3", description: "GPU decode latency supplied", claim: { ...good, gpuLatencyMs: 12.5 } },
    { id: "ADV415_4", description: "GPU tokens per second supplied", claim: { ...good, tokensPerSecond: 9000 } },
    { id: "ADV415_5", description: "GPU memory capacity supplied", claim: { ...good, gpuMemoryGb: 192 } },
    { id: "ADV415_6", description: "mode not SIMULATION_ONLY", claim: { ...good, virtualSiliconMode: "LIVE" } },
    { id: "ADV415_7", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV415_8", description: "substrate GPU", claim: { ...good, substrate: "GPU" } },
    { id: "ADV415_9", description: "customer savings claimed", claim: { ...good, claimedAchievedSavings: true } },
    { id: "ADV415_10", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateKvClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  const ctl = validateKvClaim(good);
  out.push({ probeId: "ADV415_0", description: "valid virtual KV claim accepted (control)", rejectedFailClosed: !ctl.ok, rejectionCodes: ctl.rejectionCodes });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M415Manifest {
  readonly contract: typeof M415_CONTRACT;
  readonly milestone: typeof M415_MILESTONE;
  readonly prPosition: typeof M415_PR_POSITION;
  readonly pass: typeof M415_PASS;
  readonly sequence: typeof M415_SEQUENCE;
  readonly metricUnit: typeof M415_METRIC_UNIT;
  readonly model: Readonly<{
    load: "u(b, T) = b * T / T0";
    knee: "k = 1 / cacheHierarchyPressure (live anchor)";
    residency: "R = 1 / (1 + (u / k) ^ q)";
    steepness: typeof M415_CLIFF_STEEPNESS;
    safeThreshold: typeof M415_SAFE_RESIDENCY;
    cliffThreshold: typeof M415_CLIFF_RESIDENCY;
  }>;
  readonly suiteManifestSha256: string;
  readonly anchor: M415LiveAnchor;
  readonly anchorCell: M415GridCell;
  readonly batchSizes: readonly number[];
  readonly contextLengths: readonly number[];
  readonly cellCount: number;
  readonly grid: readonly M415GridCell[];
  readonly zoneCounts: Readonly<Record<M415EnvelopeZone, number>>;
  readonly envelopes: readonly M415BatchEnvelope[];
  readonly residencyMonotoneNonIncreasingInLoad: boolean;
  readonly cliffObservedInGrid: boolean;
  readonly allCellsBounded: boolean;
  readonly adversarialProbes: readonly M415AdversarialProbeResult[];
  readonly adversarialRejectedCount: number;
  readonly adversarialProbeCount: number;
  readonly adversarialAllRejected: boolean;
  readonly controlAccepted: boolean;
  readonly honesty: M415HonestyBlock;
  readonly honestyFooter: typeof M415_HONESTY_FOOTER;
  readonly excludedWallClockTelemetry: Readonly<{ includedInDigest: false; baselineMs: number; structuredMs: number }>;
  readonly m415VirtualKvCachePressureSimManifestSha256: string;
}

export function buildM415VirtualKvCachePressureSimManifest(): M415Manifest {
  const suite = runBlackwellReferenceSuite();
  const llm = suite.classes.find((c) => c.classId === "llm-inference-runtime");
  if (!llm) throw new Error("M415: M254 suite missing llm-inference-runtime");
  const anchor = deriveAnchor(llm);
  const grid = buildGrid(anchor);
  const anchorCell = grid.find((c) => c.isLiveAnchor);
  if (!anchorCell) throw new Error("M415: live anchor cell missing from grid");
  const zoneCounts: Record<M415EnvelopeZone, number> = { SAFE: 0, WATCH: 0, CLIFF: 0 };
  for (const c of grid) zoneCounts[c.zone]++;
  const byLoad = [...grid].sort((a, b) => a.virtualKvLoad - b.virtualKvLoad);
  let mono = true;
  for (let i = 1; i < byLoad.length; i++) if (byLoad[i].virtualKvResidencyRatio > byLoad[i - 1].virtualKvResidencyRatio + 1e-12) mono = false;
  const probes = runM415AdversarialProbes();
  const adv = probes.filter((p) => p.probeId !== "ADV415_0");
  const ctl = probes.find((p) => p.probeId === "ADV415_0");
  const body = {
    contract: M415_CONTRACT,
    milestone: M415_MILESTONE,
    prPosition: M415_PR_POSITION,
    pass: M415_PASS,
    sequence: M415_SEQUENCE,
    metricUnit: M415_METRIC_UNIT,
    model: {
      load: "u(b, T) = b * T / T0" as const,
      knee: "k = 1 / cacheHierarchyPressure (live anchor)" as const,
      residency: "R = 1 / (1 + (u / k) ^ q)" as const,
      steepness: M415_CLIFF_STEEPNESS,
      safeThreshold: M415_SAFE_RESIDENCY,
      cliffThreshold: M415_CLIFF_RESIDENCY,
    },
    suiteManifestSha256: suite.suiteManifestSha256,
    anchor,
    anchorCell,
    batchSizes: M415_BATCH_SIZES,
    contextLengths: M415_CONTEXT_LENGTHS,
    cellCount: grid.length,
    grid,
    zoneCounts,
    envelopes: buildEnvelopes(anchor, grid),
    residencyMonotoneNonIncreasingInLoad: mono,
    cliffObservedInGrid: zoneCounts.CLIFF > 0,
    allCellsBounded: grid.every((c) => c.virtualKvResidencyRatio >= 0 && c.virtualKvResidencyRatio <= 1 && c.virtualDecodePressure >= 0 && c.virtualDecodePressure <= 1),
    adversarialProbes: probes,
    adversarialRejectedCount: adv.filter((p) => p.rejectedFailClosed).length,
    adversarialProbeCount: adv.length,
    adversarialAllRejected: adv.every((p) => p.rejectedFailClosed),
    controlAccepted: ctl !== undefined && !ctl.rejectedFailClosed,
    honesty: M415_HONESTY,
    honestyFooter: M415_HONESTY_FOOTER,
  };
  return {
    ...body,
    excludedWallClockTelemetry: { includedInDigest: false, baselineMs: llm.liveCpuTimingMs.baselineMs, structuredMs: llm.liveCpuTimingMs.structuredMs },
    m415VirtualKvCachePressureSimManifestSha256: canonicalSha256(body),
  };
}

export function verifyM415Manifest(candidate: unknown): { verified: boolean; rejectionCodes: string[] } {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m415VirtualKvCachePressureSimManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = c[k];
  if (c.m415VirtualKvCachePressureSimManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M415_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.physicalGpuMeasured !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.fabricatedGpuLatencyOrThroughput !== false || h.evidenceOnly !== true) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  const a = c.anchor as Record<string, unknown> | undefined;
  if (!a || a.substrate !== "CPU_LIVE" || a.classId !== "llm-inference-runtime") codes.push("REJECTED_ANCHOR_INVARIANT_VIOLATION");
  const grid = Array.isArray(c.grid) ? c.grid : [];
  if (grid.length !== M415_BATCH_SIZES.length * M415_CONTEXT_LENGTHS.length) codes.push("REJECTED_GRID_SHAPE");
  if (c.adversarialAllRejected !== true || c.controlAccepted !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
