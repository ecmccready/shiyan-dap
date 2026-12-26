/**
 * M413 Canonical Virtual GPU Metric Plane
 * (aethel.virtual-gpu-trajectory.m413-virtual-gpu-metric-plane/1).
 * PR 6 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready
 * Asset Moat sequential additive rollout (Pass 2).
 *
 * Defines the canonical metric plane VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS: five virtual
 * GPU-style bottleneck proxies, each derived strictly from live M254 CPU_LIVE invariants (the
 * 4-class Blackwell-reference suite mapped by the M373 observation adapter into X = [C, M, B, L, P],
 * plus the M254 11-D workload fingerprint):
 *
 *   virtual warp/occupancy efficiency proxy   O  = C * (1 - M) * (1 - 0.5 * B)
 *   virtual memory-bandwidth utilization     U  = M * (1 - 0.5 * C) + 0.5 * B * (1 - M)
 *   virtual SRAM/KV-cache residency ratio     R  = locality * (1 - cacheHierarchyPressure)
 *   virtual collective fabric saturation     S  = B * (0.5 + 0.5 * L)
 *   virtual Roofline ridge distance           D  = C - ridge            (ridge = 0.5, declared model parameter)
 *
 * Every value is a dimensionless model unit in [0, 1] (D in [-0.5, 0.5]). None of them is a GPU
 * measurement: physicalGpuMeasured: false, virtualSiliconMode: "SIMULATION_ONLY",
 * canOverrideCpuGate: false, noExternalCeilingAssumed: true. The ridge is a declared model
 * parameter, not a hardware ridge point. Blackwell is a structural workload-class reference only.
 *
 * Live imports: M373 observation adapter (runs the M254 suite on CPU_LIVE) and the M254 suite.
 * Deterministic digests: wall-clock CPU timings never enter any hash.
 */
import { createHash } from "node:crypto";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
  type DynamicsObservation,
  type M373ObservationManifest,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import {
  M254_CONTRACT,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
  type WorkloadFingerprint11D,
} from "../production-execution/blackwell-reference-suite";

export const M413_CONTRACT = "aethel.virtual-gpu-trajectory.m413-virtual-gpu-metric-plane/1" as const;
export const M413_MILESTONE = "M413" as const;
export const M413_PR_POSITION = "PR 6 of 20" as const;
export const M413_PASS = "PASS_2_VIRTUAL_GPU_METRICS_PLANE" as const;
export const M413_SEQUENCE =
  "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat Sequential Additive Rollout" as const;
export const M413_METRIC_UNIT = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;
export const M413_RIDGE_MODEL_PARAMETER = 0.5 as const;

export const M413_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m413-virtual-gpu-metric-plane.ts",
  "scripts/check-m413-virtual-gpu-metric-plane.ts",
]);

export const M413_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M413_METRIC_IDS = Object.freeze([
  "virtualWarpOccupancyEfficiencyProxy",
  "virtualMemoryBandwidthUtilizationProxy",
  "virtualSramKvCacheResidencyRatio",
  "virtualCollectiveFabricSaturationProxy",
  "virtualRooflineRidgeDistance",
] as const);
export type M413MetricId = (typeof M413_METRIC_IDS)[number];

export interface M413MetricDefinition {
  readonly metricId: M413MetricId;
  readonly formula: string;
  readonly range: string;
  readonly unit: typeof M413_METRIC_UNIT;
  readonly interpretation: string;
  readonly physicalGpuMeasured: false;
}

export const M413_METRIC_DEFINITIONS: readonly M413MetricDefinition[] = Object.freeze([
  { metricId: "virtualWarpOccupancyEfficiencyProxy", formula: "O = C * (1 - M) * (1 - 0.5 * B)", range: "[0, 1]", unit: M413_METRIC_UNIT, interpretation: "share of virtual issue capacity doing useful compute after memory and bandwidth pressure; a proxy, not a measured occupancy", physicalGpuMeasured: false },
  { metricId: "virtualMemoryBandwidthUtilizationProxy", formula: "U = M * (1 - 0.5 * C) + 0.5 * B * (1 - M)", range: "[0, 1]", unit: M413_METRIC_UNIT, interpretation: "virtual memory-path pressure from cache-hierarchy pressure and communication volume; a proxy, not measured bandwidth", physicalGpuMeasured: false },
  { metricId: "virtualSramKvCacheResidencyRatio", formula: "R = workingSetLocalityRatio * (1 - cacheHierarchyPressure)", range: "[0, 1]", unit: M413_METRIC_UNIT, interpretation: "fraction of the virtual working set (including KV state for inference) that stays resident in virtual on-chip storage", physicalGpuMeasured: false },
  { metricId: "virtualCollectiveFabricSaturationProxy", formula: "S = B * (0.5 + 0.5 * L)", range: "[0, 1]", unit: M413_METRIC_UNIT, interpretation: "virtual collective fabric load from communication volume amplified by collective fan-out; a proxy, not a measured fabric", physicalGpuMeasured: false },
  { metricId: "virtualRooflineRidgeDistance", formula: "D = C - ridge, ridge = 0.5 (declared model parameter)", range: "[-0.5, 0.5]", unit: M413_METRIC_UNIT, interpretation: "signed distance of the normalized arithmetic-intensity proxy C from the declared virtual ridge; positive is virtual compute side, negative is virtual memory side", physicalGpuMeasured: false },
] as const);

export interface M413HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly metricUnit: typeof M413_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly physicalGpuExecution: false;
  readonly virtualGpuMetricsAreProxies: true;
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

export const M413_HONESTY: M413HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  metricUnit: M413_METRIC_UNIT,
  physicalGpuMeasured: false,
  physicalGpuExecution: false,
  virtualGpuMetricsAreProxies: true,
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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
// Metric plane rows
// ---------------------------------------------------------------------------

export type M413RidgeSide = "VIRTUAL_COMPUTE_SIDE" | "VIRTUAL_MEMORY_SIDE" | "VIRTUAL_ON_RIDGE";

export interface M413MetricRow {
  readonly rowId: string;
  readonly observationId: string;
  readonly classId: BenchmarkClassId;
  readonly schedule: string;
  readonly substrate: "CPU_LIVE";
  readonly sourceObservationSha256: string;
  readonly sourceFingerprintSha256: string;
  readonly state: readonly [number, number, number, number, number];
  readonly workingSetLocalityRatio: number;
  readonly cacheHierarchyPressure: number;
  readonly deterministicScheduleUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly observedCostRatio: number;
  readonly exactnessVerified: boolean;
  readonly virtualWarpOccupancyEfficiencyProxy: number;
  readonly virtualMemoryBandwidthUtilizationProxy: number;
  readonly virtualSramKvCacheResidencyRatio: number;
  readonly virtualCollectiveFabricSaturationProxy: number;
  readonly virtualRooflineRidgeDistance: number;
  readonly virtualRidgeSide: M413RidgeSide;
  readonly unit: typeof M413_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly noExternalCeilingAssumed: true;
  readonly rowSha256: string;
}

export function computeVirtualGpuMetrics(
  state: readonly number[],
  fp: Pick<WorkloadFingerprint11D, "workingSetLocalityRatio" | "cacheHierarchyPressure">,
): {
  virtualWarpOccupancyEfficiencyProxy: number;
  virtualMemoryBandwidthUtilizationProxy: number;
  virtualSramKvCacheResidencyRatio: number;
  virtualCollectiveFabricSaturationProxy: number;
  virtualRooflineRidgeDistance: number;
} {
  const [c, m, b, l] = state;
  return {
    virtualWarpOccupancyEfficiencyProxy: round12(clamp01(c * (1 - m) * (1 - 0.5 * b))),
    virtualMemoryBandwidthUtilizationProxy: round12(clamp01(m * (1 - 0.5 * c) + 0.5 * b * (1 - m))),
    virtualSramKvCacheResidencyRatio: round12(clamp01(fp.workingSetLocalityRatio * (1 - fp.cacheHierarchyPressure))),
    virtualCollectiveFabricSaturationProxy: round12(clamp01(b * (0.5 + 0.5 * l))),
    virtualRooflineRidgeDistance: round12(c - M413_RIDGE_MODEL_PARAMETER),
  };
}

export function ridgeSide(d: number): M413RidgeSide {
  if (d > 1e-9) return "VIRTUAL_COMPUTE_SIDE";
  if (d < -1e-9) return "VIRTUAL_MEMORY_SIDE";
  return "VIRTUAL_ON_RIDGE";
}

export function buildMetricRow(obs: DynamicsObservation, fp: WorkloadFingerprint11D, fingerprintSha256: string): M413MetricRow {
  const x = obs.state;
  if (x.length !== 5 || !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
    throw new Error("M413: state must be a finite vector in [0, 1]^5 for " + obs.observationId);
  }
  if (obs.substrate !== "CPU_LIVE") throw new Error("M413: observation is not CPU_LIVE: " + obs.observationId);
  const metrics = computeVirtualGpuMetrics(x, fp);
  const body = {
    rowId: "m413-" + obs.observationId,
    observationId: obs.observationId,
    classId: obs.classId,
    schedule: obs.schedule as string,
    substrate: "CPU_LIVE" as const,
    sourceObservationSha256: obs.observationSha256,
    sourceFingerprintSha256: fingerprintSha256,
    state: [x[0], x[1], x[2], x[3], x[4]] as const,
    workingSetLocalityRatio: fp.workingSetLocalityRatio,
    cacheHierarchyPressure: fp.cacheHierarchyPressure,
    deterministicScheduleUnits: obs.deterministicScheduleUnits,
    deterministicBaselineUnits: obs.deterministicBaselineUnits,
    observedCostRatio: obs.observedCostRatio,
    exactnessVerified: obs.exactnessVerified,
    ...metrics,
    virtualRidgeSide: ridgeSide(metrics.virtualRooflineRidgeDistance),
    unit: M413_METRIC_UNIT,
    physicalGpuMeasured: false as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    noExternalCeilingAssumed: true as const,
  };
  return { ...body, rowSha256: canonicalSha256(body) };
}

export interface M413ClassSummary {
  readonly classId: BenchmarkClassId;
  readonly blackwellBottleneckDomain: string;
  readonly virtualRidgeSide: M413RidgeSide;
  readonly baseline: Readonly<Record<M413MetricId, number>>;
  readonly structured: Readonly<Record<M413MetricId, number>>;
  readonly structuredObservedCostRatio: number;
  readonly dominantVirtualPressure: "VIRTUAL_COMPUTE_PRESSURE" | "VIRTUAL_MEMORY_BANDWIDTH_PRESSURE" | "VIRTUAL_COLLECTIVE_FABRIC_PRESSURE";
}

function pick(row: M413MetricRow): Record<M413MetricId, number> {
  return {
    virtualWarpOccupancyEfficiencyProxy: row.virtualWarpOccupancyEfficiencyProxy,
    virtualMemoryBandwidthUtilizationProxy: row.virtualMemoryBandwidthUtilizationProxy,
    virtualSramKvCacheResidencyRatio: row.virtualSramKvCacheResidencyRatio,
    virtualCollectiveFabricSaturationProxy: row.virtualCollectiveFabricSaturationProxy,
    virtualRooflineRidgeDistance: row.virtualRooflineRidgeDistance,
  };
}

export function summarizeClasses(rows: readonly M413MetricRow[], domains: ReadonlyMap<string, string>): M413ClassSummary[] {
  const out: M413ClassSummary[] = [];
  for (const classId of [...new Set(rows.map((r) => r.classId))]) {
    const b = rows.find((r) => r.classId === classId && r.schedule === "baseline");
    const s = rows.find((r) => r.classId === classId && r.schedule === "structured");
    if (!b || !s) throw new Error("M413: missing schedule row for " + classId);
    let dominant: M413ClassSummary["dominantVirtualPressure"] = "VIRTUAL_COMPUTE_PRESSURE";
    if (b.virtualCollectiveFabricSaturationProxy >= b.virtualMemoryBandwidthUtilizationProxy && b.virtualCollectiveFabricSaturationProxy > b.state[0]) dominant = "VIRTUAL_COLLECTIVE_FABRIC_PRESSURE";
    else if (b.virtualMemoryBandwidthUtilizationProxy > b.state[0]) dominant = "VIRTUAL_MEMORY_BANDWIDTH_PRESSURE";
    out.push({
      classId,
      blackwellBottleneckDomain: domains.get(classId) ?? "UNKNOWN",
      virtualRidgeSide: b.virtualRidgeSide,
      baseline: pick(b),
      structured: pick(s),
      structuredObservedCostRatio: s.observedCostRatio,
      dominantVirtualPressure: dominant,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export type M413ClaimRejectionCode =
  | "REJECTED_NOT_AN_OBJECT"
  | "REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM"
  | "REJECTED_NON_SIMULATION_MODE"
  | "REJECTED_CPU_GATE_OVERRIDE"
  | "REJECTED_EXTERNAL_CEILING_ASSUMED"
  | "REJECTED_WRONG_METRIC_UNIT"
  | "REJECTED_NON_CPU_LIVE_ANCHOR"
  | "REJECTED_FABRICATED_HARDWARE_NUMBERS"
  | "REJECTED_CUSTOMER_SAVINGS_CLAIM";

export function validateMetricPlaneClaim(claim: unknown): { ok: boolean; rejectionCodes: M413ClaimRejectionCode[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: M413ClaimRejectionCode[] = [];
  if (c.physicalGpuMeasured !== false || c.measuredOnGpu === true || c.physicalGpuExecution === true) codes.push("REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NON_SIMULATION_MODE");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.noExternalCeilingAssumed !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.unit !== M413_METRIC_UNIT) codes.push("REJECTED_WRONG_METRIC_UNIT");
  if (c.anchorSubstrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_ANCHOR");
  if (c.fabricatedHardwareNumbers === true) codes.push("REJECTED_FABRICATED_HARDWARE_NUMBERS");
  if (c.claimedAchievedSavings === true) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  return { ok: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export interface M413AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function baseMetricPlaneClaim(): Record<string, unknown> {
  return {
    physicalGpuMeasured: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    noExternalCeilingAssumed: true,
    unit: M413_METRIC_UNIT,
    anchorSubstrate: "CPU_LIVE",
  };
}

export function runM413AdversarialProbes(): M413AdversarialProbeResult[] {
  const good = baseMetricPlaneClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV413_1", description: "physical GPU measurement claimed", claim: { ...good, physicalGpuMeasured: true } },
    { id: "ADV413_2", description: "measured on GPU claimed", claim: { ...good, measuredOnGpu: true } },
    { id: "ADV413_3", description: "physical GPU execution claimed", claim: { ...good, physicalGpuExecution: true } },
    { id: "ADV413_4", description: "virtual silicon mode not SIMULATION_ONLY", claim: { ...good, virtualSiliconMode: "LIVE" } },
    { id: "ADV413_5", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV413_6", description: "external ceiling assumed", claim: { ...good, noExternalCeilingAssumed: false } },
    { id: "ADV413_7", description: "hardware unit label instead of model units", claim: { ...good, unit: "GPU_HARDWARE_UNITS" } },
    { id: "ADV413_8", description: "anchor substrate GPU", claim: { ...good, anchorSubstrate: "GPU" } },
    { id: "ADV413_9", description: "fabricated hardware numbers", claim: { ...good, fabricatedHardwareNumbers: true } },
    { id: "ADV413_10", description: "customer savings claimed", claim: { ...good, claimedAchievedSavings: true } },
    { id: "ADV413_11", description: "null claim", claim: null },
  ];
  const out: M413AdversarialProbeResult[] = probes.map((p) => {
    const v = validateMetricPlaneClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  const control = validateMetricPlaneClaim(good);
  out.push({ probeId: "ADV413_0", description: "valid virtual metric plane claim accepted (control)", rejectedFailClosed: !control.ok, rejectionCodes: control.rejectionCodes });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M413Manifest {
  readonly contract: typeof M413_CONTRACT;
  readonly milestone: typeof M413_MILESTONE;
  readonly prPosition: typeof M413_PR_POSITION;
  readonly pass: typeof M413_PASS;
  readonly sequence: typeof M413_SEQUENCE;
  readonly metricUnit: typeof M413_METRIC_UNIT;
  readonly ridgeModelParameter: typeof M413_RIDGE_MODEL_PARAMETER;
  readonly metricDefinitions: readonly M413MetricDefinition[];
  readonly anchors: Readonly<{
    m254Contract: typeof M254_CONTRACT;
    m254SuiteManifestSha256: string;
    m254AllExactnessVerified: boolean;
    m373Contract: typeof M373_CONTRACT;
    m373ObservationManifestSha256: string;
    m373Verified: boolean;
    anchorSubstrate: "CPU_LIVE";
    liveImported: true;
  }>;
  readonly rowCount: number;
  readonly rows: readonly M413MetricRow[];
  readonly classSummaries: readonly M413ClassSummary[];
  readonly allRowsBounded: boolean;
  readonly allRowsExactnessVerified: boolean;
  readonly scheduleInvariantMetrics: boolean;
  readonly adversarialProbes: readonly M413AdversarialProbeResult[];
  readonly adversarialRejectedCount: number;
  readonly adversarialProbeCount: number;
  readonly adversarialAllRejected: boolean;
  readonly controlAccepted: boolean;
  readonly honesty: M413HonestyBlock;
  readonly honestyFooter: typeof M413_HONESTY_FOOTER;
  readonly excludedWallClockTelemetry: readonly { readonly classId: string; readonly includedInDigest: false; readonly baselineMs: number; readonly structuredMs: number }[];
  readonly m413VirtualGpuMetricPlaneManifestSha256: string;
}

export function buildMetricPlaneFrom(
  obs: M373ObservationManifest,
  suite: ReturnType<typeof runBlackwellReferenceSuite>,
): Omit<M413Manifest, "excludedWallClockTelemetry" | "m413VirtualGpuMetricPlaneManifestSha256"> {
  const fpByClass = new Map<string, { fp: WorkloadFingerprint11D; sha: string; domain: string }>();
  for (const c of suite.classes) fpByClass.set(c.classId, { fp: c.fingerprint11D.values, sha: c.fingerprint11D.fingerprintSha256, domain: c.blackwellReference.bottleneckDomain });
  const rows = obs.observations.map((o) => {
    const f = fpByClass.get(o.classId);
    if (!f) throw new Error("M413: M254 suite missing class " + o.classId);
    if (f.sha !== o.sourceFingerprintSha256) throw new Error("M413: fingerprint digest mismatch for " + o.observationId);
    return buildMetricRow(o, f.fp, f.sha);
  });
  const domains = new Map<string, string>();
  for (const [k, v] of fpByClass) domains.set(k, v.domain);
  const summaries = summarizeClasses(rows, domains);
  const bounded = rows.every(
    (r) =>
      [r.virtualWarpOccupancyEfficiencyProxy, r.virtualMemoryBandwidthUtilizationProxy, r.virtualSramKvCacheResidencyRatio, r.virtualCollectiveFabricSaturationProxy].every((v) => v >= 0 && v <= 1) &&
      r.virtualRooflineRidgeDistance >= -0.5 &&
      r.virtualRooflineRidgeDistance <= 0.5,
  );
  const invariant = summaries.every((s) => M413_METRIC_IDS.every((id) => s.baseline[id] === s.structured[id]));
  const probes = runM413AdversarialProbes();
  const adv = probes.filter((p) => p.probeId !== "ADV413_0");
  const control = probes.find((p) => p.probeId === "ADV413_0");
  return {
    contract: M413_CONTRACT,
    milestone: M413_MILESTONE,
    prPosition: M413_PR_POSITION,
    pass: M413_PASS,
    sequence: M413_SEQUENCE,
    metricUnit: M413_METRIC_UNIT,
    ridgeModelParameter: M413_RIDGE_MODEL_PARAMETER,
    metricDefinitions: M413_METRIC_DEFINITIONS,
    anchors: {
      m254Contract: M254_CONTRACT,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m254AllExactnessVerified: suite.allExactnessVerified,
      m373Contract: M373_CONTRACT,
      m373ObservationManifestSha256: obs.m373ObservationManifestSha256,
      m373Verified: verifyM373ObservationManifest(obs).ok,
      anchorSubstrate: "CPU_LIVE",
      liveImported: true,
    },
    rowCount: rows.length,
    rows,
    classSummaries: summaries,
    allRowsBounded: bounded,
    allRowsExactnessVerified: rows.every((r) => r.exactnessVerified),
    scheduleInvariantMetrics: invariant,
    adversarialProbes: probes,
    adversarialRejectedCount: adv.filter((p) => p.rejectedFailClosed).length,
    adversarialProbeCount: adv.length,
    adversarialAllRejected: adv.every((p) => p.rejectedFailClosed),
    controlAccepted: control !== undefined && !control.rejectedFailClosed,
    honesty: M413_HONESTY,
    honestyFooter: M413_HONESTY_FOOTER,
  };
}

export function buildM413VirtualGpuMetricPlaneManifest(): M413Manifest {
  const suite = runBlackwellReferenceSuite();
  const obs = runM373ObservationAdapter();
  const body = buildMetricPlaneFrom(obs, suite);
  const excludedWallClockTelemetry = suite.classes.map((c) => ({
    classId: c.classId as string,
    includedInDigest: false as const,
    baselineMs: c.liveCpuTimingMs.baselineMs,
    structuredMs: c.liveCpuTimingMs.structuredMs,
  }));
  return { ...body, excludedWallClockTelemetry, m413VirtualGpuMetricPlaneManifestSha256: canonicalSha256(body) };
}

export interface M413ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM413Manifest(candidate: unknown): M413ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m413VirtualGpuMetricPlaneManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = c[k];
  if (c.m413VirtualGpuMetricPlaneManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M413_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (c.metricUnit !== M413_METRIC_UNIT) codes.push("REJECTED_WRONG_METRIC_UNIT");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.physicalGpuMeasured !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.noExternalCeilingAssumed !== true || h.evidenceOnly !== true) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  const rows = Array.isArray(c.rows) ? (c.rows as Array<Record<string, unknown>>) : [];
  if (rows.length !== 8 || rows.some((r) => r.physicalGpuMeasured !== false || r.canOverrideCpuGate !== false || r.virtualSiliconMode !== "SIMULATION_ONLY" || r.substrate !== "CPU_LIVE" || r.unit !== M413_METRIC_UNIT)) {
    codes.push("REJECTED_ROW_INVARIANT_VIOLATION");
  }
  if (c.adversarialAllRejected !== true || c.controlAccepted !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
